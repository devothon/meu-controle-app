import { useCallback, useRef, useState } from 'react';
import { generateUUID } from './format';

export const SAVINGS_GOALS_STORAGE_KEY = 'meu-controle-savings-goals-v1';

export type SavingsGoalIconKey =
  | 'shield'
  | 'car'
  | 'plane'
  | 'home'
  | 'laptop'
  | 'graduation'
  | 'heart'
  | 'piggy'
  | 'sparkles';

export interface SavingsGoal {
  id: string;
  name: string;
  icon: SavingsGoalIconKey;
  targetAmount: number;
  currentAmount: number;
  monthlyContribution?: number;
  createdAt: string;
}

export interface NewSavingsGoalInput {
  name: string;
  icon: SavingsGoalIconKey;
  targetAmount: number;
  currentAmount: number;
  monthlyContribution?: number;
}

export interface SavingsGoalTemplate {
  id: string;
  name: string;
  shortLabel: string;
  ctaLabel: string;
  icon: SavingsGoalIconKey;
}

export const SAVINGS_GOAL_TEMPLATES: SavingsGoalTemplate[] = [
  {
    id: 'reserva',
    name: 'Reserva de emergência',
    shortLabel: 'Reserva',
    ctaLabel: 'Criar Reserva de emergência',
    icon: 'shield',
  },
  {
    id: 'viagem',
    name: 'Viagem',
    shortLabel: 'Viagem',
    ctaLabel: 'Criar Viagem',
    icon: 'plane',
  },
  {
    id: 'carro',
    name: 'Trocar de carro',
    shortLabel: 'Carro',
    ctaLabel: 'Criar Trocar de carro',
    icon: 'car',
  },
  {
    id: 'notebook',
    name: 'Setup / Notebook',
    shortLabel: 'Notebook',
    ctaLabel: 'Criar Setup / Notebook',
    icon: 'laptop',
  },
];

const SHORT_MONTHS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const VALID_ICONS = new Set<SavingsGoalIconKey>([
  'shield',
  'car',
  'plane',
  'home',
  'laptop',
  'graduation',
  'heart',
  'piggy',
  'sparkles',
]);

function roundMoney(val: number): number {
  return Math.round((Number.isFinite(val) ? val : 0) * 100) / 100;
}

function loadSavingsGoals(): SavingsGoal[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVINGS_GOALS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => {
        const iconRaw = String(item.icon || 'piggy') as SavingsGoalIconKey;
        const target = Math.max(0, roundMoney(Number(item.targetAmount) || 0));
        const current = Math.max(0, roundMoney(Number(item.currentAmount) || 0));
        const monthlyRaw = Number(item.monthlyContribution);
        const monthly =
          Number.isFinite(monthlyRaw) && monthlyRaw > 0 ? roundMoney(monthlyRaw) : undefined;
        return {
          id: typeof item.id === 'string' && item.id ? item.id : generateUUID(),
          name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : 'Minha meta',
          icon: VALID_ICONS.has(iconRaw) ? iconRaw : 'piggy',
          targetAmount: target,
          currentAmount: current,
          monthlyContribution: monthly,
          createdAt:
            typeof item.createdAt === 'string' && item.createdAt
              ? item.createdAt
              : new Date().toISOString(),
        };
      })
      .filter((g) => g.targetAmount > 0);
  } catch {
    return [];
  }
}

function persistSavingsGoals(goals: SavingsGoal[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVINGS_GOALS_STORAGE_KEY, JSON.stringify(goals));
  } catch {
    // ignora falha de armazenamento privado/quota
  }
}

export interface GoalProgressResult {
  percent: number;
  remaining: number;
  isCompleted: boolean;
  paceUsed: number;
  estimatedMonths: number | null;
  estimatedMonthYearLabel: string | null;
}

/**
 * Calcula o progresso percentual, valor restante e previsão de conclusão de uma caixinha.
 * Só estima prazo quando há ritmo mensal explícito ou fallbackMonthlyPace > 0.
 */
