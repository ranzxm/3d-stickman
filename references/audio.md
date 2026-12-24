# Audio — Musik Prosedural, Multi-Niche SFX & Mixing (`templates/audio/`)

Seluruh audio disintesis secara deterministik (NumPy + SciPy, 48 kHz stereo) oleh `templates/audio/mixer.py` tanpa perlu
file sampel berhak cipta.

## 1. Standar Mixing & Loudness (`mixer.py`)
- **VO (`voice/voice.wav`) tidak diubah gainnya** — dijadikan patokan loudness (`Lv` LUFS).
- **Musik:** dinormalisasi ke **`Lv − 8.0 LU`**, lalu di-duck **`−3.0 dB`** secara otomatis saat ada bicara (membaca `voice/words.json` atau `voice/dialogue_timeline.json`).
- **SFX:** dinormalisasi ke **`Lv − 14.0 LU`** (cukup tegas untuk benturan/komedi tanpa menenggelamkan dialog).
- **Hening Dramatis (`mixer.silence_music(t0, t1)`):** Memutus musik total di Beat 5 (*deadpan HENING 1.2s*).
- **Limiter:** Vectorized **4× oversampled true-peak limiter** pada **`−1.2 dBTP`** (lolos batas QA `≤ −1.0 dBTP`).
- **Bus Kosong Aman:** Jika musik atau SFX kosong, mixer tidak crash dan tidak menghasilkan `NaN`/`-inf`.

## 2. Integrasi Otomatis dengan `out/shots.json` & `dialogue_timeline.json`
`FilmAudioMixer(ROOT, fps=30)` otomatis membaca:
- `out/shots.json` → mengambil `total` frame, menambahkan whoosh halus di tiap cut lewat `add_auto_cut_whooshes()`, dan menyelaraskan `kicks`.
- `voice/words.json` / `voice/dialogue_timeline.json` → membuat kurva ducking presisi per kata/pembicara.

## 3. Preset Genre (`arrange_genre`) & Katalog Instrumen (`instruments.py`)
- **Preset Genre Siap Pakai:** `komedi_dialog`, `dokumenter_sejarah`, `sains_tech`, `nusantara`, `tegang_misteri`.
- **Orkestra & Klasik:** `brass` (`tuba`, `horn`, `stab`, `soft`, `fall`), `glock`, `vibes`, `musicbox`, `triangle`, `fife`, `whistle`, `pluck`, `pad`, `snare`, `snare_roll`, `cymbal`, `timpani`, `brush`.
- **Modern, Komedi & Nusantara (v3.0):** `kick`, `hihat`, `clap`, `sub_bass`, `piano`, `synth_lead`, `marimba`, `slide_whistle`, `gamelan`, `kendang`, `suling`.

## 4. Katalog SFX (`sfx_gen.py`) — Selaras 1:1 dengan `fx*`
- **Benturan & Spektakel:** `explosion`, `cannon`, `glass_shatter`, `fire_crackle`, `thunder`, `zap`, `door_slam`, `timber_tear`, `wood_crack`, `hammer_hit`, `bolt_snap`, `chain_whip`.
- **Komedi & Dialog:** `pop`, `boing`, `bonk`, `ding`, `buzzer`, `record_scratch`, `plop`, `thock`, `paper_rustle`, `cash_register`, `confetti_pop`, `oof`, `whoa`, `babble`, `gasp`, `cheer`, `applause`, `crowd`.
- **Modern, Alam & Atmosfer:** `radar_ping`, `rain_bed`, `phone_notif`, `camera_shutter`, `engine_hum`, `whoosh`, `water_bed`, `splash_big`, `bubbles`, `breeze`, `bird_chirps`, `crickets`.
