# Business Overview, Domain Rules & Pitch Guide — TaniScope

Dokumen ini menjelaskan model nilai bisnis, aturan logika domain (*single source of truth* untuk backend **Abil** dan UI **Fawwaz/Dewangga**), matriks RBAC, serta panduan tanya-jawab juri.

---

## 1. Problem–Solution Fit & Value Proposition

| Segmen Pengguna | Masalah Utama | Solusi & Nilai TaniScope |
| :--- | :--- | :--- |
| **Petani / Ketua Poktan** | Pencatatan luas lahan manual, cuaca ekstrem & serangan hama terlambat dideteksi, serta tidak tahu patokan harga wajar di pasaran. | Peta satelit akurat dengan auto-luas hektar, peringatan dini cuaca 7 hari per koordinat lahan, pin *field scouting* dengan saran mitigasi instan, dan referensi harga pasar/HET. |
| **Penyuluh Pertanian / Dinas (Admin)** | Laporan lapangan tersebar (chat/kertas) sehingga sulit memetakan lahan kritis untuk prioritas bantuan & distribusi. | Dashboard WebGIS terpadu seluruh lahan, filter `waspada`/`kritis`, KPI estimasi panen daerah, alur tindak lanjut scouting, dan export laporan CSV/PDF. |
| **Konsumen / Masyarakat Umum (Guest)** | Minim informasi mengapa harga pangan berfluktuasi dan berapa selisih harga dari petani ke pasar. | Peta ketersediaan stok (`surplus`/`aman`/`defisit`) dan perbandingan terbuka **Harga Petani vs Harga Pasar vs HET** tanpa perlu membuat akun. |

---

## 2. Business Model Canvas (Ringkas & Berkelanjutan)

- **Key Value:** Ketahanan pangan berbasis data spasial (hulu) + transparansi rantai harga pangan (hilir).
- **Target Adoption (B2G + Komunitas):**
  - **Tier Publik (Gratis):** Dashboard peta ketersediaan stok & transparansi harga untuk konsumen.
  - **Tier Poktan (Gratis / Didukung Dinas):** Pemetaan poligon, peringatan dini cuaca, dan *field scouting*.
  - **Tier Dinas Pertanian / Pemda (B2G / Langganan Instansi):** Monitoring terpadu lintas kecamatan, analitik estimasi panen, audit laporan lapangan, dan integrasi pelaporan resmi.
- **Key Resources:** Platform WebGIS TaniScope, API cuaca terbuka (Open-Meteo), dataset poligon lahan & harga komoditas daerah.
- **Social Impact:** Menekan risiko gagal panen dini, mempercepat penyaluran bantuan tepat sasaran, dan meningkatkan posisi tawar petani lewat transparansi harga.

---

## 3. Aturan Bisnis & Logika Domain (Acuan Backend Rust)

### A. Perhitungan Luas, Estimasi Panen, Omzet & Countdown
- `area_ha` dihitung otomatis dari geometri poligon GeoJSON menggunakan `@turf/area` & `@turf/centroid` (wajib `> 0` hektar), dengan koordinat dibulatkan 5 desimal (±1 meter) agar payload ringan.
- Jika petani belum mengisi `estimated_yield_ton`, frontend dapat menampilkan **nilai saran awal** berbasis produktivitas standar (tetap bisa diedit manual):

| Komoditas | Produktivitas Baseline | Rumus Saran |
| :--- | :---: | :--- |
| `Padi` | **5.5 ton / ha** | `area_ha × 5.5` |
| `Jagung` | **6.0 ton / ha** | `area_ha × 6.0` |
| `Cabai` | **8.0 ton / ha** | `area_ha × 8.0` |
| `Bawang Merah` | **9.5 ton / ha** | `area_ha × 9.5` |

- **Turunan Ekonomi di *Side Drawer* Lahan (tanpa tabel DB baru):**
  - **Estimasi Nilai Panen (Omzet):** `estimated_revenue_rp = round(estimated_yield_ton × 1000 × farmer_price_per_kg)`
  - **Countdown Panen:** `days_to_harvest = (estimated_harvest_date - hari_ini)` → tampilkan *"Panen ±N hari lagi"*, *"Siap panen hari ini"*, atau *"Lewat estimasi panen"*.
  - **Konteks Harga Hilir:** Tampilkan perbandingan langsung `farmer_price_per_kg` lahan dengan `market_price` & `het_price` komoditas terkait bila tersedia.

### B. Ambang Peringatan Dini Cuaca (Open-Meteo API)
Backend mengambil prakiraan 7 hari dari Open-Meteo (`precipitation_sum`, `temperature_2m_max`, `temperature_2m_min`, `wind_gusts_10m_max`) menggunakan `centroid_lat` & `centroid_lng`, lalu menyimpannya di `weather_cache` dengan **TTL 6 jam (`360` menit)**.

