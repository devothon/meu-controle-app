import { motion } from 'framer-motion';
import {
  Check,
  Minus,
  Pencil,
  PiggyBank,
  Plus,
  Trophy,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ThemeKey } from '../../types';
import { triggerCelebration } from '../../utils/celebration';
import { formatCurrency } from '../../utils/format';
import {
  calculateGoalProgress,
  NewSavingsGoalInput,
  SAVINGS_GOAL_TEMPLATES,
  SavingsGoal,
  useSavingsGoals,
} from '../../utils/savingsGoals';
import { playMaxPodium, playSuccess, playTap, playUndo } from '../../utils/soundEngine';
import { CurrencyInput } from '../CurrencyInput';
import { InfoTip } from '../InfoTip';
import { AnimatedCurrency } from '../motion/AnimatedCurrency';
import { GpuProgressBar } from '../motion/MotionCard';
import { useAppMotion } from '../motion/useAppMotion';
import {
  SavingsGoalIcon,
  SavingsGoalInitialDraft,
  SavingsGoalModal,
} from './SavingsGoalModal';

interface SavingsGoalsSectionProps {
  theme: ThemeKey;
  privacyMode: boolean;
  fallbackMonthlyPace: number;
  onGoalCelebrated?: () => void;
  onNotify: (msg: string) => void;
}

const QUICK_CHIPS = [50, 100, 200];

