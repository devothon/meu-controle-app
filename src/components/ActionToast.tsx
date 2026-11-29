import { RotateCcw, X } from 'lucide-react';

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
  if (!toast) return null;

  return (
    <div className="fixed bottom-20 md:bottom-7 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md pointer-events-none flex justify-center">
      <div className="pointer-events-auto flex items-center justify-between gap-3 bg-ink text-page px-4 py-3 rounded-2xl shadow-2xl border border-line/20 text-xs sm:text-sm font-semibold">
        <span className="leading-snug">{toast.message}</span>

        <div className="flex items-center gap-2 shrink-0">
          {toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                onDismiss();
              }}
              className="inline-flex items-center gap-1.5 bg-accent text-accent-fg px-3 py-1.5 rounded-xl text-xs font-extrabold hover:opacity-90 active:scale-95 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Desfazer
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            className="p-1 opacity-70 hover:opacity-100 transition"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
