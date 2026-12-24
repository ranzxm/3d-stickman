# 3D Stickman v3.0 (`3d-stickman`)

Skill produksi & mesin render film kartun 3D berbasis **Three.js + Remotion + Bun + sintesis audio Python** (output hingga 2K, 9:16 atau 16:9, durasi maks. 10 menit), sinkron penuh dengan plugin praproduksi **[`ranzxm/3d-stickman-naskah`](https://github.com/ranzxm/3d-stickman-naskah)**.

---

## Apa yang Baru di v3.0?

| Area | Peningkatan v3.0 |
| :--- | :--- |
| **Dual Visual Style (`FilmRoot.tsx`)** | **`stylized3d` (Default baru):** Stylized PBR ala Blender EEVEE (tanpa perlu Blender!) + PMREM soft sky IBL + soft PCF shadows + `PointLight`/`SpotLight` fisik + HDR Bloom + ACES Filmic. **`toon2d`:** Gaya klasik *Kapal Vasa* (`InkPass` + `TWO_TONE` + **8 lampu lokal toon**). |
| **Karakter Kartun 2D Modern (`engine/toon/cartoon.ts`)** | **Default baru v3.0:** Sistem karakter kartun 2D vektor anatomi utuh dengan teknik **2-Pass Union Silhouette** (bahu/lengan & pinggul/celana menyatu 100% tanpa garis potongan), **2-Bone IK** untuk siklus jalan/lari/lompat/tidur natural, telinga & leher, tangan 5 jari, sneakers/kaus kaki (`barefoot`), 11 gaya rambut/topi (termasuk `helmet` bervisor), 7 atasan, 4 bawahan, 13 pose deterministik (termasuk `sit`, `drive`, `sleep` auto-horizontal), ekspresi `sleep`/`snore`, `fxZzz`, lip-sync viseme, dan bayangan siluet nyata di dunia 3D via `cartoonPerson()`. |
| **Stickman 2D Klasik (`engine/toon/core.ts` & lainnya)** | Gaya *Kapal Vasa* & stickman kepala kacang ditingkatkan (hijab berlapis + ciput + bros, gamis berlipat, lengan baju pendek/panjang, tangan mitten/berjari, sandal jepit/sneakers, `walk`/`run`, `carry`/`cook`), plus **viseme fonem** (`visemeAt()`), `bodyBack()`, `bodyAction()`, dan **`animals.ts`** (`cat`, `dog`, `horse`, `bird`, `fish`, `cow`, `robot`). |
| **Pipeline Hybrid `.glb` (`engine/glb/` + `scripts/assets.mjs`)** | Loader `.glb` deterministik (`loadGLBKit`, `MeshoptDecoder`, `SkeletonUtils.clone`), `stylizeGLB()` (material matte-satin, `smoothMeshNormals` per grup material, `hideMaterials`, **skinned inverted-hull black outline**), `RiggedCharacter` (`poseClip`, `poseHumanoid`, `addClipsFrom`, *bone sockets*, `recolorMaterials`, `mountFaceDecal`), plus CLI `bun scripts/assets.mjs sync` & `inspect`. |
| **Kit Dunia 3D Modular (`engine/sets/`)** | `terrain.ts` (heightmap `terrainY`/`terrainNormal`, 5 preset bioma, `snapToTerrain`, `addFoundationPlinth`), `water.ts` (*Anisotropic Multi-Wave Fresnel* siang berkilau & malam reflektif), `foliage.ts` (*leaf-cluster* `InstancedMesh` + bayangan bercak daun asli + pohon pisang & rumput 3D), `weather.ts` (`rain`/`snow`/`leaves`/`fireflies`), `interior.ts` (`CutawayRoom` camera-aware). |
| **Arsitektur Bersih & Perbaikan Bug Kritis** | Pemisahan total **`templates/engine/`** vs **`templates/starter/`** vs **`templates/examples/vasa/`**. Memperbaiki bug crossfade lighting, layer kamera `NOINK` di `stylized3d`, kebocoran VRAM (`dispose()` penuh + LRU `Pool`), optimasi bypass `LensBlur` saat `cInf < 0.25`, cache `untone()`, perbaikan UV `cardshade.ts`, dan transisi `FLASHES[]` / `fadeBlack` / `irisWipe`. |
| **Mesin Audio Multi-Niche (`templates/audio/`)** | Ekstrak `mixer.py` dengan **vectorized 4× oversampled true-peak limiter** (100× lebih cepat), safe empty-bus, auto-baca `shots.json` & `dialogue_timeline.json`, 5 preset genre (`nusantara`, `komedi_dialog`, `sains_tech`, `tegang_misteri`, `dokumenter_sejarah`), 11 instrumen baru (termasuk `gamelan`, `kendang`, `suling`, `piano`, `kick`, `synth_lead`, `marimba`), dan 20+ SFX baru 1:1 dengan `fx*`. |
| **Pipeline Bun-First & QA Ketat (`scripts/`)** | `init.mjs` (scaffold lintas-OS), `export_shots.mjs` (otomatis buat `out/shots.json`), `stills.mjs` (`--shots` + browser reuse + cleanup), `render.mjs` (chunk hash aman revisi + browser reuse + cleanup), `qa.py` (pisahkan planned cuts vs `pop_besar`, deteksi frame solid `std < 0.015`, cek True Peak otomatis), `stt.py` (`--model`, `--device`, `--timeline`). |

---

## Struktur Repositori

```text
3d-stickman/
├── SKILL.md                    # Panduan kerja 10 langkah v3.0 (Bun-first)
├── references/
│   ├── glb-assets.md           # Panduan Hybrid .glb, CC0 packs, rig & bone sockets
│   ├── mesin.md                # Peta templates/engine/, sets/, toon/, FilmRoot
│   ├── kamera-cerita.md        # Formula 8-beat / 5-adegan dialog & multi-bab
│   ├── tampilan.md             # 5 preset cahaya, stylized3d vs toon2d, cek QA still
│   ├── audio.md                # mixer.py, genre, instrumen & SFX multi-niche
│   └── jebakan.md              # Bug umum & solusinya
├── scripts/
│   ├── init.mjs                # Scaffold proyek baru lintas-OS dari SCRIPT.md
│   ├── assets.mjs              # Sync aset .glb CC0 + inspektor biner .glb instan
│   ├── export_shots.mjs        # Ekspor otomatis out/shots.json dari story.ts
│   ├── stills.mjs              # Render still cepat (browser reuse, --shots)
│   ├── render.mjs              # Render MP4 per chunk (hash-safe, resume-able, mux)
│   ├── stt.py                  # Ekstrak timing kata (faster-whisper + --timeline)
│   └── qa.py                   # QA frame hitam/putih/polos/beku/pop + True Peak
└── templates/
    ├── project/                # Template Remotion + Three.js + Bun scripts
    ├── engine/                 # Inti murni (FilmRoot, glb/, sets/, toon/, shaders)
    ├── starter/                # Starter film bersih (tanpa hardcode Vasa)
    ├── examples/vasa/          # Contoh referensi lengkap Kapal Vasa 1628
    └── audio/                  # dsp.py, mixer.py, instruments.py, sfx_gen.py, film_audio.py
```

---

## Mulai Cepat (Bun)

```powershell
# 1. Buat proyek baru dari naskah SCRIPT.md
bun scripts/init.mjs ../proyek-baru --from-script SCRIPT.md --style stylized3d --format 9:16
cd ../proyek-baru
bun install

# 2. (Opsional) Sinkronkan starter aset .glb CC0 atau drop file .glb ke public/assets/glb/
bun run assets:sync

# 3. Cek typecheck, ekspor shots.json, lalu uji render still
bun run typecheck
bun run export:shots
bun scripts/stills.mjs out/r1/v_ --shots 0.5
```
