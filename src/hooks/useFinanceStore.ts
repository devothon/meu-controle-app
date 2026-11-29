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
  CategoryRulesMap,
  Expense,
  ExtraIncome,
  Investment,
  MonthPlan,
  RatesData,
  RecurringExpense,
  ThemeKey,
} from '../types';
import {
  buildDateForMonthDay,
  generateUUID,
  getCurrentMonthKey,
} from '../utils/format';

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

function createCleanEmptyState(theme: ThemeKey, privacyMode = false): AppData {
  return {
    version: 4,
    isDemoData: false,
    theme,
    privacyMode,
    defaultPlan: {
      salary: DEFAULT_DEMO_PLAN.salary,
      investmentGoal: DEFAULT_DEMO_PLAN.investmentGoal,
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

  // Carrega dados locais do IndexedDB
  useEffect(() => {
    let active = true;
    loadAppData().then((loaded) => {
      if (!active) return;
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

  // Verifica migração segura no primeiro login neste aparelho
  useEffect(() => {
    if (!isLoaded || !user || !supabase) return;
    let cancelled = false;

    isUserMigratedLocally(user.id).then(async (alreadyMigrated) => {
      if (cancelled) return;

      if (alreadyMigrated) {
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
        // Pergunta amigavelmente se o usuário deseja subir os dados locais existentes
        setMigrationPrompt({ userId: user.id, count: realLocalCount });
      } else {
        // Estava apenas com exemplos fictícios ou limpo: remove exemplos e puxa a conta da nuvem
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

    const currentTheme = dataRef.current.theme;
    await clearAllLocalStores();
    await clearSyncMetaStore();
    const clean = createCleanEmptyState(currentTheme, false);
    await saveFullAppData(clean);
    setData(clean);
  }, []);

  // Estado consolidado do indicador visual de nuvem
  const syncState: CloudSyncState = useMemo(() => {
    if (!user) return 'local';
    if (!isOnline || hasSyncOfflinePending) return 'offline';
    if (isSyncing) return 'syncing';
    return 'synced';
  }, [user, isOnline, hasSyncOfflinePending, isSyncing]);

  // Sincroniza atributo data-theme e meta tags mobile
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', data.theme);
    persistThemeSync(data.theme);

    const metaTheme = document.getElementById('meta-theme-color');
    if (metaTheme) {
      metaTheme.setAttribute('content', THEME_MAP[data.theme].metaThemeColor);
    }

    const metaAppleStatus = document.getElementById('meta-apple-status-bar');
    if (metaAppleStatus) {
      metaAppleStatus.setAttribute(
        'content',
        data.theme === 'pb' ? 'black-translucent' : 'default'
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
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [activeExtraIncomes, selectedMonth]);

  const monthInvestments = useMemo(() => {
    return activeInvestments.filter((inv) => inv.date.slice(0, 7) === selectedMonth);
  }, [activeInvestments, selectedMonth]);

  const pendingRecurringForMonth = useMemo(() => {
    const launchedIds = new Set(
      monthExpenses.map((e) => e.recurringId).filter(Boolean) as string[]
    );
    return activeRecurringExpenses.filter(
      (rec) => rec.active && !launchedIds.has(rec.id)
    );
  }, [activeRecurringExpenses, monthExpenses]);

  // Gastos CRUD + Outbox
  const addExpense = useCallback(
    async (input: NewExpenseInput, newBlob?: Blob) => {
      if (newBlob && input.attachmentMeta) {
        await saveAttachmentBlob(input.attachmentMeta.id, newBlob);
      }
      const nowIso = new Date().toISOString();
      const id = generateUUID();
      const created: Expense = {
        ...input,
        id,
        status: input.status ?? 'pago',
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
    },
    [scheduleAutoSync]
  );

  const updateExpense = useCallback(
    async (updated: Expense, newBlob?: Blob) => {
      if (newBlob && updated.attachmentMeta) {
        await saveAttachmentBlob(updated.attachmentMeta.id, newBlob);
      }
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const nextExpenses = prev.expenses.map((item) =>
          item.id === updated.id
            ? {
                ...updated,
                status: updated.status ?? 'pago',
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
      setData((prev) => {
        const nextExpenses = prev.expenses.map((item) =>
          item.id === id ? { ...item, status: 'pago' as const, updatedAt: nowIso } : item
        );
        void persistExpenses(nextExpenses);
        return { ...prev, expenses: nextExpenses };
      });
      void markOutboxDirty({ expenses: [id] }).then(scheduleAutoSync);

      return () => {
        const undoIso = new Date().toISOString();
        setData((prev) => {
          const reverted = prev.expenses.map((item) =>
            item.id === id ? { ...item, status: 'pendente' as const, updatedAt: undoIso } : item
          );
          void persistExpenses(reverted);
          return { ...prev, expenses: reverted };
        });
        void markOutboxDirty({ expenses: [id] }).then(scheduleAutoSync);
      };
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

  const importExpensesBatch = useCallback(
    (
      items: NewExpenseInput[],
      learnedRules: CategoryRulesMap,
      newIgnoredRules: string[] = []
    ) => {
      const nowIso = new Date().toISOString();
      const created: Expense[] = items.map((item) => ({
        ...item,
        id: generateUUID(),
        status: 'pago',
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      }));

      setData((prev) => {
        const nextExpenses = [...created, ...prev.expenses];
        const nextCategoryRules = { ...prev.categoryRules, ...learnedRules };
        const nextIgnoredRules = Array.from(
          new Set([...(prev.ignoredRules || []), ...newIgnoredRules])
        );

        void persistExpenses(nextExpenses);
        void persistRules(nextCategoryRules, nextIgnoredRules);

        return {
          ...prev,
          expenses: nextExpenses,
          categoryRules: nextCategoryRules,
          ignoredRules: nextIgnoredRules,
        };
      });

      if (created.length > 0) {
        const newestDate = created.reduce(
          (acc, cur) => (cur.date > acc ? cur.date : acc),
          created[0].date
        );
        setSelectedMonth(newestDate.slice(0, 7));
      }

      const hasRuleChanges =
        Object.keys(learnedRules).length > 0 || newIgnoredRules.length > 0;
      void markOutboxDirty({
        expenses: created.map((c) => c.id),
        rules: hasRuleChanges,
      }).then(scheduleAutoSync);
    },
    [scheduleAutoSync]
  );

  // Rendas Extras CRUD + Outbox
  const addExtraIncome = useCallback(
    (input: NewExtraIncomeInput) => {
      const nowIso = new Date().toISOString();
      const id = generateUUID();
      const created: ExtraIncome = {
        ...input,
        id,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };
      setData((prev) => {
        const nextExtras = [created, ...prev.extraIncomes];
        void persistExtraIncomes(nextExtras);
        return { ...prev, extraIncomes: nextExtras };
      });
      void markOutboxDirty({ extraIncomes: [id] }).then(scheduleAutoSync);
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

  // Contas Fixas Recorrentes CRUD + Outbox
  const addRecurringExpense = useCallback(
    (input: NewRecurringInput) => {
      const nowIso = new Date().toISOString();
      const id = generateUUID();
      const created: RecurringExpense = {
        ...input,
        id,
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

  const launchRecurringForSelectedMonth = useCallback((): number => {
    if (pendingRecurringForMonth.length === 0) return 0;
    const nowIso = new Date().toISOString();
    const generated: Expense[] = pendingRecurringForMonth.map((rec) => ({
      id: generateUUID(),
      date: buildDateForMonthDay(selectedMonth, rec.dayOfMonth),
      description: rec.description,
      amount: rec.amount,
      category: rec.category,
      paymentMethod: rec.paymentMethod,
      status: 'pendente',
      recurringId: rec.id,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    }));

    setData((prev) => {
      const nextExpenses = [...generated, ...prev.expenses];
      void persistExpenses(nextExpenses);
      return { ...prev, expenses: nextExpenses };
    });

    void markOutboxDirty({ expenses: generated.map((g) => g.id) }).then(scheduleAutoSync);
    return generated.length;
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
        salary: newPlan.salary,
        investmentGoal: newPlan.investmentGoal,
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
                salary: prev.defaultPlan.salary,
                investmentGoal: prev.defaultPlan.investmentGoal,
                limits: { ...prev.defaultPlan.limits },
              };
              dirtyMonths.push(pastM);
            }
          }

          nextDefaultPlan = {
            salary: cloned.salary,
            investmentGoal: cloned.investmentGoal,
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
      setData(normalized);
      if (userRef.current) {
        await markEntireDataForOutbox(normalized);
        scheduleAutoSync();
      }
      return {
        ok: true,
        message: 'Seus gastos, anexos, investimentos e ajustes foram restaurados!',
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
    recurringExpenses: activeRecurringExpenses,
    pendingRecurringForMonth,
    categoryRules: data.categoryRules,
    ignoredRules: data.ignoredRules || [],
    monthInvestments,
    allInvestments: activeInvestments,
    addExpense,
    updateExpense,
    markExpenseAsPaid,
    deleteExpense,
    importExpensesBatch,
    addExtraIncome,
    deleteExtraIncome,
    addRecurringExpense,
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
