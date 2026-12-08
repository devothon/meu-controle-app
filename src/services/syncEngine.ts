import localforage from 'localforage';
import {
  AppData,
  AttachmentMeta,
  BudgetMode,
  CategoryKey,
  CategoryRulesMap,
  Expense,
  ExtraIncome,
  IncomeStatus,
  Investment,
  MonthPlan,
  PaymentMethod,
  RecurringExpense,
  RecurringKind,
  ThemeKey,
  YieldType,
} from '../types';
import { normalizeIncomeTag } from '../utils/budgetMath';
import { ensureValidUUID, getCurrentMonthKey } from '../utils/format';
import {
  getAttachmentBlob,
  getAttachmentBlobUrl,
  migrateSalaryPlansToIncomesV5,
  normalizePlan,
  saveAttachmentBlob,
  saveFullAppData,
} from './storage';
import { supabase } from './supabase';

export { ensureValidUUID };

const syncMetaStore = localforage.createInstance({
  name: 'meu-controle-app',
  storeName: 'sync_meta',
  description: 'Fila offline (sync_outbox) e cursores de sincronização em nuvem',
  driver: [localforage.INDEXEDDB, localforage.WEBSQL, localforage.LOCALSTORAGE],
});

const OUTBOX_KEY = 'sync_outbox';

export interface SyncOutbox {
  profile: boolean;
  monthlyPlans: string[]; // month_keys ('YYYY-MM')
  expenses: string[]; // IDs
  extraIncomes: string[]; // IDs
  recurringExpenses: string[]; // IDs
  investments: string[]; // IDs
  rules: boolean;
  deletedRules: string[]; // merchant_keys removidas localmente
}

const EMPTY_OUTBOX: SyncOutbox = {
  profile: false,
  monthlyPlans: [],
  expenses: [],
  extraIncomes: [],
  recurringExpenses: [],
  investments: [],
  rules: false,
  deletedRules: [],
};

/** Normaliza todos os IDs locais para UUID v4 antes de sincronizar com o Supabase (preservando attachmentMeta.id) */
export function normalizeDataIdsForCloud(data: AppData): AppData {
  const recurringIdMap = new Map<string, string>();
  const recurringExpenses = data.recurringExpenses.map((rec) => {
    const newId = ensureValidUUID(rec.id);
    recurringIdMap.set(rec.id, newId);
    return { ...rec, id: newId };
  });

  const expenses = data.expenses.map((exp) => ({
    ...exp,
    id: ensureValidUUID(exp.id),
    recurringId: exp.recurringId
      ? recurringIdMap.get(exp.recurringId) ?? ensureValidUUID(exp.recurringId)
      : undefined,
    installmentGroupId: exp.installmentGroupId
      ? ensureValidUUID(exp.installmentGroupId)
      : undefined,
  }));

  const extraIncomes = data.extraIncomes.map((inc) => ({
    ...inc,
    id: ensureValidUUID(inc.id),
    recurringId: inc.recurringId
      ? recurringIdMap.get(inc.recurringId) ?? ensureValidUUID(inc.recurringId)
      : undefined,
  }));

  const investments = data.investments.map((inv) => ({
    ...inv,
    id: ensureValidUUID(inv.id),
  }));

  return {
    ...data,
    expenses,
    extraIncomes,
    recurringExpenses,
    investments,
  };
}

export async function getSyncOutbox(): Promise<SyncOutbox> {
  try {
    const saved = await syncMetaStore.getItem<Partial<SyncOutbox>>(OUTBOX_KEY);
    if (!saved) return { ...EMPTY_OUTBOX };
    return {
      profile: Boolean(saved.profile),
      monthlyPlans: saved.monthlyPlans ?? [],
      expenses: saved.expenses ?? [],
      extraIncomes: saved.extraIncomes ?? [],
      recurringExpenses: saved.recurringExpenses ?? [],
      investments: saved.investments ?? [],
      rules: Boolean(saved.rules),
      deletedRules: saved.deletedRules ?? [],
    };
  } catch {
    return { ...EMPTY_OUTBOX };
  }
}

