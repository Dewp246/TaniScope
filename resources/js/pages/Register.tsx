import { useState } from 'react';
import type { FormEvent } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, ChevronDown, Eye, EyeOff } from 'lucide-react';
import { motion } from 'motion/react';
import heroImage from '../assets/foto-hero-ilustrasi.png';
import { BrandLogo } from '../components/ui/BrandLogo';
import { FadeRise, TaniMotionProvider } from '../components/ui/MotionPrimitives';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { setDemoUser } from '../lib/demoSession';

const REGISTER_REGIONS = ['Kab. Indramayu', 'Lohbener, Indramayu', 'Losarang, Indramayu', 'Jatibarang, Indramayu'];

export default function Register() {
    const [showPassword, setShowPassword] = useState(false);
    const [registerNotice, setRegisterNotice] = useState<string | null>(null);

    const { data, setData, post, processing, errors } = useForm({
        name: '',
        region: 'Kab. Indramayu',
        email: '',
        password: '',
    });

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        setRegisterNotice(null);
        post('/register', {
            onError: (err) => {
                if (!err.name && !err.email && !err.password && !err.region) {
                    setDemoUser({
                        id: 1,
                        name: data.name || 'Petani Baru',
                        email: data.email || 'petani@taniscope.id',
                        role: 'petani',
                        region: data.region,
                    });
                    setRegisterNotice(
                        'Endpoint POST /register belum tersedia di backend. Data akun disimpan sementara untuk preview UI.',
                    );
                }
            },
        });
    };

    return (
        <TaniMotionProvider>
            <Head title="Daftar sebagai petani — TaniScope" />

            <div className="min-h-screen bg-[#F5EFE3] text-[#232B14]">
                <div className="mx-auto grid min-h-screen max-w-[1440px] grid-cols-1 lg:grid-cols-12">
                    {/* Left Photo Panel with Featured Field Card (Desktop only, matching FigCraft FRAME 841) */}
                    <div className="hidden lg:col-span-6 lg:block">
                        <div className="relative h-full min-h-[900px] overflow-hidden">
                            <img
                                src={heroImage}
                                alt="Ilustrasi petak sawah TaniScope"
                                className="h-full w-full object-cover object-center"
                            />
                            <div
                                aria-hidden="true"
                                className="absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-[#101B0E]/60 to-transparent"
                            />
                            <div className="absolute top-8 left-10">
                                <Link href="/" aria-label="Beranda TaniScope">
                                    <BrandLogo variant="dark" size="desktop" />
                                </Link>
                            </div>

                            <div className="absolute inset-x-0 bottom-0 bg-[#F5EFE3] px-8 py-6">
                                <div className="flex items-start justify-between gap-4">
                                    <div>
                                        <h2 className="text-[24px] font-bold tracking-[-0.02em] text-[#232B14]">
                                            Sawah Lohbener
                                        </h2>
                                        <p className="mt-1 text-sm text-[#232B14]">
                                            Indramayu, Jawa Barat · Padi · 1,24 ha
                                        </p>
                                    </div>
                                    <div className="flex flex-col items-end gap-2">
                                        <StatusIndicator status="sehat" />
                                        <span className="text-xs text-[#5E6452]">Foto ilustrasi</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Registration Form Column */}
                    <div className="flex flex-col justify-center px-5 py-8 sm:px-10 lg:col-span-6 lg:px-16">
                        <div className="mx-auto w-full max-w-[440px]">
                            <div className="mb-6 flex items-center justify-between lg:hidden">
                                <Link href="/" aria-label="Beranda TaniScope">
                                    <BrandLogo variant="light" size="mobile" />
                                </Link>
                            </div>

                            <Link
                                href="/"
                                className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-[#5C6F2B] transition-colors hover:text-[#232B14]"
                            >
                                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                                <span>Kembali ke beranda</span>
                            </Link>

                            <FadeRise delay={0.05}>
                                <h1 className="mt-5 font-serif text-[34px] leading-[1.15] tracking-[-0.02em] text-[#232B14] md:text-[43px]">
                                    Daftar sebagai petani
                                </h1>
                            </FadeRise>

                            <FadeRise delay={0.1}>
                                <form onSubmit={handleSubmit} className="mt-7 space-y-4">
                                    <div>
                                        <label
                                            htmlFor="reg-name"
                                            className="mb-2 block text-sm font-semibold text-[#232B14]"
                                        >
                                            Nama lengkap
                                        </label>
                                        <input
                                            id="reg-name"
                                            type="text"
                                            autoComplete="name"
                                            required
                                            value={data.name}
                                            onChange={(e) => setData('name', e.target.value)}
                                            placeholder="Nama petani"
                                            className="h-12 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-4 text-[15px] text-[#232B14] placeholder:text-[#5E6452] focus:border-[#5C6F2B] focus:outline-2 focus:outline-offset-1 focus:outline-[#232B14]"
                                        />
                                        {errors.name && (
                                            <p className="mt-1.5 text-xs font-medium text-[#C94A38]">{errors.name}</p>
                                        )}
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="reg-region"
                                            className="mb-2 block text-sm font-semibold text-[#232B14]"
                                        >
                                            Wilayah
                                        </label>
                                        <div className="relative">
                                            <select
                                                id="reg-region"
                                                value={data.region}
                                                onChange={(e) => setData('region', e.target.value)}
                                                className="h-12 w-full cursor-pointer appearance-none rounded-lg border border-[#8D8C78] bg-[#F0E9DA] pr-10 pl-4 text-[15px] text-[#232B14] focus:border-[#5C6F2B] focus:outline-2 focus:outline-offset-1 focus:outline-[#232B14]"
                                            >
                                                {REGISTER_REGIONS.map((region) => (
                                                    <option key={region} value={region}>
                                                        {region}
                                                    </option>
                                                ))}
                                            </select>
                                            <ChevronDown
                                                className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[#232B14]"
                                                aria-hidden="true"
                                            />
                                        </div>
                                        {errors.region && (
                                            <p className="mt-1.5 text-xs font-medium text-[#C94A38]">{errors.region}</p>
                                        )}
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="reg-email"
                                            className="mb-2 block text-sm font-semibold text-[#232B14]"
                                        >
                                            Email
                                        </label>
                                        <input
                                            id="reg-email"
                                            type="email"
                                            autoComplete="email"
                                            required
                                            value={data.email}
                                            onChange={(e) => setData('email', e.target.value)}
                                            placeholder="nama@contoh.id"
                                            className="h-12 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] px-4 text-[15px] text-[#232B14] placeholder:text-[#5E6452] focus:border-[#5C6F2B] focus:outline-2 focus:outline-offset-1 focus:outline-[#232B14]"
                                        />
                                        {errors.email && (
                                            <p className="mt-1.5 text-xs font-medium text-[#C94A38]">{errors.email}</p>
                                        )}
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="reg-password"
                                            className="mb-2 block text-sm font-semibold text-[#232B14]"
                                        >
                                            Kata sandi
                                        </label>
                                        <div className="relative">
                                            <input
                                                id="reg-password"
                                                type={showPassword ? 'text' : 'password'}
                                                autoComplete="new-password"
                                                required
                                                minLength={6}
                                                value={data.password}
                                                onChange={(e) => setData('password', e.target.value)}
                                                placeholder="Masukkan kata sandi"
                                                className="h-12 w-full rounded-lg border border-[#8D8C78] bg-[#F0E9DA] pr-12 pl-4 text-[15px] text-[#232B14] placeholder:text-[#5E6452] focus:border-[#5C6F2B] focus:outline-2 focus:outline-offset-1 focus:outline-[#232B14]"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword((prev) => !prev)}
                                                aria-label={
                                                    showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
                                                }
                                                className="absolute top-1/2 right-1 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-[#232B14] hover:bg-[#D8C9A8]/40"
                                            >
                                                {showPassword ? (
                                                    <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                                                ) : (
                                                    <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                                                )}
                                            </button>
                                        </div>
                                        {errors.password && (
                                            <p className="mt-1.5 text-xs font-medium text-[#C94A38]">
                                                {errors.password}
                                            </p>
                                        )}
                                    </div>

                                    {registerNotice && (
                                        <div
                                            role="status"
                                            className="rounded-lg border border-[#D8C9A8] bg-[#EDE6D5] p-3 text-xs text-[#232B14]"
                                        >
                                            <p>{registerNotice}</p>
                                            <a
                                                href="/?preview=map"
                                                className="mt-1.5 inline-block font-semibold text-[#5C6F2B] underline underline-offset-2"
                                            >
                                                Buka Preview Peta Lahan (/map)
                                            </a>
                                        </div>
                                    )}

                                    <motion.button
                                        type="submit"
                                        whileTap={{ scale: 0.99 }}
                                        disabled={processing}
                                        className="mt-2 flex h-12 w-full items-center justify-center rounded-lg bg-[#5C6F2B] text-[15px] font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23] disabled:opacity-60"
                                    >
                                        {processing ? 'Mendaftarkan…' : 'Daftar'}
                                    </motion.button>
                                </form>

                                <p className="mt-6 text-center text-[15px] text-[#232B14]">
                                    Sudah punya akun?{' '}
                                    <Link
                                        href="/login"
                                        className="font-semibold text-[#5C6F2B] underline-offset-4 hover:underline"
                                    >
                                        Masuk
                                    </Link>
                                </p>
                            </FadeRise>
                        </div>
                    </div>
                </div>
            </div>
        </TaniMotionProvider>
    );
}
