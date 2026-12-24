// Deterministic 3D InstancedMesh Weather System (v3.0):
// Pure function of absolute time `t` seconds — 100% deterministic for Remotion parallel frame rendering & stills!
import * as THREE from "three";
import { rng } from "../paint";
import { NOINK } from "../ink";
import type { HeightFn } from "./terrain";

export type WeatherKind = "none" | "rain" | "snow" | "leaves" | "fireflies";

export interface WeatherOptions {
  kind: WeatherKind;
  count?: number;
  spreadX?: number;
  spreadZ?: number;
  height?: number;
  seed?: number;
}

export class WeatherSystem {
  readonly mesh: THREE.InstancedMesh;
  private kind: WeatherKind;
  private count: number;
  private height: number;
  private pts: Array<{ ox: number; oy: number; oz: number; spd: number; ph: number; sc: number }>;
  private dm = new THREE.Object3D();

  constructor(opts: WeatherOptions) {
    this.kind = opts.kind;
    this.count = opts.count ?? (opts.kind === "rain" ? 420 : opts.kind === "fireflies" ? 80 : 220);
    this.height = opts.height ?? 18;
    const sx = opts.spreadX ?? 42;
    const sz = opts.spreadZ ?? 42;

    let geo: THREE.BufferGeometry;
    let mat: THREE.Material;
    if (opts.kind === "rain") {
      geo = new THREE.BoxGeometry(0.024, 1.15, 0.024);
      mat = new THREE.MeshBasicMaterial({ color: "#b8d8ff", transparent: true, opacity: 0.46, depthWrite: false });
    } else if (opts.kind === "snow") {
      geo = new THREE.SphereGeometry(0.065, 6, 5);
      mat = new THREE.MeshBasicMaterial({ color: "#f5f8ff", transparent: true, opacity: 0.85, depthWrite: false });
    } else if (opts.kind === "leaves") {
      geo = new THREE.BoxGeometry(0.18, 0.02, 0.11);
      mat = new THREE.MeshStandardMaterial({ color: "#d97a2b", roughness: 0.7 });
    } else {
      // fireflies (HDR > 1.0 triggers soft Bloom in night mode!)
      geo = new THREE.SphereGeometry(0.055, 8, 6);
      mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 3.1, 1.0) });
    }

    this.mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, this.count));
    this.mesh.layers.set(NOINK);
    this.mesh.frustumCulled = false;
    this.mesh.visible = opts.kind !== "none";

    const r = rng(opts.seed ?? 707);
    this.pts = Array.from({ length: this.count }, () => ({
      ox: (r() - 0.5) * sx,
      oy: r() * this.height,
      oz: (r() - 0.5) * sz,
      spd: 0.7 + r() * 0.7,
      ph: r() * Math.PI * 2,
      sc: 0.75 + r() * 0.55,
    }));
  }

  /** Poses all weather particles deterministically around `center` at time `t` seconds. */
  update(t: number, center: [number, number, number] = [0, 0, 0], heightFn?: HeightFn) {
    if (this.kind === "none") {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    const [cx, cy, cz] = center;
    const H = this.height;

    for (let i = 0; i < this.count; i++) {
      const p = this.pts[i];
      let wx = cx + p.ox;
      let wz = cz + p.oz;
      const baseY = heightFn ? heightFn(wx, wz) : cy;
      let wy = baseY;

      if (this.kind === "rain") {
        wy = baseY + (((p.oy - t * 18 * p.spd) % H) + H) % H;
        this.dm.rotation.set(0, 0, 0.12);
        this.dm.scale.set(1, p.sc, 1);
      } else if (this.kind === "snow") {
        wx += Math.sin(t * 1.4 + p.ph) * 0.9;
        wz += Math.cos(t * 1.1 + p.ph) * 0.6;
        wy = baseY + (((p.oy - t * 2.1 * p.spd) % H) + H) % H;
        this.dm.rotation.set(0, 0, 0);
        this.dm.scale.setScalar(p.sc);
      } else if (this.kind === "leaves") {
        wx += Math.sin(t * 1.9 + p.ph) * 1.5;
        wz += Math.cos(t * 1.5 + p.ph) * 1.1;
        wy = baseY + (((p.oy - t * 2.6 * p.spd) % H) + H) % H;
        this.dm.rotation.set(t * 2.2 + p.ph, t * 1.7, t * 2.8);
        this.dm.scale.setScalar(p.sc);
      } else {
        // fireflies hovering organically above ground
        wx += Math.sin(t * 0.9 + p.ph) * 0.8;
        wz += Math.cos(t * 0.7 + p.ph * 1.3) * 0.8;
        wy = baseY + 0.5 + (p.oy % 3.4) + Math.sin(t * 2.1 + p.ph) * 0.35;
        const pulse = 0.55 + 0.45 * Math.sin(t * 4.0 + p.ph);
        this.dm.rotation.set(0, 0, 0);
        this.dm.scale.setScalar(p.sc * pulse);
      }

      this.dm.position.set(wx, wy, wz);
      this.dm.updateMatrix();
      this.mesh.setMatrixAt(i, this.dm.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
