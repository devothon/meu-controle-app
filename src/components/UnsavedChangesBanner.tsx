import { AlertTriangle } from 'lucide-react';

interface UnsavedChangesBannerProps {
  message?: string;
  onKeepEditing: () => void;
  onDiscard: () => void;
}

/**
 * Confirmação inline discreta dentro de modais para evitar perda acidental de dados digitados.
 */
export function UnsavedChangesBanner({
  message = 'Você tem alterações não salvas. Deseja descartar?',
  onKeepEditing,
  onDiscard,
}: UnsavedChangesBannerProps) {
  return (
    <div className="rounded-2xl bg-amber-500/15 border border-amber-500/35 p-3.5 mb-4 space-y-2.5">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm font-bold text-ink leading-snug">{message}</p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onKeepEditing}
          className="bg-card hover:bg-subtle text-ink border border-line text-xs font-bold px-3 py-2 rounded-xl transition"
        >
          Continuar editando
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-3 py-2 rounded-xl transition"
        >
          Descartar
        </button>
      </div>
    </div>
  );
}
