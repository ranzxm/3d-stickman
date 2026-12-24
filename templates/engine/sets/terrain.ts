// Procedural Heightmap Terrain, Organic Micro-Detail Texture, Slope Snapping & Building Plinths (v3.0).
// Works seamlessly in BOTH "stylized3d" (soft PBR) and "toon2d" (twoTone + InkPass) modes,
// and snaps any GLB or procedural asset cleanly onto sloped ground via snapToTerrain().
import * as THREE from "three";
import { twoTone } from "../shade";
import { ctex, stoneHD } from "../paint";
import { boxGeo, V } from "../build";
import type { VisualStyle } from "../format";

export type HeightFn = (x: number, z: number) => number;
export type TerrainColorFn = (x: number, z: number, y: number, slope: number, out: THREE.Color) => THREE.Color;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const hash2 = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export function noise2(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash2(ix, iz), hash2(ix + 1, iz), ux), lerp(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), ux), uz);
}
export function fbm2(x: number, z: number): number {
  return noise2(x, z) * 0.56 + noise2(x * 2.05 + 7.3, z * 2.05 - 4.1) * 0.29 + noise2(x * 4.1 - 2.2, z * 4.1 + 9.4) * 0.15;
}

// ---- Ready-to-use Biome Height Presets ----
export const flatHeight = (y = 0): HeightFn => () => y;

export const hillsHeight = (amp = 10, river = true): HeightFn => (x, z) => {
  const rolling = (fbm2(x * 0.042 + 3.1, z * 0.042 + 1.4) - 0.3) * amp;
  if (!river) return Math.max(0.2, rolling + 1.2);
  const riverX = Math.sin(z * 0.058) * 8.5 - 1.5;
  const valley = smoothstep(5.0, 16.5, Math.abs(x - riverX));
  return lerp(-2.0, Math.max(0.6, rolling + 1.5), valley);
};

export const terraceHeight = (stepH = 1.05): HeightFn => (x, z) => {
  const slope = (z + 24) * 0.14 + Math.sin(x * 0.08) * 1.2;
  const bgHill = Math.exp(-((x + 26) ** 2 + (z - 50) ** 2) / 900) * 24;
  const raw = slope + bgHill + (fbm2(x * 0.05, z * 0.05) - 0.5) * 1.8 - 1.4;
  if (raw > 0.35 && raw < 9.0) {
    const idx = Math.floor(raw / stepH);
    const frac = raw / stepH - idx;
    return (idx + smoothstep(0.76, 0.96, frac)) * stepH;
  }
  return Math.max(-1.5, raw);
};

export const coastHeight = (): HeightFn => (x, z) => {
  const shoreX = Math.sin(z * 0.07) * 5.5 - 2.0;
  const s = x - shoreX;
  const beach = smoothstep(-8, 6, s) * 2.1 - 1.6;
  const cliff = smoothstep(6, 17, s) * 10.5;
  const top = s > 11 ? (fbm2(x * 0.055, z * 0.055) - 0.4) * 3.2 : 0;
  return beach + cliff + top;
};

export const roadCorridorHeight = (roadZFn: (x: number) => number, roadHalfWidth = 6.5): HeightFn => (x, z) => {
  const flatK = smoothstep(roadHalfWidth, roadHalfWidth + 10, Math.abs(z - roadZFn(x)));
  const slope = (fbm2(x * 0.04 + 5, z * 0.04 + 2) - 0.3) * 5.0;
  return 1.0 + slope * flatK;
};

export const craterHeight = (): HeightFn => (x, z) => {
  const r = Math.hypot(x * 0.06, z * 0.06);
  const bowl = smoothstep(0, 1.1, r) * 5.2 - 2.2;
  const rim = Math.exp(-((r - 1.25) ** 2) / 0.16) * 5.8;
  return bowl + rim + (fbm2(x * 0.08, z * 0.08) - 0.5) * 2.0;
};

/** Computes surface normal of any heightFn(x, z) for slope alignment & contact shadow tilting. */
export function terrainNormal(heightFn: HeightFn, x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  const e = 0.45;
  const dx = (heightFn(x + e, z) - heightFn(x - e, z)) / (2 * e);
  const dz = (heightFn(x, z + e) - heightFn(x, z - e)) / (2 * e);
  return out.set(-dx, 1, -dz).normalize();
}

