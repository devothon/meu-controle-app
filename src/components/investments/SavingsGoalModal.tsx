import { motion } from 'framer-motion';
import {
  Car,
  Check,
  GraduationCap,
  Heart,
  Home,
  Laptop,
  Loader2,
  PiggyBank,
  Plane,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  calculateGoalProgress,
  NewSavingsGoalInput,
  SAVINGS_GOAL_TEMPLATES,
  SavingsGoal,
  SavingsGoalIconKey,
} from '../../utils/savingsGoals';
import { playTap } from '../../utils/soundEngine';
import { CurrencyInput } from '../CurrencyInput';
import { BottomSheetModal } from '../motion/BottomSheetModal';
import { useAppMotion } from '../motion/useAppMotion';
import { UnsavedChangesBanner } from '../UnsavedChangesBanner';

export const SAVINGS_ICON_OPTIONS: Array<{
  key: SavingsGoalIconKey;
  label: string;
}> = [
  { key: 'shield', label: 'Reserva' },
  { key: 'plane', label: 'Viagem' },
  { key: 'car', label: 'Carro' },
  { key: 'home', label: 'Casa' },
  { key: 'laptop', label: 'Notebook' },
  { key: 'graduation', label: 'Estudos' },
  { key: 'heart', label: 'Saúde / Família' },
  { key: 'piggy', label: 'Cofrinho' },
  { key: 'sparkles', label: 'Sonho' },
];

export function SavingsGoalIcon({
  icon,
  className = 'w-5 h-5',
}: {
  icon: SavingsGoalIconKey;
  className?: string;
}) {
  switch (icon) {
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'car':
      return <Car className={className} />;
    case 'plane':
      return <Plane className={className} />;
    case 'home':
      return <Home className={className} />;
    case 'laptop':
      return <Laptop className={className} />;
    case 'graduation':
      return <GraduationCap className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'piggy':
    default:
      return <PiggyBank className={className} />;
  }
}

export interface SavingsGoalInitialDraft {
  name: string;
  icon: SavingsGoalIconKey;
}

interface SavingsGoalModalProps {
  isOpen: boolean;
  editingGoal: SavingsGoal | null;
  initialDraft?: SavingsGoalInitialDraft | null;
  fallbackMonthlyPace: number;
  onClose: () => void;
  onSave: (payload: NewSavingsGoalInput, existingGoal?: SavingsGoal) => void;
  onDelete: (goal: SavingsGoal) => void;
}

