# Jebakan Umum & Solusinya (v3.0)

## Render & Lingkungan
- **Still polos (hanya warna langit) tanpa error:** Jangan memakai `@react-three/postprocessing` dengan R3F 9 + Remotion 4 (sudah dihapus dari `package.json` v3.0). Gunakan `FilmRoot.tsx` yang menjalankan `EffectComposer` manual di `useFrame(..., 1)`. Uji cepat tanpa post: `FILM_PROPS='{"post":{"comp":false}}'`.
- **"height prop must be an integer, but is 1439.964":** Gunakan argumen skala `4/3` di `scripts/render.mjs` (dikonversi ke presisi penuh `4 / 3`).
- **UTF-8 BOM pada Windows PowerShell 5.1:** `Set-Content -Encoding UTF8` di PowerShell 5.1 menambahkan BOM yang membuat Webpack gagal mem-parse `package.json`. Selalu gunakan `bun scripts/init.mjs` atau `[System.IO.File]::WriteAllText(..., New-Object System.Text.UTF8Encoding $false)`.
- **Disk temp penuh:** `stills.mjs` dan `render.mjs` v3.0 otomatis membersihkan folder `remotion-webpack-bundle-*` di blok `finally` serta memakai `D:/remotion-tmp` (atau `os.tmpdir()` bila tidak ada drive `D:`).
- **Chunk render basi setelah revisi:** `render.mjs` v3.0 menyertakan hash kode di nama chunk; gunakan flag `--clean` bila ingin menghapus chunk lama di `out/_chunks/`.
- **Mux audio kosong:** Remotion menulis track audio sunyi → selalu mux dengan `-map 0:v:0 -map 1:a:0` (sudah otomatis di `render.mjs`).

## Visual 3D, GLB & Terrain
- **Sisi benda menghadap kamera gelap ungu (mode `toon2d`):** Matahari terlalu backlight (`az` kecil) → gunakan `az` 115–150°.
- **Bangunan/karakter melayang di lereng terrain:** Selalu posisikan dengan `snapToTerrain(obj, heightFn, x, z)` dan beri `addFoundationPlinth()` di bawah bangunan pada tanah miring.
- **Nama tulang atau klip animasi `.glb` tidak cocok:** Jalankan `bun run assets:inspect <file.glb>` dulu untuk melihat daftar `bones`, `animations`, dan `materials` eksak.
- **Animasi `.glb` melompat acak saat render paralel Remotion:** Jangan memakai `mixer.update(delta)`! Selalu gunakan `RiggedCharacter.poseClip(name, t)` yang memanggil `mixer.setTime(sampleT)` deterministik per frame.
- **Dinding interior menutupi kamera:** Gunakan `CutawayRoom` dan panggil `room.update(cam.position)` tiap frame.
- **Benda berotasi mendadak di awal lintasan:** Haluskan transisi yaw dengan `yaw * smooth(u / 0.18)`.
- **Kamera masuk ke dalam objek bergerak:** Cek lembar kontak `qa.py` — QA v3.0 akan menangkap frame solid polos (`polos_solid`) dan lompatan tak terencana (`pop_besar`).

## Python & Audio
- **`faster-whisper` gagal decode PyAV baru:** `scripts/stt.py` sudah membaca audio langsung lewat `ffmpeg` → NumPy 16 kHz; bila CUDA tanpa `cublas64_12.dll`, otomatis jatuh ke CPU `int8`.
- **Edit file JS/TS dari shell:** Selalu gunakan tool `write_file`/`edit_file` (jangan heredoc/inline string dengan backtick yang rawan rusak di shell).
