import { extractMerchantKey, normalizeDescription } from '../services/categorizer';
import {
  BudgetMode,
  CategoryKey,
  Expense,
  ExtraIncome,
  IncomeTag,
  MonthPlan,
  RecurringExpense,
} from '../types';

export const INCOME_TAGS: IncomeTag[] = [
  'Salário',
  'Adiantamento',
  'Extra',
  '13º / Férias',
  'Outros',
];

export function normalizeIncomeTag(raw: unknown): IncomeTag {
  if (typeof raw === 'string' && INCOME_TAGS.includes(raw as IncomeTag)) {
    return raw as IncomeTag;
  }
  return 'Extra';
}

export function inferIncomeTagFromDescription(description: string): IncomeTag {
  const norm = normalizeDescription(description);
  if (/\b(?:13|DECIMO|FERIAS)\b/.test(norm)) return '13º / Férias';
  if (/\b(?:ADIANT|ADIANTAMENTO|VALE)\b/.test(norm)) return 'Adiantamento';
  if (/\b(?:SALARIO|PAGTO\s+SAL|FOLHA|REMUNERACAO|PROVENTOS)\b/.test(norm)) return 'Salário';
  if (/\b(?:FREELA|EXTRA|BONUS|COMISSAO)\b/.test(norm)) return 'Extra';
  return 'Outros';
}

/**
 * Converte um MonthPlan (que pode estar em R$ fixos ou % das entradas)
 * em um MonthPlan efetivo em Reais (R$) com base nas entradas totais do mês.
 */
export function resolveEffectivePlanAmounts(
  plan: MonthPlan,
  totalIncomeMonth: number
): MonthPlan {
  const mode: BudgetMode = plan.budgetMode === 'percent' ? 'percent' : 'fixed';
  if (mode === 'fixed') {
    return {
      salary: 0,
      budgetMode: 'fixed',
      investmentGoal: Math.max(0, plan.investmentGoal || 0),
      limits: {
        fixas: Math.max(0, plan.limits.fixas || 0),
        rotina: Math.max(0, plan.limits.rotina || 0),
        lazer: Math.max(0, plan.limits.lazer || 0),
      },
    };
  }

  const base = Math.max(0, totalIncomeMonth);
  const toReais = (pct: number) => Math.round(((Math.max(0, pct) || 0) / 100) * base * 100) / 100;

  return {
    salary: 0,
    budgetMode: 'percent',
    investmentGoal: toReais(plan.investmentGoal),
    limits: {
      fixas: toReais(plan.limits.fixas),
      rotina: toReais(plan.limits.rotina),
      lazer: toReais(plan.limits.lazer),
    },
  };
}

/**
 * Soma todas as entradas válidas do mês (recebidas + previstas + eventual salary residual pré-v5).
 */
export function summarizeMonthIncomes(
  monthIncomes: ExtraIncome[],
  legacyPlanSalary = 0
): {
  total: number;
  received: number;
  predicted: number;
} {
  let received = Math.max(0, legacyPlanSalary || 0);
  let predicted = 0;

  for (const inc of monthIncomes) {
    if (inc.deletedAt) continue;
    if (inc.status === 'previsto') {
      predicted += inc.amount;
    } else {
      received += inc.amount;
    }
  }

  return {
    total: received + predicted,
    received,
    predicted,
  };
}

/**
 * Calcula a nova média estimada de uma conta variável usando os últimos até 3 pagamentos reais.
 */
export function computeRollingVariableEstimate(
  allExpenses: Expense[],
  recurringId: string,
  settledExpenseId: string,
  settledRealAmount: number
): number {
  const historicalPaid = allExpenses
    .filter(
      (e) =>
        !e.deletedAt &&
        e.recurringId === recurringId &&
        e.id !== settledExpenseId &&
        e.status !== 'pendente' &&
        !e.isEstimated &&
        e.amount > 0
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 2)
    .map((e) => e.amount);

  const sample = [settledRealAmount, ...historicalPaid];
  const avg = sample.reduce((acc, v) => acc + v, 0) / sample.length;
  return Math.max(1, Math.round(avg));
}

function tokenizeWords(raw: string): string[] {
  return normalizeDescription(raw)
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['CONTA', 'PAGTO', 'BOLETO', 'PIX', 'MES', 'FIXA'].includes(w));
}

/**
 * Encontra a melhor conta `A pagar` do mesmo mês (`YYYY-MM`) para conciliar automaticamente
 * um item do extrato bancário (sem duplicar lançamento).
 */
export function findMatchingPendingExpense(
  statementItem: {
    date: string;
    description: string;
    rawDescription: string;
    merchantKey: string;
    category: CategoryKey;
    amount: number;
  },
  pendingExpensesInMonth: Expense[],
  recurringMap: Map<string, RecurringExpense>,
  alreadyMatchedIds: Set<string>
): Expense | null {
  const monthKey = statementItem.date.slice(0, 7);
  const candidates = pendingExpensesInMonth.filter(
    (e) =>
      !e.deletedAt &&
      e.status === 'pendente' &&
      e.date.slice(0, 7) === monthKey &&
      !alreadyMatchedIds.has(e.id)
  );
  if (candidates.length === 0) return null;

  const normTx = normalizeDescription(`${statementItem.rawDescription} ${statementItem.description}`);
  const txMerchant = statementItem.merchantKey || extractMerchantKey(statementItem.rawDescription);
  const txTokens = tokenizeWords(`${statementItem.description} ${txMerchant}`);

  let bestMatch: Expense | null = null;
  let bestScore = 0;

  for (const exp of candidates) {
    let score = 0;
    const rec = exp.recurringId ? recurringMap.get(exp.recurringId) : undefined;

    // 1. Match explícito por matchKeywords do modelo recorrente (maior prioridade)
    if (rec?.matchKeywords && rec.matchKeywords.length > 0) {
      for (const kw of rec.matchKeywords) {
        const cleanKw = normalizeDescription(kw).trim();
        if (cleanKw.length >= 2 && normTx.includes(cleanKw)) {
          score = Math.max(score, 100);
          break;
        }
      }
    }

    // 2. Match por merchantKey ou descrição normalizada
    const expMerchant = extractMerchantKey(exp.description);
    const normExp = normalizeDescription(exp.description);
    if (txMerchant && expMerchant && (txMerchant === expMerchant || normTx.includes(expMerchant) || normExp.includes(txMerchant))) {
      if (expMerchant.length >= 3) {
        score = Math.max(score, 85);
      }
    }

    // 3. Mesma categoria + alta similaridade de palavras significativas (ou valor muito próximo)
    const expTokens = tokenizeWords(exp.description);
    if (txTokens.length > 0 && expTokens.length > 0) {
      const overlap = expTokens.filter((t) =>
        txTokens.some((txT) => txT === t || (t.length >= 4 && txT.includes(t)) || (txT.length >= 4 && t.includes(txT)))
      ).length;

      if (overlap > 0) {
        const ratio = overlap / Math.min(expTokens.length, txTokens.length);
        if (exp.category === statementItem.category && ratio >= 0.5) {
          score = Math.max(score, 70 + Math.round(ratio * 10));
        } else if (ratio >= 0.75) {
          score = Math.max(score, 65);
        }
      }
    }

    // Desempate por proximidade de valor
    if (score >= 65 && exp.amount > 0) {
      const relDiff = Math.abs(exp.amount - statementItem.amount) / exp.amount;
      if (relDiff <= 0.25) {
        score += 5;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = exp;
    }
  }

  return bestScore >= 65 ? bestMatch : null;
}
