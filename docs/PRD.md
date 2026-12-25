# Product Requirements Document (PRD v2.0): TaniScope

**WebGIS Pertanian Presisi & Transparansi Harga Pangan**

| Atribut | Detail |
| :--- | :--- |
| **Versi Dokumen** | v2.0 (Final Sprint Lomba) |
| **Tema Utama Lomba** | *Empowering Innovation Through Technology* |
| **Subtema** | Pertanian dan Ketahanan Pangan |
| **Referensi Utama** | OneSoil (Precision Agriculture & WebGIS) |
| **Target Deadline** | **29 Desember 2026** |
| **Stack Utama** | Laravel Rust (`laravel/rust-framework`) + Inertia.js (React) + Leaflet.js + Supabase PostgreSQL |
| **Deployment** | Docker Multi-Stage di ZimaOS (Intel NUC i5-5010U, RAM 8 GB) + Cloudflare Tunnel |

### Tim Pengembang
- **Fawwaz Wijdan** — Ketua (*Frontend UI + Desain Database*)
- **Dewangga Arka Putra** — Anggota (*Frontend WebGIS + Deploy & Infra*)
- **Muhammad Fahriz Abiliansyah (Abil)** — Anggota (*Backend — Laravel Rust & Migrations*)

---

## 1. Ringkasan Eksekutif & Nilai Jual

### Latar Belakang Masalah
Banyak kelompok tani (Poktan) dan pemangku kebijakan daerah masih mengandalkan pencatatan manual serta prakiraan cuaca umum, sehingga risiko gagal panen akibat banjir, kekeringan, atau serangan hama sering terlambat dideteksi. Di sisi hilir, konsumen dan petani juga kurang memiliki akses terhadap **transparansi harga** antara harga serap di tingkat petani dengan harga pasar/HET.

### Solusi: TaniScope (Hulu ke Hilir)
**TaniScope** adalah platform WebGIS pertanian presisi yang mengadaptasi konsep **OneSoil** untuk konteks Indonesia. Aplikasi ini menghubungkan sisi **hulu** (pemetaan poligon lahan, deteksi dini cuaca/gagal panen, dan *field scouting* berbasis peta) dengan sisi **hilir** (transparansi ketersediaan stok panen dan perbandingan harga petani vs harga pasar/HET) dalam satu antarmuka yang ringan, cepat, dan mudah digunakan.

### Nilai Jual Utama di Depan Juri
- **End-to-End Impact:** Tidak berhenti pada visualisasi peta lahan, melainkan membantu mencegah gagal panen sekaligus menghadirkan transparansi harga pangan.
- **Technical Innovation:** Menggunakan **Laravel Rust** (`laravel/rust-framework`, Tokio + Axum) yang dikompilasi menjadi *single native binary* dengan *compile-time type safety* hingga ke query database, dipadukan dengan **Inertia.js + React** dan **Leaflet.js**.
- **Demo-Ready:** Halaman awal langsung terbuka untuk publik (tanpa terhalang login) dilengkapi **2 tombol Demo 1-Klik** dan fitur **Muat Data Sampel**.

---

## 2. Akses & Role Pengguna

Struktur akses dirancang ramping menggunakan model **Guest (Publik) + 2 Role Login**:

| Akses | Target Pengguna | Hak Akses & Fitur Utama |
| :--- | :--- | :--- |
| **Guest** *(Tanpa Login)* | **Konsumen / Masyarakat Umum / Juri** | • Melihat peta publik sebaran ketersediaan panen & status wilayah (*read-only*).<br>• Melihat **Transparansi Harga** (*Harga Tingkat Petani vs Harga Pasar/HET*) & grafik perbandingan komoditas.<br>• Mengakses halaman login dan tombol *Quick Demo Login*. |
| **Petani** (`role: 'petani'`) | **Petani / Ketua Poktan** | • Menggambar, mengedit, dan mengelola poligon **lahan miliknya sendiri** (`F-01`, `F-02`).<br>• Melihat prakiraan cuaca lokal 7 hari & badge peringatan dini gagal panen (`F-03`).<br>• Menempatkan pin laporan **Field Scouting** (hama, genangan, kekeringan, penyakit) beserta rekomendasi mitigasi otomatis (`F-04`).<br>• Menginput estimasi hasil panen & **harga jual di tingkat petani**. |
| **Admin / Penyuluh** (`role: 'admin'`) | **Penyuluh Pertanian / Dinas / Admin Daerah** | • Memantau **seluruh lahan dari semua petani** dalam satu peta terpusat dengan filter status *Waspada/Kritis*.<br>• Mengakses dashboard KPI keseluruhan, grafik curah hujan, distribusi status, dan estimasi panen daerah (`F-05`).<br>• Memverifikasi dan menindaklanjuti laporan *Field Scouting* dari petani.<br>• Mengelola CRUD **Harga Pasar / Acuan HET & status stok** (`F-08`).<br>• Menjalankan **Muat Data Sampel Demo** (`F-06`) dan **Ekspor Laporan CSV/PDF** (`F-07`). |

