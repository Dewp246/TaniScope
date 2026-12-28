import { usePage } from '@inertiajs/react';
import { Bell, BellOff, BellRing, Loader2, Radio, Send } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import {
    broadcastWeatherPush,
    getPushStatus,
    isIosSafari,
    sendTestWeatherPush,
    subscribeToWeatherPush,
    unsubscribeFromWeatherPush,
} from '../../lib/webPush';
import type { PushStatus } from '../../lib/webPush';
import { ORGANIC_EASE } from './MotionPrimitives';

interface PushSharedProps {
    push?: {
        vapid_public_key?: string | null;
        configured?: boolean;
    };
    [key: string]: unknown;
}

interface PushNotificationMenuProps {
    isAdmin: boolean;
    variant?: 'header' | 'mobile';
}

export function PushNotificationMenu({ isAdmin, variant = 'header' }: PushNotificationMenuProps) {
    const { props } = usePage<PushSharedProps>();
    const vapidPublicKey = props.push?.vapid_public_key ?? null;
    const isConfigured = Boolean(props.push?.configured && vapidPublicKey);

    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState<PushStatus>({
        supported: true,
        permission: 'default',
        subscribed: false,
    });
    const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let active = true;
        void getPushStatus().then((next) => {
            if (active) setStatus(next);
        });
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        if (variant !== 'header' || !open) return;
        function handleClickOutside(event: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [open, variant]);

    const handleEnable = async () => {
        if (!vapidPublicKey) {
            setFeedback({ ok: false, text: 'Kunci VAPID belum dikonfigurasi di server.' });
            return;
        }
        setBusy(true);
        setFeedback(null);
        const result = await subscribeToWeatherPush(vapidPublicKey);
        const updated = await getPushStatus();
        setStatus(updated);
        setFeedback({ ok: result.ok, text: result.message });
        setBusy(false);
    };

    const handleDisable = async () => {
        setBusy(true);
        setFeedback(null);
        const result = await unsubscribeFromWeatherPush();
        const updated = await getPushStatus();
        setStatus(updated);
        setFeedback({ ok: result.ok, text: result.message });
        setBusy(false);
    };

    const handleTest = async () => {
        setBusy(true);
        setFeedback(null);
        const result = await sendTestWeatherPush();
        setFeedback({ ok: result.ok, text: result.message });
        setBusy(false);
    };

    const handleBroadcast = async () => {
        setBusy(true);
        setFeedback(null);
        const result = await broadcastWeatherPush();
        setFeedback({ ok: result.ok, text: result.message });
        setBusy(false);
    };

    const statusText = !status.supported
        ? 'Tidak didukung browser'
        : status.permission === 'denied'
          ? 'Izin diblokir browser'
          : status.subscribed
            ? 'Aktif di perangkat ini'
            : 'Belum aktif';

    const panelContent = (
        <div className="space-y-3">
            <div className="flex items-start justify-between gap-2 border-b border-[#D8C9A8] pb-2.5">
                <div>
                    <p className="text-sm font-semibold text-[#232B14]">Peringatan Cuaca</p>
                    <p className="text-xs text-[#5E6452]">{statusText}</p>
                </div>
                <span
                    className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                        status.subscribed
                            ? 'bg-[#5C6F2B]'
                            : status.permission === 'denied'
                              ? 'bg-[#C94A38]'
                              : 'bg-[#D8C9A8]'
                    }`}
                    aria-hidden="true"
                />
            </div>

            {!isConfigured && (
                <p className="rounded-lg bg-[#EDE3CD] px-2.5 py-2 text-xs text-[#7A3023]">
                    Kunci VAPID belum diisi di `.env` server. Hubungi admin untuk mengaktifkan Web Push.
                </p>
            )}

            {isIosSafari() && (
                <p className="rounded-lg bg-[#EDE3CD] px-2.5 py-2 text-xs text-[#232B14]">
                    Di iPhone/iPad, ketuk <strong>Bagikan → Tambahkan ke Layar Utama</strong> dulu agar popup notifikasi
                    dapat masuk.
                </p>
            )}

            {status.supported && status.permission !== 'denied' && (
                <div className="flex flex-col gap-2">
                    {status.subscribed ? (
                        <>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleTest()}
                                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#5C6F2B] px-3 text-xs font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23] disabled:opacity-60"
                            >
                                {busy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                Kirim tes notifikasi
                            </button>
                            {isAdmin && (
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleBroadcast()}
                                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#DE802B] bg-[#DE802B]/15 px-3 text-xs font-semibold text-[#7A3E12] transition hover:bg-[#DE802B]/25 disabled:opacity-60"
                                >
                                    <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                                    Kirim peringatan cuaca aktif
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDisable()}
                                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg text-xs font-medium text-[#C94A38] transition hover:bg-[#ECE5D2] disabled:opacity-60"
                            >
                                <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                                Matikan notifikasi
                            </button>
                        </>
                    ) : (
                        <button
                            type="button"
                            disabled={busy || !isConfigured}
                            onClick={() => void handleEnable()}
                            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#5C6F2B] px-3 text-xs font-semibold text-[#F5EFE3] transition hover:bg-[#4C5D23] disabled:opacity-50"
                        >
                            {busy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                                <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            Aktifkan notifikasi cuaca
                        </button>
                    )}
                </div>
            )}

            {feedback && (
                <p
                    role="status"
                    className={`rounded-lg px-2.5 py-2 text-xs font-medium ${
                        feedback.ok ? 'bg-[#E5EBD8] text-[#232B14]' : 'bg-[#F9E4E0] text-[#7A3023]'
                    }`}
                >
                    {feedback.text}
                </p>
            )}
        </div>
    );

    if (variant === 'mobile') {
        return <div className="rounded-xl border border-[#D8C9A8] bg-[#ECE5D2]/60 p-3">{panelContent}</div>;
    }

    return (
        <div ref={containerRef} className="relative hidden md:block">
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-label="Pengaturan notifikasi cuaca"
                aria-expanded={open}
                className="relative flex h-10 w-10 items-center justify-center rounded-lg text-[#232B14] transition-colors hover:bg-[#ECE5D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#232B14]"
            >
                {status.subscribed ? (
                    <BellRing className="h-[19px] w-[19px] text-[#5C6F2B]" aria-hidden="true" />
                ) : (
                    <Bell className="h-[19px] w-[19px] text-[#5E6452]" aria-hidden="true" />
                )}
                {status.subscribed && (
                    <span
                        className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#5C6F2B] ring-2 ring-[#F5EFE3]"
                        aria-hidden="true"
                    />
                )}
            </button>

            <AnimatePresence>
                {open && (
                    <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.98 }}
                        transition={{ duration: 0.2, ease: ORGANIC_EASE }}
                        className="absolute right-0 mt-1.5 w-72 rounded-xl border border-[#D8C9A8] bg-[#F5EFE3] p-3.5 shadow-lg"
                    >
                        {panelContent}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
