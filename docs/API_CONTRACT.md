# Kontrak API, Route & Inertia Props — TaniScope

Dokumen ini mengunci nama route, format request, struktur *Inertia props*, dan interface `<TaniMap />` agar **Fawwaz**, **Dewangga**, dan **Abil** dapat bekerja paralel tanpa mismatch saat integrasi.

> Semua nama key JSON/props wajib menggunakan **`snake_case` bahasa Inggris**.

---

## 1. Daftar Route Lengkap

| Method | Path | Akses | Output / Fungsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Publik (`guest`, `petani`, `admin`) | Inertia page `Home` — peta publik (*read-only*) & tabel transparansi harga. |
| `GET` | `/ready` | Publik | JSON `ReadinessReport` (`200` siap / `503` belum siap) — cek koneksi DB, kelengkapan 9 migrasi, & 6 tabel inti. |
| `GET` | `/login` | Publik | Inertia page `Login` — form login + 2 tombol *Quick Demo Login*. |
| `POST` | `/login` | Publik | Autentikasi email + password, redirect ke `/map`. |
| `POST` | `/login/demo` | Publik | Demo login 1-klik (`{ role: "petani" \| "admin" }`), redirect `petani` ke `/map` dan `admin` ke `/dashboard` (*throttle 20/menit*). |
| `GET` | `/register` | Publik | Inertia page `Register` — registrasi akun baru (default role `'petani'`). |
| `POST` | `/register` | Publik | Simpan user baru & auto-login, redirect ke `/map` (*throttle 10/menit*). |
| `POST` | `/logout` | Auth | Akhiri sesi, redirect ke `/`. |
| `GET` | `/map` | `petani`, `admin` | Inertia page `Map` — WebGIS Workspace utama ala OneSoil. |
| `POST` | `/fields` | `petani`, `admin` | Buat lahan baru (`F-01`), kembalikan redirect/flash sukses. |
| `PUT` | `/fields/{id}` | Pemilik / `admin` | Update data/poligon lahan. |
| `DELETE` | `/fields/{id}` | Pemilik / `admin` | Hapus lahan (beserta scouting & weather cache via cascade). |
| `GET` | `/fields/{id}/weather` | Pemilik / `admin` | JSON `WeatherCacheItem` (ambil cache 6 jam atau refresh Open-Meteo; tambahkan `?refresh=1` untuk paksa fetch live). |
| `POST` | `/fields/{id}/scouting` | Pemilik / `admin` | Simpan pin *Field Scouting* (`F-04`) + hitung `recommendation` & refresh status lahan. |
| `PATCH` | `/scouting/{id}/status` | `admin` | Update status laporan (`open` \| `ditindaklanjuti` \| `selesai`) + refresh status lahan. |
| `GET` | `/dashboard` | `petani`, `admin` | Inertia page `Dashboard` — KPI cards, grafik Recharts, tabel scouting (`F-05`, `F-07`). |
| `POST` | `/demo/seed` | `admin` | Muat 15 poligon sawah sampel + scouting + cuaca + harga (`F-06`); opsional `{ "reset": true }` untuk reset bersih (*throttle 5/menit*). |
| `GET` | `/prices` | `admin` | Inertia page `Prices` — manajemen CRUD `market_prices` (`F-08`). |
| `POST` | `/prices` | `admin` | Tambah entri harga pasar & HET baru. |
| `PUT` | `/prices/{id}` | `admin` | Perbarui entri harga pasar & HET. |
| `DELETE` | `/prices/{id}` | `admin` | Hapus entri harga pasar. |

---

## 2. Shared TypeScript Interfaces

Siap disalin ke `resources/js/types/taniscope.ts`:

