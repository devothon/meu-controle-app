import { CategoryKey, Expense, RecurringExpense } from '../types';
import { buildDateForMonthDay } from './format';

export type SubscriptionRadarStatus = 'paid' | 'due_soon' | 'overdue' | 'upcoming';

export interface SubscriptionRadarItem {
  id: string;
  description: string;
  category: CategoryKey;
  dayOfMonth: number;
  dueDateIso: string;
  daysUntilDue: number;
  monthlyAmount: number;
  annualCost: number;
  status: SubscriptionRadarStatus;
  isEstimated: boolean;
  pendingTransactionId?: string;
}

export interface SubscriptionsRadarResult {
  items: SubscriptionRadarItem[];
  totalMonthly: number;
  totalAnnual: number;
  dueSoonCount: number;
  overdueCount: number;
  paidCount: number;
}

export type MonthForecastStatus =
  | 'insufficient_data'
  | 'on_track'
  | 'tight'
  | 'over_pace'
  | 'closed'
  | 'planned';

export interface MonthForecastInput {
  disponivel: number;
  orcamentoDiario: number;
  totalEntradas: number;
  gastosVariaveisAteHoje: number;
  diasDecorridos: number;
  diasRestantes: number;
  isCurrentMonth: boolean;
  isPastMonth: boolean;
}

export interface MonthForecastResult {
  status: MonthForecastStatus;
  dailyPace: number;
  idealDailyPace: number;
  projectedRemainingSpend: number;
  projectedEndBalance: number;
  suggestedDailyTrim: number;
}

