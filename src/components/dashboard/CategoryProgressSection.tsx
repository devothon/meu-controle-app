import { CATEGORIES } from '../../data/initialData';
import { CategoryKey, MonthPlan, TrafficStatus } from '../../types';
import { formatCurrency, getTrafficStatus } from '../../utils/format';
import { CategoryIcon } from '../CategoryIcon';
import { AnimatedCurrency } from '../motion/AnimatedCurrency';
import { GpuProgressBar } from '../motion/MotionCard';

interface CategoryProgressSectionProps {
  spentByCategory: Record<CategoryKey, number>;
  plan: MonthPlan; // Já resolvido em Reais (R$)
  rawPlan?: MonthPlan; // Mantém % configurada caso budgetMode === 'percent'
  isDark: boolean;
  privacyMode: boolean;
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

export function CategoryProgressSection({
  spentByCategory,
  plan,
  rawPlan,
  isDark,
  privacyMode,
}: CategoryProgressSectionProps) {
  const isPercentMode = rawPlan?.budgetMode === 'percent';

  return (
    <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
      <div>
        <h2 className="text-base sm:text-lg font-extrabold text-ink tracking-tight">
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
          const configuredPct = isPercentMode ? rawPlan?.limits[cat.key] || 0 : null;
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
                    <CategoryIcon category={cat.key} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm sm:text-base font-bold text-ink">
                        {cat.label}
                      </p>
                      {configuredPct !== null && (
                        <span className="text-[10px] font-bold bg-subtle text-ink-muted px-2 py-0.5 rounded-full">
                          {configuredPct}% das entradas
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted tabular-nums">
                      <strong className="text-ink-secondary">
                        <AnimatedCurrency value={spent} privacyMode={privacyMode} />
                      </strong>{' '}
                      de {formatCurrency(limit, privacyMode)}
                    </p>
                  </div>
                </div>

                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full border shrink-0 tabular-nums ${sem.badge}`}
                >
                  {remaining >= 0
                    ? `Faltam ${formatCurrency(remaining, privacyMode)}`
                    : `Passou ${formatCurrency(Math.abs(remaining), privacyMode)}`}
                </span>
              </div>

              <GpuProgressBar
                percentage={barWidth}
                heightClassName="h-3"
                barClassName={sem.bar}
              />

              <div className="flex justify-between text-[11px] font-semibold text-ink-muted tabular-nums">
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
  );
}