`has_warning = true` apabila salah satu kondisi terpenuhi:
| Kondisi Risiko | Ambang Batas (7 Hari ke Depan) | Contoh `warning_message` |
| :--- | :--- | :--- |
| **Risiko Banjir / Genangan** | Curah hujan harian `precipitation_sum > 50 mm` | `"Potensi hujan lebat (>50 mm/hari) — periksa drainase dan pematang sawah."` |
| **Risiko Kekeringan / Stres Panas** | `>= 5` hari berturut-turut `precipitation_sum < 1 mm` **dan** `temperature_2m_max > 35°C` | `"Potensi kering & suhu tinggi (>35°C) — jadwalkan irigasi bertahap."` |
| **Risiko Angin Kencang / Rebah** | `wind_gusts_10m_max > 40 km/jam` | `"Potensi angin kencang (>40 km/jam) — waspadai tanaman rebah."` |

> **Graceful Fallback:** Jika request ke Open-Meteo gagal/timeout, backend **wajib** mengembalikan cache terakhir di `weather_cache` (meski melewati TTL) tanpa error 500 ke user.

### C. Derivasi Status Kesehatan Lahan (`fields.status`)
Status lahan ditentukan secara konsisten saat ada perubahan laporan scouting atau update peringatan cuaca (tetap dapat disesuaikan manual oleh Admin/Penyuluh bila diperlukan):
- **`kritis`** (`#C94A38`): Ada laporan scouting aktif (`status != 'selesai'`) dengan `severity = 'tinggi'`, **atau** terdapat laporan `severity = 'sedang'` bersamaan dengan `weather_cache.has_warning = true`.
- **`waspada`** (`#DE802B`): Ada laporan scouting aktif dengan `severity = 'sedang'` atau `'rendah'`, **atau** `weather_cache.has_warning = true`.
- **`sehat`** (`#5C6F2B`): Tidak ada laporan scouting aktif dan `weather_cache.has_warning = false`.

### D. Matriks Rekomendasi Mitigasi Otomatis (*Field Scouting*)
Backend menghasilkan kolom `scouting_reports.recommendation` otomatis dari kombinasi `issue_type` × `severity`:

| `issue_type` | `rendah` | `sedang` | `tinggi` |
| :--- | :--- | :--- | :--- |
| **`hama`** | Pantau populasi hama secara berkala pagi/sore dan pasang perangkap fisik atau agen hayati. | Lakukan pengendalian terpadu (PHT), sanitasi gulma sekitar pematang, dan koordinasikan pengamatan bersama Poktan. | Isolasi area terdampak, segera laporkan ke Penyuluh Pertanian untuk tindakan pengendalian massal dan rekomendasi pestisida sesuai dosis. |
| **`genangan`** | Bersihkan saluran drainase tepi agar aliran air permukaan tetap lancar. | Buat parit pembuangan sementara, turunkan tinggi muka air, dan tunda pemupukan susulan hingga surut. | Segera pompa/alirkan air dari petak utama, amankan tanaman muda, dan ajukan verifikasi risiko gagal panen ke Penyuluh. |
| **`kekeringan`** | Optimalkan mulsa organik untuk menjaga kelembapan tanah dan jadwalkan penyiraman pagi/sore. | Lakukan irigasi bergilir pada fase kritis tanaman dan kurangi dosis pupuk nitrogen berlebih. | Prioritaskan pasokan air darurat/pompanisasi bersama Poktan dan evaluasi percepatan panen jika tanaman mendekati masak. |
| **`penyakit`** | Buang bagian daun/batang bergejala ringan dan perbaiki jarak tanam atau sirkulasi udara. | Terapkan fungisida/bakterisida anjuran secara selektif pada blok terdampak serta hentikan pengairan berlebih. | Karantina petak sakit, musnahkan tanaman terinfeksi berat agar tidak menular, dan minta pendampingan langsung Penyuluh Dinas. |

- **Lapor Cepat via WhatsApp (`wa.me/?text=...`):** Frontend menyediakan tombol 1-klik pada kartu *Field Scouting* dan *Early Warning* cuaca dengan teks ringkas:
  `[TaniScope] Laporan <issue_type> (<severity>) - <field.name> (<commodity>, <region>) | Koordinat: <lat>,<lng> | Mitigasi: <recommendation>`

