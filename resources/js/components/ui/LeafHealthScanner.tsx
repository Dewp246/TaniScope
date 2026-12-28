import { Camera, Eye, ImageUp, Sparkles, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { analyzeLeafImage, createSampleLeafCanvas } from '../../lib/leafVision';
import type { LeafCvResult, LeafSamplePreset } from '../../lib/leafVision';
import type { IssueType, SeverityLevel } from '../../types/taniscope';

interface LeafHealthScannerProps {
    onApplyToReport?: (payload: { issue_type: IssueType; severity: SeverityLevel; notes: string }) => void;
    compact?: boolean;
}

const BADGE_STYLES: Record<LeafCvResult['diagnosisBadge'], { bg: string; text: string; label: string }> = {
    sehat: { bg: 'bg-[#E5EBD8]', text: 'text-[#405224]', label: 'Sehat' },
    waspada: { bg: 'bg-[#F5E4CA]', text: 'text-[#8C4914]', label: 'Waspada' },
    kritis: { bg: 'bg-[#F9E4E0]', text: 'text-[#7A3023]', label: 'Kritis' },
};

const SAMPLE_BUTTONS: Array<{ preset: LeafSamplePreset; label: string }> = [
    { preset: 'sehat', label: 'Contoh Sehat' },
    { preset: 'blas', label: 'Contoh Blas' },
    { preset: 'hawar', label: 'Contoh Hawar' },
];

export function LeafHealthScanner({ onApplyToReport, compact = false }: LeafHealthScannerProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const cameraInputRef = useRef<HTMLInputElement>(null);

    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [showOverlay, setShowOverlay] = useState(true);
    const [result, setResult] = useState<LeafCvResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);

    const handleFile = (file: File | undefined) => {
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            setError('Pilih file foto berformat JPG, PNG, atau WebP.');
            return;
        }

        setProcessing(true);
        setError(null);

        const reader = new FileReader();
        reader.onload = () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : null;
            if (!dataUrl) {
                setError('Gagal membaca file gambar.');
                setProcessing(false);
                return;
            }

            const img = new Image();
            img.onload = () => {
                try {
                    const cvResult = analyzeLeafImage(img);
                    setPreviewUrl(dataUrl);
                    setResult(cvResult);
                    setShowOverlay(true);
                } catch {
                    setError('Gagal menganalisis foto daun di browser ini.');
                } finally {
                    setProcessing(false);
                }
            };
            img.onerror = () => {
                setError('File gambar tidak dapat dimuat.');
                setProcessing(false);
            };
            img.src = dataUrl;
        };
        reader.onerror = () => {
            setError('Gagal membaca file gambar.');
            setProcessing(false);
        };
        reader.readAsDataURL(file);
    };

    const handleRunSample = (preset: LeafSamplePreset) => {
        setProcessing(true);
        setError(null);
        try {
            const sampleCanvas = createSampleLeafCanvas(preset);
            const cvResult = analyzeLeafImage(sampleCanvas);
            setPreviewUrl(sampleCanvas.toDataURL('image/png'));
            setResult(cvResult);
            setShowOverlay(true);
        } catch {
            setError('Gagal membuat gambar contoh daun.');
        } finally {
            setProcessing(false);
        }
    };

    const handleReset = () => {
        setPreviewUrl(null);
        setResult(null);
        setError(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (cameraInputRef.current) cameraInputRef.current.value = '';
    };

    const badge = result ? BADGE_STYLES[result.diagnosisBadge] : null;
    const scoreColor =
        result && result.healthScore >= 75 ? '#5C6F2B' : result && result.healthScore >= 50 ? '#DE802B' : '#C94A38';

    return (
        <div className={`rounded-xl border border-[#D8C9A8] bg-[#F8F2E7] ${compact ? 'p-3.5' : 'p-4'}`}>
            <div className="flex items-start justify-between gap-2">
                <div>
                    <p className="text-sm font-semibold text-[#232B14]">Pindai Daun Padi (CV Lokal)</p>
                    <p className="mt-0.5 text-xs text-[#5E6452]">
                        Analisis indeks hijau (ExG), klorosis, dan bercak daun langsung di HP tanpa kuota/API.
                    </p>
                </div>
                {(previewUrl || result) && (
                    <button
                        type="button"
                        onClick={handleReset}
                        aria-label="Hapus foto hasil pindai"
                        className="rounded-lg p-1.5 text-[#5E6452] transition hover:bg-[#ECE5D2] hover:text-[#232B14]"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                )}
            </div>

            {/* Hidden inputs for Camera & Gallery */}
            <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
            />

            {/* Upload / Camera CTA */}
            <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                    type="button"
                    disabled={processing}
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#5C6F2B] px-3 text-xs font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23] disabled:opacity-60"
                >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    Ambil Foto
                </button>
                <button
                    type="button"
                    disabled={processing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#8D8C78] bg-[#F5EFE3] px-3 text-xs font-semibold text-[#232B14] transition hover:bg-[#ECE5D2] disabled:opacity-60"
                >
                    <ImageUp className="h-3.5 w-3.5" aria-hidden="true" />
                    Unggah Galeri
                </button>
            </div>

            {/* Quick sample presets for demo/testing */}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {SAMPLE_BUTTONS.map((btn) => (
                    <button
                        key={btn.preset}
                        type="button"
                        disabled={processing}
                        onClick={() => handleRunSample(btn.preset)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#D8C9A8] bg-[#F5EFE3] px-2.5 py-1 text-[11px] font-medium text-[#232B14] transition hover:bg-[#ECE5D2]"
                    >
                        <Sparkles className="h-3 w-3 text-[#DE802B]" aria-hidden="true" />
                        {btn.label}
                    </button>
                ))}
            </div>

            {error && (
                <p role="alert" className="mt-3 rounded-lg bg-[#F9E4E0] px-3 py-2 text-xs font-medium text-[#7A3023]">
                    {error}
                </p>
            )}

            {processing && <p className="mt-3 text-xs font-medium text-[#5E6452]">Menganalisis piksel daun…</p>}

            {previewUrl && result && badge && (
                <div className="mt-3.5 space-y-3 border-t border-[#D8C9A8] pt-3.5">
                    {/* Original vs CV Overlay */}
                    <div className="relative overflow-hidden rounded-lg border border-[#D8C9A8] bg-[#232B14]">
                        <img
                            src={showOverlay ? result.overlayDataUrl : previewUrl}
                            alt={showOverlay ? 'Peta segmentasi penyakit daun' : 'Foto daun padi asli'}
                            className="h-44 w-full object-cover"
                        />
                        <button
                            type="button"
                            onClick={() => setShowOverlay((prev) => !prev)}
                            className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-[#232B14]/85 px-2.5 py-1 text-[11px] font-semibold text-[#F5EFE3] backdrop-blur-xs transition hover:bg-[#232B14]"
                        >
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            {showOverlay ? 'Lihat Asli' : 'Peta Deteksi CV'}
                        </button>
                    </div>

                    {/* Overlay Legend */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5E6452]">
                        <span className="inline-flex items-center gap-1">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#5C942B]" aria-hidden="true" />
                            Klorofil sehat
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#DE962B]" aria-hidden="true" />
                            Klorosis
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#C94038]" aria-hidden="true" />
                            Bercak / kering
                        </span>
                    </div>

                    {/* Diagnosis header & score */}
                    <div className="rounded-lg bg-[#F5EFE3] p-3">
                        <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-[#232B14]">{result.diagnosisTitle}</p>
                            <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.bg} ${badge.text}`}
                            >
                                {badge.label}
                            </span>
                        </div>

                        {result.isLeafDetected && (
                            <>
                                <div className="mt-2.5 flex items-center justify-between text-xs">
                                    <span className="text-[#5E6452]">Skor kesehatan daun</span>
                                    <span className="font-bold text-[#232B14] tabular-nums">
                                        {result.healthScore}/100 · Keyakinan {result.confidencePercent}%
                                    </span>
                                </div>
                                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#D8C9A8]/70">
                                    <div
                                        className="h-full rounded-full transition-all duration-300"
                                        style={{ width: `${result.healthScore}%`, backgroundColor: scoreColor }}
                                    />
                                </div>

                                {/* Pixel breakdown */}
                                <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                                    <div className="rounded-md bg-[#E5EBD8]/80 px-1.5 py-1.5">
                                        <dt className="text-[10px] text-[#5E6452]">Sehat</dt>
                                        <dd className="font-semibold text-[#232B14] tabular-nums">
                                            {result.healthyRatio}%
                                        </dd>
                                    </div>
                                    <div className="rounded-md bg-[#F5E4CA]/80 px-1.5 py-1.5">
                                        <dt className="text-[10px] text-[#5E6452]">Klorosis</dt>
                                        <dd className="font-semibold text-[#232B14] tabular-nums">
                                            {result.chlorosisRatio}%
                                        </dd>
                                    </div>
                                    <div className="rounded-md bg-[#F9E4E0]/80 px-1.5 py-1.5">
                                        <dt className="text-[10px] text-[#5E6452]">Bercak</dt>
                                        <dd className="font-semibold text-[#232B14] tabular-nums">
                                            {result.necrosisRatio}%
                                        </dd>
                                    </div>
                                </dl>
                            </>
                        )}

                        <p className="mt-2.5 text-xs leading-relaxed text-[#232B14]/90">{result.recommendation}</p>
                        <p className="mt-1.5 text-[10px] text-[#5E6452]">
                            *Skrining visual heuristik di browser (bukan diagnosis laboratorium).
                        </p>
                    </div>

                    {result.isLeafDetected && onApplyToReport && (
                        <button
                            type="button"
                            onClick={() =>
                                onApplyToReport({
                                    issue_type: result.suggestedIssueType,
                                    severity: result.suggestedSeverity,
                                    notes: result.summaryNotes,
                                })
                            }
                            className="flex h-10 w-full items-center justify-center rounded-lg bg-[#DE802B] px-3 text-xs font-semibold text-[#232B14] transition hover:brightness-95"
                        >
                            Isi ke Laporan Scouting
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
