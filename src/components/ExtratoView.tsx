import { motion } from 'framer-motion';
import {
  ArrowUpCircle,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FileUp,
  Paperclip,
  Pencil,
  Plus,
  PlusCircle,
  Receipt,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { CATEGORIES, CATEGORY_MAP } from '../data/initialData';
import { StatementImportBatchPayload } from '../hooks/useFinanceStore';
import {
  AttachmentMeta,
  CategoryKey,
  CategoryRulesMap,
  Expense,
  ExtraIncome,
  RecurringExpense,
} from '../types';
import { formatCurrency, formatDayHeader, getCurrentMonthKey, getTodayISO } from '../utils/format';
import { SubscriptionsRadarResult } from '../utils/financialInsights';
import { playTap } from '../utils/soundEngine';
import { CategoryIcon, PaymentIcon } from './CategoryIcon';
import { InfoTip } from './InfoTip';
import { MonthSelector } from './MonthSelector';
import { AnimatedCurrency } from './motion/AnimatedCurrency';
import { SPRING_SNAPPY, useAppMotion } from './motion/useAppMotion';
import { QuickSettleModal, QuickSettleTarget } from './QuickSettleModal';
import { SubscriptionsRadarCard } from './SubscriptionsRadarCard';

const AttachmentViewerModal = lazy(() => import('./AttachmentViewerModal'));
const ImportStatementModal = lazy(() => import('./ImportStatementModal'));

type TimelineFilter = 'all' | 'expenses' | 'incomes' | 'pending';

type TimelineEntry =
  | { entryType: 'expense'; date: string; createdAt: string; expense: Expense }
  | { entryType: 'income'; date: string; createdAt: string; income: ExtraIncome };

interface ExtratoViewProps {
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  privacyMode: boolean;
  expenses: Expense[];
  allExpenses: Expense[];
  monthExtraIncomes: ExtraIncome[];
  allExtraIncomes: ExtraIncome[];
  recurringExpenses: RecurringExpense[];
  pendingRecurring: RecurringExpense[];
  categoryRules: CategoryRulesMap;
  ignoredRules: string[];
  onLaunchRecurring: () => void;
  onAddIgnoredRule: (merchantKey: string) => void;
  onEditExpense: (expense: Expense) => void;
  onEditIncome: (income: ExtraIncome) => void;
  onMarkAsPaid: (id: string) => void;
  onSettleVariableExpense: (
    expenseId: string,
    realAmount: number,
    attachment?: { meta: AttachmentMeta; blob: Blob }
  ) => Promise<void> | void;
  onMarkIncomeAsReceived: (id: string, finalAmount?: number) => void;
  onDeleteExpense: (id: string) => void;
  onDeleteInstallmentGroup: (groupId: string) => void;
  onDeleteExtraIncome: (id: string) => void;
  onOpenNewExpense: () => void;
  onOpenNewIncome: () => void;
  onImportStatementBatch: (payload: StatementImportBatchPayload) => void;
  onNotify?: (msg: string) => void;
  openImportSignal?: number;
  externalFilterRequest?: { token: number; filter: TimelineFilter } | null;
  subscriptionsRadar: SubscriptionsRadarResult;
  onGoToRecurringSettings: () => void;
  onParsingStatementChange?: (isParsing: boolean) => void;
}

export function ExtratoView({
  selectedMonth,
  onChangeMonth,
  privacyMode,
  expenses,
  allExpenses,
  monthExtraIncomes,
  allExtraIncomes,
  recurringExpenses,
  pendingRecurring,
  categoryRules,
  ignoredRules,
  onLaunchRecurring,
  onAddIgnoredRule,
  onEditExpense,
  onEditIncome,
  onMarkAsPaid,
  onSettleVariableExpense,
  onMarkIncomeAsReceived,
  onDeleteExpense,
  onDeleteInstallmentGroup,
  onDeleteExtraIncome,
  onOpenNewExpense,
  onOpenNewIncome,
  onImportStatementBatch,
  onNotify,
  openImportSignal = 0,
  externalFilterRequest = null,
  subscriptionsRadar,
  onGoToRecurringSettings,
  onParsingStatementChange,
}: ExtratoViewProps) {
  const { reducedMotion, tapScale } = useAppMotion();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TimelineFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'with_receipt' | CategoryKey>('all');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [viewingReceiptExpense, setViewingReceiptExpense] = useState<Expense | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [hasOpenedImport, setHasOpenedImport] = useState(false);
  const [quickSettleTarget, setQuickSettleTarget] = useState<QuickSettleTarget | null>(null);

  const openImportModal = () => {
    playTap();
    setHasOpenedImport(true);
    setIsImportModalOpen(true);
  };

  useEffect(() => {
    if (openImportSignal > 0) {
      setHasOpenedImport(true);
      setIsImportModalOpen(true);
    }
  }, [openImportSignal]);

  useEffect(() => {
    if (externalFilterRequest && externalFilterRequest.token > 0) {
      setTypeFilter(externalFilterRequest.filter);
      setCategoryFilter('all');
      setSearch('');
    }
  }, [externalFilterRequest]);

  const todayIso = getTodayISO();

  const pendingExpensesCount = useMemo(
    () => expenses.filter((e) => e.status === 'pendente').length,
    [expenses]
  );

  const filteredEntries = useMemo<TimelineEntry[]>(() => {
    const q = search.trim().toLowerCase();
    const list: TimelineEntry[] = [];

    const includeExpenses = typeFilter !== 'incomes';
    const includeIncomes =
      (typeFilter === 'all' || typeFilter === 'incomes') && categoryFilter === 'all';

    if (includeExpenses) {
      for (const exp of expenses) {
        const isPending = exp.status === 'pendente';
        if (typeFilter === 'pending' && !isPending) continue;
        if (categoryFilter === 'with_receipt' && !exp.attachmentMeta) continue;
        if (
          categoryFilter !== 'all' &&
          categoryFilter !== 'with_receipt' &&
          exp.category !== categoryFilter
        ) {
          continue;
        }
        if (
          q &&
          !exp.description.toLowerCase().includes(q) &&
          !exp.paymentMethod.toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push({
          entryType: 'expense',
          date: exp.date,
          createdAt: exp.createdAt,
          expense: exp,
        });
      }
    }

    if (includeIncomes) {
      for (const inc of monthExtraIncomes) {
        const tag = (inc.tag ?? 'Extra').toLowerCase();
        if (
          q &&
          !inc.description.toLowerCase().includes(q) &&
          !tag.includes(q)
        ) {
          continue;
        }
        list.push({
          entryType: 'income',
          date: inc.date,
          createdAt: inc.createdAt,
          income: inc,
        });
      }
    }

    return list.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [expenses, monthExtraIncomes, typeFilter, categoryFilter, search]);

  const groupedByDate = useMemo(() => {
    const groups: {
      date: string;
      expensesSum: number;
      incomesSum: number;
      items: TimelineEntry[];
    }[] = [];
    const map = new Map<
      string,
      { date: string; expensesSum: number; incomesSum: number; items: TimelineEntry[] }
    >();

    for (const entry of filteredEntries) {
      let group = map.get(entry.date);
      if (!group) {
        group = { date: entry.date, expensesSum: 0, incomesSum: 0, items: [] };
        map.set(entry.date, group);
        groups.push(group);
      }
      group.items.push(entry);
      if (entry.entryType === 'expense') {
        group.expensesSum += entry.expense.amount;
      } else {
        group.incomesSum += entry.income.amount;
      }
    }

    return groups;
  }, [filteredEntries]);

  const { filteredExpenseSum, filteredIncomeSum } = useMemo(() => {
    let expSum = 0;
    let incSum = 0;
    for (const entry of filteredEntries) {
      if (entry.entryType === 'expense') expSum += entry.expense.amount;
      else incSum += entry.income.amount;
    }
    return { filteredExpenseSum: expSum, filteredIncomeSum: incSum };
  }, [filteredEntries]);

  const totalEntriesCount = expenses.length + monthExtraIncomes.length;
  const selectedYear = Number(selectedMonth.split('-')[0]) || new Date().getFullYear();

  const activeFilterDescriptions = useMemo(() => {
    const parts: string[] = [];
    if (search.trim()) parts.push(`busca "${search.trim()}"`);
    if (typeFilter === 'expenses') parts.push('filtro "Gastos"');
    else if (typeFilter === 'incomes') parts.push('filtro "Entradas"');
    else if (typeFilter === 'pending') parts.push('filtro "A pagar"');

    if (categoryFilter === 'with_receipt') {
      parts.push('filtro "Com comprovante"');
    } else if (categoryFilter !== 'all') {
      parts.push(`área "${CATEGORY_MAP[categoryFilter].shortLabel}"`);
    }
    return parts;
  }, [search, typeFilter, categoryFilter]);

  const handleClearFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setCategoryFilter('all');
    onNotify?.('Filtros limpos');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <MonthSelector selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} />

        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            type="button"
            whileTap={tapScale}
            onClick={() => {
              playTap();
              onOpenNewIncome();
            }}
            className="inline-flex items-center gap-1.5 bg-card hover:bg-elevated border border-line text-emerald-500 text-xs sm:text-sm font-bold px-3.5 py-2.5 rounded-2xl shadow-sm transition"
          >
            <PlusCircle className="w-4 h-4" />
            + Entrada
          </motion.button>

          <motion.button
            type="button"
            whileTap={tapScale}
            onClick={openImportModal}
            className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg text-xs sm:text-sm font-bold px-3.5 py-2.5 rounded-2xl shadow-sm transition"
          >
            <FileUp className="w-4 h-4" />
            Importar Extrato
          </motion.button>
        </div>
      </div>

      {/* Card 1 toque na virada do mês: Entradas e Contas previstas */}
      {pendingRecurring.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-accent-soft border border-line px-4 py-3">
          <span className="flex items-center gap-2 text-xs sm:text-sm text-ink font-medium">
            <CalendarPlus className="w-4 h-4 text-accent-soft-ink shrink-0" />
            Você tem <strong>{pendingRecurring.length}</strong>{' '}
            {pendingRecurring.length === 1
              ? 'item mensal ainda não lançado neste mês.'
              : 'itens mensais ainda não lançados neste mês.'}
          </span>
          <button
            type="button"
            onClick={onLaunchRecurring}
            className="bg-accent hover:bg-accent-hover text-accent-fg text-xs font-extrabold px-3.5 py-2 rounded-xl transition"
          >
            Lançar {pendingRecurring.length}{' '}
            {pendingRecurring.length === 1 ? 'item previsto' : 'itens previstos'} deste mês
          </button>
        </div>
      )}

      {/* Busca e Filtros Combináveis */}
      <div className="bg-card rounded-3xl p-4 border border-line shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="relative w-full sm:flex-1 sm:min-w-[205px]">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar no mês..."
              className="w-full pl-9 pr-8 py-2.5 rounded-2xl bg-subtle border border-line text-base text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                aria-label="Limpar busca"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs font-semibold text-ink-secondary bg-subtle rounded-xl px-3 py-2 tabular-nums">
            <span>
              {filteredEntries.length} {filteredEntries.length === 1 ? 'item' : 'itens'}
            </span>
            {filteredIncomeSum > 0 && (
              <span className="text-emerald-500 font-extrabold">
                <AnimatedCurrency value={filteredIncomeSum} privacyMode={privacyMode} prefix="+" />
              </span>
            )}
            {filteredExpenseSum > 0 && (
              <span className="text-ink font-extrabold">
                <AnimatedCurrency value={filteredExpenseSum} privacyMode={privacyMode} prefix="-" />
              </span>
            )}
          </div>
        </div>

        {/* Filtros rápidos com pílula deslizante: Tudo | Gastos | Entradas | A pagar */}
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-subtle/80 border border-line-subtle">
          {(
            [
              { key: 'all', label: `Tudo (${totalEntriesCount})`, activeClass: 'bg-ink text-page' },
              {
                key: 'expenses',
                label: `Gastos (${expenses.length})`,
                activeClass: 'bg-accent text-accent-fg',
              },
              {
                key: 'incomes',
                label: `Entradas (${monthExtraIncomes.length})`,
                activeClass: 'bg-emerald-600 text-white',
                icon: ArrowUpCircle,
              },
              {
                key: 'pending',
                label: `A pagar${pendingExpensesCount > 0 ? ` (${pendingExpensesCount})` : ''}`,
                activeClass: 'bg-amber-500 text-slate-950',
                icon: Clock,
              },
            ] as Array<{
              key: TimelineFilter;
              label: string;
              activeClass: string;
              icon?: typeof Clock;
            }>
          ).map((tab) => {
            const active = typeFilter === tab.key;
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  playTap();
                  setTypeFilter(tab.key);
                  if (tab.key === 'incomes') {
                    setCategoryFilter('all');
                  }
                }}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-xl text-xs font-bold transition tabular-nums ${
                  active
                    ? tab.key === 'all'
                      ? 'text-page'
                      : tab.key === 'expenses'
                        ? 'text-accent-fg'
                        : tab.key === 'incomes'
                          ? 'text-white'
                          : 'text-slate-950'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="extrato-type-pill"
                    transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                    className={`absolute inset-0 rounded-xl shadow-sm ${tab.activeClass}`}
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  {Icon && <Icon className="w-3.5 h-3.5" />}
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Subfiltros de Área e Comprovante (para Gastos / Tudo) */}
        {typeFilter !== 'incomes' && (
          <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden pb-0.5 pt-1 border-t border-line-subtle">
            <button
              type="button"
              onClick={() => {
                playTap();
                setCategoryFilter('all');
              }}
              className={`px-3.5 py-2 min-h-[36px] rounded-full text-xs font-bold whitespace-nowrap transition ${
                categoryFilter === 'all'
                  ? 'bg-accent text-accent-fg shadow-sm'
                  : 'bg-subtle text-ink-secondary hover:opacity-85'
              }`}
            >
              Todas áreas
            </button>

            {CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => {
                  playTap();
                  setCategoryFilter(cat.key);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-full text-xs font-bold whitespace-nowrap transition ${
                  categoryFilter === cat.key
                    ? 'bg-accent text-accent-fg shadow-sm'
                    : 'bg-subtle text-ink-secondary hover:opacity-85'
                }`}
              >
                <CategoryIcon category={cat.key} className="w-3.5 h-3.5" />
                {cat.shortLabel}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                playTap();
                setCategoryFilter('with_receipt');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                categoryFilter === 'with_receipt'
                  ? 'bg-accent text-accent-fg shadow-sm'
                  : 'bg-subtle text-ink-secondary hover:opacity-85'
              }`}
            >
              <Paperclip className="w-3.5 h-3.5" />
              Com comprovante
            </button>
          </div>
        )}
      </div>

      {/* Radar de Assinaturas e Contas Fixas (recolhível) */}
      <SubscriptionsRadarCard
        radar={subscriptionsRadar}
        isCurrentMonth={selectedMonth === getCurrentMonthKey()}
        privacyMode={privacyMode}
        onPayPending={(pendingTxId) => {
          const targetExp = expenses.find(
            (e) => e.id === pendingTxId && e.status === 'pendente'
          );
          if (targetExp) {
            setQuickSettleTarget({ kind: 'expense', item: targetExp });
          }
        }}
        onGoToRecurringSettings={onGoToRecurringSettings}
      />

      {/* Linha do Tempo Unificada por Dia */}
      {groupedByDate.length === 0 ? (
        <div className="bg-card rounded-3xl p-8 border border-line shadow-sm text-center">
          <div className="w-14 h-14 rounded-2xl bg-subtle text-ink-muted flex items-center justify-center mx-auto mb-3">
            {totalEntriesCount === 0 ? (
              <Receipt className="w-7 h-7" />
            ) : (
              <Search className="w-7 h-7" />
            )}
          </div>
          <h3 className="text-base font-bold text-ink">
            {totalEntriesCount === 0
              ? 'Nenhuma movimentação neste mês'
              : 'Nenhum resultado para este filtro'}
          </h3>
          <p className="text-sm text-ink-muted mt-1 mb-5 max-w-md mx-auto">
            {totalEntriesCount === 0
              ? 'Anote um gasto ou entrada em segundos, ou traga tudo pronto importando o extrato do banco.'
              : `Não encontramos lançamentos com ${
                  activeFilterDescriptions.length > 0
                    ? activeFilterDescriptions.join(' + ')
                    : 'os filtros selecionados'
                } neste mês.`}
          </p>
          {totalEntriesCount === 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenNewExpense}
                className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg text-sm font-bold px-4 py-2.5 rounded-2xl shadow-sm transition"
              >
                <Plus className="w-4 h-4" />
                Novo lançamento
              </button>
              <button
                type="button"
                onClick={openImportModal}
                className="inline-flex items-center gap-2 bg-subtle hover:opacity-90 text-ink text-sm font-bold px-4 py-2.5 rounded-2xl border border-line transition"
              >
                <FileUp className="w-4 h-4" />
                Importar extrato do banco
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg text-sm font-bold px-4 py-2.5 rounded-2xl shadow-sm transition"
            >
              <RotateCcw className="w-4 h-4" />
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map((group) => (
            <section
              key={group.date}
              className="bg-card rounded-3xl border border-line shadow-sm overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 bg-elevated border-b border-line-subtle tabular-nums">
                <span className="text-xs font-bold text-ink-secondary">
                  {formatDayHeader(group.date, todayIso)}
                </span>
                <div className="flex items-center gap-2.5 text-xs font-semibold text-ink-muted">
                  {group.incomesSum > 0 && (
                    <span className="text-emerald-500 font-bold">
                      +{formatCurrency(group.incomesSum, privacyMode)}
                    </span>
                  )}
                  {group.expensesSum > 0 && (
                    <span>
                      Saídas:{' '}
                      <strong className="text-ink font-bold">
                        {formatCurrency(group.expensesSum, privacyMode)}
                      </strong>
                    </span>
                  )}
                </div>
              </div>

              <div className="divide-y divide-line-subtle">
                {group.items.map((entry) => {
                  if (entry.entryType === 'income') {
                    const inc = entry.income;
                    const isPredicted = inc.status === 'previsto';
                    const delKey = `inc:${inc.id}`;
                    const isConfirming = confirmDeleteKey === delKey;

                    return (
                      <div
                        key={delKey}
                        className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-emerald-500/[0.03] hover:bg-emerald-500/[0.07] transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                              isPredicted
                                ? 'bg-amber-500/15 text-amber-500'
                                : 'bg-emerald-500/15 text-emerald-500'
                            }`}
                          >
                            <ArrowUpCircle className="w-5 h-5" />
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm sm:text-base font-bold text-ink truncate">
                                {inc.description}
                              </p>
                              {isPredicted ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-amber-500/15 text-amber-500 border border-amber-500/30 px-2 py-0.5 rounded-full">
                                  <Clock className="w-3 h-3" />
                                  Previsto
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/25 px-2 py-0.5 rounded-full">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Recebido
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span className="text-[11px] font-bold bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-lg">
                                {inc.tag ?? 'Extra'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
                          {isConfirming ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteExtraIncome(inc.id);
                                  setConfirmDeleteKey(null);
                                }}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition"
                              >
                                Apagar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="px-2.5 py-1.5 rounded-xl bg-subtle text-ink-secondary text-xs font-semibold transition"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <>
                              {isPredicted && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setQuickSettleTarget({ kind: 'income', item: inc })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 border border-emerald-500/30 text-xs font-extrabold active:scale-95 transition mr-1"
                                  title="Confirmar recebimento (ou ajustar valor)"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Recebi
                                </button>
                              )}

                              <span className="text-sm sm:text-base font-extrabold text-emerald-500 mr-1 tabular-nums">
                                +{formatCurrency(inc.amount, privacyMode)}
                              </span>

                              <button
                                type="button"
                                onClick={() => onEditIncome(inc)}
                                className="p-2 rounded-xl text-ink-muted hover:text-emerald-500 hover:bg-emerald-500/10 transition"
                                aria-label={`Editar ${inc.description}`}
                                title="Editar entrada"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(delKey)}
                                className="p-2 rounded-xl text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 transition"
                                aria-label={`Excluir ${inc.description}`}
                                title="Excluir entrada"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  }

                  const item = entry.expense;
                  const cat = CATEGORY_MAP[item.category];
                  const isPending = item.status === 'pendente';
                  const isEstimated = Boolean(item.isEstimated);
                  const delKey = `exp:${item.id}`;
                  const isConfirming = confirmDeleteKey === delKey;

                  return (
                    <div
                      key={delKey}
                      className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-elevated/60 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                            isPending
                              ? 'bg-amber-500/15 text-amber-500'
                              : 'bg-accent-soft text-accent-soft-ink'
                          }`}
                        >
                          <CategoryIcon category={item.category} className="w-5 h-5" />
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm sm:text-base font-bold text-ink truncate">
                              {item.description}
                            </p>
                            {isPending && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-amber-500/15 text-amber-500 border border-amber-500/30 px-2 py-0.5 rounded-full">
                                <Clock className="w-3 h-3" />
                                A pagar
                              </span>
                            )}
                            {isEstimated && (
                              <span className="inline-flex items-center gap-1">
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-accent-soft text-accent-soft-ink border border-line px-2 py-0.5 rounded-full">
                                  <Sparkles className="w-3 h-3" />
                                  ~Estimado
                                </span>
                                <InfoTip
                                  title="Conta com valor aproximado"
                                  text="Esse valor aproximado já fica reservado para proteger seu saldo. Quando a conta chegar, é só tocar em Pagar e digitar o valor exato — o app ajusta a média sozinho."
                                />
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-xs font-medium text-ink-muted">
                              {cat.shortLabel}
                            </span>
                            <span className="text-ink-muted opacity-40">•</span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-subtle text-ink-secondary px-2 py-0.5 rounded-lg">
                              <PaymentIcon method={item.paymentMethod} className="w-3 h-3" />
                              {item.paymentMethod}
                            </span>

                            {item.installmentTotal && item.installmentTotal > 1 && (
                              <span className="text-[11px] font-bold bg-accent-soft text-accent-soft-ink px-2 py-0.5 rounded-lg">
                                Parcela {item.installmentNumber ?? 1}/{item.installmentTotal}
                              </span>
                            )}

                            {!isEstimated &&
                              typeof item.estimatedAmount === 'number' &&
                              Math.abs(item.estimatedAmount - item.amount) >= 0.01 && (
                                <span className="text-[11px] font-medium text-ink-muted">
                                  (est. {formatCurrency(item.estimatedAmount, privacyMode)})
                                </span>
                              )}

                            {item.attachmentMeta && (
                              <button
                                type="button"
                                onClick={() => setViewingReceiptExpense(item)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold bg-accent-soft text-accent-soft-ink px-2 py-0.5 rounded-lg hover:opacity-85 transition"
                                title="Ver comprovante anexado"
                              >
                                <Paperclip className="w-3 h-3" />
                                Comprovante
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
                        {isConfirming ? (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteExpense(item.id);
                                setConfirmDeleteKey(null);
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition"
                            >
                              {item.installmentGroupId ? 'Só esta' : 'Apagar'}
                            </button>
                            {item.installmentGroupId && (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteInstallmentGroup(item.installmentGroupId!);
                                  setConfirmDeleteKey(null);
                                }}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition"
                              >
                                Todas parcelas
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-2.5 py-1.5 rounded-xl bg-subtle text-ink-secondary text-xs font-semibold transition"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <>
                            {isPending && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEstimated) {
                                    setQuickSettleTarget({ kind: 'expense', item });
                                  } else {
                                    onMarkAsPaid(item.id);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 border border-emerald-500/30 text-xs font-extrabold active:scale-95 transition mr-1"
                                title={
                                  isEstimated
                                    ? 'Informar valor exato da fatura e pagar'
                                    : 'Marcar como pago'
                                }
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {isEstimated ? 'Pagar' : 'Marcar pago'}
                              </button>
                            )}

                            <span className="text-sm sm:text-base font-extrabold text-ink mr-1 tabular-nums">
                              {isEstimated ? '~' : ''}
                              {formatCurrency(item.amount, privacyMode)}
                            </span>

                            <button
                              type="button"
                              onClick={() => onEditExpense(item)}
                              className="p-2 rounded-xl text-ink-muted hover:text-accent-soft-ink hover:bg-accent-soft transition"
                              aria-label={`Editar ${item.description}`}
                              title="Editar"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(delKey)}
                              className="p-2 rounded-xl text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 transition"
                              aria-label={`Excluir ${item.description}`}
                              title="Excluir"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <QuickSettleModal
        target={quickSettleTarget}
        privacyMode={privacyMode}
        onClose={() => setQuickSettleTarget(null)}
        onConfirmExpense={onSettleVariableExpense}
        onConfirmIncome={(incId, finalAmount) => onMarkIncomeAsReceived(incId, finalAmount)}
      />

      {viewingReceiptExpense && (
        <Suspense fallback={null}>
          <AttachmentViewerModal
            expense={viewingReceiptExpense}
            privacyMode={privacyMode}
            onClose={() => setViewingReceiptExpense(null)}
          />
        </Suspense>
      )}

      {hasOpenedImport && (
        <Suspense fallback={null}>
          <ImportStatementModal
            isOpen={isImportModalOpen}
            existingExpenses={allExpenses}
            existingIncomes={allExtraIncomes}
            recurringExpenses={recurringExpenses}
            categoryRules={categoryRules}
            ignoredRules={ignoredRules}
            referenceYear={selectedYear}
            privacyMode={privacyMode}
            onClose={() => setIsImportModalOpen(false)}
            onAddIgnoredRule={onAddIgnoredRule}
            onConfirmImportBatch={onImportStatementBatch}
            onParsingChange={onParsingStatementChange}
          />
        </Suspense>
      )}
    </div>
  );
}
