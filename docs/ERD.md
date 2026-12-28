# Entity Relationship Diagram (ERD) & Skema Database — TaniScope

Dokumen ini menjadi sumber kebenaran tunggal untuk struktur database **PostgreSQL (Supabase)** pada TaniScope.

> **Pengingat Koneksi Supabase (Wajib):**  
> Gunakan connection string **Session Pooler (port `5432`)**, **bukan** Transaction Pooler (port `6543`). Driver SQL Rust memakai *prepared statements* yang tidak kompatibel dengan *transaction pooling* PgBouncer.  
> **Pengingat Kolaborasi:** Seluruh perubahan tabel wajib dibuat melalui `database/migrations/` (area **Abil**). Jangan mengubah kolom langsung lewat tombol UI Supabase.

---

## 1. Diagram ERD (Mermaid)

```mermaid
erDiagram
    users ||--o{ fields : "owns"
    users ||--o{ scouting_reports : "reports"
    users ||--o{ market_prices : "updates"
    fields ||--o{ scouting_reports : "has"
    fields ||--o| weather_cache : "caches"

    users {
        BIGSERIAL id PK
        VARCHAR name
        VARCHAR email UK
        TEXT password_hash
        VARCHAR role "petani | admin"
        VARCHAR region
        TIMESTAMPTZ created_at
    }

    fields {
        BIGSERIAL id PK
        BIGINT user_id FK
        VARCHAR name
        VARCHAR region
        VARCHAR commodity "Padi | Jagung | Cabai | Bawang Merah"
        DATE planting_date
        DATE estimated_harvest_date
        DOUBLE_PRECISION area_ha
        DOUBLE_PRECISION estimated_yield_ton
        INTEGER farmer_price_per_kg
        VARCHAR status "sehat | waspada | kritis"
        JSONB geojson
        DOUBLE_PRECISION centroid_lat
        DOUBLE_PRECISION centroid_lng
        TIMESTAMPTZ created_at
    }

    scouting_reports {
        BIGSERIAL id PK
        BIGINT field_id FK
        BIGINT user_id FK
        DOUBLE_PRECISION lat
        DOUBLE_PRECISION lng
        VARCHAR issue_type "hama | genangan | kekeringan | penyakit"
        VARCHAR severity "rendah | sedang | tinggi"
        TEXT notes
        TEXT recommendation
        VARCHAR status "open | ditindaklanjuti | selesai"
        TIMESTAMPTZ created_at
    }

    market_prices {
        BIGSERIAL id PK
        VARCHAR commodity "Padi | Jagung | Cabai | Bawang Merah"
        VARCHAR region
        INTEGER avg_farmer_price
        INTEGER market_price
        INTEGER het_price
        VARCHAR stock_status "surplus | aman | defisit"
        BIGINT updated_by FK
        TIMESTAMPTZ recorded_at
    }

    weather_cache {
        BIGSERIAL id PK
        BIGINT field_id FK_UK
        JSONB payload_json
        BOOLEAN has_warning
        TEXT warning_message
        TIMESTAMPTZ fetched_at
    }
```

---

## 2. Aturan Relasi & Integritas Data

| Relasi | Kardinalitas | `ON DELETE` | Keterangan |
| :--- | :--- | :--- | :--- |
| `users.id` → `fields.user_id` | 1 : N | `CASCADE` | Satu petani dapat memiliki banyak poligon lahan. |
| `fields.id` → `scouting_reports.field_id` | 1 : N | `CASCADE` | Jika lahan dihapus, seluruh pin laporan scouting milik lahan tersebut ikut terhapus. |
| `users.id` → `scouting_reports.user_id` | 1 : N | `RESTRICT` | Melacak siapa pelapor temuan lapangan. |
| `users.id` → `market_prices.updated_by` | 1 : N | `SET NULL` | Admin/Penyuluh terakhir yang memperbarui entri harga pasar & HET. |
| `fields.id` → `weather_cache.field_id` | 1 : 0..1 | `CASCADE` | Setiap lahan memiliki maksimal 1 baris cache cuaca terbaru (`UNIQUE`). |

### Constraint Penting
- `users.email` bersifat `UNIQUE NOT NULL`.
- **Penyelarasan Laravel Rust:** Pada migration aktual (`0001_01_01_000000_create_users_table.rs`), kolom hash password memakai nama **`password`** (bertipe `PasswordHash` di `#[derive(Authenticatable)]` + `#[serde(skip)]`) agar autentikasi sesi bawaan Laravel Rust bekerja native tanpa kebocoran ke JSON/Inertia.
- `weather_cache.field_id` bersifat `UNIQUE NOT NULL` (memudahkan operasi `UPSERT`).
- Nilai enum dijaga dengan `CHECK` constraint agar data bersih tanpa bergantung pada PostgreSQL `ENUM` type (yang lebih kaku saat migrasi).
- Nilai numerik positif dijaga: `area_ha > 0`, `estimated_yield_ton >= 0`, harga `>= 0`.

---

## 3. Indeks yang Direkomendasikan

| Indeks | Tujuan |
| :--- | :--- |
| `idx_fields_user_id` on `fields(user_id)` | Mempercepat query lahan milik petani tertentu di `/map` dan `/dashboard`. |
| `idx_fields_status` on `fields(status)` | Mempercepat filter status (`sehat`, `waspada`, `kritis`). |
| `idx_fields_commodity` on `fields(commodity)` | Mempercepat filter komoditas di peta publik & workspace. |
| `idx_scouting_field_status` on `scouting_reports(field_id, status)` | Mempercepat perhitungan status kesehatan lahan dan daftar laporan aktif. |
| `idx_market_prices_commodity_region` on `market_prices(commodity, region)` | Mempercepat lookup tabel transparansi harga di `/` dan `/prices`. |