export async function hasPendingOutbox(): Promise<boolean> {
  const ob = await getSyncOutbox();
  return (
    ob.profile ||
    ob.rules ||
    ob.monthlyPlans.length > 0 ||
    ob.expenses.length > 0 ||
    ob.extraIncomes.length > 0 ||
    ob.recurringExpenses.length > 0 ||
    ob.investments.length > 0 ||
    ob.deletedRules.length > 0
  );
}

export async function markOutboxDirty(patch: Partial<SyncOutbox>): Promise<void> {
  try {
    const current = await getSyncOutbox();
    const next: SyncOutbox = {
      profile: current.profile || Boolean(patch.profile),
      rules: current.rules || Boolean(patch.rules),
      monthlyPlans: Array.from(
        new Set([...current.monthlyPlans, ...(patch.monthlyPlans ?? [])])
      ),
      expenses: Array.from(new Set([...current.expenses, ...(patch.expenses ?? [])])),
      extraIncomes: Array.from(
        new Set([...current.extraIncomes, ...(patch.extraIncomes ?? [])])
      ),
      recurringExpenses: Array.from(
        new Set([...current.recurringExpenses, ...(patch.recurringExpenses ?? [])])
      ),
      investments: Array.from(
        new Set([...current.investments, ...(patch.investments ?? [])])
      ),
      deletedRules: Array.from(
        new Set([...current.deletedRules, ...(patch.deletedRules ?? [])])
      ),
    };
    await syncMetaStore.setItem(OUTBOX_KEY, next);
  } catch {
    // Ignore
  }
}

export async function markEntireDataForOutbox(data: AppData): Promise<void> {
  await syncMetaStore.setItem(OUTBOX_KEY, {
    profile: true,
    monthlyPlans: Object.keys(data.monthlyPlans),
    expenses: data.expenses.map((e) => e.id),
    extraIncomes: data.extraIncomes.map((i) => i.id),
    recurringExpenses: data.recurringExpenses.map((r) => r.id),
    investments: data.investments.map((inv) => inv.id),
    rules: true,
    deletedRules: [],
  } satisfies SyncOutbox);
}

export async function isUserMigratedLocally(userId: string): Promise<boolean> {
  const val = await syncMetaStore.getItem<boolean>(`migrated_user:${userId}`);
  return Boolean(val);
}

export async function markUserMigratedLocally(userId: string): Promise<void> {
  await syncMetaStore.setItem(`migrated_user:${userId}`, true);
}

export async function clearSyncMetaStore(): Promise<void> {
  try {
    await syncMetaStore.clear();
  } catch {
    // Ignore
  }
}

