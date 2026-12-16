import { AnimatePresence, motion } from 'framer-motion';
import {
  Brain,
  ChevronDown,
  Pencil,
  Pin,
  Plus,
  Radar,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Expense } from '../../types';
import { formatDateBR } from '../../utils/format';
import { normalizeMerchantText, useMaxBrain } from '../../utils/smartMerchantClassifier';
import { playSuccess, playTap, playUndo } from '../../utils/soundEngine';
import {
  analyzeMonthlySpendingIntelligence,
  evaluateWatchlist,
  isIgnoredInternalExpense,
  NewWatchlistInput,
  useWatchlist,
  WATCHLIST_PRESETS,
  WatchlistItem,
  WatchlistPreset,
} from '../../utils/watchlist';
import { InfoTip } from '../InfoTip';
import { AnimatedCurrency } from '../motion/AnimatedCurrency';
import { GpuProgressBar } from '../motion/MotionCard';
import { useAppMotion } from '../motion/useAppMotion';
import { MaxMood } from './maxBrain';
import { MaxAvatar } from './MaxAvatar';
import { WatchlistIcon, WatchlistModal } from './WatchlistModal';

interface MaxWatchlistCardProps {
  expensesOfMonth: Expense[];
  prevMonthExpenses?: Expense[];
  privacyMode: boolean;
  maxEnabled?: boolean;
  onNotify?: (msg: string, onUndo?: () => void) => void;
}

type CardViewMode = 'radars' | 'auto_map';

interface ExpandableHabitView {
  key: string;
  targetId: string;
  label: string;
  shortLabel: string;
  avgTicket: number;
  prevMonthTotal: number;
  deltaPercent: number | null;
  matchedExpenses: Expense[];
}

