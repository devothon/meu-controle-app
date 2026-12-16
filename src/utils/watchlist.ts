import { useCallback, useEffect, useState } from 'react';
import { CATEGORY_MAP } from '../data/initialData';
import { Expense } from '../types';
import { generateUUID } from './format';

export const WATCHLIST_STORAGE_KEY = 'meu-controle-watchlist-v1';
export const WATCHLIST_CHANGE_EVENT = 'meu-controle-watchlist-change';

export type WatchlistIconKey =
  | 'utensils'
  | 'car'
  | 'coffee'
  | 'shopping'
  | 'gamepad'
  | 'bag'
  | 'tv'
  | 'flame'
  | 'target';

export type WatchlistStatus = 'ok' | 'warning' | 'exceeded';

export interface WatchlistItem {
  id: string;
  label: string;
  keywords: string[];
  monthlyLimit: number | null;
  icon: WatchlistIconKey;
  createdAt: string;
}

export interface NewWatchlistInput {
  label: string;
  keywords: string[];
  monthlyLimit: number | null;
  icon: WatchlistIconKey;
}

export interface EvaluatedWatchlistItem {
  item: WatchlistItem;
  totalSpent: number;
  count: number;
  avgTicket: number;
  percentOfLimit: number | null;
  status: WatchlistStatus;
}

export interface WatchlistPreset {
  id: string;
  label: string;
  shortChip: string;
  keywords: string[];
  icon: WatchlistIconKey;
}

export const WATCHLIST_PRESETS: WatchlistPreset[] = [
  {
    id: 'ifood',
    label: 'iFood / Delivery',
    shortChip: '+ iFood',
    keywords: ['ifood', 'rappi', 'delivery', 'zé delivery'],
    icon: 'utensils',
  },
  {
    id: 'uber',
    label: 'Uber / 99',
    shortChip: '+ Uber',
    keywords: ['uber', '99app', '99pop', 'cabify'],
    icon: 'car',
  },
  {
    id: 'lanches',
    label: 'Lanches / Café',
    shortChip: '+ Lanches',
    keywords: ['lanche', 'cafe', 'padaria', 'mcdonalds', 'bk', 'burger', 'pizza'],
    icon: 'coffee',
  },
  {
    id: 'mercado',
    label: 'Mercado',
    shortChip: '+ Mercado',
    keywords: ['mercado', 'supermercado', 'atacadao', 'assai', 'carrefour', 'bh'],
    icon: 'shopping',
  },
  {
    id: 'jogos',
    label: 'Jogos / Lazer',
    shortChip: '+ Jogos',
    keywords: ['steam', 'nuuvem', 'epic', 'playstation', 'xbox', 'cinema', 'ingresso'],
    icon: 'gamepad',
  },
];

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
]);

function roundMoney(val: number): number {
  return Math.round((Number.isFinite(val) ? val : 0) * 100) / 100;
}

function normalizeMatchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseWatchlistKeywords(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;\n]+/)) {
    const trimmed = part.trim();
    const norm = normalizeMatchText(trimmed);
    if (!trimmed || !norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(trimmed);
  }
  return out;
}

function matchesWatchlistKeywords(
  searchableNorm: string,
  searchableWords: string[],
  searchableCompact: string,
  keywords: string[]
): boolean {
  for (const kw of keywords) {
    const normKw = normalizeMatchText(kw);
    if (!normKw) continue;

    if (normKw.includes(' ')) {
      if (searchableNorm.includes(normKw)) return true;
      continue;
    }

    if (normKw.length <= 3) {
      if (searchableWords.includes(normKw)) return true;
      continue;
    }

    if (
      searchableWords.some((w) => w.startsWith(normKw)) ||
      searchableNorm.includes(normKw) ||
      searchableCompact.includes(normKw)
    ) {
      return true;
    }
  }
  return false;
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

/**
 * Avalia os itens da Watchlist contra os gastos do mês selecionado.
 * Match sem acentos e case-insensitive sobre descrição e categoria do gasto.
 */
export function evaluateWatchlist(
  items: WatchlistItem[],
  expensesOfMonth: Expense[]
): EvaluatedWatchlistItem[] {
  if (items.length === 0) return [];

  const preparedExpenses = expensesOfMonth
    .filter((exp) => !exp.deletedAt && exp.amount > 0)
    .map((exp) => {
      const catLabel = CATEGORY_MAP[exp.category]?.label ?? '';
      const norm = normalizeMatchText(`${exp.description} ${catLabel} ${exp.category}`);
      return {
        amount: exp.amount,
        norm,
        words: norm ? norm.split(' ') : [],
        compact: norm.replace(/\s+/g, ''),
      };
    });

  return items.map((item) => {
    let totalSpent = 0;
    let count = 0;

    for (const exp of preparedExpenses) {
      if (matchesWatchlistKeywords(exp.norm, exp.words, exp.compact, item.keywords)) {
        totalSpent = roundMoney(totalSpent + exp.amount);
        count += 1;
      }
    }

    const avgTicket = count > 0 ? roundMoney(totalSpent / count) : 0;
    const limit = item.monthlyLimit && item.monthlyLimit > 0 ? item.monthlyLimit : null;
    const percentOfLimit = limit ? Math.round((totalSpent / limit) * 100) : null;

    let status: WatchlistStatus = 'ok';
    if (percentOfLimit !== null) {
      if (percentOfLimit >= 100) status = 'exceeded';
      else if (percentOfLimit >= 75) status = 'warning';
    }

    return {
      item,
      totalSpent,
      count,
      avgTicket,
      percentOfLimit,
      status,
    };
  });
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
    const created: WatchlistItem = {
      id: generateUUID(),
      label: input.label.trim() || 'Hábito monitorado',
      keywords: cleanKeywords.length > 0 ? cleanKeywords : [input.label.trim() || 'gasto'],
      monthlyLimit:
        input.monthlyLimit && input.monthlyLimit > 0 ? roundMoney(input.monthlyLimit) : null,
      icon: VALID_ICONS.has(input.icon) ? input.icon : 'flame',
      createdAt: new Date().toISOString(),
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
