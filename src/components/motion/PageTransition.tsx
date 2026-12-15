import { AnimatePresence, motion } from 'framer-motion';
import React from 'react';
import { EASE_OUT_FAST, useAppMotion } from './useAppMotion';

interface PageTransitionProps {
  tabKey: string;
  children: React.ReactNode;
}

export function PageTransition({ tabKey, children }: PageTransitionProps) {
  const { reducedMotion } = useAppMotion();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={tabKey}
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
        transition={reducedMotion ? { duration: 0 } : EASE_OUT_FAST}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
