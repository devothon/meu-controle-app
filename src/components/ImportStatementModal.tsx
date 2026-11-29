import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  EyeOff,
  FileSpreadsheet,
  Info,
  Loader2,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { CATEGORIES, PAYMENT_METHODS } from '../data/initialData';
import { extractMerchantKey } from '../services/categorizer';
import {
  parseBankStatementFile,
  ParsedStatementItem,
} from '../services/statementParser';
import {
  CategoryKey,
  CategoryRulesMap,
  ConfidenceLevel,
  Expense,
  PaymentMethod,
} from '../types';
import { formatCurrency, formatDateBR } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface ImportStatementModalProps {
  isOpen: boolean;
  existingExpenses: Expense[];
  categoryRules: CategoryRulesMap;
  ignoredRules: string[];
  referenceYear: number;
  onClose: () => void;
  onAddIgnoredRule: (merchantKey: string) => void;
  onConfirmImport: (
    items: Array<Omit<Expense, 'id'>>,
    learnedRules: CategoryRulesMap,
    newIgnoredRules: string[]
  ) => void;
}

const CONFIDENCE_ORDER: Record<ConfidenceLevel, number> = {
  low: 0,
  learned: 1,
  high: 2,
};

function ConfidenceBadge({ confidence }: { confidence: ConfidenceLevel }) {
  if (confidence === 'low') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-amber-500/15 text-amber-500 border border-amber-500/30 px-2 py-0.5 rounded-full">
        <AlertTriangle className="w-3 h-3" />
        Revisar
      </span>
    );
  }
  if (confidence === 'learned') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 px-2 py-0.5 rounded-full">
        <Sparkles className="w-3 h-3" />
        Aprendido
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-subtle text-ink-muted px-2 py-0.5 rounded-full">
      <Check className="w-3 h-3" />
      Automático
    </span>
  );
}

