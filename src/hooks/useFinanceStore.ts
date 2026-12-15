import { User } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloudSyncState } from '../components/SyncStatusBadge';
import { createInitialDemoData, DEFAULT_DEMO_PLAN, THEME_MAP } from '../data/initialData';
import { extractMerchantKey } from '../services/categorizer';
import {
  DEFAULT_FALLBACK_RATES,
  fetchCurrentRates,
  shouldRefreshRates,
} from '../services/ratesApi';
import {
  clearAllLocalStores,
  consumePendingV5MigrationOutbox,
  exportBackupJson,
  loadAppData,
  parseAndImportBackupFile,
  persistDemoFlag,
  persistExpenses,
  persistExtraIncomes,
  persistInvestments,
  persistPlans,
  persistPrivacyMode,
  persistRates,
  persistRecurringExpenses,
  persistRules,
  persistTheme,
  persistThemeSync,
  readSavedPrivacySync,
  readSavedThemeSync,
  saveAttachmentBlob,
  saveFullAppData,
} from '../services/storage';
import { supabase } from '../services/supabase';
import {
  clearSyncMetaStore,
  isUserMigratedLocally,
  markEntireDataForOutbox,
  markOutboxDirty,
  markUserMigratedLocally,
  normalizeDataIdsForCloud,
  synchronizeWithCloud,
} from '../services/syncEngine';
import {
  AppData,
  AttachmentMeta,
  CategoryRulesMap,
  Expense,
  ExtraIncome,
  Investment,
  MonthPlan,
  PaymentMethod,
  RatesData,
  RecurringExpense,
  ThemeKey,
} from '../types';
import { computeRollingVariableEstimate, normalizeIncomeTag } from '../utils/budgetMath';
import {
  buildDateForMonthDay,
  generateUUID,
  getCurrentMonthKey,
  shiftMonth,
} from '../utils/format';

export interface InstallmentPlanInput {
  count: number; // 1..24
  amountMode: 'total' | 'per_installment';
}

export type NewExpenseInput = Omit<Expense, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>;
export type NewInvestmentInput = Omit<
  Investment,
  'id' | 'createdAt' | 'updatedAt' | 'deletedAt'
>;
export type NewExtraIncomeInput = Omit<
  ExtraIncome,
  'id' | 'createdAt' | 'updatedAt' | 'deletedAt'
>;
export type NewRecurringInput = Omit<
  RecurringExpense,
  'id' | 'createdAt' | 'updatedAt' | 'deletedAt'
>;

export interface ReconciledExpenseImport {
  pendingExpenseId: string;
  realAmount: number;
  paidDate: string;
  paymentMethod: PaymentMethod;
  importHash: string;
}

export interface StatementImportBatchPayload {
  newExpenses: NewExpenseInput[];
  reconciledExpenses: ReconciledExpenseImport[];
  newIncomes: NewExtraIncomeInput[];
  learnedRules: CategoryRulesMap;
  newIgnoredRules: string[];
}

function createCleanEmptyState(theme: ThemeKey, privacyMode = false): AppData {
  return {
    version: 5,
    isDemoData: false,
    theme,
    privacyMode,
    defaultPlan: {
      salary: 0,
      investmentGoal: DEFAULT_DEMO_PLAN.investmentGoal,
      budgetMode: DEFAULT_DEMO_PLAN.budgetMode ?? 'fixed',
      limits: { ...DEFAULT_DEMO_PLAN.limits },
    },
    monthlyPlans: {},
    expenses: [],
    extraIncomes: [],
    recurringExpenses: [],
    investments: [],
    categoryRules: {},
    ignoredRules: [],
  };
}

