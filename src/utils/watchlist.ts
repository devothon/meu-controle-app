import { useCallback, useEffect, useState } from 'react';
import { CATEGORY_MAP } from '../data/initialData';
import { checkIgnoredMovement } from '../services/categorizer';
import { Expense } from '../types';
import { formatCurrency, generateUUID } from './format';
import {
  classifyExpenseSmartDomain,
  detectSmartDomainFromLabel,
  evaluateTargetMatch,
  loadMaxBrainMemory,
  MaxBrainMemory,
  normalizeMerchantText,
  SMART_DOMAIN_LIST,
  SMART_DOMAINS,
  SmartDomainId,
  WatchlistIconKey,
} from './smartMerchantClassifier';

export type { WatchlistIconKey } from './smartMerchantClassifier';

export const WATCHLIST_STORAGE_KEY = 'meu-controle-watchlist-v1';
export const WATCHLIST_CHANGE_EVENT = 'meu-controle-watchlist-change';

export type WatchlistStatus = 'ok' | 'warning' | 'exceeded';

export interface WatchlistItem {
  id: string;
  label: string;
  keywords: string[];
  monthlyLimit: number | null;
  icon: WatchlistIconKey;
  createdAt: string;
  domainId?: SmartDomainId;
  excludeKeywords?: string[];
}

export interface NewWatchlistInput {
  label: string;
  keywords: string[];
  monthlyLimit: number | null;
  icon: WatchlistIconKey;
  domainId?: SmartDomainId;
  excludeKeywords?: string[];
}

export interface EvaluatedWatchlistItem {
  item: WatchlistItem;
  effectiveTargetId: string;
  totalSpent: number;
  count: number;
  avgTicket: number;
  matchedExpenses: Expense[];
  prevMonthTotal: number;
  deltaPercent: number | null;
  percentOfLimit: number | null;
  status: WatchlistStatus;
}

export interface WatchlistPreset {
  id: string;
  domainId: SmartDomainId;
  label: string;
  shortLabel: string;
  shortChip: string;
  emoji: string;
  keywords: string[];
  excludeKeywords: string[];
  icon: WatchlistIconKey;
  featuredInQuickChips: boolean;
}

export interface SmartHabitInsight {
  id: string;
  targetId: string;
  domainId: SmartDomainId | null;
  label: string;
  shortLabel: string;
  emoji: string;
  icon: WatchlistIconKey;
  keywords: string[];
  excludeKeywords: string[];
  totalSpent: number;
  count: number;
  avgTicket: number;
  sharePercent: number;
  prevMonthTotal: number;
  deltaPercent: number | null;
  matchedExpenses: Expense[];
  isPinnedWatchlist: boolean;
  pinnedWatchlistItem: WatchlistItem | null;
}

export interface MonthlySpendingIntelligence {
  rankedHabits: SmartHabitInsight[];
  topHabit: SmartHabitInsight | null;
  biggestIncrease: SmartHabitInsight | null;
  totalValidExpenses: number;
  maxNarrative: string;
}

export const WATCHLIST_PRESETS: WatchlistPreset[] = SMART_DOMAIN_LIST.map((domain) => ({
  id: domain.id,
  domainId: domain.id,
  label: domain.label,
  shortLabel: domain.shortLabel,
  shortChip: domain.shortChip,
  emoji: domain.emoji,
  keywords: [...domain.keywords],
  excludeKeywords: [...domain.excludeKeywords],
  icon: domain.icon,
  featuredInQuickChips: domain.featuredInQuickChips,
}));

const VALID_ICONS = new Set<WatchlistIconKey>([
  'utensils',
  'car',
  'coffee',
  'shopping',
  'gamepad',
  'bag',
  'tv',
  'flame',
  'target',
  'fuel',
  'pill',
]);

const INVOICE_PAYMENT_RE = /^(?:pag(?:amento|to)?\s+(?:de\s+)?fatura|pagamento\s+recebido)\b/i;

function roundMoney(val: number): number {
  return Math.round((Number.isFinite(val) ? val : 0) * 100) / 100;
}

function sortExpensesRecentFirst(list: Expense[]): Expense[] {
  return [...list].sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    return b.amount - a.amount;
  });
}

/**
 * Ignora registros deletados, zerados ou movimentações internas/aplicações/pagamento de fatura.
 */
