import '../css/app.css';
import { createInertiaApp, router } from '@inertiajs/react';

void createInertiaApp({
    serverHead: true,
    progress: {
        color: '#DE802B',
    },
});

if (typeof window !== 'undefined') {
    let currentPath = window.location.pathname;
    let entrance: Animation | undefined;
    const removeNavigateListener = router.on('navigate', ({ detail }) => {
        const nextPath = new URL(detail.page.url, window.location.href).pathname;
        if (nextPath === currentPath) return;

        currentPath = nextPath;
        entrance?.cancel();
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        entrance = document.getElementById('app')?.animate(
            { opacity: [0.72, 1] },
            { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
    });

    import.meta.hot?.dispose(() => {
        removeNavigateListener();
        entrance?.cancel();
    });
}

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
