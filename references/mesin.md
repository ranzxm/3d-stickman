# Peta Mesin `3d-stickman` v3.0 (`templates/engine/` & `templates/starter/`)

Arsitektur v3.0 memisahkan **Mesin Inti (`templates/engine/`)** yang tidak perlu diedit per film dari **Kode Cerita (`templates/starter/` → `src/videos/active/`)** dan **Referensi Regresi (`templates/examples/vasa/`)**.

---

## 1. Struktur File Mesin Inti (`templates/engine/`)

| Modul | Isi & Tanggung Jawab |
| :--- | :--- |
| `format.ts` | `Format` (`"9:16" \| "16:9"`), `VisualStyle` (`"stylized3d" \| "toon2d"`), `FPS = 30`, `dimensionsFor()`. |
| `FilmRoot.tsx` | Komposisi Remotion reusable dual-style (`stylized3d`: PMREM sky IBL + soft PCF shadows + HDR Bloom + ACES Filmic + DOF; `toon2d`: `InkPass` + `LensBlur` + `Bloom` + `Neutral` + `Grade`). Sinkronisasi uniform per layer saat crossfade, `dispose()` penuh, bypass `LensBlur` otomatis saat `cInf < 0.25`, serta transisi `FLASHES[]`, `fadeBlack`, `irisWipe`. |
| `lights.ts` & `grade.ts` | **5 Preset Cahaya:** `day`, `golden`, `overcast`, `night`, `space` (termasuk `stars` untuk langit malam/antariksa). |
| `shade.ts` & `cardshade.ts` | Shading dua-nada `TWO_TONE` + **8 lampu lokal toon (`setLocalLights`)** + cache `untone()`; `cardShade()` dengan `uChinV`/`uHeadV` dan rim inklusif untuk semua warna kulit `SKINS[0..5]`. |
| `ink.ts`, `lensblur.ts`, `paint.ts`, `build.ts` | Garis tinta dunia (`NOINK`), DOF teroptimasi + film grain, tekstur Canvas2D HD, dan pembangun geometri `Batch`/`boxGeo`/`quad`/`house`/`prop`/`setSight` (bersih dari dead code lama). |
| `timeline.ts` | Helper kamera & storyboard: `smooth`, `clamp01`, `pushK`, `dolly`, `zoom`, `runCamKeys`, `kickAt`, `makeTimelineHelpers()` (menghasilkan `layersAt`, `camAt`, `dofAt(f, shotId)`, `flashAlphaAt`, `fadeBlackAlphaAt`, `irisAt`, `exportShotsMeta()`). |
| `stage.ts` | Runtime 2D billboard: `Pool` (dengan **LRU eviction**, cap `1200×2000`, dan `dispose()`), `Actor`, `Fx`, **`cartoonPerson`** (default modern v3.0), `person` (stickman klasik), `softShadowBlob` (sejajar lereng), `lidAt`, `cue`, `viewOf`. |
| `glb/` | **`loader.ts`:** `loadGLB`, `loadGLBKit` (dengan **`MeshoptDecoder`** bawaan), `cloneGLB` (`SkeletonUtils.clone`), `normalizeGLBScale`, `disposeObject3D`. **`stylize.ts`:** `stylizeGLB` (`stylized3d` matte-satin / `toon2d`), `smoothMeshNormals` (material-aware), `hideMaterials`, `addInvertedHullOutline` (mendukung `SkinnedMesh`!), `recolorMaterials`. **`characterRig.ts`:** `RiggedCharacter` (`poseClip`, `poseHumanoid`, `addClipsFrom`, `findBone`, `attachToBone`, `offsetBone`, `mountFaceDecal`). |
| `sets/` | **`terrain.ts`:** `buildTerrainMesh`, `hillsHeight`/`terraceHeight`/`coastHeight`/`roadCorridorHeight`/`craterHeight`, `terrainNormal`, `snapToTerrain`, `addFoundationPlinth`. **`water.ts`:** `createStylizedWater` (*Anisotropic Multi-Wave Fresnel*). **`foliage.ts`:** `FoliageBuilder` (*leaf-cluster* `InstancedMesh` + `customDepthMaterial` dappled shadow), `buildBananaPlant`, `buildGrassTufts`. **`weather.ts`:** `WeatherSystem` (`rain`/`snow`/`leaves`/`fireflies`). **`interior.ts`:** `CutawayRoom`. |
| `toon/` | **`cartoon.ts` (Default v3.0):** `drawCartoonBody()` — karakter kartun 2D vektor modern dengan **2-Pass Union Silhouette** (bahu/lengan & pinggul/celana mulus tanpa garis potongan) + **2-Bone IK** (`ik2D`), telinga & leher, tangan 5 jari, sneakers/kaus kaki (`barefoot`), 11 rambut/topi (`helmet` bervisor), 7 atasan, 4 bawahan, 13 pose deterministik (`idle`, `walk`, `walk_wave`, `sprint`, `jump_joy`, `shock_talk`, `think`, `cross_grumpy`, `talk`, `wave`, `sit`, `drive`, `sleep`), ekspresi `sleep`/`snore`. **`core.ts`:** stickman klasik kepala kacang (24 ekspresi, 40 rambut/topi termasuk hijab berlapis+ciput+bros, 23 gaya pakaian, lengan baju pendek/panjang, tangan mitten/berjari, sandal/sneakers, 32 prop, 15 gestur, `diverseFolk()`, 37 `fx*` termasuk `fxZzz`). **`viseme.ts`:** `speakerAt`, `visemeAt`, `talkAt`, `talkTiltAt`, `drawFaceOverlay`. **`back.ts`:** `bodyBack` & `bodyAction`. **`animals.ts`:** `drawAnimal`. |

---

## 2. File yang Diedit Untuk Film Baru (`src/videos/active/`)

Saat Anda menjalankan `bun scripts/init.mjs <folder-proyek>`, seluruh mesin disalin ke `src/engine/` (jangan diubah) dan Anda hanya perlu mengisi 4 file cerita di `src/videos/active/`:
1. **`format.ts`:** Pilih `FORMAT` (`"9:16"` atau `"16:9"`) dan `STYLE` (`"stylized3d"` atau `"toon2d"`).
2. **`story.ts`:** Isi `SHOTS`, `CAMS`, `KICKS`, `XFADE`, `FLASHES`, `DOF`, dan ekspor lewat `makeTimelineHelpers()` (untuk video > 2 menit, pecah ke `bab1.ts`, `bab2.ts`, ... lalu gabungkan ke `SHOTS`/`CAMS`/`DOF`).
3. **`world.ts`:** Deklarasikan `GLB_ASSETS`, susun terrain + air + foliage + cuaca + bangunan/aset `.glb` + lampu lokal.
4. **`cast.ts`:** Staging karakter `.glb` (`RiggedCharacter`) dan/atau karakter 2D (`stage2D()`), lip-sync viseme dari `voice/dialogue_timeline.json` & `voice/words.json`, serta kombo efek `fx*`.
