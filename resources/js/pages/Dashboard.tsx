import { useMemo, useRef, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { ChevronDown, Download, Plus, Printer } from 'lucide-react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { CountUpValue } from '../components/dashboard/CountUpValue';
import { FieldStatusDistributionCard, RainfallForecastChart } from '../components/dashboard/DashboardCharts';
import {
    CHART_REVEAL,
    CHART_VIEWPORT,
    FadeRise,
    ModalShell,
    StaggerContainer,
    StaggerItem,
    useFilterTransition,
} from '../components/ui/MotionPrimitives';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { COMMODITIES, DEMO_USERS, SAMPLE_RAINFALL_SERIES, computeKpiFromFields } from '../data/sampleData';
import { AppLayout } from '../layouts/AppLayout';
import {
    getDemoFields,
    getDemoPrices,
    getDemoReports,
    getDemoUser,
    resetAllDemoData,
    updateDemoReportStatus,
} from '../lib/demoSession';
import { formatAreaHa, formatDateFull, formatNumberId, formatRupiahPerKg, formatYieldTon } from '../lib/formatters';
import { useMutationFeedback } from '../lib/inertiaMutationErrors';
import type {
    DashboardKpi,
    FieldItem,
    IssueType,
    MarketPriceItem,
    ScoutingReportItem,
    ScoutingStatus,
    UserInfo,
} from '../types/taniscope';

interface DashboardProps {
    kpi?: DashboardKpi;
    fields?: FieldItem[];
    scouting_reports?: ScoutingReportItem[];
    market_prices?: MarketPriceItem[];
    rainfall_series?: Array<{ date: string; precipitation_mm: number }>;
}

const ISSUE_TITLE: Record<IssueType, string> = {
    genangan: 'Genangan',
    hama: 'Hama',
    kekeringan: 'Kekeringan',
    penyakit: 'Penyakit',
};

const SEVERITY_TITLE: Record<ScoutingReportItem['severity'], string> = {
    rendah: 'Rendah',
    sedang: 'Sedang',
    tinggi: 'Tinggi',
};

const dashboardDateFormatter = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
});

function formatAnimatedPrice(value: number): string {
    return `Rp${formatNumberId(value)}/kg`;
}

