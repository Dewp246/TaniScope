# TaniScope

**WebGIS Pertanian Presisi & Transparansi Harga Pangan**

Platform pemetaan lahan pertanian interaktif yang mengadaptasi konsep **OneSoil** untuk konteks Indonesia—menghubungkan sisi **hulu** (pemetaan poligon lahan, deteksi dini cuaca/gagal panen, dan *field scouting* berbasis peta) dengan sisi **hilir** (transparansi ketersediaan stok panen dan perbandingan harga petani vs harga pasar/HET).

| Atribut | Detail |
| :--- | :--- |
| **Tema Utama Lomba** | *Empowering Innovation Through Technology* |
| **Subtema** | Pertanian dan Ketahanan Pangan |
| **Referensi Utama** | OneSoil (Precision Agriculture & WebGIS) |
| **Target Deadline** | **29 Desember 2026** |
| **Model Akses** | **Guest** (Publik/Konsumen) + **Petani** + **Admin / Penyuluh Dinas** |

---

## Tim Pengembang

| Nama | Peran | Tanggung Jawab Utama |
| :--- | :--- | :--- |
| **Fawwaz Wijdan** | Ketua — Frontend UI + Desain DB | Halaman UI (`/`, `/login`, `/map` layout, `/dashboard`, `/prices`), design tokens Tailwind, grafik Recharts, export CSV/PDF, desain skema & data sampel `database/data/`. |
| **Dewangga Arka Putra** | Anggota — Frontend WebGIS + Deploy & Infra | Komponen peta `<TaniMap />` (Leaflet, `leaflet-draw`, `Turf.js`, pin scouting), `Dockerfile`, `docker-compose.yml`, deployment **ZimaOS** + **Cloudflare Tunnel**, gatekeeper branch `main`. |
| **Muhammad Fahriz Abiliansyah (Abil)** | Anggota — Backend Laravel Rust | Kode Rust (`src/`), auth/RBAC, migrations & seeders (`database/migrations/`, `database/seeders/`), integrasi & caching **Open-Meteo API**, logika rekomendasi mitigasi. |

---

## Tech Stack

| Layer | Teknologi |
| :--- | :--- |
| **Backend** | **Laravel Rust** (`laravel/rust-framework`, dibangun di atas Tokio + Axum) |
| **Penghubung** | **Inertia.js** (monolith tanpa REST API/CORS terpisah) |
| **Frontend UI** | **React + Vite + Tailwind CSS** |
| **WebGIS / Peta** | **Leaflet.js (`preferCanvas`) + `leaflet-draw` + `@turf/area` & `@turf/centroid`** (basemap **Esri World Imagery** + toggle **OSM Ringan**) |
| **Visualisasi Data** | **Recharts** |
| **API Cuaca** | **Open-Meteo API** (di-cache di tabel `weather_cache`) |
| **Database** | **Supabase PostgreSQL** *(Session Pooler port `5432`)* |
| **Deployment** | **Docker Multi-Stage + ZimaOS (Intel NUC i5-5010U, RAM 8 GB, HDD) + Cloudflare Tunnel** |

---

## Color Palette

| Nama | Hex | Penggunaan |
| :--- | :--- | :--- |
| **Warm Ivory (Putih)** | `#F5EFE3` | Latar belakang utama & kanvas dashboard |
| **Olive Green (Hijau)** | `#5C6F2B` | Primary brand, tombol utama, navigasi aktif, poligon `sehat` |
| **Harvest Orange (Oranye)** | `#DE802B` | Accent/CTA (*Tambah Lahan*, *Demo Login*), highlight harga, poligon `waspada` |
| **Warm Sand (Cream)** | `#D8C9A8` | Border card, permukaan sekunder, badge netral |
| **Dark Olive Charcoal** | `#232B14` | Teks utama *(pelengkap kontras, hindari `#000000`)* |
| **Muted Olive Gray** | `#5E6452` | Teks sekunder, label, caption |
| **Terracotta Red** | `#C94A38` | Poligon `kritis`, badge peringatan dini, indikator defisit stok |

---

## Peta Dokumentasi

| Dokumen | Deskripsi |
| :--- | :--- |
| [AGENTS.md](./AGENTS.md) | Instruksi wajib untuk AI coding assistant agar konsisten dengan arsitektur & aturan tim. |
| [docs/PRD.md](./docs/PRD.md) | Product Requirements Document v2.0 (fitur `F-01`–`F-08`, sitemap, skema, timeline 5 hari). |
| [docs/ERD.md](./docs/ERD.md) | Diagram ERD Mermaid, relasi & indeks, DDL PostgreSQL referensi, dan contoh payload `JSONB`. |
| [docs/BUSINESS.md](./docs/BUSINESS.md) | Value proposition, business rules (cuaca, status lahan, matriks mitigasi, HET), RBAC, & Q&A juri. |
| [docs/API_CONTRACT.md](./docs/API_CONTRACT.md) | Daftar route, TypeScript interfaces, kontrak Inertia props, payload request, & `<TaniMap />`. |
| [docs/COLLABORATION.md](./docs/COLLABORATION.md) | Batasan per anggota (Boleh/Jangan), 5 aturan emas anti-bentrok, alur Git, & checklist Day 1. |
| [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) | Arsitektur deploy ZimaOS, `Dockerfile` multi-stage, `docker-compose.yml`, & Cloudflare Tunnel. |

---

## Quick Start

### Prasyarat
- **Rust** `1.99+` (`rustup`)
- **Node.js** `22+` & npm
- **Git**
- **Laravel CLI** (dengan dukungan `laravel new --rust`)
- Akun & project **Supabase PostgreSQL**

### Langkah Menjalankan Lokal
```bash
# 1. Salin template environment variable
cp .env.example .env

# 2. Isi DATABASE_URL di .env menggunakan Session Pooler Supabase (WAJIB port 5432, bukan 6543)

# 3. Install dependency frontend (setelah scaffold Laravel Rust tersedia)
npm install

# 4. Jalankan development server (Rust + Vite)
laravel dev
```

> **Catatan untuk Abil saat inisialisasi `laravel new --rust`:**  
> Jangan sampai menimpa atau menghapus folder `docs/`, `.github/`, serta file `AGENTS.md`, `README.md`, `.gitignore`, dan `.env.example` yang sudah disiapkan di repo ini. Lakukan scaffold di folder sementara lalu salin file hasil scaffold ke root repo (atau merge manual `.gitignore` dan `.env.example`).

---

## Quick Demo Accounts (Target Seeder)

| Role | Email | Keterangan |
| :--- | :--- | :--- |
| **Petani / Poktan** | `petani@taniscope.id` | Tombol 1-klik `Demo Petani` di `/login` |
| **Admin / Penyuluh Dinas** | `admin@taniscope.id` | Tombol 1-klik `Demo Admin / Penyuluh` di `/login` |