export function isIgnoredInternalExpense(exp: Expense): boolean {
  if (exp.deletedAt || !Number.isFinite(exp.amount) || exp.amount <= 0) return true;
  if (checkIgnoredMovement(exp.description).ignored) return true;
  const norm = exp.description
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (INVOICE_PAYMENT_RE.test(norm)) return true;
  return false;
}

export function resolveWatchlistDomainId(
  item: Pick<WatchlistItem, 'domainId' | 'label'>
): SmartDomainId | null {
  if (item.domainId && SMART_DOMAINS[item.domainId]) {
    return item.domainId;
  }
  return detectSmartDomainFromLabel(item.label)?.id ?? null;
}

export function parseWatchlistKeywords(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;\n]+/)) {
    const trimmed = part.trim();
    const norm = normalizeMerchantText(trimmed) || trimmed.toLowerCase();
    if (!trimmed || !norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(trimmed);
  }
  return out;
}

export function loadWatchlistItems(): WatchlistItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
      .map((entry) => {
        const iconRaw = String(entry.icon || 'flame') as WatchlistIconKey;
        const limitRaw = Number(entry.monthlyLimit);
        const monthlyLimit =
          Number.isFinite(limitRaw) && limitRaw > 0 ? roundMoney(limitRaw) : null;
        const keywords = Array.isArray(entry.keywords)
          ? entry.keywords.map((k) => String(k).trim()).filter(Boolean)
          : [];
        const rawDomainId =
          typeof entry.domainId === 'string' && entry.domainId in SMART_DOMAINS
            ? (entry.domainId as SmartDomainId)
            : undefined;
        const excludeKeywords = Array.isArray(entry.excludeKeywords)
          ? entry.excludeKeywords.map((k) => String(k).trim()).filter(Boolean)
          : undefined;

        return {
          id: typeof entry.id === 'string' && entry.id ? entry.id : generateUUID(),
          label:
            typeof entry.label === 'string' && entry.label.trim()
              ? entry.label.trim()
              : 'Hábito monitorado',
          keywords,
          monthlyLimit,
          icon: VALID_ICONS.has(iconRaw) ? iconRaw : 'flame',
          createdAt:
            typeof entry.createdAt === 'string' && entry.createdAt
              ? entry.createdAt
              : new Date().toISOString(),
          ...(rawDomainId ? { domainId: rawDomainId } : {}),
          ...(excludeKeywords ? { excludeKeywords } : {}),
        };
      })
      .filter((item) => item.keywords.length > 0);
  } catch {
    return [];
  }
}

function persistWatchlistItems(items: WatchlistItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(WATCHLIST_CHANGE_EVENT));
  } catch {
    // ignora falha de armazenamento privado/quota
  }
}

function matchesCustomItemExpense(
  exp: Expense,
  item: WatchlistItem,
  effectiveTargetId: string,
  effectiveExcludes: string[],
  brainMemory: MaxBrainMemory
): boolean {
  const catLabel = CATEGORY_MAP[exp.category]?.label ?? '';
  const evalResult = evaluateTargetMatch({
    targetId: effectiveTargetId,
    expenseId: exp.id,
    rawDescription: exp.description,
    extraSearchText: `${catLabel} ${exp.category}`,
    keywords: item.keywords,
    excludeKeywords: effectiveExcludes,
    memory: brainMemory,
  });
  return evalResult.matched;
}

/**
 * Avalia os itens da Watchlist contra os gastos do mês selecionado (e do mês anterior opcional)
 * respeitando regras de exclusão, inteligência por prefixo e memória treinada do Max.
 */