> **Wajib untuk Demo Lomba:** Pada halaman `/login`, wajib tersedia **2 tombol Quick Demo Login 1-Klik**:
> - `Demo Petani` (`petani@taniscope.id`)
> - `Demo Admin / Penyuluh` (`admin@taniscope.id`)
>
> *(Role **Distributor** sengaja tidak dipisah pada v2.0 agar cakupan tetap fokus dan selesai tepat waktu; data harga pasar/grosir dikelola langsung oleh Admin/Penyuluh.)*

---

## 3. Daftar Halaman (Sitemap — 5 Halaman Utama)

| No | Route | Akses | Isi & Fungsi Utama | PIC Frontend |
| :--- | :--- | :--- | :--- | :--- |
| **1** | `/` | **Guest**, Petani, Admin | **Landing & Peta Publik Transparansi Harga** — Hero singkat, peta sebaran ketersediaan pangan (*read-only*), kartu & tabel perbandingan **Harga Petani vs Harga Pasar/HET** per komoditas, serta tombol *Masuk / Coba Demo*. | **Fawwaz** (layout & panel harga) + **Dewangga** (`<TaniMap />`) |
| **2** | `/login` (& `/register`) | Publik | **Auth & Quick Demo** — Form login/registrasi dan **2 tombol Demo 1-Klik** (*Demo Petani* & *Demo Admin/Penyuluh*). | **Fawwaz** |
| **3** | `/map` | **Petani**, **Admin** | **WebGIS Workspace (Halaman Inti ala OneSoil)** — Peta satelit full-screen, filter komoditas & status (`Sehat` / `Waspada` / `Kritis`), tombol **Gambar Lahan Baru** (`leaflet-draw` + auto-luas hektar via `Turf.js`), **Side Drawer detail lahan** (info tanam, harga petani, cuaca 7 hari + *early warning*), dan **Drop Pin Field Scouting** + rekomendasi mitigasi. | **Dewangga** (Peta, Draw, Pin) + **Fawwaz** (Side Drawer & Cuaca) |
| **4** | `/dashboard` | **Petani**, **Admin** | **Dashboard Ringkasan & Estimasi Panen** — KPI Cards (Total Luas Ha, Lahan Kritis, Estimasi Panen Ton, Rata-rata Harga Petani), grafik **Recharts** (tren curah hujan, distribusi status lahan, tren/perbandingan harga), tabel laporan *Field Scouting* (Admin dapat ubah status tindak lanjut), tombol **Export CSV/PDF** & **Muat Data Sampel**. | **Fawwaz** |
| **5** | `/prices` | **Admin** | **Manajemen Harga Pasar & HET** — Form CRUD untuk memperbarui `market_price`, `het_price`, `avg_farmer_price`, dan `stock_status` per komoditas & wilayah yang otomatis tampil di halaman publik `/`. | **Fawwaz** |

---

## 4. Design System & Color Palette

Palet utama mengusung nuansa *earthy/organic* yang modern untuk agroteknologi:

| Peran | Hex | Penggunaan |
| :--- | :--- | :--- |
| **Warm Ivory / Putih** *(Background)* | `#F5EFE3` | Latar belakang utama halaman & kanvas dashboard. |
| **Olive Green** *(Primary)* | `#5C6F2B` | Logo, tombol utama, navigasi aktif, **poligon status `sehat`**. |
| **Harvest Orange** *(Accent / CTA)* | `#DE802B` | Tombol aksi penting (*Tambah Lahan*, *Demo Login*), highlight harga/panen, **poligon status `waspada`**. |
| **Warm Sand / Cream** *(Surface & Border)* | `#D8C9A8` | Border card, latar sekunder (*subtle surface*), sidebar/badge netral. |

