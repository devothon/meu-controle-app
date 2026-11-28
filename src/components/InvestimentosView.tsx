import {
  Award,
  Check,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { INVESTMENT_SUGGESTIONS, THEME_MAP } from '../data/initialData';
import { Investment, ThemeKey } from '../types';
import { formatCurrency, formatDateBR, getTodayISO } from '../utils/format';
import { CurrencyInput } from './CurrencyInput';
import { MonthSelector } from './MonthSelector';

interface InvestimentosViewProps {
  theme: ThemeKey;
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  investmentGoal: number;
  monthInvestments: Investment[];
  allInvestments: Investment[];
  onAddInvestment: (input: Omit<Investment, 'id'>) => void;
  onUpdateInvestment: (updated: Investment) => void;
  onDeleteInvestment: (id: string) => void;
  onNotify: (msg: string) => void;
}

interface InvSlice {
  name: string;
  value: number;
  pct: number;
  color: string;
}

function CustomInvTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: InvSlice }>;
}) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0].payload;
  return (
    <div className="bg-card border border-line rounded-2xl px-3.5 py-2.5 shadow-lg text-xs">
      <div className="flex items-center gap-2 font-bold text-ink mb-0.5">
        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
        <span>{item.name}</span>
      </div>
      <p className="font-extrabold text-sm text-ink">{formatCurrency(item.value)}</p>
      <p className="text-ink-muted">{item.pct}% do total guardado</p>
    </div>
  );
}

