# Peta mesin (templates/film/)

Daftar isi: 1. File · 2. Alur satu frame · 3. Tokoh (toon.ts) · 4. Penempatan tokoh (cast.ts) · 5. Dunia (world.ts,
build.ts, paint.ts) · 6. Properti prosedural (ship.ts) · 7. Yang diganti untuk film baru

## 1. File
| File | Umum / khusus cerita | Isi |
|---|---|---|
| `format.ts` | umum | 9:16 / 16:9, W, H, ASPECT. Semua ukuran piksel diskalakan min(w,h)/1080. |
| `Film.tsx` | umum | Komposisi Remotion: ThreeCanvas per lapisan (crossfade), composer manual: render → ink → lens pre → lens main → bloom + tone map NEUTRAL + grade, MSAA 4. Kilat putih `FLASH_AT`. |
| `ink.ts` | umum | Garis tinta dunia (siluet, lompatan kedalaman, lipatan). Layer `NOINK` = tidak digaris (kartu tokoh, langit, efek). |
| `lensblur.ts` | umum | Blur lensa thin-lens (`cInf` px di sisi pendek 1080, fokus per shot) + grain (mati). |
| `grade.ts`, `shade.ts`, `lights.ts` | umum | Grade warna, shading dua nada dunia, **4 preset cahaya** `day` / `golden` / `overcast` / `night` (`LightName`) + warna langit/air/awan (`LOOK`). |
| `cardshade.ts` | umum | Shading kartu tokoh oleh cahaya scene (tanpa emissive), rim emas saat golden. |
| `paint.ts` | umum | Tekstur Canvas2D HD: batu, bata, genteng, fasad rumah, rumput, cobble, papan, air, awan. |
| `build.ts` | umum | `Batch` (gabung per material), `boxGeo`, `quad`, `tri`, `lam` (material dua nada), `house`, `prop` (pohon/semak kartun), `setSight` (buang rumah yang menghalangi kamera), `roofMat`. |
| `toon.ts` | umum | Penggambar tokoh v2.1 (lip-sync `talk`, 24 ekspresi, 39 rambut/topi, 20 gaya pakaian + jubah, 14 aksesoris wajah, 30 prop tangan, 13 gestur, `diverseFolk`) + 36 efek 2D built-in (Pen API, desain 600x1000, telapak di y = 975). |
| `cast.ts` | campuran | Bagian umum: Pool kanvas, `Actor`, `Fx`, `person`, `blob`, `lidAt` (kedip), `cue`, `speakerAt`/`talkAt`/`talkTiltAt` (lip-sync `dialogue_timeline.json`), `viewOf`, `light2D`, pakaian. Bagian khusus Vasa: `quayCrowd`, `deckCrew`, `admiralAt`, `voyageFx`, `wreck`, `kid`, `court`, `raise`, `museum`, `kingQuay`, lalu `stage()` memilih per `crowd` shot. |
| `story.ts` | khusus | Waktu, shot, kamera, DOF, kick, fisika benda (contoh: rute & kemiringan kapal). |
| `world.ts` | campuran | Umum: langit, matahari kamera-relatif per shot (`SUN_SHOT` override), kabut, air, awan, loop tokoh/efek. Khusus: tanah dermaga, bak & perahu mainan, meja pengadilan, ponton, dua kapal. |
| `harbour.ts` | khusus (contoh) | Pembangun set kota: baris rumah, istana bermenara, gereja, perabot dermaga, museum, bukit. |
| `ship.ts` | khusus (contoh) | Properti prosedural besar: lambung loft, lubang meriam + tutup engsel, meriam, buritan berukir, tiang, layar mengembung, bendera berkibar, `pose(state)` per frame. |

