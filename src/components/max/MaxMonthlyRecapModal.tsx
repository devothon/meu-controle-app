import { AnimatePresence, motion, PanInfo } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Flag,
  Flame,
  Gauge,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ThemeKey } from '../../types';
import { triggerCelebration } from '../../utils/celebration';
import { formatCurrency } from '../../utils/format';
import {
  markMonthlyRecapSeen,
  MonthlyRecapData,
  RecapBadgeId,
} from '../../utils/monthlyRecap';
import { playMaxPodium, playTap } from '../../utils/soundEngine';
import { CategoryIcon } from '../CategoryIcon';
import { AnimatedCurrency } from '../motion/AnimatedCurrency';
import { registerOpenModal } from '../motion/BottomSheetModal';
import { GpuProgressBar } from '../motion/MotionCard';
import { EASE_OUT_FAST, useAppMotion } from '../motion/useAppMotion';
import { MaxAvatar } from './MaxAvatar';
import { WatchlistIcon } from './WatchlistModal';

interface MaxMonthlyRecapModalProps {
  isOpen: boolean;
  recap: MonthlyRecapData | null;
  theme: ThemeKey;
  privacyMode: boolean;
  onClose: () => void;
}

const TOTAL_SLIDES = 4;

function renderBadgeIcon(id: RecapBadgeId) {
  switch (id) {
    case 'podio_cdi':
      return <Trophy className="w-4 h-4 text-amber-500 shrink-0" />;
    case 'box_em_dia':
      return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />;
    case 'saldo_azul':
      return <ShieldCheck className="w-4 h-4 text-accent-soft-ink shrink-0" />;
    case 'viloes_controle':
      return <Target className="w-4 h-4 text-emerald-500 shrink-0" />;
    case 'firme_no_box':
      return <Snowflake className="w-4 h-4 text-sky-400 shrink-0" />;
    case 'volta_rapida':
    default:
      return <Zap className="w-4 h-4 text-sky-500 shrink-0" />;
  }
}

