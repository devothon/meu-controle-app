import { motion } from 'framer-motion';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Paperclip,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, PAYMENT_METHODS } from '../data/initialData';
import {
  InstallmentPlanInput,
  NewExpenseInput,
  NewExtraIncomeInput,
} from '../hooks/useFinanceStore';
import { deleteAttachmentBlob, getAttachmentBlobUrl } from '../services/storage';
import {
  AttachmentMeta,
  CategoryKey,
  Expense,
  ExpenseStatus,
  ExtraIncome,
  IncomeStatus,
  IncomeTag,
  PaymentMethod,
} from '../types';
import { formatFileSize, processAttachmentFile } from '../utils/attachments';
import { INCOME_TAGS, normalizeIncomeTag } from '../utils/budgetMath';
import {
  buildDateForMonthDay,
  formatCurrency,
  getCurrentMonthKey,
  getTodayISO,
} from '../utils/format';
import { CategoryIcon, PaymentIcon } from './CategoryIcon';
import { CurrencyInput } from './CurrencyInput';
import { BottomSheetModal } from './motion/BottomSheetModal';
import { SPRING_SNAPPY, useAppMotion } from './motion/useAppMotion';
import { UnsavedChangesBanner } from './UnsavedChangesBanner';
import { playTap } from '../utils/soundEngine';

export type TransactionTabMode = 'expense' | 'income';

interface ExpenseModalProps {
  isOpen: boolean;
  initialMode?: TransactionTabMode;
  selectedMonth?: string;
  editingExpense: Expense | null;
  editingIncome?: ExtraIncome | null;
  allExpenses: Expense[];
  onClose: () => void;
  onSaveExpense: (
    data: NewExpenseInput,
    existingId?: string,
    newBlob?: Blob,
    installmentPlan?: InstallmentPlanInput
  ) => Promise<void> | void;
  onSaveIncome: (
    data: NewExtraIncomeInput,
    existingId?: string,
    options?: { createMonthlyRecurring?: boolean }
  ) => void;
}

interface QuickPreset {
  label: string;
  category: CategoryKey;
  paymentMethod: PaymentMethod;
  count: number;
}

const QUICK_INCOME_CHIPS: Array<{ label: string; tag: IncomeTag }> = [
  { label: 'Salário', tag: 'Salário' },
  { label: 'Adiantamento', tag: 'Adiantamento' },
  { label: 'Freela / Extra', tag: 'Extra' },
  { label: '13º / Férias', tag: '13º / Férias' },
  { label: 'Pix recebido', tag: 'Outros' },
];

