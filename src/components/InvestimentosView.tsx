import { motion } from 'framer-motion';
import { Award, BarChart3, Landmark, PiggyBank, Plus, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { THEME_MAP } from '../data/initialData';
import { NewInvestmentInput } from '../hooks/useFinanceStore';
import { Investment, RatesData, ThemeKey } from '../types';
import { triggerCelebration } from '../utils/celebration';
import { formatCurrency, getTodayISO } from '../utils/format';
import { calculateInvestmentYieldToDate } from '../utils/investmentMath';
import { playMaxPodium, playSuccess, playTap } from '../utils/soundEngine';
import { InfoTip } from './InfoTip';
import { InvestmentModal } from './investments/InvestmentModal';
import { InvestmentsListTab } from './investments/InvestmentsListTab';
import { InvestmentsOverviewTab } from './investments/InvestmentsOverviewTab';
import { RatesHeaderBar } from './investments/RatesHeaderBar';
import { SavingsGoalsSection } from './investments/SavingsGoalsSection';
import { MonthSelector } from './MonthSelector';
import { AnimatedCurrency } from './motion/AnimatedCurrency';
import { GpuProgressBar } from './motion/MotionCard';
import { SPRING_SNAPPY, useAppMotion } from './motion/useAppMotion';

interface InvestimentosViewProps {
  theme: ThemeKey;
  privacyMode: boolean;
  rates: RatesData;
  isRefreshingRates: boolean;
  onRefreshRates: () => Promise<{ ok: boolean; message: string }>;
  onSetManualRates: (cdi: number, selic: number) => void;
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  investmentGoal: number;
  monthInvestments: Investment[];
  allInvestments: Investment[];
  onAddInvestment: (input: NewInvestmentInput) => void;
  onUpdateInvestment: (updated: Investment) => void;
  onDeleteInvestment: (id: string) => void;
  onGoalCelebrated?: () => void;
  onNotify: (msg: string) => void;
}

export function InvestimentosView({
  theme,
  privacyMode,
  rates,
  isRefreshingRates,
  onRefreshRates,
  onSetManualRates,
  selectedMonth,
  onChangeMonth,
  investmentGoal,
  monthInvestments,
  allInvestments,
  onAddInvestment,
  onUpdateInvestment,
  onDeleteInvestment,
  onGoalCelebrated,
  onNotify,
}: InvestimentosViewProps) {
  const { reducedMotion, tapScale } = useAppMotion();
  const themeMeta = THEME_MAP[theme];
  const todayIso = getTodayISO();

  const [subTab, setSubTab] = useState<'visao_geral' | 'aportes'>('visao_geral');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Investment | null>(null);

  const enrichedInvestments = useMemo(() => {
    return allInvestments.map((inv) => ({
      inv,
      calc: calculateInvestmentYieldToDate(inv, rates, todayIso),
    }));
  }, [allInvestments, rates, todayIso]);

  const totals = useMemo(() => {
    let principal = 0;
    let netYield = 0;
    let netTotal = 0;
    for (const row of enrichedInvestments) {
      principal += row.calc.principal;
      netYield += row.calc.netYield;
      netTotal += row.calc.netTotal;
    }
    return { principal, netYield, netTotal };
  }, [enrichedInvestments]);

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

  const openNewModal = () => {
    setEditingItem(null);
    setIsModalOpen(true);
  };

  const openEditModal = (inv: Investment) => {
    setEditingItem(inv);
    setIsModalOpen(true);
  };

  const handleSave = (payload: NewInvestmentInput, existing?: Investment) => {
    if (existing) {
      onUpdateInvestment({
        ...existing,
        ...payload,
      });
      const prevInMonth = existing.date.slice(0, 7) === selectedMonth ? existing.amount : 0;
      const nextInMonth = payload.date.slice(0, 7) === selectedMonth ? payload.amount : 0;
      const crossedGoalOnEdit =
        investmentGoal > 0 &&
        monthSaved < investmentGoal &&
        monthSaved - prevInMonth + nextInMonth >= investmentGoal;
      if (crossedGoalOnEdit) {
        triggerCelebration(theme, { silent: true });
        playMaxPodium();
        onGoalCelebrated?.();
        onNotify('Parabéns! Você atingiu 100% da sua meta de investimento deste mês!');
      } else {
        playSuccess();
        onNotify('Investimento atualizado!');
      }
    } else {
      onAddInvestment(payload);
      const isSelectedMonth = payload.date.slice(0, 7) === selectedMonth;
      const crossedGoal =
        investmentGoal > 0 &&
        isSelectedMonth &&
        monthSaved < investmentGoal &&
        monthSaved + payload.amount >= investmentGoal;
      if (crossedGoal) {
        triggerCelebration(theme, { silent: true });
        playMaxPodium();
        onGoalCelebrated?.();
        onNotify('Parabéns! Você atingiu 100% da sua meta de investimento deste mês!');
      } else {
        playSuccess();
        onNotify('Aporte registrado! O rendimento já está sendo calculado.');
      }
    }
  };

  return (
    <div className="space-y-5">
      {/* Topo */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthSelector selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} />
        <motion.button
          type="button"
          whileTap={tapScale}
          onClick={() => {
            playTap();
            openNewModal();
          }}
          className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg text-xs sm:text-sm font-bold px-4 py-2.5 rounded-2xl shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          Registrar aporte
        </motion.button>
      </div>

      {/* Resumo Consolidado + Meta Mensal */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="hero-themed rounded-3xl p-5 sm:p-6 shadow-lg flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold opacity-90">Valor líquido estimado hoje</span>
            <div className="w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>

          <div>
            <p className="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums">
              <AnimatedCurrency value={totals.netTotal} privacyMode={privacyMode} />
            </p>
            <p className="inline-flex items-center gap-1.5 text-xs sm:text-sm opacity-90 mt-1">
              <span>Já descontando a estimativa de Imposto de Renda</span>
              <InfoTip
                variant="hero"
                title="Como funciona o Imposto de Renda?"
                text="O imposto (IR) incide só sobre o lucro, nunca sobre o valor que você guardou — e quanto mais tempo fica aplicado, menor a alíquota."
              />
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/15 text-xs">
            <div>
              <span className="opacity-80 block">Total aplicado</span>
              <strong className="text-sm sm:text-base font-extrabold tabular-nums">
                <AnimatedCurrency value={totals.principal} privacyMode={privacyMode} />
              </strong>
            </div>
            <div>
              <span className="opacity-80 block">Rendimento até hoje</span>
              <strong className="text-sm sm:text-base font-extrabold text-emerald-300 tabular-nums">
                <AnimatedCurrency value={totals.netYield} privacyMode={privacyMode} prefix="+" />
              </strong>
            </div>
          </div>
        </div>

        <div className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-ink-muted uppercase tracking-wide">
                Guardado no mês selecionado
              </span>
              <p className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight mt-0.5 tabular-nums">
                <AnimatedCurrency value={monthSaved} privacyMode={privacyMode} />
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
            <div className="flex justify-between text-xs font-bold text-ink-secondary tabular-nums">
              <span>Meta mensal: {formatCurrency(investmentGoal, privacyMode)}</span>
              <span>{goalPct}%</span>
            </div>
            <GpuProgressBar
              percentage={goalPct}
              heightClassName="h-3"
              barClassName="bg-emerald-500"
            />
            <p className="text-xs font-medium text-ink-muted pt-0.5 tabular-nums">
              {investmentGoal <= 0
                ? 'Defina sua meta mensal em Ajustes para acompanhar o progresso.'
                : remainingForGoal <= 0
                  ? 'Meta batida! Você guardou todo o valor planejado para este mês.'
                  : `Faltam ${formatCurrency(remainingForGoal, privacyMode)} para atingir sua meta deste mês.`}
            </p>
          </div>
        </div>
      </section>

      {/* Estado Vazio Orientativo quando ainda não há aportes */}
      {allInvestments.length === 0 ? (
        <div className="space-y-4">
          <section className="bg-card rounded-3xl p-8 border border-line shadow-sm text-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto mb-3">
              <PiggyBank className="w-7 h-7" />
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-ink">
              Você ainda não registrou nenhum investimento
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted mt-1.5 mb-5 max-w-md mx-auto">
              Anote sua caixinha, CDB ou poupança e o aplicativo calcula o rendimento do CDI
              automaticamente para você acompanhar quanto já ganhou.
            </p>
            <motion.button
              type="button"
              whileTap={tapScale}
              onClick={() => {
                playTap();
                openNewModal();
              }}
              className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg text-sm font-bold px-5 py-3 rounded-2xl shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              Registrar primeiro aporte
            </motion.button>
          </section>

          <SavingsGoalsSection
            theme={theme}
            privacyMode={privacyMode}
            fallbackMonthlyPace={investmentGoal}
            onGoalCelebrated={onGoalCelebrated}
            onNotify={onNotify}
          />
        </div>
      ) : (
        <>
          {/* Segmented Control com Pílula Deslizante: Visão Geral | Meus Aportes */}
          <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-card border border-line rounded-2xl shadow-sm">
            <button
              type="button"
              onClick={() => {
                playTap();
                setSubTab('visao_geral');
              }}
              className={`relative flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold transition ${
                subTab === 'visao_geral'
                  ? 'text-accent-fg'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {subTab === 'visao_geral' && (
                <motion.span
                  layoutId="investments-tab-pill"
                  transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                  className="absolute inset-0 rounded-xl bg-accent shadow-sm"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                Visão Geral
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTap();
                setSubTab('aportes');
              }}
              className={`relative flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold transition ${
                subTab === 'aportes'
                  ? 'text-accent-fg'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {subTab === 'aportes' && (
                <motion.span
                  layoutId="investments-tab-pill"
                  transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                  className="absolute inset-0 rounded-xl bg-accent shadow-sm"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-2 tabular-nums">
                <Landmark className="w-4 h-4" />
                Meus Aportes ({allInvestments.length})
              </span>
            </button>
          </div>

          {subTab === 'visao_geral' ? (
            <div className="space-y-4">
              <RatesHeaderBar
                rates={rates}
                isRefreshingRates={isRefreshingRates}
                onRefreshRates={onRefreshRates}
                onSetManualRates={onSetManualRates}
                onNotify={onNotify}
              />
              <SavingsGoalsSection
                theme={theme}
                privacyMode={privacyMode}
                fallbackMonthlyPace={investmentGoal}
                onGoalCelebrated={onGoalCelebrated}
                onNotify={onNotify}
              />
              <InvestmentsOverviewTab
                allInvestments={allInvestments}
                rates={rates}
                primaryChartColor={themeMeta.barGastoColor}
                privacyMode={privacyMode}
                onOpenNewModal={openNewModal}
              />
            </div>
          ) : (
            <InvestmentsListTab
              enrichedInvestments={enrichedInvestments}
              netTotal={totals.netTotal}
              palette={themeMeta.investmentPalette}
              privacyMode={privacyMode}
              onOpenNewModal={openNewModal}
              onEdit={openEditModal}
              onDelete={onDeleteInvestment}
            />
          )}
        </>
      )}

      <p className="text-xs text-ink-muted text-center px-2">
        Estimativa baseada nas taxas atuais; pode variar conforme mudanças do CDI e IOF em resgates
        com menos de 30 dias.
      </p>

      <InvestmentModal
        isOpen={isModalOpen}
        editingItem={editingItem}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
}

export default InvestimentosView;
