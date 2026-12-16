import { CATEGORIES, CATEGORY_MAP } from '../data/initialData';
import { extractMerchantKey, normalizeDescription } from '../services/categorizer';
import { CategoryKey, Expense, ExtraIncome, Investment, MonthPlan } from '../types';
import { resolveEffectivePlanAmounts, summarizeMonthIncomes } from './budgetMath';
import {
  formatMonthLabel,
  getCurrentMonthKey,
  getDaysInMonth,
  getTodayISO,
  shiftMonth,
} from './format';
import { MaxMood } from '../components/max/maxBrain';
import {
  loadMaxBrainMemory,
  MaxBrainMemory,
} from './smartMerchantClassifier';
import {
  analyzeMonthlySpendingIntelligence,
  evaluateWatchlist,
  WatchlistIconKey,
  WatchlistItem,
  WatchlistStatus,
} from './watchlist';

export const RECAP_SEEN_PREFIX = 'meu-controle-recap-seen-';
export const RECAP_SEEN_EVENT = 'meu-controle-recap-seen';

export function getRecapSeenKey(monthKey: string): string {
  return `${RECAP_SEEN_PREFIX}${monthKey}`;
}

export function isMonthlyRecapSeen(monthKey: string): boolean {
  if (typeof window === 'undefined' || !monthKey) return true;
  try {
    return window.localStorage.getItem(getRecapSeenKey(monthKey)) === '1';
  } catch {
    return true;
  }
}

export function markMonthlyRecapSeen(monthKey: string): void {
  if (typeof window === 'undefined' || !monthKey) return;
  try {
    window.localStorage.setItem(getRecapSeenKey(monthKey), '1');
    window.dispatchEvent(new CustomEvent(RECAP_SEEN_EVENT, { detail: monthKey }));
  } catch {
    // ignora falha de armazenamento privado
  }
}

export type RecapRaceGrade = 'P1 • Pódio' | 'Volta Rápida' | 'Ritmo Firme' | 'Pit Stop';

export type RecapBadgeId =
  | 'podio_cdi'
  | 'box_em_dia'
  | 'saldo_azul'
  | 'volta_rapida'
  | 'viloes_controle'
  | 'firme_no_box';

export interface RecapTopHabit {
  id: string;
  label: string;
  shortLabel: string;
  emoji: string;
  icon: WatchlistIconKey;
  totalSpent: number;
  count: number;
  avgTicket: number;
  sharePercent: number;
}

export interface RecapWatchlistHighlight {
  label: string;
  totalSpent: number;
  count: number;
  status: WatchlistStatus;
  monthlyLimit: number | null;
  percentOfLimit: number | null;
  isAutoDetected: boolean;
}

export interface RecapWeekdayHighlight {
  label: string;
  percent: number;
  total: number;
}

export interface RecapBiggestExpense {
  description: string;
  amount: number;
}

export interface RecapBadge {
  id: RecapBadgeId;
  emoji: string;
  label: string;
  description: string;
}

export interface MonthlyRecapCategoryHighlight {
  key: CategoryKey;
  name: string;
  amount: number;
  percent: number;
}

export interface MonthlyRecapControlledCategory {
  key: CategoryKey;
  name: string;
  spent: number;
  limit: number;
  usagePercent: number;
}

export interface MonthlyRecapData {
  monthKey: string;
  monthLabel: string;
  monthOnlyName: string;
  isPreview: boolean;
  hasData: boolean;
  totalEntradas: number;
  totalGastos: number;
  saldoFinal: number;
  taxaEconomia: number;
  totalInvestido: number;
  metaInvestimento: number;
  investimentoPercent: number;
  bateuMetaInvestimento: boolean;
  contasPendentes: number;
  maiorCategoria: MonthlyRecapCategoryHighlight | null;
  categoriaDestaque: MonthlyRecapControlledCategory | null;
  comparativoMesAnterior: number | null;
  topHabits: RecapTopHabit[];
  maxSpendingNarrative: string | null;
  watchlistHighlight: RecapWatchlistHighlight | null;
  busiestWeekday: RecapWeekdayHighlight | null;
  zeroSpendStreak: number;
  biggestExpense: RecapBiggestExpense | null;
  raceGrade: RecapRaceGrade;
  mood: MaxMood;
  verdictMessage: string;
  badges: RecapBadge[];
}

