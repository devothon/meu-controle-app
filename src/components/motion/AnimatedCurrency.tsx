import { animate } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { formatCurrency, MASKED_CURRENCY } from '../../utils/format';
import { useAppMotion } from './useAppMotion';

interface AnimatedCurrencyProps {
  value: number;
  privacyMode?: boolean;
  prefix?: string;
  className?: string;
}

/**
 * Interpola suavemente valores em R$ direto no DOM sem re-renders por frame.
 * Quando privacyMode === true, exibe R$ •••• imediatamente sem vazar números.
 */
export function AnimatedCurrency({
  value,
  privacyMode = false,
  prefix = '',
  className = '',
}: AnimatedCurrencyProps) {
  const { reducedMotion } = useAppMotion();
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const prevValueRef = useRef<number>(value);
  const wasHiddenRef = useRef<boolean>(privacyMode);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const privacyRef = useRef<boolean>(privacyMode);
  privacyRef.current = privacyMode;

  useEffect(() => {
    const safeVal = Number.isFinite(value) ? value : 0;

    if (privacyMode) {
      controlsRef.current?.stop();
      controlsRef.current = null;
      prevValueRef.current = safeVal;
      wasHiddenRef.current = true;
      return;
    }

    const el = spanRef.current;
    if (!el) return;

    const from = prevValueRef.current;
    const justRevealed = wasHiddenRef.current;
    wasHiddenRef.current = false;

    if (reducedMotion || justRevealed || Math.abs(from - safeVal) < 0.005) {
      el.textContent = `${prefix}${formatCurrency(safeVal, false)}`;
      prevValueRef.current = safeVal;
      return;
    }

    controlsRef.current?.stop();
    const controls = animate(from, safeVal, {
      duration: 0.36,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        if (privacyRef.current || !spanRef.current) return;
        spanRef.current.textContent = `${prefix}${formatCurrency(latest, false)}`;
      },
      onComplete: () => {
        if (privacyRef.current || !spanRef.current) return;
        spanRef.current.textContent = `${prefix}${formatCurrency(safeVal, false)}`;
        prevValueRef.current = safeVal;
        controlsRef.current = null;
      },
    });
    controlsRef.current = controls;

    prevValueRef.current = safeVal;

    return () => {
      controls.stop();
      if (controlsRef.current === controls) {
        controlsRef.current = null;
      }
    };
  }, [value, privacyMode, prefix, reducedMotion]);

  if (privacyMode) {
    return (
      <span key="masked" className={`tabular-nums ${className}`}>
        {`${prefix}${MASKED_CURRENCY}`}
      </span>
    );
  }

  return (
    <span key="visible" ref={spanRef} className={`tabular-nums ${className}`}>
      {`${prefix}${formatCurrency(value, false)}`}
    </span>
  );
}
