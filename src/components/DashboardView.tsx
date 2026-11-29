import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  PiggyBank,
  ShoppingBag,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import {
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
import { CATEGORIES, PAYMENT_METHODS, THEME_MAP } from '../data/initialData';
import {
  CategoryKey,
  Expense,
  Investment,
  MonthPlan,
  PaymentMethod,
  ThemeKey,
  TrafficStatus,
} from '../types';
import { formatCurrency, getTrafficStatus } from '../utils/format';
import { CategoryIcon, PaymentIcon } from './CategoryIcon';
import { MonthSelector } from './MonthSelector';
import { ThemeQuickPicker } from './ThemeQuickPicker';

interface DashboardViewProps {
  theme: ThemeKey;
  onChangeTheme: (theme: ThemeKey) => void;
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  plan: MonthPlan;
  expenses: Expense[];
  monthInvestments: Investment[];
  onOpenNewExpense: () => void;
  onGoToInvestments: () => void;
}

interface BarDatum {
  key: CategoryKey;
  name: string;
  Limite: number;
  Gasto: number;
}

interface DonutDatum {
  key: CategoryKey;
  name: string;
  value: number;
  pct: number;
  color: string;
}

function getSemaphoreClasses(status: TrafficStatus, isDark: boolean) {
  if (status === 'green') {
    return {
      bar: 'bg-emerald-500',
      badge: isDark
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (status === 'yellow') {
    return {
      bar: 'bg-amber-500',
      badge: isDark
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  return {
    bar: 'bg-rose-500',
    badge: isDark
      ? 'bg-rose-500/20 text-rose-300 border-rose-500/35'
      : 'bg-rose-50 text-rose-700 border-rose-200',
  };
}

function CustomDonutTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: DonutDatum }>;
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
      <p className="text-ink-muted">{item.pct}% dos gastos do mês</p>
    </div>
  );
}

function CustomBarTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: BarDatum }>;
}) {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0].payload;
  const diff = row.Limite - row.Gasto;

  return (
    <div className="bg-card border border-line rounded-2xl p-3.5 shadow-lg text-xs space-y-1.5 max-w-[230px]">
      <p className="font-extrabold text-sm text-ink">{row.name}</p>
      <div className="flex justify-between gap-4 text-ink-secondary">
        <span>Limite do mês:</span>
        <strong className="text-ink">{formatCurrency(row.Limite)}</strong>
      </div>
      <div className="flex justify-between gap-4 text-ink-secondary">
        <span>Já comprometido:</span>
        <strong className="text-ink">{formatCurrency(row.Gasto)}</strong>
      </div>
      <div className="pt-1 border-t border-line-subtle font-bold">
        {diff >= 0 ? (
          <span className="text-emerald-600">
            Ainda sobram {formatCurrency(diff)} dentro do limite
          </span>
        ) : (
          <span className="text-rose-500">
            Passou {formatCurrency(Math.abs(diff))} do limite planejado
          </span>
        )}
      </div>
    </div>
  );
}

