# Panduan Deployment (Docker + ZimaOS + Cloudflare Tunnel) — TaniScope

Dokumen ini menjadi acuan **Dewangga** (PIC Deploy & Infra) untuk merilis **TaniScope** ke server mini PC **Intel NUC i5-5010U (RAM 8 GB, HDD)** yang menjalankan **ZimaOS**.

> **⚠️ Peringatan Hardware (HDD):**  
> **Jangan** menjalankan `cargo build --release` langsung di Intel NUC ber-HDD karena proses I/O dan kompilasi Rust akan sangat lambat. **Build Docker image dilakukan di laptop dev**, lalu image-nya dikirim ke ZimaOS.

---

## 1. Arsitektur Deployment

```mermaid
flowchart LR
    Dev["Laptop Dev (Docker Build Multi-Stage)"] -->|Push GHCR / docker save| Zima["ZimaOS — Intel NUC i5-5010U (8 GB RAM)"]
    Zima --> App["Container: taniscope (Laravel Rust + Vite Build)"]
    App -->|Session Pooler Port 5432| Supa["Supabase PostgreSQL"]
    App -->|Cached Fetch| Meteo["Open-Meteo API"]
    CF["Cloudflare Tunnel (cloudflared)"] --> App
    Judge["Juri / Publik (HTTPS)"] --> CF
```

---

## 2. Referensi `Dockerfile` Multi-Stage

Sesuaikan `taniscope` dengan nama binary di `Cargo.toml` setelah Abil selesai melakukan scaffold `laravel new --rust`:

```dockerfile
# Stage 1: Build frontend assets (Vite + React + Tailwind)
FROM node:22-slim AS frontend
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY resources ./resources
COPY vite.config.* postcss.config.* tailwind.config.* ./
COPY public ./public
RUN npm run build

# Stage 2: Build Rust release binary
FROM rust:1.99-slim AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config libssl-dev ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY Cargo.toml Cargo.lock build.rs ./
COPY src ./src
COPY database ./database
COPY --from=frontend /app/public/build ./public/build
RUN cargo build --release

# Stage 3: Lightweight runtime image
FROM debian:bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libssl3 \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/target/release/taniscope /app/taniscope
COPY --from=frontend /app/public /app/public
COPY --from=builder /app/database /app/database

ENV APP_ENV=production \
    APP_DEBUG=false \
    PORT=8000

EXPOSE 8000
CMD ["/app/taniscope"]
```

*(Jika Laravel Rust menghasilkan folder view tambahan atau memerlukan `bootstrap/ssr`, tambahkan instruksi `COPY` yang sesuai pada Stage 3.)*

---

## 3. Referensi `docker-compose.yml` (Untuk Custom App ZimaOS)

```yaml
services:
  taniscope:
    image: taniscope:latest
    container_name: taniscope
    restart: unless-stopped
    ports:
      - "8000:8000"
    env_file:
      - .env
    environment:
      APP_ENV: production
      APP_DEBUG: "false"
      PORT: "8000"
    healthcheck:
      test: ["CMD-SHELL", "exit 0"]
      interval: 30s
      timeout: 5s
      retries: 3
```

> **Catatan `env_file`:** File `.env` produksi dibuat langsung di server ZimaOS (jangan pernah di-commit ke GitHub). Pastikan `DATABASE_URL` menggunakan **Supabase Session Pooler port `5432`**.

---

## 4. Langkah Build di Laptop & Transfer ke ZimaOS

### Opsi A — Transfer File Langsung via `docker save` (Cepat untuk LAN)
```bash
# 1. Di laptop dev
docker build -t taniscope:latest .
docker save -o taniscope.tar taniscope:latest

# 2. Kirim ke NUC ZimaOS (ganti user & IP NUC)
scp taniscope.tar user@<IP-NUC>:/DATA/AppData/taniscope/

# 3. Di terminal NUC ZimaOS
docker load -i /DATA/AppData/taniscope/taniscope.tar
```

### Opsi B — Via GitHub Container Registry (GHCR)
Push image `ghcr.io/<username>/taniscope:latest` dari laptop (atau GitHub Actions), lalu ganti `image:` di `docker-compose.yml` ZimaOS dan klik **Update/Pull**.

---

## 5. Setup Cloudflare Tunnel (Publikasi HTTPS Tanpa Port Forwarding)
1. Pasang **Cloudflare Tunnel (`cloudflared`)** dari App Store ZimaOS (atau jalankan sebagai container).
2. Di dashboard **Cloudflare Zero Trust → Networks → Tunnels**, arahkan **Public Hostname** (misalnya `taniscope.domainmu.com`) ke service internal: `http://<IP-NUC>:8000` (atau `http://taniscope:8000` jika satu Docker network).
3. Pastikan `APP_URL` di `.env` produksi sudah menggunakan `https://taniscope.domainmu.com`.

---

## 6. Checklist Keamanan Listrik & Pre-Demo (H-1: 28 Desember)
- [ ] BIOS Intel NUC diatur ke **Restore on AC Power Loss → Power On** agar otomatis menyala setelah mati lampu.
- [ ] Container berjalan dengan `restart: unless-stopped`.
- [ ] Akses URL publik HTTPS dari jaringan lain (HP / kuota seluler) untuk memastikan tunnel normal.
- [ ] Uji 2 tombol **Quick Demo Login** (`Demo Petani` dan `Demo Admin / Penyuluh`).
- [ ] Pastikan 10–15 poligon sampel, laporan scouting, data harga pasar, dan cache cuaca sudah terisi di Supabase.
- [ ] Rekam **video demo cadangan** berdurasi 3–5 menit sebagai antisipasi jika listrik/internet rumah bermasalah saat presentasi.
