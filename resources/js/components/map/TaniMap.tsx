import 'leaflet/dist/leaflet.css';

import area from '@turf/area';
import centroid from '@turf/centroid';
import type { Feature, Polygon, Position } from 'geojson';
import L from 'leaflet';
import { Crosshair, Layers, LocateFixed, MapPin, Maximize2, Minus, Plus, Shapes, Undo2, X } from 'lucide-react';
import { Component, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { FieldItem, FieldStatus, ScoutingReportItem, SeverityLevel, TaniMapProps } from '../../types/taniscope';

type BasemapType = 'satellite' | 'osm';

const DEFAULT_CENTER: L.LatLngExpression = [-6.327, 108.32];
const DEFAULT_ZOOM = 12;

const FIELD_COLORS: Record<FieldStatus, string> = {
    sehat: '#5C6F2B',
    waspada: '#DE802B',
    kritis: '#C94A38',
};

const SEVERITY_COLORS: Record<SeverityLevel, string> = {
    rendah: '#5C6F2B',
    sedang: '#DE802B',
    tinggi: '#C94A38',
};

const ISSUE_LABELS: Record<ScoutingReportItem['issue_type'], string> = {
    hama: 'Hama',
    genangan: 'Genangan',
    kekeringan: 'Kekeringan',
    penyakit: 'Penyakit',
};

const SEVERITY_LABELS: Record<SeverityLevel, string> = {
    rendah: 'Rendah',
    sedang: 'Sedang',
    tinggi: 'Tinggi',
};

const STATUS_LABELS: Record<ScoutingReportItem['status'], string> = {
    open: 'Terbuka',
    ditindaklanjuti: 'Ditindaklanjuti',
    selesai: 'Selesai',
};

const TILE_CONFIG: Record<
    BasemapType,
    { url: string; options: L.TileLayerOptions; label: string; shortLabel: string }
> = {
    satellite: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        options: {
            maxZoom: 19,
            maxNativeZoom: 18,
            attribution: 'Esri World Imagery',
        },
        label: 'Satelit Esri',
        shortLabel: 'Satelit',
    },
    osm: {
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        options: {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap',
        },
        label: 'Peta Ringan (OSM)',
        shortLabel: 'OSM',
    },
};

