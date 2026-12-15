import { motion } from 'framer-motion';
import React from 'react';
import { EASE_OUT_FAST, SPRING_BAR, useAppMotion } from './useAppMotion';

export function StaggerGroup({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { reducedMotion } = useAppMotion();

  return (
    <motion.div
      initial={reducedMotion ? false : 'hidden'}
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: reducedMotion ? 0 : 0.04,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { reducedMotion } = useAppMotion();

  return (
    <motion.div
      variants={{
        hidden: reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 },
        visible: {
          opacity: 1,
          y: 0,
          transition: reducedMotion ? { duration: 0 } : EASE_OUT_FAST,
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface GpuProgressBarProps {
  percentage: number;
  barClassName: string;
  trackClassName?: string;
  trackStyle?: React.CSSProperties;
  heightClassName?: string;
}

/**
 * Barra de progresso animada exclusivamente via GPU (transform: translateX)
 * para fluidez em 60fps sem recalcular layout a cada frame.
 */
export function GpuProgressBar({
  percentage,
  barClassName,
  trackClassName = 'bg-subtle',
  trackStyle,
  heightClassName = 'h-3',
}: GpuProgressBarProps) {
  const { reducedMotion } = useAppMotion();
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percentage) ? percentage : 0));

  return (
    <div
      className={`w-full ${heightClassName} ${trackClassName} rounded-full overflow-hidden`}
      style={trackStyle}
    >
      <motion.div
        className={`w-full h-full rounded-full ${barClassName}`}
        initial={reducedMotion ? false : { x: '-100%' }}
        animate={{ x: `${clamped - 100}%` }}
        transition={reducedMotion ? { duration: 0 } : SPRING_BAR}
      />
    </div>
  );
}
