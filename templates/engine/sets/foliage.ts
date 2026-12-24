// Stylized Leaf-Cluster Foliage Builder (Ghibli / Blender-EEVEE technique):
//   - Single batched InstancedMesh of alpha-tested painted leaf-cluster sprig cards
//   - customDepthMaterial casts REAL dappled leafy shadows onto roofs, walls, and terrain!
//   - Bark-textured branching shade trees, organic bushes, 3D grass tufts, and glossy veined banana plants.
import * as THREE from "three";
import { rng, ctex } from "../paint";

const makeBarkTex = () =>
  ctex("barkFurrowV3", 256, 512, (g, r) => {
    g.fillStyle = "#6c5240";
    g.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 420; i++) {
      const x = r() * 256, y = r() * 512, w = 2 + r() * 5, h = 40 + r() * 110;
      g.fillStyle = r() < 0.55 ? "rgba(42,28,18,0.34)" : "rgba(138,112,90,0.22)";
      g.fillRect(x, y, w, h);
    }
  });

const getLeafClusterTex = () =>
  ctex("leafClusterV3", 256, 256, (g, r) => {
    g.clearRect(0, 0, 256, 256);
    const leaves: Array<{ x: number; y: number; rx: number; ry: number; a: number; tone: number }> = [];
    for (let i = 0; i < 30; i++) {
      const ang = (i / 30) * Math.PI * 2 + (r() - 0.5) * 0.4;
      const rad = i < 7 ? r() * 34 : 30 + r() * 68;
      leaves.push({
        x: 128 + Math.cos(ang) * rad,
        y: 128 + Math.sin(ang) * rad,
        rx: 20 + r() * 14,
        ry: 11 + r() * 8,
        a: ang + (r() - 0.5) * 0.8,
        tone: r(),
      });
    }
    leaves.sort((a, b) => a.tone - b.tone);
    for (const lf of leaves) {
      g.save();
      g.translate(lf.x, lf.y);
      g.rotate(lf.a);
      const R = Math.round(135 + lf.tone * 75);
      const G = Math.round(180 + lf.tone * 65);
      const B = Math.round(92 + lf.tone * 45);
      g.fillStyle = `rgb(${R},${G},${B})`;
      g.beginPath();
      g.moveTo(-lf.rx, 0);
      g.quadraticCurveTo(0, -lf.ry, lf.rx, 0);
      g.quadraticCurveTo(0, lf.ry, -lf.rx, 0);
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(40,80,25,0.28)";
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-lf.rx * 0.7, 0);
      g.lineTo(lf.rx * 0.6, 0);
      g.stroke();
      g.restore();
    }
  });

const getBananaLeafTex = () =>
  ctex("bananaLeafV3", 256, 512, (g) => {
    const gr = g.createLinearGradient(0, 0, 256, 0);
    gr.addColorStop(0, "#2f7429");
    gr.addColorStop(0.45, "#429036");
    gr.addColorStop(0.5, "#78b848");
    gr.addColorStop(0.55, "#429036");
    gr.addColorStop(1, "#2a6924");
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 512);
    g.strokeStyle = "rgba(18,52,18,0.22)";
    g.lineWidth = 2;
    for (let y = 10; y < 512; y += 14) {
      g.beginPath(); g.moveTo(128, y); g.lineTo(0, y - 18); g.stroke();
      g.beginPath(); g.moveTo(128, y); g.lineTo(256, y - 18); g.stroke();
    }
  });

function createLeafCardGeo(): THREE.BufferGeometry {
  const p1 = new THREE.PlaneGeometry(1, 1).toNonIndexed();
  const p2 = new THREE.PlaneGeometry(1, 1);
  p2.rotateY(Math.PI * 0.42);
  p2.rotateX(0.24);
  const nb = p2.toNonIndexed();
  const pa = p1.attributes.position.array as Float32Array, pb = nb.attributes.position.array as Float32Array;
  const ua = p1.attributes.uv.array as Float32Array, ub = nb.attributes.uv.array as Float32Array;
  const pos = new Float32Array(pa.length + pb.length);
  pos.set(pa, 0); pos.set(pb, pa.length);
  const uv = new Float32Array(ua.length + ub.length);
  uv.set(ua, 0); uv.set(ub, ua.length);
  const norm = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) { norm[i] = 0; norm[i + 1] = 0.92; norm[i + 2] = 0.38; }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  p1.dispose(); p2.dispose(); nb.dispose();
  return g;
}