### E. Evaluasi Transparansi Harga & HET (`market_prices`)
Perhitungan dilakukan di frontend/backend secara konsisten:
- **Selisih / Margin Distribusi (Rp):** `margin_rp = market_price - avg_farmer_price`
- **Persentase Margin (%):** `margin_pct = avg_farmer_price > 0 ? round((margin_rp / avg_farmer_price) * 100) : 0`
- **Status Kepatuhan HET:**
  - `market_price <= het_price` → **`Sesuai HET`** (badge hijau `#5C6F2B`)
  - `market_price > het_price` → **`Di Atas HET`** (badge merah `#C94A38`)
- **Status Stok Wilayah:** `surplus` | `aman` | `defisit`

---

## 4. Matriks Hak Akses (RBAC)

| Aksi / Fitur | Guest (Publik) | Petani (`petani`) | Admin / Penyuluh (`admin`) |
| :--- | :---: | :---: | :---: |
| Lihat halaman `/` (peta publik + harga) | Ya | Ya | Ya |
| Login / Demo 1-Klik | Ya | Ya | Ya |
| Buka `/map` & lihat poligon | Tidak | Hanya milik sendiri | Semua lahan |
| Tambah lahan baru (`POST /fields`) | Tidak | Ya | Ya |
| Edit / hapus lahan (`PUT/DELETE /fields/{id}`) | Tidak | Hanya milik sendiri | Semua lahan |
| Lihat cuaca & warning (`GET /fields/{id}/weather`) | Tidak | Hanya milik sendiri | Semua lahan |
| Buat pin scouting (`POST /fields/{id}/scouting`) | Tidak | Hanya pada lahannya | Semua lahan |
| Ubah status scouting (`PATCH /scouting/{id}/status`) | Tidak | Tidak | Ya |
| Buka `/dashboard` (KPI & grafik) | Tidak | Data lahannya sendiri | Agregasi seluruh daerah |
| Ekspor CSV/PDF (`F-07`) | Tidak | Data lahannya sendiri | Data seluruh daerah |
| Kelola `/prices` (CRUD `market_prices`) | Tidak | Tidak | Ya |
| Muat data sampel demo (`POST /demo/seed`) | Tidak | Tidak | Ya |

---

## 5. Pitching Points & Q&A Cheat Sheet (Persiapan Juri)

1. ***"Kenapa memilih Laravel Rust dibanding PHP atau Node.js?"***  
   Laravel Rust (Tokio + Axum) dikompilasi menjadi *single native binary* dengan konsumsi memori sangat rendah dan *compile-time type safety* sampai ke query database—ideal untuk infrastruktur daerah/edge server berbiaya rendah (terbukti berjalan ringan di mini PC Intel NUC RAM 8 GB) sekaligus tetap memberi produktivitas monolith melalui Inertia.js + React.
2. ***"Bagaimana jika koneksi internet petani atau API cuaca bermasalah?"***  
   Setiap data cuaca Open-Meteo disimpan di tabel `weather_cache` dengan mekanisme *graceful fallback*. Saat API eksternal lambat atau gagal, aplikasi tetap menampilkan data prakiraan tersimpan dengan penanda waktu terakhir diperbarui.
3. ***"Dari mana jaminan data harga di halaman publik valid?"***  
   Harga petani diinput langsung dari blok lahan terdaftar, sedangkan **Harga Pasar & HET** dikurasi oleh **Admin / Penyuluh Dinas** melalui halaman `/prices`, bukan input anonim sembarangan—sehingga perbandingan *Petani vs Pasar/HET* lebih kredibel.
4. ***"Mengapa tidak sekalian ada fitur e-commerce / transaksi?"***  
   TaniScope sengaja fokus memecahkan akar masalah paling kritis dalam ketahanan pangan: **pencegahan risiko gagal panen** dan **transparansi harga/stok**. Fitur transaksi dapat menjadi roadmap fase lanjutan (integrasi dengan koperasi/marketplace lokal).
5. ***"Apakah aplikasi WebGIS ini tidak terlalu berat untuk HP petani spek rendah dan sinyal lemah di sawah?"***  
   Justru kami merancangnya khusus untuk HP kelas bawah: bundle JavaScript dipecah per halaman (peta & grafik hanya dimuat saat dibutuhkan, memakai modul Turf ringan `@turf/area` & `@turf/centroid`, tanpa library PDF berat), peta Leaflet memakai renderer `Canvas` + tombol *Mode Peta Hemat Kuota* (*Satelit ↔ OSM Ringan*), data cuaca dimuat *on-demand* per lahan dengan kompresi HTTP di server Rust, serta dilengkapi tombol GPS *Lokasi Saya*, *Add to Home Screen* (`manifest.json`), dan *Share ke WhatsApp* agar sesuai kebiasaan petani di lapangan.
