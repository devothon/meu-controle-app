import localforage from 'localforage';
import {
  createDemoReceiptBlob,
  createInitialDemoData,
  DEMO_RECEIPT_ATTACHMENT_ID,
} from '../data/initialData';
import {
  AppData,
  AttachmentMeta,
  CategoryKey,
  CategoryRulesMap,
  Expense,
  ExtraIncome,
  Investment,
  MonthPlan,
  RatesData,
  RecurringExpense,
  ThemeKey,
  YieldType,
} from '../types';
import { blobToDataUrl, dataUrlToBlob } from '../utils/attachments';
import { generateUUID, getCurrentMonthKey } from '../utils/format';
import { extractMerchantKey } from './categorizer';

const THEME_LOCAL_KEY = 'meu-controle-theme';
const PRIVACY_LOCAL_KEY = 'meu-controle-privacy';

const dataStore = localforage.createInstance({
  name: 'meu-controle-app',
  storeName: 'dados_financeiros',
  description: 'Metadados financeiros, planos, regras e sincronização',
  driver: [localforage.INDEXEDDB, localforage.WEBSQL, localforage.LOCALSTORAGE],
});

const blobStore = localforage.createInstance({
  name: 'meu-controle-app',
  storeName: 'anexos_blobs',
  description: 'Blobs binários comprimidos de fotos e PDFs de comprovantes',
  driver: [localforage.INDEXEDDB, localforage.WEBSQL, localforage.LOCALSTORAGE],
});

const KEYS = {
  gastos: 'gastos',
  rendasExtras: 'rendas_extras',
  gastosRecorrentes: 'gastos_recorrentes',
  investimentos: 'investimentos',
  configuracoes: 'configuracoes',
  tema: 'tema',
  privacyMode: 'modo_privacidade',
  isDemoData: 'isDemoData',
  regrasCategoria: 'regras_categoria',
  regrasIgnoradas: 'regras_ignoradas',
  taxas: 'taxas_mercado',
  initializedV2: 'initialized_v2',
  initializedV3: 'initialized_v3',
  initializedV4: 'initialized_v4',
} as const;

interface StoredConfig {
  defaultPlan: MonthPlan;
  monthlyPlans: Record<string, MonthPlan>;
}

interface LegacyInlineAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes?: number;
}

type MaybeLegacyExpense = Omit<Expense, 'createdAt' | 'updatedAt'> & {
  createdAt?: string;
  updatedAt?: string;
  attachment?: LegacyInlineAttachment;
};

type MaybeLegacyInvestment = Omit<Investment, 'createdAt' | 'updatedAt'> & {
  createdAt?: string;
  updatedAt?: string;
};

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

/** Gerenciamento da store dedicada de Blobs de anexos */
export async function saveAttachmentBlob(id: string, blob: Blob): Promise<void> {
  await blobStore.setItem(id, blob);
}

export async function getAttachmentBlob(id: string): Promise<Blob | null> {
  const blob = await blobStore.getItem<Blob>(id);
  return blob ?? null;
}

export async function getAttachmentBlobUrl(id: string): Promise<string | null> {
  const blob = await getAttachmentBlob(id);
  if (!blob) return null;
  return URL.createObjectURL(blob);
}

export async function deleteAttachmentBlob(id: string): Promise<void> {
  try {
    await blobStore.removeItem(id);
  } catch {
    // Ignore
  }
}

/** Limpa completamente os bancos locais ao fazer Logout por privacidade */
export async function clearAllLocalStores(): Promise<void> {
  try {
    await Promise.all([dataStore.clear(), blobStore.clear()]);
  } catch {
    // Ignore
  }
}

/**
 * Migra um gasto v2/v3 (com Base64 inline ou sem timestamps) para o formato v4
 * movendo o arquivo binário para `anexos_blobs` sem perder nenhum dado.
 */
