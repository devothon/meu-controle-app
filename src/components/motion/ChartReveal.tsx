import { motion, useInView } from 'framer-motion';
import React, { useRef } from 'react';
import { useAppMotion } from './useAppMotion';

interface ChartRevealProps {
  minHeight: number | string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Reserva a altura do gráfico para evitar pulos de layout durante a rolagem
 * e monta o gráfico apenas quando entra na área visível (once: true).
 */
export function ChartReveal({ minHeight, className = '', children }: ChartRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { reducedMotion } = useAppMotion();
  const isInView = useInView(ref, { once: true, amount: 0.25 });
  const shouldRender = isInView || reducedMotion;

  const resolvedHeight = typeof minHeight === 'number' ? `${minHeight}px` : minHeight;

  return (
    <div
      ref={ref}
      style={{ height: resolvedHeight, minHeight: resolvedHeight }}
      className={`w-full ${className}`}
    >
      {shouldRender && (
        <motion.div
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.22, ease: 'easeOut' }}
          className="w-full h-full relative"
        >
          {children}
        </motion.div>
      )}
    </div>
  );
}
