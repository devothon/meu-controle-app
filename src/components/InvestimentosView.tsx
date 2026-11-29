import {
  Award,
  Calculator,
  Check,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { INVESTMENT_SHORTCUTS, THEME_MAP } from '../data/initialData';
import { Investment, RatesData, ThemeKey, YieldType } from '../types';
import { formatCurrency, formatDateBR, getTodayISO } from '../utils/format';
import {
  BenchmarkBarPoint,
  buildBenchmarkComparison1Year,
  buildGrowthCurve12Months,
  calculateInvestmentYieldToDate,
  formatYieldBadge,
  GrowthCurvePoint,
  PROJECTION_HORIZONS,
  ProjectionHorizon,
  projectInvestmentsHorizon,
} from '../utils/investmentMath';
import { CurrencyInput } from './CurrencyInput';
import { MonthSelector } from './MonthSelector';

interface InvestimentosViewProps {
  theme: ThemeKey;
  rates: RatesData;
  isRefreshingRates: boolean;
  onRefreshRates: () => Promise<{ ok: boolean; message: string }>;
  onSetManualRates: (cdi: number, selic: number) => void;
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
      <p className="text-ink-muted">{item.pct}% do valor líquido guardado</p>
    </div>
  );
}

function CustomGrowthTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: GrowthCurvePoint }>;
}) {
  if (!active || !payload || !payload.length) return null;
  const pt = payload[0].payload;
  return (
    <div className="bg-card border border-line rounded-2xl p-3.5 shadow-lg text-xs space-y-1.5 min-w-[205px]">
      <p className="font-extrabold text-sm text-ink">
        {pt.label === 'Hoje' ? 'Saldo hoje' : `Daqui a ${pt.label}`}
      </p>
      <div className="flex justify-between gap-4 text-ink-secondary">
        <span>Com rendimento:</span>
        <strong className="text-ink">{formatCurrency(pt.comRendimento)}</strong>
      </div>
      <div className="flex justify-between gap-4 text-ink-secondary">
        <span>Parado sem juros:</span>
        <strong className="text-ink-muted">{formatCurrency(pt.semJuros)}</strong>
      </div>
      {pt.ganhoLiquido > 0 && (
        <div className="pt-1 border-t border-line-subtle font-bold text-emerald-500">
          +{formatCurrency(pt.ganhoLiquido)} de ganho líquido
        </div>
      )}
    </div>
  );
}

function CustomBenchmarkTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: BenchmarkBarPoint }>;
}) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0].payload;
  return (
    <div className="bg-card border border-line rounded-2xl p-3.5 shadow-lg text-xs space-y-1">
      <p className="font-extrabold text-sm text-ink">{item.name} (em 1 ano)</p>
      <p className="text-ink-secondary">
        Saldo final: <strong className="text-ink">{formatCurrency(item.total)}</strong>
      </p>
      <p className={item.ganho > 0 ? 'font-bold text-emerald-500' : 'text-ink-muted'}>
        {item.ganho > 0
          ? `+${formatCurrency(item.ganho)} de lucro livre`
          : 'R$ 0,00 de rendimento'}
      </p>
    </div>
  );
}

function formatRateLabel(val: number): string {
  return `${val.toFixed(2).replace('.', ',')}%`;
}

function formatUpdatedAtLabel(iso: string, todayIso: string): string {
  const datePart = iso.slice(0, 10);
  if (datePart === todayIso) return 'Atualizado hoje';
  return `Atualizado em ${formatDateBR(datePart)}`;
}

