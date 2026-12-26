import type { Commodity, IssueType, SeverityLevel } from '../types/taniscope';

export function formatNumberId(value: number, fractionDigits = 0): string {
    return new Intl.NumberFormat('id-ID', {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
    }).format(value);
}

export function formatRupiahPerKg(value: number | null | undefined): string {
    if (value === null || value === undefined || value <= 0) {
        return 'Belum tersedia';
    }
    return `Rp${formatNumberId(Math.round(value))}/kg`;
}

export function formatAreaHa(value: number): string {
    return `${formatNumberId(value, 2)} ha`;
}

export function formatYieldTon(value: number): string {
    return `${formatNumberId(value, 2)} ton`;
}

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const FULL_DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function formatDateShort(isoDate: string): string {
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) {
        return isoDate;
    }
    const day = parsed.getDate();
    const month = MONTHS_ID[parsed.getMonth()];
    return `${day} ${month}`;
}

export function formatDateFull(isoDate: string): string {
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) {
        return isoDate;
    }
    return `${parsed.getDate()} ${MONTHS_ID[parsed.getMonth()]} ${parsed.getFullYear()}`;
}

export function formatWeekdayDate(isoDate: string): string {
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) {
        return isoDate;
    }
    return `${DAYS_ID[parsed.getDay()]}, ${parsed.getDate()} ${MONTHS_ID[parsed.getMonth()]}`;
}

export function formatFullWeekdayDate(isoDate: string): string {
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) {
        return isoDate;
    }
    return `${FULL_DAYS_ID[parsed.getDay()]}, ${parsed.getDate()} ${MONTHS_ID[parsed.getMonth()]}`;
}

export function formatDayShort(isoDate: string): string {
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) {
        return isoDate;
    }
    return DAYS_ID[parsed.getDay()];
}

export function formatDateTimeWib(isoDateTime: string): string {
    const parsed = new Date(isoDateTime);
    if (Number.isNaN(parsed.getTime())) {
        return isoDateTime;
    }
    const hh = String(parsed.getHours()).padStart(2, '0');
    const mm = String(parsed.getMinutes()).padStart(2, '0');
    return `${parsed.getDate()} ${MONTHS_ID[parsed.getMonth()]} ${parsed.getFullYear()}, ${hh}.${mm} WIB`;
}

export function getDaysToHarvestLabel(estimatedHarvestDate: string, referenceDate = '2026-12-25'): string {
    const target = new Date(estimatedHarvestDate);
    const base = new Date(referenceDate);
    if (Number.isNaN(target.getTime()) || Number.isNaN(base.getTime())) {
        return 'Belum tersedia';
    }
    const diffDays = Math.round((target.getTime() - base.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return 'Siap panen hari ini';
    if (diffDays > 0) return `Panen ±${diffDays} hari lagi`;
    return `Lewat estimasi ${Math.abs(diffDays)} hari`;
}

export function computeEstimatedRevenueRp(estimatedYieldTon: number, farmerPricePerKg: number): number {
    return Math.round(estimatedYieldTon * 1000 * farmerPricePerKg);
}

export const COMMODITY_BASELINE_TON_PER_HA: Record<Commodity, number> = {
    Padi: 5.5,
    Jagung: 6.0,
    Cabai: 8.0,
    'Bawang Merah': 9.5,
};

export function suggestYieldTon(commodity: Commodity, areaHa: number): number {
    const baseline = COMMODITY_BASELINE_TON_PER_HA[commodity] ?? 5.5;
    return Number((areaHa * baseline).toFixed(2));
}

const MITIGATION_MATRIX: Record<IssueType, Record<SeverityLevel, string>> = {
    hama: {
        rendah: 'Pantau populasi hama secara berkala pagi/sore dan pasang perangkap fisik atau agen hayati.',
        sedang: 'Lakukan pengendalian terpadu (PHT), sanitasi gulma sekitar pematang, dan koordinasikan pengamatan bersama Poktan.',
        tinggi: 'Isolasi area terdampak, segera laporkan ke Penyuluh Pertanian untuk tindakan pengendalian massal dan rekomendasi pestisida sesuai dosis.',
    },
    genangan: {
        rendah: 'Bersihkan saluran drainase tepi agar aliran air permukaan tetap lancar.',
        sedang: 'Periksa saluran keluar air. Catat perubahan tinggi genangan dan laporkan hasilnya ke penyuluh.',
        tinggi: 'Segera pompa/alirkan air dari petak utama, amankan tanaman muda, dan ajukan verifikasi risiko gagal panen ke Penyuluh.',
    },
    kekeringan: {
        rendah: 'Optimalkan mulsa organik untuk menjaga kelembapan tanah dan jadwalkan penyiraman pagi/sore.',
        sedang: 'Lakukan irigasi bergilir pada fase kritis tanaman dan kurangi dosis pupuk nitrogen berlebih.',
        tinggi: 'Prioritaskan pasokan air darurat/pompanisasi bersama Poktan dan evaluasi percepatan panen jika tanaman mendekati masak.',
    },
    penyakit: {
        rendah: 'Buang bagian daun/batang bergejala ringan dan perbaiki jarak tanam atau sirkulasi udara.',
        sedang: 'Terapkan fungisida/bakterisida anjuran secara selektif pada blok terdampak serta hentikan pengairan berlebih.',
        tinggi: 'Karantina petak sakit, musnahkan tanaman terinfeksi berat agar tidak menular, dan minta pendampingan langsung Penyuluh Dinas.',
    },
};

export function getRecommendationForIssue(issueType: IssueType, severity: SeverityLevel): string {
    return MITIGATION_MATRIX[issueType][severity];
}

export function buildWhatsAppReportUrl(params: {
    issueType: string;
    severity: string;
    fieldName: string;
    commodity: string;
    region: string;
    lat: number;
    lng: number;
    recommendation: string;
}): string {
    const text = `[TaniScope] Laporan ${params.issueType} (${params.severity}) - ${params.fieldName} (${params.commodity}, ${params.region}) | Koordinat: ${params.lat.toFixed(5)},${params.lng.toFixed(5)} | Mitigasi: ${params.recommendation}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
