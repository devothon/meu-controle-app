import {
  Camera,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Paperclip,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, PAYMENT_METHODS } from '../data/initialData';
import { NewExpenseInput } from '../hooks/useFinanceStore';
import { deleteAttachmentBlob, getAttachmentBlobUrl } from '../services/storage';
import {
  AttachmentMeta,
  CategoryKey,
  Expense,
  ExpenseStatus,
  PaymentMethod,
} from '../types';
import { formatFileSize, processAttachmentFile } from '../utils/attachments';
import { getTodayISO } from '../utils/format';
import { CategoryIcon, PaymentIcon } from './CategoryIcon';
import { CurrencyInput } from './CurrencyInput';

interface ExpenseModalProps {
  isOpen: boolean;
  editingExpense: Expense | null;
  allExpenses: Expense[];
  onClose: () => void;
  onSave: (data: NewExpenseInput, existingId?: string, newBlob?: Blob) => Promise<void> | void;
}

interface QuickPreset {
  label: string;
  category: CategoryKey;
  paymentMethod: PaymentMethod;
  count: number;
}

export function ExpenseModal({
  isOpen,
  editingExpense,
  allExpenses,
  onClose,
  onSave,
}: ExpenseModalProps) {
  const [amount, setAmount] = useState<number>(0);
  const [status, setStatus] = useState<ExpenseStatus>('pago');
  const [description, setDescription] = useState<string>('');
  const [category, setCategory] = useState<CategoryKey>('rotina');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Pix');
  const [date, setDate] = useState<string>(getTodayISO());
  const [attachmentMeta, setAttachmentMeta] = useState<AttachmentMeta | undefined>(undefined);
  const [pendingBlob, setPendingBlob] = useState<Blob | undefined>(undefined);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Calcula automaticamente os 4 gastos mais frequentes do usuário para lançamento em 3 segundos
  const quickPresets = useMemo<QuickPreset[]>(() => {
    const map = new Map<string, QuickPreset>();
    for (const exp of allExpenses) {
      const clean = exp.description.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          label: clean,
          category: exp.category,
          paymentMethod: exp.paymentMethod,
          count: 1,
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }, [allExpenses]);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setIsCompressing(false);
    setPendingBlob(undefined);

    if (editingExpense) {
      setAmount(editingExpense.amount);
      setStatus(editingExpense.status === 'pendente' ? 'pendente' : 'pago');
      setDescription(editingExpense.description);
      setCategory(editingExpense.category);
      setPaymentMethod(editingExpense.paymentMethod);
      setDate(editingExpense.date);
      setAttachmentMeta(editingExpense.attachmentMeta);
    } else {
      setAmount(0);
      setStatus('pago');
      setDescription('');
      setCategory('rotina');
      setPaymentMethod('Pix');
      setDate(getTodayISO());
      setAttachmentMeta(undefined);
    }
  }, [isOpen, editingExpense]);

  // Gerencia URL de pré-visualização da miniatura (com revokeObjectURL limpo)
  useEffect(() => {
    if (!isOpen || !attachmentMeta || attachmentMeta.mimeType === 'application/pdf') {
      setPreviewUrl(null);
      return;
    }

    if (pendingBlob) {
      const localUrl = URL.createObjectURL(pendingBlob);
      setPreviewUrl(localUrl);
      return () => URL.revokeObjectURL(localUrl);
    }

    let active = true;
    let loadedUrl: string | null = null;
    getAttachmentBlobUrl(attachmentMeta.id).then((url) => {
      if (!active) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      loadedUrl = url;
      setPreviewUrl(url);
    });

    return () => {
      active = false;
      if (loadedUrl) URL.revokeObjectURL(loadedUrl);
    };
  }, [isOpen, attachmentMeta, pendingBlob]);

  if (!isOpen) return null;

  const handleApplyQuickPreset = (preset: QuickPreset) => {
    setDescription(preset.label);
    setCategory(preset.category);
    setPaymentMethod(preset.paymentMethod);
    const amountEl = document.getElementById('expense-amount');
    amountEl?.focus();
  };

  const handleAttachmentSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
    if (amount <= 0) {
      setError('Informe o valor do gasto antes de salvar.');
      return;
    }

    // Se o usuário removeu ou trocou um anexo antigo salvo, limpa o Blob anterior do IndexedDB
    if (
      editingExpense?.attachmentMeta?.id &&
      editingExpense.attachmentMeta.id !== attachmentMeta?.id
    ) {
      void deleteAttachmentBlob(editingExpense.attachmentMeta.id);
    }

    const cleanDesc =
      description.trim() ||
      CATEGORIES.find((c) => c.key === category)?.shortLabel ||
      'Gasto';

    await onSave(
      {
        amount,
        status,
        description: cleanDesc,
        category,
        paymentMethod,
        date: date || getTodayISO(),
        importHash: editingExpense?.importHash,
        recurringId: editingExpense?.recurringId,
        attachmentMeta,
      },
      editingExpense?.id,
      pendingBlob
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-line p-5 sm:p-6 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-extrabold text-ink">
              {editingExpense ? 'Editar gasto' : 'Novo gasto'}
            </h2>
            <p className="text-xs text-ink-muted">Anote em segundos com foco total no valor</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-subtle text-ink-muted hover:text-ink transition"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Chips de "Mais usados" (Lançamento em 3 segundos no modo criação) */}
          {!editingExpense && quickPresets.length > 0 && (
            <div>
              <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1.5">
                <Zap className="w-3 h-3 text-accent-soft-ink" />
                Mais usados (1 toque)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {quickPresets.map((preset) => {
                  const isSelected =
                    description.toLowerCase() === preset.label.toLowerCase() &&
                    category === preset.category;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleApplyQuickPreset(preset)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                        isSelected
                          ? 'border-accent bg-accent-soft text-accent-soft-ink'
                          : 'border-line bg-subtle text-ink-secondary hover:text-ink'
                      }`}
                    >
                      <CategoryIcon category={preset.category} className="w-3.5 h-3.5" />
                      <span className="truncate max-w-[130px]">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Seletor visual Pago vs A pagar */}
          <div
            className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-subtle border border-line"
            role="group"
            aria-label="Situação do pagamento"
          >
            <button
              type="button"
              onClick={() => setStatus('pago')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition ${
                status === 'pago'
                  ? 'bg-accent text-accent-fg shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              Pago
            </button>
            <button
              type="button"
              onClick={() => setStatus('pendente')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition ${
                status === 'pendente'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Clock className="w-4 h-4" />
              A pagar
            </button>
          </div>

          {/* Valor */}
          <div>
            <label
              htmlFor="expense-amount"
              className="block text-xs font-bold text-ink-secondary mb-1.5 text-center"
            >
              {status === 'pendente' ? 'Qual o valor da conta?' : 'Quanto você gastou?'}
            </label>
            <CurrencyInput
              id="expense-amount"
              value={amount}
              onChange={(v) => {
                setAmount(v);
                if (error) setError('');
              }}
              large
              autoFocus
            />
            <p className="text-[11px] text-ink-muted text-center mt-1">
              Digite os números (ex: 2590 vira R$ 25,90)
            </p>
            {error && <p className="text-xs font-bold text-rose-500 text-center mt-1.5">{error}</p>}
          </div>

          {/* Descrição */}
          <div>
            <label
              htmlFor="expense-desc"
              className="block text-xs font-bold text-ink-secondary mb-1.5"
            >
              O que foi?
            </label>
            <input
              id="expense-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Almoço, Mercado, Conta de luz..."
              maxLength={60}
              className="w-full rounded-xl bg-subtle border border-line px-3.5 py-2.5 text-base font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card transition"
            />
          </div>

          {/* Categoria */}
          <div>
            <span className="block text-xs font-bold text-ink-secondary mb-1.5">
              Em qual área entra?
            </span>
            <div className="grid grid-cols-3 gap-2">
              {CATEGORIES.map((cat) => {
                const selected = category === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setCategory(cat.key)}
                    className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl border-2 text-center transition ${
                      selected
                        ? 'border-accent bg-accent-soft text-accent-soft-ink'
                        : 'border-line bg-card text-ink-secondary hover:bg-subtle'
                    }`}
                  >
                    <CategoryIcon category={cat.key} className="w-5 h-5" />
                    <span className="text-xs font-bold leading-tight">{cat.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Meio de pagamento */}
          <div>
            <span className="block text-xs font-bold text-ink-secondary mb-1.5">
              {status === 'pendente' ? 'Como pretende pagar?' : 'Como você pagou?'}
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PAYMENT_METHODS.map((method) => {
                const selected = paymentMethod === method;
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl border-2 text-xs font-bold transition ${
                      selected
                        ? 'border-accent bg-accent-soft text-accent-soft-ink'
                        : 'border-line bg-card text-ink-secondary hover:bg-subtle'
                    }`}
                  >
                    <PaymentIcon method={method} className="w-4 h-4" />
                    <span>{method}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Data */}
          <div>
            <label
              htmlFor="expense-date"
              className="block text-xs font-bold text-ink-secondary mb-1.5"
            >
              {status === 'pendente' ? 'Data de vencimento' : 'Data do gasto'}
            </label>
            <input
              id="expense-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl bg-subtle border border-line px-3.5 py-2.5 text-base font-semibold text-ink focus:outline-none focus:border-accent focus:bg-card transition"
            />
          </div>

          {/* Anexo em Blob separado */}
          <div>
            <span className="block text-xs font-bold text-ink-secondary mb-1.5">
              Comprovante ou boleto/conta (opcional)
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={handleAttachmentSelect}
              className="hidden"
            />

            {!attachmentMeta ? (
              <button
                type="button"
                disabled={isCompressing}
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-line hover:border-accent bg-subtle/60 hover:bg-accent-soft/40 px-4 py-3.5 text-xs sm:text-sm font-bold text-ink-secondary transition"
              >
                {isCompressing ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin text-accent-soft-ink" />
                    <span>Comprimindo comprovante...</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-5 h-5 text-accent-soft-ink shrink-0" />
                    <span>Anexar conta ou comprovante (Foto ou PDF)</span>
                  </>
                )}
              </button>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-elevated p-3">
                <div className="flex items-center gap-3 min-w-0">
                  {attachmentMeta.mimeType === 'application/pdf' || !previewUrl ? (
                    <div className="w-12 h-12 rounded-xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
                      <FileText className="w-6 h-6" />
                    </div>
                  ) : (
                    <img
                      src={previewUrl}
                      alt="Prévia do comprovante"
                      className="w-12 h-12 rounded-xl object-cover border border-line bg-white shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink truncate flex items-center gap-1">
                      <Paperclip className="w-3.5 h-3.5 text-accent-soft-ink shrink-0" />
                      <span className="truncate">{attachmentMeta.name}</span>
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {formatFileSize(attachmentMeta.sizeBytes)} • Otimizado
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-bold text-accent-soft-ink px-2.5 py-1.5 rounded-xl hover:bg-subtle transition"
                  >
                    Trocar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentMeta(undefined);
                      setPendingBlob(undefined);
                    }}
                    className="p-2 rounded-xl text-rose-500 hover:bg-rose-500/10 transition"
                    aria-label="Remover comprovante"
                    title="Remover comprovante"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isCompressing}
            className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover active:scale-[0.99] text-accent-fg font-bold text-base py-3.5 rounded-2xl shadow-md transition disabled:opacity-50"
          >
            <Check className="w-5 h-5" />
            {editingExpense
              ? 'Salvar alterações'
              : status === 'pendente'
                ? 'Salvar conta a pagar'
                : 'Salvar gasto'}
          </button>
        </form>
      </div>
    </div>
  );
}