async function migrateExpenseToV4(
  raw: MaybeLegacyExpense,
  externalBase64Map?: Record<string, string>
): Promise<Expense> {
  const nowIso = new Date().toISOString();
  let attachmentMeta: AttachmentMeta | undefined = raw.attachmentMeta;

  // Caso 1: Legado v2/v3 com `attachment.dataUrl` embutido no gasto
  if (raw.attachment && raw.attachment.dataUrl) {
    const blob = dataUrlToBlob(raw.attachment.dataUrl);
    const attId = attachmentMeta?.id || generateUUID();
    await saveAttachmentBlob(attId, blob);
    attachmentMeta = {
      id: attId,
      name: raw.attachment.name || 'comprovante',
      mimeType: blob.type || raw.attachment.mimeType || 'image/jpeg',
      sizeBytes: blob.size,
    };
  }
  // Caso 2: Backup v4 com mapa externo `anexosBase64`
  else if (attachmentMeta && externalBase64Map && externalBase64Map[attachmentMeta.id]) {
    const blob = dataUrlToBlob(externalBase64Map[attachmentMeta.id]);
    await saveAttachmentBlob(attachmentMeta.id, blob);
    attachmentMeta = {
      ...attachmentMeta,
      sizeBytes: blob.size,
    };
  }

  const clean: Expense = {
    id: raw.id || generateUUID(),
    date: raw.date,
    description: raw.description,
    amount: raw.amount,
    category: raw.category,
    paymentMethod: raw.paymentMethod,
    status: raw.status === 'pendente' ? 'pendente' : 'pago',
    importHash: raw.importHash,
    recurringId: raw.recurringId,
    attachmentMeta,
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || nowIso,
    deletedAt: raw.deletedAt ?? null,
  };

  return clean;
}

function migrateInvestmentToV4(raw: MaybeLegacyInvestment): Investment {
  const nowIso = new Date().toISOString();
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
    id: raw.id || generateUUID(),
    date: raw.date,
    amount: raw.amount,
    type: raw.type,
    institutionOrGoal: raw.institutionOrGoal,
    yieldType: raw.yieldType ?? inferredType,
    yieldPercent: typeof raw.yieldPercent === 'number' ? raw.yieldPercent : inferredPct,
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || nowIso,
    deletedAt: raw.deletedAt ?? null,
  };
}

function migrateExtraIncomeToV4(raw: Partial<ExtraIncome>): ExtraIncome {
  const nowIso = new Date().toISOString();
  return {
    id: raw.id || generateUUID(),
    date: raw.date || `${getCurrentMonthKey()}-01`,
    description: raw.description || 'Renda extra',
    amount: typeof raw.amount === 'number' ? raw.amount : 0,
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || nowIso,
    deletedAt: raw.deletedAt ?? null,
  };
}

