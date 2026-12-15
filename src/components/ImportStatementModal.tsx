import {
  AlertCircle,
  ArrowUpCircle,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  EyeOff,
  FileSpreadsheet,
  Info,
  Link2,
  Loader2,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MaxAvatar } from './max/MaxAvatar';
import { useMaxEnabled } from './max/maxBrain';
import {
  NewExpenseInput,
  NewExtraIncomeInput,
  ReconciledExpenseImport,
  StatementImportBatchPayload,
} from '../hooks/useFinanceStore';
import { extractMerchantKey } from '../services/categorizer';
import {
  parseBankStatementFile,
  ParsedIncomeStatementItem,
  ParsedStatementItem,
} from '../services/statementParser';
import {
  CategoryKey,
  CategoryRulesMap,
  ConfidenceLevel,
  Expense,
  ExtraIncome,
  IncomeTag,
  PaymentMethod,
  RecurringExpense,
} from '../types';
import { INCOME_TAGS } from '../utils/budgetMath';
import { formatCurrency, formatDateBR } from '../utils/format';
import { BottomSheetModal } from './motion/BottomSheetModal';
import { UnsavedChangesBanner } from './UnsavedChangesBanner';
import { ImportReviewRow } from './import/ImportReviewRow';

interface ImportStatementModalProps {
  isOpen: boolean;
  existingExpenses: Expense[];
  existingIncomes?: ExtraIncome[];
  recurringExpenses?: RecurringExpense[];
  categoryRules: CategoryRulesMap;
  ignoredRules: string[];
  referenceYear: number;
  privacyMode?: boolean;
  onClose: () => void;
  onAddIgnoredRule: (merchantKey: string) => void;
  onConfirmImportBatch: (payload: StatementImportBatchPayload) => void;
  onParsingChange?: (isParsing: boolean) => void;
}

const CONFIDENCE_ORDER: Record<ConfidenceLevel, number> = {
  low: 0,
  learned: 1,
  high: 2,
};