export function SavingsGoalsSection({
  theme,
  privacyMode,
  fallbackMonthlyPace,
  onGoalCelebrated,
  onNotify,
}: SavingsGoalsSectionProps) {
  const { tapScale } = useAppMotion();
  const { goals, addGoal, updateGoal, deleteGoal, adjustGoalAmount } = useSavingsGoals();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [initialDraft, setInitialDraft] = useState<SavingsGoalInitialDraft | null>(null);

  const [quickAdjustState, setQuickAdjustState] = useState<{
    goalId: string;
    mode: 'deposit' | 'withdraw';
    amount: number;
  } | null>(null);

  const totals = useMemo(() => {
    let saved = 0;
    let target = 0;
    for (const g of goals) {
      saved += g.currentAmount;
      target += g.targetAmount;
    }
    const overallPct = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
    return { saved, target, overallPct };
  }, [goals]);

  const openCreateModal = (draft?: SavingsGoalInitialDraft) => {
    playTap();
    setEditingGoal(null);
    setInitialDraft(draft ?? null);
    setIsModalOpen(true);
  };

  const openEditModal = (goal: SavingsGoal) => {
    playTap();
    setInitialDraft(null);
    setEditingGoal(goal);
    setIsModalOpen(true);
  };

  const handleSaveModal = (payload: NewSavingsGoalInput, existing?: SavingsGoal) => {
    if (existing) {
      const res = updateGoal(existing.id, payload);
      if (res.justCompleted) {
        triggerCelebration(theme, { silent: true });
        playMaxPodium();
        onGoalCelebrated?.();
        onNotify(`Parabéns! Você atingiu 100% da caixinha "${payload.name}"!`);
      } else {
        playSuccess();
        onNotify('Caixinha atualizada!');
      }
      return;
    }

    const res = addGoal(payload);
    if (res.justCompleted) {
      triggerCelebration(theme, { silent: true });
      playMaxPodium();
      onGoalCelebrated?.();
      onNotify(`Caixinha "${payload.name}" criada e já concluída!`);
    } else {
      playSuccess();
      onNotify(`Caixinha "${payload.name}" criada!`);
    }
  };

  const handleDeleteGoal = (goal: SavingsGoal) => {
    deleteGoal(goal.id);
    if (quickAdjustState?.goalId === goal.id) {
      setQuickAdjustState(null);
    }
    playUndo();
    onNotify(`Caixinha "${goal.name}" excluída.`);
  };

  const handleConfirmQuickAdjust = (goal: SavingsGoal) => {
    if (!quickAdjustState || quickAdjustState.goalId !== goal.id) return;
    if (quickAdjustState.amount <= 0) return;

    const delta =
      quickAdjustState.mode === 'deposit'
        ? quickAdjustState.amount
        : -quickAdjustState.amount;
    const res = adjustGoalAmount(goal.id, delta);
    setQuickAdjustState(null);

    if (quickAdjustState.mode === 'deposit') {
      if (res.justCompleted) {
        triggerCelebration(theme, { silent: true });
        playMaxPodium();
        onGoalCelebrated?.();
        onNotify(`Parabéns! Meta "${goal.name}" batida!`);
      } else {
        playSuccess();
        onNotify(
          `Guardado ${formatCurrency(quickAdjustState.amount, privacyMode)} em "${goal.name}"!`
        );
      }
    } else {
      playUndo();
      onNotify(`Valor retirado de "${goal.name}".`);
    }
  };

  return (
    <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
      {/* Cabeçalho da seção */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
            <PiggyBank className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-ink leading-snug">
              Minhas Caixinhas
            </h2>
            <InfoTip
              title="Como funcionam as Caixinhas?"
              text="Separe seus objetivos de longo prazo em metas visuais. Elas são independentes do saldo do mês e ajudam você a acompanhar quanto falta para cada plano."
            />
          </div>
        </div>

        <motion.button
          type="button"
          whileTap={tapScale}
          onClick={() => openCreateModal()}
          className="inline-flex items-center gap-1.5 bg-accent-soft text-accent-soft-ink hover:opacity-85 border border-line text-xs font-extrabold px-3.5 py-2 rounded-xl transition shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Nova caixinha
        </motion.button>
      </div>

      {/* Resumo agregado discreto */}
      {goals.length > 0 && (
        <div className="rounded-2xl bg-elevated/80 border border-line-subtle px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
          <div className="flex flex-wrap items-center gap-1.5 text-ink-secondary">
            <span>Total guardado nas caixinhas:</span>
            <strong className="text-sm font-extrabold text-ink">
              <AnimatedCurrency value={totals.saved} privacyMode={privacyMode} />
            </strong>
            <span>de {formatCurrency(totals.target, privacyMode)}</span>
          </div>
          <span className="font-extrabold text-accent-soft-ink bg-accent-soft px-2.5 py-0.5 rounded-full">
            {totals.overallPct}% no geral
          </span>
        </div>
      )}

      {/* Estado vazio acolhedor */}
      {goals.length === 0 ? (
        <div className="rounded-2xl bg-elevated/60 border border-line-subtle p-4 sm:p-5 space-y-3">
          <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
            Crie objetivos visuais separados do seu orçamento do mês — veja quanto falta e em
            quantos meses você chega lá no seu ritmo atual.
          </p>
          <div className="flex flex-wrap gap-2">
            {SAVINGS_GOAL_TEMPLATES.map((tpl) => (
              <motion.button
                key={tpl.id}
                type="button"
                whileTap={tapScale}
                onClick={() => openCreateModal({ name: tpl.name, icon: tpl.icon })}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-card hover:bg-subtle border border-line text-xs font-bold text-ink transition"
              >
                <SavingsGoalIcon icon={tpl.icon} className="w-3.5 h-3.5 text-accent-soft-ink" />
                <span>{tpl.ctaLabel}</span>
              </motion.button>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {goals.map((goal) => {
            const progress = calculateGoalProgress(goal, fallbackMonthlyPace);
            const isAdjustingThis = quickAdjustState?.goalId === goal.id;

            return (
              <div
                key={goal.id}
                className="rounded-2xl bg-elevated/70 border border-line-subtle p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  {/* Topo do card: ícone + nome + editar */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                          progress.isCompleted
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-accent-soft text-accent-soft-ink'
                        }`}
                      >
                        <SavingsGoalIcon icon={goal.icon} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-extrabold text-ink leading-snug break-words">
                          {goal.name}
                        </h3>
                        {progress.isCompleted ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-500 mt-0.5">
                            <Trophy className="w-3 h-3" />
                            Meta batida! 🏆
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-ink-muted tabular-nums">
                            {progress.percent}% concluído
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditModal(goal)}
                      className="p-2 rounded-xl text-ink-muted hover:text-ink hover:bg-subtle transition shrink-0"
                      aria-label={`Editar caixinha ${goal.name}`}
                      title="Editar caixinha"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Valores + barra animada */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs tabular-nums">
                      <span className="text-base font-extrabold text-ink">
                        <AnimatedCurrency value={goal.currentAmount} privacyMode={privacyMode} />
                      </span>
                      <span className="font-semibold text-ink-muted">
                        de {formatCurrency(goal.targetAmount, privacyMode)}
                      </span>
                    </div>

                    <GpuProgressBar
                      percentage={progress.percent}
                      heightClassName="h-2.5"
                      barClassName={progress.isCompleted ? 'bg-emerald-500' : 'bg-accent'}
                    />
                  </div>
                </div>

                {/* Rodapé + ação rápida inline */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <p className="text-[11px] font-medium text-ink-muted leading-snug tabular-nums">
                      {progress.isCompleted ? (
                        'Objetivo alcançado! Tudo guardado.'
                      ) : progress.estimatedMonthYearLabel ? (
                        <>
                          Faltam{' '}
                          <strong className="text-ink-secondary">
                            {formatCurrency(progress.remaining, privacyMode)}
                          </strong>{' '}
                          • Previsão:{' '}
                          <strong className="text-ink-secondary">
                            {progress.estimatedMonthYearLabel}
                          </strong>
                        </>
                      ) : (
                        <>
                          Faltam{' '}
                          <strong className="text-ink-secondary">
                            {formatCurrency(progress.remaining, privacyMode)}
                          </strong>{' '}
                          • Defina um valor mensal para ver a previsão
                        </>
                      )}
                    </p>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <motion.button
                        type="button"
                        whileTap={tapScale}
                        onClick={() => {
                          playTap();
                          setQuickAdjustState((prev) =>
                            prev?.goalId === goal.id && prev.mode === 'deposit'
                              ? null
                              : { goalId: goal.id, mode: 'deposit', amount: 0 }
                          );
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 min-h-[36px] rounded-xl bg-accent text-accent-fg hover:bg-accent-hover text-xs font-extrabold shadow-sm transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Guardar
                      </motion.button>

                      {goal.currentAmount > 0 && (
                        <motion.button
                          type="button"
                          whileTap={tapScale}
                          onClick={() => {
                            playTap();
                            setQuickAdjustState((prev) =>
                              prev?.goalId === goal.id && prev.mode === 'withdraw'
                                ? null
                                : { goalId: goal.id, mode: 'withdraw', amount: 0 }
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[36px] rounded-xl bg-subtle hover:opacity-85 border border-line text-xs font-bold text-ink-secondary transition"
                        >
                          <Minus className="w-3 h-3" />
                          Retirar
                        </motion.button>
                      )}
                    </div>
                  </div>

                  {/* Mini-painel inline de depósito/retirada rápida */}
                  {isAdjustingThis && quickAdjustState && (
                    <div className="rounded-2xl bg-card border border-line p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-ink">
                          {quickAdjustState.mode === 'deposit'
                            ? 'Quanto deseja guardar agora?'
                            : 'Quanto deseja retirar?'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuickAdjustState(null)}
                          className="p-1 rounded-lg text-ink-muted hover:text-ink"
                          aria-label="Cancelar ajuste rápido"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {quickAdjustState.mode === 'deposit' && (
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_CHIPS.map((chipVal) => (
                            <button
                              key={chipVal}
                              type="button"
                              onClick={() => {
                                playTap();
                                setQuickAdjustState((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        amount:
                                          Math.round((prev.amount + chipVal) * 100) / 100,
                                      }
                                    : prev
                                );
                              }}
                              className="px-2.5 py-1 rounded-xl bg-accent-soft text-accent-soft-ink text-xs font-extrabold border border-line hover:opacity-85 transition tabular-nums"
                            >
                              {privacyMode ? `+${chipVal}` : `+R$ ${chipVal}`}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <div className="flex-1 min-w-0">
                          <CurrencyInput
                            value={quickAdjustState.amount}
                            onChange={(val) =>
                              setQuickAdjustState((prev) =>
                                prev ? { ...prev, amount: val } : prev
                              )
                            }
                          />
                        </div>
                        <button
                          type="button"
                          disabled={quickAdjustState.amount <= 0}
                          onClick={() => handleConfirmQuickAdjust(goal)}
                          className={`inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition disabled:opacity-40 shrink-0 ${
                            quickAdjustState.mode === 'deposit'
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-rose-600 hover:bg-rose-700 text-white'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {quickAdjustState.mode === 'deposit' ? 'Guardar' : 'Retirar'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <SavingsGoalModal
        isOpen={isModalOpen}
        editingGoal={editingGoal}
        initialDraft={initialDraft}
        fallbackMonthlyPace={fallbackMonthlyPace}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveModal}
        onDelete={handleDeleteGoal}
      />
    </section>
  );
}
