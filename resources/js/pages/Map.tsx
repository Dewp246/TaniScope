import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { MapPin, Shapes, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MapSidePanel } from '../components/ui/MapSidePanel';
import type { FieldFormDraft, MapPanelView } from '../components/ui/MapSidePanel';
import { MenuToggleIcon, ModalShell, ORGANIC_EASE, SidePanelTransition } from '../components/ui/MotionPrimitives';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { TaniMapAdapter } from '../components/ui/TaniMapAdapter';
import { COMMODITIES, DEMO_USERS, getWeatherForField } from '../data/sampleData';
import { AppLayout } from '../layouts/AppLayout';
import {
    deriveFieldStatusFromReports,
    getDemoFields,
    getDemoPrices,
    getDemoReports,
    getDemoUser,
    saveDemoFields,
    saveDemoReports,
    updateDemoReportStatus,
} from '../lib/demoSession';
import { formatAreaHa, formatNumberId, getRecommendationForIssue } from '../lib/formatters';
import { useMutationFeedback } from '../lib/inertiaMutationErrors';
import type {
    FieldItem,
    IssueType,
    MarketPriceItem,
    ScoutingReportItem,
    ScoutingStatus,
    SeverityLevel,
    UserInfo,
    WeatherCacheItem,
} from '../types/taniscope';

interface MapPageProps {
    fields?: FieldItem[];
    scouting_reports?: ScoutingReportItem[];
    market_prices?: MarketPriceItem[];
    weather_map?: Record<string, WeatherCacheItem>;
}

const DEFAULT_DRAFT: FieldFormDraft = {
    name: 'Sawah Blok Barat',
    region: 'Lohbener, Indramayu',
    commodity: 'Padi',
    planting_date: '2026-12-25',
    estimated_harvest_date: '2027-03-20',
    area_ha: 0.53,
    estimated_yield_ton: 2.65,
    farmer_price_per_kg: 6500,
    geojson: {
        type: 'Polygon',
        coordinates: [
            [
                [108.28712, -6.38145],
                [108.28801, -6.38138],
                [108.28812, -6.38221],
                [108.28725, -6.38228],
                [108.28712, -6.38145],
            ],
        ],
    },
    centroid_lat: -6.38183,
    centroid_lng: 108.28762,
    pointCount: 6,
};

