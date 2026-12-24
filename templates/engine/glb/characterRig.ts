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
   * can display crisp 2D expressions & phoneme viseme lip-sync! Returns a `draw(fn)` updater.
   */
  mountFaceDecal(opts: {
    bonePattern?: string | RegExp;
    radius?: number;
    offset?: [number, number, number];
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

    const r = opts.radius ?? 0.22;
    // Slightly curved spherical patch hugging the front of the head
    const patchGeo = new THREE.SphereGeometry(r, 20, 14, -Math.PI * 0.28, Math.PI * 0.56, Math.PI * 0.28, Math.PI * 0.44);
    patchGeo.rotateY(Math.PI / 2);
    const patchMat = new THREE.MeshStandardMaterial({
      map: this.faceTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const mesh = new THREE.Mesh(patchGeo, patchMat);
    mesh.name = "face_decal";
    this.attachToBone(opts.bonePattern ?? "head", mesh, opts.offset ?? [0, 0.12, 0.02]);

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