function formatMonthWithDe(monthKey: string): { full: string; monthOnly: string } {
  const raw = formatMonthLabel(monthKey);
  const parts = raw.split(' ');
  if (parts.length >= 2) {
    return {
      monthOnly: parts[0],
      full: `${parts[0]} de ${parts[1]}`,
    };
  }
  return { monthOnly: raw, full: raw };
}

function monthHasMovements(
  monthKey: string,
  allExpenses: Expense[],
  allExtraIncomes: ExtraIncome[],
  allInvestments: Investment[]
): boolean {
  return (
    allExpenses.some((e) => !e.deletedAt && e.date.slice(0, 7) === monthKey) ||
    allExtraIncomes.some((i) => !i.deletedAt && i.date.slice(0, 7) === monthKey) ||
    allInvestments.some((inv) => !inv.deletedAt && inv.date.slice(0, 7) === monthKey)
  );
}

/**
 * Escolhe o mês-alvo da Retrospectiva:
 * 1) Se o usuário está visualizando um mês já fechado com dados, usa ele;
 * 2) Senão, tenta o mês anterior ao atual (fechado);
 * 3) Senão, procura o último mês fechado com dados;
 * 4) Por fim, gera uma prévia do mês selecionado/atual.
 */
export function resolveTargetRecapMonth(params: {
  selectedMonth: string;
  currentMonthKey: string;
  allExpenses: Expense[];
  allExtraIncomes: ExtraIncome[];
  allInvestments: Investment[];
}): { monthKey: string; isPreview: boolean } {
  const { selectedMonth, currentMonthKey, allExpenses, allExtraIncomes, allInvestments } = params;

  if (
    selectedMonth < currentMonthKey &&
    monthHasMovements(selectedMonth, allExpenses, allExtraIncomes, allInvestments)
  ) {
    return { monthKey: selectedMonth, isPreview: false };
  }

  const prevMonth = shiftMonth(currentMonthKey, -1);
  if (monthHasMovements(prevMonth, allExpenses, allExtraIncomes, allInvestments)) {
    return { monthKey: prevMonth, isPreview: false };
  }

  const closedMonths = new Set<string>();
  for (const e of allExpenses) {
    if (!e.deletedAt) {
      const m = e.date.slice(0, 7);
      if (m < currentMonthKey) closedMonths.add(m);
    }
  }
  for (const i of allExtraIncomes) {
    if (!i.deletedAt) {
      const m = i.date.slice(0, 7);
      if (m < currentMonthKey) closedMonths.add(m);
    }
  }
  for (const inv of allInvestments) {
    if (!inv.deletedAt) {
      const m = inv.date.slice(0, 7);
      if (m < currentMonthKey) closedMonths.add(m);
    }
  }

  const sortedClosed = Array.from(closedMonths).sort((a, b) => b.localeCompare(a));
  if (sortedClosed.length > 0) {
    return { monthKey: sortedClosed[0], isPreview: false };
  }

  return { monthKey: selectedMonth || currentMonthKey, isPreview: true };
}

export interface BuildMonthlyRecapInput {
  monthKey: string;
  isPreview: boolean;
  allExpenses: Expense[];
  allExtraIncomes: ExtraIncome[];
  allInvestments: Investment[];
  planForMonth: MonthPlan;
  watchlistItems?: WatchlistItem[];
  brainMemory?: MaxBrainMemory;
  todayIso?: string;
}

const WEEKDAY_NAMES_PT = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];