export function ImportStatementModal({
  isOpen,
  existingExpenses,
  existingIncomes = [],
  recurringExpenses = [],
  categoryRules,
  ignoredRules,
  referenceYear,
  privacyMode = false,
  onClose,
  onAddIgnoredRule,
  onConfirmImportBatch,
  onParsingChange,
}: ImportStatementModalProps) {
  const [maxEnabled] = useMaxEnabled();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const [detectedFormat, setDetectedFormat] = useState<'OFX' | 'CSV' | 'PDF' | null>(null);
  const [items, setItems] = useState<ParsedStatementItem[]>([]);
  const [incomeItems, setIncomeItems] = useState<ParsedIncomeStatementItem[]>([]);
  const [ignoredDuplicates, setIgnoredDuplicates] = useState<number>(0);
  const [learnedRules, setLearnedRules] = useState<CategoryRulesMap>({});
  const [newIgnoredKeys, setNewIgnoredKeys] = useState<string[]>([]);
  const [showIncomesSection, setShowIncomesSection] = useState(false);
  const [showIgnoredAccordion, setShowIgnoredAccordion] = useState(false);
  const [hasParsedFile, setHasParsedFile] = useState(false);
  const [rawSampleLines, setRawSampleLines] = useState<string[]>([]);
  const [showSampleLines, setShowSampleLines] = useState(false);
  const [copiedSample, setCopiedSample] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const activeItems = useMemo(() => {
    return items
      .filter((it) => !it.autoIgnored)
      .sort((a, b) => {
        // Mostra conciliações automáticas e itens para revisar logo no topo
        const aReconcile = a.matchedPendingExpense ? 0 : 1;
        const bReconcile = b.matchedPendingExpense ? 0 : 1;
        if (aReconcile !== bReconcile) return aReconcile - bReconcile;
        const diff = CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence];
        if (diff !== 0) return diff;
        return b.date.localeCompare(a.date);
      });
  }, [items]);

  const ignoredItems = useMemo(() => items.filter((it) => it.autoIgnored), [items]);

  const selectedExpenseItems = useMemo(() => items.filter((it) => it.selected), [items]);
  const selectedIncomeItems = useMemo(
    () => incomeItems.filter((inc) => inc.selected),
    [incomeItems]
  );

  const reconciledCount = useMemo(
    () =>
      selectedExpenseItems.filter(
        (it) => it.matchedPendingExpense && it.reconcileEnabled
      ).length,
    [selectedExpenseItems]
  );

  const selectedExpensesTotal = useMemo(
    () => selectedExpenseItems.reduce((acc, it) => acc + it.amount, 0),
    [selectedExpenseItems]
  );

  const lowConfidenceCount = useMemo(
    () =>
      activeItems.filter(
        (it) => it.confidence === 'low' && !(it.matchedPendingExpense && it.reconcileEnabled)
      ).length,
    [activeItems]
  );

  const totalSelectedCount = selectedExpenseItems.length + selectedIncomeItems.length;

  const resetModalState = () => {
    setIsLoading(false);
    setError('');
    setDetectedFormat(null);
    setItems([]);
    setIncomeItems([]);
    setIgnoredDuplicates(0);
    setLearnedRules({});
    setNewIgnoredKeys([]);
    setShowIncomesSection(false);
    setShowIgnoredAccordion(false);
    setHasParsedFile(false);
    setRawSampleLines([]);
    setShowSampleLines(false);
    setCopiedSample(false);
    setIsSubmitting(false);
    setShowDiscardConfirm(false);
  };

  useEffect(() => {
    if (!isOpen) {
      onParsingChange?.(false);
    }
    return () => {
      onParsingChange?.(false);
    };
  }, [isOpen, onParsingChange]);

  const handleClose = () => {
    onParsingChange?.(false);
    resetModalState();
    onClose();
  };

  const isDirty = hasParsedFile && (items.length > 0 || incomeItems.length > 0);

  const handleRequestClose = () => {
    if (isLoading || isSubmitting) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    handleClose();
  };

  const handleSelectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    onParsingChange?.(true);
    setError('');

    try {
      const result = await parseBankStatementFile(
        file,
        existingExpenses,
        { ...categoryRules, ...learnedRules },
        [...ignoredRules, ...newIgnoredKeys],
        referenceYear,
        existingIncomes,
        recurringExpenses
      );
      setDetectedFormat(result.format);
      setItems(result.items);
      setIncomeItems(result.incomeItems);
      setShowIncomesSection(result.items.filter((i) => !i.autoIgnored).length === 0 && result.incomeItems.length > 0);
      setIgnoredDuplicates(result.ignoredDuplicates);
      setRawSampleLines(result.rawSampleLines ?? []);
      setShowSampleLines(false);
      setCopiedSample(false);
      setHasParsedFile(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler esse extrato. Tente exportar em OFX ou CSV.'
      );
    } finally {
      setIsLoading(false);
      onParsingChange?.(false);
      e.target.value = '';
    }
  };

  const toggleItem = (tempId: string) => {
    setItems((prev) =>
      prev.map((it) => (it.tempId === tempId ? { ...it, selected: !it.selected } : it))
    );
  };

  const toggleReconcile = (tempId: string) => {
    setItems((prev) =>
      prev.map((it) =>
        it.tempId === tempId ? { ...it, reconcileEnabled: !it.reconcileEnabled } : it
      )
    );
  };

  const toggleAllActive = () => {
    const allSelected = activeItems.length > 0 && activeItems.every((it) => it.selected);
    setItems((prev) =>
      prev.map((it) => (it.autoIgnored ? it : { ...it, selected: !allSelected }))
    );
  };

  const updateDescription = (tempId: string, description: string) => {
    setItems((prev) =>
      prev.map((it) => (it.tempId === tempId ? { ...it, description } : it))
    );
  };

  const updateCategoryAndLearn = (item: ParsedStatementItem, category: CategoryKey) => {
    const merchantKey = extractMerchantKey(item.description || item.rawDescription);
    if (merchantKey) {
      setLearnedRules((prev) => ({ ...prev, [merchantKey]: category }));
    }

    setItems((prev) =>
      prev.map((it) => {
        if (it.tempId === item.tempId) {
          return { ...it, category, confidence: 'learned', matchedRule: merchantKey };
        }
        const otherKey = extractMerchantKey(it.description || it.rawDescription);
        if (merchantKey && otherKey === merchantKey) {
          return { ...it, category, confidence: 'learned', matchedRule: merchantKey };
        }
        return it;
      })
    );
  };

  const handleIgnoreAlways = (item: ParsedStatementItem) => {
    const merchantKey = extractMerchantKey(item.rawDescription || item.description);
    if (!merchantKey) return;

    onAddIgnoredRule(merchantKey);
    setNewIgnoredKeys((prev) => Array.from(new Set([...prev, merchantKey])));

    setItems((prev) =>
      prev.map((it) => {
        const key = extractMerchantKey(it.rawDescription || it.description);
        if (it.tempId === item.tempId || key === merchantKey) {
          return {
            ...it,
            selected: false,
            autoIgnored: true,
            ignoreReason: `Ignorado sempre (${merchantKey})`,
          };
        }
        return it;
      })
    );
  };

  const updatePaymentMethod = (tempId: string, paymentMethod: PaymentMethod) => {
    setItems((prev) =>
      prev.map((it) => (it.tempId === tempId ? { ...it, paymentMethod } : it))
    );
  };

  // Manipuladores de Entradas Opcionais
  const toggleIncomeItem = (tempId: string) => {
    setIncomeItems((prev) =>
      prev.map((inc) => (inc.tempId === tempId ? { ...inc, selected: !inc.selected } : inc))
    );
  };

  const updateIncomeDescription = (tempId: string, description: string) => {
    setIncomeItems((prev) =>
      prev.map((inc) => (inc.tempId === tempId ? { ...inc, description } : inc))
    );
  };

  const updateIncomeTag = (tempId: string, tag: IncomeTag) => {
    setIncomeItems((prev) =>
      prev.map((inc) => (inc.tempId === tempId ? { ...inc, tag } : inc))
    );
  };

  const handleConfirm = () => {
    if (isSubmitting || totalSelectedCount === 0) return;

    setIsSubmitting(true);
    try {
      const newExpenses: NewExpenseInput[] = [];
      const reconciledExpenses: ReconciledExpenseImport[] = [];

      for (const it of selectedExpenseItems) {
        if (it.matchedPendingExpense && it.reconcileEnabled) {
          reconciledExpenses.push({
            pendingExpenseId: it.matchedPendingExpense.id,
            realAmount: it.amount,
            paidDate: it.date,
            paymentMethod: it.paymentMethod,
            importHash: it.importHash,
          });
        } else {
          newExpenses.push({
            date: it.date,
            description: it.description.trim() || it.rawDescription,
            amount: it.amount,
            category: it.category,
            paymentMethod: it.paymentMethod,
            status: 'pago',
            importHash: it.importHash,
          });
        }
      }

      const newIncomes: NewExtraIncomeInput[] = selectedIncomeItems.map((inc) => ({
        date: inc.date,
        description: inc.description.trim() || inc.rawDescription,
        amount: inc.amount,
        status: 'recebido',
        tag: inc.tag,
        importHash: inc.importHash,
      }));

      onConfirmImportBatch({
        newExpenses,
        reconciledExpenses,
        newIncomes,
        learnedRules,
        newIgnoredRules: newIgnoredKeys,
      });
      handleClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopySample = async () => {
    if (rawSampleLines.length === 0) return;
    const text = rawSampleLines.slice(0, 15).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSample(true);
      window.setTimeout(() => setCopiedSample(false), 2500);
    } catch {
      setShowSampleLines(true);
    }
  };

  const learnedCount = Object.keys(learnedRules).length;
  const newExpensesCount = Math.max(0, selectedExpenseItems.length - reconciledCount);
  const selectedIncomesCount = selectedIncomeItems.length;

  const submitButtonLabel = (() => {
    if (isSubmitting) return 'Importando lançamentos...';
    if (totalSelectedCount === 0) return 'Selecione ao menos 1 item para importar';

    const actionParts: string[] = [];
    if (newExpensesCount > 0) {
      actionParts.push(
        `Importar ${newExpensesCount} ${newExpensesCount === 1 ? 'gasto' : 'gastos'}`
      );
    }
    if (reconciledCount > 0) {
      const verb = actionParts.length > 0 ? 'quitar' : 'Quitar';
      actionParts.push(
        `${verb} ${reconciledCount} ${reconciledCount === 1 ? 'conta' : 'contas'}`
      );
    }
    if (selectedIncomesCount > 0) {
      const verb = actionParts.length > 0 ? 'importar' : 'Importar';
      actionParts.push(
        `${verb} ${selectedIncomesCount} ${selectedIncomesCount === 1 ? 'entrada' : 'entradas'}`
      );
    }

    if (actionParts.length === 1) return actionParts[0];
    if (actionParts.length === 2) return `${actionParts[0]} e ${actionParts[1]}`;
    return `${actionParts[0]}, ${actionParts[1]} e ${actionParts[2]}`;
  })();

  return (
    <BottomSheetModal
      isOpen={isOpen}
      onClose={handleRequestClose}
      maxWidthClass="sm:max-w-2xl"
      panelClassName="flex flex-col max-h-[92vh] overflow-hidden"
    >
      <div className="flex items-center justify-between gap-3 px-5 pb-4 pt-2 sm:py-4 border-b border-line">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-ink leading-snug tracking-tight">
              Importar Extrato Bancário
            </h2>
            <p className="text-xs text-ink-muted leading-snug mt-0.5">
              Classificação automática e conciliação inteligente de contas a pagar
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRequestClose}
          className="p-2 rounded-full bg-subtle text-ink-muted hover:text-ink transition shrink-0"
          aria-label="Fechar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {showDiscardConfirm && (
            <UnsavedChangesBanner
              message="Você já carregou os lançamentos deste extrato. Deseja fechar sem importar?"
              onKeepEditing={() => setShowDiscardConfirm(false)}
              onDiscard={() => {
                setShowDiscardConfirm(false);
                handleClose();
              }}
            />
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".ofx,.qfx,.csv,.txt,.pdf,application/pdf,text/csv,text/plain"
            onChange={handleSelectFile}
            className="hidden"
          />

          {!hasParsedFile ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-2xl bg-accent-soft/70 border border-line p-3.5 text-xs sm:text-sm text-ink">
                <Info className="w-4 h-4 text-accent-soft-ink shrink-0 mt-0.5" />
                <p>
                  <strong>Dica rápida:</strong> Aceita extratos de bancos como{' '}
                  <strong>Itaú, PicPay, Nubank e Inter</strong> em <strong>OFX</strong>,{' '}
                  <strong>CSV</strong> ou <strong>PDF</strong> (até 10 MB). Contas{' '}
                  <em>A pagar</em> do mês são reconhecidas e quitadas sem duplicar!
                </p>
              </div>

              <button
                type="button"
                disabled={isLoading}
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-line hover:border-accent bg-subtle/60 hover:bg-accent-soft/30 px-6 py-10 text-center transition"
              >
                {isLoading ? (
                  <>
                    {maxEnabled ? (
                      <MaxAvatar mood="thinking" size="md" />
                    ) : (
                      <Loader2 className="w-9 h-9 animate-spin text-accent-soft-ink" />
                    )}
                    <p className="text-sm font-bold text-ink">
                      Lendo extrato, conciliando contas pendentes e classificando gastos...
                    </p>
                  </>
                ) : (
                  <>
                    <div className="w-14 h-14 rounded-2xl bg-accent text-accent-fg flex items-center justify-center shadow-md">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm sm:text-base font-extrabold text-ink">
                        Escolher arquivo de extrato (.OFX, .CSV ou .PDF)
                      </p>
                      <p className="text-xs text-ink-muted mt-1">
                        Você poderá revisar tudo antes de salvar
                      </p>
                    </div>
                  </>
                )}
              </button>

              {error && (
                <div className="flex items-center gap-2 rounded-2xl bg-rose-500/10 border border-rose-500/30 p-3.5 text-xs sm:text-sm font-semibold text-rose-500">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-elevated border border-line rounded-2xl px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                  <span className="font-extrabold bg-accent-soft text-accent-soft-ink px-2.5 py-0.5 rounded-lg">
                    {detectedFormat}
                  </span>
                  <span className="font-bold text-ink">
                    {activeItems.length}{' '}
                    {activeItems.length === 1 ? 'gasto identificado' : 'gastos identificados'}
                  </span>
                  {reconciledCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-500">
                      • <Link2 className="w-3.5 h-3.5" /> {reconciledCount}{' '}
                      {reconciledCount === 1 ? 'conta conciliada' : 'contas conciliadas'}
                    </span>
                  )}
                  {lowConfidenceCount > 0 && (
                    <span className="text-xs font-bold text-amber-500">
                      • {lowConfidenceCount} para revisar
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={resetModalState}
                  className="text-xs font-bold text-accent-soft-ink hover:underline"
                >
                  Trocar arquivo
                </button>
              </div>

              {ignoredDuplicates > 0 && (
                <div className="flex items-center gap-2 rounded-2xl bg-amber-500/15 border border-amber-500/30 px-4 py-2.5 text-xs font-bold text-amber-500">
                  <Info className="w-4 h-4 shrink-0" />
                  <span>
                    {ignoredDuplicates}{' '}
                    {ignoredDuplicates === 1
                      ? 'lançamento já existente foi ignorado'
                      : 'lançamentos já existentes foram ignorados'}
                  </span>
                </div>
              )}

              {learnedCount > 0 && (
                <div className="flex items-center gap-2 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2 text-xs font-bold text-emerald-500">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    {learnedCount}{' '}
                    {learnedCount === 1
                      ? 'estabelecimento aprendido para os próximos meses!'
                      : 'estabelecimentos aprendidos para os próximos meses!'}
                  </span>
                </div>
              )}

              {/* Seção Opcional: Entradas encontradas no extrato */}
              {incomeItems.length > 0 && (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.04] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowIncomesSection((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left text-xs sm:text-sm font-extrabold text-emerald-500 hover:bg-emerald-500/10 transition"
                  >
                    <span className="flex items-center gap-2">
                      <ArrowUpCircle className="w-4 h-4 shrink-0" />
                      <span>
                        Entradas encontradas ({incomeItems.length})
                        {selectedIncomeItems.length > 0
                          ? ` • ${selectedIncomeItems.length} selecionada(s)`
                          : ' • toque se quiser importar salário ou Pix recebidos'}
                      </span>
                    </span>
                    {showIncomesSection ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    )}
                  </button>

                  {showIncomesSection && (
                    <div className="p-3.5 pt-2 border-t border-emerald-500/20 space-y-2.5">
                      <p className="text-[11px] text-ink-muted px-1">
                        Resgates de CDB, rendimentos e transferências internas já foram filtrados.
                        Marque apenas as entradas reais que você ainda não anotou no mês:
                      </p>
                      {incomeItems.map((inc) => (
                        <div
                          key={inc.tempId}
                          className={`rounded-2xl border p-3 space-y-2 transition ${
                            inc.selected
                              ? 'bg-card border-emerald-500/45 shadow-sm'
                              : 'bg-card/60 border-line-subtle opacity-80'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleIncomeItem(inc.tempId)}
                              className="inline-flex items-center gap-2 text-xs font-bold text-ink-secondary"
                            >
                              {inc.selected ? (
                                <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-ink-muted shrink-0" />
                              )}
                              <span>{formatDateBR(inc.date)}</span>
                            </button>

                            <span className="text-sm font-extrabold text-emerald-500">
                              +{formatCurrency(inc.amount, privacyMode)}
                            </span>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={inc.description}
                              onChange={(e) =>
                                updateIncomeDescription(inc.tempId, e.target.value)
                              }
                              className="flex-1 rounded-xl bg-subtle border border-line px-3 py-1.5 text-base sm:text-xs font-semibold text-ink focus:outline-none focus:border-emerald-500"
                            />
                            <select
                              value={inc.tag}
                              onChange={(e) =>
                                updateIncomeTag(inc.tempId, e.target.value as IncomeTag)
                              }
                              className="rounded-xl bg-subtle border border-line px-2.5 py-1.5 text-base sm:text-xs font-bold text-ink focus:outline-none focus:border-emerald-500"
                            >
                              {INCOME_TAGS.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeItems.length === 0 &&
              ignoredItems.length === 0 &&
              incomeItems.length === 0 ? (
                <div className="py-6 space-y-4">
                  <div className="text-center space-y-2">
                    <p className="text-sm sm:text-base font-extrabold text-ink">
                      {detectedFormat === 'PDF' && ignoredDuplicates === 0
                        ? 'Conseguimos abrir o PDF, mas o formato desse banco ainda não foi reconhecido automaticamente.'
                        : 'Nenhum lançamento novo encontrado neste arquivo.'}
                    </p>
                    <p className="text-xs sm:text-sm text-ink-muted max-w-md mx-auto">
                      {ignoredDuplicates > 0
                        ? 'Todos os itens deste extrato já tinham sido importados antes!'
                        : detectedFormat === 'PDF'
                          ? 'Se o aplicativo do banco oferecer exportação em OFX ou CSV, tente por lá — ou use a amostra abaixo (com CPF e conta ocultados) para ajustarmos em segundos.'
                          : 'Verifique se o arquivo possui movimentações ou tente o formato OFX/CSV.'}
                    </p>
                  </div>

                  {detectedFormat === 'PDF' &&
                    ignoredDuplicates === 0 &&
                    rawSampleLines.length > 0 && (
                      <div className="rounded-2xl border border-line bg-elevated p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={handleCopySample}
                            className="inline-flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-accent-fg text-xs font-bold px-3.5 py-2 rounded-xl transition"
                          >
                            {copiedSample ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Amostra copiada!
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copiar amostra do formato (sem dados sensíveis)
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setShowSampleLines((v) => !v)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-accent-soft-ink hover:underline"
                          >
                            {showSampleLines ? (
                              <>
                                <ChevronUp className="w-4 h-4" />
                                Ocultar linhas extraídas
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-4 h-4" />
                                Ver primeiras linhas extraídas ({rawSampleLines.length})
                              </>
                            )}
                          </button>
                        </div>

                        {showSampleLines && (
                          <pre className="max-h-52 overflow-auto rounded-xl bg-card border border-line p-3 text-[11px] leading-relaxed font-mono text-ink-secondary whitespace-pre-wrap break-words">
                            {rawSampleLines.slice(0, 15).join('\n')}
                          </pre>
                        )}
                      </div>
                    )}
                </div>
              ) : (
                <>
                  {activeItems.length > 0 && (
                    <>
                      <div className="flex items-center justify-between px-1 text-xs font-bold text-ink-secondary">
                        <button
                          type="button"
                          onClick={toggleAllActive}
                          className="inline-flex items-center gap-1.5 hover:text-ink transition"
                        >
                          {activeItems.every((it) => it.selected) ? (
                            <CheckSquare className="w-4 h-4 text-accent-soft-ink" />
                          ) : (
                            <Square className="w-4 h-4 text-ink-muted" />
                          )}
                          <span>
                            {activeItems.every((it) => it.selected)
                              ? 'Desmarcar gastos'
                              : 'Selecionar todos os gastos'}
                          </span>
                        </button>
                        <span>
                          Gastos selecionados:{' '}
                          <strong className="text-ink">
                            {formatCurrency(selectedExpensesTotal, privacyMode)}
                          </strong>
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {activeItems.map((item) => (
                          <ImportReviewRow
                            key={item.tempId}
                            item={item}
                            privacyMode={privacyMode}
                            onToggleSelect={toggleItem}
                            onToggleReconcile={toggleReconcile}
                            onChangeDescription={updateDescription}
                            onChangeCategory={updateCategoryAndLearn}
                            onChangePaymentMethod={updatePaymentMethod}
                            onIgnoreAlways={handleIgnoreAlways}
                          />
                        ))}
                      </div>
                    </>
                  )}

                  {ignoredItems.length > 0 && (
                    <div className="rounded-2xl border border-line bg-elevated overflow-hidden mt-3">
                      <button
                        type="button"
                        onClick={() => setShowIgnoredAccordion((v) => !v)}
                        className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left text-xs sm:text-sm font-bold text-ink-secondary hover:text-ink transition"
                      >
                        <span className="flex items-center gap-2">
                          <EyeOff className="w-4 h-4 text-ink-muted shrink-0" />
                          <span>
                            {ignoredItems.length}{' '}
                            {ignoredItems.length === 1
                              ? 'movimentação ignorada automaticamente (aplicações, resgates e saldos)'
                              : 'movimentações ignoradas automaticamente (aplicações, resgates e saldos)'}
                          </span>
                        </span>
                        {showIgnoredAccordion ? (
                          <ChevronUp className="w-4 h-4 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 shrink-0" />
                        )}
                      </button>

                      {showIgnoredAccordion && (
                        <div className="p-3.5 pt-1 border-t border-line-subtle space-y-2.5">
                          <p className="text-[11px] text-ink-muted px-1">
                            Estes itens vieram desmarcados para não inflar seus gastos. Se quiser
                            incluir algum, basta marcar a caixinha dele:
                          </p>
                          {ignoredItems.map((item) => (
                            <ImportReviewRow
                              key={item.tempId}
                              item={item}
                              isFromIgnoredList
                              privacyMode={privacyMode}
                              onToggleSelect={toggleItem}
                              onChangeDescription={updateDescription}
                              onChangeCategory={updateCategoryAndLearn}
                              onChangePaymentMethod={updatePaymentMethod}
                              onIgnoreAlways={handleIgnoreAlways}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {hasParsedFile && (items.length > 0 || incomeItems.length > 0) && (
          <div className="px-5 py-4 border-t border-line bg-card">
            <button
              type="button"
              disabled={totalSelectedCount === 0 || isSubmitting}
              onClick={handleConfirm}
              className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover disabled:opacity-40 text-accent-fg font-bold text-base py-3.5 rounded-2xl shadow-md transition"
            >
              {isSubmitting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Check className="w-5 h-5" />
              )}
              {submitButtonLabel}
            </button>
          </div>
        )}
    </BottomSheetModal>
  );
}

export default ImportStatementModal;
