export interface PushStatus {
    supported: boolean;
    permission: NotificationPermission | 'unsupported';
    subscribed: boolean;
}

export interface PushActionResult {
    ok: boolean;
    message: string;
}

export function isWebPushSupported(): boolean {
    return (
        typeof window !== 'undefined' &&
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window
    );
}

export function isIosSafari(): boolean {
    if (typeof window === 'undefined') return false;
    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    return isIos && !isStandalone;
}

function getXsrfToken(): string | null {
    if (typeof document === 'undefined') return null;
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : null;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const buffer = new ArrayBuffer(rawData.length);
    const outputArray = new Uint8Array(buffer);
    for (let i = 0; i < rawData.length; i += 1) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

function jsonHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
    };
    const token = getXsrfToken();
    if (token) {
        headers['X-XSRF-TOKEN'] = token;
    }
    return headers;
}

export async function getPushStatus(): Promise<PushStatus> {
    if (!isWebPushSupported()) {
        return {
            supported: false,
            permission: 'unsupported',
            subscribed: false,
        };
    }

    const permission = Notification.permission;
    try {
        const registration = await navigator.serviceWorker.getRegistration('/sw.js');
        if (!registration) {
            return { supported: true, permission, subscribed: false };
        }
        const subscription = await registration.pushManager.getSubscription();
        return { supported: true, permission, subscribed: Boolean(subscription) };
    } catch {
        return { supported: true, permission, subscribed: false };
    }
}

export async function subscribeToWeatherPush(vapidPublicKey: string): Promise<PushActionResult> {
    if (!isWebPushSupported()) {
        return {
            ok: false,
            message: 'Browser ini belum mendukung Web Push Notification.',
        };
    }

    try {
        const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        await navigator.serviceWorker.ready;

        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
            return {
                ok: false,
                message: 'Izin notifikasi ditolak. Aktifkan izin notifikasi di pengaturan browser.',
            };
        }

        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
            subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
            });
        }

        const serialized = subscription.toJSON();
        const endpoint = serialized.endpoint;
        const p256dh = serialized.keys?.p256dh;
        const auth = serialized.keys?.auth;

        if (!endpoint || !p256dh || !auth) {
            return {
                ok: false,
                message: 'Gagal membaca kunci langganan push dari browser.',
            };
        }

        const response = await fetch('/push/subscribe', {
            method: 'POST',
            credentials: 'same-origin',
            headers: jsonHeaders(),
            body: JSON.stringify({
                endpoint,
                p256dh,
                auth,
                user_agent: navigator.userAgent.slice(0, 480),
            }),
        });

        if (!response.ok) {
            return {
                ok: false,
                message: 'Gagal menyimpan langganan notifikasi ke server.',
            };
        }

        return {
            ok: true,
            message: 'Notifikasi cuaca aktif di perangkat ini!',
        };
    } catch {
        return {
            ok: false,
            message: 'Terjadi kesalahan saat mengaktifkan notifikasi cuaca.',
        };
    }
}

export async function unsubscribeFromWeatherPush(): Promise<PushActionResult> {
    if (!isWebPushSupported()) {
        return { ok: false, message: 'Browser ini tidak mendukung Web Push.' };
    }

    try {
        const registration = await navigator.serviceWorker.getRegistration('/sw.js');
        const subscription = registration ? await registration.pushManager.getSubscription() : null;

        if (subscription) {
            const endpoint = subscription.endpoint;
            await fetch('/push/subscribe', {
                method: 'DELETE',
                credentials: 'same-origin',
                headers: jsonHeaders(),
                body: JSON.stringify({ endpoint }),
            }).catch(() => undefined);
            await subscription.unsubscribe();
        }

        return {
            ok: true,
            message: 'Notifikasi cuaca dimatikan di perangkat ini.',
        };
    } catch {
        return {
            ok: false,
            message: 'Gagal mematikan notifikasi cuaca.',
        };
    }
}

export async function sendTestWeatherPush(): Promise<PushActionResult> {
    try {
        const response = await fetch('/push/test', {
            method: 'POST',
            credentials: 'same-origin',
            headers: jsonHeaders(),
        });

        if (!response.ok) {
            return { ok: false, message: 'Gagal mengirim notifikasi uji coba.' };
        }

        const data = (await response.json()) as {
            sent: number;
            failed: number;
            configured: boolean;
            subscriptions_count: number;
        };

        if (!data.configured) {
            return {
                ok: false,
                message: 'Kunci VAPID belum diisi di file .env server.',
            };
        }

        if (data.subscriptions_count === 0) {
            return {
                ok: false,
                message: 'Perangkat ini belum terdaftar. Klik Aktifkan terlebih dahulu.',
            };
        }

        if (data.sent > 0) {
            return {
                ok: true,
                message: `Tes notifikasi terkirim ke ${data.sent} perangkat!`,
            };
        }

        return {
            ok: false,
            message: 'Notifikasi gagal terkirim ke browser tujuan.',
        };
    } catch {
        return { ok: false, message: 'Tidak dapat menghubungi server notifikasi.' };
    }
}

export async function broadcastWeatherPush(): Promise<PushActionResult> {
    try {
        const response = await fetch('/push/broadcast-weather', {
            method: 'POST',
            credentials: 'same-origin',
            headers: jsonHeaders(),
        });

        if (!response.ok) {
            return { ok: false, message: 'Gagal menyiarkan peringatan cuaca.' };
        }

        const data = (await response.json()) as {
            alert_fields: number;
            sent: number;
            configured: boolean;
        };

        if (!data.configured) {
            return {
                ok: false,
                message: 'Kunci VAPID belum diisi di file .env server.',
            };
        }

        if (data.alert_fields === 0) {
            return {
                ok: true,
                message: 'Saat ini tidak ada petak dengan peringatan cuaca aktif.',
            };
        }

        return {
            ok: true,
            message: `Peringatan dari ${data.alert_fields} petak dikirim (${data.sent} perangkat).`,
        };
    } catch {
        return { ok: false, message: 'Tidak dapat menghubungi server notifikasi.' };
    }
}
