import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  Repeat,
} from 'lucide-react';
import { useState } from 'react';
import { SubscriptionsRadarResult } from '../utils/financialInsights';
import { formatCurrency } from '../utils/format';
import { playTap } from '../utils/soundEngine';
import { CategoryIcon } from './CategoryIcon';
import { InfoTip } from './InfoTip';
import { EASE_OUT_FAST, useAppMotion } from './motion/useAppMotion';

interface SubscriptionsRadarCardProps {
  radar: SubscriptionsRadarResult;
  isCurrentMonth: boolean;
  privacyMode: boolean;
  onPayPending: (pendingTransactionId: string) => void;
  onGoToRecurringSettings: () => void;
}

export function SubscriptionsRadarCard({
  radar,
  isCurrentMonth,
  privacyMode,
  onPayPending,
  onGoToRecurringSettings,
}: SubscriptionsRadarCardProps) {
  const { reducedMotion, tapScale } = useAppMotion();
  const [isExpanded, setIsExpanded] = useState(false);

  if (radar.items.length === 0) {
    return (
      <section className="bg-card rounded-3xl px-4 py-4 border border-line shadow-sm flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start sm:items-center gap-2.5 w-full sm:w-auto sm:min-w-0 sm:flex-1">
          <div className="w-8 h-8 rounded-xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
            <Repeat className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-xs sm:text-sm font-extrabold text-ink leading-snug">
                Radar de Assinaturas e Contas Fixas
              </h2>
              <InfoTip
                title="Peso no mês e no ano"
                text="Mostra quanto suas contas recorrentes pesam no mês e no ano inteiro, e avisa antes do vencimento."
              />
            </div>
            <p className="text-[11px] text-ink-muted leading-snug mt-0.5">
              Cadastre suas assinaturas e contas mensais para acompanhar vencimentos e custo anual.
            </p>
          </div>
        </div>

        <motion.button
          type="button"
          whileTap={tapScale}
          onClick={() => {
            playTap();
            onGoToRecurringSettings();
          }}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 bg-accent-soft text-accent-soft-ink hover:opacity-85 border border-line text-xs font-extrabold px-3.5 py-2.5 rounded-xl transition shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Cadastrar primeira conta fixa
        </motion.button>
      </section>
    );
  }

  const urgentCount = radar.dueSoonCount + radar.overdueCount;

  return (
    <section className="bg-card rounded-3xl border border-line shadow-sm overflow-hidden">
      {/* Cabeçalho compacto sem botões aninhados (InfoTip fora do botão de expandir) */}
      <div className="px-4 py-3.5 sm:px-5 flex items-start sm:items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
            <Repeat className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-xs sm:text-sm font-extrabold text-ink leading-snug">
                Radar de Assinaturas e Contas Fixas
              </h2>
              <InfoTip
                title="Peso no mês e no ano"
                text="Mostra quanto suas contas recorrentes pesam no mês e no ano inteiro, e avisa antes do vencimento."
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-xs tabular-nums">
              <span className="font-extrabold text-ink">
                {formatCurrency(radar.totalMonthly, privacyMode)}/mês
              </span>
              <span className="text-ink-muted">•</span>
              <span className="font-semibold text-ink-secondary">
                {formatCurrency(radar.totalAnnual, privacyMode)}/ano
              </span>

              {radar.overdueCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-rose-500/15 text-rose-500 border border-rose-500/25 px-2 py-0.5 rounded-full">
                  {radar.overdueCount === 1
                    ? '1 atrasada'
                    : `${radar.overdueCount} atrasadas`}
                </span>
              )}

              {radar.dueSoonCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/25 px-2 py-0.5 rounded-full">
                  <CalendarClock className="w-3 h-3" />
                  {radar.dueSoonCount === 1
                    ? '1 vence em breve'
                    : `${radar.dueSoonCount} vencem em breve`}
                </span>
              )}
            </div>
          </div>
        </div>

        <motion.button
          type="button"
          whileTap={tapScale}
          onClick={() => {
            playTap();
            setIsExpanded((prev) => !prev);
          }}
          aria-expanded={isExpanded}
          aria-label={
            isExpanded
              ? 'Recolher radar de assinaturas'
              : 'Expandir radar de assinaturas'
          }
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-subtle hover:opacity-85 text-xs font-bold text-ink-secondary shrink-0 transition"
        >
          <span className="hidden sm:inline">
            {isExpanded
              ? 'Recolher'
              : urgentCount > 0
                ? 'Ver alertas'
                : `Ver (${radar.items.length})`}
          </span>
          {isExpanded ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </motion.button>
      </div>

      {/* Lista expandida */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            key="radar-body"
            initial={reducedMotion ? false : { opacity: 0, height: 0 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={reducedMotion ? { duration: 0 } : EASE_OUT_FAST}
            className="overflow-hidden border-t border-line-subtle"
          >
            <div className="px-4 sm:px-5 divide-y divide-line-subtle">
              {radar.items.map((item) => {
                const statusBadge = (() => {
                  if (item.status === 'paid') {
                    return {
                      label: 'Paga',
                      className: 'bg-emerald-500/15 text-emerald-500',
                    };
                  }
                  if (item.status === 'overdue') {
                    return {
                      label: 'Atrasada',
                      className: 'bg-rose-500/15 text-rose-500',
                    };
                  }
                  if (item.status === 'due_soon') {
                    const label =
                      item.daysUntilDue === 0
                        ? 'Vence hoje'
                        : item.daysUntilDue === 1
                          ? 'Vence em 1 dia'
                          : `Vence em ${item.daysUntilDue} dias`;
                    return {
                      label,
                      className: 'bg-amber-500/15 text-amber-500',
                    };
                  }
                  return {
                    label: isCurrentMonth ? 'A pagar' : 'Prevista',
                    className: 'bg-subtle text-ink-secondary',
                  };
                })();

                return (
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
                        <CategoryIcon category={item.category} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-ink leading-snug break-words">
                            {item.description}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${statusBadge.className}`}
                          >
                            {item.status === 'paid' && <CheckCircle2 className="w-2.5 h-2.5" />}
                            {statusBadge.label}
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted mt-0.5">
                          Todo dia {item.dayOfMonth}
                          {item.isEstimated ? ' • Valor aproximado' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 pl-11 sm:pl-0 shrink-0">
                      <div className="text-left sm:text-right tabular-nums">
                        <p className="text-sm font-extrabold text-ink">
                          {item.isEstimated ? '~' : ''}
                          {formatCurrency(item.monthlyAmount, privacyMode)}
                          <span className="text-[11px] font-semibold text-ink-muted">/mês</span>
                        </p>
                        <p className="text-[11px] font-semibold text-ink-muted">
                          {formatCurrency(item.annualCost, privacyMode)}/ano
                        </p>
                      </div>

                      {item.status !== 'paid' && item.pendingTransactionId && (
                        <motion.button
                          type="button"
                          whileTap={tapScale}
                          onClick={() => {
                            playTap();
                            onPayPending(item.pendingTransactionId!);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 min-h-[36px] rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 border border-emerald-500/30 text-xs font-extrabold transition shrink-0"
                        >
                          Pagar
                        </motion.button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-4 py-3 sm:px-5 bg-elevated/50 border-t border-line-subtle flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink-muted tabular-nums">
                {radar.paidCount} de {radar.items.length}{' '}
                {radar.items.length === 1 ? 'paga' : 'pagas'} no mês
              </span>
              <button
                type="button"
                onClick={() => {
                  playTap();
                  onGoToRecurringSettings();
                }}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-accent-soft-ink hover:underline"
              >
                <span>Gerenciar contas mensais</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
