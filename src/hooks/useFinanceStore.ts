import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createInitialDemoData, THEME_MAP } from '../data/initialData';
import { extractMerchantKey } from '../services/categorizer';
import {
  DEFAULT_FALLBACK_RATES,
  fetchCurrentRates,
  shouldRefreshRates,
} from '../services/ratesApi';
import {
  exportBackupJson,
  loadAppData,
  parseBackupFile,
  persistThemeSync,
  readSavedThemeSync,
  saveAppData,
} from '../services/storage';
import {
  AppData,
  CategoryKey,
  CategoryRulesMap,
  Expense,
  Investment,
  MonthPlan,
  RatesData,
  ThemeKey,
} from '../types';
import { getCurrentMonthKey } from '../utils/format';

export function useFinanceStore() {
  const [data, setData] = useState<AppData>(() =>
    createInitialDemoData(getCurrentMonthKey(), readSavedThemeSync())
  );
  const [isLoaded, setIsLoaded] = useState(false);
  const [isRefreshingRates, setIsRefreshingRates] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey);
  const hydratedRef = useRef(false);

  useEffect(() => {
    let active = true;
    loadAppData().then((loaded) => {
      if (!active) return;
      hydratedRef.current = true;
      setData(loaded);
      setIsLoaded(true);

      if (shouldRefreshRates(loaded.rates)) {
        setIsRefreshingRates(true);
        fetchCurrentRates()
          .then((freshRates) => {
            if (!active) return;
            setData((prev) => ({ ...prev, rates: freshRates }));
          })
          .catch(() => {
            if (!active) return;
            setData((prev) => ({
              ...prev,
              rates: prev.rates ?? DEFAULT_FALLBACK_RATES,
            }));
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

  useEffect(() => {
    if (!hydratedRef.current) return;
    void saveAppData(data);
  }, [data]);

  const setTheme = useCallback((theme: ThemeKey) => {
    setData((prev) => ({ ...prev, theme }));
  }, []);

  const currentRates: RatesData = data.rates ?? DEFAULT_FALLBACK_RATES;

  const refreshRatesNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    setIsRefreshingRates(true);
    try {
      const fresh = await fetchCurrentRates();
      setData((prev) => ({ ...prev, rates: fresh }));
      return {
        ok: true,
        message: `Taxas atualizadas! CDI ${fresh.cdi.toFixed(2).replace('.', ',')}% a.a.`,
      };
    } catch {
      return {
        ok: false,
        message: 'Sem conexão no momento. Mantendo a última taxa salva (ou edite manualmente).',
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
    setData((prev) => ({ ...prev, rates: manual }));
  }, []);

  const currentPlan: MonthPlan = useMemo(() => {
    return data.monthlyPlans[selectedMonth] ?? data.defaultPlan;
  }, [data.monthlyPlans, data.defaultPlan, selectedMonth]);

  const monthExpenses: Expense[] = useMemo(() => {
    return data.expenses
      .filter((e) => e.date.slice(0, 7) === selectedMonth)
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.id.localeCompare(a.id);
      });
  }, [data.expenses, selectedMonth]);

  const monthInvestments: Investment[] = useMemo(() => {
    return data.investments
      .filter((inv) => inv.date.slice(0, 7) === selectedMonth)
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.id.localeCompare(a.id);
      });
  }, [data.investments, selectedMonth]);

  const allInvestmentsSorted: Investment[] = useMemo(() => {
    return [...data.investments].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.id.localeCompare(a.id);
    });
  }, [data.investments]);

  const addExpense = useCallback((input: Omit<Expense, 'id'>) => {
    const id = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newExpense: Expense = {
      ...input,
      status: input.status ?? 'pago',
      id,
    };
    setData((prev) => ({
      ...prev,
      expenses: [newExpense, ...prev.expenses],
    }));
    setSelectedMonth(input.date.slice(0, 7));
  }, []);

  const importExpensesBatch = useCallback(
    (
      items: Array<Omit<Expense, 'id'>>,
      learnedRules: CategoryRulesMap,
      newIgnoredRules: string[] = []
    ) => {
      const now = Date.now();
      const created: Expense[] = items.map((item, idx) => ({
        ...item,
        status: 'pago',
        id: `imp-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      }));

      setData((prev) => {
        const mergedIgnored = Array.from(
          new Set([...(prev.ignoredRules || []), ...newIgnoredRules])
        );
        return {
          ...prev,
          categoryRules: {
            ...prev.categoryRules,
            ...learnedRules,
          },
          ignoredRules: mergedIgnored,
          expenses: [...created, ...prev.expenses],
        };
      });

      if (created.length > 0) {
        const newestDate = created.reduce(
          (acc, cur) => (cur.date > acc ? cur.date : acc),
          created[0].date
        );
        setSelectedMonth(newestDate.slice(0, 7));
      }
    },
    []
  );

  const learnCategoryRule = useCallback((description: string, category: CategoryKey) => {
    const key = extractMerchantKey(description);
    if (!key) return;
    setData((prev) => ({
      ...prev,
      categoryRules: {
        ...prev.categoryRules,
        [key]: category,
      },
    }));
  }, []);

  const removeCategoryRule = useCallback((ruleKey: string) => {
    setData((prev) => {
      const next = { ...prev.categoryRules };
      delete next[ruleKey];
      return {
        ...prev,
        categoryRules: next,
      };
    });
  }, []);

  const addIgnoredRule = useCallback((rawOrKey: string) => {
    const cleanKey = extractMerchantKey(rawOrKey);
    if (!cleanKey) return;
    setData((prev) => ({
      ...prev,
      ignoredRules: Array.from(new Set([...(prev.ignoredRules || []), cleanKey])),
    }));
  }, []);

  const removeIgnoredRule = useCallback((ruleKey: string) => {
    setData((prev) => ({
      ...prev,
      ignoredRules: (prev.ignoredRules || []).filter((r) => r !== ruleKey),
    }));
  }, []);

  const updateExpense = useCallback((updated: Expense) => {
    setData((prev) => ({
      ...prev,
      expenses: prev.expenses.map((item) =>
        item.id === updated.id ? { ...updated, status: updated.status ?? 'pago' } : item
      ),
    }));
  }, []);

  const markExpenseAsPaid = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      expenses: prev.expenses.map((item) =>
        item.id === id ? { ...item, status: 'pago' } : item
      ),
    }));
  }, []);

  const deleteExpense = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((item) => item.id !== id),
    }));
  }, []);

  const addInvestment = useCallback((input: Omit<Investment, 'id'>) => {
    const id = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const created: Investment = { ...input, id };
    setData((prev) => ({
      ...prev,
      investments: [created, ...prev.investments],
    }));
  }, []);

  const updateInvestment = useCallback((updated: Investment) => {
    setData((prev) => ({
      ...prev,
      investments: prev.investments.map((item) => (item.id === updated.id ? updated : item)),
    }));
  }, []);

  const deleteInvestment = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      investments: prev.investments.filter((item) => item.id !== id),
    }));
  }, []);

  const savePlanForMonth = useCallback(
    (newPlan: MonthPlan) => {
      setData((prev) => ({
        ...prev,
        defaultPlan: {
          salary: newPlan.salary,
          investmentGoal: newPlan.investmentGoal,
          limits: { ...newPlan.limits },
        },
        monthlyPlans: {
          ...prev.monthlyPlans,
          [selectedMonth]: {
            salary: newPlan.salary,
            investmentGoal: newPlan.investmentGoal,
            limits: { ...newPlan.limits },
          },
        },
      }));
    },
    [selectedMonth]
  );

  const clearDemoData = useCallback(() => {
    setData((prev) => ({
      ...prev,
      isDemoData: false,
      expenses: [],
      investments: [],
    }));
  }, []);

  const dismissDemoBanner = useCallback(() => {
    setData((prev) => ({
      ...prev,
      isDemoData: false,
    }));
  }, []);

  const exportBackup = useCallback(() => {
    exportBackupJson(data);
  }, [data]);

  const importBackup = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      const result = await parseBackupFile(file);
      if (!result.ok) {
        return { ok: false, message: result.message };
      }
      setData(result.data);
      return {
        ok: true,
        message: 'Seus gastos, investimentos e ajustes foram restaurados!',
      };
    },
    []
  );

  return {
    data,
    isLoaded,
    theme: data.theme,
    setTheme,
    rates: currentRates,
    isRefreshingRates,
    refreshRatesNow,
    setManualRates,
    selectedMonth,
    setSelectedMonth,
    currentPlan,
    monthExpenses,
    allExpenses: data.expenses,
    categoryRules: data.categoryRules,
    ignoredRules: data.ignoredRules || [],
    monthInvestments,
    allInvestments: allInvestmentsSorted,
    addExpense,
    importExpensesBatch,
    learnCategoryRule,
    removeCategoryRule,
    addIgnoredRule,
    removeIgnoredRule,
    updateExpense,
    markExpenseAsPaid,
    deleteExpense,
    addInvestment,
    updateInvestment,
    deleteInvestment,
    savePlanForMonth,
    clearDemoData,
    dismissDemoBanner,
    exportBackup,
    importBackup,
  };
}