export function calculateGoalProgress(
  goal: Pick<SavingsGoal, 'targetAmount' | 'currentAmount' | 'monthlyContribution'>,
  fallbackMonthlyPace = 0,
  referenceDate: Date = new Date()
): GoalProgressResult {
  const safeTarget = Math.max(0, Number.isFinite(goal.targetAmount) ? goal.targetAmount : 0);
  const safeCurrent = Math.max(0, Number.isFinite(goal.currentAmount) ? goal.currentAmount : 0);

  if (safeTarget <= 0) {
    return {
      percent: 0,
      remaining: 0,
      isCompleted: false,
      paceUsed: 0,
      estimatedMonths: null,
      estimatedMonthYearLabel: null,
    };
  }

  const percent = Math.min(100, Math.round((safeCurrent / safeTarget) * 100));
  const remaining = Math.max(0, roundMoney(safeTarget - safeCurrent));
  const isCompleted = safeCurrent >= safeTarget;

  const ownPace =
    typeof goal.monthlyContribution === 'number' &&
    Number.isFinite(goal.monthlyContribution) &&
    goal.monthlyContribution > 0
      ? goal.monthlyContribution
      : 0;
  const fallback =
    Number.isFinite(fallbackMonthlyPace) && fallbackMonthlyPace > 0 ? fallbackMonthlyPace : 0;
  const paceUsed = ownPace > 0 ? ownPace : fallback;

  if (isCompleted || remaining <= 0 || paceUsed <= 0) {
    return {
      percent,
      remaining,
      isCompleted,
      paceUsed,
      estimatedMonths: null,
      estimatedMonthYearLabel: null,
    };
  }

  const estimatedMonths = Math.max(1, Math.ceil(remaining / paceUsed));
  if (estimatedMonths > 600) {
    return {
      percent,
      remaining,
      isCompleted: false,
      paceUsed,
      estimatedMonths,
      estimatedMonthYearLabel: 'Longo prazo',
    };
  }

  const targetDate = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + estimatedMonths,
    1
  );
  const monthName = SHORT_MONTHS_PT[targetDate.getMonth()] ?? 'Jan';
  const estimatedMonthYearLabel = `${monthName}/${targetDate.getFullYear()}`;

  return {
    percent,
    remaining,
    isCompleted: false,
    paceUsed,
    estimatedMonths,
    estimatedMonthYearLabel,
  };
}

export function useSavingsGoals() {
  const [goals, setGoals] = useState<SavingsGoal[]>(() => loadSavingsGoals());
  const goalsRef = useRef<SavingsGoal[]>(goals);

  const commit = useCallback((next: SavingsGoal[]) => {
    goalsRef.current = next;
    setGoals(next);
    persistSavingsGoals(next);
  }, []);

  const addGoal = useCallback(
    (input: NewSavingsGoalInput): { goal: SavingsGoal; justCompleted: boolean } => {
      const safeTarget = Math.max(0, roundMoney(input.targetAmount));
      const safeCurrent = Math.max(0, roundMoney(input.currentAmount));
      const safeMonthly =
        typeof input.monthlyContribution === 'number' && input.monthlyContribution > 0
          ? roundMoney(input.monthlyContribution)
          : undefined;

      const created: SavingsGoal = {
        id: generateUUID(),
        name: input.name.trim() || 'Minha meta',
        icon: VALID_ICONS.has(input.icon) ? input.icon : 'piggy',
        targetAmount: safeTarget,
        currentAmount: safeCurrent,
        monthlyContribution: safeMonthly,
        createdAt: new Date().toISOString(),
      };

      const next = [...goalsRef.current, created];
      commit(next);
      return {
        goal: created,
        justCompleted: safeTarget > 0 && safeCurrent >= safeTarget,
      };
    },
    [commit]
  );

  const updateGoal = useCallback(
    (id: string, input: NewSavingsGoalInput): { justCompleted: boolean } => {
      const prevGoal = goalsRef.current.find((g) => g.id === id);
      const wasCompleted = Boolean(
        prevGoal && prevGoal.targetAmount > 0 && prevGoal.currentAmount >= prevGoal.targetAmount
      );

      const safeTarget = Math.max(0, roundMoney(input.targetAmount));
      const safeCurrent = Math.max(0, roundMoney(input.currentAmount));
      const safeMonthly =
        typeof input.monthlyContribution === 'number' && input.monthlyContribution > 0
          ? roundMoney(input.monthlyContribution)
          : undefined;
      const nowCompleted = safeTarget > 0 && safeCurrent >= safeTarget;

      const next = goalsRef.current.map((g) =>
        g.id === id
          ? {
              ...g,
              name: input.name.trim() || g.name,
              icon: VALID_ICONS.has(input.icon) ? input.icon : g.icon,
              targetAmount: safeTarget,
              currentAmount: safeCurrent,
              monthlyContribution: safeMonthly,
            }
          : g
      );
      commit(next);
      return { justCompleted: !wasCompleted && nowCompleted };
    },
    [commit]
  );

  const deleteGoal = useCallback(
    (id: string): void => {
      const next = goalsRef.current.filter((g) => g.id !== id);
      commit(next);
    },
    [commit]
  );

  const adjustGoalAmount = useCallback(
    (id: string, delta: number): { justCompleted: boolean; nextAmount: number } => {
      const prevGoal = goalsRef.current.find((g) => g.id === id);
      if (!prevGoal) return { justCompleted: false, nextAmount: 0 };

      const wasCompleted =
        prevGoal.targetAmount > 0 && prevGoal.currentAmount >= prevGoal.targetAmount;
      const nextAmount = Math.max(0, roundMoney(prevGoal.currentAmount + delta));
      const nowCompleted = prevGoal.targetAmount > 0 && nextAmount >= prevGoal.targetAmount;

      const next = goalsRef.current.map((g) =>
        g.id === id ? { ...g, currentAmount: nextAmount } : g
      );
      commit(next);
      return {
        justCompleted: !wasCompleted && nowCompleted,
        nextAmount,
      };
    },
    [commit]
  );

  return {
    goals,
    addGoal,
    updateGoal,
    deleteGoal,
    adjustGoalAmount,
  };
}
