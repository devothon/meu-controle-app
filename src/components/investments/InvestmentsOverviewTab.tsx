import { motion } from 'framer-motion';
import { Calculator, PiggyBank, Sparkles } from 'lucide-react';
import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Investment, RatesData } from '../../types';
import { formatCurrency, getTodayISO } from '../../utils/format';
import {
  buildBenchmarkComparison1Year,
  buildGrowthCurve12Months,
  GrowthCurvePoint,
  PROJECTION_HORIZONS,
  ProjectionHorizon,
  projectInvestmentsHorizon,
} from '../../utils/investmentMath';
import { playTap } from '../../utils/soundEngine';
import { InfoTip } from '../InfoTip';
import { AnimatedCurrency } from '../motion/AnimatedCurrency';
import { ChartReveal } from '../motion/ChartReveal';
import { SPRING_SNAPPY, useAppMotion } from '../motion/useAppMotion';
import { formatRatePercent } from './RatesHeaderBar';

interface InvestmentsOverviewTabProps {
  allInvestments: Investment[];
  rates: RatesData;
  primaryChartColor: string;
  privacyMode: boolean;
  onOpenNewModal: () => void;
}

export function InvestmentsOverviewTab({
  allInvestments,
  rates,
  primaryChartColor,
  privacyMode,
  onOpenNewModal,
}: InvestmentsOverviewTabProps) {
  const { reducedMotion } = useAppMotion();
  const [horizon, setHorizon] = useState<ProjectionHorizon>('1y');
  const todayIso = getTodayISO();

  const projection = projectInvestmentsHorizon(allInvestments, rates, horizon, todayIso);
  const growthCurveData = buildGrowthCurve12Months(allInvestments, rates, todayIso);
  const benchmark1Y = buildBenchmarkComparison1Year(allInvestments, rates, todayIso);

  const poupGain1Y = benchmark1Y.find((b) => b.kind === 'poupanca')?.ganho ?? 0;
  const cartGain1Y = benchmark1Y.find((b) => b.kind === 'carteira')?.ganho ?? 0;
  const extraOverPoupanca = Math.max(0, cartGain1Y - poupGain1Y);

  return (
    <div className="space-y-4">
      {/* Simulador interativo de prazo (1 mês | 6 meses | 1 ano) */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-ink">
                Quanto seu dinheiro pode render
              </h2>
              <p className="text-xs text-ink-muted">
                Simulação mantendo o valor atual com CDI de {formatRatePercent(rates.cdi)}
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
                  onClick={() => {
                    playTap();
                    setHorizon(key);
                  }}
                  className={`relative px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                    active
                      ? 'text-accent-fg'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="investments-horizon-pill"
                      transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                      className="absolute inset-0 rounded-xl bg-accent shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{PROJECTION_HORIZONS[key].label}</span>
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
            <p className="text-lg font-extrabold text-ink mt-1 tabular-nums">
              <AnimatedCurrency
                value={projection.projectedGrossYield}
                privacyMode={privacyMode}
                prefix="+"
              />
            </p>
            <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted mt-0.5 tabular-nums">
              <span>
                IR estimado: -{formatCurrency(projection.projectedIrTax, privacyMode)}
              </span>
              <InfoTip
                title="Imposto de Renda nos investimentos"
                text="O imposto (IR) incide só sobre o lucro, nunca sobre o valor que você guardou — e quanto mais tempo fica aplicado, menor a alíquota."
              />
            </span>
          </div>

          <div className="rounded-2xl bg-elevated border border-line-subtle p-4">
            <span className="text-xs font-semibold text-ink-muted block">
              Ganho líquido no bolso
            </span>
            <p className="text-lg font-extrabold text-emerald-500 mt-1 tabular-nums">
              <AnimatedCurrency
                value={projection.projectedNetYield}
                privacyMode={privacyMode}
                prefix="+"
              />
            </p>
            <span className="text-[11px] text-ink-muted">Livre de Imposto de Renda</span>
          </div>

          <div className="rounded-2xl bg-accent-soft/60 border border-line p-4">
            <span className="text-xs font-bold text-accent-soft-ink block">
              Saldo líquido estimado ao final
            </span>
            <p className="text-xl font-extrabold text-ink mt-1 tabular-nums">
              <AnimatedCurrency
                value={projection.projectedFutureNetBalance}
                privacyMode={privacyMode}
              />
            </p>
            <span className="text-[11px] text-ink-muted">
              Sem contar novos depósitos futuros
            </span>
          </div>
        </div>
      </section>

      {/* 1 Gráfico Principal Limpo: Evolução em 12 meses vs. Poupança */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-ink">
              Evolução em 12 meses vs. Poupança
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted">
              Comparação direta do seu dinheiro rendendo contra a Poupança e parado na conta
            </p>
          </div>

          {extraOverPoupanca > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-500 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 rounded-full">
              <Sparkles className="w-3.5 h-3.5" />
              +{formatCurrency(extraOverPoupanca, privacyMode)} acima da Poupança em 1 ano
            </span>
          )}
        </div>

        {allInvestments.length === 0 ? (
          <div className="min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-8">
            <div className="w-12 h-12 rounded-2xl bg-subtle text-ink-muted flex items-center justify-center mb-3">
              <PiggyBank className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-ink">Nenhum aporte cadastrado ainda</p>
            <p className="text-xs text-ink-muted mt-1 mb-4 max-w-xs">
              O aplicativo calcula o rendimento do CDI automaticamente assim que você registrar um valor guardado.
            </p>
            <button
              type="button"
              onClick={onOpenNewModal}
              className="text-xs font-bold bg-accent text-accent-fg hover:bg-accent-hover px-4 py-2.5 rounded-xl transition"
            >
              Registrar primeiro aporte
            </button>
          </div>
        ) : (
          <>
            <ChartReveal minHeight={250}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  key={horizon}
                  data={growthCurveData}
                  margin={{ top: 10, right: 18, left: -8, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="overviewGrowthGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={primaryChartColor} stopOpacity={0.34} />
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
                    domain={['dataMin - 15', 'auto']}
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    tickFormatter={(v: number) =>
                      privacyMode ? '•••' : `R$ ${Math.round(v)}`
                    }
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as GrowthCurvePoint;
                      return (
                        <div className="glass-tooltip rounded-2xl p-3.5 text-xs space-y-1.5 min-w-[215px]">
                          <p className="font-extrabold text-sm text-ink">
                            {pt.label === 'Hoje' ? 'Saldo hoje' : `Em ${pt.label}`}
                          </p>
                          <div className="flex justify-between gap-4 text-ink-secondary tabular-nums">
                            <span>Seus aportes:</span>
                            <strong className="text-ink">
                              {formatCurrency(pt.comRendimento, privacyMode)}
                            </strong>
                          </div>
                          <div className="flex justify-between gap-4 text-ink-secondary tabular-nums">
                            <span>Na Poupança:</span>
                            <strong className="text-ink-secondary">
                              {formatCurrency(pt.naPoupanca, privacyMode)}
                            </strong>
                          </div>
                          <div className="flex justify-between gap-4 text-ink-muted tabular-nums">
                            <span>Parado na conta:</span>
                            <span>{formatCurrency(pt.semJuros, privacyMode)}</span>
                          </div>
                          {pt.ganhoLiquido > 0 && (
                            <div className="pt-1 border-t border-line-subtle font-bold text-emerald-500 tabular-nums">
                              +{formatCurrency(pt.ganhoLiquido, privacyMode)} de ganho líquido
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="semJuros"
                    stroke="var(--text-muted)"
                    strokeWidth={1.5}
                    strokeDasharray="5 5"
                    fill="none"
                    isAnimationActive={!reducedMotion}
                    animationBegin={60}
                    animationDuration={650}
                    animationEasing="ease-out"
                  />
                  <Area
                    type="monotone"
                    dataKey="naPoupanca"
                    stroke="#10B981"
                    strokeWidth={2}
                    strokeDasharray="3 3"
                    fill="none"
                    isAnimationActive={!reducedMotion}
                    animationBegin={60}
                    animationDuration={650}
                    animationEasing="ease-out"
                  />
                  <Area
                    type="monotone"
                    dataKey="comRendimento"
                    stroke={primaryChartColor}
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#overviewGrowthGrad)"
                    isAnimationActive={!reducedMotion}
                    animationBegin={60}
                    animationDuration={650}
                    animationEasing="ease-out"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartReveal>

            <div className="flex flex-wrap items-center justify-center gap-5 pt-3 border-t border-line-subtle text-xs font-bold text-ink-secondary">
              <span className="inline-flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: primaryChartColor }}
                />
                Seus investimentos (líquido)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 border-t-2 border-dashed border-emerald-500" />
                Na Poupança
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 border-t-2 border-dashed border-ink-muted" />
                Parado sem juros
              </span>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