function getExtensionForAttachment(meta: AttachmentMeta): string {
  if (meta.mimeType === 'application/pdf') return 'pdf';
  if (meta.mimeType === 'image/svg+xml') return 'svg';
  if (meta.mimeType === 'image/png') return 'png';
  if (meta.mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

/**
 * Baixa o comprovante sob demanda via Signed URL caso ainda não exista no cache `anexos_blobs`
 * deste aparelho (ex.: foto tirada no iPhone sendo aberta no PC).
 */
export async function resolveAttachmentBlobUrlWithCloud(
  meta: AttachmentMeta
): Promise<string | null> {
  const cachedLocalUrl = await getAttachmentBlobUrl(meta.id);
  if (cachedLocalUrl) return cachedLocalUrl;

  if (!supabase || !meta.storagePath) return null;

  try {
    const { data, error } = await supabase.storage
      .from('receipts')
      .createSignedUrl(meta.storagePath, 300);

    if (error || !data?.signedUrl) return null;

    const response = await fetch(data.signedUrl);
    if (!response.ok) return null;

    const downloadedBlob = await response.blob();
    await saveAttachmentBlob(meta.id, downloadedBlob);
    return URL.createObjectURL(downloadedBlob);
  } catch {
    return null;
  }
}

async function uploadPendingReceiptIfNeeded(
  userId: string,
  expense: Expense
): Promise<Expense> {
  if (
    !supabase ||
    !expense.attachmentMeta ||
    expense.deletedAt ||
    expense.attachmentMeta.storagePath
  ) {
    return expense;
  }

  const blob = await getAttachmentBlob(expense.attachmentMeta.id);
  if (!blob) return expense;

  const ext = getExtensionForAttachment(expense.attachmentMeta);
  const storagePath = `${userId}/${expense.attachmentMeta.id}.${ext}`;

  const { error } = await supabase.storage.from('receipts').upload(storagePath, blob, {
    contentType: expense.attachmentMeta.mimeType,
    upsert: true,
  });

  if (error) {
    return expense;
  }

  return {
    ...expense,
    attachmentMeta: {
      ...expense.attachmentMeta,
      storagePath,
    },
    updatedAt: new Date().toISOString(),
  };
}

function isMissingColumnError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  return (
    e.code === 'PGRST204' ||
    e.code === '42703' ||
    Boolean(e.message && /column .* (does not exist|schema cache)/i.test(e.message))
  );
}

function isNewerOrEqual(remoteIso: string, localIso?: string): boolean {
  if (!localIso) return true;
  const r = Date.parse(remoteIso);
  const l = Date.parse(localIso);
  if (!Number.isFinite(r) || !Number.isFinite(l)) return true;
  return r >= l;
}

function mergeRecordsLWW<T extends { id: string; updatedAt: string }>(
  localList: T[],
  remoteList: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of localList) {
    map.set(item.id, item);
  }
  for (const remote of remoteList) {
    const existing = map.get(remote.id);
    if (!existing || isNewerOrEqual(remote.updatedAt, existing.updatedAt)) {
      map.set(remote.id, remote);
    }
  }
  return Array.from(map.values());
}

/**
 * Executa sincronização bidirecional completa (Push Outbox + Incremental Delta Pull LWW)
 * retornando o estado consolidado para atualizar a UI.
 */
