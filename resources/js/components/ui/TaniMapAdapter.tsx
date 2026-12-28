import type { ComponentType } from 'react';
import { motion } from 'motion/react';
import { Crosshair, MapPin, Minus, Plus, Shapes } from 'lucide-react';
import type { FieldItem, MarketPriceItem, TaniMapProps } from '../../types/taniscope';

// Automatically resolves teammate Dewangga's <TaniMap /> once committed to resources/js/components/map/TaniMap.tsx
const mapModules = import.meta.glob<{ default?: ComponentType<TaniMapProps>; TaniMap?: ComponentType<TaniMapProps> }>(
    '../map/TaniMap.{tsx,ts,jsx,js}',
    { eager: true },
);

function resolveTeammateTaniMap(): ComponentType<TaniMapProps> | null {
    for (const mod of Object.values(mapModules)) {
        if (mod.default) return mod.default;
        if (mod.TaniMap) return mod.TaniMap;
    }
    return null;
}

const TeammateTaniMap = resolveTeammateTaniMap();

interface TaniMapAdapterProps extends TaniMapProps {
    marketPrices?: MarketPriceItem[];
    selectedRegion?: string;
    onSelectRegion?: (region: string) => void;
    interactionMode?: 'browse' | 'draw' | 'pin';
    heightClass?: string;
}

const STATUS_DOT_COLOR: Record<FieldItem['status'], string> = {
    sehat: '#5C6F2B',
    waspada: '#DE802B',
    kritis: '#C94A38',
};

const STOCK_DOT_COLOR: Record<MarketPriceItem['stock_status'], string> = {
    surplus: '#5C6F2B',
    aman: '#C2CF9B',
    defisit: '#E18A6C',
};