### Warna Pelengkap (Kontras & Status)
| Peran | Hex | Penggunaan |
| :--- | :--- | :--- |
| **Dark Olive Charcoal** *(Teks Utama)* | `#232B14` | Heading, body text utama (hindari `#000000` murni agar tetap harmonis). |
| **Muted Olive Gray** *(Teks Sekunder)* | `#5E6452` | Label, caption, metadata, placeholder. |
| **Terracotta Red** *(Kritis / Danger)* | `#C94A38` | **Poligon status `kritis`**, badge peringatan dini cuaca/gagal panen, indikator defisit stok. |

---

## 5. Kebutuhan Fungsional (Functional Requirements)

| Kode | Fitur | Prioritas | Deskripsi |
| :--- | :--- | :---: | :--- |
| `F-01` | **Interactive Field Mapper** | **P0** | Menggambar poligon lahan pada peta satelit (Leaflet + `leaflet-draw`), input nama lahan, wilayah, komoditas (`Padi`, `Jagung`, `Cabai`, `Bawang Merah`), tanggal tanam, estimasi panen, dan harga petani. Luas (`area_ha`) dan titik tengah (`centroid_lat`, `centroid_lng`) dihitung otomatis dari GeoJSON menggunakan `Turf.js`. |
| `F-02` | **Peta Status & Layer Kesehatan Lahan** | **P0** | Pewarnaan poligon otomatis berdasarkan status: Hijau `#5C6F2B` (`sehat`), Oranye `#DE802B` (`waspada`), Merah `#C94A38` (`kritis`). Dilengkapi filter komoditas/status serta klik poligon untuk membuka *Side Drawer* detail lahan. |
| `F-03` | **Cuaca Lokal & Peringatan Dini** | **P0** | Mengambil data cuaca real-time & prakiraan 7 hari dari **Open-Meteo API** berdasarkan koordinat centroid lahan, di-cache pada tabel `weather_cache`. Menampilkan *early warning badge* otomatis jika curah hujan atau suhu melampaui ambang risiko. |
| `F-04` | **Field Scouting (Pin Laporan Lapangan)** | **P0** | Menaruh pin di dalam/sekitar poligon untuk melaporkan masalah (`hama`, `genangan`, `kekeringan`, `penyakit`) beserta tingkat keparahan (`rendah`, `sedang`, `tinggi`) dan catatan. Backend menghasilkan teks rekomendasi mitigasi otomatis (*rule-based*). Admin dapat memperbarui status (`open` → `ditindaklanjuti` → `selesai`). |
| `F-05` | **Dashboard Ringkasan & Estimasi Panen** | **P1** | KPI Cards dan grafik interaktif **Recharts** (distribusi status lahan, tren curah hujan 7 hari, perbandingan harga & estimasi total tonase panen) yang ikut berubah sesuai filter/data terbaru. |
| `F-06` | **Mode Demo / Data Sampel Bawaan** | **P1** | Tombol sekali klik **Muat Data Sampel** untuk mengisi 10–15 poligon sawah realistis (beserta laporan scouting, cache cuaca fallback, dan data harga pasar) agar demo selalu siap eksplorasi. |
| `F-07` | **Ekspor Laporan (CSV/PDF)** | **P2** | Ekspor ringkasan kondisi lahan dan daftar temuan *field scouting* dalam format CSV/PDF (dikerjakan *client-side* di React agar cepat dan stabil). |
| `F-08` | **Transparansi & Manajemen Harga Pasar / HET** | **P1** | Halaman publik `/` menampilkan perbandingan *Harga Petani vs Harga Pasar/HET* dan status stok (`surplus`, `aman`, `defisit`). Admin mengelola pembaruan data melalui halaman `/prices`. |

---

## 6. Alur Demo Lomba (Target 3–5 Menit)

