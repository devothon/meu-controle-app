import { AnimatePresence, motion } from 'framer-motion';
import { RotateCcw, X } from 'lucide-react';
import { playUndo } from '../utils/soundEngine';
import { SPRING_SNAPPY, useAppMotion } from './motion/useAppMotion';

export interface ToastState {
  id: number;
  message: string;
  onUndo?: () => void;
}

interface ActionToastProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

export function ActionToast({ toast, onDismiss }: ActionToastProps) {
  const { reducedMotion, tapScale } = useAppMotion();

  return (
    <div className="fixed bottom-20 md:bottom-7 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md pointer-events-none flex justify-center">
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 24, scale: 0.96 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
            transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
            className="pointer-events-auto flex items-center justify-between gap-3 bg-ink text-page px-4 py-3 rounded-2xl shadow-2xl border border-line/20 text-xs sm:text-sm font-semibold"
          >
            <span className="leading-snug">{toast.message}</span>

            <div className="flex items-center gap-2 shrink-0">
              {toast.onUndo && (
                <motion.button
                  type="button"
                  whileTap={tapScale}
                  onClick={() => {
                    playUndo();
                    toast.onUndo?.();
                    onDismiss();
                  }}
                  className="inline-flex items-center gap-1.5 bg-accent text-accent-fg px-3 py-1.5 rounded-xl text-xs font-extrabold hover:opacity-90 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Desfazer
                </motion.button>
              )}
              <button
                type="button"
                onClick={onDismiss}
                className="w-9 h-9 -mr-1.5 flex items-center justify-center rounded-xl opacity-75 hover:opacity-100 transition shrink-0"
                aria-label="Fechar aviso"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
