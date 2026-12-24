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
    let out: THREE.Mesh;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
      const sm = m as THREE.SkinnedMesh;
      const om = new THREE.SkinnedMesh(smoothGeo, outlineMat);
      om.bind(sm.skeleton, sm.bindMatrix);
      out = om;
    } else {
      out = new THREE.Mesh(smoothGeo, outlineMat);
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

/** Harmonizes materials, shadows, and optional character outlines of any loaded GLB into the active VisualStyle. */
export function stylizeGLB(root: THREE.Object3D, opts: StylizeGLBOptions) {
  const [rMin, rMax] = opts.roughnessRange ?? [0.44, 0.88];
  const castShadow = opts.castShadow ?? true;
  const receiveShadow = opts.receiveShadow ?? true;

  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.__isOutline) return;
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    if (opts.noInk) m.layers.set(NOINK);

    const convert = (mat: THREE.Material): THREE.Material => {
      const src = mat as THREE.MeshStandardMaterial;
      if (opts.style === "toon2d") {
        // Convert PBR material -> Two-Tone Lambert so GLB assets match classic Vasa ink shading!
        return twoTone(
          new THREE.MeshLambertMaterial({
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
      }
      // "stylized3d" mode: keep clean MeshStandardMaterial, calibrate roughness/metalness for soft Blender-EEVEE look
      if (src.isMeshStandardMaterial) {
        src.roughness = THREE.MathUtils.clamp(src.roughness ?? 0.72, rMin, rMax);
        src.metalness = THREE.MathUtils.clamp(src.metalness ?? 0.04, 0, 0.45);
        src.envMapIntensity = 0.65;
        return src;
      }
      return new THREE.MeshStandardMaterial({
        color: src.color ? src.color.clone() : new THREE.Color("#ffffff"),
        map: src.map ?? null,
        roughness: 0.74,
        metalness: 0.04,
        side: src.side,
      });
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
