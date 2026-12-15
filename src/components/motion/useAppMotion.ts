import { Transition, useReducedMotion } from 'framer-motion';

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 36,
};

export const SPRING_BAR: Transition = {
  type: 'spring',
  stiffness: 260,
  damping: 30,
};

export const EASE_OUT_FAST: Transition = {
  duration: 0.2,
  ease: [0.22, 1, 0.36, 1],
};

export function useAppMotion() {
  const prefersReduced = useReducedMotion();
  const reducedMotion = Boolean(prefersReduced);

  return {
    reducedMotion,
    tapScale: reducedMotion ? undefined : { scale: 0.97 },
  };
}
