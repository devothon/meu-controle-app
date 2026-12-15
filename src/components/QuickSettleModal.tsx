import { Camera, Check, CheckCircle2, FileText, Loader2, Paperclip, Trash2, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { AttachmentMeta, Expense, ExtraIncome } from '../types';
import { formatFileSize, processAttachmentFile } from '../utils/attachments';
import { formatCurrency } from '../utils/format';
import { CurrencyInput } from './CurrencyInput';
import { BottomSheetModal } from './motion/BottomSheetModal';
import { UnsavedChangesBanner } from './UnsavedChangesBanner';

export type QuickSettleTarget =
  | { kind: 'expense'; item: Expense }
  | { kind: 'income'; item: ExtraIncome };

interface QuickSettleModalProps {
  target: QuickSettleTarget | null;
  privacyMode?: boolean;
  onClose: () => void;
  onConfirmExpense: (
    expenseId: string,
    realAmount: number,
    attachment?: { meta: AttachmentMeta; blob: Blob }
  ) => Promise<void> | void;
  onConfirmIncome: (incomeId: string, finalAmount: number) => void;
}

export function QuickSettleModal({
  target,
  privacyMode = false,
  onClose,
  onConfirmExpense,
  onConfirmIncome,
}: QuickSettleModalProps) {
  const [displayTarget, setDisplayTarget] = useState<QuickSettleTarget | null>(target);
  const [amount, setAmount] = useState<number>(0);
  const [attachmentMeta, setAttachmentMeta] = useState<AttachmentMeta | undefined>(undefined);
  const [pendingBlob, setPendingBlob] = useState<Blob | undefined>(undefined);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!target) return;
    setDisplayTarget(target);
    setAmount(target.item.amount);
    setAttachmentMeta(undefined);
    setPendingBlob(undefined);
    setIsCompressing(false);
    setIsSubmitting(false);
    setShowDiscardConfirm(false);
    setError('');
  }, [target]);

  useEffect(() => {
    if (!pendingBlob || attachmentMeta?.mimeType === 'application/pdf') {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingBlob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingBlob, attachmentMeta]);

  const activeTarget = target ?? displayTarget;
  const isExpense = activeTarget?.kind === 'expense';
  const isDirty = Boolean(
    target && (amount !== target.item.amount || Boolean(attachmentMeta) || Boolean(pendingBlob))
  );

  const handleRequestClose = () => {
    if (isSubmitting || isCompressing) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setIsCompressing(true);
    try {
      const processed = await processAttachmentFile(file);
      setAttachmentMeta(processed.meta);
      setPendingBlob(processed.blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível anexar esse arquivo.');
    } finally {
      setIsCompressing(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || isSubmitting || isCompressing) return;

    if (amount <= 0) {
      setError('Informe o valor real antes de confirmar.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (target.kind === 'expense') {
        const att =
          attachmentMeta && pendingBlob
            ? { meta: attachmentMeta, blob: pendingBlob }
            : undefined;
        await onConfirmExpense(target.item.id, amount, att);
      } else {
        onConfirmIncome(target.item.id, amount);
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      isOpen={Boolean(target)}
      onClose={handleRequestClose}
      maxWidthClass="sm:max-w-sm"
      panelClassName="px-5 pb-5 pt-2 sm:p-6 space-y-4"
    >
      {activeTarget && (
        <>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-ink leading-snug tracking-tight">
                {isExpense
                  ? `Quanto veio ${activeTarget.item.description} este mês?`
                  : `Confirmar recebimento de ${activeTarget.item.description}`}
              </h2>
              <p className="text-xs font-semibold text-ink-muted mt-0.5 tabular-nums">
                {isExpense ? 'Estimado' : 'Previsto'}:{' '}
                <strong className="text-ink-secondary">
                  {formatCurrency(activeTarget.item.amount, privacyMode)}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={handleRequestClose}
              className="p-2 rounded-full bg-subtle text-ink-muted hover:text-ink transition shrink-0"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {showDiscardConfirm && (
            <UnsavedChangesBanner
              onKeepEditing={() => setShowDiscardConfirm(false)}
              onDiscard={() => {
                setShowDiscardConfirm(false);
                onClose();
              }}
            />
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="quick-settle-amount"
                className="block text-xs font-bold text-ink-secondary mb-1.5 text-center"
              >
                {isExpense
                  ? 'Digite o valor exato que veio na conta'
                  : 'Se caiu um valor diferente, ajuste abaixo'}
              </label>
              <CurrencyInput
                id="quick-settle-amount"
                value={amount}
                onChange={(v) => {
                  setAmount(v);
                  if (error) setError('');
                }}
                large
                autoFocus
              />
              {error && (
                <p className="text-xs font-bold text-rose-500 text-center mt-1.5">{error}</p>
              )}
            </div>

            {isExpense && (
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                {!attachmentMeta ? (
                  <button
                    type="button"
                    disabled={isCompressing}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 rounded-2xl border border-dashed border-line hover:border-accent bg-subtle/60 px-3.5 py-2.5 text-xs font-bold text-ink-secondary transition"
                  >
                    {isCompressing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-accent-soft-ink" />
                        <span>Comprimindo anexo...</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-4 h-4 text-accent-soft-ink shrink-0" />
                        <span>Anexar foto ou PDF da conta (opcional)</span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-elevated p-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {attachmentMeta.mimeType === 'application/pdf' || !previewUrl ? (
                        <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                      ) : (
                        <img
                          src={previewUrl}
                          alt="Prévia da conta"
                          className="w-10 h-10 rounded-xl object-cover border border-line bg-white shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink truncate flex items-center gap-1">
                          <Paperclip className="w-3 h-3 text-accent-soft-ink shrink-0" />
                          <span className="truncate">{attachmentMeta.name}</span>
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {formatFileSize(attachmentMeta.sizeBytes)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachmentMeta(undefined);
                        setPendingBlob(undefined);
                      }}
                      className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-500/10 transition shrink-0"
                      aria-label="Remover anexo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isCompressing || isSubmitting}
              className={`w-full flex items-center justify-center gap-2 font-bold text-base py-3.5 rounded-2xl shadow-md transition active:scale-[0.99] disabled:opacity-50 ${
                isExpense
                  ? 'bg-accent hover:bg-accent-hover text-accent-fg'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {isSubmitting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : isExpense ? (
                <Check className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
              <span>
                {isSubmitting
                  ? 'Salvando...'
                  : isExpense
                    ? 'Quitar conta'
                    : 'Confirmar recebimento'}
              </span>
            </button>
          </form>
        </>
      )}
    </BottomSheetModal>
  );
}