export function ImportStatementModal({
  isOpen,
  existingExpenses,
  categoryRules,
  ignoredRules,
  referenceYear,
  onClose,
  onAddIgnoredRule,
  onConfirmImport,
}: ImportStatementModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const [detectedFormat, setDetectedFormat] = useState<'OFX' | 'CSV' | 'PDF' | null>(null);
  const [items, setItems] = useState<ParsedStatementItem[]>([]);
  const [ignoredDuplicates, setIgnoredDuplicates] = useState<number>(0);
  const [learnedRules, setLearnedRules] = useState<CategoryRulesMap>({});
  const [newIgnoredKeys, setNewIgnoredKeys] = useState<string[]>([]);
  const [showIgnoredAccordion, setShowIgnoredAccordion] = useState(false);
  const [hasParsedFile, setHasParsedFile] = useState(false);

  // Separa itens principais (ordenando confidence === 'low' no topo!) e itens auto-ignorados
  const activeItems = useMemo(() => {
    return items
      .filter((it) => !it.autoIgnored)
      .sort((a, b) => {
        const diff = CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence];
        if (diff !== 0) return diff;
        return b.date.localeCompare(a.date);
      });
  }, [items]);

  const ignoredItems = useMemo(
    () => items.filter((it) => it.autoIgnored),
    [items]
  );

  const selectedItems = useMemo(
    () => items.filter((it) => it.selected),
    [items]
  );

  const selectedTotal = useMemo(
    () => selectedItems.reduce((acc, it) => acc + it.amount, 0),
    [selectedItems]
  );

  const lowConfidenceCount = useMemo(
    () => activeItems.filter((it) => it.confidence === 'low').length,
    [activeItems]
  );

  if (!isOpen) return null;

  const resetModalState = () => {
    setIsLoading(false);
    setError('');
    setDetectedFormat(null);
    setItems([]);
    setIgnoredDuplicates(0);
    setLearnedRules({});
    setNewIgnoredKeys([]);
    setShowIgnoredAccordion(false);
    setHasParsedFile(false);
  };

  const handleClose = () => {
    resetModalState();
    onClose();
  };

  const handleSelectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setError('');

    try {
      const result = await parseBankStatementFile(
        file,
        existingExpenses,
        { ...categoryRules, ...learnedRules },
        [...ignoredRules, ...newIgnoredKeys],
        referenceYear
      );
      setDetectedFormat(result.format);
      setItems(result.items);
      setIgnoredDuplicates(result.ignoredDuplicates);
      setHasParsedFile(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler esse extrato. Tente exportar em OFX ou CSV.'
      );
    } finally {
      setIsLoading(false);
      e.target.value = '';
    }
  };

  const toggleItem = (tempId: string) => {
    setItems((prev) =>
      prev.map((it) => (it.tempId === tempId ? { ...it, selected: !it.selected } : it))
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

  const handleConfirm = () => {
    if (selectedItems.length === 0) return;
    const toImport: Array<Omit<Expense, 'id'>> = selectedItems.map((it) => ({
      date: it.date,
      description: it.description.trim() || it.rawDescription,
      amount: it.amount,
      category: it.category,
      paymentMethod: it.paymentMethod,
      status: 'pago',
      importHash: it.importHash,
    }));
    onConfirmImport(toImport, learnedRules, newIgnoredKeys);
    handleClose();
  };

  const learnedCount = Object.keys(learnedRules).length;

  const renderItemRow = (item: ParsedStatementItem, isFromIgnoredList = false) => (
    <div
      key={item.tempId}
      className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
        item.selected
          ? item.confidence === 'low' && !isFromIgnoredList
            ? 'bg-card border-amber-500/40 shadow-sm'
            : 'bg-card border-line shadow-sm'
          : 'bg-subtle/40 border-line-subtle opacity-70'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => toggleItem(item.tempId)}
            className="inline-flex items-center gap-2 text-xs font-bold text-ink-secondary"
          >
            {item.selected ? (
              <CheckSquare className="w-4 h-4 text-accent-soft-ink shrink-0" />
            ) : (
              <Square className="w-4 h-4 text-ink-muted shrink-0" />
            )}
            <span>{formatDateBR(item.date)}</span>
          </button>

          {!isFromIgnoredList ? (
            <ConfidenceBadge confidence={item.confidence} />
          ) : (
            <span className="text-[11px] font-semibold bg-subtle text-ink-muted px-2 py-0.5 rounded-full">
              {item.ignoreReason || 'Movimentação ignorada'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!isFromIgnoredList && (
            <button
              type="button"
              onClick={() => handleIgnoreAlways(item)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-muted hover:text-rose-500 px-2 py-1 rounded-lg hover:bg-rose-500/10 transition"
              title={`Ignorar sempre "${item.merchantKey}" nas próximas importações`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ignorar sempre</span>
            </button>
          )}

          <span className="text-sm sm:text-base font-extrabold text-ink">
            {formatCurrency(item.amount)}
          </span>
        </div>
      </div>

      {/* Descrição editável */}
      <input
        type="text"
        value={item.description}
        onChange={(e) => updateDescription(item.tempId, e.target.value)}
        className="w-full rounded-xl bg-subtle border border-line px-3 py-2 text-base font-semibold text-ink focus:outline-none focus:border-accent focus:bg-card transition"
        aria-label="Descrição do lançamento"
      />

      {/* Seletores rápidos de Categoria e Meio */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = item.category === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => updateCategoryAndLearn(item, cat.key)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold border transition ${
                  active
                    ? 'border-accent bg-accent-soft text-accent-soft-ink'
                    : 'border-line bg-subtle text-ink-muted hover:text-ink'
                }`}
              >
                <CategoryIcon category={cat.key} className="w-3.5 h-3.5" />
                {cat.shortLabel}
              </button>
            );
          })}
        </div>

        <select
          value={item.paymentMethod}
          onChange={(e) =>
            updatePaymentMethod(item.tempId, e.target.value as PaymentMethod)
          }
          aria-label="Forma de pagamento"
          className="rounded-xl bg-subtle border border-line px-2.5 py-1 text-base sm:text-xs font-bold text-ink focus:outline-none focus:border-accent"
        >
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-2xl bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-line flex flex-col max-h-[92vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-line">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-ink truncate">
                Importar Extrato Bancário
              </h2>
              <p className="text-xs text-ink-muted truncate">
                Classificação automática inteligente com aprendizado local
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-full bg-subtle text-ink-muted hover:text-ink transition shrink-0"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".ofx,.qfx,.csv,.pdf,application/pdf,text/csv"
            onChange={handleSelectFile}
            className="hidden"
          />

          {!hasParsedFile ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-2xl bg-accent-soft/70 border border-line p-3.5 text-xs sm:text-sm text-ink">
                <Info className="w-4 h-4 text-accent-soft-ink shrink-0 mt-0.5" />
                <p>
                  <strong>Dica rápida:</strong> Recomendamos exportar em{' '}
                  <strong>OFX</strong> ou <strong>CSV</strong> no Itaú para 100% de precisão
                  (arquivos <strong>PDF</strong> também são aceitos). Aplicações em CDB, resgates e
                  saldos são separados automaticamente!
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
                    <Loader2 className="w-9 h-9 animate-spin text-accent-soft-ink" />
                    <p className="text-sm font-bold text-ink">
                      Lendo extrato, limpando códigos e classificando gastos...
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
              {/* Resumo da leitura */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-elevated border border-line rounded-2xl px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                  <span className="font-extrabold bg-accent-soft text-accent-soft-ink px-2.5 py-0.5 rounded-lg">
                    {detectedFormat}
                  </span>
                  <span className="font-bold text-ink">
                    {activeItems.length}{' '}
                    {activeItems.length === 1 ? 'gasto identificado' : 'gastos identificados'}
                  </span>
                  {lowConfidenceCount > 0 && (
                    <span className="text-xs font-bold text-amber-500">
                      • {lowConfidenceCount} para revisar no topo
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

              {activeItems.length === 0 && ignoredItems.length === 0 ? (
                <div className="text-center py-8 space-y-2">
                  <p className="text-sm font-bold text-ink">
                    Nenhum lançamento novo encontrado neste arquivo.
                  </p>
                  <p className="text-xs text-ink-muted">
                    {ignoredDuplicates > 0
                      ? 'Todos os gastos deste extrato já tinham sido importados antes!'
                      : 'Verifique se o arquivo possui saídas/débitos ou tente o formato OFX/CSV.'}
                  </p>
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
                          Total selecionado:{' '}
                          <strong className="text-ink">{formatCurrency(selectedTotal)}</strong>
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {activeItems.map((item) => renderItemRow(item, false))}
                      </div>
                    </>
                  )}

                  {/* Seção recolhida (Accordion) de Movimentações Ignoradas Automaticamente */}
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
                          {ignoredItems.map((item) => renderItemRow(item, true))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Rodapé de confirmação */}
        {hasParsedFile && items.length > 0 && (
          <div className="px-5 py-4 border-t border-line bg-card">
            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={handleConfirm}
              className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover disabled:opacity-40 text-accent-fg font-bold text-base py-3.5 rounded-2xl shadow-md transition"
            >
              <Check className="w-5 h-5" />
              Importar {selectedItems.length}{' '}
              {selectedItems.length === 1 ? 'gasto selecionado' : 'gastos selecionados'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
