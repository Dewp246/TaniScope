import { useEffect, useId, useRef, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { CHART_REVEAL, CHART_VIEWPORT, ORGANIC_EASE } from '../ui/MotionPrimitives';
import { formatDayShort } from '../../lib/formatters';
import { CountUpValue } from './CountUpValue';

interface RainfallPoint {
    date: string;
    precipitation_mm: number;
}

export function RainfallForecastChart({ series }: { series: RainfallPoint[] }) {
    const plotRef = useRef<HTMLDivElement>(null);
    const plotVisible = useInView(plotRef, CHART_VIEWPORT);
    const reducedMotion = useReducedMotion();
    const chartData = series.map((item) => ({
        day: formatDayShort(item.date),
        date: item.date,
        mm: item.precipitation_mm,
    }));

    const peakPoint = chartData.reduce(
        (best, cur) => (cur.mm > best.mm ? cur : best),
        chartData[0] ?? { day: '', date: '', mm: 0 },
    );

    return (
        <div className="rounded-xl border border-[#D8C9A8]/70 bg-[#F5EFE3] p-6">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <div>
                    <h2 className="text-[20px] font-semibold tracking-[-0.01em] text-[#232B14]">Prakiraan hujan</h2>
                    <p className="mt-0.5 text-xs font-medium text-muted-olive">25–31 Des · mm</p>
                </div>
                {peakPoint.mm > 0 && (
                    <div className="flex items-start gap-2">
                        <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-harvest-deep" />
                        <div>
                            <p className="text-xs font-medium text-charcoal/85">Puncak hujan</p>
                            <p className="mt-0.5 text-sm font-semibold text-[#713D1F] tabular-nums">
                                {peakPoint.day} · {peakPoint.mm} mm
                            </p>
                        </div>
                    </div>
                )}
            </div>

            <div ref={plotRef} className="relative h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 18, right: 14, left: -18, bottom: 0 }}>
                        <defs>
                            <linearGradient id="rainFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#5C6F2B" stopOpacity={0.22} />
                                <stop offset="100%" stopColor="#5C6F2B" stopOpacity={0.02} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="#DED4BD" strokeDasharray="0" />
                        <XAxis
                            dataKey="day"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#5E6452', fontSize: 12 }}
                            dy={6}
                        />
                        <YAxis
                            domain={[0, 55]}
                            ticks={[0, 10, 20, 30, 40, 50]}
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#5E6452', fontSize: 12 }}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: '#F5EFE3',
                                borderColor: '#D8C9A8',
                                borderRadius: '10px',
                                color: '#232B14',
                                fontSize: '13px',
                            }}
                            formatter={(value) => [
                                `${typeof value === 'number' || typeof value === 'string' ? value : 0} mm`,
                                'Curah hujan',
                            ]}
                            labelFormatter={(label) =>
                                `Hari ${typeof label === 'string' || typeof label === 'number' ? label : ''}`
                            }
                        />
                        {(plotVisible || reducedMotion) && (
                            <Area
                                type="monotone"
                                dataKey="mm"
                                stroke="#5C6F2B"
                                strokeWidth={2.25}
                                fill="url(#rainFill)"
                                dot={{ r: 3.5, fill: '#F5EFE3', stroke: '#5C6F2B', strokeWidth: 2 }}
                                activeDot={{ r: 5, fill: '#A6541A', stroke: '#F5EFE3', strokeWidth: 2 }}
                                isAnimationActive={!reducedMotion}
                                animationBegin={120}
                                animationDuration={1400}
                                animationEasing="ease-in-out"
                            />
                        )}
                        {peakPoint.mm > 0 && (
                            <ReferenceDot
                                x={peakPoint.day}
                                y={peakPoint.mm}
                                r={5}
                                fill="#A6541A"
                                stroke="#F5EFE3"
                                strokeWidth={2}
                            />
                        )}
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}

