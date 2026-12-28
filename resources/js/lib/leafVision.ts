import type { FieldStatus, IssueType, SeverityLevel } from '../types/taniscope';

export type LeafSamplePreset = 'sehat' | 'blas' | 'hawar';

export interface LeafCvResult {
    isLeafDetected: boolean;
    leafCoveragePercent: number;
    healthScore: number;
    meanExG: number;
    healthyRatio: number;
    chlorosisRatio: number;
    necrosisRatio: number;
    paleDryRatio: number;
    spotDensity: number;
    diagnosisTitle: string;
    diagnosisBadge: FieldStatus;
    confidencePercent: number;
    suggestedIssueType: IssueType;
    suggestedSeverity: SeverityLevel;
    summaryNotes: string;
    recommendation: string;
    overlayDataUrl: string;
}

type PixelClass = 0 | 1 | 2 | 3 | 4; // 0=bg, 1=healthy, 2=chlorosis, 3=necrosis, 4=paleDry

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const delta = max - min;

    let h = 0;
    if (delta > 1e-6) {
        if (max === rn) {
            h = 60 * (((gn - bn) / delta) % 6);
        } else if (max === gn) {
            h = 60 * ((bn - rn) / delta + 2);
        } else {
            h = 60 * ((rn - gn) / delta + 4);
        }
    }
    if (h < 0) h += 360;

    const s = max === 0 ? 0 : delta / max;
    return [h, s, max];
}

function classifyPixel(r: number, g: number, b: number): { kind: PixelClass; exG: number } {
    const [h, s, v] = rgbToHsv(r, g, b);
    const sum = r + g + b;
    if (sum < 40 || v < 0.1) {
        return { kind: 0, exG: 0 };
    }

    const rn = r / sum;
    const gn = g / sum;
    const bn = b / sum;
    const exG = 2 * gn - rn - bn;
    const ngrdi = (g - r) / (g + r + 1e-5);

    // Exclude clear sky/blue/magenta/purple backgrounds and neutral white/gray walls
    if (h >= 168 && h <= 330) {
        return { kind: 0, exG };
    }
    if (v > 0.88 && s < 0.16) {
        return { kind: 0, exG };
    }
    if (s < 0.14 && Math.abs(exG) < 0.06) {
        return { kind: 0, exG };
    }

    // 1. Healthy chlorophyll-rich green foliage
    if (h >= 68 && h < 168 && s >= 0.16 && exG >= 0.06) {
        return { kind: 1, exG };
    }
    if (h >= 60 && h < 168 && s >= 0.22 && ngrdi >= 0.04) {
        return { kind: 1, exG };
    }

    // 2. Chlorosis (yellowing / pale yellow-green leaf stress, hawar, tungro, N deficiency)
    if (h >= 40 && h < 68 && s >= 0.18 && v >= 0.3) {
        return { kind: 2, exG };
    }

    // 3. Necrosis / brown-rust lesions (blas, bercak coklat, stem/leaf rot)
    if ((h >= 8 && h < 42) || (h >= 0 && h < 12) || (h > 330 && h <= 360)) {
        if (s >= 0.18 && v >= 0.12 && v <= 0.72) {
            return { kind: 3, exG };
        }
        // Pale tan/bleached dry tips
        if (s >= 0.14 && v > 0.72 && v <= 0.94) {
            return { kind: 4, exG };
        }
    }

    // Pale dry yellowish-cream tissue
    if (h >= 34 && h < 64 && s >= 0.12 && s < 0.32 && v > 0.65) {
        return { kind: 4, exG };
    }

    return { kind: 0, exG };
}

function round1(value: number): number {
    return Number(value.toFixed(1));
}