export function evaluateWatchlist(
  items: WatchlistItem[],
  expensesOfMonth: Expense[],
  prevMonthExpenses: Expense[] = [],
  brainMemory: MaxBrainMemory = loadMaxBrainMemory()
): EvaluatedWatchlistItem[] {
  if (items.length === 0) return [];

  const validCurrent = expensesOfMonth.filter((exp) => !isIgnoredInternalExpense(exp));
  const validPrev = prevMonthExpenses.filter((exp) => !isIgnoredInternalExpense(exp));

  return items.map((item) => {
    const resolvedDomainId = resolveWatchlistDomainId(item);
    const domainDef = resolvedDomainId ? SMART_DOMAINS[resolvedDomainId] : null;
    const effectiveTargetId = resolvedDomainId ?? item.id;
    const effectiveExcludes =
      item.excludeKeywords && item.excludeKeywords.length > 0
        ? item.excludeKeywords
        : domainDef
          ? domainDef.excludeKeywords
          : [];

    const matchedCurrent: Expense[] = [];
    let totalSpent = 0;

    for (const exp of validCurrent) {
      if (
        matchesCustomItemExpense(exp, item, effectiveTargetId, effectiveExcludes, brainMemory)
      ) {
        matchedCurrent.push(exp);
        totalSpent = roundMoney(totalSpent + exp.amount);
      }
    }

    let prevMonthTotal = 0;
    for (const prevExp of validPrev) {
      if (
        matchesCustomItemExpense(
          prevExp,
          item,
          effectiveTargetId,
          effectiveExcludes,
          brainMemory
        )
      ) {
        prevMonthTotal = roundMoney(prevMonthTotal + prevExp.amount);
      }
    }

    const count = matchedCurrent.length;
    const avgTicket = count > 0 ? roundMoney(totalSpent / count) : 0;
    const deltaPercent =
      prevMonthTotal > 0
        ? Math.round(((totalSpent - prevMonthTotal) / prevMonthTotal) * 100)
        : null;

    const limit = item.monthlyLimit && item.monthlyLimit > 0 ? item.monthlyLimit : null;
    const percentOfLimit = limit ? Math.round((totalSpent / limit) * 100) : null;

    let status: WatchlistStatus = 'ok';
    if (percentOfLimit !== null) {
      if (percentOfLimit >= 100) status = 'exceeded';
      else if (percentOfLimit >= 75) status = 'warning';
    }

    return {
      item,
      effectiveTargetId,
      totalSpent,
      count,
      avgTicket,
      matchedExpenses: sortExpensesRecentFirst(matchedCurrent),
      prevMonthTotal,
      deltaPercent,
      percentOfLimit,
      status,
    };
  });
}

function getEmojiForIcon(icon: WatchlistIconKey): string {
  switch (icon) {
    case 'fuel':
      return '⛽';
    case 'utensils':
      return '🍔';
    case 'car':
      return '🚗';
    case 'bag':
      return '📦';
    case 'shopping':
      return '🛒';
    case 'coffee':
      return '🍕';
    case 'pill':
      return '💊';
    case 'tv':
      return '🎬';
    case 'gamepad':
      return '🎮';
    case 'target':
      return '🎯';
    case 'flame':
    default:
      return '🔥';
  }
}

/**
 * Analisa automaticamente os gastos do mês pelos 8 domínios inteligentes + radares customizados,
 * ordenando do maior peso para o menor e gerando a leitura narrativa do Max.
 */