interface LeafSprig { pos: THREE.Vector3; quat: THREE.Quaternion; scale: number; color: THREE.Color }

/** Collects bushes & shade trees across a scene and builds ONE GPU-instanced leaf-cluster canopy mesh. */
export class FoliageBuilder {
  private sprigs: LeafSprig[] = [];
  private trunks = new THREE.Group();
  private barkMat = new THREE.MeshStandardMaterial({ map: makeBarkTex(), roughness: 0.92 });

  addBush(x: number, y: number, z: number, rad = 0.85, seed = 11) {
    const r = rng(seed);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(rad * 0.56, 12, 10),
      new THREE.MeshStandardMaterial({ color: "#224a18", roughness: 0.95 })
    );
    core.position.set(x, y + rad * 0.42, z);
    core.scale.set(1.1, 0.78, 1.0);
    core.castShadow = true;
    this.trunks.add(core);

    const pal = [new THREE.Color("#4f9133"), new THREE.Color("#3c7828"), new THREE.Color("#60a53e"), new THREE.Color("#2f6320")];
    for (let i = 0; i < 42; i++) {
      const phi = Math.acos(1 - r() * 0.92), theta = r() * Math.PI * 2;
      const rr = rad * (0.45 + r() * 0.52);
      const px = x + Math.sin(phi) * Math.cos(theta) * rr * 1.15;
      const py = y + rad * 0.16 + Math.cos(phi) * rr * 0.85;
      const pz = z + Math.sin(phi) * Math.sin(theta) * rr;
      const col = pal[Math.floor(r() * pal.length)].clone();
      col.multiplyScalar(0.76 + 0.36 * Math.min(1, Math.max(0, (py - y) / (rad * 1.1))));
      this.sprigs.push({
        pos: new THREE.Vector3(px, py, pz),
        quat: new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.2, r() * Math.PI * 2, (r() - 0.5) * 1.2)),
        scale: rad * (0.48 + r() * 0.28),
        color: col,
      });
    }
  }

  addShadeTree(x: number, y: number, z: number, h = 7.6, seed = 21) {
    const r = rng(seed);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const trunkH = h * 0.62;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, trunkH, 12), this.barkMat);
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = trunk.receiveShadow = true;
    g.add(trunk);

    const centers: Array<[number, number, number, number]> = [[0, h * 0.78, 0, 2.2]];
    for (let b = 0; b < 3; b++) {
      const ba = (b / 3) * Math.PI * 2 + r() * 0.6;
      const blen = h * 0.32;
      const bx = Math.cos(ba) * blen * 0.65, bz = Math.sin(ba) * blen * 0.65, by = trunkH * 0.85 + blen * 0.55;
      const dir = new THREE.Vector3(bx, by - trunkH * 0.78, bz);
      const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, dir.length(), 8), this.barkMat);
      bm.position.set(bx * 0.5, trunkH * 0.78 + (by - trunkH * 0.78) * 0.5, bz * 0.5);
      bm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      bm.castShadow = true;
      g.add(bm);
      centers.push([bx * 1.15, by + 0.55, bz * 1.15, 1.65 + r() * 0.4]);
    }
    this.trunks.add(g);

    const pal = [new THREE.Color("#458430"), new THREE.Color("#366f26"), new THREE.Color("#549639"), new THREE.Color("#29581e")];
    for (const [ox, oy, oz, rad] of centers) {
      for (let i = 0; i < 40; i++) {
        const u = r() * 2 - 1, th = r() * Math.PI * 2, sr = Math.sqrt(Math.max(0, 1 - u * u));
        const d = rad * (0.35 + 0.65 * Math.cbrt(r()));
        const px = x + ox + sr * Math.cos(th) * d * 1.15;
        const py = y + oy + u * d * 0.78;
        const pz = z + oz + sr * Math.sin(th) * d * 1.15;
        const col = pal[Math.floor(r() * pal.length)].clone();
        col.multiplyScalar(0.72 + 0.42 * Math.min(1, Math.max(0, (py - (y + oy - rad)) / (rad * 2))));
        this.sprigs.push({
          pos: new THREE.Vector3(px, py, pz),
          quat: new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.4, r() * Math.PI * 2, (r() - 0.5) * 1.4)),
          scale: 0.95 + r() * 0.55,
          color: col,
        });
      }
    }
  }

  build(parent: THREE.Object3D): THREE.Group {
    const out = new THREE.Group();
    out.add(this.trunks);
    if (this.sprigs.length > 0) {
      const leafTex = getLeafClusterTex();
      const geo = createLeafCardGeo();
      const mat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.82 });
      const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide });
      const inst = new THREE.InstancedMesh(geo, mat, this.sprigs.length);
      inst.customDepthMaterial = depthMat;
      inst.castShadow = inst.receiveShadow = true;
      const dm = new THREE.Object3D();
      for (let i = 0; i < this.sprigs.length; i++) {
        const s = this.sprigs[i];
        dm.position.copy(s.pos); dm.quaternion.copy(s.quat); dm.scale.setScalar(s.scale); dm.updateMatrix();
        inst.setMatrixAt(i, dm.matrix);
        inst.setColorAt(i, s.color);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      out.add(inst);
    }
    parent.add(out);
    return out;
  }
}

