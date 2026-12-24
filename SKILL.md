---
name: 3d-stickman
description: >-
  3D STICKMAN v3.0: pembuat video cerita kartun 2D modern & stickman di dunia 3D berwarna dengan Three.js + Remotion
  dari voice-over + naskah. Mendukung Dual Style: Dunia 3D Stylized PBR (tanpa Blender, air Fresnel, dedaunan
  leaf-cluster + bayangan bercak daun, lampu lokal & HDR Bloom) + Karakter Kartun 2D Vektor Modern (cartoon.ts dengan
  2-Pass Union Silhouette, tangan 5 jari, celana/pakaian menyatu mulus, sneakers/kaus kaki, 11 gaya rambut/topi+helm, 13 pose dinamis
  (berjalan, berlari 2-Bone IK, duduk, berkendara, tidur), lip-sync viseme) maupun gaya stickman 2D klasik ala Kapal Vasa 1628 (toon2d + InkPass), serta dukungan penuh aset
  3D .glb (MeshoptDecoder, smooth shading, RiggedCharacter). Format 9:16 (default) atau 16:9 (YouTube), durasi sampai
  10 menit, MP4 2K (1440x2560 / 2560x1440) dengan musik orisinal + SFX hasil sintesis. Gunakan skill ini setiap kali
  user ingin video cerita sejarah/sains/komedi/tokoh dengan karakter stickman atau kartun di dunia 3D, menyebut "3d
  stickman", "video kayak Vasa", "kartun 3D stickman", "stickman 3D", atau melampirkan VO untuk dijadikan film kartun
  3D. Seluruh komunikasi dengan user memakai Bahasa Indonesia.
---

# 3D Stickman v3.0 — Film Cerita Kartun Stickman 3D (Hybrid Three.js + `.glb` + Remotion)

Mesin v3.0 memisahkan **`templates/engine/`** (inti murni yang tidak perlu diedit per film), **`templates/starter/`**
(template bersih bebas hardcode Vasa), dan **`templates/examples/vasa/`** (contoh lengkap *Kapal Vasa 1628*, 90 dtk, 2K).
Mendukung **Dual Visual Style** di `src/videos/active/format.ts`:
- **`STYLE = "stylized3d"` (Default v3.0 — Tanpa Blender):** Dunia 3D Stylized PBR ala Blender EEVEE dengan PMREM
  sky IBL lembut, `PointLight`/`SpotLight` fisik + HDR Bloom, air *Anisotropic Fresnel*, terrain `terrainY(x, z)`,
  dedaunan *leaf-cluster* + bayangan bercak daun, cuaca 3D deterministik, dan cutaway interior. Dipasangkan default
  dengan **Karakter Kartun 2D Vektor Modern (`engine/toon/cartoon.ts` / `cartoonPerson()`)** berbayangan siluet nyata
  (2-Pass Union Silhouette tanpa garis potongan bahu/pinggang, telinga+leher, tangan 5 jari, sneakers/kaus kaki, 11 gaya rambut/topi/helm,
  13 pose dinamis termasuk `sit`/`drive`/`sleep`, lip-sync viseme), plus dukungan **aset/prop/rig `.glb`** (`engine/glb/` dengan `MeshoptDecoder`,
  `smoothMeshNormals`, & `poseHumanoid()`).
- **`STYLE = "toon2d"` (Klasik Vasa / Stickman Kepala Kacang):** Kartu tokoh 2D `engine/toon/core.ts` (`person()`,
  24 ekspresi, lip-sync viseme fonem, 40 rambut/topi termasuk hijab berlapis+ciput+bros, 23 gaya pakaian, lengan baju
  pendek/panjang, tangan mitten/berjari, sandal/sneakers, 32 prop, 15 gestur, `bodyBack`, `bodyAction`, `animals.ts`,
  `diverseFolk()`, 37 `fx*` termasuk `fxZzz`), dunia bergaris tinta `InkPass`, `TWO_TONE` + **8 lampu lokal toon**, dan 5 preset cahaya
  (`day`, `golden`, `overcast`, `night`, `space`).

Dirancang sinkron 1:1 dengan plugin praproduksi **`3d-stickman-naskah`** (`SCRIPT.md` + `VO_SHEET.md` + `voice/voice.wav`
+ `voice/dialogue_timeline.json`), mendukung **Mode Dokumenter (1 Narator)** maupun **Mode Cerita & Dialog (Multi-Tokoh)**.

## Aturan User (Berlaku untuk Setiap Film)
- **Komunikasi dengan user selalu Bahasa Indonesia.** Bahasa VO mengikuti VO/naskah dari user.
- **Runtime JS/TS selalu `bun` / `bunx`** (bukan `npm`/`npx`/`node`) dan perintah lintas-OS.
- **Format:** `9:16` adalah default. Pakai `16:9` hanya bila user memintanya ("landscape", "YouTube", "16:9").
  Atur di `src/videos/active/format.ts`.
