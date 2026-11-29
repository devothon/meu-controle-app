import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Download,
  EyeOff,
  LogOut,
  Palette,
  PiggyBank,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { CATEGORIES, CATEGORY_MAP, THEMES } from '../data/initialData';
import { NewRecurringInput } from '../hooks/useFinanceStore';
import { isCloudConfigured } from '../services/supabase';
import {
  CategoryKey,
  CategoryRulesMap,
  MonthPlan,
  RecurringExpense,
  ThemeKey,
} from '../types';
import { formatCurrency, formatMonthLabel } from '../utils/format';
import { RecurringBillsSection } from './ajustes/RecurringBillsSection';
import { CategoryIcon } from './CategoryIcon';
import { CurrencyInput } from './CurrencyInput';
import { MonthSelector } from './MonthSelector';
import { CloudSyncState, SyncStatusBadge } from './SyncStatusBadge';

interface AjustesViewProps {
  theme: ThemeKey;
  onChangeTheme: (theme: ThemeKey) => void;
  privacyMode: boolean;
  userEmail: string | null;
  syncState: CloudSyncState;
  onOpenAuthModal: () => void;
  onSyncNow: () => Promise<{ ok: boolean; message: string }>;
  onSignOut: () => Promise<void>;
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  plan: MonthPlan;
  hasCustomMonthPlan: boolean;
  onSavePlan: (
    targetMonth: string,
    plan: MonthPlan,
    mode: 'month_only' | 'set_default'
  ) => void;
  recurringExpenses: RecurringExpense[];
  onAddRecurring: (input: NewRecurringInput) => void;
  onToggleRecurring: (id: string) => void;
  onDeleteRecurring: (id: string) => void;
  categoryRules: CategoryRulesMap;
  ignoredRules: string[];
  onRemoveCategoryRule: (key: string) => void;
  onRemoveIgnoredRule: (key: string) => void;
  onExportBackup: () => Promise<void>;
  onImportBackup: (file: File) => Promise<{ ok: boolean; message: string }>;
  onResetAll: () => void;
  onNotify: (msg: string) => void;
}

