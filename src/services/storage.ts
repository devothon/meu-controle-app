import localforage from 'localforage';
import { createInitialDemoData } from '../data/initialData';
import {
  AppData,
  CategoryKey,
  CategoryRulesMap,
  Expense,
  Investment,
  MonthPlan,
  RatesData,
  ThemeKey,
  YieldType,
} from '../types';
import { getCurrentMonthKey } from '../utils/format';
import { extractMerchantKey } from './categorizer';

const THEME_LOCAL_KEY = 'meu-controle-theme';

const store = localforage.createInstance({
  name: 'meu-controle-app',
  storeName: 'dados_financeiros',
  description: 'Armazenamento local de gastos, comprovantes, investimentos, regras e taxas',
  driver: [localforage.INDEXEDDB, localforage.WEBSQL, localforage.LOCALSTORAGE],
});

const KEYS = {
  gastos: 'gastos',
  investimentos: 'investimentos',
  configuracoes: 'configuracoes',
  tema: 'tema',
  isDemoData: 'isDemoData',
  regrasCategoria: 'regras_categoria',
  regrasIgnoradas: 'regras_ignoradas',
  taxas: 'taxas_mercado',
  initializedV2: 'initialized_v2',
  initializedV3: 'initialized_v3',
} as const;

interface StoredConfig {
  defaultPlan: MonthPlan;
  monthlyPlans: Record<string, MonthPlan>;
}

function normalizePlan(raw: Record<string, unknown>): MonthPlan {
  const limitsRaw = (raw.limits as Record<string, unknown>) || {};
  const goal =
    typeof raw.investmentGoal === 'number'
      ? raw.investmentGoal
      : typeof raw.savingsGoal === 'number'
        ? raw.savingsGoal
        : 0;
  return {
    salary: typeof raw.salary === 'number' ? raw.salary : 0,
    investmentGoal: goal,
    limits: {
      fixas: typeof limitsRaw.fixas === 'number' ? limitsRaw.fixas : 0,
      rotina: typeof limitsRaw.rotina === 'number' ? limitsRaw.rotina : 0,
      lazer: typeof limitsRaw.lazer === 'number' ? limitsRaw.lazer : 0,
    },
  };
}

/** Migração automática de gastos antigos: assume status 'pago' se ausente */
export function migrateExpense(raw: Expense): Expense {
  return {
    ...raw,
    status: raw.status === 'pendente' ? 'pendente' : 'pago',
  };
}

/** Migração automática de investimentos antigos: infere yieldType e yieldPercent se ausentes */
export function migrateInvestment(raw: Investment): Investment {
  if (raw.yieldType && typeof raw.yieldPercent === 'number') {
    return raw;
  }
  const lower = `${raw.type || ''} ${raw.institutionOrGoal || ''}`.toLowerCase();
  let inferredType: YieldType = 'cdi';
  let inferredPct = 100;

  if (lower.includes('selic')) {
    inferredType = 'selic';
  } else if (lower.includes('poupan')) {
    inferredType = 'poupanca';
  } else if (lower.includes('ações') || lower.includes('acoes') || lower.includes('fii')) {
    inferredType = 'nenhum';
    inferredPct = 0;
  }

  return {
    ...raw,
    yieldType: raw.yieldType ?? inferredType,
    yieldPercent: typeof raw.yieldPercent === 'number' ? raw.yieldPercent : inferredPct,
  };
}

function normalizeCategoryRules(raw: unknown): CategoryRulesMap {
  if (!raw || typeof raw !== 'object') return {};
  const result: CategoryRulesMap = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === 'fixas' || v === 'rotina' || v === 'lazer') {
      const cleanKey = extractMerchantKey(k);
      if (cleanKey) {
        result[cleanKey] = v as CategoryKey;
      }
    }
  }
  return result;
}

function normalizeIgnoredRules(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string') {
      const clean = extractMerchantKey(item);
      if (clean) set.add(clean);
    }
  }
  return Array.from(set);
}

export function normalizeBackupData(raw: unknown): AppData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const rawExpenses = obj.expenses ?? obj.gastos;
  const rawInvestments = obj.investments ?? obj.investimentos;
  const rawConfig = (obj.configuracoes as Record<string, unknown> | undefined) ?? obj;

  if (!Array.isArray(rawExpenses)) return null;
  const rawDefaultPlan = rawConfig.defaultPlan as Record<string, unknown> | undefined;
  if (!rawDefaultPlan || typeof rawDefaultPlan !== 'object') return null;

  const themeCandidate = String(obj.theme ?? obj.tema ?? 'azul') as ThemeKey;
  const theme: ThemeKey = ['azul', 'roxo', 'rosa', 'pb'].includes(themeCandidate)
    ? themeCandidate
    : 'azul';

  const monthlyPlans: Record<string, MonthPlan> = {};
  const rawMonthly = rawConfig.monthlyPlans;
  if (rawMonthly && typeof rawMonthly === 'object') {
    for (const [k, v] of Object.entries(rawMonthly as Record<string, unknown>)) {
      if (v && typeof v === 'object') {
        monthlyPlans[k] = normalizePlan(v as Record<string, unknown>);
      }
    }
  }

  const migratedExpenses = (rawExpenses as Expense[]).map(migrateExpense);
  const migratedInvestments = Array.isArray(rawInvestments)
    ? (rawInvestments as Investment[]).map(migrateInvestment)
    : [];

  const categoryRules = normalizeCategoryRules(obj.categoryRules ?? obj.regrasCategoria);
  const ignoredRules = normalizeIgnoredRules(obj.ignoredRules ?? obj.regrasIgnoradas);
  const rates =
    obj.rates && typeof obj.rates === 'object' ? (obj.rates as RatesData) : undefined;

  return {
    version: 3,
    isDemoData: Boolean(obj.isDemoData),
    theme,
    defaultPlan: normalizePlan(rawDefaultPlan),
    monthlyPlans,
    expenses: migratedExpenses,
    investments: migratedInvestments,
    categoryRules,
    ignoredRules,
    rates,
  };
}