function normalizeLabel(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function diffDaysIso(targetIso: string, baseIso: string): number {
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [by, bm, bd] = baseIso.split('-').map(Number);
  const tUtc = Date.UTC(ty || 1970, (tm || 1) - 1, td || 1);
  const bUtc = Date.UTC(by || 1970, (bm || 1) - 1, bd || 1);
  return Math.round((tUtc - bUtc) / 86_400_000);
}

/**
 * Soma apenas gastos livres/variáveis já realizados até `todayIso`.
 * Exclui contas fixas (`fixas`), itens recorrentes (`recurringId`), parcelamentos
 * (`installmentGroupId`), pendentes (`status === 'pendente'`) e datas futuras,
 * evitando distorcer o ritmo médio diário ou duplicar contas já descontadas.
 */
export function computeVariableSpendToDate(
  monthTransactions: Expense[],
  todayIso: string
): number {
  let sum = 0;
  for (const exp of monthTransactions) {
    if (exp.deletedAt) continue;
    if (exp.status === 'pendente') continue;
    if (exp.recurringId || exp.installmentGroupId) continue;
    if (exp.category === 'fixas') continue;
    if (exp.date > todayIso) continue;
    sum += exp.amount;
  }
  return sum;
}

/**
 * Mapeia assinaturas e contas fixas recorrentes para o mês selecionado,
 * calculando impacto mensal/anual, urgência de vencimento e vínculo com pendências.
 */
export function buildSubscriptionsRadar(
  recurringItems: RecurringExpense[],
  monthTransactions: Expense[],
  selectedMonth: string,
  todayIso: string
): SubscriptionsRadarResult {
  const activeExpenses = monthTransactions.filter((tx) => !tx.deletedAt);
  const currentMonthKey = todayIso.slice(0, 7);
  const isCurrentMonth = selectedMonth === currentMonthKey;
  const isPastMonth = selectedMonth < currentMonthKey;

  const activeRecurring = recurringItems.filter(
    (rec) => rec.active && !rec.deletedAt && (rec.kind ?? 'expense') === 'expense'
  );

  const usedTxIds = new Set<string>();
  const items: SubscriptionRadarItem[] = [];

  for (const rec of activeRecurring) {
    // 1. Tenta vínculo direto por recurringId
    let matchedTx = activeExpenses.find(
      (tx) => !usedTxIds.has(tx.id) && tx.recurringId === rec.id
    );

    // 2. Fallback por descrição normalizada ou palavras-chave da conta recorrente
    if (!matchedTx) {
      const recNorm = normalizeLabel(rec.description);
      const keywords = (rec.matchKeywords ?? [])
        .map((k) => normalizeLabel(k))
        .filter((k) => k.length >= 3);

      matchedTx = activeExpenses.find((tx) => {
        if (usedTxIds.has(tx.id)) return false;
        const txNorm = normalizeLabel(tx.description);
        if (recNorm && txNorm === recNorm) return true;
        return keywords.some((kw) => txNorm.includes(kw));
      });
    }

    if (matchedTx) {
      usedTxIds.add(matchedTx.id);
    }

    const isPaid = Boolean(matchedTx && matchedTx.status !== 'pendente');
    const isPendingTx = Boolean(matchedTx && matchedTx.status === 'pendente');

    const monthlyAmount = matchedTx ? matchedTx.amount : rec.amount;
    const annualCost = monthlyAmount * 12;
    const isEstimated = isPaid
      ? false
      : isPendingTx
        ? Boolean(matchedTx?.isEstimated)
        : Boolean(rec.isVariableAmount);

    const dueDateIso = isPendingTx && matchedTx
      ? matchedTx.date
      : buildDateForMonthDay(selectedMonth, rec.dayOfMonth);
    const daysUntilDue = diffDaysIso(dueDateIso, todayIso);

    let status: SubscriptionRadarStatus;
    if (isPaid) {
      status = 'paid';
    } else if (isCurrentMonth) {
      if (daysUntilDue < 0) {
        status = 'overdue';
      } else if (daysUntilDue <= 3) {
        status = 'due_soon';
      } else {
        status = 'upcoming';
      }
    } else if (isPastMonth) {
      status = isPendingTx ? 'overdue' : 'upcoming';
    } else {
      status = 'upcoming';
    }

    items.push({
      id: rec.id,
      description: rec.description,
      category: rec.category,
      dayOfMonth: rec.dayOfMonth,
      dueDateIso,
      daysUntilDue,
      monthlyAmount,
      annualCost,
      status,
      isEstimated,
      pendingTransactionId: isPendingTx ? matchedTx?.id : undefined,
    });
  }

  const priorityRank: Record<SubscriptionRadarStatus, number> = {
    overdue: 0,
    due_soon: 1,
    upcoming: 2,
    paid: 3,
  };

  items.sort((a, b) => {
    const rankDiff = priorityRank[a.status] - priorityRank[b.status];
    if (rankDiff !== 0) return rankDiff;
    if (a.status === 'overdue' || a.status === 'due_soon') {
      if (a.daysUntilDue !== b.daysUntilDue) return a.daysUntilDue - b.daysUntilDue;
    }
    if (a.dayOfMonth !== b.dayOfMonth) return a.dayOfMonth - b.dayOfMonth;
    return a.description.localeCompare(b.description, 'pt-BR');
  });

  let totalMonthly = 0;
  let dueSoonCount = 0;
  let overdueCount = 0;
  let paidCount = 0;

  for (const item of items) {
    totalMonthly += item.monthlyAmount;
    if (item.status === 'due_soon') dueSoonCount += 1;
    else if (item.status === 'overdue') overdueCount += 1;
    else if (item.status === 'paid') paidCount += 1;
  }

  return {
    items,
    totalMonthly,
    totalAnnual: totalMonthly * 12,
    dueSoonCount,
    overdueCount,
    paidCount,
  };
}

/**
 * Projeta o fechamento do mês alinhado ao `disponivel` do HeroBalanceCard,
 * usando apenas o ritmo médio diário de gastos variáveis nos dias decorridos.
 */
export function buildMonthForecast(input: MonthForecastInput): MonthForecastResult {
  const {
    disponivel,
    orcamentoDiario,
    totalEntradas,
    gastosVariaveisAteHoje,
    diasDecorridos,
    diasRestantes,
    isCurrentMonth,
    isPastMonth,
  } = input;

  if (isCurrentMonth) {
    if (totalEntradas <= 0 || (diasDecorridos < 2 && gastosVariaveisAteHoje <= 0)) {
      return {
        status: 'insufficient_data',
        dailyPace: 0,
        idealDailyPace: Math.max(0, orcamentoDiario),
        projectedRemainingSpend: 0,
        projectedEndBalance: disponivel,
        suggestedDailyTrim: 0,
      };
    }

    const safeElapsed = Math.max(1, diasDecorridos);
    const safeRemaining = Math.max(0, diasRestantes);
    const dailyPace = gastosVariaveisAteHoje / safeElapsed;
    const projectedRemainingSpend = dailyPace * safeRemaining;
    const projectedEndBalance = disponivel - projectedRemainingSpend;

    let status: MonthForecastResult['status'] = 'on_track';
    if (projectedEndBalance < 0) {
      status = 'over_pace';
    } else if (projectedEndBalance <= totalEntradas * 0.05) {
      status = 'tight';
    }

    const suggestedDailyTrim =
      status === 'over_pace' ? Math.abs(projectedEndBalance) / Math.max(1, safeRemaining) : 0;

    return {
      status,
      dailyPace,
      idealDailyPace: Math.max(0, orcamentoDiario),
      projectedRemainingSpend,
      projectedEndBalance,
      suggestedDailyTrim,
    };
  }

  if (isPastMonth) {
    if (totalEntradas <= 0 && gastosVariaveisAteHoje <= 0 && Math.abs(disponivel) < 0.005) {
      return {
        status: 'insufficient_data',
        dailyPace: 0,
        idealDailyPace: 0,
        projectedRemainingSpend: 0,
        projectedEndBalance: 0,
        suggestedDailyTrim: 0,
      };
    }

    return {
      status: 'closed',
      dailyPace: gastosVariaveisAteHoje / Math.max(1, diasDecorridos),
      idealDailyPace: 0,
      projectedRemainingSpend: 0,
      projectedEndBalance: disponivel,
      suggestedDailyTrim: 0,
    };
  }

  // Mês futuro
  if (totalEntradas <= 0 && Math.abs(disponivel) < 0.005) {
    return {
      status: 'insufficient_data',
      dailyPace: 0,
      idealDailyPace: 0,
      projectedRemainingSpend: 0,
      projectedEndBalance: 0,
      suggestedDailyTrim: 0,
    };
  }

  return {
    status: 'planned',
    dailyPace: 0,
    idealDailyPace: Math.max(0, orcamentoDiario),
    projectedRemainingSpend: 0,
    projectedEndBalance: disponivel,
    suggestedDailyTrim: 0,
  };
}