export function InvestimentosView({
  theme,
  selectedMonth,
  onChangeMonth,
  investmentGoal,
  monthInvestments,
  allInvestments,
  onAddInvestment,
  onUpdateInvestment,
  onDeleteInvestment,
  onNotify,
}: InvestimentosViewProps) {
  const themeMeta = THEME_MAP[theme];

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Investment | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Estado do formulário de aporte
  const [amount, setAmount] = useState<number>(0);
  const [date, setDate] = useState<string>(getTodayISO());
  const [typeChip, setTypeChip] = useState<string>(INVESTMENT_SUGGESTIONS[0]);
  const [institutionOrGoal, setInstitutionOrGoal] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  const totalAccumulated = useMemo(
    () => allInvestments.reduce((acc, inv) => acc + inv.amount, 0),
    [allInvestments]
  );

  const monthSaved = useMemo(
    () => monthInvestments.reduce((acc, inv) => acc + inv.amount, 0),
    [monthInvestments]
  );

  const goalPct =
    investmentGoal > 0
      ? Math.min(Math.round((monthSaved / investmentGoal) * 100), 100)
      : monthSaved > 0
        ? 100
        : 0;

  const remainingForGoal = Math.max(investmentGoal - monthSaved, 0);

  const distributionData: InvSlice[] = useMemo(() => {
    const map = new Map<string, number>();
    for (const inv of allInvestments) {
      const label = inv.institutionOrGoal.trim() || inv.type;
      map.set(label, (map.get(label) ?? 0) + inv.amount);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, val], idx) => ({
        name,
        value: Number(val.toFixed(2)),
        pct: totalAccumulated > 0 ? Math.round((val / totalAccumulated) * 100) : 0,
        color: themeMeta.investmentPalette[idx % themeMeta.investmentPalette.length],
      }));
  }, [allInvestments, totalAccumulated, themeMeta.investmentPalette]);

  const openNewModal = () => {
    setEditingItem(null);
    setAmount(0);
    setDate(getTodayISO());
    setTypeChip(INVESTMENT_SUGGESTIONS[0]);
    setInstitutionOrGoal('');
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (inv: Investment) => {
    setEditingItem(inv);
    setAmount(inv.amount);
    setDate(inv.date);
    setTypeChip(inv.type || INVESTMENT_SUGGESTIONS[0]);
    setInstitutionOrGoal(inv.institutionOrGoal);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) {
      setFormError('Informe o valor que você guardou.');
      return;
    }
    const cleanGoal = institutionOrGoal.trim() || typeChip;
    if (editingItem) {
      onUpdateInvestment({
        id: editingItem.id,
        amount,
        date: date || getTodayISO(),
        type: typeChip,
        institutionOrGoal: cleanGoal,
      });
      onNotify('Aporte atualizado!');
    } else {
      onAddInvestment({
        amount,
        date: date || getTodayISO(),
        type: typeChip,
        institutionOrGoal: cleanGoal,
      });
      onNotify('Parabéns! Novo valor guardado com sucesso!');
    }
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Topo */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthSelector selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} />
        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover active:scale-95 text-accent-fg text-xs sm:text-sm font-bold px-4 py-2.5 rounded-2xl shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          Novo Investimento
        </button>
      </div>

      {/* Cards de Destaque: Total Acumulado + Meta do Mês */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="hero-themed rounded-3xl p-5 sm:p-6 shadow-lg flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold opacity-90">Total acumulado guardado</span>
            <div className="w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="my-2">
            <p className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              {formatCurrency(totalAccumulated)}
            </p>
            <p className="text-xs sm:text-sm opacity-90 mt-1">
              Soma de todos os aportes registrados no aplicativo
            </p>
          </div>
        </div>

        <div className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-ink-muted uppercase tracking-wide">
                Guardado neste mês
              </span>
              <p className="text-2xl sm:text-3xl font-extrabold text-ink mt-0.5">
                {formatCurrency(monthSaved)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              {goalPct >= 100 && investmentGoal > 0 ? (
                <Award className="w-5 h-5" />
              ) : (
                <PiggyBank className="w-5 h-5" />
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-bold text-ink-secondary">
              <span>Meta mensal: {formatCurrency(investmentGoal)}</span>
              <span>{goalPct}%</span>
            </div>
            <div className="w-full h-3 bg-subtle rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${goalPct}%` }}
              />
            </div>
            <p className="text-xs font-medium text-ink-muted pt-0.5">
              {investmentGoal <= 0
                ? 'Defina sua meta mensal em Ajustes para acompanhar o progresso.'
                : remainingForGoal <= 0
                  ? 'Parabéns! Você atingiu 100% da sua meta de reserva deste mês!'
                  : `Faltam ${formatCurrency(remainingForGoal)} para completar sua meta do mês.`}
            </p>
          </div>
        </div>
      </section>

      {/* Gráfico: Onde está seu dinheiro guardado + Histórico */}
      <section className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Gráfico de Rosca (2 colunas no desktop) */}
        <div className="lg:col-span-2 bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-col">
          <div className="mb-2">
            <h2 className="text-base sm:text-lg font-extrabold text-ink">
              Onde está seu dinheiro guardado
            </h2>
            <p className="text-xs text-ink-muted">Divisão por caixinha, banco ou aplicação</p>
          </div>

          {distributionData.length === 0 ? (
            <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-6">
              <div className="w-12 h-12 rounded-2xl bg-subtle text-ink-muted flex items-center justify-center mb-3">
                <PiggyBank className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-ink">Seu cofrinho ainda está vazio</p>
              <p className="text-xs text-ink-muted mt-1 mb-4">
                Comece guardando qualquer valor, mesmo que pequeno!
              </p>
              <button
                type="button"
                onClick={openNewModal}
                className="text-xs font-bold bg-accent text-accent-fg hover:bg-accent-hover px-4 py-2.5 rounded-xl transition"
              >
                + Guardar primeiro valor
              </button>
            </div>
          ) : (
            <>
              <div className="relative h-[210px] w-full">
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Guardado
                  </span>
                  <span className="text-base sm:text-lg font-extrabold text-ink">
                    {formatCurrency(totalAccumulated)}
                  </span>
                </div>

                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distributionData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={84}
                      paddingAngle={5}
                      cornerRadius={8}
                      stroke="none"
                    >
                      {distributionData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomInvTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2 pt-3 border-t border-line-subtle">
                {distributionData.map((slice) => (
                  <div
                    key={slice.name}
                    className="flex items-center justify-between gap-2 text-xs py-1"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="font-semibold text-ink truncate">{slice.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <strong className="text-ink font-bold">{formatCurrency(slice.value)}</strong>
                      <span className="text-[11px] font-bold bg-subtle text-ink-secondary px-2 py-0.5 rounded-lg">
                        {slice.pct}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Histórico de Aportes (3 colunas no desktop) */}
        <div className="lg:col-span-3 bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-ink">Histórico de aportes</h2>
              <p className="text-xs text-ink-muted">Todos os depósitos que você já fez</p>
            </div>
            <span className="text-xs font-bold bg-subtle text-ink-secondary px-3 py-1 rounded-full">
              {allInvestments.length} {allInvestments.length === 1 ? 'aporte' : 'aportes'}
            </span>
          </div>

          {allInvestments.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
              <Sparkles className="w-8 h-8 text-ink-muted mb-2" />
              <p className="text-sm font-semibold text-ink-secondary">
                Nenhum aporte registrado ainda.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line-subtle">
              {allInvestments.map((inv) => {
                const isConfirming = confirmDeleteId === inv.id;
                return (
                  <div
                    key={inv.id}
                    className="py-3.5 flex items-center justify-between gap-3 hover:bg-elevated/40 rounded-xl px-2 -mx-2 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                        <Landmark className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink truncate">
                          {inv.institutionOrGoal}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="text-[11px] font-semibold bg-subtle text-ink-secondary px-2 py-0.5 rounded-lg">
                            {inv.type}
                          </span>
                          <span className="text-xs text-ink-muted">{formatDateBR(inv.date)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteInvestment(inv.id);
                              setConfirmDeleteId(null);
                              onNotify('Aporte removido.');
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
                          >
                            Apagar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-xl bg-subtle text-ink-secondary text-xs font-semibold"
                          >
                            Não
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="text-sm sm:text-base font-extrabold text-emerald-500 mr-1">
                            +{formatCurrency(inv.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditModal(inv)}
                            className="p-2 rounded-xl text-ink-muted hover:text-accent-soft-ink hover:bg-accent-soft transition"
                            aria-label="Editar aporte"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(inv.id)}
                            className="p-2 rounded-xl text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 transition"
                            aria-label="Excluir aporte"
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
          )}
        </div>
      </section>

      {/* Modal Novo / Editar Investimento */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl border border-line p-5 sm:p-6 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-extrabold text-ink">
                  {editingItem ? 'Editar investimento' : 'Novo investimento'}
                </h2>
                <p className="text-xs text-ink-muted">
                  Registre onde você guardou seu dinheiro
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-full bg-subtle text-ink-muted hover:text-ink transition"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label
                  htmlFor="inv-amount"
                  className="block text-xs font-bold text-ink-secondary mb-1.5 text-center"
                >
                  Quanto você guardou?
                </label>
                <CurrencyInput
                  id="inv-amount"
                  value={amount}
                  onChange={(v) => {
                    setAmount(v);
                    if (formError) setFormError('');
                  }}
                  large
                  autoFocus
                />
                {formError && (
                  <p className="text-xs font-bold text-rose-500 text-center mt-1.5">{formError}</p>
                )}
              </div>

              {/* Sugestões rápidas em chips */}
              <div>
                <span className="block text-xs font-bold text-ink-secondary mb-1.5">
                  Onde você colocou?
                </span>
                <div className="flex flex-wrap gap-2">
                  {INVESTMENT_SUGGESTIONS.map((item) => {
                    const selected = typeChip === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setTypeChip(item)}
                        className={`px-3 py-2 rounded-xl border-2 text-xs font-bold transition ${
                          selected
                            ? 'border-accent bg-accent-soft text-accent-soft-ink'
                            : 'border-line bg-card text-ink-secondary hover:bg-subtle'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Campo livre para banco/instituição ou objetivo */}
              <div>
                <label
                  htmlFor="inv-goal"
                  className="block text-xs font-bold text-ink-secondary mb-1.5"
                >
                  Nome do banco ou objetivo (opcional)
                </label>
                <input
                  id="inv-goal"
                  type="text"
                  value={institutionOrGoal}
                  onChange={(e) => setInstitutionOrGoal(e.target.value)}
                  placeholder='Ex: "Caixinha Nubank - Reserva", "CDB Itaú"'
                  maxLength={60}
                  className="w-full rounded-xl bg-subtle border border-line px-3.5 py-2.5 text-sm font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card transition"
                />
              </div>

              {/* Data */}
              <div>
                <label
                  htmlFor="inv-date"
                  className="block text-xs font-bold text-ink-secondary mb-1.5"
                >
                  Data do aporte
                </label>
                <input
                  id="inv-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl bg-subtle border border-line px-3.5 py-2.5 text-sm font-semibold text-ink focus:outline-none focus:border-accent focus:bg-card transition"
                />
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg font-bold text-base py-3.5 rounded-2xl shadow-md transition"
              >
                <Check className="w-5 h-5" />
                {editingItem ? 'Salvar alterações' : 'Salvar investimento'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