1. **Tampilan Publik / Guest (`/`) — 45 detik:** Tunjukkan bahwa siapa pun (konsumen/juri) bisa langsung melihat peta sebaran ketersediaan pangan dan transparansi harga *Petani vs Pasar/HET* tanpa login.
2. **Quick Demo Login (`/login`) — 15 detik:** Klik tombol **`Demo Petani`** untuk masuk instan.
3. **WebGIS Workspace (`/map`) — 90 detik:**
   - Filter lahan berdasarkan status/komoditas dan klik salah satu poligon untuk membuka *Side Drawer*.
   - Tunjukkan **cuaca lokal 7 hari & peringatan dini** dari Open-Meteo.
   - Demo **Tambah Lahan Baru** dengan menggambar poligon di peta satelit → luas hektar terhitung otomatis dan tersimpan.
   - Demo **Drop Pin Field Scouting** (misal *hama* atau *genangan*) → rekomendasi mitigasi langsung muncul.
4. **Perspektif Admin / Penyuluh (`/dashboard` & `/prices`) — 60 detik:**
   - Beralih ke akun **`Demo Admin / Penyuluh`**.
   - Tunjukkan peta seluruh lahan, KPI Cards, grafik **Recharts**, tindak lanjuti laporan scouting, dan perbarui 1 harga pasar/HET di `/prices` (yang langsung berubah di `/`).
   - Klik **Export CSV/PDF** sebagai penutup pelaporan dinas.

---

## 7. Kebutuhan Non-Fungsional

- **Performa:** Render peta satelit dan hingga 50 poligon GeoJSON < 3 detik.
- **Keandalan Demo:** Respons Open-Meteo wajib di-cache di database (`weather_cache`) dengan *graceful fallback* ke data cache/sampel bila API eksternal melambat atau rate-limit.
- **Responsivitas:** Dioptimalkan untuk layar desktop/proyektor presentasi dan tetap nyaman dibuka dari perangkat mobile.
- **Keamanan & Akses:** Password disimpan sebagai `password_hash`; validasi role dilakukan di backend Rust (`petani` hanya dapat mengubah/menghapus lahannya sendiri). File `.env` tidak pernah di-commit ke Git.

---

## 8. Tech Stack & Arsitektur

Aplikasi dibangun sebagai **1 repositori monolith modern** (tidak perlu 2 backend terpisah dan bebas masalah CORS):

| Layer | Teknologi | Peran |
| :--- | :--- | :--- |
| **Backend** | **Laravel Rust** (`laravel/rust-framework`, Tokio + Axum) | Routing, auth/session & RBAC, validasi, query DB *compile-time typed*, integrasi & caching Open-Meteo API, logika *early warning* & mitigasi. |
| **Penghubung** | **Inertia.js** | Menghubungkan handler Rust (`src/http/handlers/`) langsung ke halaman React (`resources/js/pages/`) tanpa API layer terpisah. |
| **Frontend UI** | **React + Vite + Tailwind CSS** | UI dashboard, halaman publik, *Side Drawer*, form input, dan *client-side export* CSV/PDF. |
| **WebGIS** | **Leaflet.js + `leaflet-draw` + `Turf.js`** | Basemap satelit **Esri World Imagery**, render/filter poligon GeoJSON, gambar poligon + hitung luas otomatis, dan pin scouting. |
| **Visualisasi Data** | **Recharts** | Grafik tren curah hujan 7 hari, distribusi status lahan, dan perbandingan harga komoditas. |
| **Cuaca Eksternal** | **Open-Meteo API** | Gratis tanpa API key; diambil berdasarkan `centroid_lat` & `centroid_lng` tiap lahan. |
| **Database** | **Supabase PostgreSQL** | Cloud Postgres bersama untuk seluruh tim. **WAJIB gunakan Session Pooler (port `5432`)**, **bukan** Transaction Pooler (`6543`), karena *prepared statements* pada driver SQL Rust. |
| **Deployment** | **Docker Multi-Stage + ZimaOS (Intel NUC i5-5010U, RAM 8 GB, HDD) + Cloudflare Tunnel** | Binary Rust + hasil build Vite (`public/build`) dikemas ke 1 container (`restart: unless-stopped`), diakses publik via HTTPS lewat Cloudflare Tunnel. **Build image dilakukan di laptop, bukan compile Rust langsung di NUC HDD.** |

