import { ShoppingBag } from 'lucide-react';
import { useState } from 'react';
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
import { CATEGORIES, PAYMENT_METHODS, ThemeMeta } from '../../data/initialData';
import { CategoryKey, MonthPlan, PaymentMethod } from '../../types';
import { formatCurrency } from '../../utils/format';
import { CategoryIcon, PaymentIcon } from '../CategoryIcon';
import { ChartReveal } from '../motion/ChartReveal';
import { useAppMotion } from '../motion/useAppMotion';

interface DashboardChartsSectionProps {
  selectedMonth: string;
  spentByCategory: Record<CategoryKey, number>;
  spentByMethod: Record<PaymentMethod, number>;
  totalSpent: number;
  plan: MonthPlan;
  themeMeta: ThemeMeta;
  isDark: boolean;
  privacyMode: boolean;
  onOpenNewExpense: () => void;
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

export function DashboardChartsSection({
  selectedMonth,
  spentByCategory,
  spentByMethod,
  totalSpent,
  plan,
  themeMeta,
  isDark,
  privacyMode,
  onOpenNewExpense,
}: DashboardChartsSectionProps) {
  const { reducedMotion } = useAppMotion();
  const [activeSliceIndex, setActiveSliceIndex] = useState<number | null>(null);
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
    <>
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Gráfico de Rosca */}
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
              <p className="text-xs text-ink-muted mt-1 mb-4 max-w-xs">
                Anote seu primeiro gasto do mês para ver exatamente para onde o dinheiro está indo.
              </p>
              <button
                type="button"
                onClick={onOpenNewExpense}
                className="text-xs font-bold bg-accent text-accent-fg hover:bg-accent-hover px-4 py-2.5 rounded-xl transition"
              >
                Lançar primeiro gasto
              </button>
            </div>
          ) : (
            <>
              <ChartReveal minHeight={220}>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Já gasto
                  </span>
                  <span className="text-lg sm:text-xl font-extrabold text-ink tabular-nums">
                    {formatCurrency(totalSpent, privacyMode)}
                  </span>
                </div>

                <ResponsiveContainer width="100%" height="100%">
                  <PieChart key={selectedMonth}>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      startAngle={90}
                      endAngle={-270}
                      innerRadius={64}
                      outerRadius={90}
                      paddingAngle={5}
                      cornerRadius={8}
                      stroke="none"
                      isAnimationActive={!reducedMotion}
                      animationBegin={60}
                      animationDuration={750}
                      animationEasing="ease-out"
                      onMouseEnter={(_, idx) => setActiveSliceIndex(idx)}
                      onMouseLeave={() => setActiveSliceIndex(null)}
                    >
                      {donutData.map((entry, idx) => (
                        <Cell
                          key={entry.key}
                          fill={entry.color}
                          fillOpacity={
                            activeSliceIndex === null || activeSliceIndex === idx ? 1 : 0.55
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const item = payload[0].payload as DonutDatum;
                        return (
                          <div className="glass-tooltip rounded-2xl px-3.5 py-2.5 text-xs">
                            <div className="flex items-center gap-2 font-bold text-ink mb-0.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: item.color }}
                              />
                              <span>{item.name}</span>
                            </div>
                            <p className="font-extrabold text-sm text-ink tabular-nums">
                              {formatCurrency(item.value, privacyMode)}
                            </p>
                            <p className="text-ink-muted tabular-nums">
                              {item.pct}% dos gastos do mês
                            </p>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </ChartReveal>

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
                        <span className="font-bold text-ink">
                          {formatCurrency(val, privacyMode)}
                        </span>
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

          <ChartReveal minHeight={250} className="flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                key={selectedMonth}
                data={barData}
                margin={{ top: 14, right: 8, left: -8, bottom: 4 }}
                barGap={6}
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
                  tickFormatter={(v: number) => (privacyMode ? '•••' : `R$ ${v}`)}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as BarDatum;
                    const diff = row.Limite - row.Gasto;
                    return (
                      <div className="glass-tooltip rounded-2xl p-3.5 text-xs space-y-1.5 max-w-[230px]">
                        <p className="font-extrabold text-sm text-ink">{row.name}</p>
                        <div className="flex justify-between gap-4 text-ink-secondary tabular-nums">
                          <span>Limite do mês:</span>
                          <strong className="text-ink">
                            {formatCurrency(row.Limite, privacyMode)}
                          </strong>
                        </div>
                        <div className="flex justify-between gap-4 text-ink-secondary tabular-nums">
                          <span>Já comprometido:</span>
                          <strong className="text-ink">
                            {formatCurrency(row.Gasto, privacyMode)}
                          </strong>
                        </div>
                        <div className="pt-1 border-t border-line-subtle font-bold tabular-nums">
                          {diff >= 0 ? (
                            <span className="text-emerald-500">
                              Ainda sobram {formatCurrency(diff, privacyMode)} dentro do limite
                            </span>
                          ) : (
                            <span className="text-rose-500">
                              Passou {formatCurrency(Math.abs(diff), privacyMode)} do limite
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="Limite"
                  fill={themeMeta.barLimitColor}
                  radius={[8, 8, 4, 4]}
                  maxBarSize={32}
                  isAnimationActive={!reducedMotion}
                  animationBegin={60}
                  animationDuration={650}
                  animationEasing="ease-out"
                />
                <Bar
                  dataKey="Gasto"
                  fill={themeMeta.barGastoColor}
                  radius={[8, 8, 4, 4]}
                  maxBarSize={32}
                  isAnimationActive={!reducedMotion}
                  animationBegin={60}
                  animationDuration={650}
                  animationEasing="ease-out"
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartReveal>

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

      {/* Gráfico por Forma de Pagamento */}
      {totalSpent > 0 && (
        <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-ink">
              Como você pagou suas contas
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted">
              Divisão entre Pix, Débito, Crédito, Dinheiro e Boleto neste mês
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <ChartReveal minHeight={225}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  key={selectedMonth}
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
                    tickFormatter={(v: number) => (privacyMode ? '•••' : `R$ ${v}`)}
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
                    cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const row = payload[0].payload as (typeof paymentChartData)[number];
                      return (
                        <div className="glass-tooltip rounded-2xl px-3.5 py-2.5 text-xs space-y-0.5">
                          <div className="flex items-center gap-2 font-bold text-ink">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: row.color }}
                            />
                            <span>{row.method}</span>
                          </div>
                          <p className="font-extrabold text-sm text-ink tabular-nums">
                            {formatCurrency(row.valor, privacyMode)}
                          </p>
                          <p className="text-ink-muted tabular-nums">
                            {row.share}% dos gastos do mês
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="valor"
                    radius={[0, 8, 8, 0]}
                    maxBarSize={22}
                    isAnimationActive={!reducedMotion}
                    animationBegin={60}
                    animationDuration={650}
                    animationEasing="ease-out"
                  >
                    {paymentChartData.map((entry) => (
                      <Cell key={entry.method} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartReveal>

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
                    {formatCurrency(entry.valor, privacyMode)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