export function useFinanceStore() {
  const [data, setData] = useState<AppData>(() =>
    createInitialDemoData(
      getCurrentMonthKey(),
      readSavedThemeSync(),
      readSavedPrivacySync()
    )
  );
  const [isLoaded, setIsLoaded] = useState(false);
  const [isRefreshingRates, setIsRefreshingRates] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey);

  // Estado de Autenticação e Sincronização em Nuvem
  const [user, setUser] = useState<User | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [hasSyncOfflinePending, setHasSyncOfflinePending] = useState<boolean>(false);
  const [migrationPrompt, setMigrationPrompt] = useState<{
    userId: string;
    count: number;
  } | null>(null);
  const [isProcessingMigration, setIsProcessingMigration] = useState<boolean>(false);

  const dataRef = useRef<AppData>(data);
  dataRef.current = data;
  const userRef = useRef<User | null>(user);
  userRef.current = user;
  const syncInFlightRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<number | null>(null);

  // Carrega dados locais do IndexedDB (com migração automática v4 -> v5)
  useEffect(() => {
    let active = true;
    loadAppData().then((loaded) => {
      if (!active) return;
      dataRef.current = loaded;
      setData(loaded);
      setIsLoaded(true);

      if (shouldRefreshRates(loaded.rates)) {
        setIsRefreshingRates(true);
        fetchCurrentRates()
          .then((freshRates) => {
            if (!active) return;
            setData((prev) => {
              void persistRates(freshRates);
              return { ...prev, rates: freshRates };
            });
          })
          .catch(() => {
            if (!active) return;
            setData((prev) => {
              const fallback = prev.rates ?? DEFAULT_FALLBACK_RATES;
              void persistRates(fallback);
              return { ...prev, rates: fallback };
            });
          })
          .finally(() => {
            if (active) setIsRefreshingRates(false);
          });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Monitora sessão do Supabase Auth (se configurado)
  useEffect(() => {
    if (!supabase) return;
    let mounted = true;

    supabase.auth.getSession().then(({ data: sessionData }) => {
      if (mounted) {
        setUser(sessionData.session?.user ?? null);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setUser(session?.user ?? null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Monitora conectividade online/offline do navegador
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Executa sincronização completa com proteção contra concorrência
  const syncNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const activeUser = userRef.current;
    if (!activeUser || !supabase) {
      return { ok: false, message: 'Entre na sua conta para sincronizar.' };
    }
    if (syncInFlightRef.current) {
      return { ok: true, message: 'Sincronização em andamento...' };
    }

    syncInFlightRef.current = true;
    setIsSyncing(true);

    try {
      const result = await synchronizeWithCloud(activeUser.id, dataRef.current);
      if (result.ok) {
        dataRef.current = result.data;
        setData(result.data);
        setHasSyncOfflinePending(false);
        return { ok: true, message: 'Dados sincronizados com a nuvem!' };
      }
      setHasSyncOfflinePending(true);
      return {
        ok: false,
        message: result.errorMessage || 'Salvo neste aparelho (offline).',
      };
    } finally {
      syncInFlightRef.current = false;
      setIsSyncing(false);
    }
  }, []);

  // Agenda push automático em debounce (~1,5s) após alterações locais
  const scheduleAutoSync = useCallback(() => {
    if (!userRef.current || !supabase) return;
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      void syncNow();
    }, 1500);
  }, [syncNow]);

  // Verifica migração segura no primeiro login (e enfileira diff v4->v5 apenas quando logado)
  useEffect(() => {
    if (!isLoaded || !user || !supabase) return;
    let cancelled = false;

    isUserMigratedLocally(user.id).then(async (alreadyMigrated) => {
      if (cancelled) return;

      if (alreadyMigrated) {
        const v5Diff = consumePendingV5MigrationOutbox();
        if (v5Diff) {
          await markOutboxDirty(v5Diff);
        }
        void syncNow();
        return;
      }

      const current = dataRef.current;
      const realLocalCount = !current.isDemoData
        ? current.expenses.filter((e) => !e.deletedAt).length +
          current.investments.filter((i) => !i.deletedAt).length +
          current.extraIncomes.filter((x) => !x.deletedAt).length
        : 0;

      if (realLocalCount > 0) {
        setMigrationPrompt({ userId: user.id, count: realLocalCount });
      } else {
        consumePendingV5MigrationOutbox();
        const cleanBase = createCleanEmptyState(current.theme, current.privacyMode);
        setData(cleanBase);
        dataRef.current = cleanBase;
        await saveFullAppData(cleanBase);
        await markUserMigratedLocally(user.id);
        void syncNow();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isLoaded, user, syncNow]);

  const confirmMergeLocalToCloud = useCallback(async () => {
    if (!migrationPrompt) return;
    setIsProcessingMigration(true);
    try {
      consumePendingV5MigrationOutbox();
      const normalized = normalizeDataIdsForCloud({
        ...dataRef.current,
        isDemoData: false,
      });
      setData(normalized);
      dataRef.current = normalized;
      await saveFullAppData(normalized);
      await markEntireDataForOutbox(normalized);
      await markUserMigratedLocally(migrationPrompt.userId);
      setMigrationPrompt(null);
      await syncNow();
    } finally {
      setIsProcessingMigration(false);
    }
  }, [migrationPrompt, syncNow]);

  const useOnlyCloudAccount = useCallback(async () => {
    if (!migrationPrompt) return;
    setIsProcessingMigration(true);
    try {
      consumePendingV5MigrationOutbox();
      const clean = createCleanEmptyState(
        dataRef.current.theme,
        dataRef.current.privacyMode
      );
      setData(clean);
      dataRef.current = clean;
      await clearAllLocalStores();
      await clearSyncMetaStore();
      await saveFullAppData(clean);
      await markUserMigratedLocally(migrationPrompt.userId);
      setMigrationPrompt(null);
      await syncNow();
    } finally {
      setIsProcessingMigration(false);
    }
  }, [migrationPrompt, syncNow]);

  // Sincroniza ao voltar para a aba (visibilitychange) ou reconectar na internet (online)
  useEffect(() => {
    if (!user || !supabase || migrationPrompt) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncNow();
      }
    };
    const handleReconnect = () => {
      void syncNow();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleReconnect);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleReconnect);
    };
  }, [user, migrationPrompt, syncNow]);

  // Logout seguro limpando todos os dados locais da sessão
  const signOutAccount = useCallback(async () => {
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setMigrationPrompt(null);
    setHasSyncOfflinePending(false);
    consumePendingV5MigrationOutbox();

    const currentTheme = dataRef.current.theme;
    await clearAllLocalStores();
    await clearSyncMetaStore();
    const clean = createCleanEmptyState(currentTheme, false);
    await saveFullAppData(clean);
    dataRef.current = clean;
    setData(clean);
  }, []);

  // Estado consolidado do indicador visual de nuvem
  const syncState: CloudSyncState = useMemo(() => {
    if (!user) return 'local';
    if (!isOnline || hasSyncOfflinePending) return 'offline';
    if (isSyncing) return 'syncing';
    return 'synced';
  }, [user, isOnline, hasSyncOfflinePending, isSyncing]);

  // Sincroniza atributo data-theme, color-scheme, fundo raiz e meta tags mobile
  useEffect(() => {
    const themeMeta = THEME_MAP[data.theme];
    const isDark = data.theme === 'pb';
    document.documentElement.setAttribute('data-theme', data.theme);
    document.documentElement.style.backgroundColor = themeMeta.rootBgColor;
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    if (document.body) {
      document.body.style.backgroundColor = themeMeta.rootBgColor;
    }
    persistThemeSync(data.theme);

    const themeColorMetas = document.querySelectorAll('meta[name="theme-color"]');
    if (themeColorMetas.length > 0) {
      themeColorMetas.forEach((metaEl) => {
        metaEl.setAttribute('content', themeMeta.metaThemeColor);
      });
    } else if (document.head) {
      const metaEl = document.createElement('meta');
      metaEl.id = 'meta-theme-color';
      metaEl.name = 'theme-color';
      metaEl.content = themeMeta.metaThemeColor;
      document.head.appendChild(metaEl);
    }

    const metaAppleStatus = document.getElementById('meta-apple-status-bar');
    if (metaAppleStatus) {
      metaAppleStatus.setAttribute(
        'content',
        isDark ? 'black-translucent' : 'default'
      );
    }
  }, [data.theme]);

  const setTheme = useCallback(
    (theme: ThemeKey) => {
      void persistTheme(theme);
      setData((prev) => ({ ...prev, theme }));
      void markOutboxDirty({ profile: true }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  const togglePrivacyMode = useCallback(() => {
    setData((prev) => {
      const next = !prev.privacyMode;
      void persistPrivacyMode(next);
      return { ...prev, privacyMode: next };
    });
  }, []);

  const currentRates: RatesData = data.rates ?? DEFAULT_FALLBACK_RATES;

  const refreshRatesNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    setIsRefreshingRates(true);
    try {
      const fresh = await fetchCurrentRates();
      void persistRates(fresh);
      setData((prev) => ({ ...prev, rates: fresh }));
      return {
        ok: true,
        message: `Taxas atualizadas! CDI ${fresh.cdi.toFixed(2).replace('.', ',')}% a.a.`,
      };
    } catch {
      return {
        ok: false,
        message: 'Sem conexão no momento. Mantendo a última taxa salva.',
      };
    } finally {
      setIsRefreshingRates(false);
    }
  }, []);

  const setManualRates = useCallback((cdi: number, selic: number) => {
    const manual: RatesData = {
      cdi: Math.max(0, cdi),
      selic: Math.max(0, selic),
      updatedAt: new Date().toISOString(),
      source: 'manual',
    };
    void persistRates(manual);
    setData((prev) => ({ ...prev, rates: manual }));
  }, []);

  // Coleções ativas filtradas
  const activeExpenses = useMemo(
    () => data.expenses.filter((e) => !e.deletedAt),
    [data.expenses]
  );

  const activeExtraIncomes = useMemo(
    () => data.extraIncomes.filter((inc) => !inc.deletedAt),
    [data.extraIncomes]
  );

  const activeRecurringExpenses = useMemo(
    () => data.recurringExpenses.filter((rec) => !rec.deletedAt),
    [data.recurringExpenses]
  );

  const activeInvestments = useMemo(
    () =>
      data.investments
        .filter((inv) => !inv.deletedAt)
        .sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return b.createdAt.localeCompare(a.createdAt);
        }),
    [data.investments]
  );

  const currentPlan: MonthPlan = useMemo(() => {
    return data.monthlyPlans[selectedMonth] ?? data.defaultPlan;
  }, [data.monthlyPlans, data.defaultPlan, selectedMonth]);

  const monthExpenses = useMemo(() => {
    return activeExpenses
      .filter((e) => e.date.slice(0, 7) === selectedMonth)
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [activeExpenses, selectedMonth]);

  const monthExtraIncomes = useMemo(() => {
    return activeExtraIncomes
      .filter((inc) => inc.date.slice(0, 7) === selectedMonth)
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [activeExtraIncomes, selectedMonth]);

  const monthInvestments = useMemo(() => {
    return activeInvestments.filter((inv) => inv.date.slice(0, 7) === selectedMonth);
  }, [activeInvestments, selectedMonth]);

  // Verifica modelos recorrentes (entradas + contas) ainda não lançados no mês selecionado
  const pendingRecurringForMonth = useMemo(() => {
    const launchedIds = new Set<string>();
    for (const e of monthExpenses) {
      if (e.recurringId) launchedIds.add(e.recurringId);
    }
    for (const inc of monthExtraIncomes) {
      if (inc.recurringId) launchedIds.add(inc.recurringId);
    }
    return activeRecurringExpenses.filter(
      (rec) => rec.active && !launchedIds.has(rec.id)
    );
  }, [activeRecurringExpenses, monthExpenses, monthExtraIncomes]);

  // Gastos CRUD + Parcelamento no Crédito + Outbox
  const addExpense = useCallback(
    async (
      input: NewExpenseInput,
      newBlob?: Blob,
      installmentPlan?: InstallmentPlanInput
    ): Promise<{ createdCount: number; undo?: () => void }> => {
      if (newBlob && input.attachmentMeta) {
        await saveAttachmentBlob(input.attachmentMeta.id, newBlob);
      }
      const nowIso = new Date().toISOString();
      const count =
        input.paymentMethod === 'Crédito' && installmentPlan && installmentPlan.count > 1
          ? Math.min(24, Math.max(2, Math.round(installmentPlan.count)))
          : 1;

      if (count === 1) {
        const id = generateUUID();
        const isPending = input.status === 'pendente';
        const created: Expense = {
          ...input,
          id,
          status: isPending ? 'pendente' : 'pago',
          isEstimated: isPending ? Boolean(input.isEstimated) : false,
          estimatedAmount:
            isPending && input.isEstimated ? input.amount : input.estimatedAmount,
          createdAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
        };
        setData((prev) => {
          const nextExpenses = [created, ...prev.expenses];
          void persistExpenses(nextExpenses);
          return { ...prev, expenses: nextExpenses };
        });
        setSelectedMonth(input.date.slice(0, 7));
        void markOutboxDirty({ expenses: [id] }).then(scheduleAutoSync);
        return { createdCount: 1 };
      }

      // Geração automática de parcelas nos meses seguintes
      const groupId = generateUUID();
      const baseMonth = input.date.slice(0, 7);
      const baseDay = Number(input.date.slice(8, 10)) || 10;
      const mode = installmentPlan?.amountMode ?? 'total';

      const totalCents = Math.round(input.amount * 100);
      const baseInstallmentCents =
        mode === 'total' ? Math.floor(totalCents / count) : totalCents;
      const remainderCents =
        mode === 'total' ? totalCents - baseInstallmentCents * count : 0;

      const generatedBatch: Expense[] = [];
      for (let i = 0; i < count; i++) {
        const targetMonth = shiftMonth(baseMonth, i);
        const targetDate =
          i === 0 ? input.date : buildDateForMonthDay(targetMonth, baseDay);
        const cents =
          i === 0 ? baseInstallmentCents + remainderCents : baseInstallmentCents;
        const installmentAmount = Number((cents / 100).toFixed(2));
        const isFirst = i === 0;
        const statusForSlice = isFirst
          ? input.status === 'pendente'
            ? ('pendente' as const)
            : ('pago' as const)
          : ('pendente' as const);

        generatedBatch.push({
          ...input,
          id: generateUUID(),
          date: targetDate,
          description: `${input.description} (${i + 1}/${count})`,
          amount: installmentAmount,
          status: statusForSlice,
          isEstimated: false,
          estimatedAmount: undefined,
          attachmentMeta: isFirst ? input.attachmentMeta : undefined,
          installmentGroupId: groupId,
          installmentNumber: i + 1,
          installmentTotal: count,
          createdAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
        });
      }

      const createdIds = generatedBatch.map((g) => g.id);
      const createdIdSet = new Set(createdIds);

      setData((prev) => {
        const nextExpenses = [...generatedBatch, ...prev.expenses];
        void persistExpenses(nextExpenses);
        return { ...prev, expenses: nextExpenses };
      });
      setSelectedMonth(baseMonth);
      void markOutboxDirty({ expenses: createdIds }).then(scheduleAutoSync);

      const undo = () => {
        const undoIso = new Date().toISOString();
        setData((prev) => {
          const reverted = prev.expenses.map((item) =>
            createdIdSet.has(item.id)
              ? { ...item, deletedAt: undoIso, updatedAt: undoIso }
              : item
          );
          void persistExpenses(reverted);
          return { ...prev, expenses: reverted };
        });
        void markOutboxDirty({ expenses: createdIds }).then(scheduleAutoSync);
      };

      return { createdCount: count, undo };
    },
    [scheduleAutoSync]
  );

  const updateExpense = useCallback(
    async (updated: Expense, newBlob?: Blob) => {
      if (newBlob && updated.attachmentMeta) {
        await saveAttachmentBlob(updated.attachmentMeta.id, newBlob);
      }
      const nowIso = new Date().toISOString();
      const isPending = updated.status === 'pendente';
      setData((prev) => {
        const nextExpenses = prev.expenses.map((item) =>
          item.id === updated.id
            ? {
                ...updated,
                status: isPending ? ('pendente' as const) : ('pago' as const),
                isEstimated: isPending ? Boolean(updated.isEstimated) : false,
                updatedAt: nowIso,
              }
            : item
        );
        void persistExpenses(nextExpenses);
        return { ...prev, expenses: nextExpenses };
      });
      void markOutboxDirty({ expenses: [updated.id] }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  const markExpenseAsPaid = useCallback(
    (id: string): (() => void) => {
      const nowIso = new Date().toISOString();
      const prevSnap = dataRef.current.expenses.find((e) => e.id === id);
      setData((prev) => {
        const nextExpenses = prev.expenses.map((item) =>
          item.id === id
            ? { ...item, status: 'pago' as const, isEstimated: false, updatedAt: nowIso }
            : item
        );
        void persistExpenses(nextExpenses);
        return { ...prev, expenses: nextExpenses };
      });
      void markOutboxDirty({ expenses: [id] }).then(scheduleAutoSync);

      return () => {
        const undoIso = new Date().toISOString();
        setData((prev) => {
          const reverted = prev.expenses.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: 'pendente' as const,
                  isEstimated: prevSnap?.isEstimated ?? false,
                  updatedAt: undoIso,
                }
              : item
          );
          void persistExpenses(reverted);
          return { ...prev, expenses: reverted };
        });
        void markOutboxDirty({ expenses: [id] }).then(scheduleAutoSync);
      };
    },
    [scheduleAutoSync]
  );

  /**
   * Quita uma conta variável estimada com o valor real da fatura, salva anexo opcional
   * e recalcula automaticamente a média dos últimos até 3 pagamentos no modelo recorrente.
   */
  const settleVariableExpense = useCallback(
    async (
      expenseId: string,
      realAmount: number,
      attachment?: { meta: AttachmentMeta; blob: Blob }
    ): Promise<{ newRecurringAverage?: number; undo: () => void }> => {
      if (attachment) {
        await saveAttachmentBlob(attachment.meta.id, attachment.blob);
      }

      const nowIso = new Date().toISOString();
      const currentSnapshot = dataRef.current;
      const targetExp = currentSnapshot.expenses.find((e) => e.id === expenseId);
      const prevRec = targetExp?.recurringId
        ? currentSnapshot.recurringExpenses.find(
            (r) => r.id === targetExp.recurringId && !r.deletedAt
          )
        : undefined;

      let newRecurringAverage: number | undefined;
      if (targetExp?.recurringId && prevRec) {
        newRecurringAverage = computeRollingVariableEstimate(
          currentSnapshot.expenses,
          targetExp.recurringId,
          expenseId,
          realAmount
        );
      }

      const prevExpBackup = targetExp ? { ...targetExp } : null;
      const prevRecAmount = prevRec?.amount;

      setData((prev) => {
        const nextExpenses = prev.expenses.map((item) =>
          item.id === expenseId
            ? {
                ...item,
                amount: realAmount,
                estimatedAmount: item.estimatedAmount ?? item.amount,
                isEstimated: false,
                status: 'pago' as const,
                attachmentMeta: attachment?.meta ?? item.attachmentMeta,
                updatedAt: nowIso,
              }
            : item
        );
        void persistExpenses(nextExpenses);

        let nextRecurring = prev.recurringExpenses;
        if (prevRec && typeof newRecurringAverage === 'number') {
          nextRecurring = prev.recurringExpenses.map((r) =>
            r.id === prevRec.id
              ? { ...r, amount: newRecurringAverage!, updatedAt: nowIso }
              : r
          );
          void persistRecurringExpenses(nextRecurring);
        }

        return {
          ...prev,
          expenses: nextExpenses,
          recurringExpenses: nextRecurring,
        };
      });

      void markOutboxDirty({
        expenses: [expenseId],
        recurringExpenses: prevRec && newRecurringAverage ? [prevRec.id] : [],
      }).then(scheduleAutoSync);

      const undo = () => {
        if (!prevExpBackup) return;
        const undoIso = new Date().toISOString();
        setData((prev) => {
          const revertedExpenses = prev.expenses.map((item) =>
            item.id === expenseId ? { ...prevExpBackup, updatedAt: undoIso } : item
          );
          void persistExpenses(revertedExpenses);

          let revertedRec = prev.recurringExpenses;
          if (prevRec && typeof prevRecAmount === 'number') {
            revertedRec = prev.recurringExpenses.map((r) =>
              r.id === prevRec.id ? { ...r, amount: prevRecAmount, updatedAt: undoIso } : r
            );
            void persistRecurringExpenses(revertedRec);
          }

          return {
            ...prev,
            expenses: revertedExpenses,
            recurringExpenses: revertedRec,
          };
        });

        void markOutboxDirty({
          expenses: [expenseId],
          recurringExpenses: prevRec ? [prevRec.id] : [],
        }).then(scheduleAutoSync);
      };

      return { newRecurringAverage, undo };
    },
    [scheduleAutoSync]
  );

  const deleteExpense = useCallback(
    (id: string): (() => void) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const nextExpenses = prev.expenses.map((item) =>
          item.id === id ? { ...item, deletedAt: nowIso, updatedAt: nowIso } : item
        );
        void persistExpenses(nextExpenses);
        return { ...prev, expenses: nextExpenses };
      });
      void markOutboxDirty({ expenses: [id] }).then(scheduleAutoSync);

      return () => {
        const undoIso = new Date().toISOString();
        setData((prev) => {
          const restored = prev.expenses.map((item) =>
            item.id === id ? { ...item, deletedAt: null, updatedAt: undoIso } : item
          );
          void persistExpenses(restored);
          return { ...prev, expenses: restored };
        });
        void markOutboxDirty({ expenses: [id] }).then(scheduleAutoSync);
      };
    },
    [scheduleAutoSync]
  );

  const deleteInstallmentGroup = useCallback(
    (groupId: string): (() => void) => {
      const nowIso = new Date().toISOString();
      const affectedIds = dataRef.current.expenses
        .filter((e) => !e.deletedAt && e.installmentGroupId === groupId)
        .map((e) => e.id);
      const affectedSet = new Set(affectedIds);

      setData((prev) => {
        const nextExpenses = prev.expenses.map((item) =>
          affectedSet.has(item.id)
            ? { ...item, deletedAt: nowIso, updatedAt: nowIso }
            : item
        );
        void persistExpenses(nextExpenses);
        return { ...prev, expenses: nextExpenses };
      });
      void markOutboxDirty({ expenses: affectedIds }).then(scheduleAutoSync);

      return () => {
        const undoIso = new Date().toISOString();
        setData((prev) => {
          const restored = prev.expenses.map((item) =>
            affectedSet.has(item.id)
              ? { ...item, deletedAt: null, updatedAt: undoIso }
              : item
          );
          void persistExpenses(restored);
          return { ...prev, expenses: restored };
        });
        void markOutboxDirty({ expenses: affectedIds }).then(scheduleAutoSync);
      };
    },
    [scheduleAutoSync]
  );

  /**
   * Importação unificada do extrato bancário:
   * - Insere gastos novos
   * - Concilia e quita contas `A pagar` existentes (recalculando média variável quando aplicável)
   * - Insere entradas (créditos) opcionais selecionadas
   * - Salva regras aprendidas e ignoradas
   */
  const importStatementBatch = useCallback(
    (payload: StatementImportBatchPayload) => {
      const {
        newExpenses,
        reconciledExpenses,
        newIncomes,
        learnedRules,
        newIgnoredRules,
      } = payload;
      const nowIso = new Date().toISOString();

      const createdExpenses: Expense[] = newExpenses.map((item) => ({
        ...item,
        id: generateUUID(),
        status: 'pago',
        isEstimated: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      }));

      const createdIncomes: ExtraIncome[] = newIncomes.map((inc) => ({
        ...inc,
        id: generateUUID(),
        status: 'recebido',
        tag: normalizeIncomeTag(inc.tag),
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      }));

      const reconciledMap = new Map<string, ReconciledExpenseImport>();
      for (const recItem of reconciledExpenses) {
        reconciledMap.set(recItem.pendingExpenseId, recItem);
      }

      const dirtyExpenseIds = [
        ...createdExpenses.map((c) => c.id),
        ...reconciledExpenses.map((r) => r.pendingExpenseId),
      ];
      const dirtyRecurringIds: string[] = [];

      setData((prev) => {
        const updatedExistingExpenses = prev.expenses.map((exp) => {
          const match = reconciledMap.get(exp.id);
          if (!match) return exp;
          return {
            ...exp,
            amount: match.realAmount,
            estimatedAmount: exp.estimatedAmount ?? exp.amount,
            date: match.paidDate,
            paymentMethod: match.paymentMethod,
            importHash: match.importHash,
            status: 'pago' as const,
            isEstimated: false,
            updatedAt: nowIso,
          };
        });

        const nextExpenses = [...createdExpenses, ...updatedExistingExpenses];

        // Recalcula média dos modelos recorrentes variáveis conciliados
        let nextRecurring = prev.recurringExpenses;
        if (reconciledExpenses.length > 0) {
          const recUpdates = new Map<string, number>();
          for (const recItem of reconciledExpenses) {
            const origExp = prev.expenses.find((e) => e.id === recItem.pendingExpenseId);
            if (!origExp?.recurringId) continue;
            const recModel = prev.recurringExpenses.find(
              (r) => r.id === origExp.recurringId && !r.deletedAt && r.isVariableAmount
            );
            if (recModel) {
              const newAvg = computeRollingVariableEstimate(
                nextExpenses,
                recModel.id,
                origExp.id,
                recItem.realAmount
              );
              recUpdates.set(recModel.id, newAvg);
            }
          }
          if (recUpdates.size > 0) {
            nextRecurring = prev.recurringExpenses.map((r) => {
              const updatedAvg = recUpdates.get(r.id);
              if (typeof updatedAvg === 'number') {
                dirtyRecurringIds.push(r.id);
                return { ...r, amount: updatedAvg, updatedAt: nowIso };
              }
              return r;
            });
            void persistRecurringExpenses(nextRecurring);
          }
        }

        const nextExtraIncomes =
          createdIncomes.length > 0
            ? [...createdIncomes, ...prev.extraIncomes]
            : prev.extraIncomes;

        const nextCategoryRules = { ...prev.categoryRules, ...learnedRules };
        const nextIgnoredRules = Array.from(
          new Set([...(prev.ignoredRules || []), ...newIgnoredRules])
        );

        void persistExpenses(nextExpenses);
        if (createdIncomes.length > 0) {
          void persistExtraIncomes(nextExtraIncomes);
        }
        void persistRules(nextCategoryRules, nextIgnoredRules);

        return {
          ...prev,
          expenses: nextExpenses,
          extraIncomes: nextExtraIncomes,
          recurringExpenses: nextRecurring,
          categoryRules: nextCategoryRules,
          ignoredRules: nextIgnoredRules,
        };
      });

      const allDates = [
        ...createdExpenses.map((c) => c.date),
        ...reconciledExpenses.map((r) => r.paidDate),
        ...createdIncomes.map((i) => i.date),
      ];
      if (allDates.length > 0) {
        const newestDate = allDates.reduce((acc, cur) => (cur > acc ? cur : acc), allDates[0]);
        setSelectedMonth(newestDate.slice(0, 7));
      }

      const hasRuleChanges =
        Object.keys(learnedRules).length > 0 || newIgnoredRules.length > 0;
      void markOutboxDirty({
        expenses: dirtyExpenseIds,
        extraIncomes: createdIncomes.map((i) => i.id),
        recurringExpenses: dirtyRecurringIds,
        rules: hasRuleChanges,
      }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  // Compatibilidade direta caso chamado apenas com gastos
  const importExpensesBatch = useCallback(
    (
      items: NewExpenseInput[],
      learnedRules: CategoryRulesMap,
      newIgnoredRules: string[] = []
    ) => {
      importStatementBatch({
        newExpenses: items,
        reconciledExpenses: [],
        newIncomes: [],
        learnedRules,
        newIgnoredRules,
      });
    },
    [importStatementBatch]
  );

  // Entradas (Salário, Extras, Previstos) CRUD + Outbox
  const addExtraIncome = useCallback(
    (input: NewExtraIncomeInput, options?: { createMonthlyRecurring?: boolean }) => {
      const nowIso = new Date().toISOString();
      const id = generateUUID();
      const tag = normalizeIncomeTag(input.tag);
      let recurringId = input.recurringId;
      let createdRecurring: RecurringExpense | null = null;

      if (options?.createMonthlyRecurring) {
        const recId = generateUUID();
        recurringId = recId;
        const parsedDay = Math.min(
          31,
          Math.max(1, Number(input.date.slice(8, 10)) || 5)
        );
        createdRecurring = {
          id: recId,
          description: input.description,
          amount: input.amount,
          category: 'fixas',
          paymentMethod: 'Pix',
          dayOfMonth: parsedDay,
          active: true,
          kind: 'income',
          isVariableAmount: false,
          matchKeywords: [],
          incomeTag: tag,
          createdAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
        };
      }

      const created: ExtraIncome = {
        ...input,
        id,
        status: input.status === 'previsto' ? 'previsto' : 'recebido',
        tag,
        recurringId,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };

      setData((prev) => {
        const nextExtras = [created, ...prev.extraIncomes];
        void persistExtraIncomes(nextExtras);

        let nextRecurring = prev.recurringExpenses;
        if (createdRecurring) {
          nextRecurring = [...prev.recurringExpenses, createdRecurring];
          void persistRecurringExpenses(nextRecurring);
        }

        return {
          ...prev,
          extraIncomes: nextExtras,
          recurringExpenses: nextRecurring,
        };
      });

      setSelectedMonth(input.date.slice(0, 7));

      void markOutboxDirty({
        extraIncomes: [id],
        recurringExpenses: createdRecurring ? [createdRecurring.id] : [],
      }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  const updateExtraIncome = useCallback(
    (updated: ExtraIncome) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const nextExtras = prev.extraIncomes.map((inc) =>
          inc.id === updated.id
            ? {
                ...updated,
                status:
                  updated.status === 'previsto'
                    ? ('previsto' as const)
                    : ('recebido' as const),
                tag: normalizeIncomeTag(updated.tag),
                updatedAt: nowIso,
              }
            : inc
        );
        void persistExtraIncomes(nextExtras);
        return { ...prev, extraIncomes: nextExtras };
      });
      void markOutboxDirty({ extraIncomes: [updated.id] }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  const markIncomeAsReceived = useCallback(
    (id: string, adjustedAmount?: number): (() => void) => {
      const nowIso = new Date().toISOString();
      const prevSnap = dataRef.current.extraIncomes.find((inc) => inc.id === id);

      setData((prev) => {
        const nextExtras = prev.extraIncomes.map((inc) =>
          inc.id === id
            ? {
                ...inc,
                status: 'recebido' as const,
                amount:
                  typeof adjustedAmount === 'number' && adjustedAmount > 0
                    ? adjustedAmount
                    : inc.amount,
                updatedAt: nowIso,
              }
            : inc
        );
        void persistExtraIncomes(nextExtras);
        return { ...prev, extraIncomes: nextExtras };
      });
      void markOutboxDirty({ extraIncomes: [id] }).then(scheduleAutoSync);

      return () => {
        if (!prevSnap) return;
        const undoIso = new Date().toISOString();
        setData((prev) => {
          const reverted = prev.extraIncomes.map((inc) =>
            inc.id === id
              ? {
                  ...inc,
                  status: prevSnap.status ?? 'previsto',
                  amount: prevSnap.amount,
                  updatedAt: undoIso,
                }
              : inc
          );
          void persistExtraIncomes(reverted);
          return { ...prev, extraIncomes: reverted };
        });
        void markOutboxDirty({ extraIncomes: [id] }).then(scheduleAutoSync);
      };
    },
    [scheduleAutoSync]
  );

  const deleteExtraIncome = useCallback(
    (id: string): (() => void) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const nextExtras = prev.extraIncomes.map((inc) =>
          inc.id === id ? { ...inc, deletedAt: nowIso, updatedAt: nowIso } : inc
        );
        void persistExtraIncomes(nextExtras);
        return { ...prev, extraIncomes: nextExtras };
      });
      void markOutboxDirty({ extraIncomes: [id] }).then(scheduleAutoSync);

      return () => {
        const undoIso = new Date().toISOString();
        setData((prev) => {
          const restored = prev.extraIncomes.map((inc) =>
            inc.id === id ? { ...inc, deletedAt: null, updatedAt: undoIso } : inc
          );
          void persistExtraIncomes(restored);
          return { ...prev, extraIncomes: restored };
        });
        void markOutboxDirty({ extraIncomes: [id] }).then(scheduleAutoSync);
      };
    },
    [scheduleAutoSync]
  );

  // Modelos Recorrentes (Entradas mensais + Contas fixas e variáveis) CRUD + Outbox
  const addRecurringExpense = useCallback(
    (input: NewRecurringInput) => {
      const nowIso = new Date().toISOString();
      const id = generateUUID();
      const created: RecurringExpense = {
        ...input,
        id,
        kind: input.kind === 'income' ? 'income' : 'expense',
        isVariableAmount: Boolean(input.isVariableAmount),
        matchKeywords: input.matchKeywords ?? [],
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };
      setData((prev) => {
        const nextRec = [...prev.recurringExpenses, created];
        void persistRecurringExpenses(nextRec);
        return { ...prev, recurringExpenses: nextRec };
      });
      void markOutboxDirty({ recurringExpenses: [id] }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  const updateRecurringExpense = useCallback(
    (updated: RecurringExpense) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const nextRec = prev.recurringExpenses.map((rec) =>
          rec.id === updated.id ? { ...updated, updatedAt: nowIso } : rec
        );
        void persistRecurringExpenses(nextRec);
        return { ...prev, recurringExpenses: nextRec };
      });
      void markOutboxDirty({ recurringExpenses: [updated.id] }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  const toggleRecurringActive = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const nextRec = prev.recurringExpenses.map((rec) =>
          rec.id === id ? { ...rec, active: !rec.active, updatedAt: nowIso } : rec
        );
        void persistRecurringExpenses(nextRec);
        return { ...prev, recurringExpenses: nextRec };
      });
      void markOutboxDirty({ recurringExpenses: [id] }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  const deleteRecurringExpense = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const nextRec = prev.recurringExpenses.map((rec) =>
          rec.id === id ? { ...rec, deletedAt: nowIso, updatedAt: nowIso } : rec
        );
        void persistRecurringExpenses(nextRec);
        return { ...prev, recurringExpenses: nextRec };
      });
      void markOutboxDirty({ recurringExpenses: [id] }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  const launchRecurringForSelectedMonth = useCallback((): {
    total: number;
    expensesCount: number;
    incomesCount: number;
  } => {
    if (pendingRecurringForMonth.length === 0) {
      return { total: 0, expensesCount: 0, incomesCount: 0 };
    }
    const nowIso = new Date().toISOString();
    const generatedExpenses: Expense[] = [];
    const generatedIncomes: ExtraIncome[] = [];

    for (const rec of pendingRecurringForMonth) {
      const targetDate = buildDateForMonthDay(selectedMonth, rec.dayOfMonth);
      if (rec.kind === 'income') {
        generatedIncomes.push({
          id: generateUUID(),
          date: targetDate,
          description: rec.description,
          amount: rec.amount,
          status: 'previsto',
          tag: normalizeIncomeTag(rec.incomeTag ?? 'Salário'),
          recurringId: rec.id,
          createdAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
        });
      } else {
        const isVar = Boolean(rec.isVariableAmount);
        generatedExpenses.push({
          id: generateUUID(),
          date: targetDate,
          description: rec.description,
          amount: rec.amount,
          category: rec.category,
          paymentMethod: rec.paymentMethod,
          status: 'pendente',
          isEstimated: isVar,
          estimatedAmount: isVar ? rec.amount : undefined,
          recurringId: rec.id,
          createdAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
        });
      }
    }

    setData((prev) => {
      const nextExpenses =
        generatedExpenses.length > 0
          ? [...generatedExpenses, ...prev.expenses]
          : prev.expenses;
      const nextIncomes =
        generatedIncomes.length > 0
          ? [...generatedIncomes, ...prev.extraIncomes]
          : prev.extraIncomes;

      if (generatedExpenses.length > 0) void persistExpenses(nextExpenses);
      if (generatedIncomes.length > 0) void persistExtraIncomes(nextIncomes);

      return {
        ...prev,
        expenses: nextExpenses,
        extraIncomes: nextIncomes,
      };
    });

    void markOutboxDirty({
      expenses: generatedExpenses.map((g) => g.id),
      extraIncomes: generatedIncomes.map((g) => g.id),
    }).then(scheduleAutoSync);

    return {
      total: generatedExpenses.length + generatedIncomes.length,
      expensesCount: generatedExpenses.length,
      incomesCount: generatedIncomes.length,
    };
  }, [pendingRecurringForMonth, selectedMonth, scheduleAutoSync]);

  // Investimentos CRUD + Outbox
  const addInvestment = useCallback(
    (input: NewInvestmentInput) => {
      const nowIso = new Date().toISOString();
      const id = generateUUID();
      const created: Investment = {
        ...input,
        id,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };
      setData((prev) => {
        const nextInv = [created, ...prev.investments];
        void persistInvestments(nextInv);
        return { ...prev, investments: nextInv };
      });
      void markOutboxDirty({ investments: [id] }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  const updateInvestment = useCallback(
    (updated: Investment) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const nextInv = prev.investments.map((item) =>
          item.id === updated.id ? { ...updated, updatedAt: nowIso } : item
        );
        void persistInvestments(nextInv);
        return { ...prev, investments: nextInv };
      });
      void markOutboxDirty({ investments: [updated.id] }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  const deleteInvestment = useCallback(
    (id: string): (() => void) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const nextInv = prev.investments.map((item) =>
          item.id === id ? { ...item, deletedAt: nowIso, updatedAt: nowIso } : item
        );
        void persistInvestments(nextInv);
        return { ...prev, investments: nextInv };
      });
      void markOutboxDirty({ investments: [id] }).then(scheduleAutoSync);

      return () => {
        const undoIso = new Date().toISOString();
        setData((prev) => {
          const restored = prev.investments.map((item) =>
            item.id === id ? { ...item, deletedAt: null, updatedAt: undoIso } : item
          );
          void persistInvestments(restored);
          return { ...prev, investments: restored };
        });
        void markOutboxDirty({ investments: [id] }).then(scheduleAutoSync);
      };
    },
    [scheduleAutoSync]
  );

  const savePlan = useCallback(
    (
      targetMonth: string,
      newPlan: MonthPlan,
      mode: 'month_only' | 'set_default'
    ) => {
      const cloned: MonthPlan = {
        salary: 0,
        investmentGoal: newPlan.investmentGoal,
        budgetMode: newPlan.budgetMode === 'percent' ? 'percent' : 'fixed',
        limits: { ...newPlan.limits },
      };

      const dirtyMonths: string[] = [targetMonth];

      setData((prev) => {
        const nextMonthlyPlans: Record<string, MonthPlan> = {
          ...prev.monthlyPlans,
          [targetMonth]: cloned,
        };

        let nextDefaultPlan = prev.defaultPlan;

        if (mode === 'set_default') {
          const touchedPastMonths = new Set<string>();
          for (const exp of prev.expenses) {
            if (!exp.deletedAt) {
              const m = exp.date.slice(0, 7);
              if (m < targetMonth) touchedPastMonths.add(m);
            }
          }
          for (const inc of prev.extraIncomes) {
            if (!inc.deletedAt) {
              const m = inc.date.slice(0, 7);
              if (m < targetMonth) touchedPastMonths.add(m);
            }
          }
          for (const pastM of touchedPastMonths) {
            if (!nextMonthlyPlans[pastM]) {
              nextMonthlyPlans[pastM] = {
                salary: 0,
                investmentGoal: prev.defaultPlan.investmentGoal,
                budgetMode: prev.defaultPlan.budgetMode ?? 'fixed',
                limits: { ...prev.defaultPlan.limits },
              };
              dirtyMonths.push(pastM);
            }
          }

          nextDefaultPlan = {
            salary: 0,
            investmentGoal: cloned.investmentGoal,
            budgetMode: cloned.budgetMode,
            limits: { ...cloned.limits },
          };
        }

        void persistPlans(nextDefaultPlan, nextMonthlyPlans);
        return {
          ...prev,
          defaultPlan: nextDefaultPlan,
          monthlyPlans: nextMonthlyPlans,
        };
      });

      void markOutboxDirty({
        profile: mode === 'set_default',
        monthlyPlans: dirtyMonths,
      }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  const removeCategoryRule = useCallback(
    (ruleKey: string) => {
      setData((prev) => {
        const nextRules = { ...prev.categoryRules };
        delete nextRules[ruleKey];
        void persistRules(nextRules, prev.ignoredRules);
        return { ...prev, categoryRules: nextRules };
      });
      void markOutboxDirty({ rules: true, deletedRules: [ruleKey] }).then(
        scheduleAutoSync
      );
    },
    [scheduleAutoSync]
  );

  const addIgnoredRule = useCallback(
    (rawOrKey: string) => {
      const cleanKey = extractMerchantKey(rawOrKey);
      if (!cleanKey) return;
      setData((prev) => {
        const nextIgnored = Array.from(new Set([...(prev.ignoredRules || []), cleanKey]));
        void persistRules(prev.categoryRules, nextIgnored);
        return { ...prev, ignoredRules: nextIgnored };
      });
      void markOutboxDirty({ rules: true }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  const removeIgnoredRule = useCallback(
    (ruleKey: string) => {
      setData((prev) => {
        const nextIgnored = (prev.ignoredRules || []).filter((r) => r !== ruleKey);
        void persistRules(prev.categoryRules, nextIgnored);
        return { ...prev, ignoredRules: nextIgnored };
      });
      void markOutboxDirty({ rules: true, deletedRules: [ruleKey] }).then(
        scheduleAutoSync
      );
    },
    [scheduleAutoSync]
  );

  const clearDemoData = useCallback(() => {
    const nowIso = new Date().toISOString();
    const expIds: string[] = [];
    const extIds: string[] = [];
    const recIds: string[] = [];
    const invIds: string[] = [];

    setData((prev) => {
      const clearedExpenses = prev.expenses.map((e) => {
        expIds.push(e.id);
        return { ...e, deletedAt: nowIso, updatedAt: nowIso };
      });
      const clearedExtra = prev.extraIncomes.map((i) => {
        extIds.push(i.id);
        return { ...i, deletedAt: nowIso, updatedAt: nowIso };
      });
      const clearedRec = prev.recurringExpenses.map((r) => {
        recIds.push(r.id);
        return { ...r, deletedAt: nowIso, updatedAt: nowIso };
      });
      const clearedInv = prev.investments.map((inv) => {
        invIds.push(inv.id);
        return { ...inv, deletedAt: nowIso, updatedAt: nowIso };
      });

      void persistDemoFlag(false);
      void persistExpenses(clearedExpenses);
      void persistExtraIncomes(clearedExtra);
      void persistRecurringExpenses(clearedRec);
      void persistInvestments(clearedInv);

      return {
        ...prev,
        isDemoData: false,
        expenses: clearedExpenses,
        extraIncomes: clearedExtra,
        recurringExpenses: clearedRec,
        investments: clearedInv,
      };
    });

    void markOutboxDirty({
      expenses: expIds,
      extraIncomes: extIds,
      recurringExpenses: recIds,
      investments: invIds,
    }).then(scheduleAutoSync);
  }, [scheduleAutoSync]);

  const dismissDemoBanner = useCallback(() => {
    void persistDemoFlag(false);
    setData((prev) => ({ ...prev, isDemoData: false }));
  }, []);

  const exportBackup = useCallback(async () => {
    await exportBackupJson(data);
  }, [data]);

  const importBackup = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      const result = await parseAndImportBackupFile(file);
      if (!result.ok) {
        return { ok: false, message: result.message };
      }
      const normalized = normalizeDataIdsForCloud(result.data);
      await saveFullAppData(normalized);
      dataRef.current = normalized;
      setData(normalized);
      if (userRef.current) {
        await markEntireDataForOutbox(normalized);
        scheduleAutoSync();
      }
      return {
        ok: true,
        message: 'Seus gastos, entradas, anexos, investimentos e ajustes foram restaurados!',
      };
    },
    [scheduleAutoSync]
  );

  return {
    data,
    isLoaded,
    user,
    syncState,
    syncNow,
    signOutAccount,
    migrationPrompt,
    isProcessingMigration,
    confirmMergeLocalToCloud,
    useOnlyCloudAccount,
    theme: data.theme,
    setTheme,
    privacyMode: data.privacyMode,
    togglePrivacyMode,
    rates: currentRates,
    isRefreshingRates,
    refreshRatesNow,
    setManualRates,
    selectedMonth,
    setSelectedMonth,
    currentPlan,
    monthlyPlans: data.monthlyPlans,
    defaultPlan: data.defaultPlan,
    monthExpenses,
    allExpenses: activeExpenses,
    monthExtraIncomes,
    allExtraIncomes: activeExtraIncomes,
    recurringExpenses: activeRecurringExpenses,
    pendingRecurringForMonth,
    categoryRules: data.categoryRules,
    ignoredRules: data.ignoredRules || [],
    monthInvestments,
    allInvestments: activeInvestments,
    addExpense,
    updateExpense,
    markExpenseAsPaid,
    settleVariableExpense,
    deleteExpense,
    deleteInstallmentGroup,
    importExpensesBatch,
    importStatementBatch,
    addExtraIncome,
    updateExtraIncome,
    markIncomeAsReceived,
    deleteExtraIncome,
    addRecurringExpense,
    updateRecurringExpense,
    toggleRecurringActive,
    deleteRecurringExpense,
    launchRecurringForSelectedMonth,
    addInvestment,
    updateInvestment,
    deleteInvestment,
    savePlan,
    removeCategoryRule,
    addIgnoredRule,
    removeIgnoredRule,
    clearDemoData,
    dismissDemoBanner,
    exportBackup,
    importBackup,
  };
}