### Struktur Direktori Utama
```text
TaniScope/
├── src/                        # Backend Laravel Rust (Abil)
│   ├── main.rs
│   ├── http/handlers/          # Inertia & action handlers
│   ├── http/middleware/        # Auth & role middleware
│   └── models/                 # Typed DB models
├── database/
│   ├── data/                   # Raw JSON sampel GeoJSON & harga (Fawwaz)
│   ├── migrations/             # Migrations Postgres (Abil)
│   └── seeders/                # Seeders demo (Abil)
├── resources/
│   ├── css/                    # Tailwind & design tokens (Fawwaz)
│   └── js/
│       ├── pages/              # Halaman Inertia (Fawwaz)
│       ├── layouts/            # Layout global (Fawwaz)
│       └── components/
│           ├── ui/             # Komponen UI umum (Fawwaz)
│           ├── dashboard/      # KPI & Recharts (Fawwaz)
│           └── map/            # WebGIS Leaflet & Draw (Dewangga)
├── docs/                       # PRD.md & COLLABORATION.md
├── Dockerfile                  # Build produksi (Dewangga)
├── docker-compose.yml          # Config container ZimaOS (Dewangga)
└── .env.example                # Template environment variable
```

---

## 9. Skema Database PostgreSQL (5 Tabel)

Seluruh perubahan skema wajib melalui `database/migrations/` (dikelola oleh **Abil**). Geometri poligon disimpan sebagai **`JSONB`** berisi objek GeoJSON standar agar pengembangan cepat dan ringan.

### 1. `users`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGSERIAL` / `UUID` (PK) | Identitas pengguna |
| `name` | `VARCHAR` | Nama lengkap |
| `email` | `VARCHAR` (UNIQUE) | Email login |
| `password_hash` | `TEXT` | Hash password |
| `role` | `VARCHAR` | `'petani'` \| `'admin'` |
| `region` | `VARCHAR` | Kecamatan / Kabupaten |
| `created_at` | `TIMESTAMPTZ` | Waktu dibuat |

### 2. `fields` *(Poligon Lahan)*
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGSERIAL` / `UUID` (PK) | Identitas lahan |
| `user_id` | FK → `users.id` | Pemilik lahan |
| `name` | `VARCHAR` | Nama blok/petak lahan |
| `region` | `VARCHAR` | Kecamatan / Kabupaten |
| `commodity` | `VARCHAR` | `'Padi'` \| `'Jagung'` \| `'Cabai'` \| `'Bawang Merah'` |
| `planting_date` | `DATE` | Tanggal tanam |
| `estimated_harvest_date` | `DATE` | Perkiraan tanggal panen |
| `area_ha` | `DOUBLE PRECISION` | Luas lahan (hektar) |
| `estimated_yield_ton` | `DOUBLE PRECISION` | Estimasi hasil panen (ton) |
| `farmer_price_per_kg` | `INTEGER` | Harga jual tingkat petani (Rp/kg) |
| `status` | `VARCHAR` | `'sehat'` \| `'waspada'` \| `'kritis'` |
| `geojson` | `JSONB` | Objek GeoJSON Polygon/Feature |
| `centroid_lat` | `DOUBLE PRECISION` | Latitude titik tengah (untuk cuaca) |
| `centroid_lng` | `DOUBLE PRECISION` | Longitude titik tengah (untuk cuaca) |
| `created_at` | `TIMESTAMPTZ` | Waktu dibuat |

### 3. `scouting_reports` *(Pin Laporan Lapangan)*
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGSERIAL` / `UUID` (PK) | Identitas laporan |
| `field_id` | FK → `fields.id` | Lahan terkait |
| `user_id` | FK → `users.id` | Pelapor |
| `lat` | `DOUBLE PRECISION` | Latitude pin |
| `lng` | `DOUBLE PRECISION` | Longitude pin |
| `issue_type` | `VARCHAR` | `'hama'` \| `'genangan'` \| `'kekeringan'` \| `'penyakit'` |
| `severity` | `VARCHAR` | `'rendah'` \| `'sedang'` \| `'tinggi'` |
| `notes` | `TEXT` | Catatan lapangan |
| `recommendation` | `TEXT` | Rekomendasi mitigasi otomatis |
| `status` | `VARCHAR` | `'open'` \| `'ditindaklanjuti'` \| `'selesai'` |
| `created_at` | `TIMESTAMPTZ` | Waktu dibuat |