export function buildMonthlyRecap(input: BuildMonthlyRecapInput): MonthlyRecapData {
  const {
    monthKey,
    isPreview,
    allExpenses,
    allExtraIncomes,
    allInvestments,
    planForMonth,
    watchlistItems = [],
    brainMemory = loadMaxBrainMemory(),
    todayIso = getTodayISO(),
  } = input;

  const { full: monthLabel, monthOnly: monthOnlyName } = formatMonthWithDe(monthKey);

  const monthExpenses = allExpenses.filter((e) => !e.deletedAt && e.date.slice(0, 7) === monthKey);
  const monthIncomes = allExtraIncomes.filter(
    (i) => !i.deletedAt && i.date.slice(0, 7) === monthKey
  );
  const monthInvestments = allInvestments.filter(
    (inv) => !inv.deletedAt && inv.date.slice(0, 7) === monthKey
  );

  const hasData =
    monthExpenses.length > 0 || monthIncomes.length > 0 || monthInvestments.length > 0;

  const incomeSummary = summarizeMonthIncomes(monthIncomes, planForMonth.salary);
  const totalEntradas = incomeSummary.total;

  const byCat: Record<CategoryKey, number> = { fixas: 0, rotina: 0, lazer: 0 };
  let contasPendentes = 0;
  for (const exp of monthExpenses) {
    byCat[exp.category] += exp.amount;
    if (exp.status === 'pendente') {
      contasPendentes += 1;
    }
  }

  const totalGastos = byCat.fixas + byCat.rotina + byCat.lazer;
  const saldoFinal = totalEntradas - totalGastos;
  const taxaEconomia =
    totalEntradas > 0 ? Math.round(((totalEntradas - totalGastos) / totalEntradas) * 100) : 0;

  const effectivePlan = resolveEffectivePlanAmounts(planForMonth, totalEntradas);
  const metaInvestimento = effectivePlan.investmentGoal;
  const totalInvestido = monthInvestments.reduce((acc, inv) => acc + inv.amount, 0);
  const investimentoPercent =
    metaInvestimento > 0
      ? Math.min(999, Math.round((totalInvestido / metaInvestimento) * 100))
      : totalInvestido > 0
        ? 100
        : 0;
  const bateuMetaInvestimento = metaInvestimento > 0 && totalInvestido >= metaInvestimento;

  // Maior categoria de gasto
  let maiorCategoria: MonthlyRecapCategoryHighlight | null = null;
  if (totalGastos > 0) {
    const sortedCats = CATEGORIES.map((c) => ({
      key: c.key,
      name: c.shortLabel,
      amount: byCat[c.key],
      percent: Math.round((byCat[c.key] / totalGastos) * 100),
    })).sort((a, b) => b.amount - a.amount);

    if (sortedCats[0] && sortedCats[0].amount > 0) {
      maiorCategoria = sortedCats[0];
    }
  }

  // Categoria mais controlada dentro do limite
  let categoriaDestaque: MonthlyRecapControlledCategory | null = null;
  if (hasData) {
    const candidates = CATEGORIES.map((c) => {
      const spent = byCat[c.key];
      const limit = effectivePlan.limits[c.key] || 0;
      const usagePercent =
        limit > 0 ? Math.round((spent / limit) * 100) : spent > 0 ? 100 : 0;
      return {
        key: c.key,
        name: CATEGORY_MAP[c.key].shortLabel,
        spent,
        limit,
        usagePercent,
      };
    });

    const preferred = candidates
      .filter((c) => c.limit > 0 && c.spent <= c.limit)
      .sort((a, b) => {
        // Evita repetir a maior categoria se houver outra confortável
        if (maiorCategoria && a.key === maiorCategoria.key && b.key !== maiorCategoria.key) {
          return 1;
        }
        if (maiorCategoria && b.key === maiorCategoria.key && a.key !== maiorCategoria.key) {
          return -1;
        }
        return a.usagePercent - b.usagePercent;
      });

    if (preferred[0]) {
      categoriaDestaque = preferred[0];
    } else {
      const sortedLowest = [...candidates].sort((a, b) => a.spent - b.spent);
      categoriaDestaque = sortedLowest[0] ?? null;
    }
  }

  // Comparativo com o mês imediatamente anterior ao mês analisado
  const prevToTarget = shiftMonth(monthKey, -1);
  const prevMonthExpenses = allExpenses.filter(
    (e) => !e.deletedAt && e.date.slice(0, 7) === prevToTarget
  );
  const prevMonthSpent = prevMonthExpenses.reduce((acc, e) => acc + e.amount, 0);

  const comparativoMesAnterior =
    prevMonthSpent > 0 && totalGastos > 0
      ? Math.round(((totalGastos - prevMonthSpent) / prevMonthSpent) * 100)
      : null;

  // Telemetria inteligente de hábitos & Pódio (Top 3)
  const spendingIntelligence = analyzeMonthlySpendingIntelligence(
    monthExpenses,
    prevMonthExpenses,
    watchlistItems,
    brainMemory
  );
  const topHabits: RecapTopHabit[] = spendingIntelligence.rankedHabits.slice(0, 3).map((h) => ({
    id: h.id,
    label: h.label,
    shortLabel: h.shortLabel,
    emoji: h.emoji,
    icon: h.icon,
    totalSpent: h.totalSpent,
    count: h.count,
    avgTicket: h.avgTicket,
    sharePercent: h.sharePercent,
  }));
  const maxSpendingNarrative = spendingIntelligence.maxNarrative || null;

  // Telemetria 1: Destaque da Watchlist ou estabelecimento/hábito mais repetido
  const evaluatedWatchlist = evaluateWatchlist(
    watchlistItems,
    monthExpenses,
    prevMonthExpenses,
    brainMemory
  );
  let watchlistHighlight: RecapWatchlistHighlight | null = null;
  if (evaluatedWatchlist.length > 0) {
    const statusWeight = (s: WatchlistStatus) =>
      s === 'exceeded' ? 3 : s === 'warning' ? 2 : 1;
    const withSpend = [...evaluatedWatchlist]
      .filter((e) => e.count > 0)
      .sort((a, b) => {
        const sw = statusWeight(b.status) - statusWeight(a.status);
        if (sw !== 0) return sw;
        if (b.totalSpent !== a.totalSpent) return b.totalSpent - a.totalSpent;
        return b.count - a.count;
      });
    const picked = withSpend[0] ?? evaluatedWatchlist[0];
    watchlistHighlight = {
      label: picked.item.label,
      totalSpent: picked.totalSpent,
      count: picked.count,
      status: picked.status,
      monthlyLimit: picked.item.monthlyLimit,
      percentOfLimit: picked.percentOfLimit,
      isAutoDetected: false,
    };
  } else if (monthExpenses.length > 0) {
    const grouped = new Map<string, { label: string; count: number; totalSpent: number }>();
    for (const exp of monthExpenses) {
      const key = extractMerchantKey(exp.description) || normalizeDescription(exp.description) || exp.description.trim();
      const existing = grouped.get(key);
      if (existing) {
        existing.count += 1;
        existing.totalSpent += exp.amount;
      } else {
        grouped.set(key, {
          label: exp.description.trim() || key,
          count: 1,
          totalSpent: exp.amount,
        });
      }
    }
    const topHabit = Array.from(grouped.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return b.totalSpent - a.totalSpent;
    })[0];
    if (topHabit) {
      watchlistHighlight = {
        label: topHabit.label,
        totalSpent: Math.round(topHabit.totalSpent * 100) / 100,
        count: topHabit.count,
        status: 'ok',
        monthlyLimit: null,
        percentOfLimit: null,
        isAutoDetected: true,
      };
    }
  }

  // Telemetria 2: Dia da semana com maior volume de gastos (calendário local)
  let busiestWeekday: RecapWeekdayHighlight | null = null;
  if (totalGastos > 0) {
    const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
    for (const exp of monthExpenses) {
      const [y, m, d] = exp.date.split('-').map(Number);
      if (!y || !m || !d) continue;
      const dayIdx = new Date(y, m - 1, d).getDay();
      weekdayTotals[dayIdx] += exp.amount;
    }
    let bestIdx = 0;
    for (let idx = 1; idx < 7; idx++) {
      if (weekdayTotals[idx] > weekdayTotals[bestIdx]) {
        bestIdx = idx;
      }
    }
    if (weekdayTotals[bestIdx] > 0) {
      busiestWeekday = {
        label: WEEKDAY_NAMES_PT[bestIdx],
        percent: Math.round((weekdayTotals[bestIdx] / totalGastos) * 100),
        total: Math.round(weekdayTotals[bestIdx] * 100) / 100,
      };
    }
  }

  // Telemetria 3: Maior sequência de dias seguidos sem nenhum gasto variável
  let zeroSpendStreak = 0;
  if (hasData) {
    const daysInTargetMonth = getDaysInMonth(monthKey);
    const currentMonthKey = getCurrentMonthKey();
    const todayDay = Number(todayIso.slice(8, 10)) || daysInTargetMonth;
    const maxDay =
      monthKey < currentMonthKey
        ? daysInTargetMonth
        : monthKey === currentMonthKey
          ? Math.min(daysInTargetMonth, todayDay)
          : 0;

    if (maxDay > 0) {
      const activeSpendDays = new Set<number>();
      for (const exp of monthExpenses) {
        if (exp.category === 'fixas' || exp.recurringId || exp.installmentGroupId) {
          continue;
        }
        const dayNum = Number(exp.date.slice(8, 10));
        if (dayNum >= 1 && dayNum <= maxDay) {
          activeSpendDays.add(dayNum);
        }
      }
      let currentRun = 0;
      for (let day = 1; day <= maxDay; day++) {
        if (activeSpendDays.has(day)) {
          currentRun = 0;
        } else {
          currentRun += 1;
          if (currentRun > zeroSpendStreak) {
            zeroSpendStreak = currentRun;
          }
        }
      }
    }
  }

  // Telemetria 4: Maior lançamento individual do mês
  let biggestExpense: RecapBiggestExpense | null = null;
  for (const exp of monthExpenses) {
    if (!biggestExpense || exp.amount > biggestExpense.amount) {
      biggestExpense = {
        description: exp.description,
        amount: exp.amount,
      };
    }
  }

  // Classificação da Corrida (sempre motivadora, nunca punitiva)
  let raceGrade: RecapRaceGrade;
  let mood: MaxMood;
  let verdictMessage: string;

  if (saldoFinal < 0) {
    raceGrade = 'Pit Stop';
    mood = 'pitstop';
    verdictMessage = isPreview
      ? 'Algumas curvas pesaram até aqui, mas ainda dá tempo de ajustar a rota antes da bandeirada!'
      : 'Mês de ajuste no box! O importante é enxergar onde pesou para entrar no próximo mês mais leve.';
  } else if (saldoFinal > 0 && (bateuMetaInvestimento || taxaEconomia >= 15)) {
    raceGrade = 'P1 • Pódio';
    mood = 'celebrating';
    verdictMessage = bateuMetaInvestimento
      ? 'Corrida impecável! Você fechou no azul e ainda colocou sua meta de investimento no pódio.'
      : 'Ritmo de campeão! Sobrou uma boa folga no fim do mês — que tal guardar uma parte no CDI?';
  } else if (saldoFinal > 0 && contasPendentes === 0) {
    raceGrade = 'Volta Rápida';
    mood = 'calm';
    verdictMessage =
      'Pista limpa e zero pendências! Você manteve o controle das contas e fechou o mês no azul.';
  } else {
    raceGrade = 'Ritmo Firme';
    mood = 'hero';
    verdictMessage =
      'Você manteve o carro na pista e fechou o mês sem estourar! Cada mês no controle conta pontos.';
  }

  // Conquistas desbloqueadas (até 3)
  const unlocked: RecapBadge[] = [];
  if (bateuMetaInvestimento) {
    unlocked.push({
      id: 'podio_cdi',
      emoji: '🏆',
      label: 'Pódio CDI',
      description: 'Bateu 100% da meta mensal de investimento',
    });
  }
  if (hasData && contasPendentes === 0) {
    unlocked.push({
      id: 'box_em_dia',
      emoji: '✅',
      label: 'Box em Dia',
      description: 'Todas as contas do mês quitadas',
    });
  }
  if (hasData && totalEntradas > 0 && saldoFinal > 0) {
    unlocked.push({
      id: 'saldo_azul',
      emoji: '🛡️',
      label: 'Saldo no Azul',
      description: 'Gastou menos do que entrou no mês',
    });
  }
  if (comparativoMesAnterior !== null && comparativoMesAnterior < 0) {
    unlocked.push({
      id: 'volta_rapida',
      emoji: '⚡',
      label: 'Volta Mais Rápida',
      description: `Gastou ${Math.abs(comparativoMesAnterior)}% menos que no mês anterior`,
    });
  }

  const watchlistWithLimits = evaluatedWatchlist.filter(
    (e) => e.item.monthlyLimit && e.item.monthlyLimit > 0
  );
  if (
    hasData &&
    watchlistWithLimits.length > 0 &&
    watchlistWithLimits.every((e) => e.status !== 'exceeded')
  ) {
    unlocked.push({
      id: 'viloes_controle',
      emoji: '🎯',
      label: 'Vilões sob Controle',
      description: 'Nenhum hábito monitorado ultrapassou o teto do mês',
    });
  }
  if (hasData && zeroSpendStreak >= 3) {
    unlocked.push({
      id: 'firme_no_box',
      emoji: '🧊',
      label: 'Firme no Box',
      description: `${zeroSpendStreak} dias seguidos sem nenhum gasto variável`,
    });
  }

  return {
    monthKey,
    monthLabel,
    monthOnlyName,
    isPreview,
    hasData,
    totalEntradas,
    totalGastos,
    saldoFinal,
    taxaEconomia,
    totalInvestido,
    metaInvestimento,
    investimentoPercent,
    bateuMetaInvestimento,
    contasPendentes,
    maiorCategoria,
    categoriaDestaque,
    comparativoMesAnterior,
    topHabits,
    maxSpendingNarrative,
    watchlistHighlight,
    busiestWeekday,
    zeroSpendStreak,
    biggestExpense,
    raceGrade,
    mood,
    verdictMessage,
    badges: unlocked.slice(0, 4),
  };
}
