import { Download, ExternalLink, FileText, X } from 'lucide-react';
import { Expense } from '../types';
import { formatFileSize } from '../utils/attachments';
import { formatCurrency, formatDateBR } from '../utils/format';

interface AttachmentViewerModalProps {
  expense: Expense | null;
  onClose: () => void;
}

export function AttachmentViewerModal({ expense, onClose }: AttachmentViewerModalProps) {
  if (!expense || !expense.attachment) return null;

  const { attachment } = expense;
  const isPdf = attachment.mimeType === 'application/pdf';

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = attachment.dataUrl;
    link.download = attachment.name || 'comprovante';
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
        {/* Barra superior */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-line">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-ink truncate">{expense.description}</h3>
            <p className="text-xs text-ink-muted">
              {formatDateBR(expense.date)} • {formatCurrency(expense.amount)} •{' '}
              {formatFileSize(attachment.sizeBytes)}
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

        {/* Área principal do anexo */}
        <div className="flex-1 overflow-auto bg-subtle p-4 flex items-center justify-center min-h-[280px]">
          {isPdf ? (
            <div className="w-full flex flex-col items-center justify-center text-center py-6 space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center">
                <FileText className="w-8 h-8" />
              </div>
              <div>
                <p className="text-base font-bold text-ink break-all px-4">{attachment.name}</p>
                <p className="text-xs text-ink-muted mt-1">
                  Documento PDF ({formatFileSize(attachment.sizeBytes)})
                </p>
              </div>
              <iframe
                src={attachment.dataUrl}
                title={attachment.name}
                className="hidden sm:block w-full h-[380px] rounded-2xl border border-line bg-white"
              />
            </div>
          ) : (
            <img
              src={attachment.dataUrl}
              alt={`Comprovante de ${expense.description}`}
              className="max-h-[66vh] w-auto rounded-2xl shadow-md object-contain bg-white"
            />
          )}
        </div>

        {/* Rodapé com ações */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 px-5 py-3.5 border-t border-line bg-card">
          {isPdf && (
            <a
              href={attachment.dataUrl}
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
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-accent text-accent-fg text-xs sm:text-sm font-bold hover:bg-accent-hover transition"
          >
            <Download className="w-4 h-4" />
            Baixar comprovante
          </button>
        </div>
      </div>
    </div>
  );
}
