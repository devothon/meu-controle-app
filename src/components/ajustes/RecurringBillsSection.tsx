import {
  ArrowDownCircle,
  ArrowUpCircle,
  CalendarClock,
  Check,
  Loader2,
  Pencil,
  Plus,
  Power,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { CATEGORIES, CATEGORY_MAP, PAYMENT_METHODS } from '../../data/initialData';
import { NewRecurringInput } from '../../hooks/useFinanceStore';
import {
  CategoryKey,
  IncomeTag,
  PaymentMethod,
  RecurringExpense,
  RecurringKind,
} from '../../types';
import { INCOME_TAGS, normalizeIncomeTag } from '../../utils/budgetMath';
import { formatCurrency } from '../../utils/format';
import { CategoryIcon, PaymentIcon } from '../CategoryIcon';
import { CurrencyInput } from '../CurrencyInput';
import { InfoTip } from '../InfoTip';

interface RecurringBillsSectionProps {
  recurringExpenses: RecurringExpense[];
  privacyMode: boolean;
  onAddRecurring: (input: NewRecurringInput) => void;
  onUpdateRecurring: (updated: RecurringExpense) => void;
  onToggleRecurring: (id: string) => void;
  onDeleteRecurring: (id: string) => void;
  onNotify: (msg: string) => void;
}

export function RecurringBillsSection({
  recurringExpenses,
  privacyMode,
  onAddRecurring,
  onUpdateRecurring,
  onToggleRecurring,
  onDeleteRecurring,
  onNotify,
}: RecurringBillsSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<RecurringExpense | null>(null);
  const [kind, setKind] = useState<RecurringKind>('expense');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState(0);
  const [dayOfMonth, setDayOfMonth] = useState('10');
  const [category, setCategory] = useState<CategoryKey>('fixas');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Boleto');
  const [isVariableAmount, setIsVariableAmount] = useState(false);
  const [keywordsInput, setKeywordsInput] = useState('');
  const [incomeTag, setIncomeTag] = useState<IncomeTag>('Salário');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { monthlyIncomes, monthlyBills } = useMemo(() => {
    const incomes: RecurringExpense[] = [];
    const bills: RecurringExpense[] = [];
    for (const item of recurringExpenses) {
      if (item.kind === 'income') {
        incomes.push(item);
      } else {
        bills.push(item);
      }
    }
    return { monthlyIncomes: incomes, monthlyBills: bills };
  }, [recurringExpenses]);

  const openCreateForm = (initialKind: RecurringKind) => {
    setEditingItem(null);
    setKind(initialKind);
    setDescription(initialKind === 'income' ? '' : '');
    setAmount(0);
    setDayOfMonth(initialKind === 'income' ? '5' : '10');
    setCategory('fixas');
    setPaymentMethod(initialKind === 'income' ? 'Pix' : 'Boleto');
    setIsVariableAmount(false);
    setKeywordsInput('');
    setIncomeTag('Salário');
    setError('');
    setShowForm(true);
  };

  const openEditForm = (rec: RecurringExpense) => {
    const recKind: RecurringKind = rec.kind === 'income' ? 'income' : 'expense';
    setEditingItem(rec);
    setKind(recKind);
    setDescription(rec.description);
    setAmount(rec.amount);
    setDayOfMonth(String(rec.dayOfMonth));
    setCategory(rec.category);
    setPaymentMethod(rec.paymentMethod);
    setIsVariableAmount(Boolean(rec.isVariableAmount));
    setKeywordsInput((rec.matchKeywords ?? []).join(', '));
    setIncomeTag(normalizeIncomeTag(rec.incomeTag ?? 'Salário'));
    setError('');
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingItem(null);
    setError('');
    setIsSubmitting(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!description.trim()) {
      setError(
        kind === 'income'
          ? 'Digite o nome da entrada mensal (ex: Salário).'
          : 'Digite o nome da conta mensal.'
      );
      return;
    }
    if (amount <= 0) {
      setError(
        kind === 'income'
          ? 'Informe o valor mensal previsto.'
          : isVariableAmount
            ? 'Informe um valor médio estimado inicial.'
            : 'Informe o valor mensal da conta.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const dayNum = Math.min(31, Math.max(1, parseInt(dayOfMonth, 10) || 10));
      const parsedKeywords = keywordsInput
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s.length >= 2);

      const payload: NewRecurringInput = {
        description: description.trim(),
        amount,
        dayOfMonth: dayNum,
        category: kind === 'income' ? 'fixas' : category,
        paymentMethod: kind === 'income' ? 'Pix' : paymentMethod,
        active: editingItem ? editingItem.active : true,
        kind,
        isVariableAmount: kind === 'expense' ? isVariableAmount : false,
        matchKeywords: parsedKeywords,
        incomeTag: kind === 'income' ? incomeTag : undefined,
      };

      if (editingItem) {
        onUpdateRecurring({
          ...editingItem,
          ...payload,
        });
        onNotify(`"${payload.description}" atualizado!`);
      } else {
        onAddRecurring(payload);
        onNotify(
          kind === 'income'
            ? 'Entrada mensal cadastrada!'
            : isVariableAmount
              ? 'Conta variável cadastrada com estimativa mensal!'
              : 'Conta fixa mensal cadastrada!'
        );
      }

      closeForm();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="recurring-section"
      className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-ink">O que se repete todo mês</h2>
            <p className="text-xs text-ink-muted">
              Entradas mensais (ex: Salário) e contas fixas ou variáveis (ex: Spotify, Luz, Água)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCreateForm('income')}
            className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-xl transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Entrada mensal
          </button>
          <button
            type="button"
            onClick={() => openCreateForm('expense')}
            className="inline-flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-accent-fg text-xs font-bold px-3 py-2 rounded-xl transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Conta mensal
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-elevated border border-line p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
              {editingItem
                ? `Editando: ${editingItem.description}`
                : kind === 'income'
                  ? 'Nova entrada que se repete todo mês'
                  : 'Nova conta que se repete todo mês'}
            </span>
            <button
              type="button"
              onClick={closeForm}
              className="p-1.5 rounded-full bg-card text-ink-muted hover:text-ink"
              aria-label="Fechar formulário"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!editingItem && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-subtle border border-line">
              <button
                type="button"
                onClick={() => {
                  setKind('expense');
                  setError('');
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-extrabold transition ${
                  kind === 'expense'
                    ? 'bg-accent text-accent-fg shadow-sm'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <ArrowDownCircle className="w-3.5 h-3.5" />
                Conta mensal
              </button>
              <button
                type="button"
                onClick={() => {
                  setKind('income');
                  setError('');
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-extrabold transition ${
                  kind === 'income'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                Entrada mensal
              </button>
            </div>
          )}

          {kind === 'expense' && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-ink-secondary">
                  Tipo de valor da conta
                </span>
                <InfoTip
                  title="Como funcionam contas variáveis?"
                  text="Esse valor aproximado já fica reservado para proteger seu saldo. Quando a conta chegar, é só tocar em Pagar e digitar o valor exato — o app ajusta a média sozinho."
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsVariableAmount(false)}
                  className={`p-3 rounded-xl border-2 text-left transition ${
                    !isVariableAmount
                      ? 'border-accent bg-accent-soft/60 text-ink'
                      : 'border-line bg-card text-ink-secondary hover:bg-subtle'
                  }`}
                >
                  <span className="block text-xs font-extrabold">Valor sempre igual</span>
                  <span className="block text-[11px] text-ink-muted mt-0.5">
                    Ex: Spotify, Internet, Faculdade, Aluguel
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsVariableAmount(true)}
                  className={`p-3 rounded-xl border-2 text-left transition ${
                    isVariableAmount
                      ? 'border-accent bg-accent-soft/60 text-ink'
                      : 'border-line bg-card text-ink-secondary hover:bg-subtle'
                  }`}
                >
                  <span className="flex items-center gap-1 text-xs font-extrabold">
                    <Sparkles className="w-3.5 h-3.5 text-accent-soft-ink" />
                    Valor muda todo mês
                  </span>
                  <span className="block text-[11px] text-ink-muted mt-0.5">
                    Ex: Luz, Água, Gás (entra estimado e ajusta a média)
                  </span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-ink-secondary mb-1">
                {kind === 'income' ? 'Nome da entrada' : 'Nome da conta'}
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (error) setError('');
                }}
                placeholder={
                  kind === 'income'
                    ? 'Ex: Salário, Adiantamento...'
                    : isVariableAmount
                      ? 'Ex: Conta de Luz, Água, Gás...'
                      : 'Ex: Spotify, Internet, Faculdade...'
                }
                maxLength={50}
                className="w-full rounded-xl bg-card border border-line px-3.5 py-2.5 text-base font-medium text-ink focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-secondary mb-1">
                {kind === 'income'
                  ? 'Valor previsto no mês'
                  : isVariableAmount
                    ? 'Valor médio estimado (~)'
                    : 'Valor mensal exato'}
              </label>
              <CurrencyInput
                value={amount}
                onChange={(v) => {
                  setAmount(v);
                  if (error) setError('');
                }}
              />
            </div>
          </div>

          {kind === 'income' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-ink-secondary mb-1">
                  Dia habitual
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  inputMode="numeric"
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(e.target.value)}
                  className="w-full rounded-xl bg-card border border-line px-3 py-2.5 text-base font-bold text-ink focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink-secondary mb-1">
                  Tipo
                </label>
                <select
                  value={incomeTag}
                  onChange={(e) => setIncomeTag(e.target.value as IncomeTag)}
                  className="w-full rounded-xl bg-card border border-line px-2.5 py-2.5 text-base font-bold text-ink focus:outline-none focus:border-emerald-500"
                >
                  {INCOME_TAGS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-ink-secondary mb-1">
                    Dia venc.
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    inputMode="numeric"
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(e.target.value)}
                    className="w-full rounded-xl bg-card border border-line px-3 py-2.5 text-base font-bold text-ink focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-secondary mb-1">
                    Área
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CategoryKey)}
                    className="w-full rounded-xl bg-card border border-line px-2.5 py-2.5 text-base font-bold text-ink focus:outline-none focus:border-accent"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-secondary mb-1">
                    Pagamento
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-xl bg-card border border-line px-2.5 py-2.5 text-base font-bold text-ink focus:outline-none focus:border-accent"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink-secondary mb-1">
                  Palavras-chave para reconhecer no extrato do banco (opcional)
                </label>
                <input
                  type="text"
                  value={keywordsInput}
                  onChange={(e) => setKeywordsInput(e.target.value)}
                  placeholder="Ex: CEMIG, ENERGIA, COPASA, SABESP (separe por vírgula)"
                  maxLength={120}
                  className="w-full rounded-xl bg-card border border-line px-3.5 py-2 text-base sm:text-xs font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
                />
                <p className="text-[11px] text-ink-muted mt-1">
                  Ao importar o extrato do Itaú, o app quita automaticamente esta conta sem duplicar!
                </p>
              </div>
            </>
          )}

          {error && <p className="text-xs font-bold text-rose-500">{error}</p>}

          <button
            type="submit"
            disabled={isSubmitting}
            className={`w-full flex items-center justify-center gap-2 text-sm font-bold py-2.5 rounded-xl transition disabled:opacity-50 ${
              kind === 'income'
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-accent hover:bg-accent-hover text-accent-fg'
            }`}
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            {isSubmitting
              ? 'Salvando...'
              : editingItem
                ? 'Salvar alterações'
                : kind === 'income'
                  ? 'Salvar entrada mensal'
                  : isVariableAmount
                    ? 'Salvar conta variável mensal'
                    : 'Salvar conta fixa mensal'}
          </button>
        </form>
      )}

      {/* BLOCO 1: ENTRADAS MENSAIS */}
      <div className="space-y-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-500 flex items-center gap-1.5">
          <ArrowUpCircle className="w-3.5 h-3.5" />
          Entradas mensais ({monthlyIncomes.length})
        </h3>

        {monthlyIncomes.length === 0 ? (
          <p className="text-xs text-ink-muted bg-subtle/60 rounded-2xl p-3">
            Nenhuma entrada mensal cadastrada. Se você recebe salário ou valor recorrente, cadastre
            aqui para lançar em 1 toque a cada novo mês.
          </p>
        ) : (
          <div className="divide-y divide-line-subtle rounded-2xl border border-line-subtle bg-elevated/50 px-3.5">
            {monthlyIncomes.map((rec) => (
              <div
                key={rec.id}
                className={`py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 ${
                  rec.active ? '' : 'opacity-50'
                }`}
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <ArrowUpCircle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-ink leading-snug break-words">
                      {rec.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted mt-0.5">
                      <span>Todo dia {rec.dayOfMonth}</span>
                      <span>•</span>
                      <span className="text-emerald-500 font-semibold">
                        {rec.incomeTag ?? 'Salário'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-1 pl-12 sm:pl-0 shrink-0">
                  <span className="text-sm font-extrabold text-emerald-500 mr-1 tabular-nums">
                    +{formatCurrency(rec.amount, privacyMode)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditForm(rec)}
                    className="p-2 rounded-xl text-ink-muted hover:text-ink hover:bg-subtle transition"
                    title="Editar"
                    aria-label={`Editar ${rec.description}`}
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleRecurring(rec.id)}
                    className={`p-2 rounded-xl border transition ${
                      rec.active
                        ? 'border-emerald-500/30 text-emerald-500 bg-emerald-500/10'
                        : 'border-line text-ink-muted bg-subtle'
                    }`}
                    title={rec.active ? 'Ativa (toque para pausar)' : 'Pausada (toque para ativar)'}
                    aria-label="Alternar entrada recorrente"
                  >
                    <Power className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteRecurring(rec.id);
                      onNotify(`Entrada mensal "${rec.description}" removida.`);
                    }}
                    className="p-2 rounded-xl text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 transition"
                    aria-label={`Remover ${rec.description}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* BLOCO 2: CONTAS MENSAIS (FIXAS E VARIÁVEIS) */}
      <div className="space-y-2 pt-2 border-t border-line-subtle">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
          <ArrowDownCircle className="w-3.5 h-3.5 text-accent-soft-ink" />
          Contas mensais ({monthlyBills.length})
        </h3>

        {monthlyBills.length === 0 ? (
          <p className="text-xs text-ink-muted bg-subtle/60 rounded-2xl p-3">
            Nenhuma conta mensal cadastrada ainda. Adicione contas fixas (Spotify, Internet) ou
            variáveis (Luz, Água, Gás) para lançá-las em 1 toque na virada do mês.
          </p>
        ) : (
          <div className="divide-y divide-line-subtle rounded-2xl border border-line-subtle bg-elevated/50 px-3.5">
            {monthlyBills.map((rec) => {
              const isVar = Boolean(rec.isVariableAmount);
              return (
                <div
                  key={rec.id}
                  className={`py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 ${
                    rec.active ? '' : 'opacity-50'
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
                      <CategoryIcon category={rec.category} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-bold text-ink leading-snug break-words">
                          {rec.description}
                        </p>
                        {isVar && (
                          <span className="inline-flex items-center gap-1">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-accent-soft text-accent-soft-ink border border-line px-2 py-0.5 rounded-full">
                              <Sparkles className="w-2.5 h-2.5" />
                              Variável (média)
                            </span>
                            <InfoTip
                              title="Conta com valor aproximado"
                              text="Esse valor aproximado já fica reservado para proteger seu saldo. Quando a conta chegar, é só tocar em Pagar e digitar o valor exato — o app ajusta a média sozinho."
                            />
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted mt-0.5">
                        <span>Todo dia {rec.dayOfMonth}</span>
                        <span>•</span>
                        <span>{CATEGORY_MAP[rec.category]?.shortLabel}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <PaymentIcon method={rec.paymentMethod} className="w-3 h-3" />
                          {rec.paymentMethod}
                        </span>
                        {rec.matchKeywords && rec.matchKeywords.length > 0 && (
                          <>
                            <span>•</span>
                            <span className="text-[11px] text-accent-soft-ink font-semibold break-words">
                              Extrato: {rec.matchKeywords.join(', ')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-1 pl-12 sm:pl-0 shrink-0">
                    <span className="text-sm font-extrabold text-ink mr-1 tabular-nums">
                      {isVar ? '~' : ''}
                      {formatCurrency(rec.amount, privacyMode)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditForm(rec)}
                      className="p-2 rounded-xl text-ink-muted hover:text-ink hover:bg-subtle transition"
                      title="Editar"
                      aria-label={`Editar ${rec.description}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleRecurring(rec.id)}
                      className={`p-2 rounded-xl border transition ${
                        rec.active
                          ? 'border-emerald-500/30 text-emerald-500 bg-emerald-500/10'
                          : 'border-line text-ink-muted bg-subtle'
                      }`}
                      title={
                        rec.active
                          ? 'Ativa todo mês (toque para pausar)'
                          : 'Pausada (toque para ativar)'
                      }
                      aria-label="Alternar conta recorrente"
                    >
                      <Power className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteRecurring(rec.id);
                        onNotify(`Conta mensal "${rec.description}" removida.`);
                      }}
                      className="p-2 rounded-xl text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 transition"
                      aria-label={`Remover ${rec.description}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