export function AjustesView({
  theme,
  onChangeTheme,
  privacyMode,
  userEmail,
  syncState,
  onOpenAuthModal,
  onSyncNow,
  onSignOut,
  selectedMonth,
  onChangeMonth,
  plan,
  hasCustomMonthPlan,
  onSavePlan,
  recurringExpenses,
  onAddRecurring,
  onToggleRecurring,
  onDeleteRecurring,
  categoryRules,
  ignoredRules,
  onRemoveCategoryRule,
  onRemoveIgnoredRule,
  onExportBackup,
  onImportBackup,
  onResetAll,
  onNotify,
}: AjustesViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [saveScope, setSaveScope] = useState<'month_only' | 'set_default'>('set_default');
  const [confirmReset, setConfirmReset] = useState(false);
  const [showRulesSection, setShowRulesSection] = useState(false);

  const monthLabel = formatMonthLabel(selectedMonth);

  const totalLimits =
    (plan.limits.fixas || 0) + (plan.limits.rotina || 0) + (plan.limits.lazer || 0);
  const totalPlanned = totalLimits + (plan.investmentGoal || 0);
  const difference = plan.salary - totalPlanned;
  const exceedsSalary = plan.salary > 0 && difference < 0;
  const plannedPct =
    plan.salary > 0 ? Math.min(Math.round((totalPlanned / plan.salary) * 100), 100) : 0;

  const learnedRuleEntries = Object.entries(categoryRules).sort((a, b) =>
    a[0].localeCompare(b[0])
  );
  const sortedIgnored = [...ignoredRules].sort((a, b) => a.localeCompare(b));
  const totalSavedRules = learnedRuleEntries.length + sortedIgnored.length;

  const applyPlanUpdate = (nextPlan: MonthPlan) => {
    onSavePlan(selectedMonth, nextPlan, saveScope);
  };

  const handleLimitChange = (cat: CategoryKey, value: number) => {
    applyPlanUpdate({
      ...plan,
      limits: {
        ...plan.limits,
        [cat]: value,
      },
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await onImportBackup(file);
    onNotify(res.message);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-ink">Ajustes e Planejamento</h1>
          <p className="text-xs sm:text-sm text-ink-muted">
            Personalize cores, planeje seu mês sem bagunçar os anteriores e gerencie contas fixas
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-bold text-accent-soft-ink bg-accent-soft border border-line px-3 py-1 rounded-full shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Salvo na hora
        </span>
      </div>

      {/* Conta e Sincronização em Nuvem (PC <-> iPhone) */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-ink truncate">
                Conta e Sincronização na Nuvem
              </h2>
              <p className="text-xs text-ink-muted truncate">
                {userEmail
                  ? `Conectado como ${userEmail}`
                  : isCloudConfigured
                    ? 'Entre na sua conta para sincronizar entre computador e celular'
                    : 'Modo local ativo (veja SETUP_NUVEM.md para ligar o Supabase)'}
              </p>
            </div>
          </div>

          <SyncStatusBadge
            syncState={syncState}
            onClick={userEmail ? () => void onSyncNow().then((r) => onNotify(r.message)) : onOpenAuthModal}
          />
        </div>

        {userEmail ? (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-line-subtle">
            <button
              type="button"
              disabled={syncState === 'syncing'}
              onClick={async () => {
                const res = await onSyncNow();
                onNotify(res.message);
              }}
              className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-fg text-xs sm:text-sm font-bold px-4 py-2.5 rounded-2xl shadow-sm transition"
            >
              <RefreshCw
                className={`w-4 h-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
              />
              Sincronizar agora
            </button>

            <button
              type="button"
              onClick={async () => {
                await onSignOut();
                onNotify('Você saiu da conta. Dados da sessão local foram limpos.');
              }}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-rose-500 hover:bg-rose-500/10 px-3.5 py-2.5 rounded-2xl transition"
            >
              <LogOut className="w-4 h-4" />
              Sair da conta
            </button>
          </div>
        ) : (
          <div className="pt-1">
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg text-xs sm:text-sm font-bold px-4 py-2.5 rounded-2xl shadow-sm transition"
            >
              <Cloud className="w-4 h-4" />
              Entrar ou criar conta gratuita
            </button>
          </div>
        )}
      </section>

      {/* Escolha Visual do Tema de Cores */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Palette className="w-5 h-5 text-accent-soft-ink" />
          <div>
            <h2 className="text-base font-extrabold text-ink">Cor do aplicativo</h2>
            <p className="text-xs text-ink-muted">Toque para trocar o visual imediatamente</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {THEMES.map((item) => {
            const active = theme === item.key;
            const isPB = item.key === 'pb';
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onChangeTheme(item.key)}
                className={`relative flex flex-col items-start p-3.5 rounded-2xl border-2 text-left transition ${
                  active
                    ? 'border-accent bg-accent-soft/60 shadow-sm'
                    : 'border-line bg-elevated hover:bg-subtle'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-2.5">
                  <span
                    className="w-8 h-8 rounded-xl shadow-sm flex items-center justify-center"
                    style={{
                      background: isPB
                        ? 'linear-gradient(135deg, #0A0A0A 50%, #FFFFFF 50%)'
                        : item.dotColor,
                      border: isPB ? '1px solid #52525B' : 'none',
                    }}
                  />
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-accent text-accent-fg flex items-center justify-center">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
                <span className="text-sm font-extrabold text-ink">{item.label}</span>
                <span className="text-[11px] text-ink-muted leading-snug mt-0.5">
                  {item.description}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Planejamento Desacoplado (Mês Selecionado vs Padrão Futuro) */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-ink">Planejamento financeiro</h2>
            <p className="text-xs text-ink-muted">
              {hasCustomMonthPlan
                ? `Editando valores específicos de ${monthLabel}`
                : `Usando seu planejamento padrão em ${monthLabel}`}
            </p>
          </div>
          <MonthSelector selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} />
        </div>

        {/* Toggle Claro de Escopo: Só este mês vs Definir como padrão */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 rounded-2xl bg-subtle border border-line">
          <button
            type="button"
            onClick={() => setSaveScope('month_only')}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
              saveScope === 'month_only'
                ? 'bg-accent text-accent-fg shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Aplicar só em {monthLabel}
          </button>

          <button
            type="button"
            onClick={() => setSaveScope('set_default')}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
              saveScope === 'set_default'
                ? 'bg-accent text-accent-fg shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Definir como padrão para os próximos meses
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="plan-salary"
              className="flex items-center gap-1.5 text-xs font-bold text-ink-secondary mb-1.5"
            >
              <Wallet className="w-4 h-4 text-accent-soft-ink" />
              Salário líquido de {monthLabel}
            </label>
            <CurrencyInput
              id="plan-salary"
              value={plan.salary}
              onChange={(salary) => applyPlanUpdate({ ...plan, salary })}
            />
          </div>

          <div>
            <label
              htmlFor="plan-inv-goal"
              className="flex items-center gap-1.5 text-xs font-bold text-ink-secondary mb-1.5"
            >
              <PiggyBank className="w-4 h-4 text-emerald-500" />
              Meta mensal para guardar / investir
            </label>
            <CurrencyInput
              id="plan-inv-goal"
              value={plan.investmentGoal}
              onChange={(investmentGoal) => applyPlanUpdate({ ...plan, investmentGoal })}
            />
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-line-subtle">
          <h3 className="text-sm font-extrabold text-ink">Limite mensal por área</h3>
          {CATEGORIES.map((cat) => (
            <div
              key={cat.key}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-elevated border border-line-subtle"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
                  <CategoryIcon category={cat.key} className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-ink">{cat.label}</p>
                  <p className="text-xs text-ink-muted">{cat.description}</p>
                </div>
              </div>

              <div className="sm:w-44">
                <CurrencyInput
                  value={plan.limits[cat.key] || 0}
                  onChange={(val) => handleLimitChange(cat.key, val)}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Validador Visual */}
        <div
          className={`rounded-2xl p-4 border space-y-2.5 transition ${
            exceedsSalary
              ? 'bg-rose-500/10 border-rose-500/30'
              : 'bg-emerald-500/10 border-emerald-500/30'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold">
            <span className={exceedsSalary ? 'text-rose-500' : 'text-emerald-500'}>
              Limites + Meta: {formatCurrency(totalPlanned, privacyMode)}
            </span>
            <span className="text-ink-secondary">
              Salário: {formatCurrency(plan.salary, privacyMode)}
            </span>
          </div>

          <div className="w-full h-3 bg-subtle rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                exceedsSalary ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${exceedsSalary ? 100 : plannedPct}%` }}
            />
          </div>

          <div className="flex items-start gap-2 pt-0.5">
            {exceedsSalary ? (
              <>
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm font-semibold text-ink">
                  Seus limites + meta passam{' '}
                  <strong className="text-rose-500">
                    {formatCurrency(Math.abs(difference), privacyMode)}
                  </strong>{' '}
                  do seu salário. Reduza um pouco algum valor acima para fechar a conta!
                </p>
              </>
            ) : plan.salary <= 0 ? (
              <p className="text-xs sm:text-sm font-medium text-ink-muted">
                Informe seu salário acima para conferir se a soma cabe no mês.
              </p>
            ) : difference > 0 ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm font-semibold text-ink">
                  Ótimo! Seu plano cabe no salário e ainda sobram{' '}
                  <strong className="text-emerald-500">
                    {formatCurrency(difference, privacyMode)}
                  </strong>{' '}
                  livres.
                </p>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm font-semibold text-ink">
                  Perfeito! Você planejou exatamente 100% do seu salário.
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Seção: Contas Fixas Todo Mês */}
      <RecurringBillsSection
        recurringExpenses={recurringExpenses}
        privacyMode={privacyMode}
        onAddRecurring={onAddRecurring}
        onToggleRecurring={onToggleRecurring}
        onDeleteRecurring={onDeleteRecurring}
        onNotify={onNotify}
      />

      {/* Seção recolhível: Regras de Importação */}
      <section className="bg-card rounded-3xl border border-line shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setShowRulesSection((v) => !v)}
          className="w-full flex items-center justify-between gap-3 p-5 sm:p-6 text-left hover:bg-elevated/50 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-ink truncate">
                Regras de Importação (Aprendidas e Ignoradas)
              </h2>
              <p className="text-xs text-ink-muted truncate">
                Estabelecimentos que o app aprendeu a classificar ou ignorar nos seus extratos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-bold bg-subtle text-ink-secondary px-2.5 py-1 rounded-full">
              {totalSavedRules}
            </span>
            {showRulesSection ? (
              <ChevronUp className="w-5 h-5 text-ink-muted" />
            ) : (
              <ChevronDown className="w-5 h-5 text-ink-muted" />
            )}
          </div>
        </button>

        {showRulesSection && (
          <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-2 border-t border-line-subtle space-y-5">
            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                Categorias aprendidas ({learnedRuleEntries.length})
              </h3>

              {learnedRuleEntries.length === 0 ? (
                <p className="text-xs text-ink-muted bg-subtle/60 rounded-2xl p-3.5">
                  Nenhuma regra personalizada ainda. Ao ajustar a categoria de um item durante a
                  importação do extrato, ela aparece aqui automaticamente.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {learnedRuleEntries.map(([key, cat]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-elevated border border-line-subtle px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-ink truncate">{key}</p>
                        <p className="text-[11px] font-semibold text-accent-soft-ink flex items-center gap-1 mt-0.5">
                          <CategoryIcon category={cat} className="w-3 h-3" />
                          {CATEGORY_MAP[cat]?.shortLabel ?? cat}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveCategoryRule(key);
                          onNotify(`Regra "${key}" removida.`);
                        }}
                        className="p-1.5 rounded-xl text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 transition shrink-0"
                        aria-label={`Remover regra ${key}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2.5 pt-2 border-t border-line-subtle">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                <EyeOff className="w-3.5 h-3.5 text-amber-500" />
                Termos marcados como &ldquo;Ignorar sempre&rdquo; ({sortedIgnored.length})
              </h3>

              {sortedIgnored.length === 0 ? (
                <p className="text-xs text-ink-muted bg-subtle/60 rounded-2xl p-3.5">
                  Nenhum termo personalizado ignorado. Aplicações em CDB, resgates e saldos já são
                  ignorados nativamente.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {sortedIgnored.map((term) => (
                    <div
                      key={term}
                      className="inline-flex items-center gap-2 rounded-xl bg-elevated border border-line-subtle px-3 py-1.5 text-xs font-bold text-ink"
                    >
                      <span>{term}</span>
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveIgnoredRule(term);
                          onNotify(`Termo "${term}" removido dos ignorados.`);
                        }}
                        className="text-ink-muted hover:text-rose-500 transition"
                        aria-label={`Remover ${term} dos ignorados`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Backup e Limpeza */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-extrabold text-ink">Backup e limpeza</h2>
          <p className="text-xs text-ink-muted">
            Anexos ficam em store binária separada (`anexos_blobs`) e são incluídos automaticamente
            ao exportar seu backup JSON.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={async () => {
              await onExportBackup();
              onNotify('Backup completo baixado com sucesso!');
            }}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl border border-line bg-subtle hover:opacity-90 text-sm font-bold text-ink transition"
          >
            <Download className="w-4 h-4 text-accent-soft-ink" />
            Exportar Backup (JSON)
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl border border-line bg-subtle hover:opacity-90 text-sm font-bold text-ink transition"
          >
            <Upload className="w-4 h-4 text-accent-soft-ink" />
            Importar Backup (JSON)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        <div className="pt-3 border-t border-line-subtle">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-rose-500 hover:bg-rose-500/10 px-3.5 py-2 rounded-xl transition"
            >
              <RotateCcw className="w-4 h-4" />
              Limpar dados de exemplo / Começar do zero
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5">
              <p className="text-xs sm:text-sm font-semibold text-ink">
                Isso apaga todos os gastos, contas recorrentes e aportes para você começar limpo.
                Confirmar?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setConfirmReset(false);
                    onNotify('Pronto! Todos os exemplos foram limpos.');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition"
                >
                  Sim, limpar tudo
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3.5 py-2 rounded-xl bg-card text-ink text-xs font-semibold border border-line transition"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default AjustesView;
