import {
  ArrowUpRight,
  CalendarPlus,
  Eye,
  EyeOff,
  PiggyBank,
  Plus,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { useMemo } from 'react';
import { THEME_MAP } from '../data/initialData';
import {
  CategoryKey,
  Expense,
  ExtraIncome,
  Investment,
  MonthPlan,
  PaymentMethod,
  RecurringExpense,
  ThemeKey,
} from '../types';
import {
  resolveEffectivePlanAmounts,
  summarizeMonthIncomes,
} from '../utils/budgetMath';
import {
  formatCurrency,
  getCurrentMonthKey,
  getTodayISO,
  shiftMonth,
} from '../utils/format';
import { CategoryProgressSection } from './dashboard/CategoryProgressSection';
import { DashboardChartsSection } from './dashboard/DashboardChartsSection';
import { HeroBalanceCard } from './dashboard/HeroBalanceCard';
import { MonthSelector } from './MonthSelector';
import { ThemeQuickPicker } from './ThemeQuickPicker';

interface DashboardViewProps {
  theme: ThemeKey;
  onChangeTheme: (theme: ThemeKey) => void;
  privacyMode: boolean;
  onTogglePrivacy: () => void;
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  plan: MonthPlan;
  expenses: Expense[];
  allExpenses: Expense[];
  monthExtraIncomes: ExtraIncome[];
  monthInvestments: Investment[];
  pendingRecurring: RecurringExpense[];
  onLaunchRecurring: () => void;
  onOpenNewExpense: () => void;
  onOpenNewIncome: () => void;
  onGoToExtratoIncomes: () => void;
  onGoToInvestments: () => void;
}

export function DashboardView({
  theme,
  onChangeTheme,
  privacyMode,
  onTogglePrivacy,
  selectedMonth,
  onChangeMonth,
  plan,
  expenses,
  allExpenses,
  monthExtraIncomes,
  monthInvestments,
  pendingRecurring,
  onLaunchRecurring,
  onOpenNewExpense,
  onOpenNewIncome,
  onGoToExtratoIncomes,
  onGoToInvestments,
}: DashboardViewProps) {
  const themeMeta = THEME_MAP[theme];
  const isDark = theme === 'pb';

  const { spentByCategory, spentByMethod, pendingTotal, totalSpent } = useMemo(() => {
    const byCat: Record<CategoryKey, number> = { fixas: 0, rotina: 0, lazer: 0 };
    const byMethod: Record<PaymentMethod, number> = {
      Pix: 0,
      Débito: 0,
      Crédito: 0,
      Dinheiro: 0,
      Boleto: 0,
    };
    let pending = 0;

    for (const item of expenses) {
      byCat[item.category] += item.amount;
      if (byMethod[item.paymentMethod] !== undefined) {
        byMethod[item.paymentMethod] += item.amount;
      }
      if (item.status === 'pendente') {
        pending += item.amount;
      }
    }

    return {
      spentByCategory: byCat,
      spentByMethod: byMethod,
      pendingTotal: pending,
      totalSpent: byCat.fixas + byCat.rotina + byCat.lazer,
    };
  }, [expenses]);

  const incomeSummary = useMemo(
    () => summarizeMonthIncomes(monthExtraIncomes, plan.salary),
    [monthExtraIncomes, plan.salary]
  );

  const totalEntradasMes = incomeSummary.total;
  const effectivePlan = useMemo(
    () => resolveEffectivePlanAmounts(plan, totalEntradasMes),
    [plan, totalEntradasMes]
  );

  const investedInMonth = useMemo(
    () => monthInvestments.reduce((acc, inv) => acc + inv.amount, 0),
    [monthInvestments]
  );

  // Fórmula Consolidada v3.1:
  // totalEntradasMes = todas as entradas (recebido + previsto) do mês selecionado
  // effectivePlan = tetos e meta resolvidos em R$ (respeitando 'fixed' ou 'percent' sobre totalEntradasMes)
  // reservadoInvestimento = Math.max(metaInvestimentoReais, investidoNoMes)
  // disponivel = totalEntradasMes - reservadoInvestimento - totalGastosMes (pago + A pagar + ~Estimado)
  const metaInvestimentoReais = effectivePlan.investmentGoal;
  const reservadoInvestimento = Math.max(metaInvestimentoReais, investedInMonth);
  const spendableBudget = Math.max(totalEntradasMes - reservadoInvestimento, 0);
  const available = totalEntradasMes - reservadoInvestimento - totalSpent;
  const extraInvestedAboveGoal = Math.max(0, investedInMonth - metaInvestimentoReais);

  // Comparativo silencioso até o mesmo dia do mês anterior
  const { prevMonthSameDaySpent, currentMonthComparisonSpent } = useMemo(() => {
    const prevMonthKey = shiftMonth(selectedMonth, -1);
    const isCurrentMonth = selectedMonth === getCurrentMonthKey();
    const cutoffDay = isCurrentMonth ? Number(getTodayISO().slice(8, 10)) || 31 : 31;

    let prevSum = 0;
    let currSum = 0;

    for (const exp of allExpenses) {
      const m = exp.date.slice(0, 7);
      const day = Number(exp.date.slice(8, 10)) || 1;
      if (m === prevMonthKey && day <= cutoffDay) {
        prevSum += exp.amount;
      } else if (m === selectedMonth && day <= cutoffDay) {
        currSum += exp.amount;
      }
    }

    return { prevMonthSameDaySpent: prevSum, currentMonthComparisonSpent: currSum };
  }, [allExpenses, selectedMonth]);

  return (
    <div className="space-y-5">
      {/* Topo: Seletor de Mês + Modo Privacidade + Seletor de Tema */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthSelector selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePrivacy}
            className="inline-flex items-center gap-1.5 bg-card border border-line rounded-2xl px-3 py-2 text-xs font-bold text-ink-secondary hover:text-ink shadow-sm transition"
            title={privacyMode ? 'Mostrar valores' : 'Ocultar valores (Modo Privacidade)'}
            aria-label={privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
          >
            {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span className="hidden sm:inline">{privacyMode ? 'Mostrar' : 'Ocultar'}</span>
          </button>
          <ThemeQuickPicker theme={theme} onChangeTheme={onChangeTheme} />
        </div>
      </div>

      {/* Card 1 toque na virada do mês: Entradas e Contas previstas */}
      {pendingRecurring.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-accent-soft border border-line px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-ink">
            <CalendarPlus className="w-5 h-5 text-accent-soft-ink shrink-0" />
            <span>
              Você tem <strong>{pendingRecurring.length}</strong>{' '}
              {pendingRecurring.length === 1
                ? 'item mensal cadastrado ainda não lançado neste mês.'
                : 'itens mensais cadastrados ainda não lançados neste mês.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onLaunchRecurring}
            className="bg-accent hover:bg-accent-hover text-accent-fg text-xs font-extrabold px-3.5 py-2 rounded-xl shadow-sm active:scale-95 transition"
          >
            Lançar {pendingRecurring.length}{' '}
            {pendingRecurring.length === 1 ? 'item previsto' : 'itens previstos'} deste mês
          </button>
        </div>
      )}

      {/* Card Principal (Hero) */}
      <HeroBalanceCard
        selectedMonth={selectedMonth}
        available={available}
        spendableBudget={spendableBudget}
        totalSpent={totalSpent}
        pendingTotal={pendingTotal}
        predictedIncomeTotal={incomeSummary.predicted}
        extraInvestedAboveGoal={extraInvestedAboveGoal}
        prevMonthSameDaySpent={prevMonthSameDaySpent}
        currentMonthComparisonSpent={currentMonthComparisonSpent}
        hasSalaryConfigured={totalEntradasMes > 0}
        privacyMode={privacyMode}
      />

      {/* 3 Cards Compactos (Entradas | Já gasto | Investido no mês) */}
      <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="bg-card rounded-2xl p-3.5 sm:p-4 border border-line shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1.5">
              <button
                type="button"
                onClick={onGoToExtratoIncomes}
                className="flex items-center gap-2 min-w-0 text-left hover:opacity-80 transition"
                title="Ver todas as entradas do mês no Extrato"
              >
                <div className="w-7 h-7 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" />
                </div>
                <span className="text-xs font-semibold text-ink-muted truncate">Entradas</span>
              </button>
              <button
                type="button"
                onClick={onOpenNewIncome}
                className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-emerald-500 hover:bg-emerald-500/10 px-1.5 py-0.5 rounded-lg transition shrink-0"
                title="Lançar entrada neste mês"
              >
                <Plus className="w-3 h-3" />
                <span className="hidden sm:inline">Entrada</span>
              </button>
            </div>
            <p className="text-sm sm:text-lg font-extrabold text-ink truncate">
              {formatCurrency(totalEntradasMes, privacyMode)}
            </p>
          </div>

          {incomeSummary.predicted > 0 ? (
            <button
              type="button"
              onClick={onGoToExtratoIncomes}
              className="text-left text-[11px] font-semibold text-amber-500 hover:underline truncate mt-1"
            >
              {formatCurrency(incomeSummary.predicted, privacyMode)} previsto
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenNewIncome}
              className="text-left text-[11px] font-semibold text-emerald-500 hover:underline truncate mt-1"
            >
              + Nova entrada
            </button>
          )}
        </div>

        <div className="bg-card rounded-2xl p-3.5 sm:p-4 border border-line shadow-sm">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
            <span className="text-xs font-semibold text-ink-muted truncate">Já gasto</span>
          </div>
          <p className="text-sm sm:text-lg font-extrabold text-ink truncate">
            {formatCurrency(totalSpent, privacyMode)}
          </p>
          {pendingTotal > 0 && (
            <p className="text-[11px] font-semibold text-amber-500 truncate mt-0.5">
              {formatCurrency(pendingTotal, privacyMode)} a pagar
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onGoToInvestments}
          className="bg-card hover:bg-elevated text-left rounded-2xl p-3.5 sm:p-4 border border-line shadow-sm transition group"
        >
          <div className="flex items-center justify-between gap-1 mb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                <PiggyBank className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-ink-muted truncate">
                Investido no mês
              </span>
            </div>
            <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted opacity-0 group-hover:opacity-100 transition shrink-0 hidden sm:block" />
          </div>
          <p className="text-sm sm:text-lg font-extrabold text-emerald-500 truncate">
            {formatCurrency(investedInMonth, privacyMode)}
          </p>
          <p className="text-[11px] text-ink-muted truncate mt-0.5">
            Meta: {formatCurrency(metaInvestimentoReais, privacyMode)}
            {plan.budgetMode === 'percent' ? ` (${plan.investmentGoal || 0}%)` : ''}
          </p>
        </button>
      </section>

      {/* Barras Semafóricas por Categoria */}
      <CategoryProgressSection
        spentByCategory={spentByCategory}
        plan={effectivePlan}
        rawPlan={plan}
        isDark={isDark}
        privacyMode={privacyMode}
      />

      {/* Gráficos Recharts */}
      <DashboardChartsSection
        spentByCategory={spentByCategory}
        spentByMethod={spentByMethod}
        totalSpent={totalSpent}
        plan={effectivePlan}
        themeMeta={themeMeta}
        isDark={isDark}
        privacyMode={privacyMode}
        onOpenNewExpense={onOpenNewExpense}
      />
    </div>
  );
}