---

## 4. Referensi DDL PostgreSQL (Untuk Diterjemahkan ke Migration Rust)

File SQL di bawah ini menjadi acuan **Abil** saat menulis migration di `database/migrations/`:

```sql
CREATE TABLE users (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    email           VARCHAR(150) NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    role            VARCHAR(20) NOT NULL DEFAULT 'petani'
                    CHECK (role IN ('petani', 'admin')),
    region          VARCHAR(150) NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE fields (
    id                      BIGSERIAL PRIMARY KEY,
    user_id                 BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name                    VARCHAR(150) NOT NULL,
    region                  VARCHAR(150) NOT NULL,
    commodity               VARCHAR(50) NOT NULL
                            CHECK (commodity IN ('Padi', 'Jagung', 'Cabai', 'Bawang Merah')),
    planting_date           DATE NOT NULL,
    estimated_harvest_date  DATE NOT NULL,
    area_ha                 DOUBLE PRECISION NOT NULL CHECK (area_ha > 0),
    estimated_yield_ton     DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (estimated_yield_ton >= 0),
    farmer_price_per_kg     INTEGER NOT NULL DEFAULT 0 CHECK (farmer_price_per_kg >= 0),
    status                  VARCHAR(20) NOT NULL DEFAULT 'sehat'
                            CHECK (status IN ('sehat', 'waspada', 'kritis')),
    geojson                 JSONB NOT NULL,
    centroid_lat            DOUBLE PRECISION NOT NULL,
    centroid_lng            DOUBLE PRECISION NOT NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE scouting_reports (
    id              BIGSERIAL PRIMARY KEY,
    field_id        BIGINT NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    lat             DOUBLE PRECISION NOT NULL,
    lng             DOUBLE PRECISION NOT NULL,
    issue_type      VARCHAR(30) NOT NULL
                    CHECK (issue_type IN ('hama', 'genangan', 'kekeringan', 'penyakit')),
    severity        VARCHAR(20) NOT NULL
                    CHECK (severity IN ('rendah', 'sedang', 'tinggi')),
    notes           TEXT NOT NULL DEFAULT '',
    recommendation  TEXT NOT NULL DEFAULT '',
    status          VARCHAR(25) NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open', 'ditindaklanjuti', 'selesai')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE market_prices (
    id                BIGSERIAL PRIMARY KEY,
    commodity         VARCHAR(50) NOT NULL
                      CHECK (commodity IN ('Padi', 'Jagung', 'Cabai', 'Bawang Merah')),
    region            VARCHAR(150) NOT NULL,
    avg_farmer_price  INTEGER NOT NULL CHECK (avg_farmer_price >= 0),
    market_price      INTEGER NOT NULL CHECK (market_price >= 0),
    het_price         INTEGER NOT NULL CHECK (het_price >= 0),
    stock_status      VARCHAR(20) NOT NULL DEFAULT 'aman'
                      CHECK (stock_status IN ('surplus', 'aman', 'defisit')),
    updated_by        BIGINT REFERENCES users(id) ON DELETE SET NULL,
    recorded_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE weather_cache (
    id               BIGSERIAL PRIMARY KEY,
    field_id         BIGINT NOT NULL UNIQUE REFERENCES fields(id) ON DELETE CASCADE,
    payload_json     JSONB NOT NULL,
    has_warning      BOOLEAN NOT NULL DEFAULT FALSE,
    warning_message  TEXT,
    fetched_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_fields_user_id ON fields(user_id);
CREATE INDEX idx_fields_status ON fields(status);
CREATE INDEX idx_fields_commodity ON fields(commodity);
CREATE INDEX idx_scouting_field_status ON scouting_reports(field_id, status);
CREATE INDEX idx_market_prices_commodity_region ON market_prices(commodity, region);
```

---

## 5. Contoh Payload `JSONB`

### A. `fields.geojson` (GeoJSON Polygon — `[longitude, latitude]`)
```json
{
  "type": "Polygon",
  "coordinates": [
    [
      [108.3201, -6.3264],
      [108.3228, -6.3262],
      [108.3230, -6.3285],
      [108.3202, -6.3286],
      [108.3201, -6.3264]
    ]
  ]
}
```
> **Catatan:** Urutan koordinat GeoJSON adalah **`[lng, lat]`**, sedangkan Leaflet menerima **`[lat, lng]`**. Pastikan tidak tertukar saat konversi di `<TaniMap />` atau `Turf.js`.

### B. `weather_cache.payload_json` (Ringkasan 7 Hari dari Open-Meteo)
```json
{
  "latitude": -6.3274,
  "longitude": 108.3215,
  "timezone": "Asia/Jakarta",
  "daily": {
    "time": ["2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"],
    "temperature_2m_max": [32.1, 31.4, 30.8, 31.9, 32.5, 33.0, 31.2],
    "temperature_2m_min": [24.2, 23.9, 23.5, 24.0, 24.4, 24.6, 23.8],
    "precipitation_sum": [12.4, 54.8, 18.0, 4.2, 0.0, 2.5, 8.1],
    "wind_gusts_10m_max": [22.0, 42.5, 28.0, 19.5, 17.0, 18.2, 24.0]
  }
}
```
