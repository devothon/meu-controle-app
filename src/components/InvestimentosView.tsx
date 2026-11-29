import { Award, BarChart3, Landmark, PiggyBank, Plus, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { THEME_MAP } from '../data/initialData';
import { NewInvestmentInput } from '../hooks/useFinanceStore';
import { Investment, RatesData, ThemeKey } from '../types';
import { formatCurrency, getTodayISO } from '../utils/format';
import { calculateInvestmentYieldToDate } from '../utils/investmentMath';
import { InvestmentModal } from './investments/InvestmentModal';
import { InvestmentsListTab } from './investments/InvestmentsListTab';
import { InvestmentsOverviewTab } from './investments/InvestmentsOverviewTab';
import { RatesHeaderBar } from './investments/RatesHeaderBar';
import { MonthSelector } from './MonthSelector';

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
  onNotify,
}: InvestimentosViewProps) {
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
      onNotify('Investimento atualizado!');
    } else {
      onAddInvestment(payload);
      onNotify('Novo aporte salvo com cálculo de rendimento!');
    }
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
            <p className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              {formatCurrency(totals.netTotal, privacyMode)}
            </p>
            <p className="text-xs sm:text-sm opacity-90 mt-1">
              Já descontando a estimativa de Imposto de Renda
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/15 text-xs">
            <div>
              <span className="opacity-80 block">Total aplicado</span>
              <strong className="text-sm sm:text-base font-extrabold">
                {formatCurrency(totals.principal, privacyMode)}
              </strong>
            </div>
            <div>
              <span className="opacity-80 block">Rendimento até hoje</span>
              <strong className="text-sm sm:text-base font-extrabold text-emerald-300">
                +{formatCurrency(totals.netYield, privacyMode)}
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
              <p className="text-2xl sm:text-3xl font-extrabold text-ink mt-0.5">
                {formatCurrency(monthSaved, privacyMode)}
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
              <span>Meta mensal: {formatCurrency(investmentGoal, privacyMode)}</span>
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
                  ? 'Meta batida! Você guardou todo o valor planejado para este mês.'
                  : `Faltam ${formatCurrency(remainingForGoal, privacyMode)} para atingir sua meta deste mês.`}
            </p>
          </div>
        </div>
      </section>

      {/* Segmented Control: 2 Abas Internas Limpas (Visão Geral | Meus Aportes) */}
      <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-card border border-line rounded-2xl shadow-sm">
        <button
          type="button"
          onClick={() => setSubTab('visao_geral')}
          className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold transition ${
            subTab === 'visao_geral'
              ? 'bg-accent text-accent-fg shadow-sm'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          Visão Geral
        </button>

        <button
          type="button"
          onClick={() => setSubTab('aportes')}
          className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold transition ${
            subTab === 'aportes'
              ? 'bg-accent text-accent-fg shadow-sm'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <Landmark className="w-4 h-4" />
          Meus Aportes ({allInvestments.length})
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
