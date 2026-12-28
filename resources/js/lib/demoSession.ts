import { DEMO_USERS, SAMPLE_FIELDS, SAMPLE_MARKET_PRICES, SAMPLE_SCOUTING_REPORTS } from '../data/sampleData';
import type {
    FieldItem,
    MarketPriceItem,
    ScoutingReportItem,
    ScoutingStatus,
    UserInfo,
    UserRole,
} from '../types/taniscope';

const STORAGE_KEYS = {
    user: 'taniscope_demo_user',
    fields: 'taniscope_demo_fields',
    reports: 'taniscope_demo_reports',
    prices: 'taniscope_demo_prices',
};

function isBrowser(): boolean {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function getDemoUser(): UserInfo | null {
    if (!isBrowser()) return null;
    try {
        const raw = window.localStorage.getItem(STORAGE_KEYS.user);
        return raw ? (JSON.parse(raw) as UserInfo) : null;
    } catch {
        return null;
    }
}

export function setDemoUser(role: UserRole | UserInfo | null): UserInfo | null {
    if (!isBrowser()) return null;
    if (!role) {
        window.localStorage.removeItem(STORAGE_KEYS.user);
        return null;
    }
    const user = typeof role === 'string' ? DEMO_USERS[role] : role;
    window.localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
    return user;
}

export function getDemoFields(): FieldItem[] {
    if (!isBrowser()) return SAMPLE_FIELDS;
    try {
        const raw = window.localStorage.getItem(STORAGE_KEYS.fields);
        return raw ? (JSON.parse(raw) as FieldItem[]) : SAMPLE_FIELDS;
    } catch {
        return SAMPLE_FIELDS;
    }
}

export function saveDemoFields(fields: FieldItem[]): void {
    if (!isBrowser()) return;
    window.localStorage.setItem(STORAGE_KEYS.fields, JSON.stringify(fields));
}

export function getDemoReports(): ScoutingReportItem[] {
    if (!isBrowser()) return SAMPLE_SCOUTING_REPORTS;
    try {
        const raw = window.localStorage.getItem(STORAGE_KEYS.reports);
        return raw ? (JSON.parse(raw) as ScoutingReportItem[]) : SAMPLE_SCOUTING_REPORTS;
    } catch {
        return SAMPLE_SCOUTING_REPORTS;
    }
}

export function saveDemoReports(reports: ScoutingReportItem[]): void {
    if (!isBrowser()) return;
    window.localStorage.setItem(STORAGE_KEYS.reports, JSON.stringify(reports));
}

export function getDemoPrices(): MarketPriceItem[] {
    if (!isBrowser()) return SAMPLE_MARKET_PRICES;
    try {
        const raw = window.localStorage.getItem(STORAGE_KEYS.prices);
        return raw ? (JSON.parse(raw) as MarketPriceItem[]) : SAMPLE_MARKET_PRICES;
    } catch {
        return SAMPLE_MARKET_PRICES;
    }
}

export function saveDemoPrices(prices: MarketPriceItem[]): void {
    if (!isBrowser()) return;
    window.localStorage.setItem(STORAGE_KEYS.prices, JSON.stringify(prices));
}

export function resetAllDemoData(): void {
    if (!isBrowser()) return;
    window.localStorage.setItem(STORAGE_KEYS.fields, JSON.stringify(SAMPLE_FIELDS));
    window.localStorage.setItem(STORAGE_KEYS.reports, JSON.stringify(SAMPLE_SCOUTING_REPORTS));
    window.localStorage.setItem(STORAGE_KEYS.prices, JSON.stringify(SAMPLE_MARKET_PRICES));
}

export function deriveFieldStatusFromReports(
    reports: ScoutingReportItem[],
    fieldId: number | string,
): 'sehat' | 'waspada' | 'kritis' {
    const active = reports.filter((r) => String(r.field_id) === String(fieldId) && r.status !== 'selesai');
    if (active.some((r) => r.severity === 'tinggi')) return 'kritis';
    if (active.length > 0) return 'waspada';
    return 'sehat';
}

export function updateDemoReportStatus(reportId: number | string, status: ScoutingStatus): ScoutingReportItem[] {
    const reports = getDemoReports().map((r) => (String(r.id) === String(reportId) ? { ...r, status } : r));
    saveDemoReports(reports);

    const target = reports.find((r) => String(r.id) === String(reportId));
    if (target) {
        const nextStatus = deriveFieldStatusFromReports(reports, target.field_id);
        const fields = getDemoFields().map((f) =>
            String(f.id) === String(target.field_id) ? { ...f, status: nextStatus } : f,
        );
        saveDemoFields(fields);
    }
    return reports;
}
