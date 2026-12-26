import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { BarChart3, ChevronDown, Edit3, Plus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FadeRise, ModalShell, ORGANIC_EASE, useFilterTransition } from '../components/ui/MotionPrimitives';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { COMMODITIES, DEMO_USERS, REGIONS, SAMPLE_MARKET_PRICES } from '../data/sampleData';
import { AppLayout } from '../layouts/AppLayout';
import { getDemoPrices, getDemoUser, saveDemoPrices } from '../lib/demoSession';
import { formatDateTimeWib, formatNumberId } from '../lib/formatters';
import type { Commodity, MarketPriceItem, StockStatus, UserInfo } from '../types/taniscope';

interface PricesPageProps {
    market_prices?: MarketPriceItem[];
}

interface PriceFormState {
    id: number | string | null;
    commodity: Commodity;
    region: string;
    avg_farmer_price: number;
    market_price: number;
    het_price: number;
    stock_status: StockStatus;
}

export default function Prices({ market_prices: propPrices }: PricesPageProps) {
    const pageProps = usePage<{ auth?: { user: UserInfo | null } }>().props;
    const activeUser: UserInfo = pageProps.auth?.user ?? getDemoUser() ?? DEMO_USERS.admin;
    const isAdmin = activeUser.role === 'admin';
    const isUsingSampleData = !propPrices;

    const [prices, setPrices] = useState<MarketPriceItem[]>(() =>
        propPrices && propPrices.length > 0 ? propPrices : getDemoPrices() || SAMPLE_MARKET_PRICES,
    );

    const availableRegions = useMemo(() => {
        const set = new Set<string>(REGIONS);
        prices.forEach((p) => set.add(p.region));
        return Array.from(set);
    }, [prices]);

    const [regionFilter, setRegionFilter] = useState<string>(availableRegions[0] ?? 'Lohbener, Indramayu');
    const [commodityFilter, setCommodityFilter] = useState<string>('Semua');
    const filterKey = `${regionFilter}:${commodityFilter}`;
    const tableTransition = useFilterTransition<HTMLTableSectionElement>(filterKey);
    const cardsTransition = useFilterTransition<HTMLDivElement>(filterKey);
    const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
    const [submitting, setSubmitting] = useState<boolean>(false);
    const [savedToast, setSavedToast] = useState<string | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<MarketPriceItem | null>(null);
    const [formError, setFormError] = useState<string | null>(null);

    const [formState, setFormState] = useState<PriceFormState>({
        id: null,
        commodity: 'Padi',
        region: regionFilter,
        avg_farmer_price: 6500,
        market_price: 7300,
        het_price: 0,
        stock_status: 'surplus',
    });

    const filteredRows = useMemo(() => {
        return prices.filter((row) => {
            const matchRegion = row.region === regionFilter;
            const matchCommodity = commodityFilter === 'Semua' || row.commodity === commodityFilter;
            return matchRegion && matchCommodity;
        });
    }, [commodityFilter, prices, regionFilter]);

    const latestUpdated = filteredRows[0]?.recorded_at ?? '2026-12-25T08:00:00+07:00';

    const openCreateDrawer = () => {
        setFormError(null);
        setFormState({
            id: null,
            commodity: commodityFilter === 'Semua' ? 'Padi' : (commodityFilter as Commodity),
            region: regionFilter,
            avg_farmer_price: 6500,
            market_price: 7300,
            het_price: 0,
            stock_status: 'aman',
        });
        setDrawerOpen(true);
    };

    const openEditDrawer = (item: MarketPriceItem) => {
        setFormError(null);
        setFormState({
            id: item.id,
            commodity: item.commodity,
            region: item.region,
            avg_farmer_price: item.avg_farmer_price,
            market_price: item.market_price,
            het_price: item.het_price,
            stock_status: item.stock_status,
        });
        setDrawerOpen(true);
    };

    const handleSubmitPrice = (e: FormEvent) => {
        e.preventDefault();
        setFormError(null);

        if (formState.avg_farmer_price < 0 || formState.market_price < 0 || formState.het_price < 0) {
            setFormError('Nilai harga harus berupa rupiah bulat nonnegatif.');
            return;
        }

        const payload = {
            commodity: formState.commodity,
            region: formState.region,
            avg_farmer_price: Math.round(formState.avg_farmer_price),
            market_price: Math.round(formState.market_price),
            het_price: Math.round(formState.het_price),
            stock_status: formState.stock_status,
        };

        setSubmitting(true);

        const applyLocally = () => {
            const nowIso = new Date().toISOString();
            if (formState.id !== null) {
                const next = prices.map((p) =>
                    String(p.id) === String(formState.id)
                        ? { ...p, ...payload, updated_by: activeUser.id, recorded_at: nowIso }
                        : p,
                );
                setPrices(next);
                saveDemoPrices(next);
            } else {
                const created: MarketPriceItem = {
                    id: Date.now(),
                    ...payload,
                    updated_by: activeUser.id,
                    recorded_at: nowIso,
                };
                const next = [created, ...prices];
                setPrices(next);
                saveDemoPrices(next);
            }
            setRegionFilter(payload.region);
            setDrawerOpen(false);
            setSavedToast(`Harga ${payload.commodity} (${payload.region}) berhasil diperbarui.`);
        };

        if (formState.id !== null) {
            router.put(`/prices/${formState.id}`, payload, {
                onFinish: () => setSubmitting(false),
                onSuccess: () => {
                    setDrawerOpen(false);
                    setSavedToast(`Harga ${payload.commodity} (${payload.region}) berhasil diperbarui.`);
                },
                onError: () => applyLocally(),
            });
        } else {
            router.post('/prices', payload, {
                onFinish: () => setSubmitting(false),
                onSuccess: () => {
                    setDrawerOpen(false);
                    setSavedToast(`Harga ${payload.commodity} (${payload.region}) berhasil ditambahkan.`);
                },
                onError: () => applyLocally(),
            });
        }
    };

    const handleConfirmDelete = () => {
        if (!deleteTarget) return;
        const target = deleteTarget;
        setDeleteTarget(null);

        router.delete(`/prices/${target.id}`, {
            onError: () => {
                const next = prices.filter((p) => String(p.id) !== String(target.id));
                setPrices(next);
                saveDemoPrices(next);
                setSavedToast(`Entri harga ${target.commodity} (${target.region}) dihapus.`);
            },
        });
    };

    if (!isAdmin) {
        return (
            <AppLayout activeNav="prices" user={activeUser}>
                <Head title="Kelola harga — TaniScope" />
                <div className="mx-auto max-w-xl px-4 py-16 text-center">
                    <h1 className="font-serif text-[32px] text-[#232B14]">Akses khusus Admin / Penyuluh</h1>
                    <p className="mt-3 text-sm leading-relaxed text-[#5E6452]">
                        Halaman manajemen harga pasar dan HET hanya dapat diakses oleh akun Penyuluh atau Admin Dinas.
                    </p>
                    <div className="mt-6 flex justify-center gap-3">
                        <Link
                            href="/dashboard"
                            className="inline-flex h-11 items-center rounded-lg border border-[#78795F] bg-[#EDE6D5] px-5 text-sm font-semibold text-[#232B14]"
                        >
                            Ke Ringkasan
                        </Link>
                        <Link
                            href="/login"
                            className="inline-flex h-11 items-center rounded-lg bg-[#5C6F2B] px-5 text-sm font-semibold text-[#F5EFE3]"
                        >
                            Masuk sebagai Admin
                        </Link>
                    </div>
                </div>
            </AppLayout>
        );
    }

    return (
        <AppLayout activeNav="prices" user={activeUser}>
            <Head title="Kelola harga — TaniScope" />

            <div className="mx-auto max-w-[1440px] px-4 py-8 md:px-20 md:py-10">
                {/* Header */}
                <FadeRise>
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div>
                            <h1 className="font-serif text-[34px] leading-[1.15] tracking-[-0.02em] text-[#232B14] md:text-[42px]">
                                Kelola harga
                            </h1>
                            <p className="mt-1.5 text-sm text-[#5E6452]">
                                {regionFilter} {isUsingSampleData ? '· Data contoh ' : ''}· Diperbarui{' '}
                                {formatDateTimeWib(latestUpdated)}
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <motion.button
                                type="button"
                                whileTap={{ scale: 0.985 }}
                                onClick={openCreateDrawer}
                                aria-haspopup="dialog"
                                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-olive-dark px-3.5 text-sm font-semibold whitespace-nowrap text-ivory transition-colors hover:bg-olive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-dark sm:flex-none"
                            >
                                <Plus className="size-4 shrink-0" aria-hidden="true" />
                                <span>Tambah harga komoditas</span>
                            </motion.button>

                            <Link
                                href="/#harga-pangan"
                                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-olive/10 px-3.5 text-sm font-semibold whitespace-nowrap text-olive-dark transition-colors hover:bg-olive/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-dark sm:flex-none"
                            >
                                <BarChart3 className="size-4 shrink-0" aria-hidden="true" />
                                <span>Lihat harga publik</span>
                            </Link>
                        </div>
                    </div>

                    {/* Filter bar */}
                    <div className="mt-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div className="flex flex-col divide-y divide-[#D2C5A5] rounded-xl bg-[#ECE5D2] sm:flex-row sm:items-center sm:divide-x sm:divide-y-0">
                            <label className="relative flex min-w-[235px] cursor-pointer flex-col px-4 py-2">
                                <span className="text-[11px] font-medium text-[#5E6452]">Wilayah</span>
                                <div className="flex items-center justify-between gap-2">
                                    <select
                                        value={regionFilter}
                                        onChange={(e) => setRegionFilter(e.target.value)}
                                        aria-label="Filter wilayah harga"
                                        className="w-full cursor-pointer appearance-none bg-transparent pr-4 text-sm font-semibold text-[#232B14] focus:outline-none"
                                    >
                                        {availableRegions.map((reg) => (
                                            <option key={reg} value={reg}>
                                                {reg}
                                            </option>
                                        ))}
                                    </select>
                                    <ChevronDown className="pointer-events-none h-3.5 w-3.5 text-[#5C6F2B]" />
                                </div>
                            </label>

                            <label className="relative flex min-w-[215px] cursor-pointer flex-col px-4 py-2">
                                <span className="text-[11px] font-medium text-[#5E6452]">Komoditas</span>
                                <div className="flex items-center justify-between gap-2">
                                    <select
                                        value={commodityFilter}
                                        onChange={(e) => setCommodityFilter(e.target.value)}
                                        aria-label="Filter komoditas harga"
                                        className="w-full cursor-pointer appearance-none bg-transparent pr-4 text-sm font-semibold text-[#232B14] focus:outline-none"
                                    >
                                        <option value="Semua">Semua komoditas</option>
                                        {COMMODITIES.map((c) => (
                                            <option key={c} value={c}>
                                                {c}
                                            </option>
                                        ))}
                                    </select>
                                    <ChevronDown className="pointer-events-none h-3.5 w-3.5 text-[#5C6F2B]" />
                                </div>
                            </label>
                        </div>

                    </div>
                </FadeRise>

                {savedToast && (
                    <div
                        role="status"
                        className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#5C6F2B]/35 bg-[#E5EBD8] px-4 py-3 text-sm text-[#232B14]"
                    >
                        <span>{savedToast}</span>
                        <Link href="/" className="font-semibold text-[#5C6F2B] underline underline-offset-4">
                            Lihat di beranda →
                        </Link>
                    </div>
                )}

                {/* Desktop Table (matching FigCraft FRAME 1129) */}
                <FadeRise delay={0.08} className="mt-7 hidden overflow-hidden md:block">
                    <table className="w-full border-collapse text-left">
                        <thead>
                            <tr className="bg-[#EAE2D0] text-sm font-semibold text-[#232B14]">
                                <th className="px-4 py-3.5">Komoditas</th>
                                <th className="px-4 py-3.5 text-right">Petani (Rp/kg)</th>
                                <th className="px-4 py-3.5 text-right">Pasar (Rp/kg)</th>
                                <th className="px-4 py-3.5 text-right">HET (Rp/kg)</th>
                                <th className="px-6 py-3.5">Stok</th>
                                <th className="px-4 py-3.5 text-right">Aksi</th>
                            </tr>
                        </thead>
                        <tbody ref={tableTransition} className="divide-y divide-[#D8C9A8]">
                            {filteredRows.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#5E6452]">
                                        Belum ada data harga untuk filter ini.
                                    </td>
                                </tr>
                            ) : (
                                filteredRows.map((row) => (
                                    <tr key={row.id} className="transition-colors hover:bg-[#ECE5D2]/50">
                                        <td className="px-4 py-5 text-[15px] font-semibold text-[#232B14]">
                                            {row.commodity}
                                        </td>
                                        <td className="px-4 py-5 text-right text-[15px] font-semibold text-[#232B14] tabular-nums">
                                            {formatNumberId(row.avg_farmer_price)}
                                        </td>
                                        <td className="px-4 py-5 text-right text-[15px] font-semibold text-[#232B14] tabular-nums">
                                            {formatNumberId(row.market_price)}
                                        </td>
                                        <td className="px-4 py-5 text-right text-sm text-[#5E6452] tabular-nums">
                                            {row.het_price > 0 ? formatNumberId(row.het_price) : 'Belum tersedia'}
                                        </td>
                                        <td className="px-6 py-5">
                                            <StatusIndicator status={row.stock_status} />
                                        </td>
                                        <td className="px-4 py-5">
                                            <div className="flex justify-end gap-2.5">
                                                <button
                                                    type="button"
                                                    onClick={() => openEditDrawer(row)}
                                                    className="price-row-action"
                                                >
                                                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                                                    <span>Edit</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setDeleteTarget(row)}
                                                    className="price-row-action price-row-action--delete"
                                                >
                                                    Hapus
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </FadeRise>

                {/* Mobile Cards (390px) */}
                <div ref={cardsTransition} className="mt-6 space-y-3 md:hidden">
                    {filteredRows.map((row) => (
                        <div key={row.id} className="rounded-xl border border-[#D8C9A8] bg-[#F5EFE3] p-4">
                            <div className="flex items-center justify-between">
                                <span className="text-base font-semibold text-[#232B14]">{row.commodity}</span>
                                <StatusIndicator status={row.stock_status} />
                            </div>
                            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                                <div>
                                    <span className="block text-[#5E6452]">Petani</span>
                                    <span className="font-semibold text-[#232B14] tabular-nums">
                                        Rp{formatNumberId(row.avg_farmer_price)}
                                    </span>
                                </div>
                                <div>
                                    <span className="block text-[#5E6452]">Pasar</span>
                                    <span className="font-semibold text-[#232B14] tabular-nums">
                                        Rp{formatNumberId(row.market_price)}
                                    </span>
                                </div>
                                <div>
                                    <span className="block text-[#5E6452]">HET</span>
                                    <span className="text-[#5E6452] tabular-nums">
                                        {row.het_price > 0 ? `Rp${formatNumberId(row.het_price)}` : 'Belum tersedia'}
                                    </span>
                                </div>
                            </div>
                            <div className="mt-4 flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => openEditDrawer(row)}
                                    className="price-row-action flex-1"
                                >
                                    <Edit3 className="size-4" aria-hidden="true" />
                                    <span>Edit</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setDeleteTarget(row)}
                                    className="price-row-action price-row-action--delete flex-1"
                                >
                                    Hapus
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                <p className="mt-6 text-sm text-[#5E6452]">
                    HET adalah Harga Eceran Tertinggi. Harga acuan ditampilkan jika tersedia.
                </p>
            </div>

            {/* RIGHT DRAWER FORM: Edit / Tambah Harga (matching FigCraft FRAME 1243) */}
            <AnimatePresence>
                {drawerOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="fixed inset-0 z-50 flex justify-end bg-[#232B14]/50 backdrop-blur-[1px]"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="price-drawer-title"
                        onClick={(e) => {
                            if (e.target === e.currentTarget) setDrawerOpen(false);
                        }}
                    >
                        <motion.form
                            initial={{ x: '100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '100%' }}
                            transition={{ duration: 0.22, ease: ORGANIC_EASE }}
                            onSubmit={handleSubmitPrice}
                            className="flex h-full w-full flex-col bg-[#F5EFE3] shadow-2xl sm:max-w-[492px]"
                        >
                            <div className="flex items-center justify-between border-b border-[#D8C9A8] px-6 py-5">
                                <h2 id="price-drawer-title" className="font-serif text-[30px] text-[#232B14]">
                                    {formState.id !== null ? 'Edit harga' : 'Tambah harga'}
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => setDrawerOpen(false)}
                                    aria-label="Tutup form harga"
                                    className="flex h-11 w-11 items-center justify-center rounded-lg text-[#232B14] hover:bg-[#ECE5D2]"
                                >
                                    <X className="h-5 w-5" />
                                </button>
                            </div>

                            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
                                {formError && (
                                    <div
                                        role="alert"
                                        className="rounded-lg border border-[#C94A38]/40 bg-[#F9E4E0] p-3 text-xs font-medium text-[#7A3023]"
                                    >
                                        {formError}
                                    </div>
                                )}

                                <div>
                                    <label
                                        htmlFor="price-commodity"
                                        className="mb-1.5 block text-sm font-semibold text-[#232B14]"
                                    >
                                        Komoditas
                                    </label>
                                    <select
                                        id="price-commodity"
                                        value={formState.commodity}
                                        onChange={(e) =>
                                            setFormState({ ...formState, commodity: e.target.value as Commodity })
                                        }
                                        className="h-12 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3.5 text-[15px] text-[#232B14] focus:border-[#5C6F2B] focus:outline-none"
                                    >
                                        {COMMODITIES.map((c) => (
                                            <option key={c} value={c}>
                                                {c}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label
                                        htmlFor="price-region"
                                        className="mb-1.5 block text-sm font-semibold text-[#232B14]"
                                    >
                                        Wilayah
                                    </label>
                                    <select
                                        id="price-region"
                                        value={formState.region}
                                        onChange={(e) => setFormState({ ...formState, region: e.target.value })}
                                        className="h-12 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3.5 text-[15px] text-[#232B14] focus:border-[#5C6F2B] focus:outline-none"
                                    >
                                        {availableRegions.map((reg) => (
                                            <option key={reg} value={reg}>
                                                {reg}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label
                                            htmlFor="price-farmer"
                                            className="mb-1.5 block text-sm font-semibold text-[#232B14]"
                                        >
                                            Petani (Rp/kg)
                                        </label>
                                        <input
                                            id="price-farmer"
                                            type="number"
                                            min="0"
                                            step="100"
                                            required
                                            value={formState.avg_farmer_price}
                                            onChange={(e) =>
                                                setFormState({
                                                    ...formState,
                                                    avg_farmer_price: Number(e.target.value),
                                                })
                                            }
                                            className="h-12 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3.5 text-[15px] text-[#232B14] tabular-nums focus:border-[#5C6F2B] focus:outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label
                                            htmlFor="price-market"
                                            className="mb-1.5 block text-sm font-semibold text-[#232B14]"
                                        >
                                            Pasar (Rp/kg)
                                        </label>
                                        <input
                                            id="price-market"
                                            type="number"
                                            min="0"
                                            step="100"
                                            required
                                            value={formState.market_price}
                                            onChange={(e) =>
                                                setFormState({
                                                    ...formState,
                                                    market_price: Number(e.target.value),
                                                })
                                            }
                                            className="h-12 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3.5 text-[15px] text-[#232B14] tabular-nums focus:border-[#5C6F2B] focus:outline-none"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label
                                        htmlFor="price-het"
                                        className="mb-1.5 block text-sm font-semibold text-[#232B14]"
                                    >
                                        HET (Rp/kg)
                                    </label>
                                    <input
                                        id="price-het"
                                        type="number"
                                        min="0"
                                        step="100"
                                        placeholder="0 jika belum tersedia"
                                        value={formState.het_price}
                                        onChange={(e) =>
                                            setFormState({
                                                ...formState,
                                                het_price: Number(e.target.value),
                                            })
                                        }
                                        className="h-12 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3.5 text-[15px] text-[#232B14] tabular-nums focus:border-[#5C6F2B] focus:outline-none"
                                    />
                                    <p className="mt-1 text-xs text-[#5E6452]">
                                        Isi 0 jika Harga Eceran Tertinggi belum tersedia.
                                    </p>
                                </div>

                                <div>
                                    <label
                                        htmlFor="price-stock"
                                        className="mb-1.5 block text-sm font-semibold text-[#232B14]"
                                    >
                                        Status stok
                                    </label>
                                    <select
                                        id="price-stock"
                                        value={formState.stock_status}
                                        onChange={(e) =>
                                            setFormState({
                                                ...formState,
                                                stock_status: e.target.value as StockStatus,
                                            })
                                        }
                                        className="h-12 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-3.5 text-[15px] text-[#232B14] focus:border-[#5C6F2B] focus:outline-none"
                                    >
                                        <option value="surplus">Surplus</option>
                                        <option value="aman">Aman</option>
                                        <option value="defisit">Defisit</option>
                                    </select>
                                </div>
                            </div>

                            <div className="flex gap-3 border-t border-[#D8C9A8] p-6">
                                <button
                                    type="button"
                                    onClick={() => setDrawerOpen(false)}
                                    className="h-12 w-[130px] rounded-lg border border-[#78795F] bg-[#EDE6D5] text-[15px] font-semibold text-[#232B14] hover:bg-[#E4DAC3]"
                                >
                                    Batal
                                </button>
                                <motion.button
                                    type="submit"
                                    whileTap={{ scale: 0.985 }}
                                    disabled={submitting}
                                    className="h-12 flex-1 rounded-lg bg-[#5C6F2B] text-[15px] font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23] disabled:opacity-60"
                                >
                                    {submitting ? 'Menyimpan…' : 'Simpan harga'}
                                </motion.button>
                            </div>
                        </motion.form>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* DELETE PRICE CONFIRMATION */}
            <ModalShell
                isOpen={deleteTarget !== null}
                onClose={() => setDeleteTarget(null)}
                labelledBy="delete-price-title"
                maxWidthClass="max-w-[440px]"
            >
                <h2 id="delete-price-title" className="font-serif text-[26px] text-[#232B14]">
                    Hapus harga {deleteTarget?.commodity} di {deleteTarget?.region}?
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#5E6452]">
                    Entri harga untuk komoditas {deleteTarget?.commodity} di wilayah {deleteTarget?.region} akan dihapus
                    dari tabel transparansi publik.
                </p>
                <div className="mt-6 flex justify-end gap-3">
                    <button
                        type="button"
                        autoFocus
                        onClick={() => setDeleteTarget(null)}
                        className="h-11 rounded-lg border border-[#78795F] bg-[#EDE6D5] px-5 text-sm font-semibold text-[#232B14]"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirmDelete}
                        className="h-11 rounded-lg bg-[#C94A38] px-5 text-sm font-semibold text-[#F5EFE3]"
                    >
                        Hapus harga
                    </button>
                </div>
            </ModalShell>
        </AppLayout>
    );
}
