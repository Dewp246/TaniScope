import type { VisitOptions } from '@inertiajs/core';
import { useEffect, useState } from 'react';

export interface MutationNotice {
    kind: 'pending' | 'success' | 'error';
    message: string;
}

interface MutationMessages {
    pending: string;
    success: string;
    error: string;
}

function validationMessage(errors: unknown): string {
    if (!errors || typeof errors !== 'object') return '';

    const messages: unknown[] = Object.values(errors);
    return messages
        .flat()
        .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
        .join(' ');
}

export function inertiaMutationErrors(
    showError: (message: string) => void,
    fallback: string,
): Pick<VisitOptions, 'onError' | 'onHttpException' | 'onNetworkError'> {
    return {
        onError: (errors) => showError(validationMessage(errors) || fallback),
        onHttpException: ({ status, data }) => {
            const body = status === 422 && typeof data === 'object' && data ? data : {};
            showError(validationMessage(body.errors) || (typeof body.message === 'string' ? body.message : fallback));
            return false;
        },
        onNetworkError: () => {
            showError('Koneksi terputus. Periksa data sebelum mencoba lagi.');
            return false;
        },
    };
}

export function useMutationFeedback() {
    const [notice, setNotice] = useState<MutationNotice | null>(null);

    useEffect(() => {
        if (notice?.kind !== 'success') return;

        const timer = window.setTimeout(() => setNotice((current) => (current === notice ? null : current)), 5500);
        return () => window.clearTimeout(timer);
    }, [notice]);

    const clear = () => setNotice((current) => (current?.kind === 'pending' ? current : null));
    const success = (message: string) => setNotice({ kind: 'success', message });
    const error = (message: string) => setNotice({ kind: 'error', message });

    const visit = (
        messages: MutationMessages,
        afterSuccess?: () => void,
        showFormError?: (message: string) => void,
    ): VisitOptions => ({
        ...inertiaMutationErrors((message) => {
            showFormError?.(message);
            error(message);
        }, messages.error),
        onStart: () => setNotice({ kind: 'pending', message: messages.pending }),
        onSuccess: () => {
            afterSuccess?.();
            success(messages.success);
        },
        onFinish: () => setNotice((current) => (current?.kind === 'pending' ? null : current)),
    });

    return { notice, clear, success, error, visit, pending: notice?.kind === 'pending' };
}
