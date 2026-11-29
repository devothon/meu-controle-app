import { CloudUpload, DownloadCloud, Loader2 } from 'lucide-react';

interface MigrationPromptModalProps {
  isOpen: boolean;
  localRecordsCount: number;
  isProcessing: boolean;
  onConfirmMergeLocalToCloud: () => void;
  onUseOnlyCloudAccount: () => void;
}

export function MigrationPromptModal({
  isOpen,
  localRecordsCount,
  isProcessing,
  onConfirmMergeLocalToCloud,
  onUseOnlyCloudAccount,
}: MigrationPromptModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-card rounded-3xl shadow-2xl border border-line p-6 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center">
          <CloudUpload className="w-6 h-6" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-lg font-extrabold text-ink">
            Encontramos {localRecordsCount}{' '}
            {localRecordsCount === 1
              ? 'lançamento neste aparelho'
              : 'lançamentos neste aparelho'}
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
            Deseja enviar esses dados locais para sua conta na nuvem? Se você já tiver lançamentos
            na conta, tudo será mesclado sem duplicar extratos!
          </p>
        </div>

        <div className="space-y-2.5 pt-2">
          <button
            type="button"
            disabled={isProcessing}
            onClick={onConfirmMergeLocalToCloud}
            className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-fg font-bold text-sm py-3.5 px-4 rounded-2xl shadow-md transition"
          >
            {isProcessing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CloudUpload className="w-4 h-4" />
            )}
            Sim, enviar para minha conta na nuvem
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={onUseOnlyCloudAccount}
            className="w-full flex items-center justify-center gap-2 bg-subtle hover:opacity-90 disabled:opacity-50 text-ink-secondary font-bold text-xs sm:text-sm py-3 px-4 rounded-2xl border border-line transition"
          >
            <DownloadCloud className="w-4 h-4" />
            Não, puxar apenas o que já está na nuvem
          </button>
        </div>
      </div>
    </div>
  );
}