/** Builds a curved V-grooved veined banana plant (great for Nusantara/tropical sets). */
export function buildBananaPlant(x: number, y: number, z: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  const stemM = new THREE.MeshStandardMaterial({ color: "#4e6d34", roughness: 0.76 });
  const leafM = new THREE.MeshStandardMaterial({ map: getBananaLeafTex(), roughness: 0.28, metalness: 0.04, side: THREE.DoubleSide });

  const makeLeafGeo = (length: number, maxWidth: number, archDrop: number) => {
    const geo = new THREE.PlaneGeometry(maxWidth, length, 8, 16);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i);
      const t = Math.max(0.001, Math.min(1, (py + length * 0.5) / length));
      const widthEnv = Math.sin(Math.pow(t, 0.58) * Math.PI);
      const nx = Math.abs(px) / (maxWidth * 0.5);
      pos.setXYZ(i, px * (0.14 + 0.86 * widthEnv), Math.sin(t * Math.PI * 0.72) * 0.36 - archDrop * t * t + nx * 0.08 * widthEnv, t * length);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const geoA = makeLeafGeo(1.72, 0.54, 0.72), geoB = makeLeafGeo(1.38, 0.44, 0.52);

  for (const s of [
    { dx: 0, dz: 0, h: 1.52, leanX: -0.06, leanZ: 0.08, big: true },
    { dx: 0.38, dz: 0.14, h: 1.18, leanX: 0.12, leanZ: 0.06, big: false },
    { dx: -0.28, dz: 0.2, h: 0.96, leanX: -0.14, leanZ: 0.1, big: false },
  ]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.125, s.h, 10), stemM);
    trunk.position.set(s.dx, s.h * 0.5, s.dz); trunk.rotation.set(s.leanZ, 0, s.leanX); trunk.castShadow = true;
    g.add(trunk);
    const n = s.big ? 8 : 6;
    for (let i = 0; i < n; i++) {
      const lf = new THREE.Mesh(s.big ? geoA : geoB, leafM);
      lf.position.set(s.dx, s.h - 0.08 + (i % 2) * 0.12, s.dz);
      lf.rotation.order = "YXZ";
      lf.rotation.set(-0.28 + (i % 3) * 0.16, (i / n) * Math.PI * 2 + s.dx * 3.1, 0);
      lf.castShadow = lf.receiveShadow = true;
      g.add(lf);
    }
  }
  return g;
}

/** Places 3D grass blade tufts at explicit (x, y, z) points via one InstancedMesh. */
export function buildGrassTufts(points: Array<[number, number, number]>, seed = 101, color = "#4e9430"): THREE.InstancedMesh {
  const r = rng(seed);
  const geo = new THREE.ConeGeometry(0.028, 0.26, 4).translate(0, 0.13, 0);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.78 });
  const mesh = new THREE.InstancedMesh(geo, mat, points.length * 3);
  const dm = new THREE.Object3D();
  let idx = 0;
  for (const [x, y, z] of points) {
    for (let k = 0; k < 3; k++) {
      dm.position.set(x + (r() - 0.5) * 0.12, y, z + (r() - 0.5) * 0.12);
      dm.rotation.set((r() - 0.5) * 0.45, r() * Math.PI * 2, (r() - 0.5) * 0.45);
      dm.scale.setScalar(0.75 + r() * 0.65);
      dm.updateMatrix();
      mesh.setMatrixAt(idx++, dm.matrix);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  return mesh;
}