export default function MapPage({
    fields: propFields,
    scouting_reports: propReports,
    market_prices: propPrices,
    weather_map: propWeatherMap,
}: MapPageProps) {
    const pageProps = usePage<{ auth?: { user: UserInfo | null } }>().props;
    const activeUser: UserInfo = pageProps.auth?.user ?? getDemoUser() ?? DEMO_USERS.petani;
    const isAdmin = activeUser.role === 'admin';

    const isUsingSampleData = propFields === undefined && propReports === undefined;
    const [demoFields, setDemoFields] = useState(getDemoFields);
    const [demoReports, setDemoReports] = useState(getDemoReports);
    const fields = propFields ?? (isUsingSampleData ? demoFields : []);
    const reports = propReports ?? (isUsingSampleData ? demoReports : []);
    const marketPrices = propPrices ?? (isUsingSampleData ? getDemoPrices() : []);

    const [commodityFilter, setCommodityFilter] = useState<string>('Semua');
    const [statusFilter, setStatusFilter] = useState<string>('Semua');
    const activeFilterCount = Number(commodityFilter !== 'Semua') + Number(statusFilter !== 'Semua');
    const reducedMotion = useReducedMotion();
    const resultInitial = reducedMotion ? false : { opacity: 0.82 };
    const resultTransition = { duration: 0.46, ease: ORGANIC_EASE };

    const visibleFields = useMemo(() => {
        const scoped = isAdmin ? fields : fields.filter((f) => String(f.user_id) === String(activeUser.id));
        const base = isUsingSampleData && scoped.length === 0 ? fields : scoped;
        return base.filter((f) => {
            const matchCommodity = commodityFilter === 'Semua' || f.commodity === commodityFilter;
            const matchStatus = statusFilter === 'Semua' || f.status === statusFilter;
            return matchCommodity && matchStatus;
        });
    }, [activeUser.id, commodityFilter, fields, isAdmin, isUsingSampleData, statusFilter]);

    const [selectedFieldId, setSelectedFieldId] = useState<number | string | null>(
        visibleFields[0]?.id ?? fields[0]?.id ?? null,
    );
    const [panelOpen, setPanelOpen] = useState<boolean>(true);
    const [panelView, setPanelView] = useState<MapPanelView>('detail');
    const [mobileDrawerExpanded, setMobileDrawerExpanded] = useState<boolean>(false);
    const [filterOpen, setFilterOpen] = useState(false);
    const filterDialog = useRef<HTMLDialogElement>(null);

    const [interactionMode, setInteractionMode] = useState<'browse' | 'draw' | 'pin'>('browse');
    const [fieldDraft, setFieldDraft] = useState<FieldFormDraft>(DEFAULT_DRAFT);
    const [pinDraft, setPinDraft] = useState<{ field_id: number | string; lat: number; lng: number } | null>(null);
    const [activeReportId, setActiveReportId] = useState<ScoutingReportItem['id'] | null>(null);

    const [weatherCache, setWeatherCache] = useState<Record<string, WeatherCacheItem | null>>(propWeatherMap ?? {});
    const feedback = useMutationFeedback();
    const submitting = feedback.pending;
    const [formError, setFormError] = useState<string | null>(null);
    const [deleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);
    const showInputError = (message: string) => {
        setFormError(message);
        feedback.error(message);
    };
    const handleInvalidInput = () => showInputError('Periksa kolom yang ditandai sebelum melanjutkan.');

    const selectedField = useMemo(
        () => visibleFields.find((f) => String(f.id) === String(selectedFieldId)) ?? visibleFields[0] ?? null,
        [selectedFieldId, visibleFields],
    );

    const selectedFieldReports = useMemo(
        () => (selectedField ? reports.filter((r) => String(r.field_id) === String(selectedField.id)) : []),
        [reports, selectedField],
    );

    const activeReport = selectedFieldReports.find((report) => String(report.id) === String(activeReportId)) ?? null;

    const weatherFieldId = selectedField ? String(selectedField.id) : null;
    const fetchedWeather = weatherFieldId === null ? undefined : weatherCache[weatherFieldId];
    const weatherLoading = weatherFieldId !== null && !isUsingSampleData && fetchedWeather === undefined;

    useEffect(() => {
        if (weatherFieldId === null || !weatherLoading) return;

        const controller = new AbortController();
        fetch(`/fields/${weatherFieldId}/weather`, {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
        })
            .then((response) => {
                if (!response.ok) throw new Error('Weather endpoint unavailable');
                return response.json() as Promise<WeatherCacheItem>;
            })
            .then((weather) => {
                if (controller.signal.aborted) return;

                setWeatherCache((cache) => ({ ...cache, [weatherFieldId]: weather }));
                if (weather.has_warning) router.reload({ only: ['fields'] });
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    setWeatherCache((cache) => ({ ...cache, [weatherFieldId]: null }));
                }
            });

        return () => controller.abort();
    }, [weatherFieldId, weatherLoading]);

    const currentWeather =
        fetchedWeather ?? (selectedField && !weatherLoading ? getWeatherForField(selectedField) : null);
    const weatherWarning = isUsingSampleData ? currentWeather : fetchedWeather;
    const peakRainfall = weatherWarning?.has_warning
        ? (weatherWarning.payload_json?.daily?.precipitation_sum ?? []).reduce<number | null>(
              (peak, rain) => (Number.isFinite(rain) && (peak === null || rain > peak) ? rain : peak),
              null,
          )
        : null;

    const canEditSelectedField = Boolean(
        selectedField && (isAdmin || String(selectedField.user_id) === String(activeUser.id)),
    );

    const handleSelectField = (field: FieldItem) => {
        setSelectedFieldId(field.id);
        setPanelOpen(true);
        setPanelView('detail');
        setInteractionMode('browse');
        setFormError(null);
    };

    const handlePanelViewChange = (view: MapPanelView) => {
        if (view === 'detail') {
            setInteractionMode('browse');
            if (!selectedField) setMobileDrawerExpanded(false);
        }
        setFormError(null);
        setPanelView(view);
    };

    const handleResetFilters = () => {
        setCommodityFilter('Semua');
        setStatusFilter('Semua');
    };

    const handleStartDrawNew = () => {
        setFieldDraft(DEFAULT_DRAFT);
        setInteractionMode('draw');
        setPanelOpen(true);
        setPanelView('create');
        setMobileDrawerExpanded(false);
        setFormError(null);
    };

    const handleStartEditField = () => {
        if (!selectedField) return;
        const polygon: GeoJSON.Polygon =
            selectedField.geojson.type === 'Feature'
                ? (selectedField.geojson.geometry as GeoJSON.Polygon)
                : selectedField.geojson;
        setFieldDraft({
            name: selectedField.name,
            region: selectedField.region,
            commodity: selectedField.commodity,
            planting_date: selectedField.planting_date,
            estimated_harvest_date: selectedField.estimated_harvest_date,
            area_ha: selectedField.area_ha,
            estimated_yield_ton: selectedField.estimated_yield_ton,
            farmer_price_per_kg: selectedField.farmer_price_per_kg,
            geojson: polygon,
            centroid_lat: selectedField.centroid_lat,
            centroid_lng: selectedField.centroid_lng,
            pointCount: polygon.coordinates[0]?.length ?? 5,
        });
        setPanelOpen(true);
        setPanelView('edit');
        setMobileDrawerExpanded(true);
        setFormError(null);
    };

    const handleCreateFieldCallback = (draft: {
        geojson: GeoJSON.Polygon;
        area_ha: number;
        centroid_lat: number;
        centroid_lng: number;
    }) => {
        setFieldDraft((prev) => ({
            ...prev,
            geojson: draft.geojson,
            area_ha: draft.area_ha,
            centroid_lat: draft.centroid_lat,
            centroid_lng: draft.centroid_lng,
            pointCount: draft.geojson.coordinates[0]?.length ?? 5,
        }));
        setPanelOpen(true);
        setPanelView('create');
        setMobileDrawerExpanded(true);
    };

    const handleSubmitField = (e: FormEvent) => {
        e.preventDefault();
        if (submitting) return;
        setFormError(null);

        if (fieldDraft.estimated_harvest_date < fieldDraft.planting_date) {
            showInputError('Estimasi tanggal panen tidak boleh sebelum tanggal tanam.');
            return;
        }
        if (fieldDraft.area_ha <= 0 || fieldDraft.estimated_yield_ton <= 0 || fieldDraft.farmer_price_per_kg <= 0) {
            showInputError('Luas, estimasi hasil, dan harga petani harus bernilai positif.');
            return;
        }

        const payload = {
            name: fieldDraft.name,
            region: fieldDraft.region,
            commodity: fieldDraft.commodity,
            planting_date: fieldDraft.planting_date,
            estimated_harvest_date: fieldDraft.estimated_harvest_date,
            area_ha: fieldDraft.area_ha,
            estimated_yield_ton: fieldDraft.estimated_yield_ton,
            farmer_price_per_kg: fieldDraft.farmer_price_per_kg,
            geojson: fieldDraft.geojson,
            centroid_lat: fieldDraft.centroid_lat,
            centroid_lng: fieldDraft.centroid_lng,
        };

        const editingField = panelView === 'edit' ? selectedField : null;
        const successMessage = editingField ? 'Perubahan lahan berhasil disimpan.' : 'Lahan baru berhasil ditambahkan.';

        if (isUsingSampleData) {
            const updated = editingField
                ? fields.map((field) =>
                      String(field.id) === String(editingField.id) ? { ...field, ...payload } : field,
                  )
                : [
                      {
                          id: Date.now(),
                          user_id: activeUser.id,
                          ...payload,
                          status: 'sehat' as const,
                          created_at: new Date().toISOString(),
                      },
                      ...fields,
                  ];
            setDemoFields(updated);
            saveDemoFields(updated);
            if (!editingField) setSelectedFieldId(updated[0].id);
            setInteractionMode('browse');
            setPanelView('detail');
            feedback.success(successMessage);
            return;
        }

        const requestPayload = {
            ...payload,
            geojson: {
                type: payload.geojson.type,
                coordinates: payload.geojson.coordinates,
            },
        };
        const options = feedback.visit(
            {
                pending: editingField ? 'Menyimpan perubahan lahan…' : 'Menyimpan lahan baru…',
                success: successMessage,
                error: 'Lahan belum berhasil disimpan. Coba lagi.',
            },
            () => {
                if (!editingField) setSelectedFieldId(null);
                setInteractionMode('browse');
                setPanelView('detail');
            },
            setFormError,
        );

        if (editingField) {
            router.put(`/fields/${editingField.id}`, requestPayload, options);
        } else {
            router.post('/fields', requestPayload, options);
        }
    };

    const handleConfirmDeleteField = () => {
        if (!selectedField || submitting) return;
        const targetId = selectedField.id;
        setDeleteModalOpen(false);
        setFormError(null);

        if (isUsingSampleData) {
            const next = fields.filter((field) => String(field.id) !== String(targetId));
            setDemoFields(next);
            saveDemoFields(next);
            setSelectedFieldId(next[0]?.id ?? null);
            setPanelView('detail');
            if (next.length === 0) setMobileDrawerExpanded(false);
            feedback.success('Lahan berhasil dihapus.');
            return;
        }

        router.delete(
            `/fields/${targetId}`,
            feedback.visit(
                {
                    pending: 'Menghapus lahan…',
                    success: 'Lahan berhasil dihapus.',
                    error: 'Lahan belum berhasil dihapus. Coba lagi.',
                },
                () => {
                    setSelectedFieldId(null);
                    setMobileDrawerExpanded(false);
                    setPanelView('detail');
                },
            ),
        );
    };

    const handleStartDropPin = () => {
        if (!selectedField) return;
        setFormError(null);
        setPinDraft({
            field_id: selectedField.id,
            lat: selectedField.centroid_lat,
            lng: selectedField.centroid_lng,
        });
        setInteractionMode('pin');
        setPanelOpen(true);
        setPanelView('report-create');
        setMobileDrawerExpanded(true);
    };

    const handleDropPinCallback = (pin: { field_id: number | string; lat: number; lng: number }) => {
        setPinDraft(pin);
        setPanelOpen(true);
        setPanelView('report-create');
        setMobileDrawerExpanded(true);
    };

    const handleSubmitReport = (data: { issue_type: IssueType; severity: SeverityLevel; notes: string }) => {
        if (!selectedField || submitting) return;
        setFormError(null);
        const lat = pinDraft?.lat ?? selectedField.centroid_lat;
        const lng = pinDraft?.lng ?? selectedField.centroid_lng;
        const payload = { lat, lng, ...data };

        if (isUsingSampleData) {
            const newReport: ScoutingReportItem = {
                id: Date.now(),
                field_id: selectedField.id,
                user_id: activeUser.id,
                lat,
                lng,
                issue_type: data.issue_type,
                severity: data.severity,
                notes: data.notes,
                recommendation: getRecommendationForIssue(data.issue_type, data.severity),
                status: 'open',
                created_at: new Date().toISOString(),
            };
            const nextReports = [newReport, ...reports];
            setDemoReports(nextReports);
            saveDemoReports(nextReports);

            const nextFieldStatus = deriveFieldStatusFromReports(nextReports, selectedField.id);
            const nextFields = fields.map((f) =>
                String(f.id) === String(selectedField.id) ? { ...f, status: nextFieldStatus } : f,
            );
            setDemoFields(nextFields);
            saveDemoFields(nextFields);

            setActiveReportId(newReport.id);
            setInteractionMode('browse');
            setPanelView('report-sent');
            feedback.success('Laporan lapangan berhasil dikirim.');
            return;
        }

        router.post(
            `/fields/${selectedField.id}/scouting`,
            payload,
            feedback.visit(
                {
                    pending: 'Mengirim laporan lapangan…',
                    success: 'Laporan lapangan berhasil dikirim.',
                    error: 'Laporan belum berhasil dikirim. Coba lagi.',
                },
                () => {
                    setPinDraft(null);
                    setInteractionMode('browse');
                    setPanelView('detail');
                },
                setFormError,
            ),
        );
    };

    const handleUpdateReportStatus = (reportId: number | string, status: ScoutingStatus) => {
        if (submitting) return;
        setFormError(null);

        if (isUsingSampleData) {
            setDemoReports(updateDemoReportStatus(reportId, status));
            setDemoFields(getDemoFields());
            feedback.success('Status laporan berhasil diperbarui.');
            return;
        }

        router.patch(
            `/scouting/${reportId}/status`,
            { status },
            feedback.visit({
                pending: 'Memperbarui status laporan…',
                success: 'Status laporan berhasil diperbarui.',
                error: 'Status laporan belum berhasil diperbarui. Coba lagi.',
            }),
        );
    };

    return (
        <AppLayout activeNav="map" user={activeUser} fullHeight feedback={feedback}>
            <Head title="Peta Lahan — TaniScope" />

            <div className="relative flex h-[calc(100vh-56px)] flex-col overflow-hidden md:h-[calc(100vh-64px)] lg:flex-row">
                {/* MAP CANVAS AREA */}
                <div className="relative flex-1 overflow-hidden">
                    <TaniMapAdapter
                        fields={visibleFields}
                        scoutingReports={reports}
                        mode={isAdmin ? 'admin' : 'petani'}
                        selectedFieldId={selectedField?.id ?? null}
                        onSelectField={handleSelectField}
                        onCreateField={handleCreateFieldCallback}
                        onDropPin={handleDropPinCallback}
                        interactionMode={interactionMode}
                        heightClass="h-full"
                    />

                    {interactionMode === 'browse' ? (
                        <button
                            type="button"
                            aria-haspopup="dialog"
                            aria-controls="map-filter"
                            aria-expanded={filterOpen}
                            onClick={() => {
                                filterDialog.current?.showModal();
                                setFilterOpen(true);
                            }}
                            className="absolute top-4 left-4 z-20 inline-flex h-11 items-center gap-2.5 rounded-xl bg-ivory px-3.5 text-sm font-semibold text-charcoal shadow-md transition-colors hover:bg-ivory-surface focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ivory md:top-6 md:left-6"
                        >
                            <MenuToggleIcon open={filterOpen} className="size-4 text-olive" />
                            Filter peta
                            {activeFilterCount > 0 && (
                                <span className="rounded-full bg-olive-dark/10 px-2 py-0.5 text-xs font-semibold text-olive-dark">
                                    {activeFilterCount} aktif
                                </span>
                            )}
                        </button>
                    ) : (
                        <div className="absolute top-6 left-6 z-20 hidden items-center gap-4 rounded-xl bg-[#F5EFE3] px-4 py-3 shadow-lg md:flex">
                            <span className="text-sm font-semibold text-[#232B14]">
                                {interactionMode === 'draw'
                                    ? 'Mode gambar lahan: ketuk sudut poligon pada peta'
                                    : `Mode pin scouting: pilih titik pada ${selectedField?.name ?? 'petak'}`}
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    setInteractionMode('browse');
                                    setPanelView('detail');
                                }}
                                className="rounded-lg border border-[#78795F] bg-[#EDE6D5] px-3 py-1.5 text-xs font-semibold text-[#232B14]"
                            >
                                Batal
                            </button>
                        </div>
                    )}

                    {/* DESKTOP BOTTOM LEGEND & DRAW BUTTON */}
                    <div className="pointer-events-none absolute inset-x-6 bottom-6 z-20 hidden items-center justify-between md:flex">
                        <div className="w-12" />
                        <div className="pointer-events-auto flex items-center gap-5 rounded-xl bg-[#F5EFE3] px-5 py-3 shadow-lg">
                            <span className="text-xs font-medium text-[#5E6452]">Status</span>
                            <StatusIndicator status="sehat" />
                            <StatusIndicator status="waspada" />
                            <StatusIndicator status="kritis" />
                        </div>

                        {interactionMode === 'browse' ? (
                            <motion.button
                                type="button"
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.985 }}
                                onClick={handleStartDrawNew}
                                className="pointer-events-auto inline-flex h-12 items-center gap-2.5 rounded-xl bg-[#5C6F2B] px-5 text-[15px] font-semibold text-[#F5EFE3] shadow-lg transition hover:bg-[#4C5D23]"
                            >
                                <Shapes className="h-[18px] w-[18px]" aria-hidden="true" />
                                <span>Gambar lahan baru</span>
                            </motion.button>
                        ) : (
                            <div className="w-40" />
                        )}
                    </div>

                    {/* MOBILE FLOATING "Gambar lahan" CTA */}
                    {interactionMode === 'browse' && (
                        <button
                            type="button"
                            onClick={handleStartDrawNew}
                            className="absolute right-4 bottom-48 z-20 inline-flex h-11 items-center gap-2 rounded-xl bg-[#5C6F2B] px-4 text-sm font-semibold text-[#F5EFE3] shadow-lg md:hidden"
                        >
                            <Shapes className="h-4 w-4" aria-hidden="true" />
                            <span>Gambar lahan</span>
                        </button>
                    )}
                </div>

                {/* DESKTOP RIGHT PANEL (360px -> 400px at xl) */}
                <SidePanelTransition
                    isOpen={panelOpen}
                    className="hidden h-full shrink-0 border-l border-[#D8C9A8] bg-[#F5EFE3] lg:block lg:w-[360px] xl:w-[400px]"
                >
                    <MapSidePanel
                        view={panelView}
                        isAdmin={isAdmin}
                        canEditSelectedField={canEditSelectedField}
                        selectedField={selectedField}
                        filteredFields={visibleFields}
                        commodityFilter={commodityFilter}
                        statusFilter={statusFilter}
                        weather={currentWeather}
                        weatherLoading={weatherLoading}
                        fieldReports={selectedFieldReports}
                        activeReport={activeReport}
                        marketPrices={marketPrices}
                        fieldDraft={fieldDraft}
                        pinDraft={pinDraft}
                        submitting={submitting}
                        formError={formError}
                        onInvalidInput={handleInvalidInput}
                        onClose={() => setPanelOpen(false)}
                        onChangeView={handlePanelViewChange}
                        onSelectField={handleSelectField}
                        onResetFilters={handleResetFilters}
                        onStartDrawNew={handleStartDrawNew}
                        onStartEditField={handleStartEditField}
                        onRequestDeleteField={() => setDeleteModalOpen(true)}
                        onChangeDraft={setFieldDraft}
                        onSubmitField={handleSubmitField}
                        onStartDropPin={handleStartDropPin}
                        onSubmitReport={handleSubmitReport}
                        onSelectReport={(report) => {
                            setActiveReportId(report.id);
                            setFormError(null);
                            setPanelView('report-detail');
                        }}
                        onUpdateReportStatus={handleUpdateReportStatus}
                    />
                </SidePanelTransition>

                {/* MOBILE BOTTOM SHEET (matching TaniScope - Peta HP.png) */}
                {(selectedField || mobileDrawerExpanded) && (
                    <div className="z-30 border-t border-[#D8C9A8] bg-[#F5EFE3] lg:hidden">
                        {selectedField && !mobileDrawerExpanded ? (
                            <div className="px-4 pt-2.5 pb-4">
                                <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[#D8C9A8]" />
                                <div className="flex items-center justify-between gap-2">
                                    <h2 className="font-serif text-[22px] text-[#232B14]">{selectedField.name}</h2>
                                    <StatusIndicator status={selectedField.status} />
                                </div>
                                <p className="mt-0.5 text-sm text-charcoal/85">
                                    {selectedField.commodity} · {formatAreaHa(selectedField.area_ha)} ·{' '}
                                    {selectedField.region}
                                </p>

                                {weatherWarning?.has_warning && (
                                    <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-[#EDE3CD] px-3.5 py-2.5">
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-[#232B14]">
                                                {weatherWarning.warning_message || 'Peringatan cuaca'}
                                            </p>
                                            <p className="mt-0.5 text-xs text-charcoal/85">Prakiraan 7 hari</p>
                                        </div>
                                        {peakRainfall !== null && (
                                            <div className="shrink-0 text-right">
                                                <p className="text-xs text-charcoal/85">Hujan tertinggi</p>
                                                <p className="text-lg font-bold text-[#232B14] tabular-nums">
                                                    {formatNumberId(
                                                        peakRainfall,
                                                        Number.isInteger(peakRainfall) ? 0 : 1,
                                                    )}{' '}
                                                    mm
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="mt-3.5 flex items-center gap-3">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPanelView('detail');
                                            setMobileDrawerExpanded(true);
                                        }}
                                        className="flex h-11 flex-1 items-center justify-center rounded-lg text-sm font-semibold text-[#5C6F2B] hover:bg-[#ECE5D2]"
                                    >
                                        Lihat detail
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleStartDropPin}
                                        className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#5C6F2B] text-sm font-semibold text-[#F5EFE3]"
                                    >
                                        <MapPin className="h-4 w-4" aria-hidden="true" />
                                        <span>Tambah laporan</span>
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <motion.div
                                initial={{ opacity: 0, y: 22 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.24, ease: ORGANIC_EASE }}
                                className="fixed inset-x-0 bottom-0 z-40 h-[82dvh] rounded-t-2xl border-t border-sand bg-ivory shadow-2xl"
                            >
                                <MapSidePanel
                                    view={panelView}
                                    isAdmin={isAdmin}
                                    canEditSelectedField={canEditSelectedField}
                                    selectedField={selectedField}
                                    filteredFields={visibleFields}
                                    commodityFilter={commodityFilter}
                                    statusFilter={statusFilter}
                                    weather={currentWeather}
                                    weatherLoading={weatherLoading}
                                    fieldReports={selectedFieldReports}
                                    activeReport={activeReport}
                                    marketPrices={marketPrices}
                                    fieldDraft={fieldDraft}
                                    pinDraft={pinDraft}
                                    submitting={submitting}
                                    formError={formError}
                                    onInvalidInput={handleInvalidInput}
                                    onClose={() => setMobileDrawerExpanded(false)}
                                    onChangeView={handlePanelViewChange}
                                    onSelectField={(field) => {
                                        handleSelectField(field);
                                        setMobileDrawerExpanded(true);
                                    }}
                                    onResetFilters={handleResetFilters}
                                    onStartDrawNew={handleStartDrawNew}
                                    onStartEditField={handleStartEditField}
                                    onRequestDeleteField={() => setDeleteModalOpen(true)}
                                    onChangeDraft={setFieldDraft}
                                    onSubmitField={handleSubmitField}
                                    onStartDropPin={handleStartDropPin}
                                    onSubmitReport={handleSubmitReport}
                                    onSelectReport={(report) => {
                                        setActiveReportId(report.id);
                                        setFormError(null);
                                        setPanelView('report-detail');
                                    }}
                                    onUpdateReportStatus={handleUpdateReportStatus}
                                />
                            </motion.div>
                        )}
                    </div>
                )}
            </div>

            <dialog
                id="map-filter"
                ref={filterDialog}
                data-open={filterOpen}
                aria-labelledby="map-filter-title"
                className="map-filter-dialog bg-transparent p-0 text-charcoal"
                onCancel={(event) => {
                    event.preventDefault();
                    setFilterOpen(false);
                }}
                onClick={(event) => {
                    if (event.target === event.currentTarget) setFilterOpen(false);
                }}
            >
                <AnimatePresence onExitComplete={() => filterDialog.current?.close()}>
                    {filterOpen && (
                        <motion.div
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 8 }}
                            transition={{ duration: 0.36, ease: ORGANIC_EASE }}
                            className="flex max-h-[min(78dvh,38rem)] flex-col overflow-hidden rounded-t-2xl border border-sand bg-ivory md:rounded-2xl"
                        >
                            <div className="flex items-center justify-between px-5 pt-5 pb-3">
                                <h2 id="map-filter-title" className="font-serif text-[28px] text-[#232B14]">
                                    Filter peta
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => setFilterOpen(false)}
                                    aria-label="Tutup filter peta"
                                    autoFocus
                                    className="grid size-11 place-items-center rounded-lg text-charcoal transition-colors hover:bg-ivory-surface"
                                >
                                    <X className="h-5 w-5" />
                                </button>
                            </div>

                            <div className="px-5">
                                <div className="grid grid-cols-2 divide-x divide-[#D2C5A5] rounded-xl bg-[#ECE5D2]">
                                    <label className="flex flex-col px-3.5 py-2.5">
                                        <span className="text-xs font-medium text-charcoal/85">Komoditas</span>
                                        <select
                                            value={commodityFilter}
                                            onChange={(e) => setCommodityFilter(e.target.value)}
                                            className="mt-0.5 bg-transparent text-sm font-semibold text-[#232B14] focus:outline-none"
                                        >
                                            <option value="Semua">Semua</option>
                                            {COMMODITIES.map((c) => (
                                                <option key={c} value={c}>
                                                    {c}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    <label className="flex flex-col px-3.5 py-2.5">
                                        <span className="text-xs font-medium text-charcoal/85">Status lahan</span>
                                        <select
                                            value={statusFilter}
                                            onChange={(e) => setStatusFilter(e.target.value)}
                                            className="mt-0.5 bg-transparent text-sm font-semibold text-[#232B14] focus:outline-none"
                                        >
                                            <option value="Semua">Semua status</option>
                                            <option value="sehat">Sehat</option>
                                            <option value="waspada">Waspada</option>
                                            <option value="kritis">Kritis</option>
                                        </select>
                                    </label>
                                </div>

                                <div className="mt-6 flex items-baseline justify-between">
                                    <h3 className="text-base font-bold text-[#232B14]">Daftar lahan</h3>
                                    <span className="text-sm text-charcoal/85">{visibleFields.length} lahan</span>
                                </div>
                            </div>

                            <motion.div
                                layoutScroll
                                className="mt-2 min-h-0 flex-1 divide-y divide-[#D8C9A8] overflow-y-auto px-5"
                            >
                                {visibleFields.length === 0 && (
                                    <motion.p
                                        initial={resultInitial}
                                        animate={{ opacity: 1 }}
                                        transition={resultTransition}
                                        className="py-4 text-sm text-charcoal/85"
                                    >
                                        Belum ada lahan yang cocok.
                                    </motion.p>
                                )}
                                {visibleFields.map((field) => (
                                    <motion.button
                                        key={field.id}
                                        type="button"
                                        layout={reducedMotion ? false : 'position'}
                                        initial={resultInitial}
                                        animate={{ opacity: 1 }}
                                        transition={resultTransition}
                                        onClick={() => {
                                            handleSelectField(field);
                                            setFilterOpen(false);
                                        }}
                                        className="flex w-full items-center justify-between gap-3 py-4 text-left transition-colors hover:bg-ivory-surface"
                                    >
                                        <span className="text-[15px] font-semibold text-[#232B14]">{field.name}</span>
                                        <StatusIndicator status={field.status} className="shrink-0 font-semibold!" />
                                    </motion.button>
                                ))}
                            </motion.div>

                            <div className="flex gap-3 p-5">
                                {activeFilterCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleResetFilters}
                                        className="h-12 shrink-0 rounded-xl px-3 text-sm font-semibold text-olive-dark transition-colors hover:bg-ivory-surface"
                                    >
                                        Hapus filter
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setFilterOpen(false)}
                                    className="flex h-12 flex-1 items-center justify-center rounded-xl bg-olive text-[15px] font-semibold text-ivory transition-colors hover:bg-olive-dark"
                                >
                                    Lihat peta
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </dialog>

            {/* DELETE CONFIRMATION DIALOG */}
            <ModalShell
                isOpen={deleteModalOpen}
                onClose={() => setDeleteModalOpen(false)}
                labelledBy="delete-field-title"
                maxWidthClass="max-w-[440px]"
            >
                <h2 id="delete-field-title" className="font-serif text-[26px] text-[#232B14]">
                    Hapus lahan {selectedField?.name}?
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#5E6452]">
                    Data poligon, prakiraan cuaca, dan laporan lapangan pada petak ini akan dihapus permanen.
                </p>
                <div className="mt-6 flex items-center justify-end gap-3">
                    <button
                        type="button"
                        autoFocus
                        onClick={() => setDeleteModalOpen(false)}
                        className="h-11 rounded-lg border border-[#78795F] bg-[#EDE6D5] px-5 text-sm font-semibold text-[#232B14] hover:bg-[#E4DAC3]"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirmDeleteField}
                        disabled={submitting}
                        className="h-11 rounded-lg bg-[#C94A38] px-5 text-sm font-semibold text-[#F5EFE3] hover:brightness-95"
                    >
                        Hapus lahan
                    </button>
                </div>
            </ModalShell>
        </AppLayout>
    );
}
