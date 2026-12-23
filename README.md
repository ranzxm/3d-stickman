# 3D Stickman v2.1 (`3d-stickman`)

Skill produksi video kartun **"tokoh stickman 2D berkepala kacang di dunia 3D berwarna"** memakai **Three.js + Remotion + sintesis audio Python** (gaya film bukti *Kapal Vasa 1628* — tinta ungu tua pada tokoh, garis tinta hitam pada dunia 3D, langit cerah/senja/mendung/malam, thin-lens DOF, kamera meluncur halus, `KICKS` benturan, ekspor hingga 2K).

Repo ini khusus untuk **tahap Produksi & Render 3D**, dan dirancang **100% sinkron** dengan plugin praproduksi pendampingnya: **[`ranzxm/3d-stickman-naskah`](https://github.com/ranzxm/3d-stickman-naskah) v2.1** (Mode Dokumenter 1 Narator & Mode Cerita + Dialog Multi-Speaker, storyboard *Shot-by-Shot*, Studio GUI, dan Gemini Native TTS + `dialogue_timeline.json`).

---

## Apa yang Baru di v2.1?

Semua spesifikasi karakter, lip-sync dialog, efek, dan pencahayaan di katalog `3d-stickman-naskah` v2.1 tersedia **built-in** di `templates/film/` (100% kompatibel mundur dengan template *Kapal Vasa 1628*):

| Komponen | Peningkatan v2.1 |
| :--- | :--- |
| **Lip-Sync & Multi-Speaker (`toon.ts` + `cast.ts`)** | Parameter `talk` (`0..1`) di `bodyFront` & `bodySide` yang mempertahankan ekspresi mata/alis, plus helper **`speakerAt()`**, **`talkAt()`** (4-level lip-sync ramah cache kanvas dari `voice/dialogue_timeline.json` & `words.json`), dan **`talkTiltAt()`** (anggukan kepala halus saat bicara). |
| **Ekspresi Wajah (24 built-in)** | 14 ekspresi klasik + **10 baru v2.1**: `angry`, `furious` (+ urat marah pelipis), `sad`, `cry` (+ air mata), `confused` (alis asimetris), `smug`, `excited` (mata bintang emas), `love` (mata hati + blush), `sleepy`, `wink`. |
| **Rambut & Topi (`toon.ts` — 39 built-in)** | 12 gaya rambut (`hair_spiky`, `hair_curly`, `hair_bun`, `hair_ponytail`, `hair_bob`, `hair_bald_tuft`, `hair_pompadour`, `hair_messy`, + v2.1: `hair_afro`, `hair_pigtails`, `hair_sidepart`, `hair_long`), 18 tutup kepala modern/profesi/budaya/tema (`hijab`, `hardhat`, `pilot_goggles`, `astronaut_helmet`, `chef_hat`, `beret`, `headphones`, `headband`, `fedora`, `mortarboard`, `turban`, `peci`, + v2.1: `blangkon`, `caping`, `cowboy`, `pirate_hat`, `wizard_hat`, `party_hat`), + 9 topi klasik. |
| **Gaya Pakaian & Jubah (20 built-in)** | `lab_coat`, `suit_tie`, `bowtie`, `vest`, `overalls`, `apron`, `uniform_medals`, `hoodie`, `striped_shirt`, `suspenders`, `cape`, `sarung_batik`, `kebaya`, + v2.1: `tshirt_star`, `kimono`, `armor`, `tracksuit`, `doctor_scrubs`, `police_uniform`, `chef_double`. |
| **Aksesoris Wajah (14 built-in)** | `beard`, `goatee`, `eyebrows_bushy`, `glasses_round`, `glasses_square`, `sunglasses`, `monocle`, `bandaid`, + v2.1: `blush`, `freckles`, `scar`, `eyepatch`, `face_mask`, `earrings`. |
| **Properti Tangan (30 built-in)** | 20 prop v2.0 + **10 baru v2.1**: `phone`, `mic`, `umbrella`, `sword_prop`, `pan`, `book`, `gift`, `balloon`, `kite_spool`, `bowl`. |
| **Gestur Lengan (13 built-in)** | 6 gestur klasik + **7 baru v2.1**: `cross` (bersedekap), `hips` (kacak pinggang), `facepalm`, `think`, `pray`, `wave_both`, `talk`. |
| **Kerumunan Anti-Kloning** | Helper `diverseFolk(v, era)` (`modern`, `historic`, `worker`, `scientist`, `nusantara`) dengan 10 warna jenuh, 6 warna kulit `SKINS`, variasi rambut/topi (termasuk `blangkon`, `caping`, `hair_afro`, `hair_long`), pakaian, dan aksesoris wajah. |
| **Efek Komik & Spektakel (36 `fx*`)** | 34 efek v2.0 + **2 baru v2.1**: **`fxAnger`** (urat marah komik berkedip) & **`fxHearts`** (hati melayang naik). |
| **4 Preset Cahaya (`lights.ts` & `grade.ts`)** | `day`, `golden`, **`overcast`** (mendung/badai), dan **`night`** (malam berbulan + bloom emissive). |
| **Mode Dokumenter & Cerita Berdialog (`SKILL.md`)** | Mendukung penuh alur 8-Beat Dokumenter maupun 5-Adegan Cerita & Dialog + Tata Bahasa Kamera Dialog (*Two-Shot*, *Shot-Reverse-Shot*). |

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
