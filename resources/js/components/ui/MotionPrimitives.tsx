import { useEffect, useRef } from 'react';
import type { ReactNode, Ref } from 'react';
import { AnimatePresence, MotionConfig, motion, useAnimate, useReducedMotion } from 'motion/react';

export const ORGANIC_EASE = [0.22, 1, 0.36, 1] as const;
export const CHART_VIEWPORT = { once: true, amount: 0.6 } as const;
export const CHART_REVEAL = { duration: 1.2, delay: 0.12, ease: 'easeInOut' } as const;

export function TaniMotionProvider({ children }: { children: ReactNode }) {
    return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function useFilterTransition<Element extends HTMLElement>(filterKey: string) {
    const [scope, animate] = useAnimate<Element>();
    const previousFilter = useRef(filterKey);
    const reducedMotion = useReducedMotion();

    useEffect(() => {
        if (filterKey === previousFilter.current) return;

        previousFilter.current = filterKey;
        if (reducedMotion || !scope.current) return;

        const transition = animate(scope.current, { opacity: [0.68, 1] }, { duration: 0.22, ease: ORGANIC_EASE });
        return () => transition.cancel();
    }, [animate, filterKey, reducedMotion, scope]);

    return scope;
}

export function MenuToggleIcon({ open, className }: { open: boolean; className: string }) {
    const reducedMotion = useReducedMotion();
    const transition = { duration: reducedMotion ? 0 : 0.26, ease: ORGANIC_EASE };

    return (
        <svg
            aria-hidden="true"
            className={className}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
        >
            <motion.path initial={false} animate={{ d: open ? 'M6 6 L18 18' : 'M4 6 L20 6' }} transition={transition} />
            <motion.path initial={false} d="M4 12 L20 12" animate={{ opacity: open ? 0 : 1 }} transition={transition} />
            <motion.path
                initial={false}
                animate={{ d: open ? 'M6 18 L18 6' : 'M4 18 L20 18' }}
                transition={transition}
            />
        </svg>
    );
}

export function FadeRise({
    children,
    className = '',
    delay = 0,
    y = 14,
}: {
    children: ReactNode;
    className?: string;
    delay?: number;
    y?: number;
}) {
    return (
        <motion.div
            initial={{ opacity: 0, y }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, delay, ease: ORGANIC_EASE }}
            className={className}
        >
            {children}
        </motion.div>
    );
}

export function ScrollReveal({
    children,
    className = '',
    delay = 0,
}: {
    children: ReactNode;
    className?: string;
    delay?: number;
}) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.42, delay, ease: ORGANIC_EASE }}
            className={className}
        >
            {children}
        </motion.div>
    );
}

export function StaggerContainer({
    children,
    className = '',
    staggerDelay = 0.05,
    ref,
}: {
    children: ReactNode;
    className?: string;
    staggerDelay?: number;
    ref?: Ref<HTMLDivElement>;
}) {
    return (
        <motion.div
            ref={ref}
            initial="hidden"
            animate="visible"
            variants={{
                hidden: {},
                visible: {
                    transition: {
                        staggerChildren: staggerDelay,
                    },
                },
            }}
            className={className}
        >
            {children}
        </motion.div>
    );
}

export function StaggerItem({ children, className = '' }: { children: ReactNode; className?: string }) {
    return (
        <motion.div
            variants={{
                hidden: { opacity: 0, y: 10 },
                visible: {
                    opacity: 1,
                    y: 0,
                    transition: { duration: 0.32, ease: ORGANIC_EASE },
                },
            }}
            className={className}
        >
            {children}
        </motion.div>
    );
}

export function SidePanelTransition({
    isOpen,
    children,
    className = '',
}: {
    isOpen: boolean;
    children: ReactNode;
    className?: string;
}) {
    return (
        <AnimatePresence mode="wait">
            {isOpen && (
                <motion.aside
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{
                        duration: 0.22,
                        ease: ORGANIC_EASE,
                    }}
                    className={className}
                >
                    {children}
                </motion.aside>
            )}
        </AnimatePresence>
    );
}

export function ModalShell({
    isOpen,
    onClose,
    children,
    labelledBy,
    maxWidthClass = 'max-w-[504px]',
}: {
    isOpen: boolean;
    onClose: () => void;
    children: ReactNode;
    labelledBy?: string;
    maxWidthClass?: string;
}) {
    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.22, ease: ORGANIC_EASE }}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-[#232B14]/45 p-4 backdrop-blur-[2px]"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={labelledBy}
                    onClick={(e) => {
                        if (e.target === e.currentTarget) onClose();
                    }}
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.97, y: 6 }}
                        transition={{ duration: 0.22, ease: ORGANIC_EASE }}
                        className={`w-full ${maxWidthClass} rounded-2xl border border-[#D8C9A8] bg-[#F5EFE3] p-6 shadow-xl`}
                    >
                        {children}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
