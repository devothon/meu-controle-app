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
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { ActionToast, ToastState } from './components/ActionToast';
import { DashboardView } from './components/DashboardView';
import { ExpenseModal, TransactionTabMode } from './components/ExpenseModal';
import { ExtratoView } from './components/ExtratoView';
import { MigrationPromptModal } from './components/MigrationPromptModal';
import { SyncStatusBadge } from './components/SyncStatusBadge';
import { ThemeQuickPicker } from './components/ThemeQuickPicker';
import {
  InstallmentPlanInput,
  NewExpenseInput,
  NewExtraIncomeInput,
  StatementImportBatchPayload,
  useFinanceStore,
} from './hooks/useFinanceStore';
import { AttachmentMeta, Expense, ExtraIncome, TabKey } from './types';
import {
  resolveEffectivePlanAmounts,
  summarizeMonthIncomes,
} from './utils/budgetMath';
import { formatCurrency } from './utils/format';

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

  const [activeTab, setActiveTab] = useState<TabKey>('inicio');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalInitialMode, setModalInitialMode] = useState<TransactionTabMode>('expense');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [editingIncome, setEditingIncome] = useState<ExtraIncome | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const effectiveMonthPlan = useMemo(() => {
    const incSummary = summarizeMonthIncomes(monthExtraIncomes, currentPlan.salary);
    return resolveEffectivePlanAmounts(currentPlan, incSummary.total);
  }, [monthExtraIncomes, currentPlan]);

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
    if (user) {
      void syncNow().then((res) => showNotification(res.message));
    } else {
      setIsAuthModalOpen(true);
    }
  };

  const handleOpenNewExpense = () => {
    setEditingExpense(null);
    setEditingIncome(null);
    setModalInitialMode('expense');
    setIsModalOpen(true);
  };

  const handleOpenNewIncome = () => {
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
      showNotification('Gasto atualizado!');
    } else {
      const res = await addExpense(input, newBlob, installmentPlan);
      if (res.createdCount > 1) {
        showNotification(
          `Compra parcelada em ${res.createdCount}x lançada nos próximos meses!`,
          res.undo
        );
      } else {
        showNotification(
          input.status === 'pendente'
            ? input.isEstimated
              ? 'Conta estimada a pagar anotada!'
              : 'Conta a pagar anotada!'
            : 'Gasto salvo com sucesso!'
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
      showNotification('Entrada atualizada!');
    } else {
      addExtraIncome(input, options);
      showNotification(
        options?.createMonthlyRecurring
          ? 'Entrada salva e adicionada aos itens mensais!'
          : input.status === 'previsto'
            ? 'Entrada prevista anotada!'
            : 'Entrada somada ao mês!'
      );
    }
  };

  const handleSettleVariable = async (
    expenseId: string,
    realAmount: number,
    attachment?: { meta: AttachmentMeta; blob: Blob }
  ) => {
    const res = await settleVariableExpense(expenseId, realAmount, attachment);
    if (typeof res.newRecurringAverage === 'number') {
      showNotification(
        `Conta paga! Nova estimativa para o próximo mês: ${formatCurrency(
          res.newRecurringAverage,
          privacyMode
        )}`,
        res.undo
      );
    } else {
      showNotification('Conta variável quitada com o valor real!', res.undo);
    }
  };

  const handleLaunchRecurring = () => {
    const res = launchRecurringForSelectedMonth();
    if (res.total > 0) {
      showNotification(
        `${res.total} ${
          res.total === 1 ? 'item previsto lançado' : 'itens previstos lançados'
        } neste mês!`
      );
    }
  };

  const handleImportStatementBatch = (payload: StatementImportBatchPayload) => {
    importStatementBatch(payload);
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

  const navItems: { key: TabKey; label: string; icon: typeof Home }[] = [
    { key: 'inicio', label: 'Início', icon: Home },
    { key: 'extrato', label: 'Extrato', icon: ListOrdered },
    { key: 'investimentos', label: 'Investimentos', icon: PiggyBank },
    { key: 'ajustes', label: 'Ajustes', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-page text-ink flex flex-col md:flex-row overflow-x-hidden">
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

            <button
              type="button"
              onClick={togglePrivacyMode}
              className="p-2 rounded-xl bg-subtle text-ink-secondary hover:text-ink transition"
              title={privacyMode ? 'Mostrar valores' : 'Modo Privacidade (ocultar valores)'}
              aria-label={privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
            >
              {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="button"
            onClick={handleOpenNewExpense}
            className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover active:scale-[0.99] text-accent-fg font-bold text-sm py-3 px-4 rounded-2xl shadow-md transition"
          >
            <Plus className="w-5 h-5" />
            Novo Lançamento
          </button>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-bold transition ${
                    active
                      ? 'bg-accent-soft text-accent-soft-ink'
                      : 'text-ink-secondary hover:bg-subtle hover:text-ink'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-muted">Tema</span>
            <ThemeQuickPicker theme={theme} onChangeTheme={setTheme} />
          </div>

          <div className="pt-1">
            <SyncStatusBadge syncState={syncState} onClick={handleSyncBadgeClick} />
          </div>
        </div>
      </aside>

      {/* Cabeçalho Mobile Compacto */}
      <header className="md:hidden sticky top-0 z-30 bg-page/90 backdrop-blur-md border-b border-line pt-safe">
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-accent text-accent-fg flex items-center justify-center shadow-sm shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <span className="text-sm sm:text-base font-extrabold tracking-tight text-ink truncate">
              Meus Gastos
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <SyncStatusBadge
              syncState={syncState}
              compact
              onClick={handleSyncBadgeClick}
            />
            <button
              type="button"
              onClick={togglePrivacyMode}
              className="p-2 rounded-xl bg-card border border-line text-ink-secondary hover:text-ink shadow-sm transition"
              title={privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
              aria-label={privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
            >
              {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            <ThemeQuickPicker theme={theme} onChangeTheme={setTheme} />
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="flex-1 md:pl-[272px] pb-28 md:pb-14 min-w-0">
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
                      Você está vendo <strong>dados de exemplo v3.1</strong> (com salário mensal,
                      conta variável estimada e CDI).
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        clearDemoData();
                        showNotification('Exemplos limpos! Pronto para usar de verdade.');
                      }}
                      className="font-bold bg-card text-ink hover:opacity-90 border border-line px-3 py-1.5 rounded-xl transition text-xs"
                    >
                      Limpar dados de exemplo e começar do zero
                    </button>
                    <button
                      type="button"
                      onClick={dismissDemoBanner}
                      className="p-1 text-ink-muted hover:text-ink"
                      aria-label="Ocultar aviso"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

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
                  monthInvestments={monthInvestments}
                  pendingRecurring={pendingRecurringForMonth}
                  onLaunchRecurring={handleLaunchRecurring}
                  onOpenNewExpense={handleOpenNewExpense}
                  onOpenNewIncome={handleOpenNewIncome}
                  onGoToExtratoIncomes={() => setActiveTab('extrato')}
                  onGoToInvestments={() => setActiveTab('investimentos')}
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
                    showNotification(`"${key}" será ignorado nas próximas importações.`);
                  }}
                  onEditExpense={handleOpenEditExpense}
                  onEditIncome={handleOpenEditIncome}
                  onMarkAsPaid={(id) => {
                    const undo = markExpenseAsPaid(id);
                    showNotification('Conta marcada como paga!', undo);
                  }}
                  onSettleVariableExpense={handleSettleVariable}
                  onMarkIncomeAsReceived={(id, finalAmount) => {
                    const undo = markIncomeAsReceived(id, finalAmount);
                    showNotification('Entrada confirmada como recebida!', undo);
                  }}
                  onDeleteExpense={(id) => {
                    const undo = deleteExpense(id);
                    showNotification('Gasto removido.', undo);
                  }}
                  onDeleteInstallmentGroup={(groupId) => {
                    const undo = deleteInstallmentGroup(groupId);
                    showNotification(
                      'Todas as parcelas dessa compra foram removidas.',
                      undo
                    );
                  }}
                  onDeleteExtraIncome={(id) => {
                    const undo = deleteExtraIncome(id);
                    showNotification('Entrada removida.', undo);
                  }}
                  onOpenNewExpense={handleOpenNewExpense}
                  onOpenNewIncome={handleOpenNewIncome}
                  onImportStatementBatch={handleImportStatementBatch}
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
                      showNotification('Aporte removido.', undo);
                    }}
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
                    onOpenAuthModal={() => setIsAuthModalOpen(true)}
                    onSyncNow={syncNow}
                    onSignOut={signOutAccount}
                    selectedMonth={selectedMonth}
                    onChangeMonth={setSelectedMonth}
                    plan={currentPlan}
                    monthExtraIncomes={monthExtraIncomes}
                    hasCustomMonthPlan={Boolean(monthlyPlans[selectedMonth])}
                    onSavePlan={savePlan}
                    onOpenNewIncome={handleOpenNewIncome}
                    recurringExpenses={recurringExpenses}
                    onAddRecurring={addRecurringExpense}
                    onUpdateRecurring={updateRecurringExpense}
                    onToggleRecurring={toggleRecurringActive}
                    onDeleteRecurring={deleteRecurringExpense}
                    categoryRules={categoryRules}
                    ignoredRules={ignoredRules}
                    onRemoveCategoryRule={removeCategoryRule}
                    onRemoveIgnoredRule={removeIgnoredRule}
                    onExportBackup={exportBackup}
                    onImportBackup={importBackup}
                    onResetAll={clearDemoData}
                    onNotify={(msg) => showNotification(msg)}
                  />
                </Suspense>
              )}
            </>
          )}
        </div>
      </main>

      {/* Botão Flutuante Sempre Acessível (+ Novo Lançamento) */}
      <button
        type="button"
        onClick={handleOpenNewExpense}
        className="fixed z-40 right-4 bottom-20 md:right-8 md:bottom-8 inline-flex items-center gap-2 bg-accent hover:bg-accent-hover active:scale-95 text-accent-fg font-bold text-sm px-5 py-3.5 rounded-full shadow-xl transition"
      >
        <Plus className="w-5 h-5" />
        <span>Novo Lançamento</span>
      </button>

      {/* Barra Inferior Fixa (Mobile Bottom Navigation — 4 abas) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-card/95 backdrop-blur-md border-t border-line pb-safe">
        <div className="grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
                  active ? 'text-accent-soft-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : ''}`} />
                <span className="truncate max-w-[76px]">{item.label}</span>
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
      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
            onAuthSuccess={(msg) => showNotification(msg)}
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

      {/* Toast com botão "Desfazer" */}
      <ActionToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default App;