function migrateRecurringToV4(raw: Partial<RecurringExpense>): RecurringExpense {
  const nowIso = new Date().toISOString();
  return {
    id: raw.id || generateUUID(),
    description: raw.description || 'Conta fixa',
    amount: typeof raw.amount === 'number' ? raw.amount : 0,
    category: raw.category ?? 'fixas',
    paymentMethod: raw.paymentMethod ?? 'Boleto',
    dayOfMonth: typeof raw.dayOfMonth === 'number' ? raw.dayOfMonth : 10,
    active: raw.active !== false,
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || nowIso,
    deletedAt: raw.deletedAt ?? null,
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

export function readSavedPrivacySync(): boolean {
  try {
    return localStorage.getItem(PRIVACY_LOCAL_KEY) === '1';
  } catch {
    return false;
  }
}

export function persistPrivacySync(privacyMode: boolean): void {
  try {
    localStorage.setItem(PRIVACY_LOCAL_KEY, privacyMode ? '1' : '0');
  } catch {
    // Ignore
  }
}

/** Funções de persistência granular no IndexedDB (evitam regravar coleções não alteradas) */
export async function persistExpenses(expenses: Expense[]): Promise<void> {
  try {
    await dataStore.setItem(KEYS.gastos, expenses);
  } catch {
    // Ignore
  }
}

export async function persistExtraIncomes(extraIncomes: ExtraIncome[]): Promise<void> {
  try {
    await dataStore.setItem(KEYS.rendasExtras, extraIncomes);
  } catch {
    // Ignore
  }
}

export async function persistRecurringExpenses(
  recurringExpenses: RecurringExpense[]
): Promise<void> {
  try {
    await dataStore.setItem(KEYS.gastosRecorrentes, recurringExpenses);
  } catch {
    // Ignore
  }
}

export async function persistInvestments(investments: Investment[]): Promise<void> {
  try {
    await dataStore.setItem(KEYS.investimentos, investments);
  } catch {
    // Ignore
  }
}

export async function persistPlans(
  defaultPlan: MonthPlan,
  monthlyPlans: Record<string, MonthPlan>
): Promise<void> {
  try {
    const cfg: StoredConfig = { defaultPlan, monthlyPlans };
    await dataStore.setItem(KEYS.configuracoes, cfg);
  } catch {
    // Ignore
  }
}

export async function persistTheme(theme: ThemeKey): Promise<void> {
  persistThemeSync(theme);
  try {
    await dataStore.setItem(KEYS.tema, theme);
  } catch {
    // Ignore
  }
}

export async function persistPrivacyMode(privacyMode: boolean): Promise<void> {
  persistPrivacySync(privacyMode);
  try {
    await dataStore.setItem(KEYS.privacyMode, privacyMode);
  } catch {
    // Ignore
  }
}

export async function persistRules(
  categoryRules: CategoryRulesMap,
  ignoredRules: string[]
): Promise<void> {
  try {
    await Promise.all([
      dataStore.setItem(KEYS.regrasCategoria, categoryRules),
      dataStore.setItem(KEYS.regrasIgnoradas, ignoredRules),
    ]);
  } catch {
    // Ignore
  }
}

export async function persistRates(rates?: RatesData): Promise<void> {
  try {
    await dataStore.setItem(KEYS.taxas, rates ?? null);
  } catch {
    // Ignore
  }
}

export async function persistDemoFlag(isDemoData: boolean): Promise<void> {
  try {
    await dataStore.setItem(KEYS.isDemoData, isDemoData);
  } catch {
    // Ignore
  }
}

export async function saveFullAppData(data: AppData): Promise<void> {
  persistThemeSync(data.theme);
  persistPrivacySync(data.privacyMode);
  try {
    const configuracoes: StoredConfig = {
      defaultPlan: data.defaultPlan,
      monthlyPlans: data.monthlyPlans,
    };
    await Promise.all([
      dataStore.setItem(KEYS.gastos, data.expenses),
      dataStore.setItem(KEYS.rendasExtras, data.extraIncomes),
      dataStore.setItem(KEYS.gastosRecorrentes, data.recurringExpenses),
      dataStore.setItem(KEYS.investimentos, data.investments),
      dataStore.setItem(KEYS.configuracoes, configuracoes),
      dataStore.setItem(KEYS.tema, data.theme),
      dataStore.setItem(KEYS.privacyMode, data.privacyMode),
      dataStore.setItem(KEYS.isDemoData, data.isDemoData),
      dataStore.setItem(KEYS.regrasCategoria, data.categoryRules),
      dataStore.setItem(KEYS.regrasIgnoradas, data.ignoredRules),
      dataStore.setItem(KEYS.taxas, data.rates ?? null),
      dataStore.setItem(KEYS.initializedV4, true),
      dataStore.setItem(KEYS.initializedV3, true),
      dataStore.setItem(KEYS.initializedV2, true),
    ]);
  } catch {
    // Ignore
  }
}

export async function loadAppData(): Promise<AppData> {
  const currentMonth = getCurrentMonthKey();
  const initialTheme = readSavedThemeSync();
  const initialPrivacy = readSavedPrivacySync();

  try {
    const [initV4, initV3, initV2] = await Promise.all([
      dataStore.getItem<boolean>(KEYS.initializedV4),
      dataStore.getItem<boolean>(KEYS.initializedV3),
      dataStore.getItem<boolean>(KEYS.initializedV2),
    ]);

    if (initV4 || initV3 || initV2) {
      const [
        rawExpenses,
        rawExtraIncomes,
        rawRecurring,
        rawInvestments,
        configuracoes,
        tema,
        privacyMode,
        isDemoData,
        regrasCategoria,
        regrasIgnoradas,
        taxas,
      ] = await Promise.all([
        dataStore.getItem<MaybeLegacyExpense[]>(KEYS.gastos),
        dataStore.getItem<Partial<ExtraIncome>[]>(KEYS.rendasExtras),
        dataStore.getItem<Partial<RecurringExpense>[]>(KEYS.gastosRecorrentes),
        dataStore.getItem<MaybeLegacyInvestment[]>(KEYS.investimentos),
        dataStore.getItem<StoredConfig>(KEYS.configuracoes),
        dataStore.getItem<ThemeKey>(KEYS.tema),
        dataStore.getItem<boolean>(KEYS.privacyMode),
        dataStore.getItem<boolean>(KEYS.isDemoData),
        dataStore.getItem<CategoryRulesMap>(KEYS.regrasCategoria),
        dataStore.getItem<string[]>(KEYS.regrasIgnoradas),
        dataStore.getItem<RatesData>(KEYS.taxas),
      ]);

      // Se estava em modo de demonstração antigo (pré-v4), atualiza para os exemplos v4 com Blob real
      if (!initV4 && isDemoData) {
        const freshDemo = createInitialDemoData(
          currentMonth,
          tema ?? initialTheme,
          privacyMode ?? initialPrivacy
        );
        await saveAttachmentBlob(
          DEMO_RECEIPT_ATTACHMENT_ID,
          createDemoReceiptBlob(currentMonth)
        );
        await saveFullAppData(freshDemo);
        return freshDemo;
      }

      const migratedExpenses: Expense[] = [];
      for (const exp of rawExpenses ?? []) {
        migratedExpenses.push(await migrateExpenseToV4(exp));
      }

      const migratedInvestments = (rawInvestments ?? []).map(migrateInvestmentToV4);
      const migratedExtraIncomes = (rawExtraIncomes ?? []).map(migrateExtraIncomeToV4);
      const migratedRecurring = (rawRecurring ?? []).map(migrateRecurringToV4);

      const fallbackDemo = createInitialDemoData(currentMonth, initialTheme, initialPrivacy);
      const rawDefaultPlan = (configuracoes?.defaultPlan ??
        fallbackDemo.defaultPlan) as unknown as Record<string, unknown>;

      const monthlyPlans: Record<string, MonthPlan> = {};
      if (configuracoes?.monthlyPlans && typeof configuracoes.monthlyPlans === 'object') {
        for (const [k, v] of Object.entries(configuracoes.monthlyPlans)) {
          if (v && typeof v === 'object') {
            monthlyPlans[k] = normalizePlan(v as unknown as Record<string, unknown>);
          }
        }
      }

      const hydrated: AppData = {
        version: 4,
        isDemoData: Boolean(isDemoData),
        theme: tema && ['azul', 'roxo', 'rosa', 'pb'].includes(tema) ? tema : initialTheme,
        privacyMode: typeof privacyMode === 'boolean' ? privacyMode : initialPrivacy,
        defaultPlan: normalizePlan(rawDefaultPlan),
        monthlyPlans,
        expenses: migratedExpenses,
        extraIncomes: migratedExtraIncomes,
        recurringExpenses: migratedRecurring,
        investments: migratedInvestments,
        categoryRules: normalizeCategoryRules(regrasCategoria),
        ignoredRules: normalizeIgnoredRules(regrasIgnoradas),
        rates: taxas ?? undefined,
      };

      // Conclui migração v3 -> v4 removendo Base64 antigo do array de gastos
      if (!initV4) {
        await saveFullAppData(hydrated);
      }

      return hydrated;
    }

    const demo = createInitialDemoData(currentMonth, initialTheme, initialPrivacy);
    await saveAttachmentBlob(DEMO_RECEIPT_ATTACHMENT_ID, createDemoReceiptBlob(currentMonth));
    await saveFullAppData(demo);
    return demo;
  } catch {
    return createInitialDemoData(currentMonth, initialTheme, initialPrivacy);
  }
}

export async function exportBackupJson(data: AppData): Promise<void> {
  const anexosBase64: Record<string, string> = {};
  const activeExpenses = data.expenses.filter((e) => !e.deletedAt);

  for (const exp of activeExpenses) {
    if (exp.attachmentMeta?.id) {
      const blob = await getAttachmentBlob(exp.attachmentMeta.id);
      if (blob) {
        anexosBase64[exp.attachmentMeta.id] = await blobToDataUrl(blob);
      }
    }
  }

  const payload = {
    version: 4,
    exportedAt: new Date().toISOString(),
    tema: data.theme,
    privacyMode: data.privacyMode,
    configuracoes: {
      defaultPlan: data.defaultPlan,
      monthlyPlans: data.monthlyPlans,
    },
    gastos: activeExpenses,
    rendasExtras: data.extraIncomes.filter((i) => !i.deletedAt),
    gastosRecorrentes: data.recurringExpenses.filter((r) => !r.deletedAt),
    investimentos: data.investments.filter((inv) => !inv.deletedAt),
    regrasCategoria: data.categoryRules,
    regrasIgnoradas: data.ignoredRules,
    rates: data.rates,
    anexosBase64,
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

export async function parseAndImportBackupFile(
  file: File
): Promise<{ ok: true; data: AppData } | { ok: false; message: string }> {
  try {
    const text = await file.text();
    const raw = JSON.parse(text) as Record<string, unknown>;
    if (!raw || typeof raw !== 'object') {
      return { ok: false, message: 'Arquivo JSON inválido.' };
    }

    const rawExpenses = raw.expenses ?? raw.gastos;
    const rawConfig = (raw.configuracoes as Record<string, unknown> | undefined) ?? raw;
    if (!Array.isArray(rawExpenses) || !rawConfig.defaultPlan) {
      return {
        ok: false,
        message: 'Esse arquivo não parece ser um backup válido do Meus Gastos.',
      };
    }

    const externalBlobsMap =
      raw.anexosBase64 && typeof raw.anexosBase64 === 'object'
        ? (raw.anexosBase64 as Record<string, string>)
        : undefined;

    const migratedExpenses: Expense[] = [];
    for (const item of rawExpenses as MaybeLegacyExpense[]) {
      migratedExpenses.push(await migrateExpenseToV4(item, externalBlobsMap));
    }

    const rawInvestments = raw.investments ?? raw.investimentos;
    const migratedInvestments = Array.isArray(rawInvestments)
      ? (rawInvestments as MaybeLegacyInvestment[]).map(migrateInvestmentToV4)
      : [];

    const rawExtras = raw.extraIncomes ?? raw.rendasExtras;
    const migratedExtras = Array.isArray(rawExtras)
      ? (rawExtras as Partial<ExtraIncome>[]).map(migrateExtraIncomeToV4)
      : [];

    const rawRecurring = raw.recurringExpenses ?? raw.gastosRecorrentes;
    const migratedRecurring = Array.isArray(rawRecurring)
      ? (rawRecurring as Partial<RecurringExpense>[]).map(migrateRecurringToV4)
      : [];

    const themeCandidate = String(raw.theme ?? raw.tema ?? 'azul') as ThemeKey;
    const theme: ThemeKey = ['azul', 'roxo', 'rosa', 'pb'].includes(themeCandidate)
      ? themeCandidate
      : 'azul';

    const monthlyPlans: Record<string, MonthPlan> = {};
    if (rawConfig.monthlyPlans && typeof rawConfig.monthlyPlans === 'object') {
      for (const [k, v] of Object.entries(
        rawConfig.monthlyPlans as Record<string, unknown>
      )) {
        if (v && typeof v === 'object') {
          monthlyPlans[k] = normalizePlan(v as Record<string, unknown>);
        }
      }
    }

    const importedData: AppData = {
      version: 4,
      isDemoData: false,
      theme,
      privacyMode: Boolean(raw.privacyMode),
      defaultPlan: normalizePlan(rawConfig.defaultPlan as Record<string, unknown>),
      monthlyPlans,
      expenses: migratedExpenses,
      extraIncomes: migratedExtras,
      recurringExpenses: migratedRecurring,
      investments: migratedInvestments,
      categoryRules: normalizeCategoryRules(raw.categoryRules ?? raw.regrasCategoria),
      ignoredRules: normalizeIgnoredRules(raw.ignoredRules ?? raw.regrasIgnoradas),
      rates: raw.rates && typeof raw.rates === 'object' ? (raw.rates as RatesData) : undefined,
    };

    await saveFullAppData(importedData);
    return { ok: true, data: importedData };
  } catch {
    return {
      ok: false,
      message: 'Não foi possível ler esse arquivo. Escolha um backup .json válido.',
    };
  }
}