export async function synchronizeWithCloud(
  userId: string,
  currentData: AppData
): Promise<{ ok: boolean; data: AppData; errorMessage?: string }> {
  if (!supabase) {
    return { ok: false, data: currentData, errorMessage: 'Nuvem não configurada.' };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, data: currentData, errorMessage: 'Aparelho offline.' };
  }

  try {
    let workingData = normalizeDataIdsForCloud(currentData);
    const outbox = await getSyncOutbox();
    const syncStartedIso = new Date().toISOString();

    // =========================================================================
    // FASE 1: PUSH OUTBOX (Envia mutações locais pendentes para o Supabase)
    // =========================================================================

    if (outbox.profile) {
      const { error } = await supabase.from('user_profiles').upsert(
        {
          user_id: userId,
          theme: workingData.theme,
          default_plan: workingData.defaultPlan,
          updated_at: syncStartedIso,
        },
        { onConflict: 'user_id' }
      );
      if (error) throw error;
    }

    if (outbox.monthlyPlans.length > 0) {
      const planRows = outbox.monthlyPlans
        .filter((mKey) => Boolean(workingData.monthlyPlans[mKey]))
        .map((mKey) => {
          const p = workingData.monthlyPlans[mKey];
          return {
            user_id: userId,
            month_key: mKey,
            salary: p.salary,
            investment_goal: p.investmentGoal,
            limits: p.limits,
            budget_mode: p.budgetMode ?? 'fixed',
            updated_at: syncStartedIso,
          };
        });

      if (planRows.length > 0) {
        const { error } = await supabase
          .from('monthly_plans')
          .upsert(planRows, { onConflict: 'user_id,month_key' });
        if (error) {
          if (isMissingColumnError(error)) {
            const legacyPlanRows = planRows.map(({ budget_mode: _bm, ...rest }) => rest);
            const { error: retryErr } = await supabase
              .from('monthly_plans')
              .upsert(legacyPlanRows, { onConflict: 'user_id,month_key' });
            if (retryErr) throw retryErr;
          } else {
            throw error;
          }
        }
      }
    }

    if (outbox.expenses.length > 0) {
      const dirtySet = new Set(outbox.expenses.map(ensureValidUUID));
      const updatedExpensesList: Expense[] = [];
      const dirtyExpensesToPush: Expense[] = [];

      for (const exp of workingData.expenses) {
        if (dirtySet.has(exp.id)) {
          const withUploadedReceipt = await uploadPendingReceiptIfNeeded(userId, exp);
          updatedExpensesList.push(withUploadedReceipt);
          dirtyExpensesToPush.push(withUploadedReceipt);
        } else {
          updatedExpensesList.push(exp);
        }
      }
      workingData = { ...workingData, expenses: updatedExpensesList };

      const hashesToCheck = dirtyExpensesToPush
        .filter((e) => e.importHash && !e.deletedAt)
        .map((e) => e.importHash as string);

      const serverHashToId = new Map<string, string>();
      if (hashesToCheck.length > 0) {
        const { data: existingHashRows } = await supabase
          .from('expenses')
          .select('id, import_hash')
          .eq('user_id', userId)
          .is('deleted_at', null)
          .in('import_hash', hashesToCheck);

        for (const row of existingHashRows ?? []) {
          if (row.import_hash && row.id) {
            serverHashToId.set(String(row.import_hash), String(row.id));
          }
        }
      }

      const safeRows = dirtyExpensesToPush
        .filter((exp) => {
          if (!exp.importHash || exp.deletedAt) return true;
          const existingServerId = serverHashToId.get(exp.importHash);
          return !existingServerId || existingServerId === exp.id;
        })
        .map((exp) => ({
          id: exp.id,
          user_id: userId,
          date: exp.date,
          description: exp.description,
          amount: exp.amount,
          category: exp.category,
          payment_method: exp.paymentMethod,
          status: exp.status ?? 'pago',
          is_estimated: Boolean(exp.isEstimated),
          estimated_amount:
            typeof exp.estimatedAmount === 'number' ? exp.estimatedAmount : null,
          import_hash: exp.importHash ?? null,
          recurring_id: exp.recurringId ?? null,
          installment_group_id: exp.installmentGroupId ?? null,
          installment_number:
            typeof exp.installmentNumber === 'number' ? exp.installmentNumber : null,
          installment_total:
            typeof exp.installmentTotal === 'number' ? exp.installmentTotal : null,
          attachment_meta: exp.attachmentMeta ?? null,
          created_at: exp.createdAt,
          updated_at: exp.updatedAt,
          deleted_at: exp.deletedAt ?? null,
        }));

      if (safeRows.length > 0) {
        const { error } = await supabase
          .from('expenses')
          .upsert(safeRows, { onConflict: 'id' });
        if (error) {
          if (isMissingColumnError(error)) {
            const legacyRows = safeRows.map(
              ({
                is_estimated: _ie,
                estimated_amount: _ea,
                installment_group_id: _ig,
                installment_number: _in,
                installment_total: _it,
                ...rest
              }) => rest
            );
            const { error: retryErr } = await supabase
              .from('expenses')
              .upsert(legacyRows, { onConflict: 'id' });
            if (retryErr) throw retryErr;
          } else {
            throw error;
          }
        }
      }
    }

    if (outbox.extraIncomes.length > 0) {
      const dirtySet = new Set(outbox.extraIncomes.map(ensureValidUUID));
      const dirtyIncomesToPush = workingData.extraIncomes.filter((inc) =>
        dirtySet.has(inc.id)
      );

      // Protege contra colisão no índice único parcial extra_incomes_user_import_hash_idx
      const incomeHashesToCheck = dirtyIncomesToPush
        .filter((inc) => inc.importHash && !inc.deletedAt)
        .map((inc) => inc.importHash as string);

      const serverIncomeHashToId = new Map<string, string>();
      if (incomeHashesToCheck.length > 0) {
        const { data: existingIncRows, error: hashQueryErr } = await supabase
          .from('extra_incomes')
          .select('id, import_hash')
          .eq('user_id', userId)
          .is('deleted_at', null)
          .in('import_hash', incomeHashesToCheck);

        if (!hashQueryErr) {
          for (const row of existingIncRows ?? []) {
            if (row.import_hash && row.id) {
              serverIncomeHashToId.set(String(row.import_hash), String(row.id));
            }
          }
        }
      }

      const rows = dirtyIncomesToPush
        .filter((inc) => {
          if (!inc.importHash || inc.deletedAt) return true;
          const existingServerId = serverIncomeHashToId.get(inc.importHash);
          return !existingServerId || existingServerId === inc.id;
        })
        .map((inc) => ({
          id: inc.id,
          user_id: userId,
          date: inc.date,
          description: inc.description,
          amount: inc.amount,
          status: inc.status ?? 'recebido',
          tag: inc.tag ?? 'Extra',
          recurring_id: inc.recurringId ?? null,
          import_hash: inc.importHash ?? null,
          created_at: inc.createdAt,
          updated_at: inc.updatedAt,
          deleted_at: inc.deletedAt ?? null,
        }));

      if (rows.length > 0) {
        const { error } = await supabase
          .from('extra_incomes')
          .upsert(rows, { onConflict: 'id' });
        if (error) {
          if (isMissingColumnError(error)) {
            const legacyRows = rows.map(
              ({
                status: _s,
                tag: _t,
                recurring_id: _rid,
                import_hash: _ih,
                ...rest
              }) => rest
            );
            const { error: retryErr } = await supabase
              .from('extra_incomes')
              .upsert(legacyRows, { onConflict: 'id' });
            if (retryErr) throw retryErr;
          } else {
            throw error;
          }
        }
      }
    }

    if (outbox.recurringExpenses.length > 0) {
      const dirtySet = new Set(outbox.recurringExpenses.map(ensureValidUUID));
      const rows = workingData.recurringExpenses
        .filter((rec) => dirtySet.has(rec.id))
        .map((rec) => ({
          id: rec.id,
          user_id: userId,
          description: rec.description,
          amount: rec.amount,
          category: rec.category,
          payment_method: rec.paymentMethod,
          day_of_month: rec.dayOfMonth,
          active: rec.active,
          kind: rec.kind ?? 'expense',
          is_variable_amount: Boolean(rec.isVariableAmount),
          match_keywords: rec.matchKeywords ?? [],
          income_tag: rec.incomeTag ?? null,
          created_at: rec.createdAt,
          updated_at: rec.updatedAt,
          deleted_at: rec.deletedAt ?? null,
        }));

      if (rows.length > 0) {
        const { error } = await supabase
          .from('recurring_expenses')
          .upsert(rows, { onConflict: 'id' });
        if (error) {
          if (isMissingColumnError(error)) {
            const legacyRows = rows.map(
              ({
                kind: _k,
                is_variable_amount: _iv,
                match_keywords: _mk,
                income_tag: _it,
                ...rest
              }) => rest
            );
            const { error: retryErr } = await supabase
              .from('recurring_expenses')
              .upsert(legacyRows, { onConflict: 'id' });
            if (retryErr) throw retryErr;
          } else {
            throw error;
          }
        }
      }
    }

    if (outbox.investments.length > 0) {
      const dirtySet = new Set(outbox.investments.map(ensureValidUUID));
      const rows = workingData.investments
        .filter((inv) => dirtySet.has(inv.id))
        .map((inv) => ({
          id: inv.id,
          user_id: userId,
          date: inv.date,
          amount: inv.amount,
          type: inv.type,
          institution_or_goal: inv.institutionOrGoal,
          yield_type: inv.yieldType ?? 'cdi',
          yield_percent: typeof inv.yieldPercent === 'number' ? inv.yieldPercent : 100,
          created_at: inv.createdAt,
          updated_at: inv.updatedAt,
          deleted_at: inv.deletedAt ?? null,
        }));

      if (rows.length > 0) {
        const { error } = await supabase
          .from('investments')
          .upsert(rows, { onConflict: 'id' });
        if (error) throw error;
      }
    }

    if (outbox.rules || outbox.deletedRules.length > 0) {
      const ruleRows: Array<{
        user_id: string;
        merchant_key: string;
        rule_type: 'category' | 'ignore';
        category: string | null;
        updated_at: string;
        deleted_at: string | null;
      }> = [];

      const activeKeys = new Set<string>();

      for (const [merchantKey, cat] of Object.entries(workingData.categoryRules)) {
        activeKeys.add(merchantKey);
        ruleRows.push({
          user_id: userId,
          merchant_key: merchantKey,
          rule_type: 'category',
          category: cat,
          updated_at: syncStartedIso,
          deleted_at: null,
        });
      }

      for (const ignoredKey of workingData.ignoredRules) {
        if (activeKeys.has(ignoredKey)) continue;
        activeKeys.add(ignoredKey);
        ruleRows.push({
          user_id: userId,
          merchant_key: ignoredKey,
          rule_type: 'ignore',
          category: null,
          updated_at: syncStartedIso,
          deleted_at: null,
        });
      }

      for (const delKey of outbox.deletedRules) {
        if (activeKeys.has(delKey)) continue;
        ruleRows.push({
          user_id: userId,
          merchant_key: delKey,
          rule_type: 'category',
          category: null,
          updated_at: syncStartedIso,
          deleted_at: syncStartedIso,
        });
      }

      if (ruleRows.length > 0) {
        const { error } = await supabase
          .from('import_rules')
          .upsert(ruleRows, { onConflict: 'user_id,merchant_key' });
        if (error) throw error;
      }
    }

    // Limpa a fila após push bem-sucedido
    await syncMetaStore.setItem(OUTBOX_KEY, { ...EMPTY_OUTBOX });

    // =========================================================================
    // FASE 2: INCREMENTAL DELTA PULL (Busca novidades após last_synced_at)
    // =========================================================================
    const lastSyncedKey = `last_synced_at:${userId}`;
    const lastSyncedAt = await syncMetaStore.getItem<string>(lastSyncedKey);

    const sinceIso = lastSyncedAt
      ? new Date(Math.max(0, Date.parse(lastSyncedAt) - 10000)).toISOString()
      : null;

    const buildQuery = (table: string) => {
      const q = supabase!.from(table).select('*').eq('user_id', userId);
      return sinceIso ? q.gte('updated_at', sinceIso) : q;
    };

    const [
      profileRes,
      plansRes,
      expensesRes,
      extrasRes,
      recurringRes,
      investmentsRes,
      rulesRes,
    ] = await Promise.all([
      buildQuery('user_profiles'),
      buildQuery('monthly_plans'),
      buildQuery('expenses'),
      buildQuery('extra_incomes'),
      buildQuery('recurring_expenses'),
      buildQuery('investments'),
      buildQuery('import_rules'),
    ]);

    if (expensesRes.error) throw expensesRes.error;

    let mergedTheme: ThemeKey = workingData.theme;
    let mergedDefaultPlan: MonthPlan = workingData.defaultPlan;

    if (profileRes.data && profileRes.data.length > 0) {
      const prof = profileRes.data[0] as {
        theme?: string;
        default_plan?: Record<string, unknown>;
      };
      if (prof.theme && ['azul', 'roxo', 'rosa', 'pb'].includes(prof.theme)) {
        mergedTheme = prof.theme as ThemeKey;
      }
      if (prof.default_plan && typeof prof.default_plan === 'object') {
        mergedDefaultPlan = normalizePlan(prof.default_plan);
      }
    }

    const mergedMonthlyPlans: Record<string, MonthPlan> = { ...workingData.monthlyPlans };
    for (const row of plansRes.data ?? []) {
      const r = row as {
        month_key: string;
        salary: number;
        investment_goal: number;
        limits: Record<CategoryKey, number>;
        budget_mode?: string;
      };
      const budgetMode: BudgetMode = r.budget_mode === 'percent' ? 'percent' : 'fixed';
      mergedMonthlyPlans[r.month_key] = {
        salary: Number(r.salary) || 0,
        investmentGoal: Number(r.investment_goal) || 0,
        budgetMode,
        limits: {
          fixas: Number(r.limits?.fixas) || 0,
          rotina: Number(r.limits?.rotina) || 0,
          lazer: Number(r.limits?.lazer) || 0,
        },
      };
    }

    const remoteExpenses: Expense[] = (expensesRes.data ?? []).map((row) => ({
      id: String(row.id),
      date: String(row.date),
      description: String(row.description),
      amount: Number(row.amount),
      category: row.category as CategoryKey,
      paymentMethod: row.payment_method as PaymentMethod,
      status: row.status === 'pendente' ? 'pendente' : 'pago',
      isEstimated: Boolean(row.is_estimated),
      estimatedAmount:
        row.estimated_amount != null && row.estimated_amount !== ''
          ? Number(row.estimated_amount)
          : undefined,
      importHash: row.import_hash ? String(row.import_hash) : undefined,
      recurringId: row.recurring_id ? String(row.recurring_id) : undefined,
      installmentGroupId: row.installment_group_id
        ? String(row.installment_group_id)
        : undefined,
      installmentNumber:
        row.installment_number != null ? Number(row.installment_number) : undefined,
      installmentTotal:
        row.installment_total != null ? Number(row.installment_total) : undefined,
      attachmentMeta: row.attachment_meta
        ? (row.attachment_meta as AttachmentMeta)
        : undefined,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      deletedAt: row.deleted_at ? String(row.deleted_at) : null,
    }));

    const remoteActiveHashes = new Set(
      remoteExpenses
        .filter((e) => e.importHash && !e.deletedAt)
        .map((e) => e.importHash as string)
    );
    const remoteIds = new Set(remoteExpenses.map((e) => e.id));
    const filteredLocalExpenses = workingData.expenses.filter((localExp) => {
      if (remoteIds.has(localExp.id)) return true;
      if (
        localExp.importHash &&
        !localExp.deletedAt &&
        remoteActiveHashes.has(localExp.importHash)
      ) {
        return false;
      }
      return true;
    });

    const mergedExpenses = mergeRecordsLWW(filteredLocalExpenses, remoteExpenses);

    const remoteExtras: ExtraIncome[] = (extrasRes.data ?? []).map((row) => {
      const status: IncomeStatus = row.status === 'previsto' ? 'previsto' : 'recebido';
      return {
        id: String(row.id),
        date: String(row.date),
        description: String(row.description),
        amount: Number(row.amount),
        status,
        tag: normalizeIncomeTag(row.tag),
        recurringId: row.recurring_id ? String(row.recurring_id) : undefined,
        importHash: row.import_hash ? String(row.import_hash) : undefined,
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
        deletedAt: row.deleted_at ? String(row.deleted_at) : null,
      };
    });

    const remoteIncomeHashes = new Set(
      remoteExtras
        .filter((inc) => inc.importHash && !inc.deletedAt)
        .map((inc) => inc.importHash as string)
    );
    const remoteIncomeIds = new Set(remoteExtras.map((inc) => inc.id));
    const filteredLocalIncomes = workingData.extraIncomes.filter((localInc) => {
      if (remoteIncomeIds.has(localInc.id)) return true;
      if (
        localInc.importHash &&
        !localInc.deletedAt &&
        remoteIncomeHashes.has(localInc.importHash)
      ) {
        return false;
      }
      return true;
    });

    const mergedExtras = mergeRecordsLWW(filteredLocalIncomes, remoteExtras);

    const remoteRecurring: RecurringExpense[] = (recurringRes.data ?? []).map((row) => {
      const kind: RecurringKind = row.kind === 'income' ? 'income' : 'expense';
      const matchKeywords = Array.isArray(row.match_keywords)
        ? row.match_keywords.filter((k: unknown): k is string => typeof k === 'string')
        : [];
      return {
        id: String(row.id),
        description: String(row.description),
        amount: Number(row.amount),
        category: row.category as CategoryKey,
        paymentMethod: row.payment_method as PaymentMethod,
        dayOfMonth: Number(row.day_of_month) || 10,
        active: Boolean(row.active),
        kind,
        isVariableAmount: Boolean(row.is_variable_amount),
        matchKeywords,
        incomeTag:
          kind === 'income'
            ? normalizeIncomeTag(row.income_tag ?? 'Salário')
            : row.income_tag
              ? normalizeIncomeTag(row.income_tag)
              : undefined,
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
        deletedAt: row.deleted_at ? String(row.deleted_at) : null,
      };
    });
    const mergedRecurring = mergeRecordsLWW(workingData.recurringExpenses, remoteRecurring);

    const remoteInvestments: Investment[] = (investmentsRes.data ?? []).map((row) => ({
      id: String(row.id),
      date: String(row.date),
      amount: Number(row.amount),
      type: String(row.type),
      institutionOrGoal: String(row.institution_or_goal),
      yieldType: (row.yield_type as YieldType) ?? 'cdi',
      yieldPercent: typeof row.yield_percent === 'number' ? Number(row.yield_percent) : 100,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      deletedAt: row.deleted_at ? String(row.deleted_at) : null,
    }));
    const mergedInvestments = mergeRecordsLWW(workingData.investments, remoteInvestments);

    const mergedCategoryRules: CategoryRulesMap = { ...workingData.categoryRules };
    const mergedIgnoredSet = new Set<string>(workingData.ignoredRules);

    for (const row of rulesRes.data ?? []) {
      const r = row as {
        merchant_key: string;
        rule_type: 'category' | 'ignore';
        category: CategoryKey | null;
        deleted_at: string | null;
      };
      if (r.deleted_at) {
        delete mergedCategoryRules[r.merchant_key];
        mergedIgnoredSet.delete(r.merchant_key);
      } else if (r.rule_type === 'category' && r.category) {
        mergedCategoryRules[r.merchant_key] = r.category;
        mergedIgnoredSet.delete(r.merchant_key);
      } else if (r.rule_type === 'ignore') {
        mergedIgnoredSet.add(r.merchant_key);
        delete mergedCategoryRules[r.merchant_key];
      }
    }

    const preConsolidated: AppData = {
      ...workingData,
      version: 5,
      isDemoData: false,
      theme: mergedTheme,
      defaultPlan: mergedDefaultPlan,
      monthlyPlans: mergedMonthlyPlans,
      expenses: mergedExpenses,
      extraIncomes: mergedExtras,
      recurringExpenses: mergedRecurring,
      investments: mergedInvestments,
      categoryRules: mergedCategoryRules,
      ignoredRules: Array.from(mergedIgnoredSet),
    };

    // Caso a conta na nuvem ainda tivesse planos v4 com `salary > 0`, migra de forma determinística
    const postPullMigrated = migrateSalaryPlansToIncomesV5(
      preConsolidated,
      getCurrentMonthKey()
    );

    if (postPullMigrated.changed) {
      const d = postPullMigrated.diff;
      if (
        d.profile ||
        d.monthlyPlans.length > 0 ||
        d.extraIncomes.length > 0 ||
        d.recurringExpenses.length > 0
      ) {
        await markOutboxDirty(d);
      }
    }

    await saveFullAppData(postPullMigrated.data);
    await syncMetaStore.setItem(lastSyncedKey, syncStartedIso);

    return { ok: true, data: postPullMigrated.data };
  } catch (err) {
    return {
      ok: false,
      data: currentData,
      errorMessage:
        err instanceof Error ? err.message : 'Falha temporária ao sincronizar com a nuvem.',
    };
  }
}