export default function Dashboard({
    fields: propFields,
    scouting_reports: propReports,
    market_prices: propPrices,
    rainfall_series: propRainfall,
}: DashboardProps) {
    const pageProps = usePage<{ auth?: { user: UserInfo | null } }>().props;
    const activeUser: UserInfo = pageProps.auth?.user ?? getDemoUser() ?? DEMO_USERS.petani;
    const isAdmin = activeUser.role === 'admin';
    const isUsingSampleData = propFields === undefined && propReports === undefined;

    const [demoFields, setDemoFields] = useState(getDemoFields);
    const [demoReports, setDemoReports] = useState(getDemoReports);
    const fields = propFields ?? (isUsingSampleData ? demoFields : []);
    const reports = propReports ?? (isUsingSampleData ? demoReports : []);
    const marketPrices = propPrices ?? (isUsingSampleData ? getDemoPrices() : []);
    const rainfallSeries = propRainfall ?? (isUsingSampleData ? SAMPLE_RAINFALL_SERIES : []);

    const [commodityFilter, setCommodityFilter] = useState<string>('Padi');
    const [statusFilter, setStatusFilter] = useState<string>('Semua');
    const filterKey = `${commodityFilter}:${statusFilter}`;
    const metricTransition = useFilterTransition<HTMLDivElement>(filterKey);
    const statusTransition = useFilterTransition<HTMLDivElement>(filterKey);
    const reportTransition = useFilterTransition<HTMLElement>(filterKey);
    const priceTransition = useFilterTransition<HTMLElement>(filterKey);
    const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);
    const [seedConfirmOpen, setSeedConfirmOpen] = useState<boolean>(false);
    const feedback = useMutationFeedback();

    const scopedFields = useMemo(() => {
        const byRole = isAdmin ? fields : fields.filter((f) => String(f.user_id) === String(activeUser.id));
        const base = isUsingSampleData && byRole.length === 0 ? fields : byRole;
        return base.filter((f) => {
            const matchCommodity = commodityFilter === 'Semua' || f.commodity === commodityFilter;
            const matchStatus = statusFilter === 'Semua' || f.status === statusFilter;
            return matchCommodity && matchStatus;
        });
    }, [activeUser.id, commodityFilter, fields, isAdmin, isUsingSampleData, statusFilter]);

    const computedKpi = useMemo(() => computeKpiFromFields(scopedFields, reports), [reports, scopedFields]);

    const scopedReports = useMemo(() => {
        const fieldIds = new Set(scopedFields.map((f) => String(f.id)));
        return reports.filter((r) => fieldIds.has(String(r.field_id)));
    }, [reports, scopedFields]);

    const fieldNameById = useMemo(() => {
        const map = new Map<string, string>();
        fields.forEach((f) => map.set(String(f.id), f.name));
        return map;
    }, [fields]);

    const comparisonCommodity = commodityFilter === 'Semua' ? 'Padi' : commodityFilter;
    const activeMarketRow =
        marketPrices.find((price) => price.commodity === comparisonCommodity) ??
        (isUsingSampleData ? marketPrices[0] : undefined);

    const farmerAvgDisplay = computedKpi.avg_farmer_price_per_kg || activeMarketRow?.avg_farmer_price || 0;
    const marketAvgDisplay = activeMarketRow?.market_price ?? 0;
    const maxCompare = Math.max(farmerAvgDisplay, marketAvgDisplay, 1);
    const priceChartRef = useRef<HTMLDivElement>(null);
    const priceChartVisible = useInView(priceChartRef, CHART_VIEWPORT);
    const reducedMotion = useReducedMotion();
    const showPrices = priceChartVisible || reducedMotion;

    const handleFollowUp = (reportId: number | string, nextStatus: ScoutingStatus) => {
        if (feedback.pending) return;
        if (isUsingSampleData) {
            setDemoReports(updateDemoReportStatus(reportId, nextStatus));
            setDemoFields(getDemoFields());
            feedback.success('Status laporan berhasil diperbarui.');
            return;
        }

        router.patch(
            `/scouting/${reportId}/status`,
            { status: nextStatus },
            feedback.visit({
                pending: 'Memperbarui status laporan…',
                success: 'Status laporan berhasil diperbarui.',
                error: 'Status laporan belum berhasil diperbarui. Coba lagi.',
            }),
        );
    };

    const handleLoadSample = () => {
        if (feedback.pending) return;
        setSeedConfirmOpen(false);
        if (isUsingSampleData) {
            resetAllDemoData();
            setDemoFields(getDemoFields());
            setDemoReports(getDemoReports());
            feedback.success('Data sampel berhasil dimuat.');
            return;
        }

        router.post(
            '/demo/seed',
            {},
            feedback.visit({
                pending: 'Memuat data sampel…',
                success: 'Data sampel berhasil dimuat.',
                error: 'Data sampel belum berhasil dimuat. Coba lagi.',
            }),
        );
    };

    const handleExportCsv = () => {
        const header = [
            'Sumber Data',
            'Nama Lahan',
            'Wilayah',
            'Komoditas',
            'Status',
            'Luas (ha)',
            'Estimasi Panen (ton)',
            'Harga Petani (Rp/kg)',
        ];
        const rows = scopedFields.map((f) => [
            isUsingSampleData ? 'Data contoh' : 'Data sistem',
            f.name,
            f.region,
            f.commodity,
            f.status,
            String(f.area_ha),
            String(f.estimated_yield_ton),
            String(f.farmer_price_per_kg),
        ]);

        const csvLines = [header, ...rows]
            .map((cols) => cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(','))
            .join('\n');

        const blob = new Blob([`\uFEFF${csvLines}`], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `taniscope-ringkasan-${commodityFilter.toLowerCase()}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setExportModalOpen(false);
    };

    const handleExportPrintPdf = () => {
        setExportModalOpen(false);
        setTimeout(() => window.print(), 180);
    };

    return (
        <AppLayout activeNav="dashboard" user={activeUser} feedback={feedback}>
            <Head title={`${isAdmin ? 'Ringkasan wilayah' : 'Lahan saya'} — TaniScope`} />

            <div className="mx-auto max-w-[1440px] px-4 py-8 md:px-20 md:py-10">
                {/* Page Header & Controls */}
                <FadeRise>
                    <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
                        <div>
                            <h1 className="font-serif text-[34px] leading-[1.15] tracking-[-0.02em] text-[#232B14] md:text-[40px]">
                                {isAdmin ? 'Ringkasan wilayah' : 'Lahan saya'}
                            </h1>
                            <p className="mt-1.5 text-sm text-[#5E6452]">
                                {isAdmin ? 'Lohbener, Indramayu' : activeUser.region} ·{' '}
                                {dashboardDateFormatter.format(new Date())}
                                {isUsingSampleData ? ' · Data contoh' : ''}
                            </p>
                        </div>

                        <div className="no-print flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
                            <div role="group" aria-label="Filter ringkasan" className="grid grid-cols-2 gap-2">
                                <label className="flex min-w-0 cursor-pointer flex-col rounded-lg px-2 transition-colors hover:bg-ivory-surface/70 focus-within:bg-ivory-surface/70 sm:w-40">
                                    <span className="text-[13px] font-medium text-charcoal/85">Komoditas</span>
                                    <div className="flex items-center justify-between gap-2">
                                        <select
                                            value={commodityFilter}
                                            onChange={(e) => setCommodityFilter(e.target.value)}
                                            aria-label="Filter komoditas ringkasan"
                                            className="min-h-10 w-full min-w-0 cursor-pointer appearance-none bg-transparent text-[13px] font-semibold text-charcoal sm:text-sm"
                                        >
                                            <option value="Semua">Semua komoditas</option>
                                            {COMMODITIES.map((c) => (
                                                <option key={c} value={c}>
                                                    {c}
                                                </option>
                                            ))}
                                        </select>
                                        <ChevronDown
                                            aria-hidden="true"
                                            className="pointer-events-none size-4 shrink-0 text-olive"
                                        />
                                    </div>
                                </label>

                                <label className="flex min-w-0 cursor-pointer flex-col rounded-lg px-2 transition-colors hover:bg-ivory-surface/70 focus-within:bg-ivory-surface/70 sm:w-40">
                                    <span className="text-[13px] font-medium text-charcoal/85">Status lahan</span>
                                    <div className="flex items-center justify-between gap-2">
                                        <select
                                            value={statusFilter}
                                            onChange={(e) => setStatusFilter(e.target.value)}
                                            aria-label="Filter status ringkasan"
                                            className="min-h-10 w-full min-w-0 cursor-pointer appearance-none bg-transparent text-[13px] font-semibold text-charcoal sm:text-sm"
                                        >
                                            <option value="Semua">Semua status</option>
                                            <option value="sehat">Sehat</option>
                                            <option value="waspada">Waspada</option>
                                            <option value="kritis">Kritis</option>
                                        </select>
                                        <ChevronDown
                                            aria-hidden="true"
                                            className="pointer-events-none size-4 shrink-0 text-olive"
                                        />
                                    </div>
                                </label>
                            </div>

                            {isAdmin && (
                                <div className="flex flex-wrap gap-2">
                                    <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.985 }}
                                        onClick={() => setSeedConfirmOpen(true)}
                                        aria-haspopup="dialog"
                                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-olive/10 px-3 text-sm font-semibold whitespace-nowrap text-olive-dark transition-colors hover:bg-olive/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-dark sm:flex-none sm:px-4"
                                    >
                                        <Plus className="h-4 w-4" aria-hidden="true" />
                                        <span>Muat data sampel</span>
                                    </motion.button>

                                    <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.985 }}
                                        onClick={() => setExportModalOpen(true)}
                                        aria-haspopup="dialog"
                                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-olive-dark px-4 text-sm font-semibold text-ivory transition-colors hover:bg-olive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-dark sm:flex-none"
                                    >
                                        <Download className="h-4 w-4" aria-hidden="true" />
                                        <span>Ekspor</span>
                                    </motion.button>
                                </div>
                            )}
                        </div>
                    </div>
                </FadeRise>

                {/* KPI Strip (matching FigCraft FRAME 1395 / 984) */}
                <StaggerContainer
                    ref={metricTransition}
                    className="mt-7 grid grid-cols-1 gap-6 rounded-xl bg-[#EAE2D0] px-6 py-6 sm:grid-cols-2 lg:grid-cols-4 lg:px-8"
                >
                    <StaggerItem>
                        <p className="text-sm font-medium text-[#232B14]">Total luas</p>
                        <p className="mt-2 text-[32px] leading-tight font-bold tracking-tight text-[#5C6F2B] tabular-nums md:text-[36px]">
                            <CountUpValue value={computedKpi.total_area_ha} format={formatAreaHa} />
                        </p>
                    </StaggerItem>
                    <StaggerItem>
                        <p className="text-sm font-medium text-[#232B14]">Lahan kritis</p>
                        <p className="mt-2 text-[32px] leading-tight font-bold tracking-tight text-[#5C6F2B] tabular-nums md:text-[36px]">
                            <CountUpValue value={computedKpi.critical_fields_count} /> dari{' '}
                            <CountUpValue value={computedKpi.total_fields} />
                        </p>
                    </StaggerItem>
                    <StaggerItem>
                        <p className="text-sm font-medium text-[#232B14]">Estimasi panen</p>
                        <p className="mt-2 text-[32px] leading-tight font-bold tracking-tight text-[#5C6F2B] tabular-nums md:text-[36px]">
                            <CountUpValue value={computedKpi.total_estimated_yield_ton} format={formatYieldTon} />
                        </p>
                    </StaggerItem>
                    <StaggerItem>
                        <p className="text-sm font-medium text-[#232B14]">Rata-rata harga petani</p>
                        <p className="mt-2 text-[32px] leading-tight font-bold tracking-tight text-[#5C6F2B] tabular-nums md:text-[36px]">
                            {computedKpi.avg_farmer_price_per_kg > 0 ? (
                                <CountUpValue
                                    value={computedKpi.avg_farmer_price_per_kg}
                                    format={formatAnimatedPrice}
                                />
                            ) : (
                                'Belum tersedia'
                            )}
                        </p>
                    </StaggerItem>
                </StaggerContainer>

                {/* Charts Row: Rainfall Forecast + Field Status */}
                <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="print-break-inside-avoid lg:col-span-7">
                        <RainfallForecastChart series={rainfallSeries} />
                    </div>
                    <div ref={statusTransition} className="print-break-inside-avoid lg:col-span-5">
                        <FieldStatusDistributionCard
                            totalFields={computedKpi.total_fields}
                            healthyCount={computedKpi.healthy_fields_count}
                            warningCount={computedKpi.warning_fields_count}
                            criticalCount={computedKpi.critical_fields_count}
                        />
                    </div>
                </div>

                {/* Laporan lapangan Table */}
                <section ref={reportTransition} className="mt-10 border-t border-[#D8C9A8] pt-8">
                    <h2 className="font-serif text-[26px] tracking-[-0.02em] text-[#232B14]">Laporan lapangan</h2>

                    <div className="mt-4 hidden overflow-hidden md:block">
                        <table className="w-full border-collapse text-left">
                            <thead>
                                <tr className="bg-[#EAE2D0] text-sm font-semibold text-[#232B14]">
                                    <th className="px-4 py-3.5">Tanggal</th>
                                    <th className="px-4 py-3.5">Lahan</th>
                                    <th className="px-4 py-3.5">Masalah</th>
                                    <th className="px-4 py-3.5">Keparahan</th>
                                    <th className="px-4 py-3.5">Status</th>
                                    <th className="no-print px-4 py-3.5 text-right">Tindakan</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#D8C9A8]">
                                {scopedReports.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#5E6452]">
                                            Belum ada laporan lapangan pada filter ini.
                                        </td>
                                    </tr>
                                ) : (
                                    scopedReports.map((rep) => (
                                        <tr key={rep.id} className="transition-colors hover:bg-[#ECE5D2]/50">
                                            <td className="px-4 py-4 text-sm text-[#232B14] tabular-nums">
                                                {formatDateFull(rep.created_at)}
                                            </td>
                                            <td className="px-4 py-4 text-sm font-semibold text-[#232B14]">
                                                {fieldNameById.get(String(rep.field_id)) ?? `Lahan #${rep.field_id}`}
                                            </td>
                                            <td className="px-4 py-4 text-sm text-[#232B14]">
                                                {ISSUE_TITLE[rep.issue_type]}
                                            </td>
                                            <td className="px-4 py-4 text-sm text-[#232B14]">
                                                {SEVERITY_TITLE[rep.severity]}
                                            </td>
                                            <td className="px-4 py-4">
                                                <StatusIndicator status={rep.status} />
                                            </td>
                                            <td className="no-print px-4 py-4 text-right">
                                                {isAdmin && rep.status === 'open' ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleFollowUp(rep.id, 'ditindaklanjuti')}
                                                        disabled={feedback.pending}
                                                        className="text-sm font-semibold text-[#5C6F2B] underline-offset-4 hover:underline"
                                                    >
                                                        Tindak lanjuti
                                                    </button>
                                                ) : isAdmin && rep.status === 'ditindaklanjuti' ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleFollowUp(rep.id, 'selesai')}
                                                        disabled={feedback.pending}
                                                        className="text-sm font-semibold text-[#5C6F2B] underline-offset-4 hover:underline"
                                                    >
                                                        Tandai selesai
                                                    </button>
                                                ) : (
                                                    <Link
                                                        href="/map"
                                                        className="text-sm font-semibold text-[#5C6F2B] underline-offset-4 hover:underline"
                                                    >
                                                        Lihat detail
                                                    </Link>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile cards for reports */}
                    <div className="mt-4 space-y-3 md:hidden">
                        {scopedReports.map((rep) => (
                            <div key={rep.id} className="rounded-xl border border-[#D8C9A8] bg-[#F5EFE3] p-4">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-[#232B14]">
                                        {fieldNameById.get(String(rep.field_id)) ?? `Lahan #${rep.field_id}`}
                                    </span>
                                    <StatusIndicator status={rep.status} />
                                </div>
                                <p className="mt-1 text-xs text-[#5E6452]">
                                    {ISSUE_TITLE[rep.issue_type]} · Keparahan {SEVERITY_TITLE[rep.severity]} ·{' '}
                                    {formatDateFull(rep.created_at)}
                                </p>
                                <div className="mt-3 flex justify-end">
                                    {isAdmin && rep.status === 'open' ? (
                                        <button
                                            type="button"
                                            onClick={() => handleFollowUp(rep.id, 'ditindaklanjuti')}
                                            disabled={feedback.pending}
                                            className="text-sm font-semibold text-[#5C6F2B]"
                                        >
                                            Tindak lanjuti
                                        </button>
                                    ) : (
                                        <Link href="/map" className="text-sm font-semibold text-[#5C6F2B]">
                                            Lihat detail
                                        </Link>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Bottom Section: Harga dan estimasi panen */}
                <section ref={priceTransition} className="mt-10 border-t border-[#D8C9A8] pt-8 pb-6">
                    <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-[#232B14]">
                        Harga dan estimasi panen {comparisonCommodity.toLowerCase()}
                    </h2>

                    <div className="mt-5 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
                        <div ref={priceChartRef} className="space-y-4 lg:col-span-8">
                            <div className="grid grid-cols-12 items-center gap-3">
                                <span className="col-span-3 text-sm font-medium text-[#232B14] sm:col-span-2">
                                    Petani
                                </span>
                                <div className="col-span-6 sm:col-span-7">
                                    <div className="relative flex items-center">
                                        <motion.div
                                            initial={false}
                                            animate={{
                                                width: showPrices ? `${(farmerAvgDisplay / maxCompare) * 100}%` : '0%',
                                            }}
                                            transition={reducedMotion ? { duration: 0 } : CHART_REVEAL}
                                            className="h-2 rounded-full bg-[#5C6F2B]"
                                        />
                                        <span className="-ml-1.5 h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[#F5EFE3] bg-[#5C6F2B]" />
                                    </div>
                                </div>
                                <span className="col-span-3 text-right text-sm font-semibold text-[#232B14] tabular-nums">
                                    {formatRupiahPerKg(farmerAvgDisplay)}
                                </span>
                            </div>

                            <div className="grid grid-cols-12 items-center gap-3">
                                <span className="col-span-3 text-sm font-medium text-[#232B14] sm:col-span-2">
                                    Pasar
                                </span>
                                <div className="col-span-6 sm:col-span-7">
                                    <div className="relative flex items-center">
                                        <motion.div
                                            initial={false}
                                            animate={{
                                                width: showPrices ? `${(marketAvgDisplay / maxCompare) * 100}%` : '0%',
                                            }}
                                            transition={
                                                reducedMotion ? { duration: 0 } : { ...CHART_REVEAL, delay: 0.24 }
                                            }
                                            className="h-2 rounded-full bg-[#AE6026]"
                                        />
                                        <span className="-ml-1.5 h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[#F5EFE3] bg-[#AE6026]" />
                                    </div>
                                </div>
                                <span className="col-span-3 text-right text-sm font-semibold text-[#232B14] tabular-nums">
                                    {formatRupiahPerKg(marketAvgDisplay)}
                                </span>
                            </div>
                        </div>

                        <dl className="border-t border-sand/80 pt-5 lg:col-span-4 lg:border-t-0 lg:border-l lg:py-1 lg:pl-8">
                            <dt className="text-sm font-medium text-muted-olive">Estimasi panen</dt>
                            <dd className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                                <span className="text-[clamp(1.875rem,3vw,2.625rem)] leading-tight font-semibold tracking-tight text-olive-dark tabular-nums">
                                    <CountUpValue
                                        value={computedKpi.total_estimated_yield_ton}
                                        format={formatYieldTon}
                                    />
                                </span>
                                <span className="text-xs text-muted-olive">dari {computedKpi.total_fields} lahan</span>
                            </dd>
                        </dl>
                    </div>
                </section>
            </div>

            {/* EXPORT MODAL (matching FigCraft FRAME 2384) */}
            <ModalShell
                isOpen={exportModalOpen}
                onClose={() => setExportModalOpen(false)}
                labelledBy="export-modal-title"
                maxWidthClass="max-w-[504px]"
            >
                <div className="flex items-start justify-between">
                    <div>
                        <h2 id="export-modal-title" className="font-serif text-[28px] text-[#232B14]">
                            Ekspor laporan
                        </h2>
                        <p className="mt-1 text-sm text-[#5E6452]">
                            Lohbener · {computedKpi.total_fields} lahan{isUsingSampleData ? ' · Data contoh' : ''}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setExportModalOpen(false)}
                        aria-label="Tutup dialog ekspor"
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-[#232B14] hover:bg-[#ECE5D2]"
                    >
                        ✕
                    </button>
                </div>

                <div className="my-4 h-px bg-[#D8C9A8]" />

                <p className="text-[15px] font-semibold text-[#232B14]">Ringkasan lahan dan laporan lapangan</p>
                <p className="mt-1 text-sm text-[#5E6452]">Pilih format berkas</p>

                <div className="mt-6 grid grid-cols-2 gap-4">
                    <button
                        type="button"
                        onClick={handleExportCsv}
                        className="flex h-12 items-center justify-center gap-2 rounded-lg border border-[#78795F] bg-[#EDE6D5] text-[15px] font-semibold text-[#232B14] transition hover:bg-[#E4DAC3]"
                    >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        <span>CSV</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleExportPrintPdf}
                        className="flex h-12 items-center justify-center gap-2 rounded-lg bg-[#5C6F2B] text-[15px] font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23]"
                    >
                        <Printer className="h-4 w-4" aria-hidden="true" />
                        <span>PDF</span>
                    </button>
                </div>
            </ModalShell>

            {/* LOAD SAMPLE DATA CONFIRMATION MODAL */}
            <ModalShell
                isOpen={seedConfirmOpen}
                onClose={() => setSeedConfirmOpen(false)}
                labelledBy="seed-modal-title"
                maxWidthClass="max-w-[460px]"
            >
                <h2 id="seed-modal-title" className="font-serif text-[26px] text-[#232B14]">
                    Muat ulang data sampel?
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#5E6452]">
                    Aksi ini memuat 15 poligon sawah contoh beserta laporan scouting, prakiraan cuaca fallback, dan data
                    harga pasar wilayah.
                </p>
                <div className="mt-6 flex justify-end gap-3">
                    <button
                        type="button"
                        autoFocus
                        onClick={() => setSeedConfirmOpen(false)}
                        className="h-11 rounded-lg border border-[#78795F] bg-[#EDE6D5] px-5 text-sm font-semibold text-[#232B14]"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        onClick={handleLoadSample}
                        disabled={feedback.pending}
                        className="h-11 rounded-lg bg-[#5C6F2B] px-5 text-sm font-semibold text-[#F5EFE3]"
                    >
                        Muat data sampel
                    </button>
                </div>
            </ModalShell>
        </AppLayout>
    );
}
