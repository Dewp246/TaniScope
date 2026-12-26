import { useEffect, useRef } from 'react';
import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { formatNumberId } from '../../lib/formatters';
import { ORGANIC_EASE } from '../ui/MotionPrimitives';

export function CountUpValue({
    value,
    format = formatNumberId,
}: {
    value: number;
    format?: (value: number) => string;
}) {
    const ref = useRef<HTMLSpanElement>(null);
    const inView = useInView(ref, { once: true });
    const reducedMotion = useReducedMotion();
    const number = useMotionValue(0);
    const text = useTransform(number, format);
    const finalText = format(value);

    useEffect(() => {
        if (reducedMotion) {
            number.jump(value);
            return;
        }
        if (!inView || number.get() === value) return;

        const animation = animate(number, value, { duration: 0.6, ease: ORGANIC_EASE });
        return () => animation.stop();
    }, [inView, number, reducedMotion, value]);

    if (reducedMotion) return <span ref={ref}>{finalText}</span>;

    return (
        <span ref={ref}>
            <span className="sr-only print:not-sr-only">{finalText}</span>
            <motion.span aria-hidden="true" className="print:hidden">{text}</motion.span>
        </span>
    );
}