export function TaniMapAdapter({
    fields,
    scoutingReports = [],
    mode,
    selectedFieldId,
    onSelectField,
    onCreateField,
    onDropPin,
    marketPrices = [],
    selectedRegion,
    onSelectRegion,
    interactionMode = 'browse',
    heightClass = 'h-full min-h-[424px]',
}: TaniMapAdapterProps) {
    if (TeammateTaniMap) {
        return (
            <TeammateTaniMap
                fields={fields}
                scoutingReports={scoutingReports}
                mode={mode}
                selectedFieldId={selectedFieldId}
                onSelectField={onSelectField}
                onCreateField={onCreateField}
                onDropPin={onDropPin}
            />
        );
    }

    const activeField = fields.find((f) => String(f.id) === String(selectedFieldId)) ?? fields[0] ?? null;

    // Region summary badges for public home map preview
    const regionItems = ['Losarang, Indramayu', 'Lohbener, Indramayu', 'Jatibarang, Indramayu'].map((reg) => {
        const match = marketPrices.find((m) => m.region === reg);
        return {
            region: reg,
            shortName: reg.split(',')[0],
            stock_status: match?.stock_status ?? 'aman',
        };
    });

    const handleSimulatePolygon = () => {
        if (!onCreateField) return;
        onCreateField({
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
            area_ha: 0.53,
            centroid_lat: -6.38183,
            centroid_lng: 108.28762,
        });
    };

    const handleSimulatePin = () => {
        if (!onDropPin || !activeField) return;
        onDropPin({
            field_id: activeField.id,
            lat: Number((activeField.centroid_lat + 0.00012).toFixed(5)),
            lng: Number((activeField.centroid_lng - 0.00008).toFixed(5)),
        });
    };

    return (
        <div
            className={`relative w-full overflow-hidden bg-[#2C3A22] select-none ${heightClass}`}
            aria-label="Area integrasi peta WebGIS TaniMap"
        >
            {/* Satellite textured background simulation matching FigCraft */}
            <div
                className="absolute inset-0 bg-cover bg-center opacity-80"
                style={{
                    backgroundImage:
                        'radial-gradient(circle at 38% 42%, rgba(92, 111, 43, 0.35), rgba(35, 43, 20, 0.72)), repeating-linear-gradient(12deg, rgba(114, 134, 65, 0.22) 0px, rgba(114, 134, 65, 0.22) 34px, rgba(57, 74, 34, 0.24) 34px, rgba(57, 74, 34, 0.24) 68px), repeating-linear-gradient(102deg, rgba(216, 201, 168, 0.14) 0px, rgba(216, 201, 168, 0.14) 2px, transparent 2px, transparent 58px)',
                }}
            />

            {/* Subtle illustrative parcel grid SVG */}
            <svg
                viewBox="0 0 800 500"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-75"
                preserveAspectRatio="xMidYMid slice"
            >
                <path
                    d="M60 120 L250 95 L310 220 L140 260 Z"
                    fill="rgba(92,111,43,0.16)"
                    stroke="#F5EFE3"
                    strokeOpacity="0.45"
                    strokeWidth="2"
                />
                <path
                    d="M250 95 L490 70 L535 230 L310 220 Z"
                    fill="rgba(92,111,43,0.22)"
                    stroke="#F5EFE3"
                    strokeOpacity="0.7"
                    strokeWidth="2.5"
                />
                <path
                    d="M310 220 L535 230 L560 390 L290 410 Z"
                    fill={
                        activeField?.status === 'kritis'
                            ? 'rgba(201,74,56,0.24)'
                            : activeField?.status === 'waspada'
                              ? 'rgba(222,128,43,0.24)'
                              : 'rgba(92,111,43,0.28)'
                    }
                    stroke="#F5EFE3"
                    strokeWidth="3"
                />
                <path
                    d="M535 230 L740 190 L765 370 L560 390 Z"
                    fill="rgba(222,128,43,0.18)"
                    stroke="#F5EFE3"
                    strokeOpacity="0.5"
                    strokeWidth="2"
                    strokeDasharray="8 5"
                />
            </svg>

            {/* Integration contract badge */}
            <div className="pointer-events-none absolute top-3 right-3 z-10 rounded-lg border border-[#D8C9A8]/60 bg-[#232B14]/85 px-2.5 py-1 text-[11px] font-medium text-[#F5EFE3]">
                Integrasi &lt;TaniMap /&gt; · Menunggu komponen WebGIS Dewangga
            </div>

            {mode === 'public' ? (
                <div className="relative z-10 flex h-full min-h-[424px] flex-col justify-between p-5">
                    <div className="flex flex-wrap items-center gap-3 pt-10">
                        {regionItems.map((item) => {
                            const isSelected = selectedRegion === item.region;
                            const label =
                                item.stock_status === 'surplus'
                                    ? 'Surplus'
                                    : item.stock_status === 'defisit'
                                      ? 'Defisit'
                                      : 'Aman';
                            return (
                                <motion.button
                                    key={item.region}
                                    type="button"
                                    whileHover={{ y: -1 }}
                                    whileTap={{ scale: 0.98 }}
                                    onClick={() => onSelectRegion?.(item.region)}
                                    className={`inline-flex items-center gap-2.5 rounded-lg px-3.5 py-2 text-sm font-medium shadow-md transition-colors ${
                                        isSelected
                                            ? 'bg-[#F5EFE3] text-[#232B14] ring-2 ring-[#5C6F2B]'
                                            : 'bg-[#23311F]/95 text-[#F5EFE3] hover:bg-[#23311F]'
                                    }`}
                                >
                                    <span
                                        className="h-3 w-3 rounded-full"
                                        style={{
                                            backgroundColor: isSelected
                                                ? '#5C6F2B'
                                                : STOCK_DOT_COLOR[item.stock_status],
                                        }}
                                    />
                                    <span>
                                        {item.shortName} · {label}
                                    </span>
                                </motion.button>
                            );
                        })}
                    </div>

                    <div className="flex items-end justify-between">
                        <div className="flex flex-wrap gap-2">
                            {fields.slice(0, 4).map((field) => (
                                <button
                                    key={field.id}
                                    type="button"
                                    onClick={() => onSelectField?.(field)}
                                    className="rounded-md bg-[#F5EFE3]/90 px-2.5 py-1 text-xs font-medium text-[#232B14] transition hover:bg-[#F5EFE3]"
                                >
                                    {field.name} ({field.area_ha.toFixed(2).replace('.', ',')} ha)
                                </button>
                            ))}
                        </div>
                        <span className="rounded bg-[#232B14]/90 px-2.5 py-1 text-xs text-[#F5EFE3]">
                            Esri · Citra ilustrasi
                        </span>
                    </div>
                </div>
            ) : (
                <div className="relative z-10 flex h-full min-h-[520px] flex-col justify-between p-6">
                    {/* Center polygon / marker preview stage */}
                    <div className="flex flex-1 flex-col items-center justify-center gap-4 pt-16">
                        {activeField && (
                            <motion.div
                                key={activeField.id}
                                initial={{ opacity: 0, scale: 0.94 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ duration: 0.22 }}
                                className="flex flex-col items-center"
                            >
                                <div className="flex items-center gap-2 rounded-lg bg-[#F5EFE3] px-4 py-2 text-sm font-semibold text-[#232B14] shadow-lg">
                                    <span
                                        className="h-3 w-3 rounded-full"
                                        style={{ backgroundColor: STATUS_DOT_COLOR[activeField.status] }}
                                    />
                                    <span>{activeField.name}</span>
                                </div>
                                <div
                                    className="mt-2 h-3.5 w-3.5 rounded-full border-2 border-[#F5EFE3]"
                                    style={{ backgroundColor: STATUS_DOT_COLOR[activeField.status] }}
                                />
                            </motion.div>
                        )}

                        {/* Interactive field chips so user can test onSelectField without Leaflet */}
                        <div className="flex max-w-xl flex-wrap items-center justify-center gap-2">
                            {fields.slice(0, 6).map((field) => {
                                const isActive = activeField && String(activeField.id) === String(field.id);
                                return (
                                    <button
                                        key={field.id}
                                        type="button"
                                        onClick={() => onSelectField?.(field)}
                                        className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium shadow-sm transition ${
                                            isActive
                                                ? 'bg-[#5C6F2B] text-[#F5EFE3]'
                                                : 'bg-[#F5EFE3]/95 text-[#232B14] hover:bg-[#F5EFE3]'
                                        }`}
                                    >
                                        <span
                                            className="h-2.5 w-2.5 rounded-full"
                                            style={{
                                                backgroundColor: isActive ? '#F5EFE3' : STATUS_DOT_COLOR[field.status],
                                            }}
                                        />
                                        {field.name}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Interactive callback testers for draw & pin modes */}
                        {interactionMode === 'draw' && onCreateField && (
                            <button
                                type="button"
                                onClick={handleSimulatePolygon}
                                className="inline-flex items-center gap-2 rounded-lg border border-[#232B14]/30 bg-[#DE802B] px-4 py-2.5 text-sm font-semibold text-[#232B14] shadow-md transition hover:brightness-95"
                            >
                                <Shapes className="h-4 w-4" aria-hidden="true" />
                                Simulasikan Selesai Gambar Poligon (0,53 ha)
                            </button>
                        )}

                        {interactionMode === 'pin' && onDropPin && activeField && (
                            <button
                                type="button"
                                onClick={handleSimulatePin}
                                className="inline-flex items-center gap-2 rounded-lg border border-[#F5EFE3] bg-[#C94A38] px-4 py-2.5 text-sm font-semibold text-[#F5EFE3] shadow-md transition hover:brightness-95"
                            >
                                <MapPin className="h-4 w-4" aria-hidden="true" />
                                Letakkan Pin Scouting di {activeField.name}
                            </button>
                        )}

                        {scoutingReports.length > 0 && (
                            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#F5EFE3]/90">
                                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{scoutingReports.length} pin laporan scouting aktif pada peta</span>
                            </div>
                        )}
                    </div>

                    {/* Bottom controls preview (Zoom left, attribution right) */}
                    <div className="flex items-end justify-between">
                        <div className="hidden overflow-hidden rounded-lg bg-[#F5EFE3] shadow-md sm:flex sm:flex-col">
                            <button
                                type="button"
                                aria-label="Perbesar peta"
                                className="flex h-11 w-11 items-center justify-center text-[#232B14] hover:bg-[#ECE5D2]"
                            >
                                <Plus className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <div className="mx-1.5 h-px bg-[#D8C9A8]" />
                            <button
                                type="button"
                                aria-label="Perkecil peta"
                                className="flex h-11 w-11 items-center justify-center text-[#232B14] hover:bg-[#ECE5D2]"
                            >
                                <Minus className="h-4 w-4" aria-hidden="true" />
                            </button>
                        </div>
                        <span className="ml-auto rounded bg-[#232B14]/90 px-2.5 py-1 text-xs text-[#F5EFE3]">
                            Esri · Citra ilustrasi
                        </span>
                    </div>
                </div>
            )}
        </div>
    );
}
