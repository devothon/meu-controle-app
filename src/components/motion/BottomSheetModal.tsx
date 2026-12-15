import { AnimatePresence, motion, PanInfo, useDragControls } from 'framer-motion';
import React, { useEffect, useState } from 'react';
import { playTap } from '../../utils/soundEngine';
import { EASE_OUT_FAST, useAppMotion } from './useAppMotion';

const MODAL_COUNT_EVENT = 'meu-controle-modal-count';
let activeModalCount = 0;

export function registerOpenModal(): () => void {
  activeModalCount += 1;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MODAL_COUNT_EVENT, { detail: activeModalCount }));
  }
  return () => {
    activeModalCount = Math.max(0, activeModalCount - 1);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MODAL_COUNT_EVENT, { detail: activeModalCount }));
    }
  };
}

export function useHasOpenModal(): boolean {
  const [hasOpen, setHasOpen] = useState<boolean>(() => activeModalCount > 0);

  useEffect(() => {
    const onCountChange = () => setHasOpen(activeModalCount > 0);
    window.addEventListener(MODAL_COUNT_EVENT, onCountChange);
    return () => window.removeEventListener(MODAL_COUNT_EVENT, onCountChange);
  }, []);

  return hasOpen;
}

interface BottomSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  maxWidthClass?: string;
  panelClassName?: string;
  children: React.ReactNode;
}

/**
 * Container estilo Bottom Sheet nativo no mobile (com drag-to-close pela alça superior)
 * e modal centralizado com zoom suave no desktop.
 * Sempre chama `onClose()` (que executa o Dirty State Guard do modal filho).
 */
export function BottomSheetModal({
  isOpen,
  onClose,
  maxWidthClass = 'sm:max-w-md',
  panelClassName = 'p-5 sm:p-6 max-h-[92vh] overflow-y-auto',
  children,
}: BottomSheetModalProps) {
  const { reducedMotion } = useAppMotion();
  const dragControls = useDragControls();
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 639px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    return registerOpenModal();
  }, [isOpen]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 420) {
      playTap();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="bottom-sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            key="bottom-sheet-panel"
            initial={
              reducedMotion
                ? { opacity: 1 }
                : isMobile
                  ? { y: '100%' }
                  : { opacity: 0, scale: 0.96, y: 8 }
            }
            animate={
              reducedMotion
                ? { opacity: 1 }
                : isMobile
                  ? { y: 0 }
                  : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reducedMotion
                ? { opacity: 0 }
                : isMobile
                  ? { y: '100%' }
                  : { opacity: 0, scale: 0.96, y: 6 }
            }
            transition={
              reducedMotion
                ? { duration: 0 }
                : isMobile
                  ? { type: 'spring', stiffness: 420, damping: 38, mass: 0.9 }
                  : EASE_OUT_FAST
            }
            drag={isMobile && !reducedMotion ? 'y' : false}
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.65 }}
            onDragEnd={handleDragEnd}
            className={`w-full ${maxWidthClass} bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-line ${panelClassName}`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Alça discreta para arrastar e fechar no mobile */}
            <div
              onPointerDown={(e) => {
                if (isMobile && !reducedMotion) {
                  dragControls.start(e);
                }
              }}
              className="sm:hidden flex justify-center pt-2.5 pb-1.5 touch-none cursor-grab active:cursor-grabbing shrink-0"
              aria-hidden="true"
            >
              <div className="w-10 h-1.5 rounded-full bg-ink-muted/30" />
            </div>

            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
