import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { BarChart3, ChevronDown, Home, LogOut, Map, Tag } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { UserInfo } from '../types/taniscope';
import { getDemoUser, setDemoUser } from '../lib/demoSession';
import { BrandLogo } from '../components/ui/BrandLogo';
import { MutationToast } from '../components/ui/MutationToast';
import { PushNotificationMenu } from '../components/ui/PushNotificationMenu';
import type { useMutationFeedback } from '../lib/inertiaMutationErrors';
import { MenuToggleIcon, ORGANIC_EASE, TaniMotionProvider } from '../components/ui/MotionPrimitives';

interface SharedPageProps {
    auth?: {
        user: UserInfo | null;
    };
    flash?: {
        success?: string;
        error?: string;
    };
    [key: string]: unknown;
}

interface AppLayoutProps {
    activeNav: 'map' | 'dashboard' | 'prices';
    user?: UserInfo | null;
    children: ReactNode;
    fullHeight?: boolean;
    feedback?: Pick<ReturnType<typeof useMutationFeedback>, 'notice' | 'clear'>;
}

function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
}

export function AppLayout({ activeNav, user: propUser, children, fullHeight = false, feedback }: AppLayoutProps) {
    const { props } = usePage<SharedPageProps>();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [accountMenuOpen, setAccountMenuOpen] = useState(false);
    const accountRef = useRef<HTMLDivElement>(null);

    const activeUser: UserInfo = propUser ??
        props.auth?.user ??
        getDemoUser() ?? {
            id: 1,
            name: 'Demo Petani',
            email: 'petani@taniscope.id',
            role: 'petani',
            region: 'Lohbener, Indramayu',
        };

    const isAdmin = activeUser.role === 'admin';

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
                setAccountMenuOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const navItems = [
        { key: 'map' as const, label: 'Peta Lahan', href: '/map', icon: Map },
        { key: 'dashboard' as const, label: 'Ringkasan', href: '/dashboard', icon: BarChart3 },
        ...(isAdmin ? [{ key: 'prices' as const, label: 'Kelola Harga', href: '/prices', icon: Tag }] : []),
    ];

    const handleLogout = () => {
        setDemoUser(null);
        router.post(
            '/logout',
            {},
            {
                onError: () => {
                    window.location.href = '/';
                },
            },
        );
    };

    return (
        <TaniMotionProvider>
            <div
                className={`min-h-screen bg-[#F5EFE3] text-[#232B14] ${fullHeight ? 'flex flex-col lg:h-screen lg:overflow-hidden' : ''}`}
            >
                <header className="no-print sticky top-0 z-40 h-14 border-b border-[#D8C9A8] bg-[#F5EFE3] md:h-16">
                    <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between px-4 md:px-10">
                        {/* Left: Brand + Primary Nav */}
                        <div className="flex h-full items-center gap-6 md:gap-10">
                            <span className="text-[15px] font-semibold text-charcoal md:hidden">
                                {navItems.find((item) => item.key === activeNav)?.label ?? 'Kelola Harga'}
                            </span>
                            <Link
                                href="/"
                                className="hidden items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#232B14] md:flex"
                                aria-label="Kembali ke beranda TaniScope"
                            >
                                <BrandLogo variant="light" />
                            </Link>

                            <nav className="hidden h-full items-center gap-1 md:flex" aria-label="Navigasi utama">
                                {navItems.map((item) => {
                                    const Icon = item.icon;
                                    const isActive = activeNav === item.key;
                                    return (
                                        <Link
                                            key={item.key}
                                            href={item.href}
                                            aria-current={isActive ? 'page' : undefined}
                                            className={`relative flex h-full items-center gap-2.5 px-4 text-[15px] font-medium transition-colors duration-150 ${
                                                isActive ? 'text-[#5C6F2B]' : 'text-[#5E6452] hover:text-[#232B14]'
                                            }`}
                                        >
                                            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                                            <span>{item.label}</span>
                                            {isActive && (
                                                <motion.span
                                                    layoutId="app-nav-underline"
                                                    transition={{ duration: 0.22, ease: ORGANIC_EASE }}
                                                    className="absolute right-2 bottom-0 left-2 h-[2px] rounded-full bg-[#DE802B]"
                                                />
                                            )}
                                        </Link>
                                    );
                                })}
                            </nav>
                        </div>

                        {/* Right: Push bell, Account dropdown & Mobile menu button */}
                        <div className="flex items-center gap-2">
                            <PushNotificationMenu isAdmin={isAdmin} variant="header" />
                            <div ref={accountRef} className="relative hidden md:block">
                                <button
                                    type="button"
                                    onClick={() => setAccountMenuOpen((prev) => !prev)}
                                    className="flex h-11 items-center gap-3 rounded-lg px-2.5 transition-colors hover:bg-[#ECE5D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#232B14]"
                                    aria-expanded={accountMenuOpen}
                                    aria-haspopup="menu"
                                >
                                    <span className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-[#5C6F2B] text-sm font-semibold text-[#F5EFE3]">
                                        {getInitials(activeUser.name)}
                                    </span>
                                    <span className="text-[15px] font-medium text-[#232B14]">{activeUser.name}</span>
                                    <ChevronDown className="h-4 w-4 text-[#5E6452]" aria-hidden="true" />
                                </button>

                                <AnimatePresence>
                                    {accountMenuOpen && (
                                        <motion.div
                                            initial={{ opacity: 0, y: 6, scale: 0.98 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 4, scale: 0.98 }}
                                            transition={{ duration: 0.22, ease: ORGANIC_EASE }}
                                            role="menu"
                                            className="absolute right-0 mt-1.5 w-60 rounded-xl border border-[#D8C9A8] bg-[#F5EFE3] p-2 shadow-lg"
                                        >
                                            <div className="border-b border-[#D8C9A8] px-3 py-2">
                                                <p className="text-sm font-semibold text-[#232B14]">
                                                    {activeUser.name}
                                                </p>
                                                <p className="text-xs text-[#5E6452]">
                                                    {isAdmin ? 'Admin / Penyuluh Dinas' : 'Petani / Poktan'} ·{' '}
                                                    {activeUser.region}
                                                </p>
                                            </div>
                                            <Link
                                                href="/"
                                                className="mt-1 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#232B14] hover:bg-[#ECE5D2]"
                                                role="menuitem"
                                            >
                                                <Home className="h-4 w-4 text-[#5E6452]" aria-hidden="true" />
                                                Beranda publik
                                            </Link>
                                            <Link
                                                href="/login"
                                                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#232B14] hover:bg-[#ECE5D2]"
                                                role="menuitem"
                                            >
                                                <Map className="h-4 w-4 text-[#5E6452]" aria-hidden="true" />
                                                Ganti akun demo
                                            </Link>
                                            <button
                                                type="button"
                                                onClick={handleLogout}
                                                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-[#C94A38] hover:bg-[#ECE5D2]"
                                                role="menuitem"
                                            >
                                                <LogOut className="h-4 w-4" aria-hidden="true" />
                                                Keluar
                                            </button>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>

                            <button
                                type="button"
                                onClick={() => setMobileMenuOpen((prev) => !prev)}
                                className="flex h-11 w-11 items-center justify-center rounded-lg text-[#232B14] hover:bg-[#ECE5D2] md:hidden"
                                aria-label={mobileMenuOpen ? 'Tutup menu' : 'Buka menu'}
                                aria-controls={mobileMenuOpen ? 'app-mobile-menu' : undefined}
                                aria-expanded={mobileMenuOpen}
                            >
                                <MenuToggleIcon open={mobileMenuOpen} className="size-5" />
                            </button>
                        </div>
                    </div>

                    {/* Mobile Navigation Drawer */}
                    <AnimatePresence>
                        {mobileMenuOpen && (
                            <motion.div
                                id="app-mobile-menu"
                                initial={{ opacity: 0, y: -6, scale: 0.985 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -4, scale: 0.99 }}
                                transition={{ duration: 0.26, ease: ORGANIC_EASE }}
                                className="origin-top overflow-hidden border-b border-sand bg-ivory px-4 py-3 md:hidden"
                            >
                                <div className="mb-3 flex items-center gap-3 rounded-lg bg-[#ECE5D2] px-3 py-2.5">
                                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#5C6F2B] text-xs font-semibold text-[#F5EFE3]">
                                        {getInitials(activeUser.name)}
                                    </span>
                                    <div>
                                        <p className="text-sm font-semibold text-[#232B14]">{activeUser.name}</p>
                                        <p className="text-xs text-[#5E6452]">
                                            {isAdmin ? 'Admin / Penyuluh' : 'Petani'} · {activeUser.region}
                                        </p>
                                    </div>
                                </div>
                                <nav className="flex flex-col gap-1" aria-label="Menu ponsel">
                                    {navItems.map((item) => {
                                        const Icon = item.icon;
                                        const isActive = activeNav === item.key;
                                        return (
                                            <Link
                                                key={item.key}
                                                href={item.href}
                                                onClick={() => setMobileMenuOpen(false)}
                                                aria-current={isActive ? 'page' : undefined}
                                                className={`flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium ${
                                                    isActive
                                                        ? 'bg-[#5C6F2B] text-[#F5EFE3]'
                                                        : 'text-[#232B14] hover:bg-[#ECE5D2]'
                                                }`}
                                            >
                                                <Icon className="h-4 w-4" aria-hidden="true" />
                                                {item.label}
                                            </Link>
                                        );
                                    })}
                                    <div className="my-1 h-px bg-[#D8C9A8]" />
                                    <Link
                                        href="/"
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="flex h-11 items-center gap-3 rounded-lg px-3 text-sm text-[#232B14] hover:bg-[#ECE5D2]"
                                    >
                                        <Home className="h-4 w-4 text-[#5E6452]" aria-hidden="true" />
                                        Beranda publik
                                    </Link>
                                    <div className="py-1">
                                        <PushNotificationMenu isAdmin={isAdmin} variant="mobile" />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleLogout}
                                        className="flex h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-[#C94A38] hover:bg-[#ECE5D2]"
                                    >
                                        <LogOut className="h-4 w-4" aria-hidden="true" />
                                        Keluar
                                    </button>
                                </nav>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </header>

                {!feedback && props.flash?.success && (
                    <div className="border-b border-[#5C6F2B]/30 bg-[#E5EBD8] px-4 py-2 text-center text-sm font-medium text-[#232B14]">
                        {props.flash.success}
                    </div>
                )}
                {!feedback && props.flash?.error && (
                    <div className="border-b border-[#C94A38]/30 bg-[#F9E4E0] px-4 py-2 text-center text-sm font-medium text-[#7A3023]">
                        {props.flash.error}
                    </div>
                )}

                <main className={fullHeight ? 'min-h-0 flex-1' : 'flex-1'}>{children}</main>
                {feedback && <MutationToast notice={feedback.notice} onDismiss={feedback.clear} />}
            </div>
        </TaniMotionProvider>
    );
}
