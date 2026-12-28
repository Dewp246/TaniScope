import { CircleAlert, LoaderCircle, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { MutationNotice } from '../../lib/inertiaMutationErrors';
import { ORGANIC_EASE } from './MotionPrimitives';

const appearance = {
    pending: { label: 'Sedang diproses', tint: 'border-[#D8C9A8] text-charcoal' },
    success: { label: 'Berhasil', tint: 'border-[#5C6F2B]/40 text-olive-dark' },
    error: { label: 'Perlu diperiksa', tint: 'border-[#C94A38]/45 text-[#7A3023]' },
};

export function MutationToast({ notice, onDismiss }: { notice: MutationNotice | null; onDismiss: () => void }) {
    const reducedMotion = useReducedMotion();

    return (
        <>
            <p role="status" aria-atomic="true" className="sr-only">
                {notice && notice.kind !== 'error' ? notice.message : ''}
            </p>
            <p role="alert" aria-atomic="true" className="sr-only">
                {notice?.kind === 'error' ? notice.message : ''}
            </p>
            <div className="pointer-events-none fixed inset-x-4 top-20 z-[90] print:hidden sm:right-6 sm:left-auto sm:w-[22rem]">
                <AnimatePresence initial={false} mode="popLayout">
                    {notice && (
                        <motion.div
                            key={notice.kind}
                            initial={{ opacity: 0, y: reducedMotion ? 0 : -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: reducedMotion ? 0 : -5 }}
                            transition={{ duration: reducedMotion ? 0 : 0.26, ease: ORGANIC_EASE }}
                            className={`pointer-events-auto relative flex items-start gap-3 rounded-xl border bg-ivory px-4 py-3 shadow-[0_8px_28px_rgba(35,43,20,0.15)] ${appearance[notice.kind].tint}`}
                        >
                            {notice.kind === 'pending' && (
                                <LoaderCircle
                                    aria-hidden="true"
                                    className="mt-1 size-4 shrink-0 motion-safe:animate-spin"
                                />
                            )}
                            {notice.kind === 'error' && (
                                <CircleAlert aria-hidden="true" className="mt-1 size-4 shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold">{appearance[notice.kind].label}</p>
                                <p className="mt-0.5 break-words text-sm text-charcoal">{notice.message}</p>
                            </div>
                            {notice.kind !== 'pending' && (
                                <button
                                    type="button"
                                    onClick={onDismiss}
                                    aria-label="Tutup notifikasi"
                                    className="-my-1 -mr-1 flex size-11 shrink-0 items-center justify-center rounded-lg text-charcoal/80 hover:bg-ivory-soft focus-visible:outline-2 focus-visible:outline-olive-dark"
                                >
                                    <X aria-hidden="true" className="size-4" />
                                </button>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </>
    );
}