```ts
export type UserRole = 'petani' | 'admin';
export type FieldStatus = 'sehat' | 'waspada' | 'kritis';
export type Commodity = 'Padi' | 'Jagung' | 'Cabai' | 'Bawang Merah';
export type IssueType = 'hama' | 'genangan' | 'kekeringan' | 'penyakit';
export type SeverityLevel = 'rendah' | 'sedang' | 'tinggi';
export type ScoutingStatus = 'open' | 'ditindaklanjuti' | 'selesai';
export type StockStatus = 'surplus' | 'aman' | 'defisit';
export type TaniMapMode = 'public' | 'petani' | 'admin';

export interface UserInfo {
  id: number | string;
  name: string;
  email: string;
  role: UserRole;
  region: string;
}

export interface FieldItem {
  id: number | string;
  user_id: number | string;
  name: string;
  region: string;
  commodity: Commodity;
  planting_date: string;           // "YYYY-MM-DD"
  estimated_harvest_date: string;  // "YYYY-MM-DD"
  area_ha: number;
  estimated_yield_ton: number;
  farmer_price_per_kg: number;
  status: FieldStatus;
  geojson: GeoJSON.Polygon | GeoJSON.Feature;
  centroid_lat: number;
  centroid_lng: number;
  created_at: string;
}

export interface ScoutingReportItem {
  id: number | string;
  field_id: number | string;
  user_id: number | string;
  lat: number;
  lng: number;
  issue_type: IssueType;
  severity: SeverityLevel;
  notes: string;
  recommendation: string;
  status: ScoutingStatus;
  created_at: string;
}

export interface MarketPriceItem {
  id: number | string;
  commodity: Commodity;
  region: string;
  avg_farmer_price: number;
  market_price: number;
  het_price: number;
  stock_status: StockStatus;
  updated_by: number | string | null;
  recorded_at: string;
}

export interface WeatherCacheItem {
  field_id: number | string;
  payload_json: {
    source?: 'open-meteo' | 'fallback';
    latitude: number;
    longitude: number;
    timezone: string;
    daily: {
      time: string[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_sum: number[];
      wind_gusts_10m_max: number[];
    };
  };
  has_warning: boolean;
  warning_message: string | null;
  fetched_at: string;
}

export interface DashboardKpi {
  total_area_ha: number;
  total_fields: number;
  critical_fields_count: number;
  warning_fields_count: number;
  healthy_fields_count: number;
  total_estimated_yield_ton: number;
  avg_farmer_price_per_kg: number;
  open_scouting_count: number;
}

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

> **Catatan Perilaku Ringan `<TaniMap />` (Tanpa Mengubah Signature Props):**
> - Gunakan `preferCanvas: true` pada instance Leaflet agar render poligon mulus di HP spek rendah.
> - Sediakan kontrol internal: toggle basemap **Satelit (Esri) ↔ Peta Ringan (OSM)** dan tombol **GPS "Lokasi Saya"** (`navigator.geolocation`).
> - Bulatkan koordinat poligon baru ke **5 angka desimal** (±1 meter) sebelum dikirim melalui callback `onCreateField`.

---

## 3. Kontrak Inertia Props Per Halaman

| Halaman | Props Wajib |
| :--- | :--- |
| **Shared (semua halaman)** | `auth: { user: UserInfo \| null }`, `flash: { success?: string; error?: string }` |
| **`Home` (`/`)** | `fields: FieldItem[]` *(read-only)*, `market_prices: MarketPriceItem[]` |
| **`Login` (`/login`)** | `demo_enabled: boolean` |
| **`Map` (`/map`)** | `fields: FieldItem[]`, `scouting_reports: ScoutingReportItem[]`, `market_prices?: MarketPriceItem[]` *(ringkas untuk banding harga/HET di Side Drawer)*, `weather_map?: Record<string, WeatherCacheItem>` *(opsional/lazy-loaded: saat lahan diklik, Side Drawer memanggil `GET /fields/{id}/weather` jika belum ada)* |
| **`Dashboard` (`/dashboard`)** | `kpi: DashboardKpi`, `fields: FieldItem[]`, `scouting_reports: ScoutingReportItem[]`, `market_prices: MarketPriceItem[]`, `rainfall_series: Array<{ date: string; precipitation_mm: number }>` |
| **`Prices` (`/prices`)** | `market_prices: MarketPriceItem[]` |

---

## 4. Contoh Payload Request (Write Endpoints)

### `POST /login/demo`
```json
{
  "role": "petani"
}
```

### `POST /fields`
```json
{
  "name": "Blok Sawah Melati A1",
  "region": "Kec. Jatibarang, Indramayu",
  "commodity": "Padi",
  "planting_date": "2026-10-15",
  "estimated_harvest_date": "2027-01-20",
  "area_ha": 2.45,
  "estimated_yield_ton": 13.48,
  "farmer_price_per_kg": 6800,
  "geojson": {
    "type": "Polygon",
    "coordinates": [[[108.3201, -6.3264], [108.3228, -6.3262], [108.3230, -6.3285], [108.3202, -6.3286], [108.3201, -6.3264]]]
  },
  "centroid_lat": -6.3274,
  "centroid_lng": 108.3215
}
```

### `POST /fields/{id}/scouting`
```json
{
  "lat": -6.3271,
  "lng": 108.3219,
  "issue_type": "hama",
  "severity": "sedang",
  "notes": "Terlihat gejala wereng batang coklat di tepi selatan."
}
```

### `PATCH /scouting/{id}/status` *(Admin)*
```json
{
  "status": "ditindaklanjuti"
}
```

### `POST /prices` / `PUT /prices/{id}` *(Admin)*
```json
{
  "commodity": "Padi",
  "region": "Indramayu",
  "avg_farmer_price": 6800,
  "market_price": 12500,
  "het_price": 12500,
  "stock_status": "surplus"
}
```

---

## 5. Format Error Validasi Standar

Untuk request form Inertia maupun endpoint JSON (`GET /fields/{id}/weather`), gunakan HTTP status standar (`401` Unauthenticated, `403` Forbidden, `404` Not Found, `422` Validation Error):

```json
{
  "message": "Data yang dikirim tidak valid.",
  "errors": {
    "area_ha": ["Luas lahan harus lebih besar dari 0 hektar."],
    "commodity": ["Komoditas tidak dikenali."]
  }
}
```

---

## 6. Readiness Check (`GET /ready`)

Endpoint publik *read-only* dengan header `Cache-Control: no-store` untuk membedakan liveness aplikasi (`/up`) dari kesiapan database & migrasi (`/ready`) sebelum demo atau deploy:

- **`200 OK` (Siap):**
```json
{
  "status": "ok",
  "ready": true,
  "database": "ok",
  "pending_migrations": 0,
  "missing_tables": []
}
```

- **`503 Service Unavailable` (Database unreachable atau migrasi/tabel belum lengkap — tanpa membocorkan kredensial/SQL raw):**
```json
{
  "status": "not_ready",
  "ready": false,
  "database": "ok",
  "pending_migrations": 9,
  "missing_tables": ["users", "sessions", "fields", "scouting_reports", "market_prices", "weather_cache"]
}
```

