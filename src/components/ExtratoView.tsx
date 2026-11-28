import { Paperclip, Pencil, Receipt, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CATEGORIES, CATEGORY_MAP } from '../data/initialData';
import { CategoryKey, Expense } from '../types';
import { formatCurrency, formatDayHeader, getTodayISO } from '../utils/format';
import { AttachmentViewerModal } from './AttachmentViewerModal';
import { CategoryIcon, PaymentIcon } from './CategoryIcon';
import { MonthSelector } from './MonthSelector';

interface ExtratoViewProps {
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  expenses: Expense[];
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (id: string) => void;
  onOpenNewExpense: () => void;
}

export function ExtratoView({
  selectedMonth,
  onChangeMonth,
  expenses,
  onEditExpense,
  onDeleteExpense,
  onOpenNewExpense,
}: ExtratoViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'with_receipt' | CategoryKey>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [viewingReceiptExpense, setViewingReceiptExpense] = useState<Expense | null>(null);

  const todayIso = getTodayISO();

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((item) => {
      if (categoryFilter === 'with_receipt' && !item.attachment) return false;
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
  }, [expenses, categoryFilter, search]);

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MonthSelector selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} />
        <div className="text-xs sm:text-sm font-semibold text-ink-secondary bg-card border border-line rounded-2xl px-3.5 py-2 shadow-sm">
          {filteredExpenses.length} {filteredExpenses.length === 1 ? 'gasto' : 'gastos'} •{' '}
          <strong className="text-ink font-extrabold">{formatCurrency(filteredTotal)}</strong>
        </div>
      </div>

      {/* Busca e Filtros */}
      <div className="bg-card rounded-3xl p-4 border border-line shadow-sm space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar compra (ex: luz, mercado, pix)..."
            className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-subtle border border-line text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card transition"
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

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
              categoryFilter === 'all'
                ? 'bg-accent text-accent-fg shadow-sm'
                : 'bg-subtle text-ink-secondary hover:opacity-85'
            }`}
          >
            Todas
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
          <h3 className="text-base font-bold text-ink">Nenhum gasto por aqui</h3>
          <p className="text-sm text-ink-muted mt-1 mb-4">
            {expenses.length === 0
              ? 'Você ainda não registrou gastos neste mês.'
              : 'Nenhum gasto combinou com o filtro selecionado.'}
          </p>
          {expenses.length === 0 && (
            <button
              type="button"
              onClick={onOpenNewExpense}
              className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg text-sm font-bold px-4 py-2.5 rounded-2xl shadow-sm transition"
            >
              + Anotar novo gasto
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
              <div className="flex items-center justify-between px-4 sm:px-5 py-2.5 bg-elevated border-b border-line-subtle">
                <span className="text-xs font-bold text-ink-secondary">
                  {formatDayHeader(group.date, todayIso)}
                </span>
                <span className="text-xs font-semibold text-ink-muted">
                  Total do dia:{' '}
                  <strong className="text-ink font-bold">{formatCurrency(group.total)}</strong>
                </span>
              </div>

              <div className="divide-y divide-line-subtle">
                {group.items.map((item) => {
                  const cat = CATEGORY_MAP[item.category];
                  const isConfirming = confirmDeleteId === item.id;

                  return (
                    <div
                      key={item.id}
                      className="p-4 sm:px-5 flex items-center justify-between gap-3 hover:bg-elevated/60 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
                          <CategoryIcon category={item.category} className="w-5 h-5" />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm sm:text-base font-bold text-ink truncate">
                              {item.description}
                            </p>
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

                            {item.attachment && (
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

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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
                            <span className="text-sm sm:text-base font-extrabold text-ink mr-1">
                              {formatCurrency(item.amount)}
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

      <AttachmentViewerModal
        expense={viewingReceiptExpense}
        onClose={() => setViewingReceiptExpense(null)}
      />
    </div>
  );
}
