import { CalendarClock, Check, Plus, Power, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import { CATEGORIES, CATEGORY_MAP, PAYMENT_METHODS } from '../../data/initialData';
import { NewRecurringInput } from '../../hooks/useFinanceStore';
import { CategoryKey, PaymentMethod, RecurringExpense } from '../../types';
import { formatCurrency } from '../../utils/format';
import { CategoryIcon, PaymentIcon } from '../CategoryIcon';
import { CurrencyInput } from '../CurrencyInput';

interface RecurringBillsSectionProps {
  recurringExpenses: RecurringExpense[];
  privacyMode: boolean;
  onAddRecurring: (input: NewRecurringInput) => void;
  onToggleRecurring: (id: string) => void;
  onDeleteRecurring: (id: string) => void;
  onNotify: (msg: string) => void;
}

export function RecurringBillsSection({
  recurringExpenses,
  privacyMode,
  onAddRecurring,
  onToggleRecurring,
  onDeleteRecurring,
  onNotify,
}: RecurringBillsSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState(0);
  const [dayOfMonth, setDayOfMonth] = useState('10');
  const [category, setCategory] = useState<CategoryKey>('fixas');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Boleto');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setError('Digite o nome da conta fixa.');
      return;
    }
    if (amount <= 0) {
      setError('Informe o valor mensal da conta.');
      return;
    }
    const dayNum = Math.min(31, Math.max(1, parseInt(dayOfMonth, 10) || 10));
    onAddRecurring({
      description: description.trim(),
      amount,
      dayOfMonth: dayNum,
      category,
      paymentMethod,
      active: true,
    });
    setDescription('');
    setAmount(0);
    setDayOfMonth('10');
    setError('');
    setShowForm(false);
    onNotify('Conta fixa recorrente cadastrada!');
  };

  return (
    <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-ink">Contas Fixas Todo Mês</h2>
            <p className="text-xs text-ink-muted">
              Cadastre uma vez (ex: Faculdade, Internet, Spotify) e lance em 1 toque a cada mês
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-accent-fg text-xs font-bold px-3.5 py-2 rounded-xl transition"
        >
          <Plus className="w-4 h-4" />
          {showForm ? 'Fechar' : 'Nova conta fixa'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-elevated border border-line p-4 space-y-3.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-ink-secondary mb-1">
                Nome da conta
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Ex: Faculdade, Internet, Spotify..."
                maxLength={50}
                className="w-full rounded-xl bg-card border border-line px-3.5 py-2.5 text-base font-medium text-ink focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-secondary mb-1">
                Valor mensal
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

          {error && <p className="text-xs font-bold text-rose-500">{error}</p>}

          <button
            type="submit"
            className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg text-sm font-bold py-2.5 rounded-xl transition"
          >
            <Check className="w-4 h-4" />
            Salvar conta fixa mensal
          </button>
        </form>
      )}

      {recurringExpenses.length === 0 ? (
        <p className="text-xs text-ink-muted bg-subtle/60 rounded-2xl p-3.5">
          Nenhuma conta fixa cadastrada ainda. Adicione suas contas recorrentes para lançá-las como
          &ldquo;A pagar&rdquo; em 1 toque na virada de cada mês.
        </p>
      ) : (
        <div className="divide-y divide-line-subtle">
          {recurringExpenses.map((rec) => (
            <div
              key={rec.id}
              className={`py-3 flex items-center justify-between gap-3 ${
                rec.active ? '' : 'opacity-50'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
                  <CategoryIcon category={rec.category} className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink truncate">{rec.description}</p>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted mt-0.5">
                    <span>Todo dia {rec.dayOfMonth}</span>
                    <span>•</span>
                    <span>{CATEGORY_MAP[rec.category]?.shortLabel}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <PaymentIcon method={rec.paymentMethod} className="w-3 h-3" />
                      {rec.paymentMethod}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-sm font-extrabold text-ink mr-1">
                  {formatCurrency(rec.amount, privacyMode)}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleRecurring(rec.id)}
                  className={`p-2 rounded-xl border transition ${
                    rec.active
                      ? 'border-emerald-500/30 text-emerald-500 bg-emerald-500/10'
                      : 'border-line text-ink-muted bg-subtle'
                  }`}
                  title={rec.active ? 'Ativa todo mês (toque para pausar)' : 'Pausada (toque para ativar)'}
                  aria-label="Alternar conta recorrente"
                >
                  <Power className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteRecurring(rec.id);
                    onNotify(`Conta fixa "${rec.description}" removida.`);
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
    </section>
  );
}