### 4. `market_prices` *(Transparansi Harga & HET)*
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGSERIAL` / `UUID` (PK) | Identitas entri harga |
| `commodity` | `VARCHAR` | Komoditas pangan |
| `region` | `VARCHAR` | Wilayah / pasar acuan |
| `avg_farmer_price` | `INTEGER` | Rata-rata harga petani (Rp/kg) |
| `market_price` | `INTEGER` | Harga pasar konsumen (Rp/kg) |
| `het_price` | `INTEGER` | Harga Eceran Tertinggi (Rp/kg) |
| `stock_status` | `VARCHAR` | `'surplus'` \| `'aman'` \| `'defisit'` |
| `updated_by` | FK → `users.id` | Admin yang memperbarui |
| `recorded_at` | `TIMESTAMPTZ` | Waktu pencatatan/pembaruan |

### 5. `weather_cache` *(Cache Open-Meteo API)*
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGSERIAL` / `UUID` (PK) | Identitas cache |
| `field_id` | FK → `fields.id` | Lahan terkait |
| `payload_json` | `JSONB` | Data prakiraan cuaca 7 hari |
| `has_warning` | `BOOLEAN` | Flag peringatan dini aktif |
| `warning_message` | `TEXT` (nullable) | Ringkasan pesan peringatan |
| `fetched_at` | `TIMESTAMPTZ` | Waktu pengambilan terakhir |

---

## 10. Kontrak Data (Inertia Props) & Komponen `<TaniMap />`

Disepakati di awal agar **Fawwaz**, **Dewangga**, dan **Abil** dapat bekerja paralel menggunakan *dummy data* tanpa saling menunggu. Semua nama key wajib menggunakan bahasa Inggris `snake_case` yang konsisten.

### A. Kontrak Field Object (`FieldItem`)
```ts
export type FieldStatus = 'sehat' | 'waspada' | 'kritis';
export type Commodity = 'Padi' | 'Jagung' | 'Cabai' | 'Bawang Merah';

export interface FieldItem {
  id: number | string;
  user_id: number | string;
  name: string;
  region: string;
  commodity: Commodity;
  planting_date: string;           // ISO date "YYYY-MM-DD"
  estimated_harvest_date: string;  // ISO date "YYYY-MM-DD"
  area_ha: number;
  estimated_yield_ton: number;
  farmer_price_per_kg: number;
  status: FieldStatus;
  geojson: GeoJSON.Polygon | GeoJSON.Feature;
  centroid_lat: number;
  centroid_lng: number;
  created_at: string;
}
```

### B. Kontrak Scouting Report (`ScoutingReportItem`)
```ts
export interface ScoutingReportItem {
  id: number | string;
  field_id: number | string;
  user_id: number | string;
  lat: number;
  lng: number;
  issue_type: 'hama' | 'genangan' | 'kekeringan' | 'penyakit';
  severity: 'rendah' | 'sedang' | 'tinggi';
  notes: string;
  recommendation: string;
  status: 'open' | 'ditindaklanjuti' | 'selesai';
  created_at: string;
}
```

### C. Kontrak Market Price (`MarketPriceItem`)
```ts
export interface MarketPriceItem {
  id: number | string;
  commodity: Commodity;
  region: string;
  avg_farmer_price: number;
  market_price: number;
  het_price: number;
  stock_status: 'surplus' | 'aman' | 'defisit';
  updated_by: number | string;
  recorded_at: string;
}
```

### D. Kontrak Weather (`WeatherCacheItem`)
```ts
export interface WeatherCacheItem {
  field_id: number | string;
  payload_json: Record<string, unknown>; // Response harian 7 hari dari Open-Meteo
  has_warning: boolean;
  warning_message: string | null;
  fetched_at: string;
}
```

### E. Kontrak Props Komponen `<TaniMap />` (Milik Dewangga)
```ts
export type TaniMapMode = 'public' | 'petani' | 'admin';

export interface TaniMapProps {
  fields: FieldItem[];
  scoutingReports?: ScoutingReportItem[];
  mode: TaniMapMode;
  selectedFieldId?: number | string | null;
  onSelectField?: (field: FieldItem) => void;
  onCreateField?: (draft: {
    geojson: GeoJSON.Polygon;
    area_ha: number;
    centroid_lat: number;
    centroid_lng: number;
  }) => void;
  onDropPin?: (pin: {
    field_id: number | string;
    lat: number;
    lng: number;
  }) => void;
}
```