export function FieldStatusDistributionCard({
    totalFields,
    healthyCount,
    warningCount,
    criticalCount,
}: {
    totalFields: number;
    healthyCount: number;
    warningCount: number;
    criticalCount: number;
}) {
    const titleId = useId();
    const chartRef = useRef<HTMLDivElement>(null);
    const chartVisible = useInView(chartRef, CHART_VIEWPORT);
    const reducedMotion = useReducedMotion();
    const [chartWidth, setChartWidth] = useState(0);
    const attentionCount = warningCount + criticalCount;
    const items = [
        { label: 'Sehat', count: healthyCount, color: '#5C6F2B', ink: '#405224', labelWidth: 48 },
        { label: 'Waspada', count: warningCount, color: '#AE6026', ink: '#693C1B', labelWidth: 56 },
        { label: 'Kritis', count: criticalCount, color: '#C94A38', ink: '#7A3023', labelWidth: 48 },
    ].filter(({ count }) => count > 0);

    useEffect(() => {
        const chart = chartRef.current;
        if (!chart) return;

        const observer = new ResizeObserver(([entry]) => setChartWidth(entry.contentRect.width));
        observer.observe(chart);
        return () => observer.disconnect();
    }, []);

    const plotWidth = chartWidth || 256;
    const labelGap = 6;
    let remainingWidth = items.reduce((width, item) => width + item.labelWidth + labelGap, 0);
    let nextLabelLeft = 0;
    let countBefore = 0;
    const segments = items.map((item) => {
        const midpoint = ((countBefore + item.count / 2) / totalFields) * plotWidth;
        countBefore += item.count;
        remainingWidth -= item.labelWidth + labelGap;
        // Reserve space for the labels on the right when segments are narrow.
        const rightLimit = plotWidth - item.labelWidth - remainingWidth;
        const left = Math.max(nextLabelLeft, Math.min(midpoint - item.labelWidth / 2, rightLimit));
        nextLabelLeft = left + item.labelWidth + labelGap;
        return { ...item, left: (left / plotWidth) * 100 };
    });

    return (
        <section
            aria-labelledby={titleId}
            className="flex h-full flex-col rounded-xl border border-sand/70 bg-ivory p-5 sm:p-6"
        >
            <h2 id={titleId} className="text-[20px] font-semibold tracking-[-0.01em] text-charcoal">
                Status lahan
            </h2>
            <div aria-live="polite" aria-atomic="true" className="flex flex-1 flex-col">
                <div className="mt-3 flex items-baseline gap-3">
                    <span className="text-[42px] leading-none font-bold tracking-tight text-olive-dark tabular-nums">
                        <CountUpValue value={totalFields} />
                    </span>
                    <span className="text-sm text-charcoal/85">lahan dipantau</span>
                </div>

                <div ref={chartRef} className="mt-7">
                    {segments.length === 0 ? (
                        <p className="text-sm text-charcoal/85">Belum ada lahan yang sesuai dengan filter.</p>
                    ) : (
                        <>
                            <motion.div
                                aria-hidden="true"
                                initial={false}
                                animate={{ scaleX: chartVisible || reducedMotion ? 1 : 0 }}
                                transition={reducedMotion ? { duration: 0 } : CHART_REVEAL}
                                className="flex h-4 origin-left gap-0.5 overflow-hidden rounded-full motion-reduce:transform-none!"
                            >
                                {segments.map(({ label, count, color }) => (
                                    <motion.span
                                        key={label}
                                        layout
                                        transition={{ duration: reducedMotion ? 0 : 0.55, ease: ORGANIC_EASE }}
                                        className="min-w-0 basis-0"
                                        style={{ flexGrow: count, backgroundColor: color }}
                                    />
                                ))}
                            </motion.div>
                            <dl className="mt-3 grid grid-cols-1">
                                {segments.map(({ label, count, ink, labelWidth, left }) => (
                                    <motion.div
                                        key={label}
                                        layout="position"
                                        transition={{ duration: reducedMotion ? 0 : 0.55, ease: ORGANIC_EASE }}
                                        className="col-start-1 row-start-1 text-center"
                                        style={{
                                            width: labelWidth,
                                            marginLeft: `${left}%`,
                                            color: ink,
                                        }}
                                    >
                                        <dt className="text-[13px] font-semibold">{label}</dt>
                                        <dd className="mt-0.5 flex flex-wrap items-baseline justify-center gap-x-1 text-xs text-charcoal/85">
                                            <strong
                                                className="text-lg leading-none tabular-nums"
                                                style={{ color: ink }}
                                            >
                                                <CountUpValue value={count} />
                                            </strong>
                                            <span>lahan</span>
                                        </dd>
                                    </motion.div>
                                ))}
                            </dl>
                        </>
                    )}
                </div>
                {totalFields > 0 && (
                    <div className="mt-auto pt-5">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-ivory-soft/65 px-3.5 py-3">
                            <div>
                                <p className="text-sm font-semibold text-charcoal">Perlu perhatian</p>
                                <p className="mt-0.5 text-xs text-charcoal/85">Lahan waspada dan kritis</p>
                            </div>
                            <p className="text-sm text-charcoal/85">
                                <strong className="text-lg font-semibold text-olive-dark tabular-nums">
                                    <CountUpValue value={attentionCount} />
                                </strong>{' '}
                                lahan
                            </p>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
