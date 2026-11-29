import {
  Home,
  ListOrdered,
  PiggyBank,
  Plus,
  Settings,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { AjustesView } from './components/AjustesView';
import { DashboardView } from './components/DashboardView';
import { ExpenseModal } from './components/ExpenseModal';
import { ExtratoView } from './components/ExtratoView';
import { InvestimentosView } from './components/InvestimentosView';
import { ThemeQuickPicker } from './components/ThemeQuickPicker';
import { useFinanceStore } from './hooks/useFinanceStore';
import { CategoryRulesMap, Expense, TabKey } from './types';

export function App() {
  const {
    data,
    theme,
    setTheme,
    rates,
    isRefreshingRates,
    refreshRatesNow,
    setManualRates,
    selectedMonth,
    setSelectedMonth,
    currentPlan,
    monthExpenses,
    allExpenses,
    categoryRules,
    ignoredRules,
    monthInvestments,
    allInvestments,
    addExpense,
    importExpensesBatch,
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
  } = useFinanceStore();

  const [activeTab, setActiveTab] = useState<TabKey>('inicio');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showNotification = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleOpenNew = () => {
    setEditingExpense(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (expense: Expense) => {
    setEditingExpense(expense);
    setIsModalOpen(true);
  };

  const handleSaveExpense = (input: Omit<Expense, 'id'>, existingId?: string) => {
    if (existingId) {
      updateExpense({ ...input, id: existingId });
      showNotification('Gasto atualizado!');
    } else {
      addExpense(input);
      showNotification(
        input.status === 'pendente' ? 'Conta a pagar anotada!' : 'Gasto salvo com sucesso!'
      );
    }
  };

  const handleImportBatch = (
    items: Array<Omit<Expense, 'id'>>,
    learnedRules: CategoryRulesMap,
    newIgnoredRules: string[]
  ) => {
    importExpensesBatch(items, learnedRules, newIgnoredRules);
    const rulesCount = Object.keys(learnedRules).length;
    const gastosLabel = `${items.length} ${items.length === 1 ? 'gasto importado' : 'gastos importados'}`;
    if (rulesCount > 0) {
      const regrasLabel = `${rulesCount} ${rulesCount === 1 ? 'nova regra aprendida' : 'novas regras aprendidas'}`;
      showNotification(`${gastosLabel} • ${regrasLabel}`);
    } else {
      showNotification(`${gastosLabel} com sucesso!`);
    }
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
          </div>

          <button
            type="button"
            onClick={handleOpenNew}
            className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover active:scale-[0.99] text-accent-fg font-bold text-sm py-3 px-4 rounded-2xl shadow-md transition"
          >
            <Plus className="w-5 h-5" />
            Novo Gasto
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
          <div className="rounded-2xl bg-subtle border border-line p-3.5 text-xs text-ink-muted">
            <p className="font-bold text-ink-secondary mb-0.5">Tudo no seu aparelho</p>
            Extratos, comprovantes e investimentos ficam salvos com privacidade.
          </div>
        </div>
      </aside>

      {/* Cabeçalho Mobile Compacto */}
      <header className="md:hidden sticky top-0 z-30 bg-page/90 backdrop-blur-md border-b border-line pt-safe">
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-accent text-accent-fg flex items-center justify-center shadow-sm">
              <Wallet className="w-4 h-4" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-ink">Meus Gastos</span>
          </div>

          <ThemeQuickPicker theme={theme} onChangeTheme={setTheme} />
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="flex-1 md:pl-[272px] pb-28 md:pb-14 min-w-0">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 space-y-4">
          {data.isDemoData && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-accent-soft border border-line px-4 py-2.5 text-xs sm:text-sm text-ink">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-accent-soft-ink shrink-0" />
                <span>
                  Você está vendo <strong>dados de exemplo</strong> (incluindo conta a pagar e
                  rendimento do CDI).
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
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              plan={currentPlan}
              expenses={monthExpenses}
              monthInvestments={monthInvestments}
              onOpenNewExpense={handleOpenNew}
              onGoToInvestments={() => setActiveTab('investimentos')}
            />
          )}

          {activeTab === 'extrato' && (
            <ExtratoView
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              expenses={monthExpenses}
              allExpenses={allExpenses}
              categoryRules={categoryRules}
              ignoredRules={ignoredRules}
              onAddIgnoredRule={(key) => {
                addIgnoredRule(key);
                showNotification(`"${key}" será ignorado nas próximas importações.`);
              }}
              onEditExpense={handleOpenEdit}
              onMarkAsPaid={(id) => {
                markExpenseAsPaid(id);
                showNotification('Conta marcada como paga!');
              }}
              onDeleteExpense={(id) => {
                deleteExpense(id);
                showNotification('Gasto removido.');
              }}
              onOpenNewExpense={handleOpenNew}
              onImportBatch={handleImportBatch}
            />
          )}

          {activeTab === 'investimentos' && (
            <InvestimentosView
              theme={theme}
              rates={rates}
              isRefreshingRates={isRefreshingRates}
              onRefreshRates={refreshRatesNow}
              onSetManualRates={setManualRates}
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              investmentGoal={currentPlan.investmentGoal}
              monthInvestments={monthInvestments}
              allInvestments={allInvestments}
              onAddInvestment={addInvestment}
              onUpdateInvestment={updateInvestment}
              onDeleteInvestment={deleteInvestment}
              onNotify={showNotification}
            />
          )}

          {activeTab === 'ajustes' && (
            <AjustesView
              theme={theme}
              onChangeTheme={setTheme}
              plan={currentPlan}
              onUpdatePlan={savePlanForMonth}
              categoryRules={categoryRules}
              ignoredRules={ignoredRules}
              onRemoveCategoryRule={removeCategoryRule}
              onRemoveIgnoredRule={removeIgnoredRule}
              onExportBackup={exportBackup}
              onImportBackup={importBackup}
              onResetAll={clearDemoData}
              onNotify={showNotification}
            />
          )}
        </div>
      </main>

      {/* Botão Flutuante Sempre Acessível (+ Novo Gasto) */}
      <button
        type="button"
        onClick={handleOpenNew}
        className="fixed z-40 right-4 bottom-20 md:right-8 md:bottom-8 inline-flex items-center gap-2 bg-accent hover:bg-accent-hover active:scale-95 text-accent-fg font-bold text-sm px-5 py-3.5 rounded-full shadow-xl transition"
      >
        <Plus className="w-5 h-5" />
        <span>Novo Gasto</span>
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

      {/* Modal / Gaveta de Novo ou Editar Gasto */}
      <ExpenseModal
        isOpen={isModalOpen}
        editingExpense={editingExpense}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveExpense}
      />

      {/* Toast de feedback */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-ink text-page text-xs sm:text-sm font-bold px-4 py-2.5 rounded-full shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
