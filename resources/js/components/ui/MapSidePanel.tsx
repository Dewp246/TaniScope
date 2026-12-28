import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import {
    AlertTriangle,
    ArrowLeft,
    Camera,
    ChevronRight,
    Cloud,
    CloudRain,
    Edit3,
    MapPin,
    MessageCircle,
    MoreHorizontal,
    Send,
    Shapes,
    Sun,
    Trash2,
    X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { LeafHealthScanner } from './LeafHealthScanner';
import { ORGANIC_EASE } from './MotionPrimitives';
import { StatusIndicator } from './StatusIndicator';
import {
    buildWhatsAppReportUrl,
    computeEstimatedRevenueRp,
    formatAreaHa,
    formatDateFull,
    formatDateShort,
    formatDateTimeWib,
    formatNumberId,
    formatRupiahPerKg,
    formatWeekdayDate,
    formatYieldTon,
    getDaysToHarvestLabel,
    suggestYieldTon,
} from '../../lib/formatters';
import { COMMODITIES, REGIONS } from '../../data/sampleData';
import type {
    Commodity,
    FieldItem,
    IssueType,
    MarketPriceItem,
    ScoutingReportItem,
    ScoutingStatus,
    SeverityLevel,
    WeatherCacheItem,
} from '../../types/taniscope';

export type MapPanelView = 'detail' | 'list' | 'create' | 'edit' | 'report-create' | 'report-sent' | 'report-detail';

export interface FieldFormDraft {
    name: string;
    region: string;
    commodity: Commodity;
    planting_date: string;
    estimated_harvest_date: string;
    area_ha: number;
    estimated_yield_ton: number;
    farmer_price_per_kg: number;
    geojson: GeoJSON.Polygon;
    centroid_lat: number;
    centroid_lng: number;
    pointCount?: number;
}

interface MapSidePanelProps {
    view: MapPanelView;
    isAdmin: boolean;
    canEditSelectedField: boolean;
    selectedField: FieldItem | null;
    filteredFields: FieldItem[];
    commodityFilter: string;
    statusFilter: string;
    weather: WeatherCacheItem | null;
    weatherLoading: boolean;
    fieldReports: ScoutingReportItem[];
    activeReport: ScoutingReportItem | null;
    marketPrices: MarketPriceItem[];
    fieldDraft: FieldFormDraft;
    pinDraft: { field_id: number | string; lat: number; lng: number } | null;
    submitting: boolean;
    formError: string | null;
    onInvalidInput: () => void;
    onClose: () => void;
    onChangeView: (view: MapPanelView) => void;
    onSelectField: (field: FieldItem) => void;
    onResetFilters: () => void;
    onStartDrawNew: () => void;
    onStartEditField: () => void;
    onRequestDeleteField: () => void;
    onChangeDraft: (draft: FieldFormDraft) => void;
    onSubmitField: (e: FormEvent) => void;
    onStartDropPin: () => void;
    onSubmitReport: (payload: { issue_type: IssueType; severity: SeverityLevel; notes: string }) => void;
    onSelectReport: (report: ScoutingReportItem) => void;
    onUpdateReportStatus: (reportId: number | string, status: ScoutingStatus) => void;
}

function WeatherDayIcon({ mm }: { mm: number }) {
    if (mm >= 8) return <CloudRain className="h-[18px] w-[18px] text-[#5E6452]" aria-hidden="true" />;
    if (mm >= 1) return <Cloud className="h-[18px] w-[18px] text-[#5E6452]" aria-hidden="true" />;
    return <Sun className="h-[18px] w-[18px] text-[#DE802B]" aria-hidden="true" />;
}

const ISSUE_LABELS: Record<IssueType, string> = {
    hama: 'Serangan hama',
    genangan: 'Genangan',
    kekeringan: 'Kekeringan',
    penyakit: 'Penyakit tanaman',
};

const SEVERITY_LEVELS = ['rendah', 'sedang', 'tinggi'] as const;

const SEVERITY_LABELS: Record<SeverityLevel, string> = {
    rendah: 'Rendah',
    sedang: 'Sedang',
    tinggi: 'Tinggi',
};

export function MapSidePanel({
    view,
    isAdmin,
    canEditSelectedField,
    selectedField,
    filteredFields,
    commodityFilter,
    weather,
    weatherLoading,
    fieldReports,
    activeReport,
    marketPrices,
    fieldDraft,
    pinDraft,
    submitting,
    formError,
    onInvalidInput,
    onClose,
    onChangeView,
    onSelectField,
    onResetFilters,
    onStartDrawNew,
    onStartEditField,
    onRequestDeleteField,
    onChangeDraft,
    onSubmitField,
    onStartDropPin,
    onSubmitReport,
    onSelectReport,
    onUpdateReportStatus,
}: MapSidePanelProps) {
    const [manageMenuOpen, setManageMenuOpen] = useState(false);
    const [scannerOpen, setScannerOpen] = useState(false);
    const reportFormId = useId();
    const [issueType, setIssueType] = useState<IssueType>('genangan');
    const [severity, setSeverity] = useState<SeverityLevel>('sedang');
    const [notes, setNotes] = useState('Air menggenang di dekat saluran irigasi sebelah timur sejak pagi.');

    const handleApplyCvToReport = (payload: { issue_type: IssueType; severity: SeverityLevel; notes: string }) => {
        setIssueType(payload.issue_type);
        setSeverity(payload.severity);
        setNotes(payload.notes);
        if (view === 'detail') {
            onStartDropPin();
        }
    };

    if (view === 'list') {
        return (
            <div className="flex h-full flex-col">
                <div className="flex items-start justify-between border-b border-[#D8C9A8] px-6 py-5">
                    <div>
                        <h2 className="font-serif text-[28px] leading-[1.15] tracking-[-0.02em] text-[#232B14]">
                            Daftar lahan
                        </h2>
                        <p className="mt-1 text-sm text-charcoal/85">
                            {filteredFields.length} lahan ·{' '}
                            {commodityFilter === 'Semua' ? 'Semua komoditas' : commodityFilter}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup daftar lahan"
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-[#232B14] hover:bg-[#ECE5D2]"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-6 py-2">
                    {filteredFields.length === 0 ? (
                        <div className="py-12 text-center">
                            <p className="text-sm font-medium text-[#232B14]">Tidak ada lahan yang cocok.</p>
                            <button
                                type="button"
                                onClick={onResetFilters}
                                className="mt-3 rounded-lg border border-[#78795F] bg-[#EDE6D5] px-4 py-2 text-sm font-semibold text-[#232B14] hover:bg-[#E4DAC3]"
                            >
                                Atur ulang filter
                            </button>
                        </div>
                    ) : (
                        <div className="divide-y divide-[#D8C9A8]">
                            {filteredFields.map((field) => (
                                <button
                                    key={field.id}
                                    type="button"
                                    onClick={() => onSelectField(field)}
                                    className="group flex w-full items-center justify-between py-4 text-left transition-colors hover:bg-[#ECE5D2]/50"
                                >
                                    <div>
                                        <p className="text-[16px] font-semibold text-[#232B14] group-hover:text-[#5C6F2B]">
                                            {field.name}
                                        </p>
                                        <div className="mt-1 flex items-center gap-2 text-sm text-charcoal/85">
                                            <span className="tabular-nums">{formatAreaHa(field.area_ha)}</span>
                                            <span>·</span>
                                            <StatusIndicator status={field.status} />
                                        </div>
                                    </div>
                                    <ChevronRight className="h-4 w-4 text-charcoal/85 transition-transform group-hover:translate-x-0.5" />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="border-t border-[#D8C9A8] p-6">
                    <motion.button
                        type="button"
                        whileTap={{ scale: 0.985 }}
                        onClick={onStartDrawNew}
                        className="flex h-12 w-full items-center justify-center gap-2.5 rounded-lg bg-[#5C6F2B] text-[15px] font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23]"
                    >
                        <Shapes className="h-4 w-4" aria-hidden="true" />
                        <span>Gambar lahan baru</span>
                    </motion.button>
                </div>
            </div>
        );
    }

    if (view === 'create' || view === 'edit') {
        const isEdit = view === 'edit';
        return (
            <form
                onSubmit={onSubmitField}
                onInvalid={onInvalidInput}
                aria-busy={submitting}
                className="flex h-full flex-col"
            >
                <div className="flex items-start justify-between border-b border-[#D8C9A8] px-6 py-5">
                    <div>
                        <h2 className="font-serif text-[28px] leading-[1.15] tracking-[-0.02em] text-[#232B14]">
                            {isEdit ? 'Edit lahan' : 'Lahan baru'}
                        </h2>
                        <p className="mt-1 text-sm text-charcoal/85">
                            {fieldDraft.area_ha > 0
                                ? `Batas tersambung · ${fieldDraft.pointCount ?? 5} titik`
                                : 'Ketuk setiap sudut lahan pada peta untuk menghitung luas.'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => onChangeView('detail')}
                        aria-label="Tutup formulir lahan"
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-[#232B14] hover:bg-[#ECE5D2]"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="mx-auto w-full max-w-lg flex-1 space-y-4 overflow-y-auto px-6 py-5">
                    <div className="flex items-baseline justify-between rounded-xl bg-[#EDE6D4] px-4 py-3">
                        <span className="text-sm text-charcoal/85">Luas terhitung</span>
                        <span className="text-[22px] font-bold text-[#5C6F2B] tabular-nums">
                            {formatAreaHa(fieldDraft.area_ha)}
                        </span>
                    </div>

                    {formError && (
                        <div className="rounded-lg border border-[#C94A38]/40 bg-[#F9E4E0] p-3 text-xs font-medium text-[#7A3023]">
                            {formError}
                        </div>
                    )}

                    <div>
                        <label htmlFor="field-name" className="mb-1.5 block text-sm font-semibold text-[#232B14]">
                            Nama lahan
                        </label>
                        <input
                            id="field-name"
                            type="text"
                            required
                            value={fieldDraft.name}
                            onChange={(e) => onChangeDraft({ ...fieldDraft, name: e.target.value })}
                            placeholder="Sawah Blok Barat"
                            className="h-11 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3.5 text-[15px] text-[#232B14] focus:border-[#5C6F2B] focus:outline-none"
                        />
                    </div>

                    <div>
                        <label htmlFor="field-region" className="mb-1.5 block text-sm font-semibold text-[#232B14]">
                            Wilayah
                        </label>
                        <select
                            id="field-region"
                            value={fieldDraft.region}
                            onChange={(e) => onChangeDraft({ ...fieldDraft, region: e.target.value })}
                            className="form-select h-11 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3.5 text-[15px] text-[#232B14] focus:border-[#5C6F2B] focus:outline-none"
                        >
                            {REGIONS.map((reg) => (
                                <option key={reg} value={reg}>
                                    {reg}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label htmlFor="field-commodity" className="mb-1.5 block text-sm font-semibold text-[#232B14]">
                            Komoditas
                        </label>
                        <select
                            id="field-commodity"
                            value={fieldDraft.commodity}
                            onChange={(e) => {
                                const nextCommodity = e.target.value as Commodity;
                                onChangeDraft({
                                    ...fieldDraft,
                                    commodity: nextCommodity,
                                    estimated_yield_ton: suggestYieldTon(nextCommodity, fieldDraft.area_ha),
                                });
                            }}
                            className="form-select h-11 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3.5 text-[15px] text-[#232B14] focus:border-[#5C6F2B] focus:outline-none"
                        >
                            {COMMODITIES.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label
                                htmlFor="field-plant-date"
                                className="mb-1.5 block text-sm font-semibold text-[#232B14]"
                            >
                                Tanggal tanam
                            </label>
                            <input
                                id="field-plant-date"
                                type="date"
                                required
                                value={fieldDraft.planting_date}
                                onChange={(e) => onChangeDraft({ ...fieldDraft, planting_date: e.target.value })}
                                className="h-11 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3 text-sm text-[#232B14] tabular-nums focus:border-[#5C6F2B] focus:outline-none"
                            />
                        </div>
                        <div>
                            <label
                                htmlFor="field-harvest-date"
                                className="mb-1.5 block text-sm font-semibold text-[#232B14]"
                            >
                                Estimasi panen
                            </label>
                            <input
                                id="field-harvest-date"
                                type="date"
                                required
                                value={fieldDraft.estimated_harvest_date}
                                onChange={(e) =>
                                    onChangeDraft({ ...fieldDraft, estimated_harvest_date: e.target.value })
                                }
                                className="h-11 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3 text-sm text-[#232B14] tabular-nums focus:border-[#5C6F2B] focus:outline-none"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label htmlFor="field-yield" className="mb-1.5 block text-sm font-semibold text-[#232B14]">
                                Hasil (ton)
                            </label>
                            <input
                                id="field-yield"
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                value={fieldDraft.estimated_yield_ton}
                                onChange={(e) =>
                                    onChangeDraft({ ...fieldDraft, estimated_yield_ton: Number(e.target.value) })
                                }
                                className="h-11 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3 text-sm text-[#232B14] tabular-nums focus:border-[#5C6F2B] focus:outline-none"
                            />
                        </div>
                        <div>
                            <label htmlFor="field-price" className="mb-1.5 block text-sm font-semibold text-[#232B14]">
                                Harga (Rp/kg)
                            </label>
                            <input
                                id="field-price"
                                type="number"
                                step="50"
                                min="100"
                                required
                                value={fieldDraft.farmer_price_per_kg}
                                onChange={(e) =>
                                    onChangeDraft({ ...fieldDraft, farmer_price_per_kg: Number(e.target.value) })
                                }
                                className="h-11 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3 text-sm text-[#232B14] tabular-nums focus:border-[#5C6F2B] focus:outline-none"
                            />
                        </div>
                    </div>
                </div>

                <div className="border-t border-[#D8C9A8] p-6">
                    <motion.button
                        type="submit"
                        whileTap={{ scale: 0.985 }}
                        disabled={submitting}
                        className="flex h-12 w-full items-center justify-center rounded-lg bg-[#5C6F2B] text-[15px] font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23] disabled:opacity-60"
                    >
                        {submitting ? 'Menyimpan…' : isEdit ? 'Simpan perubahan' : 'Simpan lahan'}
                    </motion.button>
                </div>
            </form>
        );
    }

    if (view === 'report-create' && selectedField) {
        const pinLat = pinDraft?.lat ?? selectedField.centroid_lat;
        const pinLng = pinDraft?.lng ?? selectedField.centroid_lng;

        return (
            <motion.form
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: ORGANIC_EASE }}
                onSubmit={(e) => {
                    e.preventDefault();
                    onSubmitReport({ issue_type: issueType, severity, notes });
                }}
                onInvalid={onInvalidInput}
                aria-busy={submitting}
                className="flex h-full flex-col"
            >
                <div className="flex items-start justify-between border-b border-[#D8C9A8] px-6 py-5">
                    <div>
                        <h2 className="font-serif text-[28px] leading-[1.15] tracking-[-0.02em] text-[#232B14]">
                            Laporan lapangan
                        </h2>
                        <p className="mt-1 text-sm text-charcoal/85">
                            {selectedField.name} · {selectedField.commodity} · {formatAreaHa(selectedField.area_ha)}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => onChangeView('detail')}
                        aria-label="Tutup form laporan"
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-[#232B14] hover:bg-[#ECE5D2]"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                    <div className="flex items-center justify-between rounded-xl bg-[#E5EBD8] px-4 py-3">
                        <div className="flex items-center gap-3">
                            <MapPin className="h-5 w-5 shrink-0 text-[#5C6F2B]" aria-hidden="true" />
                            <div>
                                <p className="text-xs text-charcoal/85">Lokasi dipilih</p>
                                <p className="text-xs font-semibold text-[#232B14] tabular-nums">
                                    {pinLat.toFixed(5)}, {pinLng.toFixed(5)}
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={onStartDropPin}
                            className="text-sm font-semibold text-[#5C6F2B] hover:underline"
                        >
                            Pindahkan
                        </button>
                    </div>

                    <LeafHealthScanner compact onApplyToReport={handleApplyCvToReport} />

                    <div>
                        <label
                            htmlFor={`${reportFormId}-issue`}
                            className="mb-1.5 block text-sm font-semibold text-[#232B14]"
                        >
                            Jenis masalah
                        </label>
                        <select
                            id={`${reportFormId}-issue`}
                            value={issueType}
                            onChange={(e) => setIssueType(e.target.value as IssueType)}
                            className="form-select h-12 w-full rounded-lg border border-[#878874] bg-[#F8F2E7] px-3.5 text-[15px] text-[#232B14] focus:border-[#5C6F2B] focus:outline-none"
                        >
                            <option value="genangan">Genangan</option>
                            <option value="hama">Hama</option>
                            <option value="kekeringan">Kekeringan</option>
                            <option value="penyakit">Penyakit</option>
                        </select>
                    </div>

                    <div>
                        <p id={`${reportFormId}-severity`} className="mb-2 text-sm font-semibold text-charcoal">
                            Tingkat keparahan
                        </p>
                        <div
                            role="group"
                            aria-labelledby={`${reportFormId}-severity`}
                            className="relative isolate grid grid-cols-3 rounded-xl bg-ivory-soft p-1"
                        >
                            <motion.span
                                aria-hidden="true"
                                initial={false}
                                animate={{ x: `${SEVERITY_LEVELS.indexOf(severity) * 100}%` }}
                                transition={{ duration: 0.24, ease: ORGANIC_EASE }}
                                className="pointer-events-none absolute inset-y-1 left-1 rounded-lg bg-olive"
                                style={{ width: 'calc((100% - 0.5rem) / 3)' }}
                            />
                            {SEVERITY_LEVELS.map((level) => {
                                const isActive = severity === level;
                                return (
                                    <button
                                        key={level}
                                        type="button"
                                        onClick={() => setSeverity(level)}
                                        aria-pressed={isActive}
                                        className={`relative h-11 rounded-lg text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-dark ${
                                            isActive ? 'text-ivory' : 'text-charcoal/85 hover:text-charcoal'
                                        }`}
                                    >
                                        {SEVERITY_LABELS[level]}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div>
                        <label
                            htmlFor={`${reportFormId}-notes`}
                            className="mb-1.5 block text-sm font-semibold text-[#232B14]"
                        >
                            Catatan
                        </label>
                        <textarea
                            id={`${reportFormId}-notes`}
                            rows={5}
                            required
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Jelaskan kondisi lapangan yang terlihat..."
                            className="w-full rounded-lg border border-[#878874] bg-[#F8F2E7] p-3.5 text-[15px] text-[#232B14] placeholder:text-charcoal/85 focus:border-[#5C6F2B] focus:outline-none"
                        />
                        <p className="mt-2 text-xs text-charcoal/85">Laporan akan diteruskan ke penyuluh.</p>
                    </div>
                </div>

                <div className="border-t border-[#D8C9A8] p-6">
                    <motion.button
                        type="submit"
                        whileTap={{ scale: 0.985 }}
                        disabled={submitting}
                        className="flex h-12 w-full items-center justify-center gap-2.5 rounded-lg bg-[#5C6F2B] text-[15px] font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23] disabled:opacity-60"
                    >
                        <Send className="h-4 w-4" aria-hidden="true" />
                        <span>{submitting ? 'Mengirim…' : 'Kirim laporan'}</span>
                    </motion.button>
                </div>
            </motion.form>
        );
    }

    if ((view === 'report-sent' || view === 'report-detail') && activeReport && selectedField) {
        const waUrl = buildWhatsAppReportUrl({
            issueType: activeReport.issue_type,
            severity: activeReport.severity,
            fieldName: selectedField.name,
            commodity: selectedField.commodity,
            region: selectedField.region,
            lat: activeReport.lat,
            lng: activeReport.lng,
            recommendation: activeReport.recommendation,
        });

        return (
            <motion.div
                key={view}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: ORGANIC_EASE }}
                className="flex h-full flex-col"
            >
                <div className="flex items-start justify-between border-b border-[#D8C9A8] px-6 py-5">
                    <div>
                        <h2 className="font-serif text-[28px] leading-[1.15] tracking-[-0.02em] text-[#232B14]">
                            {view === 'report-sent' ? 'Laporan terkirim' : 'Laporan lapangan'}
                        </h2>
                        <p className="mt-1 text-sm text-charcoal/85">
                            {view === 'report-sent'
                                ? formatDateTimeWib(activeReport.created_at)
                                : `${selectedField.name} · ${selectedField.region}`}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => onChangeView('detail')}
                        aria-label="Kembali ke detail lahan"
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-[#232B14] hover:bg-[#ECE5D2]"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                    <StatusIndicator status={activeReport.status} className="font-semibold!" />

                    <div>
                        <h3 className="font-serif text-[32px] leading-[1.15] tracking-[-0.02em] text-[#232B14]">
                            {ISSUE_LABELS[activeReport.issue_type]}
                        </h3>
                        <p className="mt-1 text-sm text-charcoal/85">
                            {selectedField.name} · Keparahan {activeReport.severity}
                        </p>
                    </div>

                    <div className="border-t border-[#D8C9A8] pt-4">
                        <p className="text-xs font-semibold text-charcoal/85">Catatan lapangan</p>
                        <p className="mt-1.5 text-[15px] leading-relaxed text-[#232B14]">{activeReport.notes}</p>
                    </div>

                    {/* Mitigation recommendation block with 3px warm sand accent */}
                    <div className="rounded-r-xl border-l-[3px] border-[#B4A581] bg-[#EDE6D4] py-4 pr-4 pl-4">
                        <p className="text-sm font-semibold text-[#5C6F2B]">Saran penanganan</p>
                        <p className="mt-1.5 text-[15px] leading-relaxed text-[#232B14]">
                            {activeReport.recommendation}
                        </p>
                    </div>

                    <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#78795F] bg-[#EDE6D5] text-sm font-semibold text-[#232B14] transition hover:bg-[#E4DAC3]"
                    >
                        <MessageCircle className="h-4 w-4 text-[#5C6F2B]" aria-hidden="true" />
                        <span>Kirim ke WhatsApp</span>
                    </a>

                    {isAdmin && activeReport.status !== 'selesai' && (
                        <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                                onUpdateReportStatus(
                                    activeReport.id,
                                    activeReport.status === 'open' ? 'ditindaklanjuti' : 'selesai',
                                )
                            }
                            className="flex h-12 w-full items-center justify-center rounded-lg bg-[#5C6F2B] text-[15px] font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23] disabled:opacity-60"
                        >
                            {activeReport.status === 'open' ? 'Tindak lanjuti' : 'Tandai selesai'}
                        </button>
                    )}
                </div>

                <div className="border-t border-[#D8C9A8] p-6">
                    <button
                        type="button"
                        onClick={() => onChangeView('detail')}
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#5C6F2B] text-[15px] font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23]"
                    >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Kembali ke peta</span>
                    </button>
                </div>
            </motion.div>
        );
    }

    // Default: Field Detail Panel (matching FigCraft FRAME 233)
    if (!selectedField) {
        return (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <p className="font-serif text-2xl text-[#232B14]">Belum ada petak dipilih</p>
                <p className="mt-2 text-sm text-charcoal/85">
                    Pilih poligon lahan pada peta atau buka daftar lahan untuk melihat cuaca & laporan.
                </p>
                <button
                    type="button"
                    onClick={() => onChangeView('list')}
                    className="mt-5 rounded-lg bg-[#5C6F2B] px-5 py-2.5 text-sm font-semibold text-[#F5EFE3]"
                >
                    Buka daftar lahan
                </button>
            </div>
        );
    }

    const daily = weather?.payload_json?.daily;
    const daysCount = daily?.time?.length ?? 0;
    const maxRainValue = daily?.precipitation_sum ? Math.max(...daily.precipitation_sum) : 0;
    const maxRainIndex = daily?.precipitation_sum ? daily.precipitation_sum.indexOf(maxRainValue) : -1;
    const warningDayLabel =
        maxRainIndex >= 0 && daily?.time[maxRainIndex] ? formatWeekdayDate(daily.time[maxRainIndex]) : 'Prakiraan';

    const estimatedRevenueRp = computeEstimatedRevenueRp(
        selectedField.estimated_yield_ton,
        selectedField.farmer_price_per_kg,
    );
    const matchingMarketPrice = marketPrices.find(
        (m) => m.commodity === selectedField.commodity && m.region === selectedField.region,
    );

    return (
        <motion.div
            key={selectedField.id}
            initial={{ opacity: 0.75, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: ORGANIC_EASE }}
            className="flex h-full flex-col"
        >
            {/* Header */}
            <div className="border-b border-[#D8C9A8] px-6 pt-5 pb-4">
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <h2 className="font-serif text-[28px] leading-[1.15] tracking-[-0.02em] text-[#232B14]">
                            {selectedField.name}
                        </h2>
                        <p className="mt-1 text-sm text-charcoal/85">{selectedField.region}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={`Tutup detail ${selectedField.name}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#232B14] hover:bg-[#ECE5D2]"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[15px] font-medium text-[#232B14]">
                        {selectedField.commodity} ·{' '}
                        <span className="tabular-nums">{formatAreaHa(selectedField.area_ha)}</span>
                    </span>
                    <StatusIndicator status={selectedField.status} className="font-semibold!" />
                </div>
            </div>

            {/* Scrollable Detail Content */}
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
                {/* Early Warning Card */}
                {weather?.has_warning && (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[#EDE3CD] px-4 py-3.5">
                        <div className="flex items-start gap-3">
                            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#9A521A]" aria-hidden="true" />
                            <div>
                                <p className="text-[15px] font-semibold text-[#232B14]">
                                    {maxRainValue >= 40 ? 'Hujan lebat besok' : 'Peringatan cuaca'}
                                </p>
                                <p className="text-xs text-charcoal/85">{warningDayLabel}</p>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-[22px] font-bold leading-none text-[#232B14] tabular-nums">
                                {Math.round(maxRainValue)} mm
                            </p>
                            <p className="mt-1 text-xs text-charcoal/85">Prakiraan</p>
                        </div>
                    </div>
                )}

                {/* 7-day Forecast */}
                <section>
                    <div className="mb-2 flex items-baseline justify-between">
                        <h3 className="text-[18px] font-semibold text-[#232B14]">Prakiraan 7 hari</h3>
                        <span className="text-xs text-charcoal/85">Curah hujan</span>
                    </div>

                    {weatherLoading ? (
                        <p className="py-4 text-sm text-charcoal/85">Memuat prakiraan cuaca…</p>
                    ) : daysCount > 0 && daily ? (
                        <div className="divide-y divide-[#D8C9A8]">
                            {daily.time.slice(0, 7).map((dateStr, idx) => {
                                const minT = Math.round(daily.temperature_2m_min[idx] ?? 24);
                                const maxT = Math.round(daily.temperature_2m_max[idx] ?? 30);
                                const rainMm = Math.round(daily.precipitation_sum[idx] ?? 0);
                                const dayLabel = idx === 0 ? 'Hari ini' : formatWeekdayDate(dateStr);

                                return (
                                    <div key={dateStr} className="flex items-center justify-between py-2.5 text-sm">
                                        <span className="w-[104px] font-medium text-[#232B14]">{dayLabel}</span>
                                        <WeatherDayIcon mm={rainMm} />
                                        <span className="text-[#232B14] tabular-nums">
                                            {minT}–{maxT} °C
                                        </span>
                                        <span className="w-[56px] text-right font-semibold text-[#232B14] tabular-nums">
                                            {rainMm} mm
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <p className="py-3 text-sm text-charcoal/85">Prakiraan belum tersedia.</p>
                    )}

                    <p className="mt-2.5 text-xs text-charcoal/85">
                        Open-Meteo · {weather?.fetched_at ? formatDateTimeWib(weather.fetched_at) : 'Cuaca contoh'}
                    </p>
                </section>

                {/* Tanam dan panen + Kelola lahan */}
                <section className="border-t border-[#D8C9A8] pt-5">
                    <div className="relative flex items-center justify-between">
                        <h3 className="text-[18px] font-semibold text-[#232B14]">Tanam dan panen</h3>
                        {canEditSelectedField && (
                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={() => setManageMenuOpen((v) => !v)}
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-[#5C6F2B] hover:bg-[#ECE5D2]"
                                >
                                    <span>Kelola lahan</span>
                                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                                </button>
                                {manageMenuOpen && (
                                    <div className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-[#D8C9A8] bg-[#F5EFE3] p-1.5 shadow-lg">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setManageMenuOpen(false);
                                                onStartEditField();
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-[#232B14] hover:bg-[#ECE5D2]"
                                        >
                                            <Edit3 className="h-4 w-4 text-[#5C6F2B]" aria-hidden="true" />
                                            Edit lahan
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setManageMenuOpen(false);
                                                onRequestDeleteField();
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-[#C94A38] hover:bg-[#ECE5D2]"
                                        >
                                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                                            Hapus lahan
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <dl className="mt-4 space-y-2.5 text-sm">
                        <div className="flex items-center justify-between">
                            <dt className="text-charcoal/85">Tanam – panen</dt>
                            <dd className="font-semibold text-[#232B14] tabular-nums">
                                {formatDateShort(selectedField.planting_date)} –{' '}
                                {formatDateShort(selectedField.estimated_harvest_date)}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between">
                            <dt className="text-charcoal/85">Hitung mundur</dt>
                            <dd className="font-medium text-[#5C6F2B]">
                                {getDaysToHarvestLabel(selectedField.estimated_harvest_date)}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between">
                            <dt className="text-charcoal/85">Estimasi hasil</dt>
                            <dd className="font-semibold text-[#232B14] tabular-nums">
                                {formatYieldTon(selectedField.estimated_yield_ton)}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between">
                            <dt className="text-charcoal/85">Harga petani</dt>
                            <dd className="font-semibold text-[#232B14] tabular-nums">
                                {formatRupiahPerKg(selectedField.farmer_price_per_kg)}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between">
                            <dt className="text-charcoal/85">Estimasi nilai panen</dt>
                            <dd className="font-semibold text-[#5C6F2B] tabular-nums">
                                Rp{formatNumberId(estimatedRevenueRp)}
                            </dd>
                        </div>
                        {matchingMarketPrice && (
                            <div className="flex items-center justify-between border-t border-[#D8C9A8]/70 pt-2">
                                <dt className="text-charcoal/85">Harga pasar wilayah</dt>
                                <dd className="font-medium text-[#232B14] tabular-nums">
                                    {formatRupiahPerKg(matchingMarketPrice.market_price)}
                                </dd>
                            </div>
                        )}
                    </dl>
                </section>

                {/* Client-side Computer Vision Leaf Health Scanner */}
                <section className="border-t border-[#D8C9A8] pt-5">
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[18px] font-semibold text-[#232B14]">Cek kesehatan daun</h3>
                        <button
                            type="button"
                            onClick={() => setScannerOpen((prev) => !prev)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E5EBD8] px-3 py-1.5 text-xs font-semibold text-[#405224] transition hover:bg-[#5C6F2B] hover:text-[#F5EFE3]"
                        >
                            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                            {scannerOpen ? 'Tutup pemindai' : 'Pindai foto'}
                        </button>
                    </div>
                    {scannerOpen ? (
                        <div className="mt-3">
                            <LeafHealthScanner compact onApplyToReport={handleApplyCvToReport} />
                        </div>
                    ) : (
                        <p className="mt-1.5 text-xs leading-relaxed text-charcoal/85">
                            Unggah atau foto daun padi untuk deteksi cepat klorosis dan bercak penyakit (CV lokal di
                            browser, tanpa kuota).
                        </p>
                    )}
                </section>

                {/* Laporan lapangan list for this field */}
                <section className="border-t border-[#D8C9A8] pt-5">
                    <h3 className="text-[18px] font-semibold text-[#232B14]">
                        Laporan lapangan ({fieldReports.length})
                    </h3>
                    {fieldReports.length === 0 ? (
                        <p className="mt-2 text-sm text-charcoal/85">Belum ada laporan lapangan untuk petak ini.</p>
                    ) : (
                        <ul className="mt-2 divide-y divide-sand/70">
                            {fieldReports.map((rep) => (
                                <li key={rep.id}>
                                    <button
                                        type="button"
                                        onClick={() => onSelectReport(rep)}
                                        className="group block w-full rounded-lg px-2 py-3 text-left transition-colors hover:bg-ivory-soft/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive"
                                    >
                                        <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                                            <span className="text-base font-semibold text-charcoal">
                                                {ISSUE_LABELS[rep.issue_type]}
                                            </span>
                                            <StatusIndicator
                                                status={rep.status}
                                                dotSize={7}
                                                className="font-semibold!"
                                            />
                                        </span>
                                        <span className="mt-0.5 block text-xs text-charcoal/85">
                                            Keparahan {SEVERITY_LABELS[rep.severity].toLowerCase()}
                                        </span>
                                        <span className="mt-2 line-clamp-2 text-sm leading-relaxed text-charcoal/85">
                                            {rep.notes}
                                        </span>
                                        <span className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                                            <span className="text-charcoal/85">{formatDateFull(rep.created_at)}</span>
                                            <span className="font-semibold text-olive-dark group-hover:underline group-focus-visible:underline">
                                                Lihat saran penanganan
                                            </span>
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>

            {/* Footer CTA */}
            <div className="border-t border-[#D8C9A8] p-6">
                <motion.button
                    type="button"
                    whileTap={{ scale: 0.985 }}
                    onClick={onStartDropPin}
                    className="flex h-12 w-full items-center justify-center gap-2.5 rounded-lg bg-[#5C6F2B] text-[15px] font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23]"
                >
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                    <span>Tambah laporan</span>
                </motion.button>
            </div>
        </motion.div>
    );
}
