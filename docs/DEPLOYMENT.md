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

> **Catatan Penting Laravel Rust `0.5.0`:** Binary `/app/taniscope` secara default bind ke `127.0.0.1:8000` dan membaca **`SERVER_HOST`** serta **`SERVER_PORT`** (bukan `PORT`). Wajib set `SERVER_HOST=0.0.0.0` dan `SERVER_PORT=8000` di `Dockerfile` & `docker-compose.yml` agar container dapat diakses oleh ZimaOS dan Cloudflare Tunnel.

```dockerfile
# Stage 1: Build frontend assets (Vite Plus + React + Tailwind)
FROM node:24-slim AS frontend
WORKDIR /app
COPY .npmrc package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts ./
COPY resources ./resources
COPY public ./public
RUN npm run build

# Stage 2: Build Rust release binary
FROM rust:1.100-slim-bookworm AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config libssl-dev ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY .cargo ./.cargo
COPY Cargo.toml Cargo.lock build.rs ./
COPY src ./src
COPY database ./database
COPY resources/views ./resources/views
COPY --from=frontend /app/public/build ./public/build
RUN cargo build --release

# Stage 3: Lightweight runtime image
FROM debian:bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libssl3 curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/target/release/taniscope /app/taniscope
COPY --from=frontend /app/public /app/public
COPY --from=builder /app/resources/views /app/resources/views
COPY --from=builder /app/database /app/database

ENV APP_ENV=production \
    APP_DEBUG=false \
    SERVER_HOST=0.0.0.0 \
    SERVER_PORT=8000

EXPOSE 8000
CMD ["/app/taniscope"]
```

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
      SERVER_HOST: 0.0.0.0
      SERVER_PORT: "8000"
    healthcheck:
      test: ["CMD-SHELL", "curl -fsS http://127.0.0.1:8000/up || exit 1"]
      interval: 30s
      timeout: 5s
      retries: 3
```

> **Catatan `env_file`, Proxy, & Readiness:** File `.env` produksi dibuat langsung di server ZimaOS (jangan pernah di-commit ke GitHub). Pastikan `DATABASE_URL` menggunakan **Supabase Session Pooler port `5432`**. Backend di `src/app.rs` sudah mengaktifkan `trust_proxies(["*"])` (untuk Cloudflare Tunnel HTTPS & IP klien) serta `trust_hosts` dinamis (`APP_URL` + subdomain + `127.0.0.1` + `localhost`). Gunakan `/up` sebagai *liveness check* (boot HTTP) dan `/ready` sebagai *readiness check* (koneksi Supabase + kelengkapan 9 migrasi & 6 tabel inti); di `docker-compose.yml`, Dewangga opsional dapat mengarahkan `healthcheck` ke `http://127.0.0.1:8000/ready` bila ingin status container menunggu migrasi Supabase selesai.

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
3. Pastikan `APP_URL` di `.env` produksi sudah menggunakan `https://taniscope.domainmu.com` (agar `SESSION_SECURE_COOKIE` otomatis aktif di HTTPS dan `TrustHosts` mengizinkan domain publik tersebut).

---

## 6. Checklist Migrasi & Seed Supabase (Port 5432)
Saat project Supabase sudah dibuat oleh Fawwaz, jalankan langkah berikut (dari container atau laptop dev dengan `.env` yang menunjuk ke **Session Pooler port `5432`**):

```bash
# 1. Pastikan APP_KEY sudah terisi di .env (jika belum, generate sekali):
docker exec taniscope /app/taniscope key:generate --show

# 2. Jalankan migrasi 5 tabel + seed akun demo & 15 petak Indramayu (idempoten):
docker exec taniscope /app/taniscope migrate --force
docker exec taniscope /app/taniscope db:seed --force

# 3. Verifikasi kesiapan koneksi Supabase + kelengkapan migrasi (exit 0 / HTTP 200):
docker exec taniscope /app/taniscope db:ready
curl -i http://127.0.0.1:8000/ready

# 4. Menjelang penjurian (opsional): reset bersih pasca latihan & panaskan cuaca live Open-Meteo:
docker exec taniscope /app/taniscope demo:reset --force
docker exec taniscope /app/taniscope weather:warm --force
```

> **Peringatan Port Supabase:** Gunakan connection string **Session Pooler (`:5432`)**, **BUKAN** Transaction Pooler (`:6543`), karena driver SQL Rust memakai *prepared statements*.

---

## 7. Checklist Keamanan Listrik & Pre-Demo (H-1: 28 Desember)
- [ ] BIOS Intel NUC diatur ke **Restore on AC Power Loss → Power On** agar otomatis menyala setelah mati lampu.
- [ ] Container berjalan dengan `restart: unless-stopped`, `GET /up` → `200`, dan `GET /ready` → `200` (`pending_migrations: 0`) serta `taniscope db:ready` keluar dengan exit code `0`.
- [ ] Akses URL publik HTTPS dari jaringan lain (HP / kuota seluler) untuk memastikan tunnel normal.
- [ ] Uji 2 tombol **Quick Demo Login** (`Demo Petani` → `/map` dan `Demo Admin / Penyuluh` → `/dashboard`).
- [ ] Jalankan `demo:reset --force` lalu `weather:warm --force` 1 jam sebelum presentasi agar 15 petak Indramayu bersih dan cuaca Open-Meteo real-time siap ditampilkan.
- [ ] Rekam **video demo cadangan** berdurasi 3–5 menit sebagai antisipasi jika listrik/internet rumah bermasalah saat presentasi.
