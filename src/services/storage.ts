import localforage from 'localforage';
import { createInitialDemoData } from '../data/initialData';
import { AppData, Expense, Investment, MonthPlan, ThemeKey } from '../types';
import { getCurrentMonthKey } from '../utils/format';

const THEME_LOCAL_KEY = 'meu-controle-theme';

const store = localforage.createInstance({
  name: 'meu-controle-app',
  storeName: 'dados_financeiros',
  description: 'Armazenamento local de gastos, comprovantes, investimentos e configurações',
  driver: [localforage.INDEXEDDB, localforage.WEBSQL, localforage.LOCALSTORAGE],
});

const KEYS = {
  gastos: 'gastos',
  investimentos: 'investimentos',
  configuracoes: 'configuracoes',
  tema: 'tema',
  isDemoData: 'isDemoData',
  initialized: 'initialized_v2',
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

  return {
    version: 2,
    isDemoData: Boolean(obj.isDemoData),
    theme,
    defaultPlan: normalizePlan(rawDefaultPlan),
    monthlyPlans,
    expenses: rawExpenses as Expense[],
    investments: Array.isArray(rawInvestments) ? (rawInvestments as Investment[]) : [],
  };
}

export function readSavedThemeSync(): ThemeKey {
  try {
    const saved = localStorage.getItem(THEME_LOCAL_KEY) as ThemeKey | null;
    if (saved && ['azul', 'roxo', 'rosa', 'pb'].includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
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
    const initialized = await store.getItem<boolean>(KEYS.initialized);
    if (initialized) {
      const [gastos, investimentos, configuracoes, tema, isDemoData] = await Promise.all([
        store.getItem<Expense[]>(KEYS.gastos),
        store.getItem<Investment[]>(KEYS.investimentos),
        store.getItem<StoredConfig>(KEYS.configuracoes),
        store.getItem<ThemeKey>(KEYS.tema),
        store.getItem<boolean>(KEYS.isDemoData),
      ]);

      const normalized = normalizeBackupData({
        version: 2,
        isDemoData: Boolean(isDemoData),
        tema: tema ?? initialTheme,
        gastos: gastos ?? [],
        investimentos: investimentos ?? [],
        configuracoes: configuracoes ?? createInitialDemoData(currentMonth, initialTheme),
      });

      if (normalized) {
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
      store.setItem(KEYS.initialized, true),
    ]);
  } catch {
    // Ignore storage errors in private browsing
  }
}

export function exportBackupJson(data: AppData): void {
  const payload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    tema: data.theme,
    configuracoes: {
      defaultPlan: data.defaultPlan,
      monthlyPlans: data.monthlyPlans,
    },
    gastos: data.expenses,
    investimentos: data.investments,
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
