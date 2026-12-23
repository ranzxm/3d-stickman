# 3D Stickman v2.0 (`3d-stickman`)

Skill produksi video kartun **"tokoh stickman 2D berkepala kacang di dunia 3D berwarna"** memakai **Three.js + Remotion + sintesis audio Python** (gaya film bukti *Kapal Vasa 1628* — tinta ungu tua pada tokoh, garis tinta hitam pada dunia 3D, langit cerah/senja/mendung/malam, thin-lens DOF, kamera meluncur halus, `KICKS` benturan, ekspor hingga 2K).

Repo ini khusus untuk **tahap Produksi & Render 3D**, dan dirancang **100% sinkron** dengan plugin praproduksi pendampingnya: **[`ranzxm/3d-stickman-naskah`](https://github.com/ranzxm/3d-stickman-naskah)** (riset fakta, storyboard *Shot-by-Shot* `SCRIPT.md` v2.0, Studio GUI, dan Gemini Native TTS).

---

## Apa yang Baru di v2.0?

Semua spesifikasi karakter, efek, dan pencahayaan di katalog `3d-stickman-naskah` kini tersedia **built-in** di `templates/film/` (100% kompatibel mundur dengan template *Kapal Vasa 1628*):

| Komponen | Peningkatan v2.0 |
| :--- | :--- |
| **Rambut & Topi (`toon.ts` — 29 built-in)** | 8 gaya rambut (`hair_spiky`, `hair_curly`, `hair_bun`, `hair_ponytail`, `hair_bob`, `hair_bald_tuft`, `hair_pompadour`, `hair_messy`), 12 tutup kepala modern/profesi/budaya (`hijab`, `hardhat`, `pilot_goggles`, `astronaut_helmet`, `chef_hat`, `beret`, `headphones`, `headband`, `fedora`, `mortarboard`, `turban`, `peci`), + 9 topi klasik (`brim`, `crown`, `tophat`, `bonnet`, `shako`, `shako_tall`, `beanie`, `cap`, `hair`). |
| **Gaya Pakaian & Jubah (`Outfit.style`)** | 13 gaya pakaian built-in (`lab_coat`, `suit_tie`, `bowtie`, `vest`, `overalls`, `apron`, `uniform_medals`, `hoodie`, `striped_shirt`, `suspenders`, `cape`, `sarung_batik`, `kebaya`) + field `cape`, `accent`, `shirt`. |
| **Aksesoris Wajah (depan & samping)** | `beard` (kini tergambar penuh di depan & samping), `goatee`, `eyebrows_bushy`, `glasses_round`, `glasses_square`, `sunglasses`, `monocle`, `bandaid`. |
| **Properti Tangan (20 built-in)** | `clipboard`, `blueprint`, `megaphone`, `wrench`, `magnifying_glass`, `briefcase`, `gavel`, `["gavel", k]`, `coffee_mug`, `telescope`, `flag`, `trophy`, `walkie_talkie`, `folder_red`, `remote`, `camera`, `torch`, `money`, + `icecream`, `shako`, `["hammer", k]`. |
| **Kerumunan Anti-Kloning** | Helper `diverseFolk(v, era)` (`modern`, `historic`, `worker`, `scientist`, `nusantara`) dengan 10 warna jenuh, 6 warna kulit `SKINS`, variasi rambut/topi, pakaian, dan aksesoris wajah. |
| **Efek Komik & Spektakel (`fx*`)** | 20+ efek baru built-in: `fxExplosion`, `fxShockwave`, `fxDebris`, `fxSpeedLines`, `fxPaperFly`, `fxHatFly`, `fxMoneyRain`, `fxSweat`, `fxFeathers`, `fxConfetti`, `fxGlassShatter`, `fxFire`, `fxLightning`, `fxTrail`, `fxRadarWave`, `fxExclaim` (`!`/`?`/`!?`), `fxSmoke`, `fxWind`, `fxPour`, `fxBubbles` (+ semua efek v1). |
| **4 Preset Cahaya (`lights.ts` & `grade.ts`)** | `day`, `golden`, **`overcast`** (mendung/badai), dan **`night`** (malam berbulan + bloom emissive). |
| **Kontrak Produksi (`SKILL.md`)** | Mewajibkan agen render membaca `## 2. Blueprint Produksi` & `## 5. Kontrak Produksi untuk 3d-stickman` dari `SCRIPT.md` v2.0. |

---

## Struktur Repositori

```text
3d-stickman/
├── SKILL.md                  # Instruksi kerja 11 langkah produksi film
├── references/
│   ├── mesin.md              # Peta file mesin & API lengkap toon.ts / lights.ts v2.0
│   ├── kamera-cerita.md      # Formula 8-beat, tata bahasa kamera, film panjang
│   ├── tampilan.md           # Nilai cahaya (4 preset), tinta, daftar cek still
│   ├── audio.md              # Musik prosedural, SFX, dan mixing loudness
│   └── jebakan.md            # Daftar bug umum & solusinya
├── scripts/
│   ├── stt.py                # Ekstrak timing kata (faster-whisper → words.json)
│   ├── stills.mjs            # Render still cepat + contact sheet untuk QA visual
│   ├── render.mjs            # Render MP4 per potongan 1 menit (resume-able) + mux audio
│   └── qa.py                 # Cek frame hitam/beku/pop + loudness audio
└── templates/
    ├── project/              # Template Remotion + Three.js + TypeScript
    ├── film/                 # Mesin 3D, shader tinta/DOF/grade, toon.ts v2.0, contoh Vasa
    └── audio/                # Synthesizer DSP, instrumen, SFX, mixer film_audio.py
```

---

## Prasyarat Sistem (Mesin Render)

- **Node.js ≥ 22** (atau **Bun**)
- **Python 3** + `numpy`, `scipy`, `faster-whisper`
- **FFmpeg** di `PATH`
- **GPU WebGL** (Windows memakai ANGLE; perkiraan render 2K di GTX 1050 Ti ≈ 0,5 detik/frame)

---

## Cara Pasang Skill

### 1. Antigravity
```powershell
git clone https://github.com/ranzxm/3d-stickman.git "$env:USERPROFILE\.gemini\config\skills\3d-stickman"
```

### 2. OpenCode
```powershell
git clone https://github.com/ranzxm/3d-stickman.git "$env:USERPROFILE\.config\opencode\skills\3d-stickman"
```

### 3. Codex
```powershell
git clone https://github.com/ranzxm/3d-stickman.git "$env:USERPROFILE\.codex\skills\3d-stickman"
```

*(macOS / Linux: ganti `$env:USERPROFILE` menjadi `~`.)*

---

## Alur Kerja Lengkap dengan `3d-stickman-naskah`

1. **Praproduksi ([`ranzxm/3d-stickman-naskah`](https://github.com/ranzxm/3d-stickman-naskah)):**
   - Cari ide (`ide-topik`) → Tulis/bedah naskah (`generate-naskah` / `bedah-naskah`) → Lolos QA (`analyze_script.ts`) → Buat audio `voice/voice.wav` lewat **3D Stickman Studio** (Gemini TTS / Google AI Studio).
2. **Produksi (`ranzxm/3d-stickman` — repo ini):**
   - Bawa folder proyek berisi `SCRIPT.md` + `VO_SHEET.md` + `voice/voice.wav` ke agen produksi → Jalankan `stt.py` → Bangun dunia/shot/cast memakai mesin `toon.ts` & `lights.ts` v2.0 → QA still → Sintesis musik & SFX (`film_audio.py`) → Render final MP4 2K!
