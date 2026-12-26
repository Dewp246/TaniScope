import { lazy, Suspense, useEffect, useState } from 'react';
import type { FieldItem, MarketPriceItem } from '../types/taniscope';
import Home from './Home';

const Login = lazy(() => import('./Login'));
const Register = lazy(() => import('./Register'));
const MapPage = lazy(() => import('./Map'));
const Dashboard = lazy(() => import('./Dashboard'));
const Prices = lazy(() => import('./Prices'));

interface WelcomeProps {
    laravelVersion?: string;
    fields?: FieldItem[];
    market_prices?: MarketPriceItem[];
}

export default function Welcome({ fields, market_prices }: WelcomeProps) {
    const [previewTarget, setPreviewTarget] = useState<string | null>(null);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        const preview = params.get('preview');
        if (preview) {
            setPreviewTarget(preview);
        }
    }, []);

    if (previewTarget === 'login') {
        return (
            <Suspense fallback={<div className="min-h-screen bg-[#F5EFE3]" />}>
                <Login demo_enabled={true} />
            </Suspense>
        );
    }
    if (previewTarget === 'register') {
        return (
            <Suspense fallback={<div className="min-h-screen bg-[#F5EFE3]" />}>
                <Register />
            </Suspense>
        );
    }
    if (previewTarget === 'map') {
        return (
            <Suspense fallback={<div className="min-h-screen bg-[#F5EFE3]" />}>
                <MapPage />
            </Suspense>
        );
    }
    if (previewTarget === 'dashboard') {
        return (
            <Suspense fallback={<div className="min-h-screen bg-[#F5EFE3]" />}>
                <Dashboard />
            </Suspense>
        );
    }
    if (previewTarget === 'prices') {
        return (
            <Suspense fallback={<div className="min-h-screen bg-[#F5EFE3]" />}>
                <Prices />
            </Suspense>
        );
    }

    return <Home fields={fields} market_prices={market_prices} />;
}
