import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { MAX_PODIUM_EVENT } from '../../utils/soundEngine';
import { SPRING_SNAPPY, useAppMotion } from '../motion/useAppMotion';

interface MaxPodiumBannerProps {
  maxEnabled?: boolean;
}

const BANNER_DURATION_MS = 2400;

export function MaxPodiumBanner({ maxEnabled = true }: MaxPodiumBannerProps) {
  const { reducedMotion } = useAppMotion();
  const [visible, setVisible] = useState(false);
  const [triggerId, setTriggerId] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePodium = () => {
      if (!maxEnabled) return;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      setTriggerId((n) => n + 1);
      setVisible(true);
      timerRef.current = window.setTimeout(() => {
        setVisible(false);
        timerRef.current = null;
      }, BANNER_DURATION_MS);
    };

    window.addEventListener(MAX_PODIUM_EVENT, handlePodium);
    return () => {
      window.removeEventListener(MAX_PODIUM_EVENT, handlePodium);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [maxEnabled]);

  return (
    <div
      aria-live="polite"
      className="fixed inset-x-0 top-0 z-[70] pointer-events-none flex justify-center px-3 pt-safe"
    >
      <AnimatePresence mode="wait">
        {visible && maxEnabled && (
          <motion.div
            key={triggerId}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -16, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.95 }}
            transition={reducedMotion ? { duration: 0.12 } : SPRING_SNAPPY}
            role="status"
            className="mt-3 sm:mt-4 pointer-events-none inline-flex items-center gap-2 rounded-full bg-card border-2 border-accent shadow-2xl px-4 py-2 text-xs sm:text-sm font-extrabold tracking-tight text-ink whitespace-nowrap max-w-full"
          >
            <span>🏁 TU TU TU TU... PÓDIO DO MAX!</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