export function DashboardView({
  theme,
  onChangeTheme,
  selectedMonth,
  onChangeMonth,
  plan,
  expenses,
  monthInvestments,
  onOpenNewExpense,
  onGoToInvestments,
}: DashboardViewProps) {
  const themeMeta = THEME_MAP[theme];
  const isDark = theme === 'pb';

  const spentByCategory: Record<CategoryKey, number> = {
    fixas: 0,
    rotina: 0,
    lazer: 0,
  };
  const spentByMethod: Record<PaymentMethod, number> = {
    Pix: 0,
    Débito: 0,
    Dinheiro: 0,
    Boleto: 0,
  };
  let pendingTotal = 0;

  for (const item of expenses) {
    spentByCategory[item.category] += item.amount;
    if (spentByMethod[item.paymentMethod] !== undefined) {
      spentByMethod[item.paymentMethod] += item.amount;
    }
    if (item.status === 'pendente') {
      pendingTotal += item.amount;
    }
  }

  // Soma tanto 'pago' quanto 'pendente' para reservar dinheiro das contas que ainda vão vencer
  const totalSpent = spentByCategory.fixas + spentByCategory.rotina + spentByCategory.lazer;
  const investedInMonth = monthInvestments.reduce((acc, inv) => acc + inv.amount, 0);

  const spendableBudget = Math.max(plan.salary - (plan.investmentGoal || 0), 0);
  const available = plan.salary - (plan.investmentGoal || 0) - totalSpent;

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
  if (plan.salary <= 0 && totalSpent === 0) {
    friendlyStatus = 'Vá em Ajustes para informar seu salário e ver quanto pode gastar no mês.';
  } else if (available < 0) {
    friendlyStatus = `Atenção: você passou ${formatCurrency(Math.abs(available))} do valor livre deste mês.`;
  } else if (overallStatus === 'yellow') {
    friendlyStatus = 'Cuidado: você já usou mais de 80% do valor livre do mês. Vá com calma!';
  }

  const donutData: DonutDatum[] = CATEGORIES.map((cat) => {
    const val = Number(spentByCategory[cat.key].toFixed(2));
    const pct = totalSpent > 0 ? Math.round((val / totalSpent) * 100) : 0;
    return {
      key: cat.key,
      name: cat.shortLabel,
      value: val,
      pct,
      color: themeMeta.categoryColors[cat.key],
    };
  }).filter((d) => d.value > 0);

  const barData: BarDatum[] = CATEGORIES.map((cat) => ({
    key: cat.key,
    name: cat.shortLabel,
    Limite: Number((plan.limits[cat.key] || 0).toFixed(2)),
    Gasto: Number(spentByCategory[cat.key].toFixed(2)),
  }));

  const paymentChartData = PAYMENT_METHODS.map((method, idx) => {
    const val = Number((spentByMethod[method] || 0).toFixed(2));
    const share = totalSpent > 0 ? Math.round((val / totalSpent) * 100) : 0;
    return {
      method,
      valor: val,
      share,
      color: themeMeta.investmentPalette[idx % themeMeta.investmentPalette.length],
    };
  });

  return (
    <div className="space-y-5">
      {/* Topo: Seletor de Mês + Seletor Rápido de Tema */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthSelector selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} />
        <ThemeQuickPicker theme={theme} onChangeTheme={onChangeTheme} />
      </div>

      {/* Card Principal (Hero) estilizado com a cor do tema */}
      <section className="hero-themed rounded-3xl p-5 sm:p-7 shadow-lg border border-line/30 relative overflow-hidden transition-all">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="text-sm sm:text-base font-semibold opacity-90">
            Disponível para gastar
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

        <div className="flex flex-wrap items-baseline justify-between gap-2 my-1.5">
          <div className="text-3xl sm:text-5xl font-extrabold tracking-tight">
            {formatCurrency(available)}
          </div>

          {pendingTotal > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/15 backdrop-blur-sm px-3 py-1.5 rounded-xl">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              Inclui {formatCurrency(pendingTotal)} ainda a pagar
            </span>
          )}
        </div>

        {/* Barra de progresso geral do mês */}
        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold opacity-90">
            <span>Uso do dinheiro livre no mês</span>
            <span>{monthProgressPct}% usado</span>
          </div>
          <div
            className="w-full h-2.5 rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--hero-track)' }}
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                overallStatus === 'red'
                  ? 'bg-rose-400'
                  : overallStatus === 'yellow'
                    ? 'bg-amber-300'
                    : 'bg-white'
              }`}
              style={{ width: `${monthProgressPct}%` }}
            />
          </div>
        </div>

        <p className="text-sm sm:text-base font-medium mt-3.5 opacity-95 leading-snug">
          {friendlyStatus}
        </p>
      </section>

      {/* 3 Cards Compactos */}
      <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="bg-card rounded-2xl p-3.5 sm:p-4 border border-line shadow-sm">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <span className="text-xs font-semibold text-ink-muted truncate">Salário</span>
          </div>
          <p className="text-sm sm:text-lg font-extrabold text-ink truncate">
            {formatCurrency(plan.salary)}
          </p>
        </div>

        <div className="bg-card rounded-2xl p-3.5 sm:p-4 border border-line shadow-sm">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
            <span className="text-xs font-semibold text-ink-muted truncate">Já gasto</span>
          </div>
          <p className="text-sm sm:text-lg font-extrabold text-ink truncate">
            {formatCurrency(totalSpent)}
          </p>
          {pendingTotal > 0 && (
            <p className="text-[11px] font-semibold text-amber-500 truncate mt-0.5">
              {formatCurrency(pendingTotal)} a pagar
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
            {formatCurrency(investedInMonth)}
          </p>
        </button>
      </section>

      {/* Barras de Progresso por Categoria */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-ink">
            Quanto ainda posso gastar em cada parte
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted">
            Verde está tranquilo, amarelo pede atenção e vermelho avisa que passou
          </p>
        </div>

        <div className="space-y-3.5">
          {CATEGORIES.map((cat) => {
            const spent = spentByCategory[cat.key];
            const limit = plan.limits[cat.key] || 0;
            const remaining = limit - spent;
            const pct = limit > 0 ? Math.round((spent / limit) * 100) : spent > 0 ? 100 : 0;
            const barWidth = Math.min(Math.max(pct, 0), 100);
            const status = getTrafficStatus(spent, limit);
            const sem = getSemaphoreClasses(status, isDark);

            return (
              <div
                key={cat.key}
                className="rounded-2xl border border-line-subtle bg-elevated p-4 space-y-2.5 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
                      <CategoryIcon category={cat.key} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-bold text-ink truncate">
                        {cat.label}
                      </p>
                      <p className="text-xs text-ink-muted">
                        <strong className="text-ink-secondary">{formatCurrency(spent)}</strong> de{' '}
                        {formatCurrency(limit)}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full border shrink-0 ${sem.badge}`}
                  >
                    {remaining >= 0
                      ? `Faltam ${formatCurrency(remaining)}`
                      : `Passou ${formatCurrency(Math.abs(remaining))}`}
                  </span>
                </div>

                <div className="w-full h-3 bg-subtle rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${sem.bar}`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>

                <div className="flex justify-between text-[11px] font-semibold text-ink-muted">
                  <span>
                    {status === 'green' && 'Tranquilo, dentro do planejado'}
                    {status === 'yellow' && 'Atenção: perto do limite mensal'}
                    {status === 'red' && 'Passou do limite definido'}
                  </span>
                  <span>{pct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2 Gráficos Aprimorados (Recharts) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Gráfico de Rosca Aprimorado */}
        <div className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-col">
          <div className="mb-2">
            <h2 className="text-base sm:text-lg font-extrabold text-ink">
              Para onde foi seu dinheiro
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted">
              Participação de cada área nos gastos deste mês
            </p>
          </div>

          {totalSpent <= 0 ? (
            <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center text-center px-4 py-6">
              <div className="w-12 h-12 rounded-2xl bg-subtle text-ink-muted flex items-center justify-center mb-3">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-ink">Nenhum gasto anotado neste mês</p>
              <p className="text-xs text-ink-muted mt-1 mb-4">
                Assim que você registrar uma compra, o gráfico aparece aqui.
              </p>
              <button
                type="button"
                onClick={onOpenNewExpense}
                className="text-xs font-bold bg-accent text-accent-fg hover:bg-accent-hover px-4 py-2.5 rounded-xl transition"
              >
                + Anotar primeiro gasto
              </button>
            </div>
          ) : (
            <>
              <div className="relative h-[220px] w-full">
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Já gasto
                  </span>
                  <span className="text-lg sm:text-xl font-extrabold text-ink">
                    {formatCurrency(totalSpent)}
                  </span>
                </div>

                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={64}
                      outerRadius={90}
                      paddingAngle={5}
                      cornerRadius={8}
                      stroke="none"
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomDonutTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2 pt-3 border-t border-line-subtle">
                {CATEGORIES.map((cat) => {
                  const val = spentByCategory[cat.key];
                  const share = totalSpent > 0 ? Math.round((val / totalSpent) * 100) : 0;
                  const color = themeMeta.categoryColors[cat.key];
                  return (
                    <div
                      key={cat.key}
                      className="flex items-center justify-between text-xs sm:text-sm py-1"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <CategoryIcon category={cat.key} className="w-4 h-4 text-ink-muted shrink-0" />
                        <span className="font-semibold text-ink truncate">{cat.shortLabel}</span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-bold text-ink">{formatCurrency(val)}</span>
                        <span className="text-xs font-bold bg-subtle text-ink-secondary px-2 py-0.5 rounded-lg min-w-[44px] text-center">
                          {share}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Gráfico de Barras Comparativo: Limite vs. Gasto */}
        <div className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-col">
          <div className="mb-2">
            <h2 className="text-base sm:text-lg font-extrabold text-ink">Limite vs. Gasto</h2>
            <p className="text-xs sm:text-sm text-ink-muted">
              Toque nas barras para ver quanto sobrou ou passou em cada área
            </p>
          </div>

          <div className="h-[250px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 14, right: 8, left: -8, bottom: 4 }} barGap={6}>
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
                  tickFormatter={(v: number) => `R$ ${v}`}
                />
                <Tooltip
                  content={<CustomBarTooltip />}
                  cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                />
                <Bar
                  dataKey="Limite"
                  fill={themeMeta.barLimitColor}
                  radius={[8, 8, 4, 4]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="Gasto"
                  fill={themeMeta.barGastoColor}
                  radius={[8, 8, 4, 4]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center justify-center gap-6 pt-3 border-t border-line-subtle text-xs font-bold text-ink-secondary">
            <span className="inline-flex items-center gap-2">
              <span
                className="w-3 h-3 rounded"
                style={{ backgroundColor: themeMeta.barLimitColor }}
              />
              Limite planejado
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                className="w-3 h-3 rounded"
                style={{ backgroundColor: themeMeta.barGastoColor }}
              />
              Já comprometido
            </span>
          </div>
        </div>
      </section>

      {/* Gráfico Visual por Forma de Pagamento (Pix, Débito, Dinheiro, Boleto) */}
      {totalSpent > 0 && (
        <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-ink">
              Como você pagou suas contas
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted">
              Divisão entre Pix, Débito, Dinheiro e Boleto neste mês
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={paymentChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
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
                    dataKey="method"
                    width={72}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--text-secondary)', fontSize: 12, fontWeight: 700 }}
                  />
                  <Tooltip
                    formatter={(val: number) => [formatCurrency(val), 'Total no mês']}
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
                  <Bar dataKey="valor" radius={[0, 8, 8, 0]} maxBarSize={22}>
                    {paymentChartData.map((entry) => (
                      <Cell key={entry.method} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {paymentChartData.map((entry) => (
                <div
                  key={entry.method}
                  className="rounded-2xl bg-elevated border border-line-subtle p-3.5 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-secondary">
                      <PaymentIcon method={entry.method} className="w-4 h-4 text-accent-soft-ink" />
                      {entry.method}
                    </span>
                    <span className="text-[11px] font-bold bg-subtle text-ink-muted px-2 py-0.5 rounded-md">
                      {entry.share}%
                    </span>
                  </div>
                  <p className="text-sm sm:text-base font-extrabold text-ink">
                    {formatCurrency(entry.valor)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
