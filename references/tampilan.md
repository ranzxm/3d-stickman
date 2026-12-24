# Tampilan, 5 Preset Cahaya & Daftar Cek Still (v3.0)

## 1. Dual Visual Style (`src/videos/active/format.ts`)

| Gaya | Karakteristik | Cocok Untuk |
| :--- | :--- | :--- |
| **`"stylized3d"` (Default v3.0)** | Stylized PBR matte-halus ala Blender EEVEE + PMREM soft sky IBL + soft PCF shadows + `PointLight`/`SpotLight` fisik + HDR Bloom + ACES Filmic. **Tanpa garis tinta dunia**; garis hitam *inverted-hull* hanya pada karakter 3D `.glb`. | Cerita dialog modern/Nusantara, komedi kampung/kota, fiksi, animasi 3D sinematik memakai aset `.glb` + air Fresnel + dedaunan *leaf-cluster*. |
| **`"toon2d"` (Klasik Vasa)** | Kartu tokoh 2D `engine/toon/` bergaris tinta ungu tua (`#34224a`), dunia 3D bergaris tinta hitam (`InkPass`), shading dua-nada `TWO_TONE` + 8 lampu lokal toon, color grade penuh. | Dokumenter sejarah/sains cepat tanpa aset `.glb` luar, gaya buku cerita/komik klasik ala *Kapal Vasa 1628*. |

## 2. Lima Preset Cahaya (`engine/lights.ts`)
- **`day`:** Langit biru cerah (`#3373cc` → `#b8d0ec`), matahari hangat (`az 128`, `el 42`), bayangan biru-ungu, air toska-biru berkilau.
- **`golden`:** Matahari rendah (`az 132`, `el 16`), cahaya oranye emas, bayangan violet, piringan matahari + bloom emissive, rim emas di tokoh.
- **`overcast`:** Langit abu-biru mendung (`#657792` → `#c4cddb`), cahaya difus lembut, cocok badai/hujan (`WeatherSystem("rain")`).
- **`night`:** Langit biru dongker berbintang (`stars: 1.0`), bulan + halo, **lampu lokal** (fisik di `stylized3d`, 8 lampu toon di `toon2d`) + jendela/lampu HDR (> 1.0) memicu **Bloom**.
- **`space`:** Langit hitam-indigo berbintang padat (`stars: 1.5`), kontras tinggi untuk adegan antariksa/bulan/roket.

## 3. Karakter & Ekspresi (Berlaku untuk 3D & 2D)
- **Anti-Monoton:** Setiap tokoh utama dalam 1 adegan wajib berbeda siluet rambut/topi, warna dominan pakaian, dan proporsi (`height`/`scale`).
- **Pipi merona (`blush`):** Didukung secara opsional pada ekspresi ramah/komedi/romantis (`love`, `blush: true` di `toon/` maupun `drawFaceOverlay()`).
- **Bayangan Kontak:** Setiap karakter/objek yang berdiri di tanah **wajib** memiliki bayangan jatuh (`castShadow` di 3D atau `softShadowBlob()` sejajar lereng di 2D) agar tidak tampak melayang.

## 4. Daftar Cek QA Still (`out/r1/v_sheet.jpg`)
Periksa setiap shot di contact sheet sebelum lanjut ke audio & render video:
1. **Tidak ada benda menghalangi kamera** (gunakan `setSight` / `CutawayRoom`).
2. **Tidak ada bangunan/karakter melayang di lereng** (gunakan `snapToTerrain()` & `addFoundationPlinth()`).
3. **Framing sesuai format** (`9:16` menumpuk vertikal; `16:9` melebar horizontal — tokoh tidak terpotong di tepi frame).
4. **Sisi benda menghadap kamera terbaca** (tidak gelap ungu rata karena backlight ekstrem; atur `az` 115–150°).
5. **Lampu malam & Bloom seimbang** (jendela/bohlam menyala hangat tanpa *blow-out* putih total menutupi wajah tokoh).
6. **Air & dedaunan natural** (riak horizontal tajam pada air Fresnel; bayangan bercak daun jatuh rapi di tanah/atap).
