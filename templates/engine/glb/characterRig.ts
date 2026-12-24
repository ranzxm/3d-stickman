// Rigged 3D GLB Character Controller for Remotion + Three.js (v3.0):
//   - 100% deterministic AnimationMixer evaluation via setTime(t) (safe for parallel Remotion rendering & stills!)
//   - Fuzzy bone lookup & socket attachment (attach hats, hair, glasses, held props to Head / HandR / HandL)
//   - Dynamic 2D Canvas face projection onto head mesh/socket for 24 expressions + viseme lip-sync!
//   - Additive procedural head nod (talkTiltAt) and look-at turns.
import * as THREE from "three";
import { GLBAsset, cloneGLB, normalizeGLBScale, disposeObject3D } from "./loader";
import { stylizeGLB, recolorMaterials, type StylizeGLBOptions } from "./stylize";

export interface RiggedCharacterOptions extends Omit<StylizeGLBOptions, "style"> {
  style?: StylizeGLBOptions["style"];
  /** Real-world height in metres (default 1.72 for adult, 1.25 for kid). */
  height?: number;
  /** Recolor materials by name substring (e.g. { shirt: "#c4482c", pants: "#2f3f6a" }). */
  palette?: Record<string, string>;
}

export class RiggedCharacter {
  readonly group: THREE.Group;
  readonly model: THREE.Group;
  readonly mixer: THREE.AnimationMixer;
  private clips: THREE.AnimationClip[];
  private actions = new Map<string, THREE.AnimationAction>();
  private activeAction: THREE.AnimationAction | null = null;
  private boneMap = new Map<string, THREE.Bone>();
  private baseBoneQuats = new Map<string, THREE.Quaternion>();
  private faceCanvas: HTMLCanvasElement | null = null;
  private faceTex: THREE.CanvasTexture | null = null;

  constructor(asset: GLBAsset, opts: RiggedCharacterOptions = {}) {
    this.model = cloneGLB(asset);
    this.clips = asset.animations;

    // Normalize scale FIRST so inverted-hull outline thickness knows exact final world scale!
    this.group = normalizeGLBScale(this.model, opts.height ?? 1.72, true);

    stylizeGLB(this.group, {
      style: opts.style ?? "stylized3d",
      outline: opts.outline ?? true,
      outlineThickness: opts.outlineThickness ?? 0.016,
      outlineColor: opts.outlineColor ?? "#0b0b12",
      outlineSkip: opts.outlineSkip,
      smoothNormals: opts.smoothNormals ?? 65,
      hideMaterials: opts.hideMaterials,
      castShadow: opts.castShadow ?? true,
      receiveShadow: opts.receiveShadow ?? true,
      noInk: opts.noInk ?? (opts.style === "toon2d"),
    });

    if (opts.palette) recolorMaterials(this.model, opts.palette);
    this.mixer = new THREE.AnimationMixer(this.model);

    this.model.traverse((o) => {
      if ((o as THREE.Bone).isBone) {
        const b = o as THREE.Bone;
        this.boneMap.set(b.name.toLowerCase(), b);
        this.baseBoneQuats.set(b.name.toLowerCase(), b.quaternion.clone());
      }
    });
  }

  /** Lists all bone names inside this GLB rig. */
  get boneNames(): string[] {
    return Array.from(this.boneMap.values()).map((b) => b.name);
  }

  /** Lists all AnimationClip names inside this GLB rig. */
  get clipNames(): string[] {
    return this.clips.map((c) => c.name);
  }

  /** Finds a bone by case-insensitive substring or RegExp (e.g. "head", /hand.*r/i, "spine"). */
  findBone(pattern: string | RegExp): THREE.Bone | null {
    if (typeof pattern === "string") {
      const p = pattern.toLowerCase();
      const exact = this.boneMap.get(p);
      if (exact) return exact;
      for (const [k, b] of this.boneMap) if (k.includes(p)) return b;
      return null;
    }
    for (const b of this.boneMap.values()) if (pattern.test(b.name)) return b;
    return null;
  }