- **Durasi maksimal 10 menit** (18.000 frame pada 30 fps). Jika VO lebih panjang, usulkan pemecahan episode.
  Durasi film = durasi VO + ekor ~0,05 s.
- **Tanpa teks/caption/label di layar** kecuali user meminta.
- **Audio VO tidak diubah gainnya.** Mix standar di `audio/mixer.py`: musik **−8 LU di bawah VO** (sebelum ducking
  **−3 dB** saat bicara), SFX **−14 LU di bawah VO**, true-peak limiter **−1,2 dBTP** (4× oversampled vectorized).
- **Dua Mode Naskah:**
  1. **Dokumenter (1 Narator, fakta nyata):** Setiap klaim & lelucon wajib fakta nyata bersumber.
  2. **Cerita & Dialog (Narator + Multi-Tokoh):** Gunakan `voice/dialogue_timeline.json` + `voice/words.json` dengan
     **`visemeAt()` / `talkAt()` / `talkTiltAt()`** untuk lip-sync karakter (baik di rig `.glb` via `mountFaceDecal()`
     maupun kartu 2D `toon/`) serta *Two-Shot / Shot-Reverse-Shot* (cut 0–3 frame sebelum pergantian pembicara).
- **Ekspor final 2K:** 9:16 → 1440×2560, 16:9 → 2560×1440 (`scale = 4/3`).
- **Simpan `NOTES.md`** di folder proyek setelah setiap langkah penting.
- **"Langsung kerjakan"** setelah naskah disetujui: tidak perlu bertanya ulang di tiap langkah teknis.

## Alur Kerja Produksi (Bun-First · Lintas-OS)
Simpan proyek di folder kerja aktif user (atau folder khusus yang diminta user). Variabel `$S` = folder skill ini.

### 1. Fakta, Naskah & Kontrak Produksi (`SCRIPT.md`)
- Jika sudah ada `SCRIPT.md` (mis. dari `3d-stickman-naskah`), patuhi penuh bagian `## 2. Blueprint Produksi` dan
  `## 5. Kontrak Produksi untuk 3d-stickman` (karakter anti-monoton, skala outdoor 3-lapis, kombo `fx*`, `KICKS`,
  `FLASHES`, `XFADE`, variasi cahaya `day`/`golden`/`overcast`/`night`/`space`, dan lip-sync dialog bila multi-speaker).
- Jika belum ada naskah, susun dulu mengikuti `references/kamera-cerita.md` dan minta persetujuan user.

### 2. Scaffold Proyek & Aset `.glb` (Tanpa Bash Manual!)
```powershell
bun "$S/scripts/init.mjs" <folder-proyek> --from-script SCRIPT.md
# Opsi tambahan: --style stylized3d|toon2d  --format 9:16|16:9  --vasa
cd <folder-proyek>
bun install
bun run typecheck
```
Jika memakai mode **`stylized3d`** (Hybrid `.glb`):
```powershell
bun run assets:sync                                   # Unduh starter .glb CC0 + buat manifest.json
bun run assets:inspect public/assets/glb/<file>.glb   # Cek nama tulang, animasi clip, material & ukuran
```
User juga bisa menaruh file `.glb` custom dari mana saja (Kenney, Quaternius, KayKit, Poly Pizza, Mixamo, atau generator 3D AI) ke `public/assets/glb/`. Lihat `references/glb-assets.md`.

### 3. Suara & Timing Per Kata
Salin VO ke `voice/voice.wav`, lalu jalankan:
```powershell
python scripts/stt.py voice/voice.wav voice/words.json id "<nama sulit>" --timeline voice/dialogue_timeline.json
```
Periksa `voice/words.json` dengan naskah dan rapikan timing kata pemicu (reaksi visual jatuh 0–3 frame sebelum katanya).

### 4. Rencana Shot (`src/videos/active/story.ts`)
Gunakan `makeTimelineHelpers()` dari `src/engine/timeline.ts` untuk `SHOTS`, `CAMS`, `KICKS`, `XFADE`, `FLASHES[]`,
`fadeBlacks`, `irisWipes`, dan `DOF`. Lalu ekspor otomatis metadata shot:
```powershell
bun run export:shots   # menghasilkan out/shots.json otomatis untuk stills.mjs, qa.py, dan audio/mixer.py!
```
Untuk film panjang (> 2 menit), pecah per bab (`bab1.ts`, `bab2.ts`, ...) lalu gabungkan ke `story.ts`.

### 5. Dunia 3D (`src/videos/active/world.ts`)
Kombinasikan modul siap pakai di `src/engine/sets/` dan `src/engine/glb/`:
- **Terrain & Penempatan:** `buildTerrainMesh()`, `hillsHeight`/`terraceHeight`/`coastHeight`/`roadCorridorHeight`/`craterHeight`,
  `snapToTerrain()` & `addFoundationPlinth()` agar `.glb` dan karakter menapak akurat di lereng.
- **Air, Foliage, Cuaca & Interior:** `createStylizedWater()`, `FoliageBuilder` (*leaf-cluster* + bayangan bercak daun),
  `buildBananaPlant()`, `buildGrassTufts()`, `WeatherSystem` (`rain`/`snow`/`leaves`/`fireflies`), dan `CutawayRoom`.