/** Organic isotropic ground micro-texture (soft organic dabs — never looks like stretched horizontal bars!). */
const organicGroundTex = () =>
  ctex("organicGroundV3", 1024, 1024, (g, r) => {
    g.fillStyle = "#ececec";
    g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 4800; i++) {
      const x = r() * 1024, y = r() * 1024, rx = 3 + r() * 10, ry = 3 + r() * 10;
      g.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.08)" : "rgba(38,44,34,0.07)";
      g.beginPath(); g.ellipse(x, y, rx, ry, r() * Math.PI, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 450; i++) {
      const x = r() * 1024, y = r() * 1024, rad = 14 + r() * 34;
      g.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.04)" : "rgba(30,36,28,0.04)";
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
  });

export interface TerrainMeshOptions {
  centerX?: number;
  centerZ?: number;
  sizeX?: number;
  sizeZ?: number;
  segX?: number;
  segZ?: number;
  tileSize?: number;
  style?: VisualStyle;
  heightFn: HeightFn;
  colorFn?: TerrainColorFn;
}

/** Builds a smooth high-res vertex-colored + micro-textured 3D terrain mesh supporting both visual styles. */
export function buildTerrainMesh(opts: TerrainMeshOptions): THREE.Mesh {
  const cx = opts.centerX ?? 0;
  const cz = opts.centerZ ?? 0;
  const sizeX = opts.sizeX ?? 140;
  const sizeZ = opts.sizeZ ?? 140;
  const segX = opts.segX ?? 110;
  const segZ = opts.segZ ?? 110;
  const tile = opts.tileSize ?? 11;

  const geo = new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + cx;
    const wz = pos.getZ(i) + cz;
    pos.setY(i, opts.heightFn(wx, wz));
    uv.setXY(i, (wx + sizeX * 0.5) / tile, (wz + sizeZ * 0.5) / tile);
  }
  geo.computeVertexNormals();

  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const tmpC = new THREE.Color();
  const defaultColor: TerrainColorFn = (_x, _z, y, slope, out) => {
    if (y < 0.4) return out.set("#dcc798");
    if (slope > 0.26) return out.set("#8e857a");
    return out.set(y > 7 ? "#548a40" : "#67a444");
  };
  const colFn = opts.colorFn ?? defaultColor;

  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + cx, y = pos.getY(i), wz = pos.getZ(i) + cz;
    const c = colFn(wx, wz, y, 1 - norm.getY(i), tmpC);
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));

  const tex = organicGroundTex();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const mat =
    (opts.style ?? "stylized3d") === "toon2d"
      ? twoTone(new THREE.MeshLambertMaterial({ map: tex, vertexColors: true }), 1)
      : new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.92, metalness: 0 });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(cx, 0, cz);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

/** Places any GLB or procedural Object3D cleanly onto terrainY(x, z), with optional slope alignment. */
export function snapToTerrain(
  obj: THREE.Object3D,
  heightFn: HeightFn,
  x: number,
  z: number,
  opts: { yaw?: number; alignSlope?: boolean; slopeStrength?: number; yOffset?: number } = {}
) {
  const y = heightFn(x, z) + (opts.yOffset ?? 0);
  obj.position.set(x, y, z);
  const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), opts.yaw ?? 0);
  if (opts.alignSlope) {
    const n = terrainNormal(heightFn, x, z);
    if ((opts.slopeStrength ?? 1) < 1) n.lerp(new THREE.Vector3(0, 1, 0), 1 - (opts.slopeStrength ?? 1)).normalize();
    const tiltQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    obj.quaternion.copy(tiltQ).multiply(yawQ);
  } else {
    obj.quaternion.copy(yawQ);
  }
}

/** Adds a deep stone foundation plinth under a house/GLB building so it never floats on sloped hills. */
export function addFoundationPlinth(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  depth = 4.0,
  yaw = 0,
  style: VisualStyle = "stylized3d"
): THREE.Mesh {
  const map = stoneHD("plinthStoneV3", ["#aca193", "#9f9486", "#b6ab9e", "#94897c"], "#756a5e");
  const mat =
    style === "toon2d"
      ? twoTone(new THREE.MeshLambertMaterial({ map }))
      : new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0.02 });
  const mesh = new THREE.Mesh(boxGeo(V(-w * 0.52, -depth, -d * 0.52), V(w * 0.52, 0.22, d * 0.52), 2), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