export function SavingsGoalModal({
  isOpen,
  editingGoal,
  initialDraft = null,
  fallbackMonthlyPace,
  onClose,
  onSave,
  onDelete,
}: SavingsGoalModalProps) {
  const { tapScale } = useAppMotion();

  const [name, setName] = useState('');
  const [icon, setIcon] = useState<SavingsGoalIconKey>('shield');
  const [targetAmount, setTargetAmount] = useState(0);
  const [currentAmount, setCurrentAmount] = useState(0);
  const [monthlyContribution, setMonthlyContribution] = useState(0);

  const [baseline, setBaseline] = useState<{
    name: string;
    icon: SavingsGoalIconKey;
    targetAmount: number;
    currentAmount: number;
    monthlyContribution: number;
  }>({
    name: '',
    icon: 'shield',
    targetAmount: 0,
    currentAmount: 0,
    monthlyContribution: 0,
  });

  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    setIsSubmitting(false);
    setShowDiscardConfirm(false);
    setConfirmDelete(false);

    if (editingGoal) {
      const snap = {
        name: editingGoal.name,
        icon: editingGoal.icon,
        targetAmount: editingGoal.targetAmount,
        currentAmount: editingGoal.currentAmount,
        monthlyContribution: editingGoal.monthlyContribution ?? 0,
      };
      setName(snap.name);
      setIcon(snap.icon);
      setTargetAmount(snap.targetAmount);
      setCurrentAmount(snap.currentAmount);
      setMonthlyContribution(snap.monthlyContribution);
      setBaseline(snap);
    } else {
      const snap = {
        name: initialDraft?.name ?? '',
        icon: initialDraft?.icon ?? 'shield',
        targetAmount: 0,
        currentAmount: 0,
        monthlyContribution: 0,
      };
      setName(snap.name);
      setIcon(snap.icon);
      setTargetAmount(0);
      setCurrentAmount(0);
      setMonthlyContribution(0);
      setBaseline(snap);
    }
  }, [isOpen, editingGoal, initialDraft]);

  const isDirty =
    name.trim() !== baseline.name.trim() ||
    icon !== baseline.icon ||
    targetAmount !== baseline.targetAmount ||
    currentAmount !== baseline.currentAmount ||
    monthlyContribution !== baseline.monthlyContribution;

  const handleRequestClose = () => {
    if (isSubmitting) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  const liveProgress = calculateGoalProgress(
    {
      targetAmount,
      currentAmount,
      monthlyContribution: monthlyContribution > 0 ? monthlyContribution : undefined,
    },
    fallbackMonthlyPace
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Dê um nome para sua caixinha (ex.: Reserva de emergência).');
      return;
    }
    if (targetAmount <= 0) {
      setFormError('Informe o valor que você quer juntar.');
      return;
    }

    setIsSubmitting(true);
    try {
      onSave(
        {
          name: cleanName,
          icon,
          targetAmount,
          currentAmount,
          monthlyContribution: monthlyContribution > 0 ? monthlyContribution : undefined,
        },
        editingGoal ?? undefined
      );
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      isOpen={isOpen}
      onClose={handleRequestClose}
      maxWidthClass="sm:max-w-md"
      panelClassName="px-5 pb-5 pt-2 sm:p-6 max-h-[92vh] overflow-y-auto"
    >
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-extrabold text-ink tracking-tight">
            {editingGoal ? 'Editar caixinha' : 'Nova caixinha'}
          </h2>
          <p className="text-xs text-ink-muted">
            Transforme seu objetivo em uma meta fácil de acompanhar
          </p>
        </div>
        <button
          type="button"
          onClick={handleRequestClose}
          className="p-2 rounded-full bg-subtle text-ink-muted hover:text-ink transition"
          aria-label="Fechar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {showDiscardConfirm && (
        <UnsavedChangesBanner
          onKeepEditing={() => setShowDiscardConfirm(false)}
          onDiscard={() => {
            setShowDiscardConfirm(false);
            onClose();
          }}
        />
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Templates rápidos no modo criação */}
        {!editingGoal && (
          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1.5">
              Sugestões rápidas
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SAVINGS_GOAL_TEMPLATES.map((tpl) => {
                const selected =
                  name.trim().toLowerCase() === tpl.name.toLowerCase() && icon === tpl.icon;
                return (
                  <motion.button
                    key={tpl.id}
                    type="button"
                    whileTap={tapScale}
                    onClick={() => {
                      playTap();
                      setName(tpl.name);
                      setIcon(tpl.icon);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-full text-xs font-bold border transition ${
                      selected
                        ? 'border-accent bg-accent-soft text-accent-soft-ink'
                        : 'border-line bg-subtle text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <SavingsGoalIcon icon={tpl.icon} className="w-3.5 h-3.5" />
                    <span>{tpl.shortLabel}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        {/* Seletor visual de ícone */}
        <div>
          <span className="block text-xs font-bold text-ink-secondary mb-1.5">
            Escolha um ícone
          </span>
          <div className="grid grid-cols-5 sm:grid-cols-9 gap-2">
            {SAVINGS_ICON_OPTIONS.map((opt) => {
              const active = icon === opt.key;
              return (
                <motion.button
                  key={opt.key}
                  type="button"
                  whileTap={tapScale}
                  onClick={() => {
                    playTap();
                    setIcon(opt.key);
                  }}
                  title={opt.label}
                  aria-label={`Ícone ${opt.label}`}
                  aria-pressed={active}
                  className={`h-11 rounded-xl border flex items-center justify-center transition ${
                    active
                      ? 'border-accent bg-accent text-accent-fg shadow-sm'
                      : 'border-line bg-subtle text-ink-secondary hover:text-ink'
                  }`}
                >
                  <SavingsGoalIcon icon={opt.key} className="w-5 h-5" />
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Nome da meta */}
        <div>
          <label
            htmlFor="goal-name"
            className="block text-xs font-bold text-ink-secondary mb-1"
          >
            Nome da meta
          </label>
          <input
            id="goal-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setFormError('');
            }}
            placeholder="Ex: Reserva, Viagem, Carro..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-line text-base text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card"
          />
        </div>

        {/* Valores-alvo e guardado */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="goal-target"
              className="block text-xs font-bold text-ink-secondary mb-1"
            >
              Quanto você quer juntar?
            </label>
            <CurrencyInput
              id="goal-target"
              value={targetAmount}
              onChange={(v) => {
                setTargetAmount(v);
                setFormError('');
              }}
            />
          </div>

          <div>
            <label
              htmlFor="goal-current"
              className="block text-xs font-bold text-ink-secondary mb-1"
            >
              Quanto já tem guardado?
            </label>
            <CurrencyInput
              id="goal-current"
              value={currentAmount}
              onChange={setCurrentAmount}
            />
          </div>
        </div>

        {/* Contribuição mensal opcional + previsão em tempo real */}
        <div>
          <label
            htmlFor="goal-monthly"
            className="block text-xs font-bold text-ink-secondary mb-1"
          >
            Quanto pretende guardar por mês? (opcional)
          </label>
          <CurrencyInput
            id="goal-monthly"
            value={monthlyContribution}
            onChange={setMonthlyContribution}
          />

          {targetAmount > 0 && liveProgress.isCompleted && (
            <p className="text-xs font-bold text-emerald-500 mt-1.5">
              Com esse valor guardado, a meta já começa concluída!
            </p>
          )}

          {targetAmount > 0 &&
            !liveProgress.isCompleted &&
            liveProgress.estimatedMonths !== null &&
            liveProgress.estimatedMonthYearLabel && (
              <p className="text-xs font-semibold text-accent-soft-ink mt-1.5 tabular-nums">
                Nesse ritmo, você bate a meta em{' '}
                <strong>
                  {liveProgress.estimatedMonths}{' '}
                  {liveProgress.estimatedMonths === 1 ? 'mês' : 'meses'}
                </strong>{' '}
                ({liveProgress.estimatedMonthYearLabel}).
              </p>
            )}
        </div>

        {formError && (
          <p className="text-xs font-semibold text-rose-500 text-center bg-rose-500/10 py-2 px-3 rounded-xl">
            {formError}
          </p>
        )}

        <motion.button
          type="submit"
          whileTap={tapScale}
          disabled={isSubmitting}
          className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-fg font-bold text-base py-3.5 rounded-2xl shadow-md transition"
        >
          {isSubmitting ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Check className="w-5 h-5" />
          )}
          {isSubmitting
            ? 'Salvando...'
            : editingGoal
              ? 'Salvar alterações'
              : 'Criar caixinha'}
        </motion.button>

        {/* Excluir caixinha (confirmação inline em 2 cliques no modo edição) */}
        {editingGoal && (
          <div className="pt-2 border-t border-line-subtle">
            {confirmDelete ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5">
                <span className="text-xs font-bold text-rose-500">
                  Excluir esta caixinha?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-1.5 rounded-xl bg-subtle text-xs font-bold text-ink-secondary"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(editingGoal);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition"
                  >
                    Sim, excluir
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setConfirmDelete(true);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold text-rose-500 hover:bg-rose-500/10 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir caixinha
              </button>
            )}
          </div>
        )}
      </form>
    </BottomSheetModal>
  );
}