## 2. Alur satu frame
`Film.tsx` → `layersAt(f)` (1 lapisan, 2 saat crossfade) → `World.update(id, f, cam, scene)`:
kamera dari `camAt(id, f)` → cahaya + langit + kabut per preset → pose benda bergerak → `stage(id, t, cam)` dari
cast.ts menghasilkan `places` (tokoh) dan `fx` (efek) → frustum cull → Pool menggambar kanvas yang baru (kunci
sama = kanvas dipakai ulang) → bind tekstur. Lalu fokus lensa dari `dofAt(f)`, grade dari preset shot.
Semuanya fungsi murni dari (id, f): frame mana pun bisa dirender sendiri (penting untuk still dan render paralel).

## 3. Tokoh, Lip-Sync & Efek Built-In (`toon.ts` v2.1)
- `Outfit`:
  - Dasar: `jacket`, `pants`, `boots`, `hat`, `cap`, `hatCol`, `feather`, `hair`, `dress`, `sash`, `buttons`, `belt`,
    `moustache`, `beard`, `skin`, `sword`, `rifle`, `build` (`"adult" | "stout" | "kid"`).
  - Ekstensi v2.0 + v2.1 built-in (semua opsional): `style` (`OutfitStyle`), `accent` (warna dasi/rompi/garis/batik/hijab),
    `shirt` (warna kemeja dalam), `cape` (warna jubah berkibar), `glasses` (`"round" | "square" | "sunglasses" | "monocle"`),
    `faceAcc` (`FaceAcc[]`), `bushyBrows`, `goatee`, `bandaid`, `blush`, `freckles`, `scar`, `eyepatch`, `faceMask`, `earrings`.
  - `SKINS` memiliki 6 variasi warna kulit (4 indeks pertama kompatibel v1).
- **39 Rambut & Topi (`HatKind` — langsung di `o.hat`):**
  - Klasik (9): `brim` (+ `feather`), `crown`, `beanie`, `cap`, `hair`, `tophat`, `bonnet`, `shako`, `shako_tall`.
  - Gaya Rambut v2.0+v2.1 (12): `hair_spiky`, `hair_curly`, `hair_bun`, `hair_ponytail`, `hair_bob`, `hair_bald_tuft`,
    `hair_pompadour`, `hair_messy`, `hair_afro`, `hair_pigtails`, `hair_sidepart`, `hair_long`.
  - Modern/Profesi/Budaya/Tema v2.0+v2.1 (18): `hijab`, `hardhat`, `pilot_goggles`, `astronaut_helmet` (lengkap kaca & kilau),
    `chef_hat`, `beret`, `headphones`, `headband`, `fedora`, `mortarboard`, `turban`, `peci`, `blangkon`, `caping`,
    `cowboy`, `pirate_hat`, `wizard_hat`, `party_hat`.
- **20 Gaya Pakaian (`OutfitStyle` — di `o.style`):**
  `lab_coat`, `suit_tie`, `bowtie`, `vest`, `overalls`, `apron`, `uniform_medals`, `hoodie`, `striped_shirt`,
  `suspenders`, `cape` (atau `o.cape`), `sarung_batik`, `kebaya`, + v2.1: `tshirt_star`, `kimono`, `armor`,
  `tracksuit`, `doctor_scrubs`, `police_uniform`, `chef_double`.
- **14 Aksesoris Wajah:** `beard` (aktif digambar di depan & samping), `goatee`, `eyebrows_bushy` (`bushyBrows`),
  `glasses_round`, `glasses_square`, `sunglasses`, `monocle`, `bandaid`, + v2.1: `blush`, `freckles`, `scar`,
  `eyepatch`, `face_mask` (`faceMask`), `earrings`.
- **30 Properti Tangan (`Prop` di `FrontOpts.prop`):**
  - Klasik: `icecream`, `shako`, `["hammer", k]`.
  - v2.0 built-in: `clipboard`, `blueprint`, `megaphone`, `wrench`, `magnifying_glass`, `briefcase`, `gavel`,
    `["gavel", k]` (animasi ketuk 0..1), `coffee_mug`, `telescope`, `flag`, `trophy`, `walkie_talkie`, `folder_red`,
    `remote`, `camera`, `torch`, `money`.
  - v2.1 built-in: `phone`, `mic`, `umbrella`, `sword_prop`, `pan`, `book`, `gift`, `balloon`, `kite_spool`, `bowl`.