> **Catatan:** Pada `mode="public"`, `<TaniMap />` berjalan *read-only* (tanpa toolbar gambar poligon maupun drop pin).

---

## 11. Sprint Timeline 5 Hari (24–29 Desember 2026)

| Hari / Tanggal | Fawwaz (Ketua — UI + DB) | Dewangga (WebGIS + Deploy) | Abil (Backend Laravel Rust) |
| :--- | :--- | :--- | :--- |
| **Hari 1 (24 Des)**<br>*Kickoff & Pondasi* | • Buat project Supabase (`DATABASE_URL` port `5432`) & repo GitHub.<br>• Wireframe cepat 3 layar di Figma (`/`, `/map`, `/dashboard`) sesuai palet.<br>• Siapkan 10–15 poligon sawah sampel di `database/data/`. | • Setup `Dockerfile` multi-stage & `docker-compose.yml`.<br>• Uji deploy *hello world* ke ZimaOS + Cloudflare Tunnel.<br>• Mulai komponen `<TaniMap />` dengan basemap satelit Esri. | • Jalankan `laravel new taniscope --rust`, push awal ke `main` & `dev`.<br>• Kunci dependency frontend di 1 commit awal bareng tim.<br>• Migrations 5 tabel + seeder akun demo (`petani`, `admin`). |
| **Hari 2 (25 Des)**<br>*Core Map & Auth* | • Setup design tokens Tailwind (`#F5EFE3`, `#5C6F2B`, `#DE802B`, `#D8C9A8`).<br>• Bangun halaman `/login` (+ 2 tombol Demo 1-Klik) & kerangka `/`. | • Selesaikan render poligon berwarna, filter komoditas/status (`F-02`), & `mode="public"`.<br>• Mulai fitur gambar poligon baru + hitung luas `Turf.js` (`F-01`). | • Auth/RBAC (`petani`, `admin`) + route *Quick Demo Login*.<br>• CRUD `fields` (termasuk pembatasan kepemilikan `petani` vs `admin`).<br>• Handler Inertia `/` dan `/map`. |
| **Hari 3 (26 Des)**<br>*Cuaca & Scouting* | • Bangun *Side Drawer* detail lahan + tampilan cuaca 7 hari & *early warning*.<br>• Bangun panel/form *Field Scouting* & halaman `/prices`. | • Finalisasi `onCreateField` (`F-01`) dan fitur drop pin *Field Scouting* (`F-04`) + legenda peta.<br>• Integrasi `<TaniMap />` penuh ke `/` dan `/map`. | • Integrasi & caching **Open-Meteo API** (`weather_cache`) + logika *early warning* (`F-03`).<br>• Endpoint *Field Scouting* + rekomendasi mitigasi otomatis (`F-04`).<br>• Endpoint CRUD `market_prices` (`F-08`). |
| **Hari 4 (27 Des)**<br>*Dashboard & Polish* | • Bangun `/dashboard`: KPI Cards, grafik **Recharts**, tabel scouting, tombol **Muat Data Sampel**, dan **Export CSV/PDF** (`F-05`, `F-07`). | • Uji build Docker produksi lengkap di laptop → deploy ke ZimaOS.<br>• Cek HTTPS Cloudflare Tunnel, responsivitas peta, & *error boundary*. | • Endpoint **Muat Data Sampel** (`F-06`) & agregasi data `/dashboard` (`F-05`).<br>• Uji *fallback* cuaca offline & verifikasi seluruh validasi RBAC. |
| **Hari 5 (28 Des)**<br>*Freeze & Pitch* | • Uji alur demo 3–5 menit & finalisasi slide/materi presentasi. | • Feature freeze, merge final `dev` → `main`, deploy stabil di ZimaOS, & rekam video demo cadangan. | • Bugfix minor hasil pengujian end-to-end & pastikan seed database bersih. |
| **Deadline (29 Des)** | **Cek ulang link publik & demo login, lalu submit lomba.** | | |
