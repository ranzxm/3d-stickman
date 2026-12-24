// Material & Style Harmonizer for Hybrid GLB Assets (v3.0):
//   - Harmonizes any imported .glb into "stylized3d" (soft Blender-EEVEE PBR) or "toon2d" (Vasa two-tone + Ink).
//   - Adds uniform normal-extruded Inverted-Hull Black Outlines to BOTH static meshes AND rigged SkinnedMeshes!
import * as THREE from "three";
import { twoTone } from "../shade";
import { NOINK } from "../ink";
import type { VisualStyle } from "../format";

export interface OutlineOptions {
  thickness?: number;
  color?: string;
  /** Skip meshes whose name matches any of these substrings (e.g. ["eye", "glass", "lens"]). */
  skipNames?: string[];
}

export interface StylizeGLBOptions {
  style: VisualStyle;
  /** Enable inverted-hull black silhouette outline (recommended true for characters, false for world sets). */
  outline?: boolean;
  outlineThickness?: number;
  outlineColor?: string;
  outlineSkip?: string[];
  /**
   * Auto-smooth split flat-shaded vertex normals (in degrees, default 65 for smooth Blender-like shading;
   * set `false` to preserve hard low-poly facets). Works safely on both static Meshes and SkinnedMeshes!
   */
  smoothNormals?: boolean | number;
  /** Hide built-in material slots by substring (e.g. `["face"]` to replace static GLB eyes with 2D animated face decal). */
  hideMaterials?: string[];
  /** Override roughness range in stylized3d mode for cohesive matte-satin look (default [0.45, 0.88]). */
  roughnessRange?: [number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Put meshes on NOINK layer (useful for characters/emissive props in toon2d mode). */
  noInk?: boolean;
}

/**
 * Creates a uniform normal-extruded BackSide outline material that supports BOTH static Meshes and SkinnedMeshes!
 * Because it uses Three's built-in skinning shader chunks via MeshBasicMaterial.onBeforeCompile, the black
 * silhouette follows skeletal animations seamlessly without cracking or lagging behind bones.
 */
export function makeOutlineMaterial(thickness = 0.022, color = "#0b0b12"): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    side: THREE.BackSide,
    fog: true,
  });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uOutlineThickness = { value: thickness };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uOutlineThickness;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n  transformed += normalize( normal ) * uOutlineThickness;"
      );
  };
  mat.customProgramCacheKey = () => `invHullV3_${thickness.toFixed(4)}_${color}`;
  return mat;
}

/**
 * Smooths split flat-shaded vertex normals in-place using a crease-angle threshold (degrees) while
 * preserving `skinIndex` / `skinWeight` and material groups! Turns faceted low-poly GLBs silky-smooth
 * like Blender Shade Smooth + Auto Smooth without altering vertex count or breaking rigging.
 */
