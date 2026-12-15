import { Download, ExternalLink, FileText, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { resolveAttachmentBlobUrlWithCloud } from '../services/syncEngine';
import { Expense } from '../types';
import { formatFileSize } from '../utils/attachments';
import { formatCurrency, formatDateBR } from '../utils/format';
import { registerOpenModal } from './motion/BottomSheetModal';

interface AttachmentViewerModalProps {
  expense: Expense | null;
  privacyMode?: boolean;
  onClose: () => void;
}

export function AttachmentViewerModal({
  expense,
  privacyMode = false,
  onClose,
}: AttachmentViewerModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!expense?.attachmentMeta) return;
    return registerOpenModal();
  }, [expense?.attachmentMeta]);

  useEffect(() => {
    const meta = expense?.attachmentMeta;
    if (!meta) {
      setBlobUrl(null);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);

    resolveAttachmentBlobUrlWithCloud(meta)
      .then((url) => {
        if (!active) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setBlobUrl(url);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [expense?.attachmentMeta]);

  if (!expense || !expense.attachmentMeta) return null;

  const { attachmentMeta } = expense;
  const isPdf = attachmentMeta.mimeType === 'application/pdf';

  const handleDownload = () => {
    if (!blobUrl) return;
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = attachmentMeta.name || 'comprovante';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-card border border-line rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-line">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-ink truncate">{expense.description}</h3>
            <p className="text-xs text-ink-muted">
              {formatDateBR(expense.date)} • {formatCurrency(expense.amount, privacyMode)} •{' '}
              {formatFileSize(attachmentMeta.sizeBytes)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-subtle text-ink-secondary hover:opacity-80 transition shrink-0"
            aria-label="Fechar visualizador"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto bg-subtle p-4 flex items-center justify-center min-h-[280px]">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-ink-muted">
              <Loader2 className="w-8 h-8 animate-spin text-accent-soft-ink" />
              <span className="text-xs font-semibold">Carregando comprovante...</span>
            </div>
          ) : !blobUrl ? (
            <p className="text-sm font-semibold text-ink-muted">
              Arquivo de comprovante não encontrado neste aparelho.
            </p>
          ) : isPdf ? (
            <div className="w-full flex flex-col items-center justify-center text-center py-6 space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center">
                <FileText className="w-8 h-8" />
              </div>
              <div>
                <p className="text-base font-bold text-ink break-all px-4">
                  {attachmentMeta.name}
                </p>
                <p className="text-xs text-ink-muted mt-1">
                  Documento PDF ({formatFileSize(attachmentMeta.sizeBytes)})
                </p>
              </div>
              <iframe
                src={blobUrl}
                title={attachmentMeta.name}
                className="hidden sm:block w-full h-[380px] rounded-2xl border border-line bg-white"
              />
            </div>
          ) : (
            <img
              src={blobUrl}
              alt={`Comprovante de ${expense.description}`}
              className="max-h-[66vh] w-auto rounded-2xl shadow-md object-contain bg-white"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 px-5 py-3.5 border-t border-line bg-card">
          {isPdf && blobUrl && (
            <a
              href={blobUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-subtle text-ink text-xs sm:text-sm font-bold hover:opacity-90 transition"
            >
              <ExternalLink className="w-4 h-4" />
              Abrir PDF
            </a>
          )}
          <button
            type="button"
            disabled={!blobUrl}
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-accent text-accent-fg text-xs sm:text-sm font-bold hover:bg-accent-hover disabled:opacity-40 transition"
          >
            <Download className="w-4 h-4" />
            Baixar comprovante
          </button>
        </div>
      </div>
    </div>
  );
}

export default AttachmentViewerModal;
