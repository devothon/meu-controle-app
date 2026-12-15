import { AlertTriangle, CalendarCheck2, CheckCircle2, Gauge } from 'lucide-react';
import { MonthForecastResult } from '../utils/financialInsights';
import { InfoTip } from './InfoTip';
import { AnimatedCurrency } from './motion/AnimatedCurrency';
import { GpuProgressBar } from './motion/MotionCard';

interface MonthForecastCardProps {
  forecast: MonthForecastResult;
  disponivel: number;
  diasRestantes: number;
  privacyMode: boolean;
}

export function MonthForecastCard({
  forecast,
  disponivel,
  diasRestantes,
  privacyMode,
}: MonthForecastCardProps) {
  if (forecast.status === 'insufficient_data') {
    return null;
  }

  const isLiveForecast =
    forecast.status === 'on_track' ||
    forecast.status === 'tight' ||
    forecast.status === 'over_pace';

  const isNegativeEnd = forecast.projectedEndBalance < 0;
  const absProjected = Math.abs(forecast.projectedEndBalance);

  const badgeConfig = (() => {
    switch (forecast.status) {
      case 'on_track':
        return {
          label: 'No ritmo',
          className: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25',
          Icon: CheckCircle2,
        };
      case 'tight':
        return {
          label: 'Atenção no ritmo',
          className: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
          Icon: AlertTriangle,
        };
      case 'over_pace':
        return {
          label: 'Atenção no ritmo',
          className: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
          Icon: AlertTriangle,
        };
      case 'closed':
        return {
          label: 'Mês fechado',
          className: 'bg-subtle text-ink-secondary border-line',
          Icon: CalendarCheck2,
        };
      case 'planned':
      default:
        return {
          label: 'Mês planejado',
          className: 'bg-accent-soft text-accent-soft-ink border-line',
          Icon: CalendarCheck2,
        };
    }
  })();

  const BadgeIcon = badgeConfig.Icon;

  const paceBarPct = (() => {
    if (!isLiveForecast) return 0;
    if (forecast.idealDailyPace <= 0) {
      return forecast.dailyPace > 0 ? 100 : 0;
    }
    return Math.min(Math.round((forecast.dailyPace / forecast.idealDailyPace) * 100), 100);
  })();

  const paceBarColor =
    forecast.status === 'on_track'
      ? 'bg-emerald-500'
      : forecast.status === 'tight'
        ? 'bg-amber-500'
        : 'bg-rose-500';

  return (
    <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
            <Gauge className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-ink leading-snug">
              Projeção de fim de mês
            </h2>
            <InfoTip
              title="Como essa projeção funciona?"
              text="Calcula como seu mês tende a fechar se você mantiver seu ritmo médio diário de gastos livres até o último dia."
            />
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border shrink-0 ${badgeConfig.className}`}
        >
          <BadgeIcon className="w-3.5 h-3.5" />
          {badgeConfig.label}
        </span>
      </div>

      {/* Frase principal acionável */}
      <p className="text-sm sm:text-base font-medium text-ink leading-snug tabular-nums">
        {forecast.status === 'on_track' && (
          <>
            Neste ritmo, você fecha o mês com{' '}
            <strong className="font-extrabold text-emerald-500 whitespace-nowrap">
              <AnimatedCurrency value={absProjected} privacyMode={privacyMode} prefix="+" />
            </strong>{' '}
            livres.
          </>
        )}

        {forecast.status === 'tight' && (
          <>
            Neste ritmo, você fecha o mês com{' '}
            <strong className="font-extrabold text-amber-500 whitespace-nowrap">
              <AnimatedCurrency value={absProjected} privacyMode={privacyMode} prefix="+" />
            </strong>{' '}
            livres — margem curta, vale manter a atenção.
          </>
        )}

        {forecast.status === 'over_pace' && (
          <>
            Neste ritmo, o mês pode fechar em{' '}
            <strong className="font-extrabold text-rose-500 whitespace-nowrap">
              <AnimatedCurrency value={absProjected} privacyMode={privacyMode} prefix="-" />
            </strong>
            .{' '}
            {disponivel > 0 && diasRestantes > 0 && forecast.suggestedDailyTrim > 0 ? (
              <>
                Reduzir{' '}
                <strong className="font-extrabold text-ink whitespace-nowrap">
                  <AnimatedCurrency value={forecast.suggestedDailyTrim} privacyMode={privacyMode} />
                  /dia
                </strong>{' '}
                já coloca tudo no azul.
              </>
            ) : (
              'Evitar novos gastos livres ajuda a segurar a diferença até virar o mês.'
            )}
          </>
        )}

        {forecast.status === 'closed' && (
          <>
            {isNegativeEnd ? (
              <>
                Este mês fechou em{' '}
                <strong className="font-extrabold text-rose-500 whitespace-nowrap">
                  <AnimatedCurrency value={absProjected} privacyMode={privacyMode} prefix="-" />
                </strong>{' '}
                além do valor livre planejado.
              </>
            ) : (
              <>
                Este mês fechou com{' '}
                <strong className="font-extrabold text-emerald-500 whitespace-nowrap">
                  <AnimatedCurrency value={absProjected} privacyMode={privacyMode} prefix="+" />
                </strong>{' '}
                livres após todas as contas e reservas.
              </>
            )}
          </>
        )}

        {forecast.status === 'planned' && (
          <>
            {isNegativeEnd ? (
              <>
                Os compromissos já lançados para este mês superam as entradas em{' '}
                <strong className="font-extrabold text-rose-500 whitespace-nowrap">
                  <AnimatedCurrency value={absProjected} privacyMode={privacyMode} prefix="-" />
                </strong>
                .
              </>
            ) : (
              <>
                Com as entradas e contas já previstas, este mês começa com{' '}
                <strong className="font-extrabold text-emerald-500 whitespace-nowrap">
                  <AnimatedCurrency value={absProjected} privacyMode={privacyMode} prefix="+" />
                </strong>{' '}
                livres.
              </>
            )}
          </>
        )}
      </p>

      {/* Comparativo visual compacto (ritmo atual vs ideal) */}
      {isLiveForecast && (
        <div className="space-y-2.5 pt-1">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-elevated border border-line-subtle px-3.5 py-2.5">
              <span className="block text-[11px] font-semibold text-ink-muted">
                Seu ritmo atual
              </span>
              <span className="block text-sm sm:text-base font-extrabold text-ink mt-0.5 tabular-nums">
                <AnimatedCurrency value={forecast.dailyPace} privacyMode={privacyMode} />
                <span className="text-xs font-semibold text-ink-muted">/dia</span>
              </span>
            </div>

            <div className="rounded-2xl bg-elevated border border-line-subtle px-3.5 py-2.5">
              <span className="block text-[11px] font-semibold text-ink-muted">Ritmo ideal</span>
              <span className="block text-sm sm:text-base font-extrabold text-ink mt-0.5 tabular-nums">
                <AnimatedCurrency value={forecast.idealDailyPace} privacyMode={privacyMode} />
                <span className="text-xs font-semibold text-ink-muted">/dia</span>
              </span>
            </div>
          </div>

          <GpuProgressBar
            percentage={paceBarPct}
            heightClassName="h-2"
            barClassName={paceBarColor}
          />
        </div>
      )}
    </section>
  );
}