export function ExpenseModal({
  isOpen,
  initialMode = 'expense',
  selectedMonth,
  editingExpense,
  editingIncome = null,
  allExpenses,
  onClose,
  onSaveExpense,
  onSaveIncome,
}: ExpenseModalProps) {
  const { reducedMotion, tapScale } = useAppMotion();
  const [tabMode, setTabMode] = useState<TransactionTabMode>('expense');

  // Campos comuns
  const [amount, setAmount] = useState<number>(0);
  const [description, setDescription] = useState<string>('');
  const [date, setDate] = useState<string>(getTodayISO());
  const [error, setError] = useState<string>('');

  // Campos de Gasto
  const [status, setStatus] = useState<ExpenseStatus>('pago');
  const [isEstimated, setIsEstimated] = useState<boolean>(false);
  const [category, setCategory] = useState<CategoryKey>('rotina');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Pix');
  const [installmentCount, setInstallmentCount] = useState<number>(1);
  const [installmentMode, setInstallmentMode] = useState<'total' | 'per_installment'>('total');
  const [attachmentMeta, setAttachmentMeta] = useState<AttachmentMeta | undefined>(undefined);
  const [pendingBlob, setPendingBlob] = useState<Blob | undefined>(undefined);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState<boolean>(false);

  // Campos de Entrada
  const [incomeStatus, setIncomeStatus] = useState<IncomeStatus>('recebido');
  const [incomeTag, setIncomeTag] = useState<IncomeTag>('Extra');
  const [repeatMonthlyIncome, setRepeatMonthlyIncome] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    setIsSubmitting(false);
    setShowDiscardConfirm(false);
    setPendingBlob(undefined);

    const today = getTodayISO();
    const defaultDate =
      selectedMonth && selectedMonth !== getCurrentMonthKey()
        ? buildDateForMonthDay(selectedMonth, Number(today.slice(8, 10)) || 5)
        : today;

    if (editingExpense) {
      setTabMode('expense');
      setAmount(editingExpense.amount);
      setStatus(editingExpense.status === 'pendente' ? 'pendente' : 'pago');
      setIsEstimated(Boolean(editingExpense.isEstimated));
      setDescription(editingExpense.description);
      setCategory(editingExpense.category);
      setPaymentMethod(editingExpense.paymentMethod);
      setDate(editingExpense.date);
      setAttachmentMeta(editingExpense.attachmentMeta);
    } else if (editingIncome) {
      setTabMode('income');
      setAmount(editingIncome.amount);
      setIncomeStatus(editingIncome.status === 'previsto' ? 'previsto' : 'recebido');
      setIncomeTag(normalizeIncomeTag(editingIncome.tag));
      setDescription(editingIncome.description);
      setDate(editingIncome.date);
      setRepeatMonthlyIncome(false);
    } else {
      setTabMode(initialMode);
      setAmount(0);
      setStatus('pago');
      setIsEstimated(false);
      setDescription('');
      setCategory('rotina');
      setPaymentMethod('Pix');
      setInstallmentCount(1);
      setInstallmentMode('total');
      setDate(defaultDate);
      setAttachmentMeta(undefined);
      setIncomeStatus('recebido');
      setIncomeTag('Extra');
      setRepeatMonthlyIncome(false);
    }
  }, [isOpen, editingExpense, editingIncome, initialMode, selectedMonth]);

  useEffect(() => {
    if (
      !isOpen ||
      tabMode !== 'expense' ||
      !attachmentMeta ||
      attachmentMeta.mimeType === 'application/pdf'
    ) {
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
  }, [isOpen, tabMode, attachmentMeta, pendingBlob]);

  const isEditing = Boolean(editingExpense || editingIncome);

  const isDirty = (() => {
    if (editingExpense) {
      const origStatus = editingExpense.status === 'pendente' ? 'pendente' : 'pago';
      return (
        amount !== editingExpense.amount ||
        description !== editingExpense.description ||
        category !== editingExpense.category ||
        paymentMethod !== editingExpense.paymentMethod ||
        date !== editingExpense.date ||
        status !== origStatus ||
        isEstimated !== Boolean(editingExpense.isEstimated) ||
        Boolean(pendingBlob) ||
        (attachmentMeta?.id ?? '') !== (editingExpense.attachmentMeta?.id ?? '')
      );
    }
    if (editingIncome) {
      const origStatus = editingIncome.status === 'previsto' ? 'previsto' : 'recebido';
      return (
        amount !== editingIncome.amount ||
        description !== editingIncome.description ||
        date !== editingIncome.date ||
        incomeStatus !== origStatus ||
        incomeTag !== normalizeIncomeTag(editingIncome.tag)
      );
    }
    return (
      amount > 0 ||
      description.trim() !== '' ||
      Boolean(attachmentMeta) ||
      Boolean(pendingBlob) ||
      installmentCount > 1
    );
  })();

  const handleRequestClose = () => {
    if (isSubmitting || isCompressing) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  const handleApplyQuickPreset = (preset: QuickPreset) => {
    setDescription(preset.label);
    setCategory(preset.category);
    setPaymentMethod(preset.paymentMethod);
    document.getElementById('tx-amount')?.focus();
  };

  const handleApplyIncomeChip = (chip: { label: string; tag: IncomeTag }) => {
    setDescription(chip.label);
    setIncomeTag(chip.tag);
    if (chip.tag === 'Salário' && !editingIncome) {
      setRepeatMonthlyIncome(true);
    }
    document.getElementById('tx-amount')?.focus();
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
    if (isSubmitting || isCompressing) return;

    if (amount <= 0) {
      setError(
        tabMode === 'income'
          ? 'Informe o valor da entrada antes de salvar.'
          : 'Informe o valor do gasto antes de salvar.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      if (tabMode === 'income') {
        const cleanIncomeDesc = description.trim() || incomeTag || 'Entrada';
        onSaveIncome(
          {
            amount,
            description: cleanIncomeDesc,
            date: date || getTodayISO(),
            status: incomeStatus,
            tag: incomeTag,
            recurringId: editingIncome?.recurringId,
            importHash: editingIncome?.importHash,
          },
          editingIncome?.id,
          { createMonthlyRecurring: !editingIncome && repeatMonthlyIncome }
        );
        onClose();
        return;
      }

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

      const effectiveEstimated = status === 'pendente' && isEstimated;

      const effectiveInstallments: InstallmentPlanInput | undefined =
        !editingExpense && paymentMethod === 'Crédito' && installmentCount > 1
          ? { count: installmentCount, amountMode: installmentMode }
          : undefined;

      await onSaveExpense(
        {
          amount,
          status,
          isEstimated: effectiveEstimated,
          estimatedAmount: effectiveEstimated
            ? amount
            : editingExpense?.estimatedAmount,
          description: cleanDesc,
          category,
          paymentMethod,
          date: date || getTodayISO(),
          importHash: editingExpense?.importHash,
          recurringId: editingExpense?.recurringId,
          installmentGroupId: editingExpense?.installmentGroupId,
          installmentNumber: editingExpense?.installmentNumber,
          installmentTotal: editingExpense?.installmentTotal,
          attachmentMeta,
        },
        editingExpense?.id,
        pendingBlob,
        effectiveInstallments
      );
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      isOpen={isOpen}
      onClose={handleRequestClose}
      maxWidthClass="sm:max-w-md"
      panelClassName="px-5 pb-5 pt-2 sm:p-6 max-h-[92vh] overflow-y-auto"
    >
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-extrabold text-ink tracking-tight">
            {editingExpense
              ? 'Editar gasto'
              : editingIncome
                ? 'Editar entrada'
                : 'Novo lançamento'}
          </h2>
          <p className="text-xs text-ink-muted">
            {tabMode === 'income'
              ? 'Anote salário, freela ou Pix recebido neste mês'
              : 'Anote em segundos com foco total no valor'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleRequestClose}
          className="p-2 rounded-full bg-subtle text-ink-muted hover:text-ink transition"
          aria-label="Fechar"
        >
          <X className="w-5 h-5" />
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

      {/* Segmented Control com pílula deslizante: Gasto vs Entrada */}
      {!isEditing && (
        <div
          className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-subtle border border-line mb-4"
          role="tablist"
          aria-label="Tipo de lançamento"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tabMode === 'expense'}
            onClick={() => {
              playTap();
              setTabMode('expense');
              setError('');
            }}
            className={`relative flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition ${
              tabMode === 'expense'
                ? 'text-accent-fg'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            {tabMode === 'expense' && (
              <motion.span
                layoutId="tx-modal-tab-pill"
                transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                className="absolute inset-0 rounded-xl bg-accent shadow-sm"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-2">
              <ArrowDownCircle className="w-4 h-4" />
              Gasto
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tabMode === 'income'}
            onClick={() => {
              playTap();
              setTabMode('income');
              setError('');
            }}
            className={`relative flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition ${
              tabMode === 'income'
                ? 'text-white'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            {tabMode === 'income' && (
              <motion.span
                layoutId="tx-modal-tab-pill"
                transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                className="absolute inset-0 rounded-xl bg-emerald-600 shadow-sm"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-2">
              <ArrowUpCircle className="w-4 h-4" />
              Entrada
            </span>
          </button>
        </div>
      )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {tabMode === 'expense' ? (
            <>
              {/* Chips "Mais usados" */}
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
                        <motion.button
                          key={preset.label}
                          type="button"
                          whileTap={tapScale}
                          onClick={() => {
                            playTap();
                            handleApplyQuickPreset(preset);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-full text-xs font-bold border transition ${
                            isSelected
                              ? 'border-accent bg-accent-soft text-accent-soft-ink'
                              : 'border-line bg-subtle text-ink-secondary hover:text-ink'
                          }`}
                        >
                          <CategoryIcon category={preset.category} className="w-3.5 h-3.5" />
                          <span className="truncate max-w-[175px]">{preset.label}</span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Seletor Pago vs A pagar */}
              <div
                className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-subtle border border-line"
                role="group"
                aria-label="Situação do pagamento"
              >
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setStatus('pago');
                  }}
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
                  onClick={() => {
                    playTap();
                    setStatus('pendente');
                  }}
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

              {/* Checkbox discreto de Valor aproximado para contas variáveis */}
              {status === 'pendente' && (
                <label className="flex items-center gap-2.5 rounded-2xl bg-subtle/80 border border-line px-3.5 py-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isEstimated}
                    onChange={(e) => setIsEstimated(e.target.checked)}
                    className="w-4 h-4 rounded accent-amber-500 shrink-0"
                  />
                  <span className="text-xs font-semibold text-ink-secondary">
                    Valor aproximado <span className="text-ink-muted">(ex.: conta de luz, água ou gás)</span>
                  </span>
                </label>
              )}

              {/* Valor */}
              <div>
                <label
                  htmlFor="tx-amount"
                  className="block text-xs font-bold text-ink-secondary mb-1.5 text-center"
                >
                  {status === 'pendente'
                    ? isEstimated
                      ? 'Qual o valor aproximado da conta?'
                      : 'Qual o valor da conta?'
                    : 'Quanto você gastou?'}
                </label>
                <CurrencyInput
                  id="tx-amount"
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
                {error && (
                  <p className="text-xs font-bold text-rose-500 text-center mt-1.5">{error}</p>
                )}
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
                  placeholder="Ex: Almoço, Mercado, Luz..."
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
                      <motion.button
                        key={cat.key}
                        type="button"
                        whileTap={tapScale}
                        onClick={() => {
                          playTap();
                          setCategory(cat.key);
                        }}
                        className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl border-2 text-center transition ${
                          selected
                            ? 'border-accent bg-accent-soft text-accent-soft-ink'
                            : 'border-line bg-card text-ink-secondary hover:bg-subtle'
                        }`}
                      >
                        <CategoryIcon category={cat.key} className="w-5 h-5" />
                        <span className="text-xs font-bold leading-tight">{cat.shortLabel}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Meio de pagamento */}
              <div>
                <span className="block text-xs font-bold text-ink-secondary mb-1.5">
                  {status === 'pendente' ? 'Como pretende pagar?' : 'Como você pagou?'}
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {PAYMENT_METHODS.map((method) => {
                    const selected = paymentMethod === method;
                    return (
                      <motion.button
                        key={method}
                        type="button"
                        whileTap={tapScale}
                        onClick={() => {
                          playTap();
                          setPaymentMethod(method);
                        }}
                        className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-2xl border-2 text-xs font-bold transition ${
                          selected
                            ? 'border-accent bg-accent-soft text-accent-soft-ink'
                            : 'border-line bg-card text-ink-secondary hover:bg-subtle'
                        }`}
                      >
                        <PaymentIcon method={method} className="w-4 h-4 shrink-0" />
                        <span className="truncate">{method}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Parcelamento no Cartão de Crédito (apenas na criação) */}
              {!editingExpense && paymentMethod === 'Crédito' && (
                <div className="rounded-2xl bg-elevated border border-line p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-ink">
                      Em quantas vezes no cartão?
                    </span>
                    <select
                      value={installmentCount}
                      onChange={(e) => setInstallmentCount(Number(e.target.value) || 1)}
                      aria-label="Número de parcelas"
                      className="rounded-xl bg-card border border-line px-2.5 py-1 text-base sm:text-xs font-extrabold text-ink focus:outline-none focus:border-accent"
                    >
                      {Array.from({ length: 24 }, (_, idx) => idx + 1).map((n) => (
                        <option key={n} value={n}>
                          {n === 1 ? '1x (à vista)' : `${n}x`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3, 6, 10, 12].map((presetN) => {
                      const active = installmentCount === presetN;
                      return (
                        <button
                          key={presetN}
                          type="button"
                          onClick={() => setInstallmentCount(presetN)}
                          className={`px-3 py-2 min-h-[36px] rounded-xl text-xs font-bold border transition ${
                            active
                              ? 'border-accent bg-accent-soft text-accent-soft-ink'
                              : 'border-line bg-card text-ink-secondary hover:bg-subtle'
                          }`}
                        >
                          {presetN === 1 ? '1x à vista' : `${presetN}x`}
                        </button>
                      );
                    })}
                  </div>

                  {installmentCount > 1 && (
                    <div className="space-y-2.5 pt-1 border-t border-line-subtle">
                      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-subtle border border-line">
                        <button
                          type="button"
                          onClick={() => setInstallmentMode('total')}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold transition ${
                            installmentMode === 'total'
                              ? 'bg-card text-ink shadow-sm'
                              : 'text-ink-secondary hover:text-ink'
                          }`}
                        >
                          Digitei o valor total
                        </button>
                        <button
                          type="button"
                          onClick={() => setInstallmentMode('per_installment')}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold transition ${
                            installmentMode === 'per_installment'
                              ? 'bg-card text-ink shadow-sm'
                              : 'text-ink-secondary hover:text-ink'
                          }`}
                        >
                          Digitei o valor da parcela
                        </button>
                      </div>

                      {amount > 0 && (
                        <p className="text-xs font-semibold text-ink-secondary leading-relaxed">
                          {installmentMode === 'total' ? (
                            <>
                              Serão <strong>{installmentCount}x</strong> de{' '}
                              <strong className="text-accent-soft-ink">
                                {formatCurrency(amount / installmentCount)}
                              </strong>{' '}
                              (1ª neste mês e as próximas {installmentCount - 1} já lançadas como{' '}
                              <em>A pagar</em> nos meses seguintes).
                            </>
                          ) : (
                            <>
                              Serão <strong>{installmentCount}x</strong> de{' '}
                              <strong className="text-accent-soft-ink">
                                {formatCurrency(amount)}
                              </strong>{' '}
                              (total de <strong>{formatCurrency(amount * installmentCount)}</strong>{' '}
                              distribuído nos próximos meses).
                            </>
                          )}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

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
                disabled={isCompressing || isSubmitting}
                className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover active:scale-[0.99] text-accent-fg font-bold text-base py-3.5 rounded-2xl shadow-md transition disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Check className="w-5 h-5" />
                )}
                {isSubmitting
                  ? 'Salvando...'
                  : editingExpense
                    ? 'Salvar alterações'
                    : status === 'pendente'
                      ? 'Salvar conta a pagar'
                      : 'Salvar gasto'}
              </button>
            </>
          ) : (
            <>
              {/* ABA ENTRADA */}
              {/* Status: Recebido vs Previsto */}
              <div
                className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-subtle border border-line"
                role="group"
                aria-label="Situação da entrada"
              >
                <button
                  type="button"
                  onClick={() => setIncomeStatus('recebido')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition ${
                    incomeStatus === 'recebido'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Recebido
                </button>
                <button
                  type="button"
                  onClick={() => setIncomeStatus('previsto')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition ${
                    incomeStatus === 'previsto'
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  Previsto
                </button>
              </div>

              {/* Valor da Entrada */}
              <div>
                <label
                  htmlFor="tx-amount"
                  className="block text-xs font-bold text-ink-secondary mb-1.5 text-center"
                >
                  {incomeStatus === 'previsto'
                    ? 'Quanto você espera receber?'
                    : 'Quanto entrou?'}
                </label>
                <CurrencyInput
                  id="tx-amount"
                  value={amount}
                  onChange={(v) => {
                    setAmount(v);
                    if (error) setError('');
                  }}
                  large
                  autoFocus
                />
                <p className="text-[11px] text-ink-muted text-center mt-1">
                  Esse valor soma nas entradas somente deste mês
                </p>
                {error && (
                  <p className="text-xs font-bold text-rose-500 text-center mt-1.5">{error}</p>
                )}
              </div>

              {/* Chips rápidos de Entrada */}
              <div>
                <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1.5">
                  <Sparkles className="w-3 h-3 text-emerald-500" />
                  Atalhos rápidos
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_INCOME_CHIPS.map((chip) => {
                    const active =
                      description.trim().toLowerCase() === chip.label.toLowerCase();
                    return (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => handleApplyIncomeChip(chip)}
                        className={`px-3 py-2 min-h-[36px] rounded-full text-xs font-bold border transition ${
                          active
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                            : 'border-line bg-subtle text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Descrição da Entrada */}
              <div>
                <label
                  htmlFor="income-desc"
                  className="block text-xs font-bold text-ink-secondary mb-1.5"
                >
                  Descrição
                </label>
                <input
                  id="income-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex: Salário, Freela, Pix recebido..."
                  maxLength={60}
                  className="w-full rounded-xl bg-subtle border border-line px-3.5 py-2.5 text-base font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:border-emerald-500 focus:bg-card transition"
                />
              </div>

              {/* Tipo / Tag da Entrada */}
              <div>
                <span className="block text-xs font-bold text-ink-secondary mb-1.5">
                  Tipo de entrada
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {INCOME_TAGS.map((tagItem) => {
                    const selected = incomeTag === tagItem;
                    return (
                      <button
                        key={tagItem}
                        type="button"
                        onClick={() => setIncomeTag(tagItem)}
                        className={`px-3 py-2 min-h-[36px] rounded-xl text-xs font-bold border transition ${
                          selected
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                            : 'border-line bg-card text-ink-secondary hover:bg-subtle'
                        }`}
                      >
                        {tagItem}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Data */}
              <div>
                <label
                  htmlFor="income-date"
                  className="block text-xs font-bold text-ink-secondary mb-1.5"
                >
                  {incomeStatus === 'previsto' ? 'Data prevista' : 'Data do recebimento'}
                </label>
                <input
                  id="income-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl bg-subtle border border-line px-3.5 py-2.5 text-base font-semibold text-ink focus:outline-none focus:border-emerald-500 focus:bg-card transition"
                />
              </div>

              {/* Toggle: Recebo todo mês */}
              {!editingIncome && (
                <label className="flex items-center justify-between gap-3 rounded-2xl bg-subtle/80 border border-line px-3.5 py-3 cursor-pointer select-none">
                  <div className="flex items-center gap-2.5">
                    <CalendarClock className="w-4 h-4 text-emerald-500 shrink-0" />
                    <div>
                      <span className="block text-xs font-extrabold text-ink">
                        Recebo todo mês
                      </span>
                      <span className="block text-[11px] text-ink-muted">
                        Salva nos itens mensais para lançar em 1 toque nos próximos meses
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={repeatMonthlyIncome}
                    onChange={(e) => setRepeatMonthlyIncome(e.target.checked)}
                    className="w-4 h-4 rounded accent-emerald-600 shrink-0"
                  />
                </label>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-base py-3.5 rounded-2xl shadow-md transition disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Check className="w-5 h-5" />
                )}
                {isSubmitting
                  ? 'Salvando...'
                  : editingIncome
                    ? 'Salvar alterações'
                    : incomeStatus === 'previsto'
                      ? 'Salvar entrada prevista'
                      : 'Salvar entrada'}
              </button>
            </>
          )}
        </form>
    </BottomSheetModal>
  );
}
