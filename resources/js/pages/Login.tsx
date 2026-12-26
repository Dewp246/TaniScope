import { useState } from 'react';
import type { FormEvent } from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { Eye, EyeOff, Home } from 'lucide-react';
import { motion } from 'motion/react';
import loginImage from '../assets/foto-login-sawah.webp';
import { BrandLogo } from '../components/ui/BrandLogo';
import { FadeRise, TaniMotionProvider } from '../components/ui/MotionPrimitives';
import { setDemoUser } from '../lib/demoSession';
import type { UserRole } from '../types/taniscope';

interface LoginProps {
    demo_enabled?: boolean;
}

export default function Login({ demo_enabled = true }: LoginProps) {
    const [showPassword, setShowPassword] = useState(false);
    const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);
    const [demoNotice, setDemoNotice] = useState<string | null>(null);

    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
    });

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        setDemoNotice(null);
        post('/login', {
            onError: (err) => {
                if (!err.email && !err.password) {
                    setDemoNotice(
                        'Endpoint POST /login belum tersedia di server backend. Gunakan tombol akun demo atau preview.',
                    );
                }
            },
        });
    };

    const handleDemoLogin = (role: UserRole) => {
        setDemoLoadingRole(role);
        setDemoNotice(null);
        setDemoUser(role);

        router.post(
            '/login/demo',
            { role },
            {
                onFinish: () => setDemoLoadingRole(null),
                onError: () => {
                    // Graceful message if backend route /login/demo is not mounted yet
                    const target = role === 'admin' ? 'dashboard' : 'map';
                    setDemoNotice(
                        `Sesi lokal ${role === 'admin' ? 'Demo Admin/Penyuluh' : 'Demo Petani'} diaktifkan (menunggu endpoint POST /login/demo dari backend).`,
                    );
                    if (typeof window !== 'undefined' && window.location.search.includes('preview=')) {
                        window.location.href = `/?preview=${target}`;
                    }
                },
            },
        );
    };

    return (
        <TaniMotionProvider>
            <Head title="Masuk — TaniScope" />

            <div className="min-h-screen bg-[#F5EFE3] text-[#232B14]">
                <div className="mx-auto grid min-h-screen max-w-[1440px] grid-cols-1 lg:grid-cols-12">
                    {/* Left Photo Panel (Desktop only) */}
                    <div className="hidden p-6 lg:col-span-6 lg:block">
                        <div className="relative h-full min-h-[852px] overflow-hidden rounded-2xl">
                            <img
                                src={loginImage}
                                alt="Ilustrasi hamparan sawah TaniScope"
                                className="absolute inset-0 h-full w-full object-cover object-center"
                            />
                            <div
                                aria-hidden="true"
                                className="absolute inset-0 bg-gradient-to-t from-[#101B0E]/85 via-[#101B0E]/20 to-transparent"
                            />

                            <div className="hero-photo-text-shadow absolute inset-x-8 bottom-10 text-ivory xl:inset-x-10 xl:bottom-12">
                                <FadeRise delay={0.1}>
                                    <h2 className="font-serif text-[clamp(1.875rem,3.35vw,3rem)] leading-[1.12] tracking-[-0.025em]">
                                        <span className="block">Kenali kondisi lahan</span>
                                        <span className="block text-sand italic">sebelum turun ke sawah</span>
                                    </h2>
                                    <p className="mt-4 max-w-[38ch] text-base leading-relaxed text-ivory/95">
                                        Cek prakiraan cuaca dan laporan lapangan dari satu peta.
                                    </p>
                                </FadeRise>
                            </div>
                        </div>
                    </div>

                    {/* Right Form Column (1 column on mobile) */}
                    <div className="relative flex flex-col justify-center px-5 pt-20 pb-8 sm:px-10 lg:col-span-6 lg:px-16">
                        <div className="absolute inset-x-5 top-5 mx-auto flex max-w-[440px] justify-end sm:inset-x-10 lg:inset-x-16 lg:top-8">
                            <Link
                                href="/"
                                className="inline-flex size-11 items-center justify-center gap-2 rounded-md text-sm font-medium text-olive-dark transition-colors hover:text-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive-dark lg:w-auto lg:px-3.5"
                            >
                                <Home className="size-[18px] shrink-0" aria-hidden="true" />
                                <span className="sr-only lg:not-sr-only">Kembali ke beranda</span>
                            </Link>
                        </div>

                        <div className="mx-auto w-full max-w-[440px]">
                            <FadeRise delay={0.05}>
                                <h1
                                    aria-label="Masuk ke TaniScope"
                                    className="flex items-center justify-center gap-2.5 font-serif text-[34px] leading-[1.15] tracking-[-0.02em] text-charcoal lg:justify-start lg:gap-3 lg:text-[43px]"
                                >
                                    <span>Masuk</span>
                                    <BrandLogo variant="light" size="mobile" className="shrink-0 lg:h-[37px] lg:w-[188px]" />
                                </h1>
                            </FadeRise>

                            {/* Quick Demo 1-Click Login (Required by PRD) */}
                            {demo_enabled && (
                                <FadeRise delay={0.1} className="mt-7">
                                    <p className="text-sm font-semibold text-[#232B14]">Coba akun demo</p>
                                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <motion.button
                                            type="button"
                                            whileHover={{ y: -1 }}
                                            whileTap={{ scale: 0.985 }}
                                            disabled={demoLoadingRole !== null}
                                            onClick={() => handleDemoLogin('petani')}
                                            className="flex h-[50px] items-center justify-center rounded-lg border border-[#78795F] bg-[#EDE6D5] px-4 text-[15px] font-semibold text-[#232B14] transition hover:border-[#5C6F2B] hover:bg-[#E4DAC3] disabled:opacity-60"
                                        >
                                            {demoLoadingRole === 'petani' ? 'Memuat…' : 'Demo Petani'}
                                        </motion.button>
                                        <motion.button
                                            type="button"
                                            whileHover={{ y: -1 }}
                                            whileTap={{ scale: 0.985 }}
                                            disabled={demoLoadingRole !== null}
                                            onClick={() => handleDemoLogin('admin')}
                                            className="flex h-[50px] items-center justify-center rounded-lg border border-[#78795F] bg-[#EDE6D5] px-4 text-[15px] font-semibold text-[#232B14] transition hover:border-[#5C6F2B] hover:bg-[#E4DAC3] disabled:opacity-60"
                                        >
                                            {demoLoadingRole === 'admin' ? 'Memuat…' : 'Demo Admin/Penyuluh'}
                                        </motion.button>
                                    </div>
                                </FadeRise>
                            )}

                            {demoNotice && (
                                <div
                                    role="status"
                                    className="mt-4 rounded-lg border border-[#D8C9A8] bg-[#EDE6D5] p-3 text-xs leading-relaxed text-[#232B14]"
                                >
                                    <p>{demoNotice}</p>
                                    <div className="mt-2 flex flex-wrap gap-3 font-semibold text-[#5C6F2B]">
                                        <a href="/?preview=map" className="underline underline-offset-2">
                                            Lanjut ke Preview Peta (/map)
                                        </a>
                                        <a href="/?preview=dashboard" className="underline underline-offset-2">
                                            Lanjut ke Preview Ringkasan (/dashboard)
                                        </a>
                                    </div>
                                </div>
                            )}

                            <div className="my-7 h-px w-full bg-[#D8C9A8]" />

                            {/* Email + Password Login Form */}
                            <FadeRise delay={0.14}>
                                <form onSubmit={handleSubmit} className="space-y-4">
                                    <div>
                                        <label
                                            htmlFor="login-email"
                                            className="mb-2 block text-sm font-semibold text-[#232B14]"
                                        >
                                            Email
                                        </label>
                                        <input
                                            id="login-email"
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
                                            htmlFor="login-password"
                                            className="mb-2 block text-sm font-semibold text-[#232B14]"
                                        >
                                            Kata sandi
                                        </label>
                                        <div className="relative">
                                            <input
                                                id="login-password"
                                                type={showPassword ? 'text' : 'password'}
                                                autoComplete="current-password"
                                                required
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

                                    <motion.button
                                        type="submit"
                                        whileTap={{ scale: 0.99 }}
                                        disabled={processing}
                                        className="mt-2 flex h-12 w-full items-center justify-center rounded-lg bg-[#5C6F2B] text-[15px] font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23] disabled:opacity-60"
                                    >
                                        {processing ? 'Memproses…' : 'Masuk'}
                                    </motion.button>
                                </form>

                                <p className="mt-6 text-center text-[15px] text-[#232B14]">
                                    Belum punya akun?{' '}
                                    <Link
                                        href="/register"
                                        className="font-semibold text-[#5C6F2B] underline-offset-4 hover:underline"
                                    >
                                        Daftar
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
