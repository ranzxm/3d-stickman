// Reusable 2D Card Staging Runtime (v3.0):
//   - Canvas Pool with LRU eviction, capped max tier (1200x2000), and full dispose() (fixes v2.1 VRAM leak!)
//   - Actor & Fx billboard managers
//   - Slope-aligned soft contact shadow (never clips into sloped terrain!)
//   - Helpers: person, blob, lidAt, cue, viewOf, light2D
import * as THREE from "three";
import { Pen, bodyFront, bodySide, fxShadow, fxContact, type Outfit, type FrontOpts, type SideOpts } from "./toon/core";
import { drawCartoonBody, type CartoonOutfit, type CartoonOpts } from "./toon/cartoon";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";
import type { LightName } from "./lights";
import { FPS } from "./format";

type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number; lastUsed: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };

const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { cv, tex, w, h, lastUsed: 0 };
};

/** Canvas2D texture pool with LRU eviction & explicit dispose() so 10-minute renders stay lean on VRAM. */
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  private tick = 0;
  private maxFree: number;

  constructor(maxFree = 48) {
    this.maxFree = maxFree;
  }

  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void): Req {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }

  flush() {
    this.tick++;
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) {
      const l = want.get(r.key);
      if (l) l.push(r);
      else want.set(r.key, [r]);
    }
    for (const [key, e] of this.live) {
      if (!want.has(key)) {
        this.live.delete(key);
        this.free.push(e);
      }
    }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0];
        const i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, e.w, e.h);
        g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      e.lastUsed = this.tick;
      for (const r of rs) r.tex = e.tex;
    }
    // LRU eviction on free pool so unused high-res canvases don't accumulate indefinitely
    if (this.free.length > this.maxFree) {
      this.free.sort((a, b) => a.lastUsed - b.lastUsed);
      const drop = this.free.splice(0, this.free.length - this.maxFree);
      for (const d of drop) {
        d.tex.dispose();
        d.cv.width = d.cv.height = 1;
      }
    }
    this.reqs = [];
  }

  dispose() {
    for (const e of this.live.values()) { e.tex.dispose(); e.cv.width = e.cv.height = 1; }
    for (const e of this.free) { e.tex.dispose(); e.cv.width = e.cv.height = 1; }
    this.live.clear();
    this.free = [];
    this.reqs = [];
  }
}

const makeBlankTex = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 2;
  return new THREE.CanvasTexture(c);
};

export const SU = 0.00216;
const BODY_GEO = (() => {
  const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU);
  g.translate(0, (975 - 500) * SU, 0);
  return g;
})();
const CARD_GEO = new THREE.PlaneGeometry(1, 1);

export class Actor {
  mesh: THREE.Mesh;
  mat: THREE.MeshLambertMaterial;
  dmat: THREE.MeshDepthMaterial;
  r: Req | null = null;
  private blank: THREE.CanvasTexture;

  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY_GEO) {
    this.blank = makeBlankTex();
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: this.blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => {
      const rt = r.getRenderTarget();
      CARD_K.uPx.value = rt ? Math.min(rt.width, rt.height) / 1080 : Math.min(r.domElement.width, r.domElement.height) / 1080;
    };
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ";
    this.mesh.renderOrder = 1;
    this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }

  bind() {
    const t = this.r?.tex;
    if (t) { this.mat.map = t; this.dmat.map = t; }
  }

  dispose() {
    this.mat.dispose();
    this.dmat.dispose();
    this.blank.dispose();
  }
}

export class Fx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  soft: THREE.MeshBasicMaterial;
  blob: THREE.MeshBasicMaterial;
  r: Req | null = null;
  private blank: THREE.CanvasTexture;

  constructor(parent: THREE.Object3D) {
    this.blank = makeBlankTex();
    this.mat = new THREE.MeshBasicMaterial({ map: this.blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: this.blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(this.blank);
    this.mesh = new THREE.Mesh(CARD_GEO, this.mat);
    this.mesh.visible = false;
    this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }

  use(soft: boolean) {
    this.mesh.material = soft ? this.soft : this.mat;
  }

  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t;
      this.mesh.material = this.blob;
      this.mesh.renderOrder = 0.5;
    } else {
      this.mat.map = t;
      this.soft.map = t;
      this.mesh.renderOrder = 0;
    }
  }

  dispose() {
    this.mat.dispose();
    this.soft.dispose();
    this.blob.dispose();
    this.blank.dispose();
  }
}

export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; roll?: number; size?: [number, number, number];
};
export type FxPlace = {
  key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number;
  w: number; h: number; flat?: boolean; normal?: [number, number, number]; rot?: number; soft?: boolean;
};
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; fwd: THREE.Vector3; sun?: THREE.Vector3 };
export type Stage = { places: Place[]; fx: FxPlace[] };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
export const q = (v: number, n = 120) => Math.round(v * n) / n;

