import { motion } from 'framer-motion';
import {
  Eye,
  EyeOff,
  Home,
  ListOrdered,
  PiggyBank,
  Plus,
  Settings,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ActionToast, ToastState } from './components/ActionToast';
import { DashboardView } from './components/DashboardView';
import { ExpenseModal, TransactionTabMode } from './components/ExpenseModal';
import { ExtratoView } from './components/ExtratoView';
import {
  evaluateMaxBrain,
  MaxActionType,
  setMaxEnabled,
  useMaxEnabled,
} from './components/max/maxBrain';
import { MaxCornerPeek } from './components/max/MaxCornerPeek';
import { MaxGuideModal } from './components/max/MaxGuideModal';
import { MaxHeaderBadge } from './components/max/MaxHeaderBadge';
import { MaxMonthlyRecapModal } from './components/max/MaxMonthlyRecapModal';
import { MaxPodiumBanner } from './components/max/MaxPodiumBanner';
import { MAX_INTRO_SEEN_KEY, MaxWelcomeIntro } from './components/max/MaxWelcomeIntro';
import { MigrationPromptModal } from './components/MigrationPromptModal';
import { PageTransition } from './components/motion/PageTransition';
import { SPRING_SNAPPY, useAppMotion } from './components/motion/useAppMotion';
import { SyncStatusBadge } from './components/SyncStatusBadge';
import { ThemeQuickPicker } from './components/ThemeQuickPicker';
import { CATEGORIES } from './data/initialData';
import {
  InstallmentPlanInput,
  NewExpenseInput,
  NewExtraIncomeInput,
  StatementImportBatchPayload,
  useFinanceStore,
} from './hooks/useFinanceStore';
import { AttachmentMeta, CategoryKey, Expense, ExtraIncome, MonthPlan, TabKey } from './types';
import {
  resolveEffectivePlanAmounts,
  summarizeMonthIncomes,
} from './utils/budgetMath';
import {
  buildMonthForecast,
  buildSubscriptionsRadar,
  computeVariableSpendToDate,
} from './utils/financialInsights';
import {
  buildMonthlyRecap,
  isMonthlyRecapSeen,
  MonthlyRecapData,
  RECAP_SEEN_EVENT,
  resolveTargetRecapMonth,
} from './utils/monthlyRecap';
import { triggerCelebration } from './utils/celebration';
import { useMaxBrain } from './utils/smartMerchantClassifier';
import { useWatchlist } from './utils/watchlist';
import {
  formatCurrency,
  getCurrentMonthKey,
  getDaysInMonth,
  getTodayISO,
  shiftMonth,
} from './utils/format';
import { playSuccess, playTap, playUndo } from './utils/soundEngine';

const InvestimentosView = lazy(() => import('./components/InvestimentosView'));
const AjustesView = lazy(() => import('./components/AjustesView'));
const AuthModal = lazy(() => import('./components/AuthModal'));

function ViewSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Carregando">
      <div className="h-11 w-52 rounded-2xl bg-card border border-line" />
      <div className="h-44 rounded-3xl bg-card border border-line" />
      <div className="grid grid-cols-3 gap-3">
        <div className="h-24 rounded-2xl bg-card border border-line" />
        <div className="h-24 rounded-2xl bg-card border border-line" />
        <div className="h-24 rounded-2xl bg-card border border-line" />
      </div>
      <div className="h-56 rounded-3xl bg-card border border-line" />
    </div>
  );
}