export function analyzeMonthlySpendingIntelligence(
  expensesOfMonth: Expense[],
  prevMonthExpenses: Expense[] = [],
  watchlistItems: WatchlistItem[] = [],
  brainMemory: MaxBrainMemory = loadMaxBrainMemory(),
  privacyMode = false
): MonthlySpendingIntelligence {
  const validCurrent = expensesOfMonth.filter((exp) => !isIgnoredInternalExpense(exp));
  const validPrev = prevMonthExpenses.filter((exp) => !isIgnoredInternalExpense(exp));
  const totalValidExpenses = roundMoney(validCurrent.reduce((acc, exp) => acc + exp.amount, 0));

  const pinnedByDomain = new Map<SmartDomainId, WatchlistItem>();
  const customOnlyItems: WatchlistItem[] = [];

  for (const wItem of watchlistItems) {
    const dId = resolveWatchlistDomainId(wItem);
    if (dId) {
      if (!pinnedByDomain.has(dId)) {
        pinnedByDomain.set(dId, wItem);
      }
    } else {
      customOnlyItems.push(wItem);
    }
  }

  const domainBuckets = new Map<
    SmartDomainId,
    { current: Expense[]; currentTotal: number; prevTotal: number }
  >();
  for (const dom of SMART_DOMAIN_LIST) {
    domainBuckets.set(dom.id, { current: [], currentTotal: 0, prevTotal: 0 });
  }

  const classifyWithPinnedSupport = (exp: Expense): SmartDomainId | null => {
    const smartWinner = classifyExpenseSmartDomain(exp, brainMemory);
    if (smartWinner) return smartWinner.id;

    // Suporte a keywords extras adicionadas pelo usuário em um radar fixado desse domínio
    for (const [dId, pinned] of pinnedByDomain.entries()) {
      const domainDef = SMART_DOMAINS[dId];
      const evalPinned = evaluateTargetMatch({
        targetId: dId,
        expenseId: exp.id,
        rawDescription: exp.description,
        keywords: pinned.keywords,
        excludeKeywords:
          pinned.excludeKeywords && pinned.excludeKeywords.length > 0
            ? pinned.excludeKeywords
            : domainDef.excludeKeywords,
        memory: brainMemory,
      });
      if (evalPinned.matched) return dId;
    }

    return null;
  };

  for (const exp of validCurrent) {
    const matchedDomain = classifyWithPinnedSupport(exp);
    if (matchedDomain) {
      const bucket = domainBuckets.get(matchedDomain)!;
      bucket.current.push(exp);
      bucket.currentTotal = roundMoney(bucket.currentTotal + exp.amount);
    }
  }

  for (const prevExp of validPrev) {
    const matchedDomain = classifyWithPinnedSupport(prevExp);
    if (matchedDomain) {
      const bucket = domainBuckets.get(matchedDomain)!;
      bucket.prevTotal = roundMoney(bucket.prevTotal + prevExp.amount);
    }
  }

  const rankedHabits: SmartHabitInsight[] = [];

  for (const dom of SMART_DOMAIN_LIST) {
    const bucket = domainBuckets.get(dom.id)!;
    if (bucket.currentTotal <= 0) continue;

    const pinned = pinnedByDomain.get(dom.id) ?? null;
    const count = bucket.current.length;
    const avgTicket = roundMoney(bucket.currentTotal / count);
    const sharePercent =
      totalValidExpenses > 0
        ? Math.min(100, Math.round((bucket.currentTotal / totalValidExpenses) * 100))
        : 0;
    const deltaPercent =
      bucket.prevTotal > 0
        ? Math.round(((bucket.currentTotal - bucket.prevTotal) / bucket.prevTotal) * 100)
        : null;

    rankedHabits.push({
      id: dom.id,
      targetId: dom.id,
      domainId: dom.id,
      label: pinned ? pinned.label : dom.label,
      shortLabel: dom.shortLabel,
      emoji: dom.emoji,
      icon: pinned ? pinned.icon : dom.icon,
      keywords: pinned
        ? Array.from(new Set([...dom.keywords, ...pinned.keywords]))
        : [...dom.keywords],
      excludeKeywords: [...dom.excludeKeywords],
      totalSpent: bucket.currentTotal,
      count,
      avgTicket,
      sharePercent,
      prevMonthTotal: bucket.prevTotal,
      deltaPercent,
      matchedExpenses: sortExpensesRecentFirst(bucket.current),
      isPinnedWatchlist: Boolean(pinned),
      pinnedWatchlistItem: pinned,
    });
  }

  // Inclui também radares personalizados que não correspondem a um dos 8 domínios
  const customEvaluated = evaluateWatchlist(
    customOnlyItems,
    validCurrent,
    validPrev,
    brainMemory
  );
  for (const ev of customEvaluated) {
    if (ev.totalSpent <= 0) continue;
    const sharePercent =
      totalValidExpenses > 0
        ? Math.min(100, Math.round((ev.totalSpent / totalValidExpenses) * 100))
        : 0;

    rankedHabits.push({
      id: ev.item.id,
      targetId: ev.effectiveTargetId,
      domainId: null,
      label: ev.item.label,
      shortLabel: ev.item.label,
      emoji: getEmojiForIcon(ev.item.icon),
      icon: ev.item.icon,
      keywords: [...ev.item.keywords],
      excludeKeywords: [...(ev.item.excludeKeywords ?? [])],
      totalSpent: ev.totalSpent,
      count: ev.count,
      avgTicket: ev.avgTicket,
      sharePercent,
      prevMonthTotal: ev.prevMonthTotal,
      deltaPercent: ev.deltaPercent,
      matchedExpenses: ev.matchedExpenses,
      isPinnedWatchlist: true,
      pinnedWatchlistItem: ev.item,
    });
  }

  rankedHabits.sort((a, b) => {
    if (b.totalSpent !== a.totalSpent) return b.totalSpent - a.totalSpent;
    return b.count - a.count;
  });

  const topHabit = rankedHabits[0] ?? null;

  let biggestIncrease: SmartHabitInsight | null = null;
  for (const habit of rankedHabits) {
    if (habit.prevMonthTotal <= 0 || habit.deltaPercent === null || habit.deltaPercent <= 0) {
      continue;
    }
    if (
      !biggestIncrease ||
      habit.deltaPercent > (biggestIncrease.deltaPercent ?? 0) ||
      (habit.deltaPercent === biggestIncrease.deltaPercent &&
        habit.totalSpent - habit.prevMonthTotal >
          biggestIncrease.totalSpent - biggestIncrease.prevMonthTotal)
    ) {
      biggestIncrease = habit;
    }
  }

  let maxNarrative = '';
  if (topHabit) {
    const formattedTop = formatCurrency(topHabit.totalSpent, privacyMode);
    if (rankedHabits.length >= 3) {
      maxNarrative = `Seu maior gasto do mês foi ${topHabit.label} (${formattedTop} em ${topHabit.count}x), seguido por ${rankedHabits[1].shortLabel} e ${rankedHabits[2].shortLabel}.`;
    } else if (rankedHabits.length === 2) {
      maxNarrative = `Seu maior gasto do mês foi ${topHabit.label} (${formattedTop} em ${topHabit.count}x), seguido por ${rankedHabits[1].shortLabel}.`;
    } else {
      maxNarrative = `Seu maior destaque do mês foi ${topHabit.label} (${formattedTop} em ${topHabit.count}x).`;
    }
  }

  return {
    rankedHabits,
    topHabit,
    biggestIncrease,
    totalValidExpenses,
    maxNarrative,
  };
}

