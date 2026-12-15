import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { TrafficStatus } from '../../types';
import {
  formatCurrency,
  getCurrentMonthKey,
  getDaysInMonth,
  getTodayISO,
} from '../../utils/format';
import { InfoTip } from '../InfoTip';
import { AnimatedCurrency } from '../motion/AnimatedCurrency';
import { GpuProgressBar } from '../motion/MotionCard';

interface HeroBalanceCardProps {
  selectedMonth: string;
  available: number;
  spendableBudget: number;
  totalSpent: number;
  pendingTotal: number;
  predictedIncomeTotal?: number;
  extraInvestedAboveGoal: number;
  prevMonthSameDaySpent: number;
  currentMonthComparisonSpent: number;
  hasSalaryConfigured: boolean;
  privacyMode: boolean;
}

export function HeroBalanceCard({
  selectedMonth,
  available,
  spendableBudget,
  totalSpent,
  pendingTotal,
  predictedIncomeTotal = 0,
  extraInvestedAboveGoal,
  prevMonthSameDaySpent,
  currentMonthComparisonSpent,
  hasSalaryConfigured,
  privacyMode,
}: HeroBalanceCardProps) {
  const currentMonthKey = getCurrentMonthKey();
  const isCurrentMonth = selectedMonth === currentMonthKey;
  const todayIso = getTodayISO();
  const currentDay = Number(todayIso.slice(8, 10)) || 1;
  const daysInMonth = getDaysInMonth(selectedMonth);
  const daysRemainingIncludingToday = Math.max(1, daysInMonth - currentDay + 1);
  const dailyAllowance = available > 0 ? available / daysRemainingIncludingToday : 0;

  const monthProgressPct =
    spendableBudget > 0
      ? Math.min(Math.round((totalSpent / spendableBudget) * 100), 100)
      : totalSpent > 0
        ? 100
        : 0;

  let overallStatus: TrafficStatus = 'green';
  if (available < 0) {
    overallStatus = 'red';
  } else if (spendableBudget > 0 && totalSpent / spendableBudget > 0.8) {
    overallStatus = 'yellow';
  }

  let friendlyStatus = 'Tudo sob controle! Seu dinheiro está indo exatamente como planejado.';
  if (!hasSalaryConfigured && totalSpent === 0) {
    friendlyStatus =
      'Toque em "+ Entrada" abaixo para anotar quanto entrou neste mês e ver seu saldo livre.';
  } else if (available < 0) {
    friendlyStatus = `Atenção: você passou ${formatCurrency(
      Math.abs(available),
      privacyMode
    )} do valor livre deste mês.`;
  } else if (overallStatus === 'yellow') {
    friendlyStatus = 'Cuidado: você já usou mais de 80% do valor livre do mês. Vá com calma!';
  }

  let paceComparisonLabel: string | null = null;
  let paceIsBetter = true;
  if (prevMonthSameDaySpent > 0 && !privacyMode) {
    const diffPct = Math.round(
      ((currentMonthComparisonSpent - prevMonthSameDaySpent) / prevMonthSameDaySpent) * 100
    );
    if (diffPct < 0) {
      paceIsBetter = true;
      paceComparisonLabel = `${Math.abs(diffPct)}% a menos gasto que até este dia no mês passado`;
    } else if (diffPct > 0) {
      paceIsBetter = false;
      paceComparisonLabel = `${diffPct}% acima do ritmo do mês passado`;
    } else {
      paceIsBetter = true;
      paceComparisonLabel = 'Mesmo ritmo de gastos do mês passado';
    }
  }

  return (
    <section className="hero-themed rounded-3xl p-5 sm:p-7 shadow-lg border border-line/30 relative overflow-hidden transition-all space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-semibold opacity-90">
          <span>Disponível para gastar</span>
          <InfoTip
            variant="hero"
            title="Como esse valor é calculado?"
            text="É o que sobra das suas entradas depois de reservar sua meta de investimento e separar o dinheiro das contas já pagas e a pagar."
          />
        </span>

        <span
          className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full ${
            overallStatus === 'red'
              ? 'bg-rose-500 text-white shadow-sm'
              : overallStatus === 'yellow'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'bg-white/20 text-white backdrop-blur-sm'
          }`}
        >
          {overallStatus === 'green' ? (
            <CheckCircle2 className="w-3.5 h-3.5" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5" />
          )}
          {overallStatus === 'green'
            ? 'Dentro do plano'
            : overallStatus === 'yellow'
              ? 'Perto do limite'
              : 'Limite ultrapassado'}
        </span>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-3xl sm:text-5xl font-extrabold tracking-tight tabular-nums">
          <AnimatedCurrency value={available} privacyMode={privacyMode} />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {pendingTotal > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/15 backdrop-blur-sm px-3 py-1.5 rounded-xl tabular-nums">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              Desconta {formatCurrency(pendingTotal, privacyMode)} ainda a pagar
            </span>
          )}
          {predictedIncomeTotal > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/15 backdrop-blur-sm px-3 py-1.5 rounded-xl tabular-nums">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              Inclui {formatCurrency(predictedIncomeTotal, privacyMode)} previsto
            </span>
          )}
        </div>
      </div>

      {/* Orçamento Diário ("Quanto posso gastar hoje") no mês atual */}
      {isCurrentMonth && hasSalaryConfigured && (
        <div className="rounded-2xl bg-white/14 backdrop-blur-sm px-3.5 py-2.5 flex items-center gap-2.5 text-xs sm:text-sm font-bold">
          <CalendarClock className="w-4 h-4 shrink-0 opacity-90" />
          {available > 0 ? (
            <span className="tabular-nums">
              Você tem{' '}
              <strong className="underline decoration-white/50 underline-offset-2">
                <AnimatedCurrency value={dailyAllowance} privacyMode={privacyMode} /> por dia
              </strong>{' '}
              até o fim do mês ({daysRemainingIncludingToday}{' '}
              {daysRemainingIncludingToday === 1 ? 'dia restante' : 'dias restantes'})
            </span>
          ) : (
            <span>
              Orientação calma: evite novos gastos variáveis até virar o mês para recuperar o
              fôlego.
            </span>
          )}
        </div>
      )}

      {extraInvestedAboveGoal > 0 && (
        <div className="inline-flex items-center gap-2 text-xs font-bold bg-emerald-400/20 border border-white/20 px-3 py-1.5 rounded-xl">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>
            Você guardou {formatCurrency(extraInvestedAboveGoal, privacyMode)} acima da meta — já
            descontado para proteger seu saldo
          </span>
        </div>
      )}

      <div className="space-y-1.5 pt-0.5">
        <div className="flex items-center justify-between text-xs font-semibold opacity-90 tabular-nums">
          <span>Uso do dinheiro livre no mês</span>
          <span>{monthProgressPct}% usado</span>
        </div>
        <GpuProgressBar
          percentage={monthProgressPct}
          heightClassName="h-2.5"
          trackClassName=""
          trackStyle={{ backgroundColor: 'var(--hero-track)' }}
          barClassName={
            overallStatus === 'red'
              ? 'bg-rose-400'
              : overallStatus === 'yellow'
                ? 'bg-amber-300'
                : 'bg-white'
          }
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <p className="text-sm sm:text-base font-medium opacity-95 leading-snug">{friendlyStatus}</p>

        {paceComparisonLabel && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-black/20 px-2.5 py-1 rounded-full">
            {paceIsBetter ? (
              <TrendingDown className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            ) : (
              <TrendingUp className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            )}
            <span>{paceComparisonLabel}</span>
          </span>
        )}
      </div>
    </section>
  );
}