export function App() {
  const {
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
    theme,
    setTheme,
    privacyMode,
    togglePrivacyMode,
    rates,
    isRefreshingRates,
    refreshRatesNow,
    setManualRates,
    selectedMonth,
    setSelectedMonth,
    currentPlan,
    monthlyPlans,
    monthExpenses,
    allExpenses,
    monthExtraIncomes,
    allExtraIncomes,
    recurringExpenses,
    pendingRecurringForMonth,
    categoryRules,
    ignoredRules,
    monthInvestments,
    allInvestments,
    addExpense,
    updateExpense,
    markExpenseAsPaid,
    settleVariableExpense,
    deleteExpense,
    deleteInstallmentGroup,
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
  } = useFinanceStore();

  const { reducedMotion, tapScale } = useAppMotion();
  const [activeTab, setActiveTab] = useState<TabKey>('inicio');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalInitialMode, setModalInitialMode] = useState<TransactionTabMode>('expense');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [hasOpenedAuthModal, setHasOpenedAuthModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [editingIncome, setEditingIncome] = useState<ExtraIncome | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [openImportSignal, setOpenImportSignal] = useState(0);
  const [extratoFilterRequest, setExtratoFilterRequest] = useState<{
    token: number;
    filter: 'all' | 'expenses' | 'incomes' | 'pending';
  } | null>(null);
  const [isMaxGuideOpen, setIsMaxGuideOpen] = useState(false);
  const [isMaxIntroOpen, setIsMaxIntroOpen] = useState(false);
  const [activeRecapModalData, setActiveRecapModalData] = useState<MonthlyRecapData | null>(null);
  const [recapSeenTick, setRecapSeenTick] = useState(0);
  const hasCheckedIntroRef = useRef(false);
  const [isCelebratingLive, setIsCelebratingLive] = useState(false);
  const [isParsingStatement, setIsParsingStatement] = useState(false);
  const [isFabCompact, setIsFabCompact] = useState(false);
  const celebrationTimerRef = useRef<number | null>(null);
  const [maxEnabled] = useMaxEnabled();
  const { items: watchlistItems } = useWatchlist();
  const { memory: maxBrainMemory } = useMaxBrain();
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('meu-controle-onboarding-dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [limitsConfiguredFlag, setLimitsConfiguredFlag] = useState<boolean>(() => {
    try {
      return localStorage.getItem('meu-controle-limits-configured') === '1';
    } catch {
      return false;
    }
  });

  const effectiveMonthPlan = useMemo(() => {
    const incSummary = summarizeMonthIncomes(monthExtraIncomes, currentPlan.salary);
    return resolveEffectivePlanAmounts(currentPlan, incSummary.total);
  }, [monthExtraIncomes, currentPlan]);

  useEffect(() => {
    const updateFab = () => {
      setIsFabCompact(window.scrollY > 80);
    };
    updateFab();
    window.addEventListener('scroll', updateFab, { passive: true });
    return () => window.removeEventListener('scroll', updateFab);
  }, [activeTab]);

  useEffect(() => {
    const onRecapSeen = () => setRecapSeenTick((t) => t + 1);
    window.addEventListener(RECAP_SEEN_EVENT, onRecapSeen);
    return () => {
      window.removeEventListener(RECAP_SEEN_EVENT, onRecapSeen);
      if (celebrationTimerRef.current !== null) {
        window.clearTimeout(celebrationTimerRef.current);
      }
    };
  }, []);

  // Apresentação automática do Max apenas na 1ª abertura após hidratar dados
  useEffect(() => {
    if (!isLoaded || hasCheckedIntroRef.current) return;
    hasCheckedIntroRef.current = true;
    if (!maxEnabled) return;
    try {
      if (window.localStorage.getItem(MAX_INTRO_SEEN_KEY) !== 'true') {
        setIsMaxIntroOpen(true);
      }
    } catch {
      // ignora indisponibilidade de storage
    }
  }, [isLoaded, maxEnabled]);

  const handleReplayMaxIntro = () => {
    if (!maxEnabled) {
      setMaxEnabled(true);
    }
    setIsMaxIntroOpen(true);
  };

  const activateLiveCelebration = () => {
    setIsCelebratingLive(true);
    if (celebrationTimerRef.current !== null) {
      window.clearTimeout(celebrationTimerRef.current);
    }
    celebrationTimerRef.current = window.setTimeout(() => {
      setIsCelebratingLive(false);
    }, 6500);
  };

  // Retrospectiva Mensal do Max (mês-alvo para Central + mês anterior para atalho não visto)
  const { activeRecap, unseenPrevMonthRecap } = useMemo(() => {
    const currentMonthKey = getCurrentMonthKey();
    const target = resolveTargetRecapMonth({
      selectedMonth,
      currentMonthKey,
      allExpenses,
      allExtraIncomes,
      allInvestments,
    });

    const targetPlan = monthlyPlans[target.monthKey] ?? data.defaultPlan;
    const targetRecap = buildMonthlyRecap({
      monthKey: target.monthKey,
      isPreview: target.isPreview,
      allExpenses,
      allExtraIncomes,
      allInvestments,
      planForMonth: targetPlan,
      watchlistItems,
      brainMemory: maxBrainMemory,
    });

    const prevClosedMonth = shiftMonth(currentMonthKey, -1);
    const prevPlan = monthlyPlans[prevClosedMonth] ?? data.defaultPlan;
    const prevRecap = buildMonthlyRecap({
      monthKey: prevClosedMonth,
      isPreview: false,
      allExpenses,
      allExtraIncomes,
      allInvestments,
      planForMonth: prevPlan,
      watchlistItems,
      brainMemory: maxBrainMemory,
    });

    let introSeen = false;
    try {
      introSeen = window.localStorage.getItem(MAX_INTRO_SEEN_KEY) === 'true';
    } catch {
      introSeen = false;
    }

    const showUnseenShortcut =
      introSeen &&
      !isMaxIntroOpen &&
      prevRecap.hasData &&
      !isMonthlyRecapSeen(prevRecap.monthKey);

    return {
      activeRecap: targetRecap,
      unseenPrevMonthRecap: showUnseenShortcut ? prevRecap : null,
    };
    // recapSeenTick força reavaliação ao concluir a retrospectiva
  }, [
    selectedMonth,
    allExpenses,
    allExtraIncomes,
    allInvestments,
    monthlyPlans,
    data.defaultPlan,
    isMaxIntroOpen,
    recapSeenTick,
    watchlistItems,
    maxBrainMemory,
  ]);

  const pendingBillsCount = useMemo(
    () => monthExpenses.filter((e) => e.status === 'pendente').length,
    [monthExpenses]
  );

  // Radar de Assinaturas e Projeção de Fim de Mês + Cérebro Contextual do Max
  const { subscriptionsRadar, monthForecast, diasRestantesMes, maxBrain } = useMemo(() => {
    const todayIso = getTodayISO();
    const currentMonthKey = getCurrentMonthKey();
    const isCurrentMonth = selectedMonth === currentMonthKey;
    const isPastMonth = selectedMonth < currentMonthKey;

    const incSummary = summarizeMonthIncomes(monthExtraIncomes, currentPlan.salary);
    const totalEntradasMes = incSummary.total;
    const investedInMonth = monthInvestments.reduce((acc, inv) => acc + inv.amount, 0);

    const byCat: Record<CategoryKey, number> = { fixas: 0, rotina: 0, lazer: 0 };
    let pendingTotal = 0;
    let pendingCount = 0;
    let dueSoonCount = 0;
    let overdueOrDueTodayCount = 0;
    let paidCount = 0;

    // Janela de vencimento próximo: hoje até +3 dias
    const [ty, tm, td] = todayIso.split('-').map(Number);
    const soonLimitDate = new Date(ty, tm - 1, td + 3);
    const soonIso = `${soonLimitDate.getFullYear()}-${String(
      soonLimitDate.getMonth() + 1
    ).padStart(2, '0')}-${String(soonLimitDate.getDate()).padStart(2, '0')}`;

    for (const exp of monthExpenses) {
      byCat[exp.category] += exp.amount;
      if (exp.status === 'pendente') {
        pendingCount += 1;
        pendingTotal += exp.amount;
        if (isCurrentMonth && exp.date <= soonIso) {
          dueSoonCount += 1;
        }
        if (isCurrentMonth && exp.date <= todayIso) {
          overdueOrDueTodayCount += 1;
        }
      } else {
        paidCount += 1;
      }
    }

    const totalSpent = byCat.fixas + byCat.rotina + byCat.lazer;
    const reservadoInvestimento = Math.max(effectiveMonthPlan.investmentGoal, investedInMonth);
    const disponivel = totalEntradasMes - reservadoInvestimento - totalSpent;

    const currentDay = Number(todayIso.slice(8, 10)) || 1;
    const daysInMonth = getDaysInMonth(selectedMonth);
    const daysRemainingIncludingToday = Math.max(1, daysInMonth - currentDay + 1);
    const orcamentoDiario = disponivel > 0 ? disponivel / daysRemainingIncludingToday : 0;

    const diasDecorridos = isCurrentMonth ? currentDay : daysInMonth;
    const diasRestantesAposHoje = isCurrentMonth ? Math.max(0, daysInMonth - currentDay) : 0;
    const gastosVariaveisAteHoje = computeVariableSpendToDate(monthExpenses, todayIso);

    const radar = buildSubscriptionsRadar(
      recurringExpenses,
      monthExpenses,
      selectedMonth,
      todayIso
    );

    const forecast = buildMonthForecast({
      disponivel,
      orcamentoDiario,
      totalEntradas: totalEntradasMes,
      gastosVariaveisAteHoje,
      diasDecorridos,
      diasRestantes: diasRestantesAposHoje,
      isCurrentMonth,
      isPastMonth,
    });

    const urgentSubscription = radar.items.find(
      (item) =>
        isCurrentMonth &&
        (item.status === 'due_soon' ||
          (item.status === 'overdue' && Boolean(item.pendingTransactionId)))
    );

    const prevMonthKey = shiftMonth(selectedMonth, -1);
    const cutoffDay = isCurrentMonth ? currentDay : 31;
    let prevSum = 0;
    let currSum = 0;
    for (const exp of allExpenses) {
      const m = exp.date.slice(0, 7);
      const day = Number(exp.date.slice(8, 10)) || 1;
      if (m === prevMonthKey && day <= cutoffDay) prevSum += exp.amount;
      else if (m === selectedMonth && day <= cutoffDay) currSum += exp.amount;
    }
    const comparativoPct =
      prevSum > 0 ? Math.round(((currSum - prevSum) / prevSum) * 100) : null;

    const brain = evaluateMaxBrain({
      disponivel,
      orcamentoDiario,
      isCurrentMonth,
      isPastMonth,
      contasPendentesCount: pendingCount,
      contasPendentesTotal: pendingTotal,
      contasVencendoEmBreveCount: dueSoonCount,
      overdueOrDueTodayCount,
      paidExpensesCount: paidCount,
      categorias: CATEGORIES.map((c) => ({
        key: c.key,
        label: c.shortLabel,
        spent: byCat[c.key],
        limit: effectiveMonthPlan.limits[c.key] || 0,
      })),
      metaInvestimento: effectiveMonthPlan.investmentGoal,
      investidoNoMes: investedInMonth,
      comparativoMesAnteriorPct: comparativoPct,
      privacyMode,
      temEntradas: totalEntradasMes > 0,
      isCelebratingLive,
      isThinking: isParsingStatement,
      nextDueSoonSubscription: urgentSubscription
        ? {
            description: urgentSubscription.description,
            daysUntilDue: urgentSubscription.daysUntilDue,
            isOverdue: urgentSubscription.status === 'overdue',
          }
        : null,
      forecast: {
        status: forecast.status,
        projectedEndBalance: forecast.projectedEndBalance,
        suggestedDailyTrim: forecast.suggestedDailyTrim,
      },
    });

    return {
      subscriptionsRadar: radar,
      monthForecast: forecast,
      diasRestantesMes: diasRestantesAposHoje,
      maxBrain: brain,
    };
  }, [
    selectedMonth,
    monthExtraIncomes,
    currentPlan.salary,
    monthInvestments,
    monthExpenses,
    recurringExpenses,
    effectiveMonthPlan,
    allExpenses,
    privacyMode,
    isCelebratingLive,
    isParsingStatement,
  ]);

  const showNotification = (message: string, onUndo?: () => void) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = Date.now();
    setToast({ id, message, onUndo });
    toastTimerRef.current = window.setTimeout(
      () => {
        setToast((prev) => (prev?.id === id ? null : prev));
      },
      onUndo ? 5000 : 3500
    );
  };

  const handleSyncBadgeClick = () => {
    playTap();
    if (user) {
      void syncNow().then((res) => showNotification(res.message));
    } else {
      setHasOpenedAuthModal(true);
      setIsAuthModalOpen(true);
    }
  };

  const handleTabChange = (nextTab: TabKey) => {
    if (nextTab === activeTab) return;
    playTap();
    setActiveTab(nextTab);
  };

  const handleOpenNewExpense = () => {
    playTap();
    setEditingExpense(null);
    setEditingIncome(null);
    setModalInitialMode('expense');
    setIsModalOpen(true);
  };

  const handleOpenNewIncome = () => {
    playTap();
    setEditingExpense(null);
    setEditingIncome(null);
    setModalInitialMode('income');
    setIsModalOpen(true);
  };

  const handleOpenEditExpense = (expense: Expense) => {
    setEditingIncome(null);
    setEditingExpense(expense);
    setModalInitialMode('expense');
    setIsModalOpen(true);
  };

  const handleOpenEditIncome = (income: ExtraIncome) => {
    setEditingExpense(null);
    setEditingIncome(income);
    setModalInitialMode('income');
    setIsModalOpen(true);
  };

  const handleDismissOnboarding = () => {
    setOnboardingDismissed(true);
    try {
      localStorage.setItem('meu-controle-onboarding-dismissed', '1');
    } catch {
      // ignora indisponibilidade de storage
    }
  };

  const handleSavePlanWithTracking = (
    targetMonth: string,
    planToSave: MonthPlan,
    mode: 'month_only' | 'set_default'
  ) => {
    savePlan(targetMonth, planToSave, mode);
    setLimitsConfiguredFlag(true);
    try {
      localStorage.setItem('meu-controle-limits-configured', '1');
    } catch {
      // ignora indisponibilidade de storage
    }
  };

  const handleClearAllData = () => {
    clearDemoData();
    setOnboardingDismissed(false);
    setLimitsConfiguredFlag(false);
    try {
      localStorage.removeItem('meu-controle-onboarding-dismissed');
      localStorage.removeItem('meu-controle-limits-configured');
    } catch {
      // ignora indisponibilidade de storage
    }
  };

  const handleGoToRecurringSettings = () => {
    setActiveTab('ajustes');
    window.setTimeout(() => {
      document.getElementById('recurring-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 280);
  };

  const handleOpenImportFromDashboard = () => {
    setActiveTab('extrato');
    setOpenImportSignal((n) => n + 1);
  };

  const handleOpenPendingBillsFromMax = () => {
    setActiveTab('extrato');
    setExtratoFilterRequest((prev) => ({
      token: (prev?.token ?? 0) + 1,
      filter: 'pending',
    }));
  };

  const handleMaxExecuteAction = (actionType: MaxActionType) => {
    if (actionType === 'income') {
      handleOpenNewIncome();
    } else if (actionType === 'new_expense') {
      handleOpenNewExpense();
    } else if (actionType === 'bills') {
      handleOpenPendingBillsFromMax();
    } else if (actionType === 'import') {
      handleOpenImportFromDashboard();
    } else if (actionType === 'invest') {
      handleTabChange('investimentos');
    } else if (actionType === 'adjust') {
      handleTabChange('ajustes');
    }
  };

  const handleSaveExpense = async (
    input: NewExpenseInput,
    existingId?: string,
    newBlob?: Blob,
    installmentPlan?: InstallmentPlanInput
  ) => {
    if (existingId && editingExpense) {
      await updateExpense(
        {
          ...editingExpense,
          ...input,
          id: existingId,
        },
        newBlob
      );
      playSuccess();
      showNotification('Gasto atualizado!');
    } else {
      const res = await addExpense(input, newBlob, installmentPlan);
      playSuccess();
      if (res.createdCount > 1) {
        showNotification(
          `Compra parcelada em ${res.createdCount}x lançada nos próximos meses!`,
          res.undo
        );
      } else {
        showNotification(
          input.status === 'pendente'
            ? input.isEstimated
              ? 'Conta aproximada salva!'
              : 'Conta a pagar salva!'
            : 'Gasto salvo!'
        );
      }
    }
  };

  const handleSaveIncome = (
    input: NewExtraIncomeInput,
    existingId?: string,
    options?: { createMonthlyRecurring?: boolean }
  ) => {
    if (existingId && editingIncome) {
      updateExtraIncome({
        ...editingIncome,
        ...input,
        id: existingId,
      });
      playSuccess();
      showNotification('Entrada atualizada!');
    } else {
      addExtraIncome(input, options);
      playSuccess();
      showNotification(
        options?.createMonthlyRecurring
          ? 'Entrada salva e repetida todo mês!'
          : input.status === 'previsto'
            ? 'Entrada prevista salva!'
            : 'Entrada salva!'
      );
    }
  };

  const handleSettleVariable = async (
    expenseId: string,
    realAmount: number,
    attachment?: { meta: AttachmentMeta; blob: Blob }
  ) => {
    const pendingInMonth = monthExpenses.filter((e) => e.status === 'pendente');
    const wasLastPending =
      pendingInMonth.length === 1 && pendingInMonth[0].id === expenseId;

    const res = await settleVariableExpense(expenseId, realAmount, attachment);
    if (wasLastPending) {
      triggerCelebration(theme);
      activateLiveCelebration();
    } else {
      playSuccess();
    }

    if (typeof res.newRecurringAverage === 'number') {
      showNotification(
        `Conta quitada! Estimativa atualizada para ${formatCurrency(
          res.newRecurringAverage,
          privacyMode
        )}`,
        res.undo
      );
    } else {
      showNotification('Conta quitada com o valor exato!', res.undo);
    }
  };

  const handleLaunchRecurring = () => {
    const res = launchRecurringForSelectedMonth();
    if (res.total > 0) {
      playSuccess();
      showNotification(
        `${res.total} ${
          res.total === 1 ? 'item previsto lançado' : 'itens previstos lançados'
        } neste mês!`
      );
    }
  };

  const handleImportStatementBatch = (payload: StatementImportBatchPayload) => {
    const pendingIds = new Set(
      monthExpenses.filter((e) => e.status === 'pendente').map((e) => e.id)
    );
    const reconciledIds = new Set(payload.reconciledExpenses.map((r) => r.pendingExpenseId));
    const clearedAllPending =
      pendingIds.size > 0 && Array.from(pendingIds).every((id) => reconciledIds.has(id));

    importStatementBatch(payload);
    if (clearedAllPending) {
      triggerCelebration(theme);
      activateLiveCelebration();
    } else {
      playSuccess();
    }

    const parts: string[] = [];
    if (payload.newExpenses.length > 0) {
      parts.push(
        `${payload.newExpenses.length} ${
          payload.newExpenses.length === 1 ? 'gasto importado' : 'gastos importados'
        }`
      );
    }
    if (payload.reconciledExpenses.length > 0) {
      parts.push(
        `${payload.reconciledExpenses.length} ${
          payload.reconciledExpenses.length === 1 ? 'conta quitada' : 'contas quitadas'
        }`
      );
    }
    if (payload.newIncomes.length > 0) {
      parts.push(
        `${payload.newIncomes.length} ${
          payload.newIncomes.length === 1 ? 'entrada importada' : 'entradas importadas'
        }`
      );
    }
    const rulesCount = Object.keys(payload.learnedRules).length;
    if (rulesCount > 0) {
      parts.push(
        `${rulesCount} ${rulesCount === 1 ? 'regra aprendida' : 'regras aprendidas'}`
      );
    }
    showNotification(parts.join(' • ') || 'Extrato importado com sucesso!');
  };

  const navItems: { key: TabKey; label: string; mobileLabel: string; icon: typeof Home }[] = [
    { key: 'inicio', label: 'Início', mobileLabel: 'Início', icon: Home },
    { key: 'extrato', label: 'Extrato', mobileLabel: 'Extrato', icon: ListOrdered },
    {
      key: 'investimentos',
      label: 'Investimentos',
      mobileLabel: 'Investir',
      icon: PiggyBank,
    },
    { key: 'ajustes', label: 'Ajustes', mobileLabel: 'Ajustes', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-page text-ink flex flex-col md:flex-row overflow-x-clip">
      {/* Barra Lateral (Desktop) */}
      <aside className="hidden md:flex md:w-[272px] md:flex-col md:fixed md:inset-y-0 bg-card border-r border-line p-5 justify-between z-30">
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-accent text-accent-fg flex items-center justify-center shadow-sm">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <span className="text-base font-extrabold tracking-tight text-ink block leading-none">
                  Meus Gastos
                </span>
                <span className="text-xs text-ink-muted">Simples e sem estresse</span>
              </div>
            </div>

            <motion.button
              type="button"
              whileTap={tapScale}
              onClick={() => {
                playTap();
                togglePrivacyMode();
              }}
              className="p-2 rounded-xl bg-subtle text-ink-secondary hover:text-ink transition"
              title={privacyMode ? 'Mostrar valores' : 'Modo Privacidade (ocultar valores)'}
              aria-label={privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
            >
              {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </motion.button>
          </div>

          <motion.button
            type="button"
            whileTap={tapScale}
            onClick={handleOpenNewExpense}
            className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg font-bold text-sm py-3 px-4 rounded-2xl shadow-md transition"
          >
            <Plus className="w-5 h-5" />
            Novo Lançamento
          </motion.button>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleTabChange(item.key)}
                  className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-bold transition ${
                    active
                      ? 'text-accent-soft-ink'
                      : 'text-ink-secondary hover:bg-subtle hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                      className="absolute inset-0 rounded-2xl bg-accent-soft"
                    />
                  )}
                  <Icon className="w-5 h-5 relative z-10" />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3">
          {maxEnabled && (
            <MaxHeaderBadge
              mood={maxBrain.mood}
              pendingCount={pendingBillsCount}
              onClick={() => setIsMaxGuideOpen(true)}
            />
          )}

          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-muted">Tema</span>
            <ThemeQuickPicker theme={theme} onChangeTheme={setTheme} />
          </div>

          <div className="pt-1">
            <SyncStatusBadge syncState={syncState} onClick={handleSyncBadgeClick} />
          </div>
        </div>
      </aside>

      {/* Cabeçalho Mobile Compacto com Glassmorphism */}
      <header className="md:hidden sticky top-0 z-30 glass-header border-b border-line pt-safe">
        <div className="px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 shrink-0">
            <div
              id="mobile-app-logo"
              className="w-9 h-9 rounded-xl bg-accent text-accent-fg flex items-center justify-center shadow-sm shrink-0"
              aria-label="Meus Gastos"
            >
              <Wallet className="w-4 h-4" />
            </div>
            {maxEnabled && (
              <MaxHeaderBadge
                mood={maxBrain.mood}
                pendingCount={pendingBillsCount}
                compact
                onClick={() => setIsMaxGuideOpen(true)}
              />
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <SyncStatusBadge
              syncState={syncState}
              compact
              onClick={handleSyncBadgeClick}
            />
            <motion.button
              type="button"
              whileTap={tapScale}
              onClick={() => {
                playTap();
                togglePrivacyMode();
              }}
              className="w-9 h-9 rounded-xl bg-card border border-line text-ink-secondary hover:text-ink shadow-sm flex items-center justify-center shrink-0 transition"
              title={privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
              aria-label={privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
            >
              {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </motion.button>
            <div className="hidden md:flex">
              <ThemeQuickPicker theme={theme} onChangeTheme={setTheme} />
            </div>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal (com folga extra inferior para nunca cobrir último card pelo FAB) */}
      <main className="flex-1 md:pl-[272px] pb-36 md:pb-24 min-w-0">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 space-y-4">
          {!isLoaded ? (
            <ViewSkeleton />
          ) : (
            <>
              {data.isDemoData && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-accent-soft border border-line px-4 py-2.5 text-xs sm:text-sm text-ink">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-accent-soft-ink shrink-0" />
                    <span>
                      Você está vendo <strong>dados de exemplo</strong> para explorar o aplicativo.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        handleClearAllData();
                        showNotification('Exemplos limpos! Pronto para começar do zero.');
                      }}
                      className="font-bold bg-card text-ink hover:opacity-90 border border-line px-3 py-1.5 rounded-xl transition text-xs"
                    >
                      Limpar dados de exemplo e começar do zero
                    </button>
                    <button
                      type="button"
                      onClick={dismissDemoBanner}
                      className="w-9 h-9 flex items-center justify-center rounded-xl text-ink-muted hover:text-ink transition shrink-0"
                      aria-label="Ocultar aviso"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              <PageTransition tabKey={activeTab}>
                {activeTab === 'inicio' && (
                  <DashboardView
                    theme={theme}
                    onChangeTheme={setTheme}
                    privacyMode={privacyMode}
                    onTogglePrivacy={togglePrivacyMode}
                    selectedMonth={selectedMonth}
                    onChangeMonth={setSelectedMonth}
                    plan={currentPlan}
                    expenses={monthExpenses}
                    allExpenses={allExpenses}
                    monthExtraIncomes={monthExtraIncomes}
                    allExtraIncomes={allExtraIncomes}
                    monthInvestments={monthInvestments}
                    pendingRecurring={pendingRecurringForMonth}
                    isDemoData={data.isDemoData}
                    hasConfiguredLimits={
                      limitsConfiguredFlag || Object.keys(monthlyPlans).length > 0
                    }
                    onboardingDismissed={onboardingDismissed}
                    maxEnabled={maxEnabled}
                    maxBrain={maxBrain}
                    monthForecast={monthForecast}
                    diasRestantesMes={diasRestantesMes}
                    unseenRecapMonthLabel={unseenPrevMonthRecap?.monthOnlyName ?? null}
                    onOpenUnseenRecap={
                      unseenPrevMonthRecap
                        ? () => setActiveRecapModalData(unseenPrevMonthRecap)
                        : undefined
                    }
                    onMaxExecuteAction={handleMaxExecuteAction}
                    onOpenMaxGuide={() => setIsMaxGuideOpen(true)}
                    onDismissOnboarding={handleDismissOnboarding}
                    onLaunchRecurring={handleLaunchRecurring}
                    onOpenNewExpense={handleOpenNewExpense}
                    onOpenNewIncome={handleOpenNewIncome}
                    onOpenImportStatement={handleOpenImportFromDashboard}
                    onGoToAjustes={() => handleTabChange('ajustes')}
                    onGoToExtratoIncomes={() => handleTabChange('extrato')}
                    onGoToInvestments={() => handleTabChange('investimentos')}
                    onNotify={showNotification}
                  />
                )}

                {activeTab === 'extrato' && (
                  <ExtratoView
                    selectedMonth={selectedMonth}
                    onChangeMonth={setSelectedMonth}
                    privacyMode={privacyMode}
                    expenses={monthExpenses}
                    allExpenses={allExpenses}
                    monthExtraIncomes={monthExtraIncomes}
                    allExtraIncomes={allExtraIncomes}
                    recurringExpenses={recurringExpenses}
                    pendingRecurring={pendingRecurringForMonth}
                    categoryRules={categoryRules}
                    ignoredRules={ignoredRules}
                    onLaunchRecurring={handleLaunchRecurring}
                    onAddIgnoredRule={(key) => {
                      addIgnoredRule(key);
                      playTap();
                      showNotification(`"${key}" será ignorado nas próximas importações.`);
                    }}
                    onEditExpense={handleOpenEditExpense}
                    onEditIncome={handleOpenEditIncome}
                    onMarkAsPaid={(id) => {
                      const pendingInMonth = monthExpenses.filter((e) => e.status === 'pendente');
                      const wasLastPending =
                        pendingInMonth.length === 1 && pendingInMonth[0].id === id;
                      const undo = markExpenseAsPaid(id);
                      if (wasLastPending) {
                        triggerCelebration(theme);
                        activateLiveCelebration();
                        showNotification('Todas as contas do mês foram quitadas!', undo);
                      } else {
                        playSuccess();
                        showNotification('Conta quitada!', undo);
                      }
                    }}
                    onSettleVariableExpense={handleSettleVariable}
                    onMarkIncomeAsReceived={(id, finalAmount) => {
                      const undo = markIncomeAsReceived(id, finalAmount);
                      playSuccess();
                      showNotification('Recebimento confirmado!', undo);
                    }}
                    onDeleteExpense={(id) => {
                      const undo = deleteExpense(id);
                      playUndo();
                      showNotification('Gasto removido.', undo);
                    }}
                    onDeleteInstallmentGroup={(groupId) => {
                      const undo = deleteInstallmentGroup(groupId);
                      playUndo();
                      showNotification(
                        'Todas as parcelas dessa compra foram removidas.',
                        undo
                      );
                    }}
                    onDeleteExtraIncome={(id) => {
                      const undo = deleteExtraIncome(id);
                      playUndo();
                      showNotification('Entrada removida.', undo);
                    }}
                    onOpenNewExpense={handleOpenNewExpense}
                    onOpenNewIncome={handleOpenNewIncome}
                    onImportStatementBatch={handleImportStatementBatch}
                    onNotify={(msg) => showNotification(msg)}
                    openImportSignal={openImportSignal}
                    externalFilterRequest={extratoFilterRequest}
                    subscriptionsRadar={subscriptionsRadar}
                    onGoToRecurringSettings={handleGoToRecurringSettings}
                    onParsingStatementChange={setIsParsingStatement}
                  />
                )}

                {activeTab === 'investimentos' && (
                  <Suspense fallback={<ViewSkeleton />}>
                    <InvestimentosView
                      theme={theme}
                      privacyMode={privacyMode}
                      rates={rates}
                      isRefreshingRates={isRefreshingRates}
                      onRefreshRates={refreshRatesNow}
                      onSetManualRates={setManualRates}
                      selectedMonth={selectedMonth}
                      onChangeMonth={setSelectedMonth}
                      investmentGoal={effectiveMonthPlan.investmentGoal}
                      monthInvestments={monthInvestments}
                      allInvestments={allInvestments}
                      onAddInvestment={addInvestment}
                      onUpdateInvestment={updateInvestment}
                      onDeleteInvestment={(id) => {
                        const undo = deleteInvestment(id);
                        playUndo();
                        showNotification('Aporte removido.', undo);
                      }}
                      onGoalCelebrated={activateLiveCelebration}
                      onNotify={(msg) => showNotification(msg)}
                    />
                  </Suspense>
                )}

                {activeTab === 'ajustes' && (
                  <Suspense fallback={<ViewSkeleton />}>
                    <AjustesView
                      theme={theme}
                      onChangeTheme={setTheme}
                      privacyMode={privacyMode}
                      userEmail={user?.email ?? null}
                      syncState={syncState}
                      onOpenAuthModal={() => {
                        playTap();
                        setHasOpenedAuthModal(true);
                        setIsAuthModalOpen(true);
                      }}
                      onSyncNow={syncNow}
                      onSignOut={signOutAccount}
                      selectedMonth={selectedMonth}
                      onChangeMonth={setSelectedMonth}
                      plan={currentPlan}
                      monthExtraIncomes={monthExtraIncomes}
                      hasCustomMonthPlan={Boolean(monthlyPlans[selectedMonth])}
                      onSavePlan={handleSavePlanWithTracking}
                      onOpenNewIncome={handleOpenNewIncome}
                      recurringExpenses={recurringExpenses}
                      onAddRecurring={addRecurringExpense}
                      onUpdateRecurring={updateRecurringExpense}
                      onToggleRecurring={toggleRecurringActive}
                      onDeleteRecurring={(id) => {
                        deleteRecurringExpense(id);
                        playUndo();
                      }}
                      categoryRules={categoryRules}
                      ignoredRules={ignoredRules}
                      onRemoveCategoryRule={removeCategoryRule}
                      onRemoveIgnoredRule={removeIgnoredRule}
                      onExportBackup={exportBackup}
                      onImportBackup={importBackup}
                      onResetAll={handleClearAllData}
                      onReplayMaxIntro={handleReplayMaxIntro}
                      onNotify={(msg) => showNotification(msg)}
                    />
                  </Suspense>
                )}
              </PageTransition>
            </>
          )}
        </div>
      </main>

      {/* Botão Flutuante Sempre Acessível (+ Novo Lançamento) */}
      <motion.button
        type="button"
        whileTap={tapScale}
        onClick={handleOpenNewExpense}
        aria-label="Novo Lançamento"
        title="Novo Lançamento"
        className={`fixed z-40 right-4 bottom-20 md:right-8 md:bottom-8 ${
          activeTab === 'ajustes' ? 'hidden md:inline-flex' : 'inline-flex'
        } items-center justify-center bg-accent hover:bg-accent-hover text-accent-fg font-bold text-sm rounded-full shadow-xl transition-all duration-200 ease-out motion-reduce:transition-none ${
          isFabCompact
            ? 'w-[52px] h-[52px] p-0 gap-0 md:w-auto md:h-auto md:px-5 md:py-3.5 md:gap-2'
            : 'h-[52px] px-5 gap-2 md:h-auto md:py-3.5'
        }`}
      >
        <Plus className="w-5 h-5 shrink-0" />
        <span
          className={`whitespace-nowrap overflow-hidden transition-all duration-200 ease-out motion-reduce:transition-none ${
            isFabCompact
              ? 'max-w-0 opacity-0 md:max-w-[160px] md:opacity-100'
              : 'max-w-[160px] opacity-100'
          }`}
        >
          Novo Lançamento
        </span>
      </motion.button>

      {/* Barra Inferior Fixa sólida no fundo do tema + safe-area (Mobile Bottom Navigation) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-card border-t border-line pb-safe">
        <div className="grid grid-cols-4 h-16 px-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleTabChange(item.key)}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
                  active ? 'text-accent-soft-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-pill"
                    transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                    className="absolute inset-x-1.5 inset-y-1.5 rounded-2xl bg-accent-soft"
                  />
                )}
                <Icon className={`w-5 h-5 relative z-10 ${active ? 'stroke-[2.5]' : ''}`} />
                <span className="relative z-10 truncate max-w-[76px]">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modal Unificado Novo / Editar Lançamento (Gasto ou Entrada) */}
      <ExpenseModal
        isOpen={isModalOpen}
        initialMode={modalInitialMode}
        selectedMonth={selectedMonth}
        editingExpense={editingExpense}
        editingIncome={editingIncome}
        allExpenses={allExpenses}
        onClose={() => setIsModalOpen(false)}
        onSaveExpense={handleSaveExpense}
        onSaveIncome={handleSaveIncome}
      />

      {/* Modal de Login / Sincronização na Nuvem */}
      {hasOpenedAuthModal && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
            onAuthSuccess={(msg) => {
              playSuccess();
              showNotification(msg);
            }}
          />
        </Suspense>
      )}

      {/* Modal de Migração Segura no Primeiro Login */}
      <MigrationPromptModal
        isOpen={Boolean(migrationPrompt)}
        localRecordsCount={migrationPrompt?.count ?? 0}
        isProcessing={isProcessingMigration}
        onConfirmMergeLocalToCloud={async () => {
          await confirmMergeLocalToCloud();
          showNotification('Dados locais enviados e sincronizados na sua conta!');
        }}
        onUseOnlyCloudAccount={async () => {
          await useOnlyCloudAccount();
          showNotification('Carregando apenas os dados da sua conta na nuvem.');
        }}
      />

      {/* Max Espiando pelo Canto Direito (acima do FAB, oculto quando card do Início ou modal visível) */}
      <MaxCornerPeek
        activeTab={activeTab}
        maxEnabled={maxEnabled}
        introOpen={isMaxIntroOpen}
        migrationOpen={Boolean(migrationPrompt)}
        privacyMode={privacyMode}
        isCelebratingLive={isCelebratingLive}
        pendingCount={pendingBillsCount}
        brain={maxBrain}
        onOpenGuide={() => setIsMaxGuideOpen(true)}
        onExecuteAction={handleMaxExecuteAction}
      />

      {/* Apresentação de Boas-Vindas do Max (1ª abertura ou via Ajustes) */}
      <MaxWelcomeIntro
        isOpen={isMaxIntroOpen}
        theme={theme}
        onClose={() => setIsMaxIntroOpen(false)}
      />

      {/* Central do Max (Piloto & Guia) */}
      <MaxGuideModal
        isOpen={isMaxGuideOpen}
        privacyMode={privacyMode}
        brain={maxBrain}
        onClose={() => setIsMaxGuideOpen(false)}
        onNewTransaction={handleOpenNewExpense}
        onImportStatement={handleOpenImportFromDashboard}
        onViewPendingBills={handleOpenPendingBillsFromMax}
        onGoToInvestments={() => handleTabChange('investimentos')}
        onGoToAjustes={() => handleTabChange('ajustes')}
        recapMonthName={activeRecap.monthOnlyName}
        recapIsPreview={activeRecap.isPreview}
        onOpenRecap={() => setActiveRecapModalData(activeRecap)}
      />

      {/* Retrospectiva Mensal do Max (Stories / Wrapped) */}
      <MaxMonthlyRecapModal
        isOpen={Boolean(activeRecapModalData)}
        recap={activeRecapModalData}
        theme={theme}
        privacyMode={privacyMode}
        onClose={() => setActiveRecapModalData(null)}
      />

      {/* Pílula visual de pódio do Max */}
      <MaxPodiumBanner maxEnabled={maxEnabled} />

      {/* Toast com botão "Desfazer" */}
      <ActionToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default App;
