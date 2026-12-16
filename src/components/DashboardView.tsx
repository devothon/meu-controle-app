import { motion } from 'framer-motion';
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
import { OnboardingCard } from './dashboard/OnboardingCard';
import { MonthForecastCard } from './MonthForecastCard';
import { MaxActionType, MaxBrainOutput } from './max/maxBrain';
import { MaxCompanionCard } from './max/MaxCompanionCard';
import { MaxWatchlistCard } from './max/MaxWatchlistCard';
import { MonthForecastResult } from '../utils/financialInsights';
import { MonthSelector } from './MonthSelector';
import { AnimatedCurrency } from './motion/AnimatedCurrency';
import { StaggerGroup, StaggerItem } from './motion/MotionCard';
import { useAppMotion } from './motion/useAppMotion';
import { ThemeQuickPicker } from './ThemeQuickPicker';
import { playTap } from '../utils/soundEngine';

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
  allExtraIncomes: ExtraIncome[];
  monthInvestments: Investment[];
  pendingRecurring: RecurringExpense[];
  isDemoData: boolean;
  hasConfiguredLimits: boolean;
  onboardingDismissed: boolean;
  maxEnabled: boolean;
  maxBrain: MaxBrainOutput;
  monthForecast: MonthForecastResult;
  diasRestantesMes: number;
  unseenRecapMonthLabel?: string | null;
  onOpenUnseenRecap?: () => void;
  onMaxExecuteAction: (actionType: MaxActionType) => void;
  onOpenMaxGuide: () => void;
  onDismissOnboarding: () => void;
  onLaunchRecurring: () => void;
  onOpenNewExpense: () => void;
  onOpenNewIncome: () => void;
  onOpenImportStatement: () => void;
  onGoToAjustes: () => void;
  onGoToExtratoIncomes: () => void;
  onGoToInvestments: () => void;
  onNotify?: (msg: string, onUndo?: () => void) => void;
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
  allExtraIncomes,
  monthInvestments,
  pendingRecurring,
  isDemoData,
  hasConfiguredLimits,
  onboardingDismissed,
  maxEnabled,
  maxBrain,
  monthForecast,
  diasRestantesMes,
  unseenRecapMonthLabel = null,
  onOpenUnseenRecap,
  onMaxExecuteAction,
  onOpenMaxGuide,
  onDismissOnboarding,
  onLaunchRecurring,
  onOpenNewExpense,
  onOpenNewIncome,
  onOpenImportStatement,
  onGoToAjustes,
  onGoToExtratoIncomes,
  onGoToInvestments,
  onNotify,
}: DashboardViewProps) {
  const { tapScale } = useAppMotion();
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

  const prevMonthExpenses = useMemo(() => {
    const prevKey = shiftMonth(selectedMonth, -1);
    return allExpenses.filter((e) => !e.deletedAt && e.date.slice(0, 7) === prevKey);
  }, [allExpenses, selectedMonth]);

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

  const showOnboarding =
    !isDemoData &&
    !onboardingDismissed &&
    !(allExtraIncomes.length > 0 && allExpenses.length > 0 && hasConfiguredLimits);

  return (
    <StaggerGroup className="space-y-5">
      {/* Topo: Seletor de Mês (centralizado no mobile) + Modo Privacidade + Tema (apenas desktop) */}
      <StaggerItem className="flex flex-wrap items-center justify-center md:justify-between gap-3">
        <MonthSelector selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} />

        <div className="hidden md:flex items-center gap-2">
          <motion.button
            type="button"
            whileTap={tapScale}
            onClick={() => {
              playTap();
              onTogglePrivacy();
            }}
            className="inline-flex items-center gap-1.5 bg-card border border-line rounded-2xl px-3 py-2 text-xs font-bold text-ink-secondary hover:text-ink shadow-sm transition"
            title={privacyMode ? 'Mostrar valores' : 'Ocultar valores (Modo Privacidade)'}
            aria-label={privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
          >
            {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span className="hidden sm:inline">{privacyMode ? 'Mostrar' : 'Ocultar'}</span>
          </motion.button>
          <ThemeQuickPicker theme={theme} onChangeTheme={onChangeTheme} />
        </div>
      </StaggerItem>

      {/* Checklist leve de Primeiros Passos (apenas após limpar os dados de exemplo) */}
      {showOnboarding && (
        <StaggerItem>
          <OnboardingCard
            hasIncome={allExtraIncomes.length > 0}
            hasExpense={allExpenses.length > 0}
            hasConfiguredLimits={hasConfiguredLimits}
            onOpenNewIncome={onOpenNewIncome}
            onOpenNewExpense={onOpenNewExpense}
            onOpenImportStatement={onOpenImportStatement}
            onGoToAjustes={onGoToAjustes}
            onDismiss={onDismissOnboarding}
          />
        </StaggerItem>
      )}

      {/* Card 1 toque na virada do mês: Entradas e Contas previstas */}
      {pendingRecurring.length > 0 && (
        <StaggerItem className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-accent-soft border border-line px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-ink">
            <CalendarPlus className="w-5 h-5 text-accent-soft-ink shrink-0" />
            <span>
              Você tem <strong>{pendingRecurring.length}</strong>{' '}
              {pendingRecurring.length === 1
                ? 'item mensal cadastrado ainda não lançado neste mês.'
                : 'itens mensais cadastrados ainda não lançados neste mês.'}
            </span>
          </div>
          <motion.button
            type="button"
            whileTap={tapScale}
            onClick={() => {
              playTap();
              onLaunchRecurring();
            }}
            className="bg-accent hover:bg-accent-hover text-accent-fg text-xs font-extrabold px-3.5 py-2 rounded-xl shadow-sm transition"
          >
            Lançar {pendingRecurring.length}{' '}
            {pendingRecurring.length === 1 ? 'item previsto' : 'itens previstos'} deste mês
          </motion.button>
        </StaggerItem>
      )}

      {/* Card Principal (Hero) */}
      <StaggerItem>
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
      </StaggerItem>

      {/* Card Companheiro do Max (Piloto & Guia) logo abaixo do Hero */}
      {maxEnabled && (
        <StaggerItem>
          <MaxCompanionCard
            brain={maxBrain}
            unseenRecapMonthLabel={unseenRecapMonthLabel}
            onExecuteAction={onMaxExecuteAction}
            onOpenGuide={onOpenMaxGuide}
            onOpenRecap={onOpenUnseenRecap}
          />
        </StaggerItem>
      )}

      {/* Estado Vazio Orientativo quando não há entradas no mês */}
      {totalEntradasMes === 0 && (
        <StaggerItem className="bg-card rounded-3xl p-4 sm:p-5 border border-line shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-ink">
                Falta lançar quanto entrou neste mês
              </h3>
              <p className="text-xs text-ink-muted mt-0.5">
                Basta anotar seu salário ou primeira entrada para o aplicativo calcular quanto
                você pode gastar por dia.
              </p>
            </div>
          </div>
          <motion.button
            type="button"
            whileTap={tapScale}
            onClick={() => {
              playTap();
              onOpenNewIncome();
            }}
            className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-2xl shadow-sm transition shrink-0"
          >
            <Plus className="w-4 h-4" />
            Lançar entrada do mês
          </motion.button>
        </StaggerItem>
      )}

      {/* 3 Cards Compactos (Entradas | Já gasto | Investido) */}
      <StaggerItem>
        <section className="grid grid-cols-3 gap-2 sm:gap-4">
          <div className="bg-card rounded-2xl p-2.5 sm:p-4 border border-line shadow-sm flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between gap-1 mb-1">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    onGoToExtratoIncomes();
                  }}
                  className="flex items-center gap-1.5 sm:gap-2 min-w-[32px] min-h-[32px] text-left hover:opacity-80 transition"
                  title="Ver todas as entradas do mês no Extrato"
                >
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg sm:rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                  <span className="hidden sm:inline text-xs font-semibold text-ink-muted">
                    Entradas
                  </span>
                </button>
                <motion.button
                  type="button"
                  whileTap={tapScale}
                  onClick={() => {
                    playTap();
                    onOpenNewIncome();
                  }}
                  className="inline-flex items-center justify-center gap-0.5 min-w-[32px] min-h-[32px] text-[11px] font-extrabold text-emerald-500 hover:bg-emerald-500/10 px-1.5 py-1 rounded-lg transition shrink-0"
                  title="Lançar entrada neste mês"
                  aria-label="Nova entrada"
                >
                  <Plus className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                  <span className="hidden sm:inline">Entrada</span>
                </motion.button>
              </div>
              <span className="sm:hidden block text-[11px] font-bold text-ink-muted mb-0.5">
                Entradas
              </span>
              <p className="text-[13px] sm:text-lg font-extrabold text-ink tracking-tight tabular-nums leading-tight">
                <AnimatedCurrency value={totalEntradasMes} privacyMode={privacyMode} />
              </p>
            </div>

            {incomeSummary.predicted > 0 ? (
              <button
                type="button"
                onClick={() => {
                  playTap();
                  onGoToExtratoIncomes();
                }}
                className="text-left text-[10px] sm:text-[11px] font-semibold text-amber-500 hover:underline mt-0.5 py-1.5 min-h-[32px] inline-flex items-center tabular-nums leading-tight"
              >
                {formatCurrency(incomeSummary.predicted, privacyMode)} previsto
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playTap();
                  onOpenNewIncome();
                }}
                className="text-left text-[10px] sm:text-[11px] font-semibold text-emerald-500 hover:underline mt-0.5 py-1.5 min-h-[32px] inline-flex items-center leading-tight"
              >
                + Entrada
              </button>
            )}
          </div>

          <div className="bg-card rounded-2xl p-2.5 sm:p-4 border border-line shadow-sm flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center gap-1.5 sm:gap-2 mb-1">
                <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg sm:rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                  <TrendingDown className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <span className="hidden sm:inline text-xs font-semibold text-ink-muted">
                  Já gasto
                </span>
              </div>
              <span className="sm:hidden block text-[11px] font-bold text-ink-muted mb-0.5">
                Já gasto
              </span>
              <p className="text-[13px] sm:text-lg font-extrabold text-ink tracking-tight tabular-nums leading-tight">
                <AnimatedCurrency value={totalSpent} privacyMode={privacyMode} />
              </p>
            </div>
            {pendingTotal > 0 && (
              <p className="text-[10px] sm:text-[11px] font-semibold text-amber-500 mt-1 tabular-nums leading-tight">
                {formatCurrency(pendingTotal, privacyMode)} a pagar
              </p>
            )}
          </div>

          <motion.button
            type="button"
            whileTap={tapScale}
            onClick={() => {
              playTap();
              onGoToInvestments();
            }}
            className="bg-card hover:bg-elevated text-left rounded-2xl p-2.5 sm:p-4 border border-line shadow-sm transition group flex flex-col justify-between min-w-0"
          >
            <div>
              <div className="flex items-center justify-between gap-1 mb-1">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg sm:rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <PiggyBank className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                  <span className="hidden sm:inline text-xs font-semibold text-ink-muted">
                    Investido
                  </span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted opacity-0 group-hover:opacity-100 transition shrink-0 hidden sm:block" />
              </div>
              <span className="sm:hidden block text-[11px] font-bold text-ink-muted mb-0.5">
                Investido
              </span>
              <p className="text-[13px] sm:text-lg font-extrabold text-emerald-500 tracking-tight tabular-nums leading-tight">
                <AnimatedCurrency value={investedInMonth} privacyMode={privacyMode} />
              </p>
            </div>
            <p className="text-[10px] sm:text-[11px] text-ink-muted mt-1 tabular-nums leading-tight">
              Meta: {formatCurrency(metaInvestimentoReais, privacyMode)}
              {plan.budgetMode === 'percent' ? ` (${plan.investmentGoal || 0}%)` : ''}
            </p>
          </motion.button>
        </section>
      </StaggerItem>

      {/* Projeção de Fim de Mês */}
      {monthForecast.status !== 'insufficient_data' && (
        <StaggerItem>
          <MonthForecastCard
            forecast={monthForecast}
            disponivel={available}
            diasRestantes={diasRestantesMes}
            privacyMode={privacyMode}
          />
        </StaggerItem>
      )}

      {/* Barras Semafóricas por Categoria */}
      <StaggerItem>
        <CategoryProgressSection
          spentByCategory={spentByCategory}
          plan={effectivePlan}
          rawPlan={plan}
          isDark={isDark}
          privacyMode={privacyMode}
        />
      </StaggerItem>

      {/* Radar de Vilões do Max (Watchlist + Inteligência local) */}
      <StaggerItem>
        <MaxWatchlistCard
          expensesOfMonth={expenses}
          prevMonthExpenses={prevMonthExpenses}
          privacyMode={privacyMode}
          maxEnabled={maxEnabled}
          onNotify={onNotify}
        />
      </StaggerItem>

      {/* Gráficos Recharts */}
      <StaggerItem>
        <DashboardChartsSection
          selectedMonth={selectedMonth}
          spentByCategory={spentByCategory}
          spentByMethod={spentByMethod}
          totalSpent={totalSpent}
          plan={effectivePlan}
          themeMeta={themeMeta}
          isDark={isDark}
          privacyMode={privacyMode}
          onOpenNewExpense={onOpenNewExpense}
        />
      </StaggerItem>
    </StaggerGroup>
  );
}