export function MaxMonthlyRecapModal({
  isOpen,
  recap,
  theme,
  privacyMode,
  onClose,
}: MaxMonthlyRecapModalProps) {
  const { reducedMotion, tapScale } = useAppMotion();
  const [slide, setSlide] = useState(0);
  const [direction, setDirection] = useState(1);

  useEffect(() => {
    if (!isOpen) return;
    setSlide(0);
    setDirection(1);
    return registerOpenModal();
  }, [isOpen]);

  const handleCloseOnly = useCallback(() => {
    playTap();
    onClose();
  }, [onClose]);

  const handleFinish = useCallback(() => {
    if (recap) {
      markMonthlyRecapSeen(recap.monthKey);
      if (recap.raceGrade === 'P1 • Pódio') {
        triggerCelebration(theme, { silent: true });
        playMaxPodium();
      } else if (recap.mood === 'celebrating') {
        triggerCelebration(theme);
      } else {
        playTap();
      }
    } else {
      playTap();
    }
    onClose();
  }, [recap, theme, onClose]);

  const goToSlide = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0 || nextIndex >= TOTAL_SLIDES || nextIndex === slide) return;
      if (nextIndex === TOTAL_SLIDES - 1 && recap?.raceGrade === 'P1 • Pódio') {
        triggerCelebration(theme, { silent: true });
        playMaxPodium();
      } else {
        playTap();
      }
      setDirection(nextIndex > slide ? 1 : -1);
      setSlide(nextIndex);
    },
    [slide, recap, theme]
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseOnly();
      } else if (e.key === 'ArrowRight') {
        if (slide < TOTAL_SLIDES - 1) {
          goToSlide(slide + 1);
        } else {
          handleFinish();
        }
      } else if (e.key === 'ArrowLeft') {
        if (slide > 0) {
          goToSlide(slide - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, slide, goToSlide, handleCloseOnly, handleFinish]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -45 || info.velocity.x < -300) {
      if (slide < TOTAL_SLIDES - 1) {
        goToSlide(slide + 1);
      }
    } else if (info.offset.x > 45 || info.velocity.x > 300) {
      if (slide > 0) {
        goToSlide(slide - 1);
      }
    }
  };

  const slideVariants = {
    enter: (dir: number) =>
      reducedMotion ? { opacity: 1 } : { opacity: 0, x: dir > 0 ? 28 : -28 },
    center: { opacity: 1, x: 0 },
    exit: (dir: number) =>
      reducedMotion ? { opacity: 0 } : { opacity: 0, x: dir > 0 ? -28 : 28 },
  };

  const isPositiveBalance = (recap?.saldoFinal ?? 0) >= 0;
  const absBalance = Math.abs(recap?.saldoFinal ?? 0);

  const gradeBadgeClass =
    recap?.mood === 'celebrating'
      ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
      : recap?.mood === 'pitstop'
        ? 'bg-amber-500/15 text-amber-500 border-amber-500/30'
        : 'bg-accent-soft text-accent-soft-ink border-line';

  return (
    <AnimatePresence>
      {isOpen && recap && (
        <motion.div
          key="recap-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4 pt-safe pb-safe"
          onClick={handleCloseOnly}
        >
        <motion.div
          key="recap-card"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
          transition={reducedMotion ? { duration: 0 } : EASE_OUT_FAST}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[390px] bg-card border border-line rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Topo do Story: 4 barras de progresso clicáveis + título do mês + fechar (>=44px) */}
          <div className="px-4 pt-4 pb-2.5 space-y-2.5 border-b border-line-subtle shrink-0">
            <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Cartões da retrospectiva">
              {[0, 1, 2, 3].map((idx) => {
                const active = idx === slide;
                const filled = idx <= slide;
                return (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Cartão ${idx + 1} de ${TOTAL_SLIDES}`}
                    onClick={() => goToSlide(idx)}
                    className="py-3.5 min-h-[36px] group focus:outline-none"
                  >
                    <span
                      className={`block h-1.5 rounded-full transition-all ${
                        filled ? 'bg-accent' : 'bg-subtle group-hover:bg-line'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-accent-soft-ink">
                  {recap.isPreview ? 'Prévia do mês atual' : 'Retrospectiva do Max'}
                </p>
                <p className="text-xs font-bold text-ink-secondary">
                  {recap.monthLabel} • {slide + 1}/{TOTAL_SLIDES}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCloseOnly}
                className="w-11 h-11 rounded-2xl bg-subtle text-ink-muted hover:text-ink flex items-center justify-center transition shrink-0"
                aria-label="Fechar retrospectiva"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Conteúdo deslizável dos 3 Cartões */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden px-5 py-4">
            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={slide}
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={reducedMotion ? { duration: 0 } : { duration: 0.22 }}
                drag={reducedMotion ? false : 'x'}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.22}
                onDragEnd={handleDragEnd}
                className="space-y-4"
              >
                {slide === 0 && (
                  <div className="space-y-4 text-center">
                    <div className="flex justify-center">
                      <MaxAvatar mood={privacyMode ? 'privacy' : 'hero'} size="lg" />
                    </div>

                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                        <Flag className="w-3.5 h-3.5 text-accent-soft-ink" />
                        Largada e Ritmo
                      </span>
                      <h2 className="text-lg font-extrabold text-ink leading-snug">
                        {isPositiveBalance
                          ? recap.isPreview
                            ? 'Saldo parcial até agora'
                            : 'Você fechou o mês no azul!'
                          : 'Os gastos passaram das entradas'}
                      </h2>
                      <p
                        className={`text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums whitespace-nowrap ${
                          isPositiveBalance ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        <AnimatedCurrency
                          value={absBalance}
                          privacyMode={privacyMode}
                          prefix={isPositiveBalance ? '+' : '-'}
                        />
                      </p>
                      {recap.totalEntradas > 0 && recap.taxaEconomia > 0 && (
                        <p className="text-xs font-semibold text-ink-secondary">
                          Taxa de economia: <strong>{recap.taxaEconomia}%</strong> das entradas
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-left">
                      <div className="rounded-2xl bg-elevated border border-line-subtle p-3.5">
                        <span className="text-[11px] font-bold text-ink-muted block">
                          Entradas
                        </span>
                        <span className="text-base font-extrabold text-emerald-500 tabular-nums whitespace-nowrap block mt-0.5">
                          <AnimatedCurrency
                            value={recap.totalEntradas}
                            privacyMode={privacyMode}
                          />
                        </span>
                      </div>

                      <div className="rounded-2xl bg-elevated border border-line-subtle p-3.5">
                        <span className="text-[11px] font-bold text-ink-muted block">
                          Gastos
                        </span>
                        <span className="text-base font-extrabold text-ink tabular-nums whitespace-nowrap block mt-0.5">
                          <AnimatedCurrency
                            value={recap.totalGastos}
                            privacyMode={privacyMode}
                          />
                        </span>
                      </div>
                    </div>

                    {recap.comparativoMesAnterior !== null && (
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-subtle border border-line px-3 py-1.5 text-xs font-bold text-ink-secondary">
                        {recap.comparativoMesAnterior <= 0 ? (
                          <TrendingDown className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <TrendingUp className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        )}
                        <span>
                          {recap.comparativoMesAnterior < 0
                            ? `${Math.abs(recap.comparativoMesAnterior)}% menos gastos que no mês anterior`
                            : recap.comparativoMesAnterior > 0
                              ? `${recap.comparativoMesAnterior}% acima dos gastos do mês anterior`
                              : 'Mesmo volume de gastos do mês anterior'}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {slide === 1 && (
                  <div className="space-y-4">
                    <div className="flex flex-col items-center text-center space-y-1">
                      <MaxAvatar mood={privacyMode ? 'privacy' : 'pitstop'} size="lg" />
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                        Mapa da Pista
                      </span>
                      <h2 className="text-lg font-extrabold text-ink leading-snug">
                        Para onde o dinheiro foi em {recap.monthOnlyName}
                      </h2>
                    </div>

                    <div className="space-y-2.5">
                      {recap.maiorCategoria && (
                        <div className="rounded-2xl bg-elevated border border-line-subtle p-3.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
                              <CategoryIcon
                                category={recap.maiorCategoria.key}
                                className="w-4 h-4"
                              />
                            </div>
                            <div className="min-w-0">
                              <span className="text-[11px] font-bold text-ink-muted block">
                                Maior categoria
                              </span>
                              <span className="text-sm font-extrabold text-ink leading-snug block">
                                {recap.maiorCategoria.name}
                              </span>
                            </div>
                          </div>

                          <div className="text-right tabular-nums shrink-0">
                            <span className="text-sm font-extrabold text-ink block whitespace-nowrap">
                              {formatCurrency(recap.maiorCategoria.amount, privacyMode)}
                            </span>
                            <span className="text-[11px] font-bold text-ink-muted">
                              {recap.maiorCategoria.percent}% do total
                            </span>
                          </div>
                        </div>
                      )}

                      {recap.categoriaDestaque && (
                        <div className="rounded-2xl bg-elevated border border-line-subtle p-3.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                              <CategoryIcon
                                category={recap.categoriaDestaque.key}
                                className="w-4 h-4"
                              />
                            </div>
                            <div className="min-w-0">
                              <span className="text-[11px] font-bold text-ink-muted block">
                                Categoria mais controlada
                              </span>
                              <span className="text-sm font-extrabold text-ink leading-snug block">
                                {recap.categoriaDestaque.name}
                              </span>
                            </div>
                          </div>

                          <div className="text-right tabular-nums shrink-0">
                            <span className="text-sm font-extrabold text-emerald-500 block whitespace-nowrap">
                              {formatCurrency(recap.categoriaDestaque.spent, privacyMode)}
                            </span>
                            <span className="text-[11px] font-bold text-ink-muted">
                              {recap.categoriaDestaque.limit > 0
                                ? `${recap.categoriaDestaque.usagePercent}% do teto`
                                : 'Menor gasto'}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Bloco de Investimentos no mês */}
                      <div className="rounded-2xl bg-accent-soft/60 border border-line p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                          <span className="font-extrabold text-ink">
                            Guardado / Investido
                          </span>
                          <span className="font-extrabold text-accent-soft-ink whitespace-nowrap">
                            <AnimatedCurrency
                              value={recap.totalInvestido}
                              privacyMode={privacyMode}
                            />
                            {recap.metaInvestimento > 0 &&
                              ` de ${formatCurrency(recap.metaInvestimento, privacyMode)}`}
                          </span>
                        </div>
                        <GpuProgressBar
                          percentage={recap.investimentoPercent}
                          heightClassName="h-2"
                          barClassName={
                            recap.bateuMetaInvestimento ? 'bg-emerald-500' : 'bg-accent'
                          }
                        />
                        <p className="text-[11px] font-semibold text-ink-secondary tabular-nums">
                          {recap.metaInvestimento > 0
                            ? `${recap.investimentoPercent}% da meta mensal de investimento`
                            : recap.totalInvestido > 0
                              ? 'Você já guardou dinheiro neste mês!'
                              : 'Sem aportes registrados neste mês'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {slide === 2 && (
                  <div className="space-y-4">
                    <div className="flex flex-col items-center text-center space-y-1">
                      <MaxAvatar mood={privacyMode ? 'privacy' : 'hero'} size="lg" />
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                        <Gauge className="w-3.5 h-3.5 text-accent-soft-ink" />
                        Telemetria e Vilões
                      </span>
                      <h2 className="text-lg font-extrabold text-ink leading-snug">
                        Com o que você mais gastou em {recap.monthOnlyName}
                      </h2>
                    </div>

                    {/* Fala resumida do Max (protegida no Modo Privacidade) */}
                    {recap.topHabits.length > 0 ? (
                      <div className="rounded-2xl bg-accent-soft/60 border border-line p-3.5 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-accent-soft-ink">
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          <span>Análise do Max</span>
                        </div>
                        <p className="text-xs font-medium text-ink leading-relaxed">
                          Seu maior gasto foi{' '}
                          <strong className="font-extrabold">
                            {recap.topHabits[0].emoji} {recap.topHabits[0].label}
                          </strong>{' '}
                          (
                          <strong className="font-extrabold tabular-nums">
                            <AnimatedCurrency
                              value={recap.topHabits[0].totalSpent}
                              privacyMode={privacyMode}
                            />
                          </strong>{' '}
                          em {recap.topHabits[0].count}x)
                          {recap.topHabits.length >= 3 ? (
                            <>
                              , seguido por{' '}
                              <strong className="font-bold">{recap.topHabits[1].shortLabel}</strong>{' '}
                              e{' '}
                              <strong className="font-bold">{recap.topHabits[2].shortLabel}</strong>.
                            </>
                          ) : recap.topHabits.length === 2 ? (
                            <>
                              , seguido por{' '}
                              <strong className="font-bold">{recap.topHabits[1].shortLabel}</strong>.
                            </>
                          ) : (
                            '.'
                          )}
                        </p>
                      </div>
                    ) : recap.watchlistHighlight ? (
                      <div className="rounded-2xl bg-elevated border border-line-subtle p-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              recap.watchlistHighlight.status === 'exceeded'
                                ? 'bg-rose-500/15 text-rose-500'
                                : recap.watchlistHighlight.status === 'warning'
                                  ? 'bg-amber-500/15 text-amber-500'
                                  : 'bg-accent-soft text-accent-soft-ink'
                            }`}
                          >
                            <Flame className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-[11px] font-bold text-ink-muted block">
                              {recap.watchlistHighlight.isAutoDetected
                                ? 'Hábito mais repetido'
                                : 'Vilão do mês (Radar)'}
                            </span>
                            <span className="text-sm font-extrabold text-ink leading-snug block break-words">
                              {recap.watchlistHighlight.label}
                            </span>
                            <span className="text-[11px] font-semibold text-ink-secondary tabular-nums">
                              {recap.watchlistHighlight.count}x no mês
                            </span>
                          </div>
                        </div>

                        <div className="text-right tabular-nums shrink-0">
                          <span className="text-sm font-extrabold text-ink block whitespace-nowrap">
                            <AnimatedCurrency
                              value={recap.watchlistHighlight.totalSpent}
                              privacyMode={privacyMode}
                            />
                          </span>
                          {recap.watchlistHighlight.monthlyLimit && (
                            <span className="text-[11px] font-bold text-ink-muted">
                              {recap.watchlistHighlight.percentOfLimit ?? 0}% do teto
                            </span>
                          )}
                        </div>
                      </div>
                    ) : null}

                    {/* Pódio de Hábitos (Top 3) */}
                    {recap.topHabits.length > 0 && (
                      <div className="space-y-2">
                        <span className="block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                          Pódio de Hábitos (Top {recap.topHabits.length})
                        </span>
                        <div className="space-y-2">
                          {recap.topHabits.map((habit, index) => (
                            <div
                              key={habit.id}
                              className="rounded-2xl bg-elevated border border-line-subtle px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div className="w-8 h-8 rounded-xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
                                  <WatchlistIcon icon={habit.icon} className="w-4 h-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-extrabold text-ink leading-snug break-words">
                                    {index + 1}º {habit.emoji} {habit.shortLabel}
                                  </p>
                                  <p className="text-[11px] font-semibold text-ink-muted tabular-nums">
                                    {habit.count}x no mês • {habit.sharePercent}% dos gastos
                                  </p>
                                </div>
                              </div>
                              <span className="text-xs sm:text-sm font-extrabold text-ink tabular-nums whitespace-nowrap shrink-0">
                                <AnimatedCurrency
                                  value={habit.totalSpent}
                                  privacyMode={privacyMode}
                                />
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5 text-left">
                      <div className="rounded-2xl bg-elevated border border-line-subtle p-3.5">
                        <span className="text-[11px] font-bold text-ink-muted block">
                          Pé no Acelerador
                        </span>
                        <span className="text-sm font-extrabold text-ink block mt-0.5 leading-snug">
                          {recap.busiestWeekday
                            ? `${recap.busiestWeekday.label} • ${recap.busiestWeekday.percent}%`
                            : 'Sem gastos'}
                        </span>
                        <span className="text-[11px] text-ink-muted block mt-0.5">
                          Dia mais caro da semana
                        </span>
                      </div>

                      <div className="rounded-2xl bg-elevated border border-line-subtle p-3.5">
                        <span className="text-[11px] font-bold text-ink-muted block">
                          Dias no Box
                        </span>
                        <span className="text-sm font-extrabold text-emerald-500 block mt-0.5 tabular-nums leading-snug">
                          {recap.zeroSpendStreak}{' '}
                          {recap.zeroSpendStreak === 1 ? 'dia' : 'dias'}
                        </span>
                        <span className="text-[11px] text-ink-muted block mt-0.5">
                          Seguidos sem gastar
                        </span>
                      </div>
                    </div>

                    {recap.biggestExpense && (
                      <div className="rounded-2xl bg-subtle border border-line px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums">
                        <span className="text-ink-muted font-semibold min-w-0 truncate">
                          Pico de velocidade:{' '}
                          <strong className="text-ink">{recap.biggestExpense.description}</strong>
                        </span>
                        <strong className="text-ink font-extrabold shrink-0 whitespace-nowrap">
                          <AnimatedCurrency
                            value={recap.biggestExpense.amount}
                            privacyMode={privacyMode}
                          />
                        </strong>
                      </div>
                    )}
                  </div>
                )}

                {slide === 3 && (
                  <div className="space-y-4 text-center">
                    <div className="flex flex-col items-center space-y-2">
                      <MaxAvatar
                        mood={privacyMode ? 'privacy' : recap.mood}
                        size="lg"
                      />
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3.5 py-1 rounded-full border ${gradeBadgeClass}`}
                        >
                          <Award className="w-3.5 h-3.5" />
                          {recap.raceGrade}
                        </span>
                        {recap.raceGrade === 'P1 • Pódio' && (
                          <motion.button
                            type="button"
                            whileTap={tapScale}
                            onClick={() => playMaxPodium()}
                            aria-label="Reproduzir som de pódio do Max"
                            title="Testar som de pódio"
                            className="inline-flex items-center gap-1 text-xs font-extrabold px-3 py-1.5 min-h-[36px] rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 transition"
                          >
                            <span aria-hidden="true">🔊</span>
                            <span>Ouvir</span>
                          </motion.button>
                        )}
                      </div>
                      <h2 className="text-lg font-extrabold text-ink leading-snug">
                        Bandeirada Final de {recap.monthOnlyName}
                      </h2>
                      <p className="text-xs sm:text-sm font-medium text-ink-secondary leading-relaxed">
                        {recap.verdictMessage}
                      </p>
                    </div>

                    <div className="space-y-2 text-left">
                      <span className="block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                        Conquistas desbloqueadas
                      </span>
                      {recap.badges.length === 0 ? (
                        <div className="rounded-2xl bg-elevated border border-line-subtle p-3.5 text-xs font-medium text-ink-secondary">
                          Cada registro ajuda o Max a mapear sua pista — o próximo mês já começa
                          com uma nova volta!
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {recap.badges.map((badge) => (
                            <div
                              key={badge.id}
                              className="rounded-2xl bg-elevated border border-line-subtle px-3.5 py-2.5 flex items-center gap-2.5"
                            >
                              {renderBadgeIcon(badge.id)}
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-ink leading-snug">
                                  {badge.label}
                                </p>
                                <p className="text-[11px] text-ink-muted leading-snug">
                                  {badge.description}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Rodapé de Navegação */}
          <div className="px-4 py-3.5 border-t border-line-subtle bg-elevated/40 flex items-center justify-between gap-2 shrink-0">
            {slide > 0 ? (
              <motion.button
                type="button"
                whileTap={tapScale}
                onClick={() => goToSlide(slide - 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-subtle border border-line text-xs font-bold text-ink-secondary hover:text-ink transition"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar
              </motion.button>
            ) : (
              <span className="text-[11px] font-semibold text-ink-muted px-1">
                Deslize ou toque
              </span>
            )}

            {slide < TOTAL_SLIDES - 1 ? (
              <motion.button
                type="button"
                whileTap={tapScale}
                onClick={() => goToSlide(slide + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-accent hover:bg-accent-hover text-accent-fg text-xs font-extrabold shadow-sm transition ml-auto"
              >
                <span>Próximo</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            ) : (
              <motion.button
                type="button"
                whileTap={tapScale}
                onClick={handleFinish}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition ml-auto"
              >
                <span>Bora para o próximo mês!</span>
                <Flag className="w-3.5 h-3.5" />
              </motion.button>
            )}
          </div>
        </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