export function useWatchlist() {
  const [items, setItems] = useState<WatchlistItem[]>(() => loadWatchlistItems());

  useEffect(() => {
    const syncFromStorage = () => {
      setItems(loadWatchlistItems());
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === WATCHLIST_STORAGE_KEY) {
        syncFromStorage();
      }
    };
    window.addEventListener(WATCHLIST_CHANGE_EVENT, syncFromStorage);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(WATCHLIST_CHANGE_EVENT, syncFromStorage);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const addItem = useCallback((input: NewWatchlistInput): WatchlistItem => {
    const cleanKeywords = input.keywords.map((k) => k.trim()).filter(Boolean);
    const resolvedDomain =
      input.domainId ?? detectSmartDomainFromLabel(input.label)?.id ?? undefined;
    const cleanExcludes = input.excludeKeywords
      ?.map((k) => k.trim())
      .filter(Boolean);

    const created: WatchlistItem = {
      id: generateUUID(),
      label: input.label.trim() || 'Hábito monitorado',
      keywords: cleanKeywords.length > 0 ? cleanKeywords : [input.label.trim() || 'gasto'],
      monthlyLimit:
        input.monthlyLimit && input.monthlyLimit > 0 ? roundMoney(input.monthlyLimit) : null,
      icon: VALID_ICONS.has(input.icon) ? input.icon : 'flame',
      createdAt: new Date().toISOString(),
      ...(resolvedDomain ? { domainId: resolvedDomain } : {}),
      ...(cleanExcludes && cleanExcludes.length > 0
        ? { excludeKeywords: cleanExcludes }
        : {}),
    };
    setItems((prev) => {
      const next = [...prev, created];
      persistWatchlistItems(next);
      return next;
    });
    return created;
  }, []);

  const updateItem = useCallback((id: string, patch: NewWatchlistInput) => {
    const cleanKeywords = patch.keywords.map((k) => k.trim()).filter(Boolean);
    const resolvedDomain =
      patch.domainId ?? detectSmartDomainFromLabel(patch.label)?.id ?? undefined;
    const cleanExcludes = patch.excludeKeywords
      ?.map((k) => k.trim())
      .filter(Boolean);

    setItems((prev) => {
      const next = prev.map((it) =>
        it.id === id
          ? {
              ...it,
              label: patch.label.trim() || it.label,
              keywords: cleanKeywords.length > 0 ? cleanKeywords : it.keywords,
              monthlyLimit:
                patch.monthlyLimit && patch.monthlyLimit > 0
                  ? roundMoney(patch.monthlyLimit)
                  : null,
              icon: VALID_ICONS.has(patch.icon) ? patch.icon : it.icon,
              ...(resolvedDomain ? { domainId: resolvedDomain } : {}),
              ...(cleanExcludes && cleanExcludes.length > 0
                ? { excludeKeywords: cleanExcludes }
                : {}),
            }
          : it
      );
      persistWatchlistItems(next);
      return next;
    });
  }, []);

  const deleteItem = useCallback((id: string) => {
    setItems((prev) => {
      const next = prev.filter((it) => it.id !== id);
      persistWatchlistItems(next);
      return next;
    });
  }, []);

  return {
    items,
    addItem,
    updateItem,
    deleteItem,
  };
}