export function smoothMeshNormals(geo: THREE.BufferGeometry, creaseAngleDeg = 65): void {
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos) return;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const norm = geo.attributes.normal as THREE.BufferAttribute;

  // Map each vertex index to its material group so hair/clothes normals never bleed into skin!
  const matOf = new Int32Array(pos.count).fill(-1);
  if (geo.groups && geo.groups.length > 0) {
    const idx = geo.index;
    for (const g of geo.groups) {
      const mIdx = g.materialIndex ?? 0;
      const end = g.start + g.count;
      if (idx) {
        for (let k = g.start; k < end; k++) matOf[idx.getX(k)] = mIdx;
      } else {
        for (let k = g.start; k < end; k++) matOf[k] = mIdx;
      }
    }
  }

  const buckets = new Map<string, number[]>();
  const keyOf = (i: number) =>
    `${matOf[i]}_${Math.round(pos.getX(i) * 1e4)}_${Math.round(pos.getY(i) * 1e4)}_${Math.round(pos.getZ(i) * 1e4)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = keyOf(i);
    let arr = buckets.get(k);
    if (!arr) { arr = []; buckets.set(k, arr); }
    arr.push(i);
  }

  const cosThresh = Math.cos((creaseAngleDeg * Math.PI) / 180);
  const out = new Float32Array(pos.count * 3);
  for (const idxs of buckets.values()) {
    if (idxs.length === 1) {
      const i = idxs[0];
      out[i * 3] = norm.getX(i);
      out[i * 3 + 1] = norm.getY(i);
      out[i * 3 + 2] = norm.getZ(i);
      continue;
    }
    for (const i of idxs) {
      const nxi = norm.getX(i), nyi = norm.getY(i), nzi = norm.getZ(i);
      let ax = 0, ay = 0, az = 0;
      for (const j of idxs) {
        const nxj = norm.getX(j), nyj = norm.getY(j), nzj = norm.getZ(j);
        if (nxi * nxj + nyi * nyj + nzi * nzj >= cosThresh) {
          ax += nxj; ay += nyj; az += nzj;
        }
      }
      const len = Math.hypot(ax, ay, az) || 1;
      out[i * 3] = ax / len;
      out[i * 3 + 1] = ay / len;
      out[i * 3 + 2] = az / len;
    }
  }
  geo.setAttribute("normal", new THREE.BufferAttribute(out, 3));
}

/**
 * Computes continuous averaged vertex normals for any geometry (including flat-shaded GLBs with split edges)
 * so inverted-hull normal extrusion never cracks or explodes faces apart!
 */
function buildSmoothOutlineGeometry(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = src.clone();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute | undefined;
  if (!pos || !norm) return geo;

  const acc = new Map<string, [number, number, number]>();
  const keyOf = (i: number) => `${Math.round(pos.getX(i) * 1e4)}_${Math.round(pos.getY(i) * 1e4)}_${Math.round(pos.getZ(i) * 1e4)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = keyOf(i);
    const cur = acc.get(k);
    const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
    if (cur) { cur[0] += nx; cur[1] += ny; cur[2] += nz; }
    else acc.set(k, [nx, ny, nz]);
  }
  const smooth = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = acc.get(keyOf(i))!;
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    smooth[i * 3] = v[0] / len;
    smooth[i * 3 + 1] = v[1] / len;
    smooth[i * 3 + 2] = v[2] / len;
  }
  geo.setAttribute("normal", new THREE.BufferAttribute(smooth, 3));
  return geo;
}

/** Attaches uniform inverted-hull black outline siblings to every eligible Mesh / SkinnedMesh in `root`. */
export function addInvertedHullOutline(root: THREE.Object3D, opts: OutlineOptions = {}) {
  const worldThickness = opts.thickness ?? 0.018;
  const color = opts.color ?? "#0b0b12";
  const skips = (opts.skipNames ?? ["outline", "glass", "lens", "eye", "face_decal", "shadow"]).map((s) => s.toLowerCase());

  root.updateMatrixWorld(true);
  const targets: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    if (m.userData.__isOutline) return;
    const low = m.name.toLowerCase();
    if (skips.some((k) => low.includes(k))) return;
    targets.push(m);
  });

  const ws = new THREE.Vector3();
  const matCache = new Map<string, THREE.MeshBasicMaterial>();
  for (const m of targets) {
    m.getWorldScale(ws);
    const avgScale = Math.max(1e-4, (Math.abs(ws.x) + Math.abs(ws.y) + Math.abs(ws.z)) / 3);
    // Compensate for GLBs exported in cm/mm (so outline thickness is always exact in world metres!)
    const localThick = worldThickness / avgScale;
    const mk = localThick.toFixed(5);
    let outlineMat = matCache.get(mk);
    if (!outlineMat) {
      outlineMat = makeOutlineMaterial(localThick, color);
      matCache.set(mk, outlineMat);
    }

    const smoothGeo = buildSmoothOutlineGeometry(m.geometry);
    // Respect hidden sub-materials (e.g. hidden static GLB "Face") so outline never draws floating dots!
    let finalOutlineMat: THREE.Material | THREE.Material[] = outlineMat;
    if (Array.isArray(m.material) && m.material.some((mt) => mt && !mt.visible)) {
      const hiddenMat = new THREE.MeshBasicMaterial({ visible: false });
      finalOutlineMat = m.material.map((mt) => (mt && !mt.visible ? hiddenMat : outlineMat!));
    } else if (!Array.isArray(m.material) && m.material && !m.material.visible) {
      continue;
    }

    let out: THREE.Mesh;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
      const sm = m as THREE.SkinnedMesh;
      const om = new THREE.SkinnedMesh(smoothGeo, finalOutlineMat);
      om.bind(sm.skeleton, sm.bindMatrix);
      out = om;
    } else {
      out = new THREE.Mesh(smoothGeo, finalOutlineMat);
    }
    out.name = `${m.name}_outline`;
    out.userData.__isOutline = true;
    out.position.copy(m.position);
    out.quaternion.copy(m.quaternion);
    out.scale.copy(m.scale);
    out.castShadow = false;
    out.receiveShadow = false;
    out.layers.set(NOINK);
    m.parent?.add(out);
  }
}

