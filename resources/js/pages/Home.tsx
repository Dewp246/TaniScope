import { useMemo, useRef, useState } from 'react';
import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowRight, ChevronDown, MapPin } from 'lucide-react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react';
import heroImage from '../assets/foto-hero-ilustrasi.png';
import { BrandLogo } from '../components/ui/BrandLogo';
import {
    CHART_REVEAL,
    CHART_VIEWPORT,
    FadeRise,
    MenuToggleIcon,
    ORGANIC_EASE,
    ScrollReveal,
    TaniMotionProvider,
    useFilterTransition,
} from '../components/ui/MotionPrimitives';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { TaniMapAdapter } from '../components/ui/TaniMapAdapter';
import { COMMODITIES, REGIONS, SAMPLE_FIELDS, SAMPLE_MARKET_PRICES } from '../data/sampleData';
import { getDemoFields, getDemoPrices } from '../lib/demoSession';
import { formatDateTimeWib, formatNumberId, formatRupiahPerKg } from '../lib/formatters';
import type { Commodity, FieldItem, MarketPriceItem, UserInfo } from '../types/taniscope';

interface HomeProps {
    fields?: FieldItem[];
    market_prices?: MarketPriceItem[];
    auth?: {
        user: UserInfo | null;
    };
}

function PriceBars({ row, scale }: { row: MarketPriceItem; scale: number }) {
    const [activePrice, setActivePrice] = useState<string | null>(null);
    const chartRef = useRef<HTMLDivElement>(null);
    const chartVisible = useInView(chartRef, CHART_VIEWPORT);
    const reducedMotion = useReducedMotion();
    const prices = [
        { label: 'Petani', amount: row.avg_farmer_price, color: 'bg-olive' },
        { label: 'Pasar', amount: row.market_price, color: 'bg-harvest-deep' },
    ];

    return (
        <div ref={chartRef}>
            {prices.map(({ label, amount, color }) => {
                if (amount <= 0) return null;
                const detail = `${label} · ${row.commodity} · ${formatRupiahPerKg(amount)}`;

                return (
                    <div key={label} className="relative">
                        <button
                            type="button"
                            aria-label={detail}
                            aria-pressed={activePrice === label}
                            onClick={() => setActivePrice((current) => (current === label ? null : label))}
                            onBlur={() => setActivePrice(null)}
                            className="price-bar flex min-h-11 w-full cursor-pointer items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-dark md:min-h-4"
                        >
                            <motion.span
                                aria-hidden="true"
                                initial={false}
                                animate={{ scaleX: chartVisible || reducedMotion ? 1 : 0 }}
                                transition={
                                    reducedMotion
                                        ? { duration: 0 }
                                        : { ...CHART_REVEAL, delay: label === 'Pasar' ? 0.24 : CHART_REVEAL.delay }
                                }
                                className={`h-[9px] origin-left rounded-full ${color}`}
                                style={{ width: `${(amount / scale) * 100}%` }}
                            />
                        </button>
                        <span aria-hidden="true" className="price-bar-hint">
                            {detail}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

export default function Home({ fields: propFields, market_prices: propPrices }: HomeProps) {
    const pageProps = usePage<{ auth?: { user: UserInfo | null } }>().props;
    const isUsingSampleData = !propFields || !propPrices;

    const fields = useMemo(
        () => (propFields && propFields.length > 0 ? propFields : getDemoFields() || SAMPLE_FIELDS),
        [propFields],
    );
    const marketPrices = useMemo(
        () => (propPrices && propPrices.length > 0 ? propPrices : getDemoPrices() || SAMPLE_MARKET_PRICES),
        [propPrices],
    );

    const availableRegions = useMemo(() => {
        const set = new Set<string>(REGIONS);
        marketPrices.forEach((p) => set.add(p.region));
        return Array.from(set);
    }, [marketPrices]);

    const [selectedRegion, setSelectedRegion] = useState<string>(availableRegions[0] ?? 'Lohbener, Indramayu');
    const [selectedCommodity, setSelectedCommodity] = useState<Commodity>('Padi');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const summaryTransition = useFilterTransition<HTMLDivElement>(`${selectedRegion}:${selectedCommodity}`);
    const tableTransition = useFilterTransition<HTMLTableSectionElement>(selectedRegion);
    const cardsTransition = useFilterTransition<HTMLDivElement>(selectedRegion);

    const shortRegion = selectedRegion.split(',')[0].trim();

    const activeRegionPrices = useMemo(
        () => marketPrices.filter((item) => item.region === selectedRegion),
        [marketPrices, selectedRegion],
    );

    const selectedPriceRow = activeRegionPrices.find((price) => price.commodity === selectedCommodity);
    const farmerPrice = selectedPriceRow?.avg_farmer_price ?? 0;
    const marketPrice = selectedPriceRow?.market_price ?? 0;
    const priceGap = farmerPrice > 0 && marketPrice > 0 ? marketPrice - farmerPrice : null;

    const neighboringRegions = useMemo(() => {
        return availableRegions
            .filter((r) => r !== selectedRegion)
            .map((region) => {
                const match = marketPrices.find(
                    (price) => price.region === region && price.commodity === selectedCommodity,
                );
                return {
                    region,
                    shortName: region.split(',')[0].trim(),
                    stock_status: match?.stock_status,
                };
            });
    }, [availableRegions, marketPrices, selectedCommodity, selectedRegion]);

    const tableRows = useMemo(() => {
        return COMMODITIES.map((commodity) => {
            const match = activeRegionPrices.find((p) => p.commodity === commodity);
            return (
                match ?? {
                    id: `fallback-${commodity}`,
                    commodity,
                    region: selectedRegion,
                    avg_farmer_price: 0,
                    market_price: 0,
                    het_price: 0,
                    stock_status: 'aman' as const,
                    updated_by: null,
                    recorded_at: '2026-12-25T08:00:00+07:00',
                }
            );
        });
    }, [activeRegionPrices, selectedRegion]);

    const maxPriceScale = useMemo(() => {
        const highest = Math.max(
            50000,
            ...tableRows.map((r) => Math.max(r.avg_farmer_price, r.market_price, r.het_price || 0)),
        );
        return Math.ceil(highest / 10000) * 10000;
    }, [tableRows]);

    const user = pageProps.auth?.user ?? null;

    return (
        <TaniMotionProvider>
            <Head title="TaniScope — Dari sawah ke pasar" />

            <div className="min-h-screen bg-[#F5EFE3] text-[#232B14]">
                {/* HERO SECTION */}
                <section className="relative isolate flex min-h-svh flex-col overflow-hidden bg-[#101B0E] motion-reduce:[&_*]:transform-none!">
                    <motion.img
                        src={heroImage}
                        alt="Hamparan sawah di Indramayu saat pagi hari"
                        initial={{ opacity: 0.45, scale: 1.025 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.75, ease: ORGANIC_EASE }}
                        className="absolute inset-0 h-full w-full object-cover object-center"
                    />

                    {/* Subtle directional vignette for legibility over photo */}
                    <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-r from-[#101B0E]/75 via-[#101B0E]/42 to-[#101B0E]/15"
                    />
                    <div
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#101B0E]/65 to-transparent"
                    />

                    {/* Transparent Navbar over Hero */}
                    <header className="relative z-20 mx-auto flex h-16 w-full max-w-[1440px] shrink-0 items-center justify-between px-4 md:h-20 md:px-20">
                        <FadeRise className="flex items-center" y={-6}>
                            <Link
                                href="/"
                                className="inline-flex items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ivory"
                                aria-label="Beranda TaniScope"
                            >
                                <BrandLogo variant="dark" />
                            </Link>
                        </FadeRise>

                        <motion.nav
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.38, delay: 0.08, ease: ORGANIC_EASE }}
                            className="hidden items-center gap-8 md:flex"
                            aria-label="Navigasi publik"
                        >
                            <a
                                href="#stok-wilayah"
                                className="hero-photo-text-shadow text-[15px] font-medium text-[#F5EFE3]/95 transition-colors hover:text-[#D8C9A8]"
                            >
                                Stok wilayah
                            </a>
                            <a
                                href="#harga-pangan"
                                className="hero-photo-text-shadow text-[15px] font-medium text-[#F5EFE3]/95 transition-colors hover:text-[#D8C9A8]"
                            >
                                Harga pangan
                            </a>
                            <Link
                                href={user ? '/map' : '/login'}
                                className="hero-photo-text-shadow inline-flex min-h-11 items-center text-[15px] font-semibold text-ivory transition-colors hover:text-sand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ivory"
                            >
                                {user ? 'Buka Peta Lahan' : 'Coba demo'}
                            </Link>
                        </motion.nav>

                        <motion.button
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.38, delay: 0.08, ease: ORGANIC_EASE }}
                            type="button"
                            onClick={() => setMobileMenuOpen((v) => !v)}
                            className="flex h-11 w-11 items-center justify-center rounded-lg text-[#F5EFE3] hover:bg-[#F5EFE3]/15 md:hidden"
                            aria-label={mobileMenuOpen ? 'Tutup menu' : 'Buka menu'}
                            aria-controls={mobileMenuOpen ? 'public-mobile-menu' : undefined}
                            aria-expanded={mobileMenuOpen}
                        >
                            <MenuToggleIcon open={mobileMenuOpen} className="size-5" />
                        </motion.button>
                    </header>

                    {/* Mobile hero menu */}
                    <AnimatePresence>
                        {mobileMenuOpen && (
                            <motion.div
                                id="public-mobile-menu"
                                initial={{ opacity: 0, y: -6, scale: 0.985 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -4, scale: 0.99 }}
                                transition={{ duration: 0.26, ease: ORGANIC_EASE }}
                                className="absolute inset-x-4 top-16 z-30 origin-top rounded-xl border border-sand/30 bg-[#1B2512]/95 p-4 text-ivory backdrop-blur-md md:hidden"
                            >
                                <div className="flex flex-col gap-2">
                                    <a
                                        href="#stok-wilayah"
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-[#F5EFE3]/10"
                                    >
                                        Stok wilayah
                                    </a>
                                    <a
                                        href="#harga-pangan"
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-[#F5EFE3]/10"
                                    >
                                        Harga pangan
                                    </a>
                                    <Link
                                        href={user ? '/map' : '/login'}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-ivory hover:text-sand"
                                    >
                                        {user ? 'Buka Peta Lahan' : 'Coba demo'}
                                    </Link>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Hero Copy */}
                    <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center px-4 pt-8 pb-20 md:px-20 md:pt-12 md:pb-28">
                        <FadeRise className="mb-4 md:mb-6" delay={0.12} y={10}>
                            <div className="hero-photo-text-shadow inline-flex items-center gap-2 text-sm font-medium text-white">
                                <MapPin className="h-4 w-4" aria-hidden="true" />
                                <span>Indramayu, Jawa Barat</span>
                            </div>
                        </FadeRise>

                        <FadeRise delay={0.19} y={16}>
                            <h1 className="hero-photo-text-shadow font-serif text-[clamp(2.875rem,calc(5vw_+_2rem),7rem)] leading-[0.98] font-normal tracking-[-0.048em] text-ivory">
                                <span className="block">Dari sawah</span>
                                <span className="block text-sand italic">ke pasar</span>
                            </h1>
                        </FadeRise>

                        <FadeRise className="mt-5 md:mt-7" delay={0.26} y={12}>
                            <p className="hero-photo-text-shadow max-w-[32ch] text-base leading-relaxed text-ivory/95 md:text-lg">
                                Pantau stok pangan dan bandingkan harga petani dengan harga pasar.
                            </p>
                        </FadeRise>

                        <FadeRise className="mt-4 md:mt-6" delay={0.33} y={10}>
                            <a
                                href="#stok-wilayah"
                                className="hero-photo-text-shadow group inline-flex min-h-11 items-center gap-2.5 text-[15px] font-semibold text-ivory transition-colors hover:text-sand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ivory"
                            >
                                Jelajahi peta pangan
                                <ArrowRight
                                    aria-hidden="true"
                                    className="size-4 text-sand motion-safe:transition-transform motion-safe:group-hover:translate-x-1"
                                />
                            </a>
                        </FadeRise>
                    </div>
                </section>

                {/* SECTION 1: KETERSEDIAAN PANGAN (Filter + Map + Ringkasan Stok & Harga) */}
                <section
                    id="stok-wilayah"
                    className="mx-auto max-w-[1440px] px-4 pt-10 pb-12 md:px-20 md:pt-14 md:pb-14"
                >
                    <ScrollReveal>
                        <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                            <h2 className="font-serif text-[30px] leading-[1.18] tracking-[-0.02em] text-[#232B14] md:text-[36px]">
                                Ketersediaan pangan
                            </h2>

                            <div
                                role="group"
                                aria-label="Filter ketersediaan pangan"
                                className="grid gap-2 min-[380px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:grid-cols-[13rem_9rem]"
                            >
                                <label className="flex min-w-0 cursor-pointer flex-col rounded-lg px-2 transition-colors hover:bg-ivory-surface/70 focus-within:bg-ivory-surface/70">
                                    <span className="text-[13px] font-medium text-charcoal/85">Wilayah</span>
                                    <div className="flex items-center justify-between gap-2">
                                        <select
                                            value={selectedRegion}
                                            onChange={(e) => setSelectedRegion(e.target.value)}
                                            aria-label="Pilih wilayah"
                                            className="min-h-11 w-full min-w-0 cursor-pointer appearance-none bg-transparent text-sm font-semibold text-charcoal"
                                        >
                                            {availableRegions.map((reg) => (
                                                <option key={reg} value={reg}>
                                                    {reg}
                                                </option>
                                            ))}
                                        </select>
                                        <ChevronDown
                                            className="pointer-events-none h-4 w-4 shrink-0 text-[#5C6F2B]"
                                            aria-hidden="true"
                                        />
                                    </div>
                                </label>

                                <label className="flex min-w-0 cursor-pointer flex-col rounded-lg px-2 transition-colors hover:bg-ivory-surface/70 focus-within:bg-ivory-surface/70">
                                    <span className="text-[13px] font-medium text-charcoal/85">Komoditas</span>
                                    <div className="flex items-center justify-between gap-2">
                                        <select
                                            value={selectedCommodity}
                                            onChange={(e) => setSelectedCommodity(e.target.value as Commodity)}
                                            aria-label="Pilih komoditas"
                                            className="min-h-11 w-full min-w-0 cursor-pointer appearance-none bg-transparent text-sm font-semibold text-charcoal"
                                        >
                                            {COMMODITIES.map((commodity) => (
                                                <option key={commodity} value={commodity}>
                                                    {commodity}
                                                </option>
                                            ))}
                                        </select>
                                        <ChevronDown
                                            className="pointer-events-none h-4 w-4 shrink-0 text-[#5C6F2B]"
                                            aria-hidden="true"
                                        />
                                    </div>
                                </label>
                            </div>
                        </div>
                    </ScrollReveal>

                    {/* 12-col Split: 7 cols Map + 5 cols Summary */}
                    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
                        <ScrollReveal className="lg:col-span-7">
                            <div className="overflow-hidden rounded-xl border border-[#D8C9A8]/70 shadow-sm">
                                <TaniMapAdapter
                                    fields={fields}
                                    mode="public"
                                    marketPrices={marketPrices}
                                    selectedRegion={selectedRegion}
                                    onSelectRegion={(reg) => setSelectedRegion(reg)}
                                    onSelectField={(field) => setSelectedRegion(field.region)}
                                    heightClass="h-[310px] md:h-[424px]"
                                />
                            </div>
                            <p className="mt-2.5 text-xs text-[#5E6452]">
                                {isUsingSampleData
                                    ? 'Batas ilustratif · Data contoh · Pembaruan terakhir 25 Des 2026'
                                    : 'Peta sebaran ketersediaan pangan · Data terhubung'}
                            </p>
                        </ScrollReveal>

                        {/* Right: Stock & Price Summary Panel */}
                        <ScrollReveal delay={0.08} className="lg:col-span-5">
                            <div ref={summaryTransition} className="flex h-full flex-col justify-between">
                                <div>
                                    <p className="text-sm font-medium text-[#5C6F2B]">
                                        Harga {selectedCommodity.toLowerCase()}
                                    </p>
                                    <h3 className="mt-1 font-serif text-[28px] leading-[1.2] tracking-[-0.02em] text-[#232B14] md:text-[32px]">
                                        {selectedRegion}
                                    </h3>

                                    <div className="mt-2.5 flex items-center justify-between">
                                        {selectedPriceRow ? (
                                            <StatusIndicator status={selectedPriceRow.stock_status} dotSize={9} />
                                        ) : (
                                            <span className="text-sm text-charcoal/85">Status stok belum tersedia</span>
                                        )}
                                        {isUsingSampleData && (
                                            <span className="text-xs text-[#5E6452]">Data contoh</span>
                                        )}
                                    </div>

                                    <div className="my-5 h-px bg-[#DCCDAE]" />

                                    <div>
                                        <dl className="grid grid-cols-2 divide-x divide-sand/75">
                                            {[
                                                {
                                                    label: 'Harga petani',
                                                    amount: farmerPrice,
                                                    dot: 'bg-olive',
                                                    ink: 'text-olive-dark',
                                                },
                                                {
                                                    label: 'Harga pasar',
                                                    amount: marketPrice,
                                                    dot: 'bg-harvest-deep',
                                                    ink: 'text-charcoal',
                                                },
                                            ].map(({ label, amount, dot, ink }) => (
                                                <div
                                                    key={label}
                                                    className="min-w-0 first:pr-3 last:pl-3 sm:first:pr-5 sm:last:pl-5"
                                                >
                                                    <dt className="flex items-center gap-2 text-sm font-medium text-charcoal/85">
                                                        <span
                                                            aria-hidden="true"
                                                            className={`size-1.5 shrink-0 rounded-full ${dot}`}
                                                        />
                                                        {label}
                                                    </dt>
                                                    <dd
                                                        className={`mt-1.5 text-[clamp(1.25rem,2.15vw,1.75rem)] leading-tight font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] ${ink}`}
                                                    >
                                                        {amount > 0 ? (
                                                            <>
                                                                Rp{formatNumberId(Math.round(amount))}
                                                                <span className="ml-0.5 text-xs font-medium tracking-normal text-charcoal/85">
                                                                    /kg
                                                                </span>
                                                            </>
                                                        ) : (
                                                            <span className="text-sm font-medium tracking-normal text-charcoal/85">
                                                                Belum tersedia
                                                            </span>
                                                        )}
                                                    </dd>
                                                </div>
                                            ))}
                                        </dl>
                                        {priceGap !== null && (
                                            <p className="mt-4 border-t border-sand/75 pt-3 text-sm leading-relaxed text-charcoal/85">
                                                {priceGap === 0 ? (
                                                    'Harga pasar dan harga petani sama.'
                                                ) : (
                                                    <>
                                                        Harga pasar{' '}
                                                        <strong className="text-charcoal tabular-nums">
                                                            {formatRupiahPerKg(Math.abs(priceGap))}
                                                        </strong>{' '}
                                                        lebih {priceGap > 0 ? 'tinggi' : 'rendah'} dari harga petani.
                                                    </>
                                                )}
                                            </p>
                                        )}
                                    </div>

                                    {/* HET & timestamp rows */}
                                    <dl className="mt-3 divide-y divide-sand/75 text-sm">
                                        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-3">
                                            <dt className="font-semibold text-charcoal">
                                                Harga Eceran Tertinggi (HET)
                                            </dt>
                                            <dd className="text-right font-medium text-charcoal/85 tabular-nums">
                                                {formatRupiahPerKg(selectedPriceRow?.het_price)}
                                            </dd>
                                        </div>
                                        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-3">
                                            <dt className="font-semibold text-charcoal">Terakhir dicatat</dt>
                                            <dd className="text-right text-charcoal/85 tabular-nums">
                                                {selectedPriceRow ? (
                                                    <time dateTime={selectedPriceRow.recorded_at}>
                                                        {formatDateTimeWib(selectedPriceRow.recorded_at)}
                                                    </time>
                                                ) : (
                                                    'Belum tersedia'
                                                )}
                                            </dd>
                                        </div>
                                    </dl>
                                </div>

                                {/* Neighboring regions list */}
                                <section className="mt-4 border-t border-sand pt-4">
                                    <h4 className="text-base font-semibold text-charcoal">
                                        Stok {selectedCommodity.toLowerCase()} di sekitar {shortRegion}
                                    </h4>
                                    <ul className="mt-2 divide-y divide-sand/70">
                                        {neighboringRegions.map((item) => (
                                            <li key={item.region}>
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedRegion(item.region)}
                                                    className="group flex min-h-11 w-full items-center justify-between gap-3 rounded-md py-2.5 text-left transition-colors hover:bg-ivory-surface/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-dark"
                                                >
                                                    <span className="text-sm font-semibold text-charcoal group-hover:underline group-focus-visible:underline">
                                                        {item.shortName}
                                                    </span>
                                                    {item.stock_status ? (
                                                        <StatusIndicator
                                                            status={item.stock_status}
                                                            dotSize={7}
                                                            className="shrink-0 font-semibold!"
                                                        />
                                                    ) : (
                                                        <span className="text-right text-sm text-charcoal/85">
                                                            Belum tersedia
                                                        </span>
                                                    )}
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            </div>
                        </ScrollReveal>
                    </div>
                </section>

                {/* SECTION 2: PERBANDINGAN HARGA (Tabel + Grafik Dua Batang) */}
                <section
                    id="harga-pangan"
                    className="mx-auto max-w-[1440px] border-t border-[#D8C9A8]/70 px-4 pt-10 pb-20 md:px-20 md:pt-12"
                >
                    <ScrollReveal>
                        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                            <div>
                                <h2 className="font-serif text-[26px] leading-[1.2] tracking-[-0.02em] text-[#232B14] md:text-[32px]">
                                    Perbandingan harga di {shortRegion}
                                </h2>
                                <p className="mt-1 text-sm text-[#5E6452]">
                                    Pilih komoditas untuk memperbarui ringkasan stok.
                                </p>
                            </div>

                            <div className="flex items-center gap-6 text-sm font-medium text-[#232B14]">
                                <span className="inline-flex items-center gap-2">
                                    <span className="h-2.5 w-2.5 rounded-full bg-[#5C6F2B]" />
                                    Petani
                                </span>
                                <span className="inline-flex items-center gap-2">
                                    <span className="h-2.5 w-2.5 rounded-full bg-[#A6541A]" />
                                    Pasar
                                </span>
                            </div>
                        </div>
                    </ScrollReveal>

                    {/* Desktop Table + Dual Bar Chart */}
                    <ScrollReveal delay={0.08}>
                        <div className="hidden md:block">
                            <table className="w-full border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-[#D2C5A5] text-[13px] font-medium text-[#5E6452]">
                                        <th className="py-3.5 pr-4 font-medium">Komoditas</th>
                                        <th className="px-4 py-3.5 text-right font-medium">Petani (Rp/kg)</th>
                                        <th className="px-4 py-3.5 text-right font-medium">Pasar (Rp/kg)</th>
                                        <th className="px-4 py-3.5 text-right font-medium">HET (Rp/kg)</th>
                                        <th className="px-6 py-3.5 font-medium">Stok</th>
                                        <th className="w-[300px] py-3.5 pl-4 font-medium">
                                            <div>Perbandingan harga</div>
                                            <div className="mt-1 flex justify-between text-[11px] text-[#5E6452] tabular-nums">
                                                <span>0</span>
                                                <span>{formatNumberId(maxPriceScale / 2000)} rb</span>
                                                <span>{formatNumberId(maxPriceScale / 1000)} rb</span>
                                            </div>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody ref={tableTransition} className="divide-y divide-[#D8C9A8]">
                                    {tableRows.map((row) => {
                                        const isSelected = row.commodity === selectedCommodity;

                                        return (
                                            <tr
                                                key={row.commodity}
                                                onClick={() => setSelectedCommodity(row.commodity)}
                                                className={`cursor-pointer transition-colors ${
                                                    isSelected ? 'bg-[#EDE6D4]/75' : 'hover:bg-[#ECE5D2]/60'
                                                }`}
                                            >
                                                <td className="py-5 pr-4 text-[15px] font-semibold text-[#232B14]">
                                                    {row.commodity}
                                                </td>
                                                <td className="px-4 py-5 text-right text-[15px] font-semibold text-[#232B14] tabular-nums">
                                                    {row.avg_farmer_price > 0
                                                        ? formatNumberId(row.avg_farmer_price)
                                                        : 'Belum tersedia'}
                                                </td>
                                                <td className="px-4 py-5 text-right text-[15px] font-semibold text-[#232B14] tabular-nums">
                                                    {row.market_price > 0
                                                        ? formatNumberId(row.market_price)
                                                        : 'Belum tersedia'}
                                                </td>
                                                <td className="px-4 py-5 text-right text-sm text-[#5E6452] tabular-nums">
                                                    {row.het_price > 0
                                                        ? formatNumberId(row.het_price)
                                                        : 'Belum tersedia'}
                                                </td>
                                                <td className="px-6 py-5">
                                                    <StatusIndicator status={row.stock_status} />
                                                </td>
                                                <td className="py-5 pl-4">
                                                    <PriceBars key={selectedRegion} row={row} scale={maxPriceScale} />
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Stacked Cards (390px friendly) */}
                        <div ref={cardsTransition} className="space-y-3 md:hidden">
                            {tableRows.map((row) => (
                                <div
                                    key={row.commodity}
                                    className={`rounded-xl border p-4 transition-colors ${
                                        row.commodity === selectedCommodity
                                            ? 'border-[#5C6F2B] bg-[#EDE6D4]'
                                            : 'border-[#D8C9A8] bg-[#F5EFE3]'
                                    }`}
                                >
                                    <button
                                        type="button"
                                        aria-pressed={row.commodity === selectedCommodity}
                                        onClick={() => setSelectedCommodity(row.commodity)}
                                        className="flex min-h-11 w-full items-center justify-between text-left"
                                    >
                                        <span className="text-base font-semibold text-[#232B14]">{row.commodity}</span>
                                        <StatusIndicator status={row.stock_status} />
                                    </button>
                                    <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                                        <div>
                                            <span className="block text-[#5E6452]">Petani</span>
                                            <span className="font-semibold text-[#232B14] tabular-nums">
                                                {formatRupiahPerKg(row.avg_farmer_price)}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="block text-[#5E6452]">Pasar</span>
                                            <span className="font-semibold text-[#232B14] tabular-nums">
                                                {formatRupiahPerKg(row.market_price)}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="block text-[#5E6452]">HET</span>
                                            <span className="font-medium text-[#5E6452] tabular-nums">
                                                {row.het_price > 0
                                                    ? formatRupiahPerKg(row.het_price)
                                                    : 'Belum tersedia'}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="mt-3">
                                        <PriceBars key={selectedRegion} row={row} scale={maxPriceScale} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </ScrollReveal>
                </section>
            </div>
        </TaniMotionProvider>
    );
}
