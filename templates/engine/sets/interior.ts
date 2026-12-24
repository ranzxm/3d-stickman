// Camera-Aware Cutaway Interior Room Builder (v3.0):
// Automatically hides walls sitting between the camera and the room center so interior shots
// are never blocked, while keeping open window views to the 3D outdoor sky & skyline!
import * as THREE from "three";
import { twoTone } from "../shade";
import type { VisualStyle } from "../format";

export interface CutawayRoomOptions {
  x?: number;
  y?: number;
  z?: number;
  width?: number;
  depth?: number;
  height?: number;
  floorColor?: string;
  wallColor?: string;
  trimColor?: string;
  style?: VisualStyle;
}

export class CutawayRoom {
  readonly group = new THREE.Group();
  private center: THREE.Vector3;
  private walls: Array<{ mesh: THREE.Object3D; normal: THREE.Vector3 }>;

  constructor(opts: CutawayRoomOptions = {}) {
    const x = opts.x ?? 0, y = opts.y ?? 0, z = opts.z ?? 0;
    const w = opts.width ?? 10, d = opts.depth ?? 8, h = opts.height ?? 3.8;
    const style = opts.style ?? "stylized3d";
    this.group.position.set(x, y, z);
    this.center = new THREE.Vector3(x, y + h * 0.5, z);

    const makeMat = (hex: string, rough = 0.85) =>
      style === "toon2d"
        ? twoTone(new THREE.MeshLambertMaterial({ color: hex }))
        : new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0.02 });

    const floorM = makeMat(opts.floorColor ?? "#8e6645", 0.78);
    const wallM = makeMat(opts.wallColor ?? "#efe6d6", 0.88);
    const trimM = makeMat(opts.trimColor ?? "#5e402c", 0.74);

    // Floor + baseboard
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.24, d + 0.3), floorM);
    floor.position.y = -0.12;
    floor.receiveShadow = true;
    this.group.add(floor);

    const buildWallWithWindow = (len: number, hasWindow: boolean) => {
      const wg = new THREE.Group();
      const th = 0.2;
      if (!hasWindow) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, th), wallM);
        m.position.y = h * 0.5;
        m.castShadow = m.receiveShadow = true;
        wg.add(m);
      } else {
        // Real open window cutout looking out onto the 3D outdoor world!
        const winW = Math.min(2.6, len * 0.36);
        const sideW = (len - winW) * 0.5;
        const sillH = 1.0, topH = h - 2.6;
        const bot = new THREE.Mesh(new THREE.BoxGeometry(winW, sillH, th), wallM);
        bot.position.y = sillH * 0.5;
        const top = new THREE.Mesh(new THREE.BoxGeometry(winW, topH, th), wallM);
        top.position.y = 2.6 + topH * 0.5;
        const left = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, th), wallM);
        left.position.set(-(winW + sideW) * 0.5, h * 0.5, 0);
        const right = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, th), wallM);
        right.position.set((winW + sideW) * 0.5, h * 0.5, 0);
        const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.24, 0.1, th + 0.14), trimM);
        sill.position.y = sillH;
        for (const p of [bot, top, left, right, sill]) { p.castShadow = p.receiveShadow = true; wg.add(p); }
      }
      const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, th + 0.06), trimM);
      base.position.y = 0.08;
      wg.add(base);
      return wg;
    };

    const wallBack = buildWallWithWindow(w, true);
    wallBack.position.set(0, 0, -d * 0.5);
    const wallFront = buildWallWithWindow(w, false);
    wallFront.position.set(0, 0, d * 0.5);
    const wallLeft = buildWallWithWindow(d, true);
    wallLeft.position.set(-w * 0.5, 0, 0);
    wallLeft.rotation.y = Math.PI / 2;
    const wallRight = buildWallWithWindow(d, false);
    wallRight.position.set(w * 0.5, 0, 0);
    wallRight.rotation.y = -Math.PI / 2;

    this.group.add(wallBack, wallFront, wallLeft, wallRight);
    this.walls = [
      { mesh: wallBack, normal: new THREE.Vector3(0, 0, -1) },
      { mesh: wallFront, normal: new THREE.Vector3(0, 0, 1) },
      { mesh: wallLeft, normal: new THREE.Vector3(-1, 0, 0) },
      { mesh: wallRight, normal: new THREE.Vector3(1, 0, 0) },
    ];
  }

  /** Hides any wall on the camera's side of the room so the camera always has a clean cutaway view! */
  update(camPos: THREE.Vector3) {
    const dir = new THREE.Vector3().subVectors(camPos, this.center).normalize();
    for (const w of this.walls) {
      w.mesh.visible = dir.dot(w.normal) < 0.25;
    }
  }
}