export function MaxWatchlistCard({
  expensesOfMonth,
  prevMonthExpenses = [],
  privacyMode,
  maxEnabled = true,
  onNotify,
}: MaxWatchlistCardProps) {
  const { tapScale, reducedMotion } = useAppMotion();
  const { items, addItem, updateItem, deleteItem } = useWatchlist();
  const { memory, teachMerchant, rejectMerchant } = useMaxBrain();

  const [viewMode, setViewMode] = useState<CardViewMode>(() =>
    items.length > 0 ? 'radars' : 'auto_map'
  );
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [teachingForKey, setTeachingForKey] = useState<string | null>(null);
  const [teachQuery, setTeachQuery] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WatchlistItem | null>(null);
  const [modalDraft, setModalDraft] = useState<NewWatchlistInput | null>(null);

  const evaluated = useMemo(
    () => evaluateWatchlist(items, expensesOfMonth, prevMonthExpenses, memory),
    [items, expensesOfMonth, prevMonthExpenses, memory]
  );

  const intelligence = useMemo(
    () =>
      analyzeMonthlySpendingIntelligence(
        expensesOfMonth,
        prevMonthExpenses,
        items,
        memory,
        privacyMode
      ),
    [expensesOfMonth, prevMonthExpenses, items, memory, privacyMode]
  );

  const validMonthExpenses = useMemo(
    () =>
      expensesOfMonth
        .filter((e) => !isIgnoredInternalExpense(e))
        .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.amount - a.amount)),
    [expensesOfMonth]
  );

  const featuredQuickPresets = useMemo(
    () => WATCHLIST_PRESETS.filter((p) => p.featuredInQuickChips),
    []
  );

  const maxStatusSummary = useMemo((): { mood: MaxMood; message: string } => {
    if (privacyMode) {
      return {
        mood: 'privacy',
        message: 'Viseira fechada: seus hábitos e valores estão protegidos.',
      };
    }

    const exceeded = evaluated.find((e) => e.status === 'exceeded');
    if (exceeded) {
      return {
        mood: 'pitstop',
        message: `Bandeira amarela em ${exceeded.item.label}: passou do combinado este mês.`,
      };
    }

    const warning = evaluated.find((e) => e.status === 'warning');
    if (warning) {
      return {
        mood: 'pitstop',
        message: `Olho no retrovisor: ${warning.item.label} já passou de 75% do teto.`,
      };
    }

    if (intelligence.topHabit) {
      return {
        mood: 'calm',
        message: 'Mapeamento automático ativo: toque em qualquer hábito para treinar ou ajustar.',
      };
    }

    return {
      mood: 'calm',
      message: 'Escolha os gastos que mais escapam no dia a dia para eu vigiar na pista.',
    };
  }, [privacyMode, evaluated, intelligence.topHabit]);

  const handleQuickAddPreset = (preset: WatchlistPreset) => {
    const alreadyExists = items.some(
      (it) =>
        it.domainId === preset.domainId ||
        it.label.trim().toLowerCase() === preset.label.trim().toLowerCase()
    );
    if (alreadyExists) {
      playTap();
      onNotify?.(`"${preset.label}" já está no seu radar.`);
      return;
    }

    addItem({
      label: preset.label,
      keywords: preset.keywords,
      excludeKeywords: preset.excludeKeywords,
      domainId: preset.domainId,
      monthlyLimit: null,
      icon: preset.icon,
    });
    playSuccess();
    onNotify?.(`"${preset.label}" adicionado ao Radar de Vilões!`);
  };

  const handleSaveModal = (payload: NewWatchlistInput, existing?: WatchlistItem) => {
    if (existing) {
      updateItem(existing.id, payload);
      playSuccess();
      onNotify?.(`"${payload.label}" atualizado!`);
    } else {
      addItem(payload);
      playSuccess();
      setViewMode('radars');
      onNotify?.(`"${payload.label}" adicionado ao Radar de Vilões!`);
    }
  };

  const handleDeleteModal = (target: WatchlistItem) => {
    deleteItem(target.id);
    playUndo();
    onNotify?.(`"${target.label}" removido do radar.`);
  };

  const toggleExpand = (key: string) => {
    playTap();
    setExpandedKey((prev) => (prev === key ? null : key));
    setTeachingForKey(null);
    setTeachQuery('');
  };

  const renderRayXAccordion = (habit: ExpandableHabitView) => {
    const isExpanded = expandedKey === habit.key;
    if (!isExpanded) return null;

    const matchedIds = new Set(habit.matchedExpenses.map((e) => e.id));
    const normQuery = normalizeMerchantText(teachQuery);
    const candidateExpenses = validMonthExpenses.filter((exp) => {
      if (matchedIds.has(exp.id)) return false;
      if (!normQuery) return true;
      const normDesc = normalizeMerchantText(exp.description);
      return (
        normDesc.includes(normQuery) ||
        exp.description.toLowerCase().includes(teachQuery.trim().toLowerCase())
      );
    });
    const isTeachingOpen = teachingForKey === habit.key;

    return (
      <AnimatePresence initial={false}>
        <motion.div
          key={`rayx-${habit.key}`}
          initial={reducedMotion ? undefined : { opacity: 0, height: 0 }}
          animate={reducedMotion ? undefined : { opacity: 1, height: 'auto' }}
          exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
          className="pt-2.5 mt-2.5 border-t border-line-subtle space-y-2.5 overflow-hidden"
        >
          {/* Pílulas de telemetria */}
          <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-card border border-line-subtle font-bold text-ink-secondary">
              Média por vez:{' '}
              <strong className="text-ink">
                <AnimatedCurrency value={habit.avgTicket} privacyMode={privacyMode} />
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-card border border-line-subtle font-bold text-ink-secondary">
              {habit.prevMonthTotal > 0 && habit.deltaPercent !== null ? (
                <>
                  {habit.deltaPercent > 0 ? (
                    <TrendingUp className="w-3 h-3 text-amber-500" />
                  ) : (
                    <TrendingDown className="w-3 h-3 text-emerald-500" />
                  )}
                  <span>
                    {habit.deltaPercent > 0
                      ? `+${habit.deltaPercent}% vs. mês anterior`
                      : habit.deltaPercent < 0
                        ? `${habit.deltaPercent}% vs. mês anterior`
                        : 'Igual ao mês anterior'}
                  </span>
                </>
              ) : (
                <span>Sem base no mês anterior</span>
              )}
            </span>
          </div>

          {/* Lista de gastos capturados com botão "Não é daqui" */}
          {habit.matchedExpenses.length === 0 ? (
            <p className="text-xs text-ink-muted py-1">
              Nenhum gasto capturado neste mês ainda. Use o botão abaixo para ensinar ao Max.
            </p>
          ) : (
            <div className="space-y-1.5">
              {habit.matchedExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl bg-card border border-line-subtle px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-ink leading-snug break-words">
                      {exp.description}
                    </p>
                    <p className="text-[11px] font-semibold text-ink-muted tabular-nums">
                      {formatDateBR(exp.date)} •{' '}
                      <AnimatedCurrency value={exp.amount} privacyMode={privacyMode} />
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const { signature, undo } = rejectMerchant(
                        habit.targetId,
                        exp.description,
                        exp.id
                      );
                      playUndo();
                      onNotify?.(
                        `Max aprendeu: "${signature}" removido de ${habit.shortLabel}.`,
                        undo
                      );
                    }}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-xl bg-subtle hover:bg-rose-500/10 text-[11px] font-bold text-ink-secondary hover:text-rose-500 border border-line-subtle transition shrink-0 self-start sm:self-center"
                  >
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Não é daqui</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Treinar um novo gasto do mês */}
          {isTeachingOpen ? (
            <div className="rounded-xl bg-card border border-line p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-accent-soft-ink inline-flex items-center gap-1">
                  <Brain className="w-3.5 h-3.5" />
                  Escolha um gasto deste mês para incluir em {habit.shortLabel}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setTeachingForKey(null);
                    setTeachQuery('');
                  }}
                  className="px-2.5 py-1 min-h-[36px] rounded-lg bg-subtle text-[11px] font-bold text-ink-secondary"
                >
                  Fechar
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={teachQuery}
                  onChange={(e) => setTeachQuery(e.target.value)}
                  placeholder="Filtrar gasto pelo nome..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-subtle border border-line text-base text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
                />
              </div>

              {candidateExpenses.length === 0 ? (
                <p className="text-xs text-ink-muted py-1.5">
                  Nenhum outro gasto disponível neste mês para ensinar.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
                  {candidateExpenses.slice(0, 15).map((cand) => (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => {
                        const { signature, undo } = teachMerchant(
                          habit.targetId,
                          cand.description,
                          cand.id
                        );
                        playSuccess();
                        setTeachingForKey(null);
                        setTeachQuery('');
                        onNotify?.(
                          `Max aprendeu! "${signature}" agora entra em ${habit.shortLabel}.`,
                          undo
                        );
                      }}
                      className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 min-h-[40px] rounded-xl bg-subtle hover:bg-accent-soft border border-line-subtle transition"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-ink leading-snug break-words">
                          {cand.description}
                        </p>
                        <p className="text-[11px] text-ink-muted tabular-nums">
                          {formatDateBR(cand.date)}
                        </p>
                      </div>
                      <span className="text-xs font-extrabold text-ink tabular-nums whitespace-nowrap shrink-0">
                        <AnimatedCurrency value={cand.amount} privacyMode={privacyMode} />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                playTap();
                setTeachingForKey(habit.key);
                setTeachQuery('');
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-card hover:bg-subtle border border-line text-xs font-bold text-accent-soft-ink transition"
            >
              <Brain className="w-3.5 h-3.5 shrink-0" />
              <span>+ Ensinar um gasto ao Max</span>
            </button>
          )}
        </motion.div>
      </AnimatePresence>
    );
  };

  return (
    <section className="bg-card rounded-3xl p-4 sm:p-5 border border-line shadow-sm space-y-3.5">
      {/* Cabeçalho empilhável no mobile (zero texto esmagado em 360px) */}
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start sm:items-center gap-3 w-full sm:w-auto sm:min-w-0 sm:flex-1">
          {maxEnabled ? (
            <MaxAvatar mood={maxStatusSummary.mood} size="sm" />
          ) : (
            <div className="w-9 h-9 rounded-full bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
              <Radar className="w-4 h-4" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-sm sm:text-base font-extrabold text-ink leading-snug">
                Radar de Vilões do Max
              </h2>
              <InfoTip
                title="Como funciona o Radar Inteligente?"
                text="O Max identifica automaticamente onde você mais gasta (Gasolina, Delivery, Uber, Compras Online, Mercado e mais). Se ele errar ou faltar algum local, você ensina com 1 toque."
              />
            </div>
            <p className="text-xs font-medium text-ink-secondary leading-snug mt-0.5">
              {maxStatusSummary.message}
            </p>
          </div>
        </div>

        <motion.button
          type="button"
          whileTap={tapScale}
          onClick={() => {
            playTap();
            setEditingItem(null);
            setModalDraft(null);
            setIsModalOpen(true);
          }}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 bg-accent-soft text-accent-soft-ink hover:opacity-85 border border-line text-xs font-extrabold px-3.5 py-2 min-h-[36px] rounded-xl transition shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Monitorar</span>
        </motion.button>
      </div>

      {/* Leitura automática do Max sobre o maior gasto do mês (protegida no Modo Privacidade) */}
      {intelligence.topHabit && (
        <div className="rounded-2xl bg-accent-soft/50 border border-line p-3.5 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-accent-soft-ink">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Leitura do Max neste mês</span>
          </div>
          <p className="text-xs sm:text-sm font-medium text-ink leading-relaxed">
            Seu maior gasto do mês foi{' '}
            <strong className="font-extrabold">
              {intelligence.topHabit.emoji} {intelligence.topHabit.label}
            </strong>{' '}
            (
            <strong className="font-extrabold tabular-nums">
              <AnimatedCurrency
                value={intelligence.topHabit.totalSpent}
                privacyMode={privacyMode}
              />
            </strong>{' '}
            em {intelligence.topHabit.count}x)
            {intelligence.rankedHabits.length >= 3 ? (
              <>
                , seguido por{' '}
                <strong className="font-bold">{intelligence.rankedHabits[1].shortLabel}</strong> e{' '}
                <strong className="font-bold">{intelligence.rankedHabits[2].shortLabel}</strong>.
              </>
            ) : intelligence.rankedHabits.length === 2 ? (
              <>
                , seguido por{' '}
                <strong className="font-bold">{intelligence.rankedHabits[1].shortLabel}</strong>.
              </>
            ) : (
              '.'
            )}
          </p>

          {intelligence.biggestIncrease &&
            intelligence.biggestIncrease.deltaPercent !== null && (
              <p className="text-[11px] font-bold text-amber-500 inline-flex items-center gap-1 tabular-nums">
                <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Maior alta vs. mês anterior: {intelligence.biggestIncrease.shortLabel} (+
                  {intelligence.biggestIncrease.deltaPercent}%)
                </span>
              </p>
            )}
        </div>
      )}

      {/* Toggle compacto: Meus Radares | Mapa Automático */}
      <div
        role="tablist"
        aria-label="Modo do Radar de Vilões"
        className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-subtle border border-line"
      >
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'radars'}
          onClick={() => {
            if (viewMode === 'radars') return;
            playTap();
            setViewMode('radars');
          }}
          className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-extrabold transition ${
            viewMode === 'radars'
              ? 'bg-card text-ink shadow-sm border border-line-subtle'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          Meus Radares ({evaluated.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'auto_map'}
          onClick={() => {
            if (viewMode === 'auto_map') return;
            playTap();
            setViewMode('auto_map');
          }}
          className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-extrabold transition ${
            viewMode === 'auto_map'
              ? 'bg-card text-ink shadow-sm border border-line-subtle'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          Mapa Automático ({intelligence.rankedHabits.length})
        </button>
      </div>

      {/* Aba 1: Meus Radares */}
      {viewMode === 'radars' && (
        <>
          {evaluated.length === 0 ? (
            <div className="rounded-2xl bg-elevated border border-line-subtle p-3.5 space-y-2.5">
              <p className="text-xs text-ink-muted leading-snug">
                Fixe um hábito abaixo com 1 toque para acompanhar teto mensal e receber alertas:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {featuredQuickPresets.map((preset) => (
                  <motion.button
                    key={preset.id}
                    type="button"
                    whileTap={tapScale}
                    onClick={() => handleQuickAddPreset(preset)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl bg-card hover:bg-subtle border border-line text-xs font-bold text-ink transition"
                  >
                    <span>{preset.shortChip}</span>
                  </motion.button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {evaluated.map((ev) => {
                const radarKey = `radar:${ev.item.id}`;
                const isExpanded = expandedKey === radarKey;
                const hasLimit = Boolean(ev.item.monthlyLimit && ev.item.monthlyLimit > 0);
                const barColor =
                  ev.status === 'exceeded'
                    ? 'bg-rose-500'
                    : ev.status === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500';
                const badgeColor =
                  ev.status === 'exceeded'
                    ? 'bg-rose-500/15 text-rose-500 border-rose-500/25'
                    : ev.status === 'warning'
                      ? 'bg-amber-500/15 text-amber-500 border-amber-500/25'
                      : 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25';

                return (
                  <div
                    key={ev.item.id}
                    className="rounded-2xl bg-elevated border border-line-subtle p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            ev.status === 'exceeded'
                              ? 'bg-rose-500/15 text-rose-500'
                              : ev.status === 'warning'
                                ? 'bg-amber-500/15 text-amber-500'
                                : 'bg-accent-soft text-accent-soft-ink'
                          }`}
                        >
                          <WatchlistIcon icon={ev.item.icon} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-extrabold text-ink leading-snug break-words">
                            {ev.item.label}
                          </h3>
                          <p className="text-[11px] font-semibold text-ink-muted tabular-nums leading-snug">
                            {ev.count}x no mês
                            {ev.count > 0 && (
                              <>
                                {' • média '}
                                <AnimatedCurrency
                                  value={ev.avgTicket}
                                  privacyMode={privacyMode}
                                />
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <span className="text-sm font-extrabold text-ink tabular-nums whitespace-nowrap shrink-0">
                        <AnimatedCurrency value={ev.totalSpent} privacyMode={privacyMode} />
                      </span>
                    </div>

                    {hasLimit && ev.item.monthlyLimit && (
                      <div className="space-y-1.5">
                        <GpuProgressBar
                          percentage={Math.min(100, ev.percentOfLimit ?? 0)}
                          heightClassName="h-2"
                          barClassName={barColor}
                        />
                        <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                          <span className="font-medium text-ink-muted">
                            Teto:{' '}
                            <AnimatedCurrency
                              value={ev.item.monthlyLimit}
                              privacyMode={privacyMode}
                            />
                          </span>
                          <span
                            className={`font-extrabold px-2 py-0.5 rounded-full border ${badgeColor}`}
                          >
                            {ev.percentOfLimit ?? 0}% usado
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => toggleExpand(radarKey)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl bg-card hover:bg-subtle border border-line-subtle text-xs font-bold text-ink-secondary hover:text-ink transition"
                      >
                        <span>{isExpanded ? 'Ocultar Raio-X' : `Raio-X (${ev.count})`}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playTap();
                          setModalDraft(null);
                          setEditingItem(ev.item);
                          setIsModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl bg-card hover:bg-subtle border border-line-subtle text-xs font-bold text-ink-secondary hover:text-ink transition"
                        aria-label={`Editar ${ev.item.label}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                    </div>

                    {renderRayXAccordion({
                      key: radarKey,
                      targetId: ev.effectiveTargetId,
                      label: ev.item.label,
                      shortLabel: ev.item.label,
                      avgTicket: ev.avgTicket,
                      prevMonthTotal: ev.prevMonthTotal,
                      deltaPercent: ev.deltaPercent,
                      matchedExpenses: ev.matchedExpenses,
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Aba 2: Mapa Automático */}
      {viewMode === 'auto_map' && (
        <>
          {intelligence.rankedHabits.length === 0 ? (
            <div className="rounded-2xl bg-elevated border border-line-subtle p-4 text-center space-y-2">
              <p className="text-xs font-medium text-ink-muted leading-snug">
                Ainda não há gastos classificados neste mês. Lance despesas ou importe um extrato
                para ver o ranking automático do Max.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {intelligence.rankedHabits.map((habit, idx) => {
                const smartKey = `smart:${habit.id}`;
                const isExpanded = expandedKey === smartKey;

                return (
                  <div
                    key={habit.id}
                    className="rounded-2xl bg-elevated border border-line-subtle p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
                          <WatchlistIcon icon={habit.icon} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-card border border-line-subtle text-accent-soft-ink tabular-nums">
                              {idx + 1}º
                            </span>
                            <h3 className="text-sm font-extrabold text-ink leading-snug break-words">
                              {habit.label}
                            </h3>
                          </div>
                          <p className="text-[11px] font-semibold text-ink-muted tabular-nums leading-snug mt-0.5">
                            {habit.count}x no mês • {habit.sharePercent}% dos gastos
                          </p>
                        </div>
                      </div>

                      <span className="text-sm font-extrabold text-ink tabular-nums whitespace-nowrap shrink-0">
                        <AnimatedCurrency value={habit.totalSpent} privacyMode={privacyMode} />
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => toggleExpand(smartKey)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl bg-card hover:bg-subtle border border-line-subtle text-xs font-bold text-ink-secondary hover:text-ink transition"
                      >
                        <span>{isExpanded ? 'Ocultar Raio-X' : `Raio-X (${habit.count})`}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playTap();
                          if (habit.pinnedWatchlistItem) {
                            setModalDraft(null);
                            setEditingItem(habit.pinnedWatchlistItem);
                          } else {
                            setEditingItem(null);
                            setModalDraft({
                              label: habit.label,
                              keywords: habit.keywords,
                              excludeKeywords: habit.excludeKeywords,
                              monthlyLimit: null,
                              icon: habit.icon,
                              ...(habit.domainId ? { domainId: habit.domainId } : {}),
                            });
                          }
                          setIsModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl bg-accent-soft hover:opacity-85 border border-line text-xs font-extrabold text-accent-soft-ink transition"
                      >
                        <Pin className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {habit.isPinnedWatchlist ? 'Editar teto' : '📌 Fixar com teto'}
                        </span>
                      </button>
                    </div>

                    {renderRayXAccordion({
                      key: smartKey,
                      targetId: habit.targetId,
                      label: habit.label,
                      shortLabel: habit.shortLabel,
                      avgTicket: habit.avgTicket,
                      prevMonthTotal: habit.prevMonthTotal,
                      deltaPercent: habit.deltaPercent,
                      matchedExpenses: habit.matchedExpenses,
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <WatchlistModal
        isOpen={isModalOpen}
        editingItem={editingItem}
        initialDraft={modalDraft}
        onClose={() => {
          setIsModalOpen(false);
          setModalDraft(null);
        }}
        onSave={handleSaveModal}
        onDelete={handleDeleteModal}
      />
    </section>
  );
}
