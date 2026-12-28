import fieldsJson from '../../../database/data/fields_sample.json';
import marketPricesJson from '../../../database/data/market_prices_sample.json';
import scoutingReportsJson from '../../../database/data/scouting_reports_sample.json';
import weatherJson from '../../../database/data/weather_sample.json';
import type {
    Commodity,
    DashboardKpi,
    FieldItem,
    MarketPriceItem,
    ScoutingReportItem,
    UserInfo,
    UserRole,
    WeatherCacheItem,
} from '../types/taniscope';

export const SAMPLE_FIELDS = fieldsJson as FieldItem[];
export const SAMPLE_MARKET_PRICES = marketPricesJson as MarketPriceItem[];
export const SAMPLE_SCOUTING_REPORTS = scoutingReportsJson as ScoutingReportItem[];
export const SAMPLE_WEATHER_DEFAULT = weatherJson as WeatherCacheItem;

export const DEMO_USERS: Record<UserRole, UserInfo> = {
    petani: {
        id: 1,
        name: 'Demo Petani',
        email: 'petani@taniscope.id',
        role: 'petani',
        region: 'Lohbener, Indramayu',
    },
    admin: {
        id: 2,
        name: 'Demo Admin',
        email: 'admin@taniscope.id',
        role: 'admin',
        region: 'Indramayu, Jawa Barat',
    },
};

export const COMMODITIES: Commodity[] = ['Padi', 'Jagung', 'Cabai', 'Bawang Merah'];

export const REGIONS: string[] = ['Lohbener, Indramayu', 'Losarang, Indramayu', 'Jatibarang, Indramayu'];

export const SAMPLE_RAINFALL_SERIES: Array<{ date: string; precipitation_mm: number }> =
    SAMPLE_WEATHER_DEFAULT.payload_json.daily.time.map((date, index) => ({
        date,
        precipitation_mm: SAMPLE_WEATHER_DEFAULT.payload_json.daily.precipitation_sum[index] ?? 0,
    }));

export function computeKpiFromFields(fields: FieldItem[], scoutingReports: ScoutingReportItem[]): DashboardKpi {
    const totalArea = fields.reduce((acc, f) => acc + f.area_ha, 0);
    const totalYield = fields.reduce((acc, f) => acc + f.estimated_yield_ton, 0);
    const criticalCount = fields.filter((f) => f.status === 'kritis').length;
    const warningCount = fields.filter((f) => f.status === 'waspada').length;
    const healthyCount = fields.filter((f) => f.status === 'sehat').length;
    const avgFarmerPrice =
        fields.length > 0 ? Math.round(fields.reduce((acc, f) => acc + f.farmer_price_per_kg, 0) / fields.length) : 0;
    const fieldIds = new Set(fields.map((f) => String(f.id)));
    const openScoutingCount = scoutingReports.filter(
        (r) => fieldIds.has(String(r.field_id)) && r.status !== 'selesai',
    ).length;

    return {
        total_area_ha: Number(totalArea.toFixed(2)),
        total_fields: fields.length,
        critical_fields_count: criticalCount,
        warning_fields_count: warningCount,
        healthy_fields_count: healthyCount,
        total_estimated_yield_ton: Number(totalYield.toFixed(2)),
        avg_farmer_price_per_kg: avgFarmerPrice,
        open_scouting_count: openScoutingCount,
    };
}

export function getWeatherForField(field: FieldItem): WeatherCacheItem {
    if (String(field.id) === '1' || field.name === 'Sawah Lohbener') {
        return SAMPLE_WEATHER_DEFAULT;
    }

    const baseRain = field.status === 'kritis' ? [12, 54, 18, 4, 0, 8, 22] : [6, 36, 4, 0, 0, 5, 14];
    const hasWarning = baseRain.some((mm) => mm > 50) || field.status !== 'sehat';

    return {
        field_id: field.id,
        payload_json: {
            latitude: field.centroid_lat,
            longitude: field.centroid_lng,
            timezone: 'Asia/Jakarta',
            daily: {
                time: SAMPLE_WEATHER_DEFAULT.payload_json.daily.time,
                temperature_2m_max: [30, 28, 30, 31, 32, 30, 29],
                temperature_2m_min: [24, 23, 24, 24, 25, 24, 23],
                precipitation_sum: baseRain,
                wind_gusts_10m_max: [18, 32, 16, 14, 15, 18, 21],
            },
        },
        has_warning: hasWarning,
        warning_message:
            field.status === 'kritis'
                ? 'Potensi hujan lebat (>50 mm/hari) — periksa drainase dan pematang sawah.'
                : field.status === 'waspada'
                  ? 'Hujan sedang–lebat besok (36 mm prakiraan) — pantau saluran pembuangan.'
                  : null,
        fetched_at: '2026-12-25T08:00:00+07:00',
    };
}
