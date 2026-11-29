import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  FileUp,
  Paperclip,
  Pencil,
  PlusCircle,
  Receipt,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { CATEGORIES, CATEGORY_MAP } from '../data/initialData';
import { NewExpenseInput, NewExtraIncomeInput } from '../hooks/useFinanceStore';
import {
  CategoryKey,
  CategoryRulesMap,
  Expense,
  ExtraIncome,
  RecurringExpense,
} from '../types';
import { formatCurrency, formatDayHeader, getTodayISO } from '../utils/format';
import { CategoryIcon, PaymentIcon } from './CategoryIcon';
import { ExtraIncomeModal } from './dashboard/ExtraIncomeModal';
import { MonthSelector } from './MonthSelector';

const AttachmentViewerModal = lazy(() => import('./AttachmentViewerModal'));
const ImportStatementModal = lazy(() => import('./ImportStatementModal'));

interface ExtratoViewProps {
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  privacyMode: boolean;
  expenses: Expense[];
  allExpenses: Expense[];
  monthExtraIncomes: ExtraIncome[];
  pendingRecurring: RecurringExpense[];
  categoryRules: CategoryRulesMap;
  ignoredRules: string[];
  onLaunchRecurring: () => void;
  onAddExtraIncome: (input: NewExtraIncomeInput) => void;
  onDeleteExtraIncome: (id: string) => void;
  onAddIgnoredRule: (merchantKey: string) => void;
  onEditExpense: (expense: Expense) => void;
  onMarkAsPaid: (id: string) => void;
  onDeleteExpense: (id: string) => void;
  onOpenNewExpense: () => void;
  onImportBatch: (
    items: NewExpenseInput[],
    learnedRules: CategoryRulesMap,
    newIgnoredRules: string[]
  ) => void;
}