- **13 Gestur Lengan (`FrontOpts.arms` · `ArmGesture`):**
  - Klasik: `up`, `cheer`, `point`, `shrug`, `fist`, `hold`.
  - v2.1 Dialog & Komedi: `cross` (bersedekap), `hips` (berkacak pinggang), `facepalm` (tepuk jidat), `think` (pegang dagu),
    `pray` (mohon/salam), `wave_both` (melambai panik/heboh), `talk` (tangan terbuka menjelaskan).
- **Generator Kerumunan Anti-Kloning:** `diverseFolk(v, era?)` dengan `era`: `"modern" | "historic" | "worker" | "scientist" | "nusantara"`
  (10 warna jaket jenuh, 6 warna kulit, aneka rambut/topi termasuk `blangkon`/`caping`/`hair_afro`/`hair_long`, gaya pakaian, serta kacamata/kumis/jenggot acak deterministik).
- `bodyFront(p, o, FrontOpts)`: `mode` march / stroll / stand / sit / fall, `phase` langkah 0..1, `expr`, `talk` (0..1 bukaan mulut bicara),
  `look` (−1..1 arah mata), `blink` 0..1, `arms` (13 gestur), `wave` (−1..1), `prop`, `tilt`, `headTilt`, `facing`.
- `bodySide(p, o, SideOpts)`: tampak samping untuk jalan/lari lateral (`stride`, `stomp`), swing, push — mendukung `talk` (lip-sync),
  rambut/topi v2.1, gaya pakaian, jubah, jenggot, kacamata, aksesoris wajah, dan helm astronot!
- **24 Ekspresi Wajah (`Expr`):**
  - v1/v2.0 (14): `neutral`, `stern`, `grin`, `laugh`, `whistle`, `nervous`, `shock`, `relief`, `relief_open`, `dazed`, `pained`, `smile`, `smile_closed`, `lick`.
  - v2.1 Dialog & Komedi (10): `angry`, `furious` (+ urat marah di pelipis), `sad`, `cry` (+ air mata), `confused` (alis asimetris),
    `smug`, `excited` (mata bintang), `love` (mata hati + pipi merona), `sleepy`, `wink`.
- **36 Efek 2D Built-In (`toon.ts` — langsung import di `cast.ts`):**
  - Dasar: `fxBurst` (500×500), `fxSplash` (800×800), `fxPuff` (300×300), `fxStars` (420×210), `fxCreak` (300×300),
    `fxRing` (600×600), `fxNote`, `fxCloud`, `fxSign`, `fxPlank`, `fxDrum`, `fxContact`/`fxShadow`/`fxBlob`.
  - Atmosfer & Cairan: `fxSmoke` (500×500, `soft`), `fxWind` (800×400, `soft`), `fxPour` (400×340), `fxBubbles` (500×500).
  - Spektakel & Komik v2.0+v2.1: `fxExplosion` (600×600), `fxShockwave` (600×600, `soft`), `fxDebris` (600×600),
    `fxSpeedLines` (800×800, `soft`), `fxPaperFly` (600×600), `fxHatFly` (400×400), `fxMoneyRain` (600×600),
    `fxSweat` (300×300), `fxFeathers` (500×500), `fxConfetti` (600×600), `fxGlassShatter` (600×600), `fxFire` (400×500),
    `fxLightning` (400×600), `fxTrail` (600×240, `soft`), `fxRadarWave` (500×500, `soft`),
    `fxExclaim(p, t, "!" | "?" | "!?")` (+ alias `fxExclamation`, `fxQuestionMark`, 300×360),
    **`fxAnger`** (urat marah berkedip, 300×300), **`fxHearts`** (hati melayang naik, 400×400).