export function readSavedThemeSync(): ThemeKey {
  try {
    const saved = localStorage.getItem(THEME_LOCAL_KEY) as ThemeKey | null;
    if (saved && ['azul', 'roxo', 'rosa', 'pb'].includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore
  }
  return 'azul';
}

export function persistThemeSync(theme: ThemeKey): void {
  try {
    localStorage.setItem(THEME_LOCAL_KEY, theme);
  } catch {
    // Ignore
  }
}

export async function loadAppData(): Promise<AppData> {
  const currentMonth = getCurrentMonthKey();
  const initialTheme = readSavedThemeSync();

  try {
    const [initV3, initV2] = await Promise.all([
      store.getItem<boolean>(KEYS.initializedV3),
      store.getItem<boolean>(KEYS.initializedV2),
    ]);

    if (initV3 || initV2) {
      const [
        gastos,
        investimentos,
        configuracoes,
        tema,
        isDemoData,
        regrasCategoria,
        regrasIgnoradas,
        taxas,
      ] = await Promise.all([
        store.getItem<Expense[]>(KEYS.gastos),
        store.getItem<Investment[]>(KEYS.investimentos),
        store.getItem<StoredConfig>(KEYS.configuracoes),
        store.getItem<ThemeKey>(KEYS.tema),
        store.getItem<boolean>(KEYS.isDemoData),
        store.getItem<CategoryRulesMap>(KEYS.regrasCategoria),
        store.getItem<string[]>(KEYS.regrasIgnoradas),
        store.getItem<RatesData>(KEYS.taxas),
      ]);

      // Se ainda estava apenas com dados de demonstração da v2, atualiza os exemplos para a v3
      if (!initV3 && isDemoData) {
        const freshDemo = createInitialDemoData(currentMonth, tema ?? initialTheme);
        await saveAppData(freshDemo);
        return freshDemo;
      }

      const normalized = normalizeBackupData({
        version: 3,
        isDemoData: Boolean(isDemoData),
        tema: tema ?? initialTheme,
        gastos: gastos ?? [],
        investimentos: investimentos ?? [],
        configuracoes: configuracoes ?? createInitialDemoData(currentMonth, initialTheme),
        regrasCategoria: regrasCategoria ?? {},
        regrasIgnoradas: regrasIgnoradas ?? [],
        rates: taxas ?? undefined,
      });

      if (normalized) {
        if (!initV3) {
          await saveAppData(normalized);
        }
        return normalized;
      }
    }

    const demo = createInitialDemoData(currentMonth, initialTheme);
    await saveAppData(demo);
    return demo;
  } catch {
    return createInitialDemoData(currentMonth, initialTheme);
  }
}

export async function saveAppData(data: AppData): Promise<void> {
  persistThemeSync(data.theme);
  try {
    const configuracoes: StoredConfig = {
      defaultPlan: data.defaultPlan,
      monthlyPlans: data.monthlyPlans,
    };
    await Promise.all([
      store.setItem(KEYS.gastos, data.expenses),
      store.setItem(KEYS.investimentos, data.investments),
      store.setItem(KEYS.configuracoes, configuracoes),
      store.setItem(KEYS.tema, data.theme),
      store.setItem(KEYS.isDemoData, data.isDemoData),
      store.setItem(KEYS.regrasCategoria, data.categoryRules),
      store.setItem(KEYS.regrasIgnoradas, data.ignoredRules),
      store.setItem(KEYS.taxas, data.rates ?? null),
      store.setItem(KEYS.initializedV3, true),
      store.setItem(KEYS.initializedV2, true),
    ]);
  } catch {
    // Ignore storage errors in private mode
  }
}

export function exportBackupJson(data: AppData): void {
  const payload = {
    version: 3,
    exportedAt: new Date().toISOString(),
    tema: data.theme,
    configuracoes: {
      defaultPlan: data.defaultPlan,
      monthlyPlans: data.monthlyPlans,
    },
    gastos: data.expenses,
    investimentos: data.investments,
    regrasCategoria: data.categoryRules,
    regrasIgnoradas: data.ignoredRules,
    rates: data.rates,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `meus-gastos-backup-${today}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function parseBackupFile(
  file: File
): Promise<{ ok: true; data: AppData } | { ok: false; message: string }> {
  try {
    const text = await file.text();
    const parsed = normalizeBackupData(JSON.parse(text));
    if (!parsed) {
      return {
        ok: false,
        message: 'Esse arquivo não parece ser um backup válido do Meus Gastos.',
      };
    }
    return {
      ok: true,
      data: { ...parsed, isDemoData: false },
    };
  } catch {
    return {
      ok: false,
      message: 'Não foi possível ler esse arquivo. Escolha um backup .json válido.',
    };
  }
}
