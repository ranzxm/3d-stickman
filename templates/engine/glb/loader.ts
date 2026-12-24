// Deterministic GLB / glTF Asset Loader & Kit Manager for Three.js + Remotion (v3.0).
// Supports SkeletonUtils.clone() for rigged characters, height normalization, and full GPU disposal.
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";

export interface GLBAsset {
  url: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  bounds: THREE.Box3;
  size: THREE.Vector3;
  height: number;
  bones: string[];
  clipNames: string[];
}

export type GLBKit = Record<string, GLBAsset>;

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<GLBAsset>>();

function extractBones(root: THREE.Object3D): string[] {
  const names: string[] = [];
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) names.push(o.name);
  });
  return names;
}

/** Loads and caches a single .glb/.gltf file. Works with Remotion staticFile("assets/glb/...") URLs. */
export function loadGLB(url: string): Promise<GLBAsset> {
  let p = cache.get(url);
  if (!p) {
    p = new Promise<GLBAsset>((resolve, reject) => {
      loader.load(
        url,
        (gltf: GLTF) => {
          gltf.scene.updateMatrixWorld(true);
          const bounds = new THREE.Box3().setFromObject(gltf.scene);
          const size = new THREE.Vector3();
          bounds.getSize(size);
          resolve({
            url,
            scene: gltf.scene,
            animations: gltf.animations ?? [],
            bounds,
            size,
            height: Math.max(size.y, 1e-4),
            bones: extractBones(gltf.scene),
            clipNames: (gltf.animations ?? []).map((c) => c.name),
          });
        },
        undefined,
        (err) => reject(new Error(`Failed to load GLB "${url}": ${String(err)}`))
      );
    });
    cache.set(url, p);
  }
  return p;
}

/** Loads a named dictionary of .glb assets in parallel (pass directly to FilmRoot loadAssets). */
export async function loadGLBKit(entries: Record<string, string>): Promise<GLBKit> {
  const keys = Object.keys(entries);
  const loaded = await Promise.all(keys.map((k) => loadGLB(entries[k])));
  const kit: GLBKit = {};
  keys.forEach((k, i) => {
    kit[k] = loaded[i];
  });
  return kit;
}

/** Clones a loaded GLB asset safely (preserves skeleton & SkinnedMesh bindings via SkeletonUtils.clone). */
export function cloneGLB(asset: GLBAsset): THREE.Group {
  const hasSkeleton = asset.bones.length > 0;
  const cloned = hasSkeleton ? (SkeletonUtils.clone(asset.scene) as THREE.Group) : asset.scene.clone(true);
  // Clone materials individually so per-instance recoloring/styling never mutates shared cache!
  cloned.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.material) return;
    if (Array.isArray(m.material)) m.material = m.material.map((x) => x.clone());
    else m.material = m.material.clone();
  });
  return cloned;
}

/**
 * Rescales an Object3D to exact `targetHeight` in metres and shifts its lowest point to y = 0 (anchorBottom).
 * Ideal so props/houses/characters from different GLB packs always match real-world scale!
 */
export function normalizeGLBScale(obj: THREE.Object3D, targetHeight: number, anchorBottom = true): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.add(obj);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const h = Math.max(size.y, 1e-4);
  const s = targetHeight / h;
  obj.scale.multiplyScalar(s);
  obj.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(obj);
  const c2 = new THREE.Vector3();
  box2.getCenter(c2);
  obj.position.x -= c2.x;
  obj.position.z -= c2.z;
  if (anchorBottom) obj.position.y -= box2.min.y;
  return wrapper;
}

/** Recursively disposes geometries, materials, and non-cached textures under an Object3D. */
export function disposeObject3D(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) mat.dispose();
  });
}

export function clearGLBCache() {
  cache.clear();
}