- **Helper Multi-Speaker di `cast.ts`:**
  - `speakerAt(t, timeline)` → nama pembicara aktif dari `voice/dialogue_timeline.json`.
  - `talkAt(t, speaker, timeline, words?, energy?)` → bukaan mulut 4-level (`0 | 0.25 | 0.6 | 0.95`) ramah cache `Pool`.
  - `talkTiltAt(t, speaker, timeline, amp?)` → anggukan kepala halus saat karakter berbicara.

## 4. Penempatan tokoh (cast.ts)
- `person(cam, {i, o, okey}, x, y, z, view, FrontOpts, SideOpts, scale, roll)` → satu kartu. `i` = benih (kedip,
  bentuk kepala), `okey` = kunci pakaian untuk cache. `view` = `front` atau `viewOf(cam, x, z, dx, dz)` (samping
  kalau gerak menyamping terhadap kamera, mirror otomatis).
- Ukuran kanvas otomatis menurut jarak (`tier`): dekat 1800x3000, jauh 150x250.
- `blob(out, x, y, z, skala)` = bayangan kontak (+ ekor bayangan siang hari). Wajib untuk setiap yang berdiri.
- `cue(t, [[detik, nilai], ...])` = nilai yang berlaku pada waktu t (ganti 2 frame sebelum kata).
- `lidAt(t, i)` = kedip alami 0,5–2,3 s.
- Tokoh di atas benda yang bergerak/miring: hitung posisi dunia dengan transform benda (contoh `onShip(state, local)`)
  dan beri `roll = kemiringan × tanda(arah kamera)` supaya kartu ikut miring.
- Kerumunan: daftar posisi tetap + suasana per shot (`quayMood`), ekspresi dan lompatan sorak per waktu.

## 5. Dunia
- Air: shader dengan warna dekat/tengah/jauh per sudut pandang + tanda riak (`LOOK.water`). Permukaan y = 0.
- Matahari kamera-relatif dan beku per shot: `az` derajat dari arah depan kamera (0 = dari depan/backlight,
  90 = kanan layar, 180 = dari belakang kamera), `el` elevasi. Default day az 128 (dari belakang-samping supaya
  permukaan yang menghadap kamera terang). Override per shot di `SUN_SHOT`.
- `buildHarbour(root, kit, sightLines())`: semua rumah yang menghalangi garis pandang kamera mana pun dibuang.
  Pola sama untuk set lain (desa, hutan, kota, interior terbuka).
- Tekstur besar (lambung 3600x1760) aman; cache per kunci di `ctex`.

## 6. Properti prosedural (pola ship.ts)
Geometri statis dibangun sekali (Batch per material), bagian bergerak sebagai mesh/InstancedMesh terpisah, satu
fungsi `pose(state)` per frame. State dihitung di story.ts (fungsi murni waktu). Contoh lain yang cocok dengan pola
ini: jembatan, menara, kereta, pesawat, bendungan, roket, mesin.

## 7. Yang diganti untuk film baru
1. `story.ts`: seluruh isi (waktu, shot, kamera, DOF, kick, status benda) — pertahankan helper (`glide`, `pushK`,
   `dolly`, `zoom`, `run`, `kickAt`, `camAt`, `dofAt`, `layersAt`).
2. `cast.ts`: fungsi-fungsi adegan + `stage()`; pakaian baru. Pertahankan bagian umum di atas.
3. `world.ts`: bagian konstruktor yang membangun set + pose benda di `update`; hapus Vasa (kapal, bak, ponton).
4. `harbour.ts` / `ship.ts`: ganti dengan pembangun set dan properti cerita baru (atau hapus).
5. `format.ts`: 9:16 atau 16:9. `lights.ts`: 4 preset sudah siap pakai (`day`, `golden`, `overcast`, `night`); ubah hanya jika butuh palet khusus.