export function ExtratoView({
  selectedMonth,
  onChangeMonth,
  privacyMode,
  expenses,
  allExpenses,
  monthExtraIncomes,
  pendingRecurring,
  categoryRules,
  ignoredRules,
  onLaunchRecurring,
  onAddExtraIncome,
  onDeleteExtraIncome,
  onAddIgnoredRule,
  onEditExpense,
  onMarkAsPaid,
  onDeleteExpense,
  onOpenNewExpense,
  onImportBatch,
}: ExtratoViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pago' | 'pendente'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'with_receipt' | CategoryKey>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [viewingReceiptExpense, setViewingReceiptExpense] = useState<Expense | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isExtraModalOpen, setIsExtraModalOpen] = useState(false);

  const todayIso = getTodayISO();
  const pendingCount = useMemo(
    () => expenses.filter((e) => e.status === 'pendente').length,
    [expenses]
  );

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((item) => {
      const effectiveStatus = item.status === 'pendente' ? 'pendente' : 'pago';
      if (statusFilter !== 'all' && effectiveStatus !== statusFilter) return false;

      if (categoryFilter === 'with_receipt' && !item.attachmentMeta) return false;
      if (
        categoryFilter !== 'all' &&
        categoryFilter !== 'with_receipt' &&
        item.category !== categoryFilter
      ) {
        return false;
      }
      if (
        q &&
        !item.description.toLowerCase().includes(q) &&
        !item.paymentMethod.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [expenses, statusFilter, categoryFilter, search]);

  const groupedByDate = useMemo(() => {
    const groups: { date: string; total: number; items: Expense[] }[] = [];
    const map = new Map<string, { date: string; total: number; items: Expense[] }>();

    for (const exp of filteredExpenses) {
      let group = map.get(exp.date);
      if (!group) {
        group = { date: exp.date, total: 0, items: [] };
        map.set(exp.date, group);
        groups.push(group);
      }
      group.items.push(exp);
      group.total += exp.amount;
    }

    return groups;
  }, [filteredExpenses]);

  const filteredTotal = useMemo(
    () => filteredExpenses.reduce((acc, item) => acc + item.amount, 0),
    [filteredExpenses]
  );

  const extraIncomeTotal = useMemo(
    () => monthExtraIncomes.reduce((acc, inc) => acc + inc.amount, 0),
    [monthExtraIncomes]
  );

  const selectedYear = Number(selectedMonth.split('-')[0]) || new Date().getFullYear();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <MonthSelector selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsExtraModalOpen(true)}
            className="inline-flex items-center gap-1.5 bg-card hover:bg-elevated border border-line text-emerald-500 text-xs sm:text-sm font-bold px-3.5 py-2.5 rounded-2xl shadow-sm transition"
          >
            <PlusCircle className="w-4 h-4" />
            {extraIncomeTotal > 0
              ? `Extras: +${formatCurrency(extraIncomeTotal, privacyMode)}`
              : 'Renda extra'}
          </button>

          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover active:scale-95 text-accent-fg text-xs sm:text-sm font-bold px-3.5 py-2.5 rounded-2xl shadow-sm transition"
          >
            <FileUp className="w-4 h-4" />
            Importar Extrato
          </button>
        </div>
      </div>

      {/* Atalho 1 toque para contas fixas recorrentes não lançadas no mês */}
      {pendingRecurring.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-accent-soft border border-line px-4 py-3">
          <span className="flex items-center gap-2 text-xs sm:text-sm text-ink font-medium">
            <CalendarPlus className="w-4 h-4 text-accent-soft-ink shrink-0" />
            Faltam lançar <strong>{pendingRecurring.length}</strong>{' '}
            {pendingRecurring.length === 1 ? 'conta fixa mensal' : 'contas fixas mensais'}.
          </span>
          <button
            type="button"
            onClick={onLaunchRecurring}
            className="bg-accent hover:bg-accent-hover text-accent-fg text-xs font-extrabold px-3.5 py-2 rounded-xl transition"
          >
            Lançar {pendingRecurring.length}{' '}
            {pendingRecurring.length === 1 ? 'conta fixa' : 'contas fixas'} deste mês (como A pagar)
          </button>
        </div>
      )}

      {/* Busca e Filtros */}
      <div className="bg-card rounded-3xl p-4 border border-line shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar compra (ex: luz, mercado, boleto)..."
              className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-subtle border border-line text-base text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card transition"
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

          <div className="text-xs font-semibold text-ink-secondary bg-subtle rounded-xl px-3 py-2">
            {filteredExpenses.length} {filteredExpenses.length === 1 ? 'item' : 'itens'} •{' '}
            <strong className="text-ink font-extrabold">
              {formatCurrency(filteredTotal, privacyMode)}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              statusFilter === 'all'
                ? 'bg-ink text-page shadow-sm'
                : 'bg-subtle text-ink-secondary hover:opacity-85'
            }`}
          >
            Todos ({expenses.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('pago')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              statusFilter === 'pago'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-subtle text-ink-secondary hover:opacity-85'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Pagos
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('pendente')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              statusFilter === 'pendente'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'bg-subtle text-ink-secondary hover:opacity-85'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            A pagar {pendingCount > 0 ? `(${pendingCount})` : ''}
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 pt-1 border-t border-line-subtle">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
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
              onClick={() => setCategoryFilter(cat.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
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
            onClick={() => setCategoryFilter('with_receipt')}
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
      </div>

      {/* Lista de Gastos */}
      {groupedByDate.length === 0 ? (
        <div className="bg-card rounded-3xl p-8 border border-line shadow-sm text-center">
          <div className="w-14 h-14 rounded-2xl bg-subtle text-ink-muted flex items-center justify-center mx-auto mb-3">
            <Receipt className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-ink">Nenhum lançamento encontrado</h3>
          <p className="text-sm text-ink-muted mt-1 mb-4">
            {expenses.length === 0
              ? 'Você pode anotar manualmente ou importar o extrato do seu banco.'
              : 'Nenhum gasto combinou com o filtro selecionado.'}
          </p>
          {expenses.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenNewExpense}
                className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg text-sm font-bold px-4 py-2.5 rounded-2xl shadow-sm transition"
              >
                + Anotar gasto
              </button>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="inline-flex items-center gap-2 bg-subtle hover:opacity-90 text-ink text-sm font-bold px-4 py-2.5 rounded-2xl border border-line transition"
              >
                <FileUp className="w-4 h-4" />
                Importar extrato
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map((group) => (
            <section
              key={group.date}
              className="bg-card rounded-3xl border border-line shadow-sm overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 sm:px-5 py-2.5 bg-elevated border-b border-line-subtle">
                <span className="text-xs font-bold text-ink-secondary">
                  {formatDayHeader(group.date, todayIso)}
                </span>
                <span className="text-xs font-semibold text-ink-muted">
                  Total do dia:{' '}
                  <strong className="text-ink font-bold">
                    {formatCurrency(group.total, privacyMode)}
                  </strong>
                </span>
              </div>

              <div className="divide-y divide-line-subtle">
                {group.items.map((item) => {
                  const cat = CATEGORY_MAP[item.category];
                  const isPending = item.status === 'pendente';
                  const isConfirming = confirmDeleteId === item.id;

                  return (
                    <div
                      key={item.id}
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
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm sm:text-base font-bold text-ink truncate">
                              {item.description}
                            </p>
                            {isPending && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-amber-500/15 text-amber-500 border border-amber-500/30 px-2 py-0.5 rounded-full">
                                <Clock className="w-3 h-3" />
                                A pagar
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
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteExpense(item.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition"
                            >
                              Apagar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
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
                                onClick={() => onMarkAsPaid(item.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 border border-emerald-500/30 text-xs font-extrabold active:scale-95 transition mr-1"
                                title="Marcar como pago"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Marcar pago
                              </button>
                            )}

                            <span className="text-sm sm:text-base font-extrabold text-ink mr-1">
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
                              onClick={() => setConfirmDeleteId(item.id)}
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

      {viewingReceiptExpense && (
        <Suspense fallback={null}>
          <AttachmentViewerModal
            expense={viewingReceiptExpense}
            privacyMode={privacyMode}
            onClose={() => setViewingReceiptExpense(null)}
          />
        </Suspense>
      )}

      {isImportModalOpen && (
        <Suspense fallback={null}>
          <ImportStatementModal
            isOpen={isImportModalOpen}
            existingExpenses={allExpenses}
            categoryRules={categoryRules}
            ignoredRules={ignoredRules}
            referenceYear={selectedYear}
            privacyMode={privacyMode}
            onClose={() => setIsImportModalOpen(false)}
            onAddIgnoredRule={onAddIgnoredRule}
            onConfirmImport={onImportBatch}
          />
        </Suspense>
      )}

      <ExtraIncomeModal
        isOpen={isExtraModalOpen}
        selectedMonth={selectedMonth}
        monthExtraIncomes={monthExtraIncomes}
        privacyMode={privacyMode}
        onClose={() => setIsExtraModalOpen(false)}
        onAdd={onAddExtraIncome}
        onDelete={onDeleteExtraIncome}
      />
    </div>
  );
}
