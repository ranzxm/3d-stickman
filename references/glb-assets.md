# Panduan Hybrid `.glb` — Aset Dunia & Rig Karakter 3D (`engine/glb/` & `scripts/assets.mjs`)

Arsitektur **Hybrid Three.js + `.glb`** di v3.0 memungkinkan kualitas visual 3D bergaya *Blender EEVEE* **tanpa perlu menginstal Blender** di mesin render.

---

## 1. Sumber Aset `.glb` (100% Gratis / Drop-In)

1. **Sinkronisasi Starter Otomatis:**
   ```powershell
   bun run assets:sync
   ```
   Mengunduh starter aset `.glb` open-source/CC0 ke `public/assets/glb/` dan memperbarui `public/assets/glb/manifest.json`.
2. **Paket CC0 Gaya Stylized (Tinggal Taruh ke `public/assets/glb/`):**
   - **Kenney Assets (CC0):** `kenney.nl/assets` — *Nature Kit*, *City Kit*, *Fantasy Town*, *Furniture Kit*, *Car Kit*.
   - **Quaternius (CC0):** `quaternius.com/packs/` — *Stylized Nature*, *Ultimate Modular Characters (rigged)*, *Cute Animals*, *Buildings*.
   - **KayKit (CC0):** `kaylousberg.itch.io` — *Character Packs (rigged + animasi)*, *City Builder*, *Restaurant*.
   - **Poly Pizza:** `poly.pizza` — prop satuan `.glb` cepat (mobil, kursi, roket, hewan, dll.).
   - **Custom / AI 3D:** file `.glb` dari Blender, Mixamo, Meshy, atau Tripo juga langsung kompatibel!

---

## 2. Inspeksi `.glb` Instan Sebelum Menulis Kode

Jangan menebak nama tulang (*bone*), nama klip animasi, atau nama material! Jalankan:
```powershell
bun run assets:inspect public/assets/glb/characters/robot_expressive.glb
```
Perintah ini mem-parse header biner `.glb` dalam <10 ms (tanpa WebGL) dan mencetak JSON berisi:
- `meshes` — daftar nama mesh
- `materials` — daftar nama material (untuk `recolorMaterials()`)
- `bones` — daftar nama tulang (untuk `attachToBone()` & `offsetBone()`)
- `animations` — daftar nama klip animasi (untuk `poseClip()`)
- `size` — dimensi `[width, height, depth]` asli

---

## 3. Memuat & Menyatukan Gaya Aset Dunia `.glb`

```ts
import { staticFile } from "remotion";
import { loadGLBKit, cloneGLB, normalizeGLBScale, stylizeGLB } from "../../engine/glb";
import { snapToTerrain, addFoundationPlinth } from "../../engine/sets";

// 1. Load sekali di loadAssets() FilmRoot
const kit = await loadGLBKit({
  house: staticFile("assets/glb/buildings/cottage.glb"),
  tree: staticFile("assets/glb/nature/oak.glb"),
});

// 2. Clone, samakan tinggi nyata (meter), dan harmonisasi material!
const hObj = normalizeGLBScale(cloneGLB(kit.house), 5.2, true);
stylizeGLB(hObj, { style: "stylized3d", outline: false }); // dunia TANPA outline kasar!
snapToTerrain(hObj, heightFn, 10, -8, { yaw: 0.4 });
addFoundationPlinth(root, 10, heightFn(10, -8), -8, 5.0, 4.5, 4.0, 0.4, "stylized3d");
root.add(hObj);
```

---

## 4. Karakter 3D `.glb` Ber-Tulang (`RiggedCharacter`) + *Outline* + Lip-Sync

```ts
import { RiggedCharacter } from "../../engine/glb";
import { drawFaceOverlay, visemeAt, talkTiltAt } from "../../engine/toon";

// 1. Buat instance karakter ber-tulang dengan skinned inverted-hull outline otomatis!
const hero = new RiggedCharacter(kit.hero, {
  style: "stylized3d",
  height: 1.72,
  outline: true,
  outlineThickness: 0.022,
  palette: { shirt: "#2f4f9a", pants: "#2b3040" }, // anti-kloning!
});

// 2. Pasang topi / properti .glb ke tulang Head atau HandR
if (kit.hat) hero.attachToBone("head", normalizeGLBScale(cloneGLB(kit.hat), 0.35, false), [0, 0.28, 0]);

// 3. (Opsional) Pasang proyeksi wajah 2D ekspresif + lip-sync viseme di kepala!
const updateFace = hero.mountFaceDecal({ bonePattern: "head", radius: 0.22, offset: [0, 0.14, 0.02] });

// 4. Di update(id, f) — 100% deterministik untuk Remotion!
hero.poseClip("Walking", t);
hero.offsetBone("head", 0, 0, THREE.MathUtils.degToRad(talkTiltAt(t, "HERO", TIMELINE)));
updateFace((g, w, h) => drawFaceOverlay(g, w, h, {
  viseme: visemeAt(t, "HERO", TIMELINE, WORDS),
  expr: "grin",
  blush: true,
}));
```

> [!TIP]
> Jika suatu proyek belum menyiapkan `.glb` karakter atau ingin bergaya 2D klasik *Kapal Vasa*, cukup gunakan `STYLE = "toon2d"` atau fallback `stage2D()` — seluruh API `toon/` v2.1 + v3.0 tetap aktif penuh!