/** Harmonizes materials, shadows, smooth shading, and optional character outlines of any loaded GLB into the active VisualStyle. */
export function stylizeGLB(root: THREE.Object3D, opts: StylizeGLBOptions) {
  const [rMin, rMax] = opts.roughnessRange ?? [0.44, 0.88];
  const castShadow = opts.castShadow ?? true;
  const receiveShadow = opts.receiveShadow ?? true;
  const smoothDeg = opts.smoothNormals === false ? 0 : typeof opts.smoothNormals === "number" ? opts.smoothNormals : 65;
  const hideRules = (opts.hideMaterials ?? []).map((s) => s.toLowerCase());

  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.__isOutline) return;
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    if (opts.noInk) m.layers.set(NOINK);
    if (smoothDeg > 0 && m.geometry) {
      smoothMeshNormals(m.geometry, smoothDeg);
    }

    const convert = (mat: THREE.Material): THREE.Material => {
      const src = mat as THREE.MeshStandardMaterial;
      const hidden = hideRules.length > 0 && hideRules.some((r) => (src.name || "").toLowerCase().includes(r));
      if (opts.style === "toon2d") {
        // Convert PBR material -> Two-Tone Lambert so GLB assets match classic Vasa ink shading!
        const lam = twoTone(
          new THREE.MeshLambertMaterial({
            name: src.name,
            color: src.color ? src.color.clone() : new THREE.Color("#ffffff"),
            map: src.map ?? null,
            alphaTest: src.alphaTest ?? 0,
            transparent: src.transparent ?? false,
            opacity: src.opacity ?? 1,
            side: src.side,
            emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0x000000),
            emissiveMap: src.emissiveMap ?? null,
            emissiveIntensity: src.emissiveIntensity ?? 0,
          })
        );
        if (hidden) lam.visible = false;
        return lam;
      }
      // "stylized3d" mode: keep clean MeshStandardMaterial, calibrate roughness/metalness for soft matte Blender-EEVEE look
      if (src.isMeshStandardMaterial) {
        const mn = (src.name || "").toLowerCase();
        const isMetal =
          (src.metalness ?? 0) > 0.75 ||
          /\b(metal|gold|silver|iron|steel|armor|armour|brass|bronze|chrome)\b/.test(mn);
        const minR = isMetal ? Math.min(rMin, 0.34) : Math.max(rMin, 0.86);
        src.roughness = THREE.MathUtils.clamp(src.roughness ?? 0.90, minR, Math.max(rMax, 0.95));
        src.metalness = isMetal ? THREE.MathUtils.clamp(src.metalness ?? 0.65, 0.35, 0.78) : 0.0;
        src.envMapIntensity = isMetal ? 0.80 : 0.35;
        if (!isMetal && "clearcoat" in src) (src as THREE.MeshPhysicalMaterial).clearcoat = 0;
        if (smoothDeg > 0) src.flatShading = false;
        if (hidden) src.visible = false;
        src.needsUpdate = true;
        return src;
      }
      const std = new THREE.MeshStandardMaterial({
        name: src.name,
        color: src.color ? src.color.clone() : new THREE.Color("#ffffff"),
        map: src.map ?? null,
        roughness: 0.74,
        metalness: 0.04,
        side: src.side,
      });
      if (hidden) std.visible = false;
      return std;
    };

    if (Array.isArray(m.material)) m.material = m.material.map(convert);
    else if (m.material) m.material = convert(m.material);
  });

  if (opts.outline) {
    addInvertedHullOutline(root, {
      thickness: opts.outlineThickness ?? 0.022,
      color: opts.outlineColor ?? "#0b0b12",
      skipNames: opts.outlineSkip,
    });
  }
}

/**
 * Recolors materials inside a GLB by substring/RegExp match against material name or mesh name.
 * Lets one rigged GLB base character produce dozens of unique characters and non-cloned crowds!
 */
export function recolorMaterials(root: THREE.Object3D, palette: Record<string, string>) {
  const rules = Object.entries(palette).map(([k, hex]) => ({ key: k.toLowerCase(), col: new THREE.Color(hex) }));
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.__isOutline) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const mName = m.name.toLowerCase();
    for (const mat of mats) {
      if (!mat) continue;
      const matName = (mat.name || "").toLowerCase();
      for (const r of rules) {
        if (matName.includes(r.key) || mName.includes(r.key)) {
          const colored = mat as THREE.MeshStandardMaterial;
          if (colored.color) colored.color.copy(r.col);
          break;
        }
      }
    }
  });
}