export function InvestimentosView({
  theme,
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
  const isDark = theme === 'pb';
  const todayIso = getTodayISO();

  const [horizon, setHorizon] = useState<ProjectionHorizon>('1y');
  const [showManualRateEditor, setShowManualRateEditor] = useState(false);
  const [manualCdiInput, setManualCdiInput] = useState<string>(String(rates.cdi));
  const [manualSelicInput, setManualSelicInput] = useState<string>(String(rates.selic));

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Investment | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Estado do modal de aporte
  const [amount, setAmount] = useState<number>(0);
  const [date, setDate] = useState<string>(todayIso);
  const [selectedShortcutId, setSelectedShortcutId] = useState<string>(INVESTMENT_SHORTCUTS[0].id);
  const [typeName, setTypeName] = useState<string>(INVESTMENT_SHORTCUTS[0].type);
  const [yieldType, setYieldType] = useState<YieldType>('cdi');
  const [yieldPercentStr, setYieldPercentStr] = useState<string>('100');
  const [institutionOrGoal, setInstitutionOrGoal] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  // Cálculos individuais e consolidados de rendimento até hoje
  const enrichedInvestments = useMemo(() => {
    return allInvestments.map((inv) => ({
      inv,
      calc: calculateInvestmentYieldToDate(inv, rates, todayIso),
    }));
  }, [allInvestments, rates, todayIso]);

  const totals = useMemo(() => {
    let principal = 0;
    let grossYield = 0;
    let netYield = 0;
    let netTotal = 0;
    for (const row of enrichedInvestments) {
      principal += row.calc.principal;
      grossYield += row.calc.grossYield;
      netYield += row.calc.netYield;
      netTotal += row.calc.netTotal;
    }
    return { principal, grossYield, netYield, netTotal };
  }, [enrichedInvestments]);

  const projection = useMemo(
    () => projectInvestmentsHorizon(allInvestments, rates, horizon, todayIso),
    [allInvestments, rates, horizon, todayIso]
  );

  const growthCurveData = useMemo(
    () => buildGrowthCurve12Months(allInvestments, rates, todayIso),
    [allInvestments, rates, todayIso]
  );

  const benchmarkData = useMemo(
    () => buildBenchmarkComparison1Year(allInvestments, rates, todayIso),
    [allInvestments, rates, todayIso]
  );

  const extraOverPoupanca = useMemo(() => {
    const poup = benchmarkData.find((b) => b.kind === 'poupanca')?.ganho ?? 0;
    const cart = benchmarkData.find((b) => b.kind === 'carteira')?.ganho ?? 0;
    return Math.max(0, cart - poup);
  }, [benchmarkData]);

  // Dados empilhados por aplicação: Valor Aplicado + Lucro Líquido
  const perInvestmentBarData = useMemo(() => {
    return enrichedInvestments.slice(0, 6).map(({ inv, calc }) => {
      const shortName =
        inv.institutionOrGoal.length > 18
          ? `${inv.institutionOrGoal.slice(0, 18)}…`
          : inv.institutionOrGoal;
      return {
        name: shortName,
        Aplicado: Number(calc.principal.toFixed(2)),
        Rendimento: Number(calc.netYield.toFixed(2)),
      };
    });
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

  const distributionData: InvSlice[] = useMemo(() => {
    const map = new Map<string, number>();
    for (const { inv, calc } of enrichedInvestments) {
      const label = inv.institutionOrGoal.trim() || inv.type;
      map.set(label, (map.get(label) ?? 0) + calc.netTotal);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, val], idx) => ({
        name,
        value: Number(val.toFixed(2)),
        pct: totals.netTotal > 0 ? Math.round((val / totals.netTotal) * 100) : 0,
        color: themeMeta.investmentPalette[idx % themeMeta.investmentPalette.length],
      }));
  }, [enrichedInvestments, totals.netTotal, themeMeta.investmentPalette]);

  const applyShortcut = (shortcutId: string) => {
    const sc = INVESTMENT_SHORTCUTS.find((s) => s.id === shortcutId);
    if (!sc) return;
    setSelectedShortcutId(sc.id);
    setTypeName(sc.type);
    setYieldType(sc.yieldType);
    setYieldPercentStr(String(sc.yieldPercent));
  };

  const openNewModal = () => {
    setEditingItem(null);
    setAmount(0);
    setDate(todayIso);
    applyShortcut(INVESTMENT_SHORTCUTS[0].id);
    setInstitutionOrGoal('');
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (inv: Investment) => {
    setEditingItem(inv);
    setAmount(inv.amount);
    setDate(inv.date);
    setTypeName(inv.type || 'CDB');
    setYieldType(inv.yieldType ?? 'cdi');
    setYieldPercentStr(String(typeof inv.yieldPercent === 'number' ? inv.yieldPercent : 100));
    setInstitutionOrGoal(inv.institutionOrGoal);
    const matchingShortcut = INVESTMENT_SHORTCUTS.find(
      (s) => s.type === inv.type && s.yieldType === (inv.yieldType ?? 'cdi')
    );
    setSelectedShortcutId(matchingShortcut?.id ?? 'personalizado');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) {
      setFormError('Informe o valor que você guardou.');
      return;
    }
    const parsedPct = Number(yieldPercentStr.replace(',', '.'));
    const safePct = Number.isFinite(parsedPct) && parsedPct >= 0 ? parsedPct : 100;
    const cleanGoal = institutionOrGoal.trim() || typeName;

    const payload: Omit<Investment, 'id'> = {
      amount,
      date: date || todayIso,
      type: typeName,
      institutionOrGoal: cleanGoal,
      yieldType,
      yieldPercent: yieldType === 'poupanca' ? 100 : yieldType === 'nenhum' ? 0 : safePct,
    };

    if (editingItem) {
      onUpdateInvestment({ ...payload, id: editingItem.id });
      onNotify('Investimento atualizado!');
    } else {
      onAddInvestment(payload);
      onNotify('Novo aporte salvo com cálculo de rendimento!');
    }
    setIsModalOpen(false);
  };

  const handleSaveManualRates = (e: React.FormEvent) => {
    e.preventDefault();
    const cdi = Number(manualCdiInput.replace(',', '.'));
    const selic = Number(manualSelicInput.replace(',', '.'));
    if (!Number.isFinite(cdi) || cdi <= 0 || !Number.isFinite(selic) || selic <= 0) {
      onNotify('Informe valores válidos para CDI e Selic.');
      return;
    }
    onSetManualRates(cdi, selic);
    setShowManualRateEditor(false);
    onNotify('Taxas manuais aplicadas!');
  };

  const primaryChartColor = themeMeta.barGastoColor;

  return (
    <div className="space-y-5">
      {/* Topo: Seletor de Mês + Botão Novo Investimento */}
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

      {/* Selo de Taxas CDI / Selic no Topo */}
      <div className="bg-card border border-line rounded-2xl px-4 py-3 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
            <span className="inline-flex items-center gap-1.5 font-extrabold bg-accent-soft text-accent-soft-ink px-3 py-1 rounded-full">
              <TrendingUp className="w-3.5 h-3.5" />
              CDI atual: {formatRateLabel(rates.cdi)} a.a.
            </span>
            <span className="font-semibold text-ink-secondary">
              Selic: {formatRateLabel(rates.selic)} a.a.
            </span>
            <span className="text-xs text-ink-muted">
              •{' '}
              {rates.source === 'manual'
                ? 'Taxa manual'
                : formatUpdatedAtLabel(rates.updatedAt, todayIso)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isRefreshingRates}
              onClick={async () => {
                const res = await onRefreshRates();
                onNotify(res.message);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold bg-subtle hover:opacity-85 text-ink px-3 py-1.5 rounded-xl border border-line transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingRates ? 'animate-spin' : ''}`} />
              Atualizar taxas
            </button>

            <button
              type="button"
              onClick={() => {
                setManualCdiInput(String(rates.cdi).replace('.', ','));
                setManualSelicInput(String(rates.selic).replace('.', ','));
                setShowManualRateEditor((v) => !v);
              }}
              className="p-1.5 rounded-xl bg-subtle text-ink-muted hover:text-ink border border-line transition"
              title="Editar taxas manualmente"
              aria-label="Editar taxas manualmente"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showManualRateEditor && (
          <form
            onSubmit={handleSaveManualRates}
            className="flex flex-wrap items-end gap-3 pt-2 border-t border-line-subtle"
          >
            <div className="flex-1 min-w-[120px]">
              <label className="block text-[11px] font-bold text-ink-muted mb-1">
                CDI (% ao ano)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={manualCdiInput}
                onChange={(e) => setManualCdiInput(e.target.value)}
                className="w-full rounded-xl bg-subtle border border-line px-3 py-2 text-base font-bold text-ink focus:outline-none focus:border-accent"
              />
            </div>
            <div className="flex-1 min-w-[120px]">
              <label className="block text-[11px] font-bold text-ink-muted mb-1">
                Selic (% ao ano)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={manualSelicInput}
                onChange={(e) => setManualSelicInput(e.target.value)}
                className="w-full rounded-xl bg-subtle border border-line px-3 py-2 text-base font-bold text-ink focus:outline-none focus:border-accent"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-accent text-accent-fg text-xs font-bold hover:bg-accent-hover transition"
            >
              Salvar taxas
            </button>
          </form>
        )}
      </div>

      {/* Resumo Consolidado + Meta do Mês */}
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
              {formatCurrency(totals.netTotal)}
            </p>
            <p className="text-xs sm:text-sm opacity-90 mt-1">
              Já descontando a estimativa de Imposto de Renda
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/15 text-xs">
            <div>
              <span className="opacity-80 block">Total aplicado</span>
              <strong className="text-sm sm:text-base font-extrabold">
                {formatCurrency(totals.principal)}
              </strong>
            </div>
            <div>
              <span className="opacity-80 block">Rendimento até hoje</span>
              <strong className="text-sm sm:text-base font-extrabold text-emerald-300">
                +{formatCurrency(totals.netYield)}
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
                  ? 'Meta batida! Você guardou todo o valor planejado para este mês.'
                  : `Faltam ${formatCurrency(remainingForGoal)} para atingir sua meta deste mês.`}
            </p>
          </div>
        </div>
      </section>

      {/* NOVOS GRÁFICOS DE INVESTIMENTOS (Curva de Crescimento 12m + Comparativo vs Poupança) */}
      {allInvestments.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Gráfico 1: Curva de Crescimento nos próximos 12 meses (AreaChart com degradê) */}
          <div className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-col">
            <div className="mb-3">
              <h2 className="text-base sm:text-lg font-extrabold text-ink">
                Evolução do seu dinheiro em 12 meses
              </h2>
              <p className="text-xs sm:text-sm text-ink-muted">
                Veja a bola de neve dos juros trabalhando para você
              </p>
            </div>

            <div className="h-[235px] w-full flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={growthCurveData}
                  margin={{ top: 10, right: 10, left: -8, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="invGrowthGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={primaryChartColor} stopOpacity={0.36} />
                      <stop offset="95%" stopColor={primaryChartColor} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="4 4"
                    vertical={false}
                    stroke="var(--chart-grid)"
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--text-secondary)', fontSize: 12, fontWeight: 700 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    domain={['dataMin - 20', 'auto']}
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    tickFormatter={(v: number) => `R$ ${Math.round(v)}`}
                  />
                  <Tooltip content={<CustomGrowthTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="semJuros"
                    stroke="var(--text-muted)"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    fill="none"
                  />
                  <Area
                    type="monotone"
                    dataKey="comRendimento"
                    stroke={primaryChartColor}
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#invGrowthGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-5 pt-3 border-t border-line-subtle text-xs font-bold text-ink-secondary">
              <span className="inline-flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: primaryChartColor }}
                />
                Com rendimento líquido
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 border-t-2 border-dashed border-ink-muted" />
                Dinheiro parado
              </span>
            </div>
          </div>

          {/* Gráfico 2: Comparativo de Ganho em 1 Ano (Parado vs Poupança vs Seus Aportes) */}
          <div className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-col">
            <div className="mb-3">
              <h2 className="text-base sm:text-lg font-extrabold text-ink">
                Seus investimentos vs. Poupança
              </h2>
              <p className="text-xs sm:text-sm text-ink-muted">
                Quanto seu dinheiro rende de lucro líquido em 1 ano
              </p>
            </div>

            <div className="h-[215px] w-full flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={benchmarkData}
                  margin={{ top: 12, right: 12, left: -10, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="4 4"
                    vertical={false}
                    stroke="var(--chart-grid)"
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--text-secondary)', fontSize: 12, fontWeight: 700 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    tickFormatter={(v: number) => `+R$ ${Math.round(v)}`}
                  />
                  <Tooltip
                    content={<CustomBenchmarkTooltip />}
                    cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                  />
                  <Bar dataKey="ganho" radius={[10, 10, 4, 4]} maxBarSize={52}>
                    {benchmarkData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={
                          entry.kind === 'carteira'
                            ? '#10B981'
                            : entry.kind === 'poupanca'
                              ? themeMeta.barLimitColor
                              : 'var(--border-card)'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="pt-3 border-t border-line-subtle flex items-center justify-center">
              {extraOverPoupanca > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-500 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 rounded-full">
                  <Sparkles className="w-3.5 h-3.5" />
                  Você ganha +{formatCurrency(extraOverPoupanca)} a mais que na Poupança em 1 ano!
                </span>
              ) : (
                <span className="text-xs font-medium text-ink-muted">
                  Compare o ganho estimado em 12 meses
                </span>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Card de Projeção Interativa de Rendimento (1 mês | 6 meses | 1 ano) */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-ink">
                Simulador rápido de prazo
              </h2>
              <p className="text-xs text-ink-muted">
                Toque no período para ver o ganho líquido esperado
              </p>
            </div>
          </div>

          <div className="inline-flex items-center bg-subtle border border-line rounded-2xl p-1">
            {(Object.keys(PROJECTION_HORIZONS) as ProjectionHorizon[]).map((key) => {
              const active = horizon === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setHorizon(key)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                    active
                      ? 'bg-accent text-accent-fg shadow-sm'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {PROJECTION_HORIZONS[key].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-elevated border border-line-subtle p-4">
            <span className="text-xs font-semibold text-ink-muted block">
              Rendimento bruto em {PROJECTION_HORIZONS[horizon].label}
            </span>
            <p className="text-lg font-extrabold text-ink mt-1">
              +{formatCurrency(projection.projectedGrossYield)}
            </p>
            <span className="text-[11px] text-ink-muted">
              IR estimado: -{formatCurrency(projection.projectedIrTax)}
            </span>
          </div>

          <div className="rounded-2xl bg-elevated border border-line-subtle p-4">
            <span className="text-xs font-semibold text-ink-muted block">
              Ganho líquido no bolso
            </span>
            <p className="text-lg font-extrabold text-emerald-500 mt-1">
              +{formatCurrency(projection.projectedNetYield)}
            </p>
            <span className="text-[11px] text-ink-muted">Livre de Imposto de Renda</span>
          </div>

          <div className="rounded-2xl bg-accent-soft/60 border border-line p-4">
            <span className="text-xs font-bold text-accent-soft-ink block">
              Saldo líquido estimado ao final
            </span>
            <p className="text-xl font-extrabold text-ink mt-1">
              {formatCurrency(projection.projectedFutureNetBalance)}
            </p>
            <span className="text-[11px] text-ink-muted">
              Sem contar novos depósitos futuros
            </span>
          </div>
        </div>
      </section>

      {/* Gráfico 3 (Rosca Onde está guardado) + Gráfico 4 (Aplicado vs Lucro por Aporte) */}
      <section className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Gráfico de Rosca */}
        <div className="lg:col-span-2 bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-col">
          <div className="mb-2">
            <h2 className="text-base sm:text-lg font-extrabold text-ink">
              Onde seu dinheiro está guardado
            </h2>
            <p className="text-xs text-ink-muted">Fatia de cada aplicação no total</p>
          </div>

          {distributionData.length === 0 ? (
            <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-6">
              <div className="w-12 h-12 rounded-2xl bg-subtle text-ink-muted flex items-center justify-center mb-3">
                <PiggyBank className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-ink">Seu cofrinho ainda está vazio</p>
              <p className="text-xs text-ink-muted mt-1 mb-4">
                Comece guardando qualquer valor e acompanhe o rendimento!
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
                    Total líq.
                  </span>
                  <span className="text-base sm:text-lg font-extrabold text-ink">
                    {formatCurrency(totals.netTotal)}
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

        {/* Gráfico Empilhado Aplicado + Rendimento + Lista de Aportes */}
        <div className="lg:col-span-3 bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-col space-y-5">
          {perInvestmentBarData.length > 0 && (
            <div className="space-y-2 pb-4 border-b border-line-subtle">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-ink">
                    Quanto você colocou vs. Quanto já rendeu
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Cada barra mostra o valor investido + o lucro líquido ganho até hoje
                  </p>
                </div>
              </div>

              <div className="h-[175px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={perInvestmentBarData}
                    layout="vertical"
                    margin={{ top: 6, right: 16, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="4 4"
                      horizontal={false}
                      stroke="var(--chart-grid)"
                    />
                    <XAxis
                      type="number"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      tickFormatter={(v: number) => `R$ ${v}`}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={132}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: 'var(--text-secondary)', fontSize: 11, fontWeight: 700 }}
                    />
                    <Tooltip
                      formatter={(val: number, name: string) => [
                        formatCurrency(val),
                        name === 'Aplicado' ? 'Valor colocado' : 'Lucro líquido ganho',
                      ]}
                      cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                      contentStyle={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-card)',
                        borderRadius: '14px',
                        color: 'var(--text-primary)',
                        fontSize: '12px',
                        fontWeight: 700,
                      }}
                    />
                    <Bar
                      dataKey="Aplicado"
                      stackId="a"
                      fill={primaryChartColor}
                      radius={[4, 0, 0, 4]}
                      maxBarSize={22}
                    />
                    <Bar
                      dataKey="Rendimento"
                      stackId="a"
                      fill="#10B981"
                      radius={[0, 8, 8, 0]}
                      maxBarSize={22}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Lista de Aportes */}
          <div className="flex-1 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm sm:text-base font-extrabold text-ink">Histórico de aportes</h3>
              <span className="text-xs font-bold bg-subtle text-ink-secondary px-3 py-1 rounded-full">
                {allInvestments.length} {allInvestments.length === 1 ? 'aporte' : 'aportes'}
              </span>
            </div>

            {enrichedInvestments.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
                <Sparkles className="w-8 h-8 text-ink-muted mb-2" />
                <p className="text-sm font-semibold text-ink-secondary">
                  Nenhum aporte registrado ainda.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-line-subtle">
                {enrichedInvestments.map(({ inv, calc }) => {
                  const isConfirming = confirmDeleteId === inv.id;
                  return (
                    <div
                      key={inv.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-elevated/40 rounded-xl px-2 -mx-2 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                          <Landmark className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-ink truncate">
                            {inv.institutionOrGoal}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-[11px] font-bold bg-accent-soft text-accent-soft-ink px-2 py-0.5 rounded-lg">
                              {formatYieldBadge(inv)}
                            </span>
                            <span className="text-xs text-ink-muted">
                              {formatDateBR(inv.date)} • Aplicou {formatCurrency(inv.amount)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 shrink-0">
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
                            <div className="text-right mr-1">
                              <p className="text-sm sm:text-base font-extrabold text-ink">
                                {formatCurrency(calc.netTotal)}
                              </p>
                              {calc.netYield > 0 ? (
                                <p className="text-[11px] font-bold text-emerald-500">
                                  +{formatCurrency(calc.netYield)} líq.
                                </p>
                              ) : (
                                <p className="text-[11px] text-ink-muted">Recém aplicado</p>
                              )}
                            </div>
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
        </div>
      </section>

      {/* Nota transparente no rodapé */}
      <p className="text-xs text-ink-muted text-center px-2">
        Estimativa baseada nas taxas atuais; pode variar conforme mudanças do CDI e IOF em resgates
        com menos de 30 dias.
      </p>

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
                  Escolha onde guardou para calcular o rendimento sozinho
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

              {/* Atalhos inteligentes */}
              <div>
                <span className="block text-xs font-bold text-ink-secondary mb-1.5">
                  Tipo de investimento (atalhos rápidos)
                </span>
                <div className="flex flex-wrap gap-2">
                  {INVESTMENT_SHORTCUTS.map((sc) => {
                    const selected = selectedShortcutId === sc.id;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => applyShortcut(sc.id)}
                        className={`px-3 py-2 rounded-xl border-2 text-xs font-bold transition ${
                          selected
                            ? 'border-accent bg-accent-soft text-accent-soft-ink'
                            : 'border-line bg-card text-ink-secondary hover:bg-subtle'
                        }`}
                      >
                        {sc.chipLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Regra de rendimento e percentual editável */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="inv-yield-type"
                    className="block text-xs font-bold text-ink-secondary mb-1.5"
                  >
                    Rende por qual índice?
                  </label>
                  <select
                    id="inv-yield-type"
                    value={yieldType}
                    onChange={(e) => setYieldType(e.target.value as YieldType)}
                    className="w-full rounded-xl bg-subtle border border-line px-3 py-2.5 text-base font-bold text-ink focus:outline-none focus:border-accent"
                  >
                    <option value="cdi">% do CDI</option>
                    <option value="selic">% da Selic</option>
                    <option value="poupanca">Poupança</option>
                    <option value="prefixado">Prefixado (% a.a.)</option>
                    <option value="nenhum">Sem taxa fixa</option>
                  </select>
                </div>

                {yieldType !== 'poupanca' && yieldType !== 'nenhum' ? (
                  <div>
                    <label
                      htmlFor="inv-yield-pct"
                      className="block text-xs font-bold text-ink-secondary mb-1.5"
                    >
                      {yieldType === 'prefixado' ? 'Taxa anual (%)' : 'Percentual (%)'}
                    </label>
                    <div className="relative flex items-center rounded-xl bg-subtle border border-line focus-within:border-accent focus-within:bg-card px-3 py-2.5">
                      <input
                        id="inv-yield-pct"
                        type="text"
                        inputMode="decimal"
                        value={yieldPercentStr}
                        onChange={(e) => setYieldPercentStr(e.target.value)}
                        className="w-full bg-transparent text-base font-extrabold text-ink focus:outline-none"
                      />
                      <span className="text-xs font-bold text-ink-muted ml-1">
                        {yieldType === 'cdi'
                          ? '% CDI'
                          : yieldType === 'selic'
                            ? '% Selic'
                            : '% a.a.'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col justify-end">
                    <div className="rounded-xl bg-subtle border border-line px-3 py-2.5 text-xs font-semibold text-ink-muted">
                      {yieldType === 'poupanca'
                        ? 'Regra oficial (isenta de IR)'
                        : 'Sem cálculo de juros fixos'}
                    </div>
                  </div>
                )}
              </div>

              {/* Nome do banco/instituição ou objetivo */}
              <div>
                <label
                  htmlFor="inv-goal"
                  className="block text-xs font-bold text-ink-secondary mb-1.5"
                >
                  Onde está investindo? (banco ou objetivo)
                </label>
                <input
                  id="inv-goal"
                  type="text"
                  value={institutionOrGoal}
                  onChange={(e) => setInstitutionOrGoal(e.target.value)}
                  placeholder='Ex: "CDB Itaú - Reserva", "Caixinha Nubank"'
                  maxLength={60}
                  className="w-full rounded-xl bg-subtle border border-line px-3.5 py-2.5 text-base font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card transition"
                />
              </div>

              {/* Data */}
              <div>
                <label
                  htmlFor="inv-date"
                  className="block text-xs font-bold text-ink-secondary mb-1.5"
                >
                  Data da aplicação
                </label>
                <input
                  id="inv-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl bg-subtle border border-line px-3.5 py-2.5 text-base font-semibold text-ink focus:outline-none focus:border-accent focus:bg-card transition"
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