function round5(value: number): number {
    return Number(value.toFixed(5));
}

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatAreaId(areaHa: number): string {
    return areaHa.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function extractPolygon(geojson: Polygon | Feature): Polygon | null {
    if (geojson.type === 'Polygon') {
        return geojson;
    }
    if (geojson.type === 'Feature' && geojson.geometry && geojson.geometry.type === 'Polygon') {
        return geojson.geometry;
    }
    return null;
}

function normalizeRing(coords: Position[]): Position[] {
    const rounded = coords.map(([lng, lat]): Position => [round5(lng), round5(lat)]);
    if (rounded.length === 0) return rounded;

    const first = rounded[0];
    const last = rounded[rounded.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
        rounded.push([first[0], first[1]]);
    }
    return rounded;
}

function prefersReducedMotion(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function findTargetFieldId(
    fields: FieldItem[],
    selectedFieldId: number | string | null | undefined,
    lat: number,
    lng: number,
): number | string | null {
    if (selectedFieldId !== null && selectedFieldId !== undefined) {
        const selected = fields.find((f) => String(f.id) === String(selectedFieldId));
        if (selected) return selected.id;
    }
    if (fields.length === 0) return null;

    let nearest = fields[0];
    let bestDistSq = (nearest.centroid_lat - lat) ** 2 + (nearest.centroid_lng - lng) ** 2;
    for (let i = 1; i < fields.length; i += 1) {
        const f = fields[i];
        const distSq = (f.centroid_lat - lat) ** 2 + (f.centroid_lng - lng) ** 2;
        if (distSq < bestDistSq) {
            bestDistSq = distSq;
            nearest = f;
        }
    }
    return nearest.id;
}

function createScoutingIcon(severity: SeverityLevel): L.DivIcon {
    const color = SEVERITY_COLORS[severity];
    return L.divIcon({
        className: 'taniscope-scouting-pin',
        html: `<span style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:${color};border:2.5px solid #F5EFE3;box-shadow:0 2px 6px rgba(35,43,20,0.45);"><span style="width:7px;height:7px;border-radius:9999px;background:#F5EFE3;"></span></span>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        popupAnchor: [0, -12],
    });
}

function createDraftPinIcon(): L.DivIcon {
    return L.divIcon({
        className: 'taniscope-draft-pin',
        html: '<span style="display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9999px;background:#C94A38;border:3px solid #F5EFE3;box-shadow:0 0 0 4px rgba(201,74,56,0.32),0 3px 8px rgba(35,43,20,0.5);"><span style="width:7px;height:7px;border-radius:9999px;background:#F5EFE3;"></span></span>',
        iconSize: [26, 26],
        iconAnchor: [13, 13],
    });
}

function createGpsIcon(): L.DivIcon {
    return L.divIcon({
        className: 'taniscope-gps-dot',
        html: '<span style="display:block;width:16px;height:16px;border-radius:9999px;background:#2563EB;border:3px solid #F5EFE3;box-shadow:0 0 0 5px rgba(37,99,235,0.28),0 2px 6px rgba(35,43,20,0.4);"></span>',
        iconSize: [16, 16],
        iconAnchor: [8, 8],
    });
}

function localizeDrawTooltips(): void {
    const drawWithLocal = L as unknown as {
        drawLocal?: {
            draw?: {
                handlers?: {
                    polygon?: {
                        tooltip?: {
                            start?: string;
                            cont?: string;
                            end?: string;
                        };
                    };
                    polyline?: {
                        error?: string;
                    };
                };
            };
        };
    };

    const polygonTooltip = drawWithLocal.drawLocal?.draw?.handlers?.polygon?.tooltip;
    if (polygonTooltip) {
        polygonTooltip.start = 'Klik peta untuk titik sudut pertama.';
        polygonTooltip.cont = 'Klik peta untuk lanjutkan batas lahan.';
        polygonTooltip.end = 'Klik titik awal untuk menutup poligon.';
    }
    const polyline = drawWithLocal.drawLocal?.draw?.handlers?.polyline;
    if (polyline) {
        polyline.error = '<strong>Peringatan:</strong> Garis batas tidak boleh berpotongan.';
    }
}

const STATUS_LEGEND: Array<{ status: FieldStatus; label: string; color: string }> = [
    { status: 'sehat', label: 'Sehat', color: FIELD_COLORS.sehat },
    { status: 'waspada', label: 'Waspada', color: FIELD_COLORS.waspada },
    { status: 'kritis', label: 'Kritis', color: FIELD_COLORS.kritis },
];

interface ErrorBoundaryProps {
    mode: TaniMapProps['mode'];
    children: ReactNode;
}

interface ErrorBoundaryState {
    hasError: boolean;
}

class TaniMapErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
    state: ErrorBoundaryState = { hasError: false };

    static getDerivedStateFromError(): ErrorBoundaryState {
        return { hasError: true };
    }

    private handleRetry = () => {
        this.setState({ hasError: false });
    };

    render() {
        if (this.state.hasError) {
            const heightClass = this.props.mode === 'public' ? 'h-[310px] md:h-[424px]' : 'h-full min-h-[420px]';
            return (
                <div
                    role="alert"
                    className={`flex w-full flex-col items-center justify-center gap-3 rounded-xl border border-[#D8C9A8] bg-[#F5EFE3] p-6 text-center text-[#232B14] ${heightClass}`}
                >
                    <p className="text-sm font-semibold">Peta gagal dimuat di perangkat ini.</p>
                    <p className="max-w-xs text-xs text-[#5E6452]">
                        Periksa koneksi internet Anda lalu coba muat ulang tampilan peta.
                    </p>
                    <button
                        type="button"
                        onClick={this.handleRetry}
                        className="rounded-lg bg-[#5C6F2B] px-4 py-2 text-xs font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23]"
                    >
                        Muat ulang peta
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}

function TaniMapCanvas({
    fields,
    scoutingReports = [],
    mode,
    selectedFieldId,
    onSelectField,
    onCreateField,
    onDropPin,
}: TaniMapProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<L.Map | null>(null);
    const tileLayerRef = useRef<L.TileLayer | null>(null);
    const fieldsLayerRef = useRef<L.LayerGroup | null>(null);
    const scoutingLayerRef = useRef<L.LayerGroup | null>(null);
    const draftLayerRef = useRef<L.LayerGroup | null>(null);
    const gpsLayerRef = useRef<L.LayerGroup | null>(null);
    const fieldBoundsMapRef = useRef<Map<string, L.LatLngBounds>>(new Map());
    const drawHandlerRef = useRef<L.Draw.Polygon | null>(null);
    const hasAutoFittedRef = useRef(false);
    const lastFocusedFieldIdRef = useRef<string | null>(null);
    const previousFieldCountRef = useRef(fields.length);

    const [basemap, setBasemap] = useState<BasemapType>('satellite');
    const [drawReady, setDrawReady] = useState(false);
    const [isDrawing, setIsDrawing] = useState(false);
    const [isPinMode, setIsPinMode] = useState(false);
    const [isLocating, setIsLocating] = useState(false);
    const [notice, setNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

    const canEdit = mode === 'petani' || mode === 'admin';
    const canDraw = canEdit && Boolean(onCreateField);
    const canDropPin = canEdit && Boolean(onDropPin);

    const stateRef = useRef({
        fields,
        selectedFieldId,
        onSelectField,
        onCreateField,
        onDropPin,
        isPinMode,
    });
    stateRef.current = {
        fields,
        selectedFieldId,
        onSelectField,
        onCreateField,
        onDropPin,
        isPinMode,
    };

    const showNotice = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
        setNotice({ tone, text });
    }, []);

    // Clear temporary draft layers when a new field is persisted to the list
    useEffect(() => {
        if (fields.length > previousFieldCountRef.current) {
            draftLayerRef.current?.clearLayers();
        }
        previousFieldCountRef.current = fields.length;
    }, [fields.length]);

    // Initialize Leaflet map once
    useEffect(() => {
        const container = containerRef.current;
        if (!container || mapRef.current) return;

        const map = L.map(container, {
            center: DEFAULT_CENTER,
            zoom: DEFAULT_ZOOM,
            maxZoom: 19,
            zoomControl: false,
            preferCanvas: true,
        });

        const initialTile = TILE_CONFIG.satellite;
        const tileLayer = L.tileLayer(initialTile.url, initialTile.options).addTo(map);

        const fieldsLayer = L.layerGroup().addTo(map);
        const scoutingLayer = L.layerGroup().addTo(map);
        const draftLayer = L.layerGroup().addTo(map);
        const gpsLayer = L.layerGroup().addTo(map);

        mapRef.current = map;
        tileLayerRef.current = tileLayer;
        fieldsLayerRef.current = fieldsLayer;
        scoutingLayerRef.current = scoutingLayer;
        draftLayerRef.current = draftLayer;
        gpsLayerRef.current = gpsLayer;

        const handleMapClick = (event: L.LeafletMouseEvent) => {
            const {
                isPinMode: activePin,
                onDropPin: dropPin,
                fields: currentFields,
                selectedFieldId: currentId,
            } = stateRef.current;
            if (!activePin || !dropPin) return;

            const lat = round5(event.latlng.lat);
            const lng = round5(event.latlng.lng);
            const targetId = findTargetFieldId(currentFields, currentId, lat, lng);
            if (targetId === null) {
                showNotice('Belum ada petak lahan untuk ditandai laporan scouting.', 'error');
                setIsPinMode(false);
                return;
            }

            draftLayer.clearLayers();
            L.marker([lat, lng], { icon: createDraftPinIcon(), interactive: false }).addTo(draftLayer);
            dropPin({ field_id: targetId, lat, lng });
            setIsPinMode(false);
            showNotice('Pin scouting ditempatkan. Lengkapi catatan di panel samping.');
        };

        map.on('click', handleMapClick);

        const resizeObserver = new ResizeObserver(() => {
            map.invalidateSize({ animate: false });
        });
        resizeObserver.observe(container);

        return () => {
            resizeObserver.disconnect();
            map.off('click', handleMapClick);
            if (drawHandlerRef.current) {
                drawHandlerRef.current.disable();
                drawHandlerRef.current = null;
            }
            map.remove();
            mapRef.current = null;
            tileLayerRef.current = null;
            fieldsLayerRef.current = null;
            scoutingLayerRef.current = null;
            draftLayerRef.current = null;
            gpsLayerRef.current = null;
            hasAutoFittedRef.current = false;
            lastFocusedFieldIdRef.current = null;
        };
    }, [showNotice]);

    // Switch basemap layer cleanly
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        const cfg = TILE_CONFIG[basemap];
        if (tileLayerRef.current) {
            map.removeLayer(tileLayerRef.current);
        }
        tileLayerRef.current = L.tileLayer(cfg.url, cfg.options).addTo(map);
        tileLayerRef.current.bringToBack();
    }, [basemap]);

    // Dynamically load leaflet-draw only in interactive modes after exposing global L
    useEffect(() => {
        if (!canDraw) {
            if (drawHandlerRef.current) {
                drawHandlerRef.current.disable();
                drawHandlerRef.current = null;
            }
            setIsDrawing(false);
            setDrawReady(false);
            return;
        }

        const map = mapRef.current;
        if (!map) return;

        let cancelled = false;
        let onCreated: ((event: L.LeafletEvent) => void) | null = null;
        let onDrawStop: (() => void) | null = null;

        const initDraw = async () => {
            (window as unknown as { L: typeof L }).L = L;
            await Promise.all([import('leaflet-draw'), import('leaflet-draw/dist/leaflet.draw.css')]);
            if (cancelled || mapRef.current !== map) return;

            localizeDrawTooltips();

            const handler = new L.Draw.Polygon(map as L.DrawMap, {
                allowIntersection: false,
                showArea: false,
                showLength: false,
                shapeOptions: {
                    color: '#DE802B',
                    fillColor: '#DE802B',
                    fillOpacity: 0.28,
                    weight: 3,
                },
            });
            drawHandlerRef.current = handler;

            onCreated = (event: L.LeafletEvent) => {
                const createdEvent = event as L.DrawEvents.Created;
                const layer = createdEvent.layer;
                if (!(layer instanceof L.Polygon)) return;

                const feature = layer.toGeoJSON() as Feature<Polygon>;
                const outerRing = feature.geometry.coordinates[0];
                if (!outerRing || outerRing.length < 4) {
                    showNotice('Poligon minimal memiliki 3 titik sudut.', 'error');
                    return;
                }

                const normalizedRing = normalizeRing(outerRing);
                const roundedPolygon: Polygon = {
                    type: 'Polygon',
                    coordinates: [normalizedRing],
                };

                const areaM2 = area(roundedPolygon);
                const areaHa = Math.max(0.01, Number((areaM2 / 10_000).toFixed(2)));
                const centerPoint = centroid(roundedPolygon);
                const [centroidLng, centroidLat] = centerPoint.geometry.coordinates;

                const draftLayer = draftLayerRef.current;
                if (draftLayer) {
                    draftLayer.clearLayers();
                    L.geoJSON(roundedPolygon, {
                        style: {
                            color: '#F5EFE3',
                            fillColor: '#DE802B',
                            fillOpacity: 0.34,
                            weight: 3,
                            dashArray: '6 5',
                        },
                        interactive: false,
                    }).addTo(draftLayer);
                }

                stateRef.current.onCreateField?.({
                    geojson: roundedPolygon,
                    area_ha: areaHa,
                    centroid_lat: round5(centroidLat),
                    centroid_lng: round5(centroidLng),
                });

                showNotice(`Poligon selesai (${formatAreaId(areaHa)} ha). Simpan detail di panel samping.`);
            };

            onDrawStop = () => {
                setIsDrawing(false);
            };

            map.on(L.Draw.Event.CREATED, onCreated);
            map.on(L.Draw.Event.DRAWSTOP, onDrawStop);
            setDrawReady(true);
        };

        void initDraw();

        return () => {
            cancelled = true;
            if (onCreated) map.off(L.Draw.Event.CREATED, onCreated);
            if (onDrawStop) map.off(L.Draw.Event.DRAWSTOP, onDrawStop);
            if (drawHandlerRef.current) {
                drawHandlerRef.current.disable();
                drawHandlerRef.current = null;
            }
            setIsDrawing(false);
            setDrawReady(false);
        };
    }, [canDraw, showNotice]);

    // Update cursor when pin placement mode toggles
    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        container.style.cursor = isPinMode ? 'crosshair' : '';
    }, [isPinMode]);

    // Render field polygons
    useEffect(() => {
        const map = mapRef.current;
        const fieldsLayer = fieldsLayerRef.current;
        if (!map || !fieldsLayer) return;

        fieldsLayer.clearLayers();
        const boundsMap = new Map<string, L.LatLngBounds>();
        const combinedBounds = L.latLngBounds([]);

        for (const field of fields) {
            const polygon = extractPolygon(field.geojson);
            if (!polygon) continue;

            const fieldKey = String(field.id);
            const isSelected =
                selectedFieldId !== null && selectedFieldId !== undefined && String(selectedFieldId) === fieldKey;
            const statusColor = FIELD_COLORS[field.status];

            const geoLayer = L.geoJSON(polygon, {
                style: () => ({
                    color: isSelected ? '#F5EFE3' : statusColor,
                    fillColor: statusColor,
                    fillOpacity: isSelected ? 0.42 : 0.26,
                    weight: isSelected ? 3.5 : 2,
                }),
            });

            geoLayer.bindTooltip(
                `<div style="font-size:12px;line-height:1.35;color:#232B14;">
                    <strong>${escapeHtml(field.name)}</strong><br/>
                    <span>${escapeHtml(field.commodity)} &middot; ${formatAreaId(field.area_ha)} ha</span>
                </div>`,
                {
                    sticky: true,
                    direction: 'top',
                    opacity: 0.96,
                },
            );

            geoLayer.on('click', (event: L.LeafletMouseEvent) => {
                L.DomEvent.stopPropagation(event);
                const { isPinMode: activePin, onDropPin: dropPin, onSelectField: selectField } = stateRef.current;
                if (activePin && dropPin) {
                    const lat = round5(event.latlng.lat);
                    const lng = round5(event.latlng.lng);
                    draftLayerRef.current?.clearLayers();
                    if (draftLayerRef.current) {
                        L.marker([lat, lng], { icon: createDraftPinIcon(), interactive: false }).addTo(
                            draftLayerRef.current,
                        );
                    }
                    dropPin({ field_id: field.id, lat, lng });
                    setIsPinMode(false);
                    showNotice(`Pin scouting ditempatkan pada ${field.name}.`);
                    return;
                }
                draftLayerRef.current?.clearLayers();
                selectField?.(field);
            });

            geoLayer.addTo(fieldsLayer);

            const layerBounds = geoLayer.getBounds();
            if (layerBounds.isValid()) {
                boundsMap.set(fieldKey, layerBounds);
                combinedBounds.extend(layerBounds);
            }
        }

        fieldBoundsMapRef.current = boundsMap;

        if (!hasAutoFittedRef.current && combinedBounds.isValid()) {
            map.fitBounds(combinedBounds, {
                padding: [36, 36],
                maxZoom: 16,
                animate: false,
            });
            hasAutoFittedRef.current = true;
        }
    }, [fields, selectedFieldId, showNotice]);

    // Smoothly focus selected field when selectedFieldId changes
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        if (selectedFieldId === null || selectedFieldId === undefined) {
            lastFocusedFieldIdRef.current = null;
            return;
        }

        const key = String(selectedFieldId);
        if (lastFocusedFieldIdRef.current === key) return;

        const targetBounds = fieldBoundsMapRef.current.get(key);
        if (!targetBounds || !targetBounds.isValid()) return;

        lastFocusedFieldIdRef.current = key;
        map.fitBounds(targetBounds, {
            padding: [64, 64],
            maxZoom: 17,
            animate: !prefersReducedMotion(),
            duration: 0.45,
        });
    }, [selectedFieldId, fields]);

    // Render scouting report markers
    useEffect(() => {
        const scoutingLayer = scoutingLayerRef.current;
        if (!scoutingLayer) return;

        scoutingLayer.clearLayers();
        for (const report of scoutingReports) {
            if (!Number.isFinite(report.lat) || !Number.isFinite(report.lng)) continue;

            const marker = L.marker([report.lat, report.lng], {
                icon: createScoutingIcon(report.severity),
                title: `${ISSUE_LABELS[report.issue_type]} (${SEVERITY_LABELS[report.severity]})`,
            });

            const noteText = report.notes ? escapeHtml(report.notes) : 'Tidak ada catatan tambahan.';
            marker.bindPopup(
                `<div style="min-width:180px;font-size:12px;line-height:1.45;color:#232B14;">
                    <strong style="font-size:13px;">${escapeHtml(ISSUE_LABELS[report.issue_type])} &middot; ${escapeHtml(SEVERITY_LABELS[report.severity])}</strong><br/>
                    <span style="color:#5E6452;">Status: ${escapeHtml(STATUS_LABELS[report.status])}</span>
                    <p style="margin:6px 0 0;">${noteText}</p>
                </div>`,
            );

            marker.addTo(scoutingLayer);
        }
    }, [scoutingReports]);

    const handleToggleBasemap = () => {
        setBasemap((prev) => (prev === 'satellite' ? 'osm' : 'satellite'));
    };

    const handleZoomIn = () => {
        mapRef.current?.zoomIn();
    };

    const handleZoomOut = () => {
        mapRef.current?.zoomOut();
    };

    const handleFitAllFields = () => {
        const map = mapRef.current;
        if (!map || fieldBoundsMapRef.current.size === 0) return;

        const combined = L.latLngBounds([]);
        fieldBoundsMapRef.current.forEach((bounds) => {
            if (bounds.isValid()) combined.extend(bounds);
        });
        if (!combined.isValid()) return;

        lastFocusedFieldIdRef.current = null;
        map.fitBounds(combined, {
            padding: [36, 36],
            maxZoom: 16,
            animate: !prefersReducedMotion(),
            duration: 0.45,
        });
    };

    const handleToggleDraw = () => {
        const handler = drawHandlerRef.current;
        if (!handler) return;

        if (isDrawing) {
            handler.disable();
            setIsDrawing(false);
            setNotice(null);
            return;
        }

        setIsPinMode(false);
        draftLayerRef.current?.clearLayers();
        handler.enable();
        setIsDrawing(true);
        showNotice('Mode gambar aktif: klik minimal 3 titik sudut sawah, lalu klik titik pertama untuk menutup.');
    };

    const handleUndoVertex = () => {
        drawHandlerRef.current?.deleteLastVertex();
    };

    const handleTogglePin = () => {
        if (isPinMode) {
            setIsPinMode(false);
            setNotice(null);
            return;
        }

        if (fields.length === 0) {
            showNotice('Tambahkan petak lahan terlebih dahulu sebelum menaruh pin scouting.', 'error');
            return;
        }

        if (isDrawing && drawHandlerRef.current) {
            drawHandlerRef.current.disable();
            setIsDrawing(false);
        }
        setIsPinMode(true);
        showNotice('Mode pin aktif: klik lokasi masalah di atas petak sawah.');
    };

    const handleLocateMe = () => {
        if (!navigator.geolocation) {
            showNotice('Perangkat atau browser ini tidak mendukung GPS.', 'error');
            return;
        }

        setIsLocating(true);
        setNotice(null);

        navigator.geolocation.getCurrentPosition(
            (position) => {
                setIsLocating(false);
                const map = mapRef.current;
                const gpsLayer = gpsLayerRef.current;
                if (!map || !gpsLayer) return;

                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                const accuracy = Math.min(Math.max(position.coords.accuracy || 25, 10), 250);

                gpsLayer.clearLayers();
                L.circle([lat, lng], {
                    radius: accuracy,
                    color: '#2563EB',
                    fillColor: '#2563EB',
                    fillOpacity: 0.14,
                    weight: 1.5,
                    interactive: false,
                }).addTo(gpsLayer);
                L.marker([lat, lng], {
                    icon: createGpsIcon(),
                    interactive: false,
                }).addTo(gpsLayer);

                map.flyTo([lat, lng], 16, {
                    animate: !prefersReducedMotion(),
                    duration: 0.7,
                });
                showNotice('Lokasi GPS Anda ditemukan.');
            },
            (error) => {
                setIsLocating(false);
                if (error.code === error.PERMISSION_DENIED) {
                    showNotice('Izin lokasi ditolak. Aktifkan izin GPS pada browser Anda.', 'error');
                } else {
                    showNotice('Tidak dapat mengambil lokasi GPS saat ini.', 'error');
                }
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 60000,
            },
        );
    };

    const stopPropagation = (event: React.MouseEvent<HTMLDivElement>) => {
        event.stopPropagation();
    };

    const nextBasemap: BasemapType = basemap === 'satellite' ? 'osm' : 'satellite';
    const rootHeightClass = mode === 'public' ? 'h-[310px] md:h-[424px]' : 'h-full min-h-[420px]';

    return (
        <div
            className={`relative z-0 isolate w-full overflow-hidden bg-[#2C3A22] ${rootHeightClass}`}
            aria-label="Peta WebGIS TaniScope"
        >
            <div ref={containerRef} className="h-full w-full" />

            {/* Top-right internal controls stack (kept clear of Map.tsx filter top-left & legend/CTA bottom) */}
            <div
                className="pointer-events-auto absolute top-3 right-3 z-[1000] flex flex-col items-end gap-2 md:top-4 md:right-4"
                onClick={stopPropagation}
                onDoubleClick={stopPropagation}
                onMouseDown={stopPropagation}
            >
                {/* Basemap toggle */}
                <button
                    type="button"
                    onClick={handleToggleBasemap}
                    title={`Ganti ke ${TILE_CONFIG[nextBasemap].label}`}
                    aria-label={`Ganti peta ke ${TILE_CONFIG[nextBasemap].label}`}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#D8C9A8] bg-[#F5EFE3]/95 px-3 text-xs font-semibold text-[#232B14] shadow-md backdrop-blur-xs transition hover:bg-[#F5EFE3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C6F2B]"
                >
                    <Layers className="h-4 w-4 text-[#5C6F2B]" aria-hidden="true" />
                    <span>{TILE_CONFIG[basemap].shortLabel}</span>
                </button>

                {/* Zoom controls */}
                <div className="flex flex-col overflow-hidden rounded-lg border border-[#D8C9A8] bg-[#F5EFE3]/95 shadow-md backdrop-blur-xs">
                    <button
                        type="button"
                        onClick={handleZoomIn}
                        title="Perbesar peta"
                        aria-label="Perbesar peta"
                        className="flex h-9 w-9 items-center justify-center text-[#232B14] transition hover:bg-[#ECE5D2]"
                    >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <div className="mx-1.5 h-px bg-[#D8C9A8]" />
                    <button
                        type="button"
                        onClick={handleZoomOut}
                        title="Perkecil peta"
                        aria-label="Perkecil peta"
                        className="flex h-9 w-9 items-center justify-center text-[#232B14] transition hover:bg-[#ECE5D2]"
                    >
                        <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <div className="mx-1.5 h-px bg-[#D8C9A8]" />
                    <button
                        type="button"
                        onClick={handleFitAllFields}
                        disabled={fields.length === 0}
                        title="Tampilkan semua petak"
                        aria-label="Tampilkan semua petak"
                        className="flex h-9 w-9 items-center justify-center text-[#232B14] transition hover:bg-[#ECE5D2] disabled:opacity-45"
                    >
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                </div>

                {/* GPS Lokasi Saya */}
                <button
                    type="button"
                    onClick={handleLocateMe}
                    disabled={isLocating}
                    title="Lokasi Saya (GPS)"
                    aria-label="Lokasi Saya (GPS)"
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#D8C9A8] bg-[#F5EFE3]/95 text-[#232B14] shadow-md backdrop-blur-xs transition hover:bg-[#ECE5D2] disabled:opacity-60"
                >
                    {isLocating ? (
                        <Crosshair className="h-4 w-4 animate-spin text-[#5C6F2B]" aria-hidden="true" />
                    ) : (
                        <LocateFixed className="h-4 w-4 text-[#5C6F2B]" aria-hidden="true" />
                    )}
                </button>

                {/* Interactive tools for petani / admin */}
                {(canDraw || canDropPin) && (
                    <div className="flex flex-col overflow-hidden rounded-lg border border-[#D8C9A8] bg-[#F5EFE3]/95 shadow-md backdrop-blur-xs">
                        {canDraw && (
                            <button
                                type="button"
                                onClick={handleToggleDraw}
                                disabled={!drawReady}
                                title={isDrawing ? 'Batal gambar poligon' : 'Gambar poligon lahan'}
                                aria-label={isDrawing ? 'Batal gambar poligon' : 'Gambar poligon lahan'}
                                className={`flex h-9 w-9 items-center justify-center transition disabled:opacity-50 ${
                                    isDrawing ? 'bg-[#DE802B] text-[#232B14]' : 'text-[#232B14] hover:bg-[#ECE5D2]'
                                }`}
                            >
                                {isDrawing ? (
                                    <X className="h-4 w-4" aria-hidden="true" />
                                ) : (
                                    <Shapes className="h-4 w-4 text-[#5C6F2B]" aria-hidden="true" />
                                )}
                            </button>
                        )}
                        {canDraw && isDrawing && (
                            <>
                                <div className="mx-1.5 h-px bg-[#D8C9A8]" />
                                <button
                                    type="button"
                                    onClick={handleUndoVertex}
                                    title="Hapus titik terakhir"
                                    aria-label="Hapus titik terakhir"
                                    className="flex h-9 w-9 items-center justify-center text-[#232B14] transition hover:bg-[#ECE5D2]"
                                >
                                    <Undo2 className="h-4 w-4 text-[#5E6452]" aria-hidden="true" />
                                </button>
                            </>
                        )}
                        {canDraw && canDropPin && <div className="mx-1.5 h-px bg-[#D8C9A8]" />}
                        {canDropPin && (
                            <button
                                type="button"
                                onClick={handleTogglePin}
                                title={isPinMode ? 'Batal mode pin scouting' : 'Letakkan pin scouting'}
                                aria-label={isPinMode ? 'Batal mode pin scouting' : 'Letakkan pin scouting'}
                                className={`flex h-9 w-9 items-center justify-center transition ${
                                    isPinMode ? 'bg-[#C94A38] text-[#F5EFE3]' : 'text-[#232B14] hover:bg-[#ECE5D2]'
                                }`}
                            >
                                {isPinMode ? (
                                    <X className="h-4 w-4" aria-hidden="true" />
                                ) : (
                                    <MapPin className="h-4 w-4 text-[#C94A38]" aria-hidden="true" />
                                )}
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* Compact status legend on public Home map (Map.tsx already renders its own legend) */}
            {mode === 'public' && !notice && (
                <div
                    onClick={stopPropagation}
                    onMouseDown={stopPropagation}
                    className="pointer-events-auto absolute bottom-3 left-3 z-[1000] inline-flex items-center gap-3 rounded-lg border border-[#D8C9A8] bg-[#F5EFE3]/95 px-3 py-1.5 text-[11px] font-semibold text-[#232B14] shadow-md backdrop-blur-xs"
                >
                    {STATUS_LEGEND.map((item) => (
                        <span key={item.status} className="inline-flex items-center gap-1.5">
                            <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: item.color }}
                                aria-hidden="true"
                            />
                            {item.label}
                        </span>
                    ))}
                </div>
            )}

            {/* Compact notice banner for draw/pin mode and GPS feedback */}
            {notice && (
                <div
                    role={notice.tone === 'error' ? 'alert' : 'status'}
                    onClick={stopPropagation}
                    onMouseDown={stopPropagation}
                    className={`pointer-events-auto absolute bottom-3 left-3 z-[1000] flex max-w-[min(360px,calc(100%-5.5rem))] items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium shadow-md md:bottom-4 md:left-4 ${
                        notice.tone === 'error'
                            ? 'border-[#C94A38]/40 bg-[#C94A38] text-[#F5EFE3]'
                            : 'border-[#D8C9A8] bg-[#F5EFE3]/95 text-[#232B14]'
                    }`}
                >
                    <span>{notice.text}</span>
                    <button
                        type="button"
                        onClick={() => setNotice(null)}
                        aria-label="Tutup pesan peta"
                        className="ml-auto shrink-0 rounded p-0.5 opacity-80 transition hover:opacity-100"
                    >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                </div>
            )}
        </div>
    );
}

export function TaniMap(props: TaniMapProps) {
    return (
        <TaniMapErrorBoundary mode={props.mode}>
            <TaniMapCanvas {...props} />
        </TaniMapErrorBoundary>
    );
}

export default TaniMap;