- **Aset `.glb`:** `loadGLBKit()`, `cloneGLB()`, `normalizeGLBScale()`, `stylizeGLB()`, `recolorMaterials()`.

### 6. Karakter, Lip-Sync Viseme & Efek (`src/videos/active/cast.ts`)
- **Mode Default — Kartun 2D Vektor Modern (`cartoonPerson()` / `src/engine/toon/cartoon.ts`):** Anatomi kartun 2D utuh
  dengan **2-Pass Union Silhouette** (bahu/lengan & pinggul/celana menyatu mulus tanpa garis potongan), telinga & leher,
  tangan 5 jari (`open`/`fist`/`relaxed`/`chin`), sneakers / `barefoot: true` (kaus kaki tidur), 11 gaya rambut/topi (`space_buns`, `cap_backwards`,
  `spiky_side`, `wavy_curly`, `wavy_part`, `cap_front`, `hijab`, `ponytail`, `bob`, `neat`, `helmet`), 7 atasan, 4 bawahan,
  13 pose deterministik (`idle`, `walk`, `walk_wave`, `sprint`, `jump_joy`, `shock_talk`, `think`, `cross_grumpy`,
  `talk`, `wave`, `sit`, `drive`, `sleep` — auto-rebah horizontal 1:1 di `cartoonPerson()`), ekspresi `sleep`/`snore`, plus `visemeAt()`/`talkTiltAt()` untuk lip-sync.
- **Mode Stickman 2D Klasik (`person()` / `src/engine/toon/core.ts`):** Gaya Kapal Vasa & stickman kepala kacang — kini
  dengan upgrade v3.0 (`hands: "mitten"|"fingers"`, `sleeves: "short"|"long"`, `footwear: "sandal"|"sneaker"|"shoe"|"boot"`,
  `hijab` berlapis + ciput + bros, `pleats`, `open_jacket`, `plaid_shirt`, `mode: "walk"|"run"`, `carry`/`cook`,
  `bodyBack()`, `bodyAction()`, `drawAnimal()`, dan 37 `fx*` termasuk `fxZzz`).
- **Mode Opsional — Aset & Rig 3D `.glb` (`RiggedCharacter`):** `poseClip(clip, t)` / `poseHumanoid(preset, t)`,
  `addClipsFrom()`, `attachToBone("Head", hat)`, `smoothMeshNormals`, `hideMaterials`, `mountFaceDecal()`, dan
  *skinned inverted-hull outline*.

### 7. Cek Tampilan (Still Otomatis Per Shot)
```powershell
bun scripts/stills.mjs out/r1/v_ --shots 0.5
```
Buka `out/r1/v_sheet.jpg` dan audit memakai `references/tampilan.md`. Ulangi revisi sampai rapi.

### 8. Audio Multi-Niche (`audio/film_audio.py`)
Sesuaikan `audio/film_audio.py` memakai `FilmAudioMixer` + `arrange_genre()` (`komedi_dialog`, `dokumenter_sejarah`,
`sains_tech`, `nusantara`, `tegang_misteri`) + instrumen/SFX baru di `instruments.py` & `sfx_gen.py`.
```powershell
python audio/film_audio.py
```

### 9. Preview Penuh + QA Ketat
```powershell
bun run render:preview
python -I scripts/qa.py out/preview.mp4 out/qa_preview out/shots.json --strict
```
QA v3.0 mengecek frame hitam/putih, **frame solid polos (`std < 0.015`)**, **pop besar tak terencana** di luar `shots.json`,
frame beku ≥ 12, serta batas **True Peak ≤ −1,0 dBTP**. Periksa seluruh lembar kontak di `out/qa_preview/`.

### 10. Render Final 2K & Serahkan
```powershell
bun run render:2k
python -I scripts/qa.py out/final_2k.mp4 out/qa_final out/shots.json --strict
```
`render.mjs` otomatis me-reuse browser, menandai chunk dengan hash kode (anti chunk basi), membersihkan bundle temp
di blok `finally`, dan melakukan mux `audio/out/mix.wav`. Serahkan link file final, ringkasan shot, dan hasil QA.

## Referensi Teknis
- `references/glb-assets.md` — panduan lengkap Hybrid `.glb`, CLI `assets.mjs`, rig karakter, *bone sockets*, & `stylizeGLB`.
- `references/mesin.md` — peta `templates/engine/`, API `sets/`, `toon/`, `stage.ts`, `timeline.ts`, & `FilmRoot`.
- `references/kamera-cerita.md` — formula 8-beat / 5-adegan dialog, tata bahasa kamera, film panjang multi-bab.
- `references/tampilan.md` — preset cahaya (5 preset), gaya `stylized3d` vs `toon2d`, & daftar cek still QA.
- `references/audio.md` — `mixer.py`, preset genre, katalog instrumen & SFX multi-niche, loudness mix.
- `references/jebakan.md` — daftar bug umum & solusinya.
