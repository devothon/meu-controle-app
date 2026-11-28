import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createInitialDemoData, THEME_MAP } from '../data/initialData';
import {
  exportBackupJson,
  loadAppData,
  parseBackupFile,
  persistThemeSync,
  readSavedThemeSync,
  saveAppData,
} from '../services/storage';
import { AppData, Expense, Investment, MonthPlan, ThemeKey } from '../types';
import { getCurrentMonthKey } from '../utils/format';

export function useFinanceStore() {
  const [data, setData] = useState<AppData>(() =>
    createInitialDemoData(getCurrentMonthKey(), readSavedThemeSync())
  );
  const [isLoaded, setIsLoaded] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey);
  const hydratedRef = useRef(false);

  // Carrega dados do IndexedDB (localforage) na inicialização
  useEffect(() => {
    let active = true;
    loadAppData().then((loaded) => {
      if (!active) return;
      hydratedRef.current = true;
      setData(loaded);
      setIsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Aplica tema no HTML + atualiza dinamicamente theme-color e status-bar iOS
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

  // Salva automaticamente no IndexedDB após hidratação
  useEffect(() => {
    if (!hydratedRef.current) return;
    void saveAppData(data);
  }, [data]);

  const setTheme = useCallback((theme: ThemeKey) => {
    setData((prev) => ({ ...prev, theme }));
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
    const newExpense: Expense = { ...input, id };
    setData((prev) => ({
      ...prev,
      expenses: [newExpense, ...prev.expenses],
    }));
    setSelectedMonth(input.date.slice(0, 7));
  }, []);

  const updateExpense = useCallback((updated: Expense) => {
    setData((prev) => ({
      ...prev,
      expenses: prev.expenses.map((item) => (item.id === updated.id ? updated : item)),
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
    selectedMonth,
    setSelectedMonth,
    currentPlan,
    monthExpenses,
    monthInvestments,
    allInvestments: allInvestmentsSorted,
    addExpense,
    updateExpense,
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
