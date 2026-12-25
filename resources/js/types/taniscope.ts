import type { Feature, Polygon } from 'geojson';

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
    planting_date: string; // "YYYY-MM-DD"
    estimated_harvest_date: string; // "YYYY-MM-DD"
    area_ha: number;
    estimated_yield_ton: number;
    farmer_price_per_kg: number;
    status: FieldStatus;
    geojson: Polygon | Feature;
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
    onCreateField?: (draft: { geojson: Polygon; area_ha: number; centroid_lat: number; centroid_lng: number }) => void;
    onDropPin?: (pin: { field_id: number | string; lat: number; lng: number }) => void;
}
