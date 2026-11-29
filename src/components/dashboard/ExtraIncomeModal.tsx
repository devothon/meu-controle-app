import { Check, PlusCircle, Trash2, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { NewExtraIncomeInput } from '../../hooks/useFinanceStore';
import { ExtraIncome } from '../../types';
import { formatCurrency, formatDateBR, getCurrentMonthKey, getTodayISO } from '../../utils/format';
import { CurrencyInput } from '../CurrencyInput';

interface ExtraIncomeModalProps {
  isOpen: boolean;
  selectedMonth: string;
  monthExtraIncomes: ExtraIncome[];
  privacyMode: boolean;
  onClose: () => void;
  onAdd: (input: NewExtraIncomeInput) => void;
  onDelete: (id: string) => void;
}

export function ExtraIncomeModal({
  isOpen,
  selectedMonth,
  monthExtraIncomes,
  privacyMode,
  onClose,
  onAdd,
  onDelete,
}: ExtraIncomeModalProps) {
  const [amount, setAmount] = useState<number>(0);
  const [description, setDescription] = useState<string>('');
  const [date, setDate] = useState<string>(getTodayISO());
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setAmount(0);
    setDescription('');
    setError('');
    const currentMonth = getCurrentMonthKey();
    setDate(selectedMonth === currentMonth ? getTodayISO() : `${selectedMonth}-10`);
  }, [isOpen, selectedMonth]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) {
      setError('Informe o valor recebido.');
      return;
    }
    onAdd({
      amount,
      description: description.trim() || 'Renda extra',
      date: date || getTodayISO(),
    });
    setAmount(0);
    setDescription('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-line p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-ink flex items-center gap-2">
              <PlusCircle className="w-5 h-5 text-emerald-500" />
              Renda extra no mês
            </h2>
            <p className="text-xs text-ink-muted">
              Registre freelas, 13º, vendas ou Pix recebidos fora do salário
            </p>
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="extra-income-amount"
              className="block text-xs font-bold text-ink-secondary mb-1.5 text-center"
            >
              Valor que entrou
            </label>
            <CurrencyInput
              id="extra-income-amount"
              value={amount}
              onChange={(v) => {
                setAmount(v);
                if (error) setError('');
              }}
              large
              autoFocus
            />
            {error && <p className="text-xs font-bold text-rose-500 text-center mt-1">{error}</p>}
          </div>

          <div>
            <label
              htmlFor="extra-income-desc"
              className="block text-xs font-bold text-ink-secondary mb-1.5"
            >
              De onde veio?
            </label>
            <input
              id="extra-income-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Freela, 13º salário, Pix reembolso..."
              maxLength={60}
              className="w-full rounded-xl bg-subtle border border-line px-3.5 py-2.5 text-base font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card transition"
            />
          </div>

          <div>
            <label
              htmlFor="extra-income-date"
              className="block text-xs font-bold text-ink-secondary mb-1.5"
            >
              Data do recebimento
            </label>
            <input
              id="extra-income-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl bg-subtle border border-line px-3.5 py-2.5 text-base font-semibold text-ink focus:outline-none focus:border-accent focus:bg-card transition"
            />
          </div>

          <button
            type="submit"
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base py-3 rounded-2xl shadow-md transition"
          >
            <Check className="w-5 h-5" />
            Somar na renda deste mês
          </button>
        </form>

        {monthExtraIncomes.length > 0 && (
          <div className="pt-3 border-t border-line-subtle space-y-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
              Entradas extras deste mês ({monthExtraIncomes.length})
            </h3>
            <div className="divide-y divide-line-subtle">
              {monthExtraIncomes.map((inc) => (
                <div
                  key={inc.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-ink truncate">{inc.description}</p>
                    <p className="text-xs text-ink-muted">{formatDateBR(inc.date)}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-extrabold text-emerald-500">
                      +{formatCurrency(inc.amount, privacyMode)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDelete(inc.id)}
                      className="p-1.5 rounded-xl text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 transition"
                      aria-label={`Remover ${inc.description}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