export function analyzeLeafImage(source: HTMLImageElement | HTMLCanvasElement): LeafCvResult {
    const srcW = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
    const srcH = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;
    const maxDim = 320;
    const scale = Math.min(1, maxDim / Math.max(srcW || 1, srcH || 1));
    const width = Math.max(1, Math.round((srcW || 320) * scale));
    const height = Math.max(1, Math.round((srcH || 240) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
        throw new Error('Browser tidak mendukung Canvas 2D untuk analisis foto.');
    }

    ctx.drawImage(source, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    const totalPixels = width * height;
    const labels = new Uint8Array(totalPixels);

    let leafPixels = 0;
    let healthyPixels = 0;
    let chlorosisPixels = 0;
    let necrosisPixels = 0;
    let paleDryPixels = 0;
    let exGSum = 0;

    for (let i = 0; i < totalPixels; i += 1) {
        const offset = i * 4;
        const r = data[offset];
        const g = data[offset + 1];
        const b = data[offset + 2];
        const { kind, exG } = classifyPixel(r, g, b);
        labels[i] = kind;

        if (kind !== 0) {
            leafPixels += 1;
            exGSum += exG;
            if (kind === 1) healthyPixels += 1;
            else if (kind === 2) chlorosisPixels += 1;
            else if (kind === 3) necrosisPixels += 1;
            else if (kind === 4) paleDryPixels += 1;
        }
    }

    // Spatial lesion boundary density: transitions between healthy & stressed pixels
    let boundaryTransitions = 0;
    let neighborPairs = 0;
    for (let y = 0; y < height - 1; y += 1) {
        for (let x = 0; x < width - 1; x += 1) {
            const idx = y * width + x;
            const c = labels[idx];
            if (c === 0) continue;

            const right = labels[idx + 1];
            const down = labels[idx + width];
            if (right !== 0) {
                neighborPairs += 1;
                if ((c === 1 && (right === 2 || right === 3)) || ((c === 2 || c === 3) && right === 1)) {
                    boundaryTransitions += 1;
                }
            }
            if (down !== 0) {
                neighborPairs += 1;
                if ((c === 1 && (down === 2 || down === 3)) || ((c === 2 || c === 3) && down === 1)) {
                    boundaryTransitions += 1;
                }
            }
        }
    }

    // Generate segmentation overlay canvas
    const overlayCanvas = document.createElement('canvas');
    overlayCanvas.width = width;
    overlayCanvas.height = height;
    const overlayCtx = overlayCanvas.getContext('2d');
    if (overlayCtx) {
        const overlayData = overlayCtx.createImageData(width, height);
        const out = overlayData.data;
        for (let i = 0; i < totalPixels; i += 1) {
            const offset = i * 4;
            const r = data[offset];
            const g = data[offset + 1];
            const b = data[offset + 2];
            const kind = labels[i] as PixelClass;

            if (kind === 0) {
                // Dim non-leaf background
                out[offset] = Math.round(r * 0.36);
                out[offset + 1] = Math.round(g * 0.36);
                out[offset + 2] = Math.round(b * 0.36);
                out[offset + 3] = 255;
            } else if (kind === 1) {
                // Healthy olive green tint
                out[offset] = Math.round(r * 0.45 + 92 * 0.55);
                out[offset + 1] = Math.round(g * 0.45 + 148 * 0.55);
                out[offset + 2] = Math.round(b * 0.45 + 43 * 0.55);
                out[offset + 3] = 255;
            } else if (kind === 2) {
                // Chlorosis harvest orange tint
                out[offset] = Math.round(r * 0.35 + 222 * 0.65);
                out[offset + 1] = Math.round(g * 0.35 + 150 * 0.65);
                out[offset + 2] = Math.round(b * 0.35 + 43 * 0.65);
                out[offset + 3] = 255;
            } else {
                // Necrosis / dry lesion terracotta red tint
                out[offset] = Math.round(r * 0.25 + 201 * 0.75);
                out[offset + 1] = Math.round(g * 0.25 + 64 * 0.75);
                out[offset + 2] = Math.round(b * 0.25 + 56 * 0.75);
                out[offset + 3] = 255;
            }
        }
        overlayCtx.putImageData(overlayData, 0, 0);
    }

    const overlayDataUrl = overlayCanvas.toDataURL('image/png');
    const leafCoveragePercent = round1((leafPixels / totalPixels) * 100);
    const isLeafDetected = leafCoveragePercent >= 8;

    if (!isLeafDetected) {
        return {
            isLeafDetected: false,
            leafCoveragePercent,
            healthScore: 0,
            meanExG: 0,
            healthyRatio: 0,
            chlorosisRatio: 0,
            necrosisRatio: 0,
            paleDryRatio: 0,
            spotDensity: 0,
            diagnosisTitle: 'Objek daun belum terdeteksi jelas',
            diagnosisBadge: 'waspada',
            confidencePercent: 30,
            suggestedIssueType: 'penyakit',
            suggestedSeverity: 'rendah',
            summaryNotes: 'Foto belum menampilkan permukaan daun padi yang cukup jelas untuk dianalisis otomatis.',
            recommendation:
                'Ambil ulang foto lebih dekat (15–30 cm) di cahaya terang dengan latar belakang polos dan fokus pada helaian daun.',
            overlayDataUrl,
        };
    }

    const healthyRatio = round1((healthyPixels / leafPixels) * 100);
    const chlorosisRatio = round1((chlorosisPixels / leafPixels) * 100);
    const necrosisRatio = round1((necrosisPixels / leafPixels) * 100);
    const paleDryRatio = round1((paleDryPixels / leafPixels) * 100);
    const meanExG = Number((exGSum / leafPixels).toFixed(3));
    const spotDensity = neighborPairs > 0 ? round1(Math.min(100, (boundaryTransitions / neighborPairs) * 320)) : 0;

    // Weighted chlorophyll health score (0-100)
    const rawScore = 100 - chlorosisRatio * 0.72 - necrosisRatio * 1.35 - paleDryRatio * 0.9 - spotDensity * 0.14;
    const healthScore = Math.round(clamp(rawScore, 0, 100));

    let diagnosisTitle = 'Daun padi relatif sehat';
    let diagnosisBadge: FieldStatus = 'sehat';
    let suggestedIssueType: IssueType = 'penyakit';
    let suggestedSeverity: SeverityLevel = 'rendah';
    let recommendation =
        'Lanjutkan pemupukan berimbang dan pengairan berselang (intermittent). Lakukan pemantauan rutin mingguan.';

    if (necrosisRatio >= 14 || (necrosisRatio >= 8 && spotDensity >= 18)) {
        diagnosisTitle = 'Indikasi kuat Blas / Bercak Coklat';
        diagnosisBadge = necrosisRatio >= 22 || healthScore < 50 ? 'kritis' : 'waspada';
        suggestedIssueType = 'penyakit';
        suggestedSeverity = diagnosisBadge === 'kritis' ? 'tinggi' : 'sedang';
        recommendation =
            'Pisahkan/pangkas daun bergejala berat, kurangi kelembapan berlebih & dosis nitrogen, lalu konsultasikan penggunaan fungisida anjuran penyuluh (mis. trikisiklazol/azoksistrobin).';
    } else if (chlorosisRatio >= 24 && necrosisRatio < 12) {
        diagnosisTitle = 'Indikasi Klorosis / Hawar Daun / Defisiensi N';
        diagnosisBadge = chlorosisRatio >= 40 || healthScore < 55 ? 'kritis' : 'waspada';
        suggestedIssueType = chlorosisRatio >= 38 ? 'penyakit' : 'kekeringan';
        suggestedSeverity = diagnosisBadge === 'kritis' ? 'tinggi' : 'sedang';
        recommendation =
            'Cek warna daun dengan Bagan Warna Daun (BWD) dan periksa serangan wereng/tungro. Jika kuning merata tanpa vektor, lakukan pemupukan urea susulan sesuai dosis.';
    } else if (paleDryRatio >= 20) {
        diagnosisTitle = 'Indikasi Daun Mengering / Stres Air';
        diagnosisBadge = paleDryRatio >= 32 ? 'kritis' : 'waspada';
        suggestedIssueType = 'kekeringan';
        suggestedSeverity = paleDryRatio >= 32 ? 'tinggi' : 'sedang';
        recommendation =
            'Segera jadwalkan irigasi bertahap untuk menjaga kelembapan tanah dan periksa kemungkinan hawar daun bakteri di ujung helaian.';
    } else if (chlorosisRatio >= 10 || necrosisRatio >= 4 || healthScore < 80) {
        diagnosisTitle = 'Gejala awal stres ringan pada daun';
        diagnosisBadge = 'waspada';
        suggestedIssueType = necrosisRatio >= 4 ? 'penyakit' : 'hama';
        suggestedSeverity = 'rendah';
        recommendation =
            'Pantau perkembangan bercak dalam 3–5 hari ke depan. Cek bagian bawah daun dari keberadaan wereng atau ulat dan jaga drainase sawah.';
    }

    const coverageFactor = clamp((leafCoveragePercent - 8) / 42, 0, 1);
    const signalStrength = clamp(
        diagnosisBadge === 'sehat' ? healthyRatio / 100 : (chlorosisRatio + necrosisRatio + paleDryRatio) / 55,
        0.2,
        1,
    );
    const confidencePercent = Math.round(clamp(54 + coverageFactor * 22 + signalStrength * 18, 55, 92));

    const summaryNotes =
        `[Scan CV Daun: ${diagnosisTitle} | Skor ${healthScore}/100] ` +
        `Sehat ${healthyRatio}%, klorosis ${chlorosisRatio}%, bercak/nekrosis ${necrosisRatio}%, kering ${paleDryRatio}% ` +
        `(indeks ExG ${meanExG}, keyakinan heuristik ${confidencePercent}%).`;

    return {
        isLeafDetected: true,
        leafCoveragePercent,
        healthScore,
        meanExG,
        healthyRatio,
        chlorosisRatio,
        necrosisRatio,
        paleDryRatio,
        spotDensity,
        diagnosisTitle,
        diagnosisBadge,
        confidencePercent,
        suggestedIssueType,
        suggestedSeverity,
        summaryNotes,
        recommendation,
        overlayDataUrl,
    };
}

export function createSampleLeafCanvas(preset: LeafSamplePreset): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 220;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    // Neutral light warm background (segmented cleanly as background)
    ctx.fillStyle = '#EAE5D9';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw rice leaf blade shape
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(20, 165);
    ctx.quadraticCurveTo(130, 52, 300, 54);
    ctx.quadraticCurveTo(215, 138, 28, 185);
    ctx.closePath();

    const grad = ctx.createLinearGradient(20, 175, 295, 55);
    if (preset === 'sehat') {
        grad.addColorStop(0, '#3D6E25');
        grad.addColorStop(0.5, '#558B2F');
        grad.addColorStop(1, '#689F38');
    } else if (preset === 'blas') {
        grad.addColorStop(0, '#497328');
        grad.addColorStop(0.6, '#5D8731');
        grad.addColorStop(1, '#6E9339');
    } else {
        grad.addColorStop(0, '#5A7D2A');
        grad.addColorStop(0.35, '#9E9F2E');
        grad.addColorStop(0.75, '#C9A931');
        grad.addColorStop(1, '#C99B3B');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Clip lesions/veins to the leaf blade
    ctx.clip();

    // Midrib vein
    ctx.strokeStyle = preset === 'hawar' ? '#D6C96A' : '#8EB558';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(20, 174);
    ctx.quadraticCurveTo(155, 96, 302, 54);
    ctx.stroke();

    // Subtle parallel leaf veins
    ctx.lineWidth = 1;
    ctx.strokeStyle = preset === 'hawar' ? 'rgba(218, 200, 92, 0.45)' : 'rgba(142, 181, 88, 0.42)';
    for (let offset = -24; offset <= 24; offset += 8) {
        if (offset === 0) continue;
        ctx.beginPath();
        ctx.moveTo(20, 174 + offset * 0.6);
        ctx.quadraticCurveTo(155, 96 + offset, 302, 54 + offset * 0.35);
        ctx.stroke();
    }

    if (preset === 'blas') {
        // Diamond-shaped brown blast lesions with yellow halo
        const lesions = [
            { x: 96, y: 122, rx: 19, ry: 9, rot: -0.36 },
            { x: 142, y: 98, rx: 24, ry: 11, rot: -0.28 },
            { x: 186, y: 84, rx: 21, ry: 10, rot: -0.2 },
            { x: 226, y: 74, rx: 18, ry: 8, rot: -0.15 },
            { x: 124, y: 138, rx: 15, ry: 7, rot: -0.32 },
            { x: 168, y: 116, rx: 17, ry: 8, rot: -0.25 },
            { x: 256, y: 66, rx: 16, ry: 7, rot: -0.1 },
        ];
        for (const l of lesions) {
            ctx.save();
            ctx.translate(l.x, l.y);
            ctx.rotate(l.rot);
            // Yellow chlorotic halo
            ctx.fillStyle = '#C99B2E';
            ctx.beginPath();
            ctx.ellipse(0, 0, l.rx + 4, l.ry + 3, 0, 0, Math.PI * 2);
            ctx.fill();
            // Dark brown necrotic lesion core
            ctx.fillStyle = '#6E361E';
            ctx.beginPath();
            ctx.ellipse(0, 0, l.rx, l.ry, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#8F4C2B';
            ctx.beginPath();
            ctx.ellipse(0, 0, l.rx * 0.45, l.ry * 0.45, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    if (preset === 'hawar') {
        // Wavy dry brown margins along tip
        ctx.fillStyle = '#9E622A';
        ctx.beginPath();
        ctx.moveTo(222, 46);
        ctx.quadraticCurveTo(258, 72, 305, 50);
        ctx.lineTo(305, 96);
        ctx.lineTo(228, 92);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#D1B234';
        ctx.beginPath();
        ctx.ellipse(150, 96, 56, 20, -0.26, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
    return canvas;
}