/** Capped canvas tiers (max 1200x2000 -> saves >55% texture upload bandwidth vs 1800x3000 with identical 2K sharpness!). */
export const tier = (d: number): [number, number, number] =>
  d < 3.6 ? [1200, 2000, 2.0] : d < 7.5 ? [900, 1500, 1.5] : d < 16 ? [480, 800, 0.8] : d < 45 ? [240, 400, 0.4] : [150, 250, 0.25];

const LEAD = 2 / FPS;
const LID = [0.5, 1, 1, 0.5];
export const lidAt = (t: number, i: number) => {
  const f = Math.round(t * FPS);
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13));
  }
  return 0;
};

export const cue = <T,>(t: number, list: [number, T][]): T => {
  let e = list[0][1];
  for (const [ts, x] of list) if (t >= ts - LEAD) e = x;
  return e;
};

export const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return {
    side: Math.abs(c) < 0.57,
    mirror: dx * cam.right.x + dz * cam.right.z < 0,
    fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20,
  };
};

const tmpV = new THREE.Vector3();
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

export type Who = { i: number; o: Outfit; okey: string };

export function person(
  cam: CamInfo,
  who: Who,
  x: number,
  y: number,
  z: number,
  view: { side: boolean; mirror: boolean },
  fo: FrontOpts,
  so: SideOpts,
  scale = 1,
  roll = 0,
  sun = new THREE.Vector3(0.5, 0.75, -0.4).normalize()
): Place {
  const d = cam.pos.distanceTo(tmpV.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror;
  const sx = sun.dot(cam.right) * (mirror ? -1 : 1), sy = -sun.y;
  const light = Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
  const seed = ((who.i * 5 + 3) % 7) + 1;
  const f2: FrontOpts = { ...fo, light, seed };
  const s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return { key, x, y, z, scale, mirror, roll, draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)), size: [w, h, k] };
}

export type CartoonWho = { i: number; o: CartoonOutfit; okey: string };

/** Places a v3.0 Modern 2D Vector Cartoon character (`cartoon.ts`) into the 3D Stage with automatic LOD tier & cache key.
 * When `opts.pose === "sleep"` and `roll === 0`, automatically lays the card horizontally at 1:1 full scale so `(x, y, z)` is the bed/sofa surface center! */
export function cartoonPerson(
  cam: CamInfo,
  who: CartoonWho,
  x: number,
  y: number,
  z: number,
  opts: CartoonOpts,
  scale = 1,
  roll = 0,
  mirror = false
): Place {
  const dir = opts.facing ?? 1;
  let px = x, py = y, r = roll;
  if (opts.pose === "sleep" && roll === 0) {
    r = dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    px = x + 385 * SU * scale * dir;
    py = y + 86 * SU * scale;
  }
  const d = cam.pos.distanceTo(tmpV.set(px, py + 0.8, z)) / scale;
  const [w, h, k] = tier(d);
  const seed = ((who.i * 5 + 3) % 7) + 1;
  const o2: CartoonOpts = { ...opts, seed };
  const key = `C|${who.okey}|${fkey(o2)}`;
  return { key, x: px, y: py, z, scale, mirror, roll: r, draw: (p) => drawCartoonBody(p, who.o, o2), size: [w, h, k] };
}

/** Slope-aware soft radial contact shadow (works cleanly on both flat floors AND sloped heightmap terrain!). */
export function softShadowBlob(
  out: Stage,
  x: number,
  y: number,
  z: number,
  scale = 1,
  normal: [number, number, number] = [0, 1, 0],
  alpha = 0.42
) {
  out.fx.push({
    key: `softContact_${alpha.toFixed(2)}`,
    cw: 128,
    ch: 128,
    draw: (p) => {
      const g = p.g;
      const gr = g.createRadialGradient(64, 64, 8, 64, 64, 58);
      gr.addColorStop(0, `rgba(24, 18, 44, ${alpha})`);
      gr.addColorStop(0.55, `rgba(24, 18, 44, ${(alpha * 0.5).toFixed(3)})`);
      gr.addColorStop(1, "rgba(24, 18, 44, 0)");
      g.fillStyle = gr;
      g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
    },
    x: x + normal[0] * 0.06,
    y: y + normal[1] * 0.06,
    z: z + normal[2] * 0.06,
    w: 1.05 * scale,
    h: 0.9 * scale,
    flat: true,
    normal,
    soft: true,
  });
}

export { fxShadow, fxContact };
export type { LightName };