  /**
   * Deterministically poses the skeletal animation at absolute time `t` seconds.
   * Safe for Remotion random-access still rendering and chunked video rendering!
   */
  poseClip(clipNameOrIndex: string | number, t: number, opts: { loop?: boolean; speed?: number } = {}) {
    if (!this.clips.length) return;
    let clip: THREE.AnimationClip | undefined;
    if (typeof clipNameOrIndex === "number") {
      clip = this.clips[clipNameOrIndex];
    } else {
      const low = clipNameOrIndex.toLowerCase();
      clip = this.clips.find((c) => c.name.toLowerCase() === low) ?? this.clips.find((c) => c.name.toLowerCase().includes(low));
    }
    if (!clip) return;

    let action = this.actions.get(clip.name);
    if (!action) {
      action = this.mixer.clipAction(clip);
      this.actions.set(clip.name, action);
    }
    if (this.activeAction && this.activeAction !== action) {
      this.activeAction.stop();
    }
    action.setLoop(opts.loop === false ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = opts.loop === false;
    action.enabled = true;
    action.play();
    this.activeAction = action;

    const speed = opts.speed ?? 1;
    const dur = Math.max(clip.duration, 1e-4);
    const sampleT = opts.loop === false ? Math.min(dur, Math.max(0, t * speed)) : ((t * speed) % dur + dur) % dur;
    this.mixer.setTime(sampleT);
  }

  /** Appends AnimationClips from an external animation-only GLB (e.g. Quaternius/KayKit Rig_Medium) onto this character. */
  addClipsFrom(animAsset: GLBAsset) {
    if (animAsset.animations?.length) {
      this.clips = [...this.clips, ...animAsset.animations];
    }
  }

  /** Restores all bones to their clean rest-pose quaternions (used before deterministic procedural posing). */
  resetPose() {
    if (this.activeAction) {
      this.activeAction.stop();
      this.activeAction = null;
    }
    for (const [k, b] of this.boneMap) {
      const q = this.baseBoneQuats.get(k);
      if (q) b.quaternion.copy(q);
    }
    this.group.updateMatrixWorld(true);
  }

  /**
   * Rotates a bone by Euler angles [pitchX, yawY, rollZ] expressed in CHARACTER space
   * (+X = character's left, +Y = up, +Z = character's forward), independent of internal GLB bone axes!
   */
  rotateBoneCharSpace(pattern: string | RegExp, rx = 0, ry = 0, rz = 0) {
    const b = this.findBone(pattern);
    if (!b || !b.parent) return;
    this.group.updateMatrixWorld(true);
    const qGroup = new THREE.Quaternion();
    const qParentW = new THREE.Quaternion();
    this.group.getWorldQuaternion(qGroup);
    b.parent.getWorldQuaternion(qParentW);
    const qParentChar = qGroup.clone().invert().multiply(qParentW);
    const qRestChar = qParentChar.clone().multiply(b.quaternion);
    const qDelta = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ"));
    const qTargetChar = qDelta.multiply(qRestChar);
    b.quaternion.copy(qParentChar.invert().multiply(qTargetChar));
    b.updateMatrixWorld(true);
  }

  /**
   * Deterministic procedural humanoid animation for T-pose/A-pose rigged GLBs (e.g. Quaternius Ultimate Modular
   * Men/Women, Mixamo, ReadyPlayerMe) that don't embed clips! Resets to rest pose each call so random-access
   * Remotion frames stay 100% deterministic.
   */
  poseHumanoid(
    preset: "idle" | "talk" | "walk" | "run" | "wave" | "cheer" | "point" | "shock" | "think",
    t = 0
  ) {
    this.resetPose();
    const breath = Math.sin(t * 2.4);
    const sway = Math.sin(t * 1.5);

    // Default relaxed arms-down from T-pose (+X left arm rolls -Z down; -X right arm rolls +Z down)
    const relaxArms = (lDrop = 1.26, rDrop = 1.26, lBend = -0.22, rBend = -0.22) => {
      this.rotateBoneCharSpace(/upperarm\.?l|leftarm|arm_l/i, -0.05, 0, -lDrop);
      this.rotateBoneCharSpace(/upperarm\.?r|rightarm|arm_r/i, -0.05, 0, rDrop);
      this.rotateBoneCharSpace(/lowerarm\.?l|leftforearm|forearm_l/i, lBend, 0, 0.08);
      this.rotateBoneCharSpace(/lowerarm\.?r|rightforearm|forearm_r/i, rBend, 0, -0.08);
    };

    if (preset === "idle") {
      this.rotateBoneCharSpace(/torso|spine1|chest/i, 0.02 + breath * 0.015, sway * 0.03, 0);
      this.rotateBoneCharSpace(/head/i, 0.02 - breath * 0.01, -sway * 0.04, sway * 0.03);
      relaxArms(1.28, 1.28, -0.22, -0.20);
      this.rotateBoneCharSpace(/upperleg\.?l|leftupleg/i, -0.03, 0.05, -0.03);
      this.rotateBoneCharSpace(/upperleg\.?r|rightupleg/i, 0.04, -0.06, 0.03);
    } else if (preset === "talk") {
      const g1 = Math.sin(t * 5.2);
      const g2 = Math.cos(t * 3.8);
      this.rotateBoneCharSpace(/torso|spine1|chest/i, -0.04, g2 * 0.07, g1 * 0.02);
      this.rotateBoneCharSpace(/head/i, -0.03 + g1 * 0.04, g2 * 0.08, g1 * 0.05);
      // Expressive conversational hands lifted near waist/chest
      this.rotateBoneCharSpace(/upperarm\.?l|leftarm/i, -0.28 + g1 * 0.10, 0.14, -1.06);
      this.rotateBoneCharSpace(/lowerarm\.?l|leftforearm/i, -0.92 + g2 * 0.16, 0.18, 0.16);
      this.rotateBoneCharSpace(/upperarm\.?r|rightarm/i, -0.34 - g2 * 0.12, -0.16, 1.02);
      this.rotateBoneCharSpace(/lowerarm\.?r|rightforearm/i, -1.02 + g1 * 0.18, -0.20, -0.18);
    } else if (preset === "walk") {
      const ph = t * 5.4;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      this.rotateBoneCharSpace(/hips/i, 0.04, s * 0.08, c * 0.025);
      this.rotateBoneCharSpace(/torso|spine1|chest/i, 0.04, -s * 0.08, 0);
      this.rotateBoneCharSpace(/head/i, -0.04, s * 0.04, 0);
      // Legs opposite swing + knee bend
      this.rotateBoneCharSpace(/upperleg\.?l|leftupleg/i, -s * 0.42, 0, -0.02);
      this.rotateBoneCharSpace(/lowerleg\.?l|leftleg/i, Math.max(0.05, c * 0.55 + 0.18), 0, 0);
      this.rotateBoneCharSpace(/upperleg\.?r|rightupleg/i, s * 0.42, 0, 0.02);
      this.rotateBoneCharSpace(/lowerleg\.?r|rightleg/i, Math.max(0.05, -c * 0.55 + 0.18), 0, 0);
      // Arms counter-swing
      this.rotateBoneCharSpace(/upperarm\.?l|leftarm/i, s * 0.36, 0, -1.24);
      this.rotateBoneCharSpace(/lowerarm\.?l|leftforearm/i, -0.32 - Math.max(0, -s) * 0.25, 0, 0.06);
      this.rotateBoneCharSpace(/upperarm\.?r|rightarm/i, -s * 0.36, 0, 1.24);
      this.rotateBoneCharSpace(/lowerarm\.?r|rightforearm/i, -0.32 - Math.max(0, s) * 0.25, 0, -0.06);
    } else if (preset === "run") {
      const ph = t * 9.2;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      this.rotateBoneCharSpace(/hips/i, 0.16, s * 0.14, c * 0.04);
      this.rotateBoneCharSpace(/torso|spine1|chest/i, 0.10, -s * 0.14, 0);
      this.rotateBoneCharSpace(/head/i, -0.18, s * 0.06, 0);
      this.rotateBoneCharSpace(/upperleg\.?l|leftupleg/i, -s * 0.75 - 0.10, 0, -0.02);
      this.rotateBoneCharSpace(/lowerleg\.?l|leftleg/i, Math.max(0.12, c * 0.95 + 0.45), 0, 0);
      this.rotateBoneCharSpace(/upperleg\.?r|rightupleg/i, s * 0.75 - 0.10, 0, 0.02);
      this.rotateBoneCharSpace(/lowerleg\.?r|rightleg/i, Math.max(0.12, -c * 0.95 + 0.45), 0, 0);
      this.rotateBoneCharSpace(/upperarm\.?l|leftarm/i, s * 0.68, 0, -1.16);
      this.rotateBoneCharSpace(/lowerarm\.?l|leftforearm/i, -1.12, 0, 0.12);
      this.rotateBoneCharSpace(/upperarm\.?r|rightarm/i, -s * 0.68, 0, 1.16);
      this.rotateBoneCharSpace(/lowerarm\.?r|rightforearm/i, -1.12, 0, -0.12);
    } else if (preset === "wave") {
      const wv = Math.sin(t * 8.5) * 0.24;
      this.rotateBoneCharSpace(/torso|spine1|chest/i, -0.04, 0.08, -0.04);
      this.rotateBoneCharSpace(/head/i, -0.04, -0.06, 0.07);
      // Left arm relaxed, right arm raised waving
      this.rotateBoneCharSpace(/upperarm\.?l|leftarm/i, -0.05, 0, -1.26);
      this.rotateBoneCharSpace(/lowerarm\.?l|leftforearm/i, -0.28, 0, 0.10);
      this.rotateBoneCharSpace(/upperarm\.?r|rightarm/i, -0.35, -0.18, -0.45);
      this.rotateBoneCharSpace(/lowerarm\.?r|rightforearm/i, -0.25, 0, -1.05 + wv);
    } else if (preset === "cheer") {
      const b = Math.sin(t * 7.5) * 0.12;
      this.rotateBoneCharSpace(/torso|spine1|chest/i, -0.10, 0, b * 0.4);
      this.rotateBoneCharSpace(/head/i, -0.14, 0, -b * 0.5);
      this.rotateBoneCharSpace(/upperarm\.?l|leftarm/i, -0.25, 0, 0.68 + b);
      this.rotateBoneCharSpace(/lowerarm\.?l|leftforearm/i, -0.22, 0, 0.36);
      this.rotateBoneCharSpace(/upperarm\.?r|rightarm/i, -0.25, 0, -0.68 - b);
      this.rotateBoneCharSpace(/lowerarm\.?r|rightforearm/i, -0.22, 0, -0.36);
      this.rotateBoneCharSpace(/upperleg\.?l|leftupleg/i, -0.14, 0.08, -0.06);
      this.rotateBoneCharSpace(/lowerleg\.?l|leftleg/i, 0.24, 0, 0);
      this.rotateBoneCharSpace(/upperleg\.?r|rightupleg/i, -0.06, -0.08, 0.06);
    } else if (preset === "point") {
      this.rotateBoneCharSpace(/torso|spine1|chest/i, 0.04, -0.16, 0);
      this.rotateBoneCharSpace(/head/i, 0.0, 0.14, 0.04);
      this.rotateBoneCharSpace(/upperarm\.?l|leftarm/i, -0.05, 0, -1.24);
      this.rotateBoneCharSpace(/lowerarm\.?l|leftforearm/i, -0.32, 0, 0.14);
      this.rotateBoneCharSpace(/upperarm\.?r|rightarm/i, -1.28, 0.22, 0.45);
      this.rotateBoneCharSpace(/lowerarm\.?r|rightforearm/i, -0.12, 0, -0.05);
    } else if (preset === "shock") {
      this.rotateBoneCharSpace(/torso|spine1|chest/i, -0.12, 0, 0.04);
      this.rotateBoneCharSpace(/head/i, -0.08, 0.06, -0.08);
      this.rotateBoneCharSpace(/upperarm\.?l|leftarm/i, -0.78, 0.22, -0.72);
      this.rotateBoneCharSpace(/lowerarm\.?l|leftforearm/i, -1.25, 0.30, 0.24);
      this.rotateBoneCharSpace(/upperarm\.?r|rightarm/i, -0.78, -0.22, 0.72);
      this.rotateBoneCharSpace(/lowerarm\.?r|rightforearm/i, -1.25, -0.30, -0.24);
      this.rotateBoneCharSpace(/upperleg\.?l|leftupleg/i, -0.16, 0.06, -0.06);
      this.rotateBoneCharSpace(/lowerleg\.?l|leftleg/i, 0.28, 0, 0);
      this.rotateBoneCharSpace(/upperleg\.?r|rightupleg/i, -0.16, -0.06, 0.06);
      this.rotateBoneCharSpace(/lowerleg\.?r|rightleg/i, 0.28, 0, 0);
    } else if (preset === "think") {
      this.rotateBoneCharSpace(/torso|spine1|chest/i, 0.06, 0.10, -0.04);
      this.rotateBoneCharSpace(/head/i, 0.10, -0.08, 0.12);
      this.rotateBoneCharSpace(/upperarm\.?l|leftarm/i, -0.32, 0.24, -1.16);
      this.rotateBoneCharSpace(/lowerarm\.?l|leftforearm/i, -1.18, 0.65, 0.28);
      this.rotateBoneCharSpace(/upperarm\.?r|rightarm/i, -0.76, -0.26, 0.92);
      this.rotateBoneCharSpace(/lowerarm\.?r|rightforearm/i, -1.65, -0.45, -0.25);
    }

    // Subtle natural finger curl so hands never look stiffly splayed like a T-pose
    const curl = preset === "wave" || preset === "shock" ? 0.18 : 0.42;
    for (const [k, b] of this.boneMap) {
      if (/^(index|middle|ring|pinky)\d?\.(l|r)$/.test(k)) {
        b.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, k.endsWith(".l") ? curl : -curl)));
      }
    }
  }

  /** Applies an additive Euler offset to a bone (e.g., head nod from talkTiltAt or looking toward speaker). */
  offsetBone(pattern: string | RegExp, rx = 0, ry = 0, rz = 0) {
    const b = this.findBone(pattern);
    if (!b) return;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ"));
    b.quaternion.multiply(q);
  }

  /** Attaches any 3D object (hat GLB, glasses, held prop GLB) to a character bone socket. */
  attachToBone(
    bonePattern: string | RegExp,
    child: THREE.Object3D,
    offset: [number, number, number] = [0, 0, 0],
    rot: [number, number, number] = [0, 0, 0],
    scale = 1
  ): boolean {
    const bone = this.findBone(bonePattern);
    const anchor = bone ?? this.model;
    child.position.set(...offset);
    child.rotation.set(...rot);
    child.scale.setScalar(scale);
    anchor.add(child);
    return !!bone;
  }

  /**
   * Mounts a curved transparent 2D Canvas face decal onto the Head bone (or custom anchor) so any rigged GLB
   * can display crisp 2D expressions & phoneme viseme lip-sync! `radius` and `offset` are in real world metres
   * (automatically compensated for GLB bone scale). Returns a `draw(fn)` updater.
   */
  mountFaceDecal(opts: {
    bonePattern?: string | RegExp;
    /** Curvature radius in world metres (default 0.24). */
    radius?: number;
    /** Offset from bone origin in world metres [x, y, z] (default [0, 0.14, 0.02]). */
    offset?: [number, number, number];
    /** Euler rotation [rx, ry, rz] in radians if the bone's local forward isn't +Z. */
    rot?: [number, number, number];
    /** Horizontal & vertical angular span of the spherical patch (radians). */
    arcX?: number;
    arcY?: number;
    width?: number;
    height?: number;
  } = {}): (draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) => void {
    const w = opts.width ?? 512;
    const h = opts.height ?? 512;
    this.faceCanvas = document.createElement("canvas");
    this.faceCanvas.width = w;
    this.faceCanvas.height = h;
    this.faceTex = new THREE.CanvasTexture(this.faceCanvas);
    this.faceTex.colorSpace = THREE.SRGBColorSpace;
    this.faceTex.anisotropy = 8;

    this.group.updateMatrixWorld(true);
    const bone = this.findBone(opts.bonePattern ?? "head") ?? this.model;
    const ws = new THREE.Vector3();
    bone.getWorldScale(ws);
    const invScale = 1 / Math.max(1e-4, (Math.abs(ws.x) + Math.abs(ws.y) + Math.abs(ws.z)) / 3);

    // Align patch orientation to CHARACTER space (+Z = forward, +Y = up) regardless of internal GLB bone axes!
    const qGroup = new THREE.Quaternion();
    const qBoneW = new THREE.Quaternion();
    this.group.getWorldQuaternion(qGroup);
    bone.getWorldQuaternion(qBoneW);
    const qCharToBone = qGroup.clone().invert().multiply(qBoneW).invert();

    const r = (opts.radius ?? 0.24) * invScale;
    const ax = opts.arcX ?? Math.PI * 0.68;
    const ay = opts.arcY ?? Math.PI * 0.56;
    // Curved spherical patch hugging the front (+Z) of the head (no shadow casting/receiving artifacts!)
    const patchGeo = new THREE.SphereGeometry(r, 24, 16, Math.PI * 0.5 - ax * 0.5, ax, Math.PI * 0.5 - ay * 0.5, ay);
    const patchMat = new THREE.MeshBasicMaterial({
      map: this.faceTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const mesh = new THREE.Mesh(patchGeo, patchMat);
    mesh.name = "face_decal";
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 2;
    const off = opts.offset ?? [0, 0.14, 0.02];
    const offVec = new THREE.Vector3(off[0] * invScale, off[1] * invScale, off[2] * invScale).applyQuaternion(qCharToBone);
    mesh.position.copy(offVec);
    mesh.quaternion.copy(qCharToBone);
    if (opts.rot) mesh.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...opts.rot)));
    bone.add(mesh);

    return (draw) => {
      if (!this.faceCanvas || !this.faceTex) return;
      const g = this.faceCanvas.getContext("2d")!;
      g.clearRect(0, 0, w, h);
      draw(g, w, h);
      this.faceTex.needsUpdate = true;
    };
  }

  /** Positions character cleanly on world ground/terrain coordinates (x, y, z) facing `yaw`. */
  place(x: number, y: number, z: number, yaw = 0) {
    this.group.position.set(x, y, z);
    this.group.rotation.set(0, yaw, 0);
  }

  dispose() {
    this.mixer.stopAllAction();
    this.faceTex?.dispose();
    disposeObject3D(this.group);
  }
}
