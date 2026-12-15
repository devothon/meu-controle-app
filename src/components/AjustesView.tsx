import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUpCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  DollarSign,
  Download,
  EyeOff,
  LogOut,
  Palette,
  Percent,
  PiggyBank,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { CATEGORIES, CATEGORY_MAP, THEMES } from '../data/initialData';
import { NewRecurringInput } from '../hooks/useFinanceStore';
import { isCloudConfigured } from '../services/supabase';
import {
  BudgetMode,
  CategoryKey,
  CategoryRulesMap,
  ExtraIncome,
  MonthPlan,
  RecurringExpense,
  ThemeKey,
} from '../types';
import {
  resolveEffectivePlanAmounts,
  summarizeMonthIncomes,
} from '../utils/budgetMath';
import { formatCurrency, formatMonthLabel } from '../utils/format';
import { playSuccess, playTap, useSoundEnabled } from '../utils/soundEngine';
import { RecurringBillsSection } from './ajustes/RecurringBillsSection';
import { CategoryIcon } from './CategoryIcon';
import { CurrencyInput } from './CurrencyInput';
import { InfoTip } from './InfoTip';
import { MaxAvatar } from './max/MaxAvatar';
import { useMaxEnabled } from './max/maxBrain';
import { MonthSelector } from './MonthSelector';
import { GpuProgressBar } from './motion/MotionCard';
import { SPRING_SNAPPY, useAppMotion } from './motion/useAppMotion';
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
  monthExtraIncomes: ExtraIncome[];
  hasCustomMonthPlan: boolean;
  onSavePlan: (
    targetMonth: string,
    plan: MonthPlan,
    mode: 'month_only' | 'set_default'
  ) => void;
  onOpenNewIncome: () => void;
  recurringExpenses: RecurringExpense[];
  onAddRecurring: (input: NewRecurringInput) => void;
  onUpdateRecurring: (updated: RecurringExpense) => void;
  onToggleRecurring: (id: string) => void;
  onDeleteRecurring: (id: string) => void;
  categoryRules: CategoryRulesMap;
  ignoredRules: string[];
  onRemoveCategoryRule: (key: string) => void;
  onRemoveIgnoredRule: (key: string) => void;
  onExportBackup: () => Promise<void>;
  onImportBackup: (file: File) => Promise<{ ok: boolean; message: string }>;
  onResetAll: () => void;
  onReplayMaxIntro: () => void;
  onNotify: (msg: string) => void;
}

function PercentNumberInput({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: number;
  onChange: (pct: number) => void;
}) {
  return (
    <div className="relative flex items-center">
      <input
        id={id}
        type="number"
        min={0}
        max={100}
        step={1}
        inputMode="numeric"
        value={value === 0 ? '' : value}
        placeholder="0"
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') {
            onChange(0);
            return;
          }
          const parsed = Math.max(0, Math.min(200, Math.round(Number(raw) || 0)));
          onChange(parsed);
        }}
        className="w-full rounded-xl bg-subtle border border-line pl-3.5 pr-9 py-2.5 text-base font-extrabold text-ink text-right focus:outline-none focus:border-accent focus:bg-card transition"
      />
      <span className="absolute right-3.5 text-sm font-extrabold text-ink-muted pointer-events-none">
        %
      </span>
    </div>
  );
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
  monthExtraIncomes,
  hasCustomMonthPlan,
  onSavePlan,
  onOpenNewIncome,
  recurringExpenses,
  onAddRecurring,
  onUpdateRecurring,
  onToggleRecurring,
  onDeleteRecurring,
  categoryRules,
  ignoredRules,
  onRemoveCategoryRule,
  onRemoveIgnoredRule,
  onExportBackup,
  onImportBackup,
  onResetAll,
  onReplayMaxIntro,
  onNotify,
}: AjustesViewProps) {
  const { reducedMotion, tapScale } = useAppMotion();
  const [soundEnabled, setSoundEnabled] = useSoundEnabled();
  const [maxEnabled, setMaxEnabled] = useMaxEnabled();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [saveScope, setSaveScope] = useState<'month_only' | 'set_default'>('set_default');
  const [confirmReset, setConfirmReset] = useState(false);
  const [showRulesSection, setShowRulesSection] = useState(false);

  const monthLabel = formatMonthLabel(selectedMonth);
  const budgetMode: BudgetMode = plan.budgetMode === 'percent' ? 'percent' : 'fixed';
  const isPercentMode = budgetMode === 'percent';

  const incomeSummary = summarizeMonthIncomes(monthExtraIncomes, plan.salary);
  const monthIncomeTotal = incomeSummary.total;
  const effectiveReaisPlan = resolveEffectivePlanAmounts(plan, monthIncomeTotal);

  const totalConfiguredRaw =
    (plan.limits.fixas || 0) +
    (plan.limits.rotina || 0) +
    (plan.limits.lazer || 0) +
    (plan.investmentGoal || 0);

  const totalEffectiveReais =
    (effectiveReaisPlan.limits.fixas || 0) +
    (effectiveReaisPlan.limits.rotina || 0) +
    (effectiveReaisPlan.limits.lazer || 0) +
    (effectiveReaisPlan.investmentGoal || 0);

  const exceedsBudget = isPercentMode
    ? totalConfiguredRaw > 100
    : monthIncomeTotal > 0 && totalEffectiveReais > monthIncomeTotal;

  const progressBarPct = isPercentMode
    ? Math.min(Math.round(totalConfiguredRaw), 100)
    : monthIncomeTotal > 0
      ? Math.min(Math.round((totalEffectiveReais / monthIncomeTotal) * 100), 100)
      : 0;

  const differenceReais = monthIncomeTotal - totalEffectiveReais;
  const differencePct = 100 - totalConfiguredRaw;

  const learnedRuleEntries = Object.entries(categoryRules).sort((a, b) =>
    a[0].localeCompare(b[0])
  );
  const sortedIgnored = [...ignoredRules].sort((a, b) => a.localeCompare(b));
  const totalSavedRules = learnedRuleEntries.length + sortedIgnored.length;

  const applyPlanUpdate = (nextPlan: MonthPlan) => {
    onSavePlan(selectedMonth, { ...nextPlan, salary: 0 }, saveScope);
  };

  const handleSwitchBudgetMode = (nextMode: BudgetMode) => {
    if (nextMode === budgetMode) return;

    if (nextMode === 'percent') {
      const base = monthIncomeTotal > 0 ? monthIncomeTotal : totalConfiguredRaw;
      if (base > 0) {
        const toPct = (val: number) => Math.min(100, Math.max(0, Math.round((val / base) * 100)));
        applyPlanUpdate({
          salary: 0,
          budgetMode: 'percent',
          investmentGoal: toPct(plan.investmentGoal || 0),
          limits: {
            fixas: toPct(plan.limits.fixas || 0),
            rotina: toPct(plan.limits.rotina || 0),
            lazer: toPct(plan.limits.lazer || 0),
          },
        });
      } else {
        applyPlanUpdate({
          salary: 0,
          budgetMode: 'percent',
          investmentGoal: 10,
          limits: { fixas: 50, rotina: 25, lazer: 15 },
        });
      }
      return;
    }

    // Voltando de '%' para 'R$'
    const baseReais = monthIncomeTotal > 0 ? monthIncomeTotal : 1800;
    const toReaisRounded = (pct: number) => Math.round(((pct || 0) / 100) * baseReais);
    applyPlanUpdate({
      salary: 0,
      budgetMode: 'fixed',
      investmentGoal: toReaisRounded(plan.investmentGoal),
      limits: {
        fixas: toReaisRounded(plan.limits.fixas),
        rotina: toReaisRounded(plan.limits.rotina),
        lazer: toReaisRounded(plan.limits.lazer),
      },
    });
  };

  const handleLimitChange = (cat: CategoryKey, value: number) => {
    applyPlanUpdate({
      ...plan,
      budgetMode,
      limits: {
        ...plan.limits,
        [cat]: value,
      },
    });
  };

  const handleScrollToRecurring = () => {
    document.getElementById('recurring-section')?.scrollIntoView({ behavior: 'smooth' });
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
            Personalize cores, escolha limites em R$ ou % e organize o que se repete todo mês
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-bold text-accent-soft-ink bg-accent-soft border border-line px-3 py-1 rounded-full shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Salvo na hora
        </span>
      </div>

      {/* Conta e Sincronização em Nuvem (PC <-> Celular) */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
        <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start sm:items-center gap-3 w-full sm:w-auto sm:min-w-0 sm:flex-1">
            <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-base font-extrabold text-ink leading-snug">
                  Conta e Sincronização na Nuvem
                </h2>
                <InfoTip
                  title="Funciona mesmo sem internet"
                  text="Tudo o que você anota é salvo na hora neste aparelho (modo offline) e sincronizado automaticamente na nuvem entre seu celular e computador assim que houver conexão."
                />
              </div>
              <p className="text-xs text-ink-muted leading-snug mt-0.5 break-words">
                {userEmail
                  ? `Conectado como ${userEmail}`
                  : isCloudConfigured
                    ? 'Entre na sua conta para sincronizar entre computador e celular'
                    : 'Salvo neste aparelho (sincronização na nuvem desativada)'}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <SyncStatusBadge
              syncState={syncState}
              onClick={
                userEmail
                  ? () => void onSyncNow().then((r) => onNotify(r.message))
                  : onOpenAuthModal
              }
            />
          </div>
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
              <motion.button
                key={item.key}
                type="button"
                whileTap={tapScale}
                onClick={() => {
                  playTap();
                  onChangeTheme(item.key);
                }}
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
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* Sons Interativos */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-ink">Sons interativos</h2>
            <p className="text-xs text-ink-muted">
              Toques táteis e retornos sonoros suaves ao salvar lançamentos e atingir metas
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <motion.button
            type="button"
            whileTap={tapScale}
            onClick={() => playSuccess(true)}
            className="text-xs font-bold bg-subtle hover:bg-accent-soft text-ink-secondary hover:text-accent-soft-ink border border-line px-3 py-2 rounded-xl transition"
          >
            Testar som
          </motion.button>

          <button
            type="button"
            role="switch"
            aria-checked={soundEnabled}
            aria-label={soundEnabled ? 'Desativar sons interativos' : 'Ativar sons interativos'}
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`relative w-12 h-7 rounded-full p-1 transition-colors ${
              soundEnabled ? 'bg-accent' : 'bg-subtle border border-line'
            }`}
          >
            <motion.span
              layout
              transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
              className={`block w-5 h-5 rounded-full shadow-sm ${
                soundEnabled ? 'bg-accent-fg ml-auto' : 'bg-ink-muted mr-auto'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Mostrar Max (Piloto & Guia) */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <MaxAvatar mood={maxEnabled ? 'hero' : 'privacy'} size="sm" />
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-ink">Mostrar Max (Piloto & Guia)</h2>
              <p className="text-xs text-ink-muted">
                Exibe seu copiloto financeiro com resumo do mês e atalhos rápidos
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={maxEnabled}
            aria-label={maxEnabled ? 'Ocultar Max' : 'Mostrar Max'}
            onClick={() => {
              setMaxEnabled(!maxEnabled);
              onNotify(
                !maxEnabled
                  ? 'Max ativado! Seu piloto voltou para o grid.'
                  : 'Max ocultado. Você pode reativar aqui quando quiser.'
              );
            }}
            className={`relative w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
              maxEnabled ? 'bg-accent' : 'bg-subtle border border-line'
            }`}
          >
            <motion.span
              layout
              transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
              className={`block w-5 h-5 rounded-full shadow-sm ${
                maxEnabled ? 'bg-accent-fg ml-auto' : 'bg-ink-muted mr-auto'
              }`}
            />
          </button>
        </div>

        <div className="pt-3 border-t border-line-subtle flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-ink-muted">
            Quer ver novamente como o Max funciona?
          </span>
          <motion.button
            type="button"
            whileTap={tapScale}
            onClick={() => {
              playTap();
              onReplayMaxIntro();
            }}
            className="text-xs font-bold bg-subtle hover:bg-accent-soft text-ink-secondary hover:text-accent-soft-ink border border-line px-3.5 py-2 rounded-xl transition"
          >
            Rever apresentação do Max
          </motion.button>
        </div>
      </section>

      {/* Limites e Meta de Investimento Flexíveis (R$ ou %) */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-ink">
              Limites e Meta de Investimento
            </h2>
            <p className="text-xs text-ink-muted">
              {hasCustomMonthPlan
                ? `Editando planejamento específico de ${monthLabel}`
                : `Usando seu planejamento padrão em ${monthLabel}`}
            </p>
          </div>
          <MonthSelector selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} />
        </div>

        {/* Card amigável explicando Entradas por Mês */}
        <div className="rounded-2xl bg-emerald-500/[0.07] border border-emerald-500/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0 mt-0.5">
              <ArrowUpCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-xs sm:text-sm font-bold text-ink leading-snug">
                Suas entradas (salário e extras) agora são lançadas por mês — assim um mês
                diferente nunca bagunça os outros.
              </p>
              <p className="text-xs text-ink-muted">
                Entradas em <strong>{monthLabel}</strong>:{' '}
                <strong className="text-emerald-500">
                  {formatCurrency(monthIncomeTotal, privacyMode)}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenNewIncome}
              className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-xl shadow-sm transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Lançar entrada
            </button>
            <button
              type="button"
              onClick={handleScrollToRecurring}
              className="inline-flex items-center gap-1.5 bg-card hover:bg-subtle border border-line text-ink text-xs font-bold px-3 py-2 rounded-xl transition"
            >
              <CalendarClock className="w-3.5 h-3.5 text-emerald-500" />
              Entradas mensais
            </button>
          </div>
        </div>

        {/* Seletor de Escopo: Só este mês vs Padrão para os próximos meses */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 rounded-2xl bg-subtle border border-line">
          <button
            type="button"
            onClick={() => {
              playTap();
              setSaveScope('month_only');
            }}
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
            onClick={() => {
              playTap();
              setSaveScope('set_default');
            }}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
              saveScope === 'set_default'
                ? 'bg-accent text-accent-fg shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Salvar como meu padrão para os próximos meses
          </button>
        </div>

        {/* Seletor: Valores fixos (R$) vs Percentual das entradas (%) */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-ink-secondary">
              Como você prefere definir seus limites?
            </span>
            <InfoTip
              title="Reais fixos (R$) ou Percentual (%)"
              text="Em R$, seus limites ficam fixos. Em %, eles se ajustam automaticamente se você ganhar mais ou menos no mês."
            />
          </div>
          <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-subtle border border-line">
            <button
              type="button"
              onClick={() => {
                playTap();
                handleSwitchBudgetMode('fixed');
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
                !isPercentMode
                  ? 'bg-card text-ink border border-line shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <DollarSign className="w-3.5 h-3.5 text-accent-soft-ink" />
              Valores fixos (R$)
            </button>

            <button
              type="button"
              onClick={() => {
                playTap();
                handleSwitchBudgetMode('percent');
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
                isPercentMode
                  ? 'bg-card text-ink border border-line shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Percent className="w-3.5 h-3.5 text-accent-soft-ink" />
              Percentual das entradas (%)
            </button>
          </div>
        </div>

        {/* Meta de Investimento */}
        <div className="p-4 rounded-2xl bg-elevated border border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <PiggyBank className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-ink">Meta mensal para guardar / investir</p>
              <p className="text-xs text-ink-muted">
                {isPercentMode
                  ? `${plan.investmentGoal || 0}% = ${formatCurrency(
                      effectiveReaisPlan.investmentGoal,
                      privacyMode
                    )} neste mês`
                  : 'Valor reservado antes do saldo disponível para gastar'}
              </p>
            </div>
          </div>

          <div className="sm:w-44">
            {isPercentMode ? (
              <PercentNumberInput
                id="plan-inv-goal"
                value={plan.investmentGoal || 0}
                onChange={(investmentGoal) =>
                  applyPlanUpdate({ ...plan, budgetMode, investmentGoal })
                }
              />
            ) : (
              <CurrencyInput
                id="plan-inv-goal"
                value={plan.investmentGoal || 0}
                onChange={(investmentGoal) =>
                  applyPlanUpdate({ ...plan, budgetMode, investmentGoal })
                }
              />
            )}
          </div>
        </div>

        {/* Limite mensal por área */}
        <div className="space-y-3 pt-2 border-t border-line-subtle">
          <h3 className="text-sm font-extrabold text-ink">Limite mensal por área</h3>
          {CATEGORIES.map((cat) => {
            const rawVal = plan.limits[cat.key] || 0;
            const resolvedReais = effectiveReaisPlan.limits[cat.key] || 0;
            return (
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
                    <p className="text-xs text-ink-muted">
                      {isPercentMode
                        ? `${rawVal}% = ${formatCurrency(resolvedReais, privacyMode)} neste mês`
                        : cat.description}
                    </p>
                  </div>
                </div>

                <div className="sm:w-44">
                  {isPercentMode ? (
                    <PercentNumberInput
                      value={rawVal}
                      onChange={(val) => handleLimitChange(cat.key, val)}
                    />
                  ) : (
                    <CurrencyInput
                      value={rawVal}
                      onChange={(val) => handleLimitChange(cat.key, val)}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Validador Visual Inteligente (R$ ou %) */}
        <div
          className={`rounded-2xl p-4 border space-y-2.5 transition ${
            exceedsBudget
              ? 'bg-rose-500/10 border-rose-500/30'
              : 'bg-emerald-500/10 border-emerald-500/30'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold">
            <span className={exceedsBudget ? 'text-rose-500' : 'text-emerald-500'}>
              {isPercentMode
                ? `Soma dos percentuais: ${totalConfiguredRaw}% (${formatCurrency(
                    totalEffectiveReais,
                    privacyMode
                  )})`
                : `Limites + Meta: ${formatCurrency(totalEffectiveReais, privacyMode)}`}
            </span>
            <span className="text-ink-secondary">
              Entradas de {monthLabel}: {formatCurrency(monthIncomeTotal, privacyMode)}
            </span>
          </div>

          <GpuProgressBar
            percentage={exceedsBudget ? 100 : progressBarPct}
            heightClassName="h-3"
            barClassName={exceedsBudget ? 'bg-rose-500' : 'bg-emerald-500'}
          />

          <div className="flex items-start gap-2 pt-0.5">
            {isPercentMode ? (
              exceedsBudget ? (
                <>
                  <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm font-semibold text-ink">
                    A soma passou <strong className="text-rose-500">{Math.abs(differencePct)}%</strong>{' '}
                    de 100%. Reduza um pouco algum percentual acima para fechar em até 100%!
                  </p>
                </>
              ) : differencePct > 0 ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm font-semibold text-ink">
                    Ótimo! Seu plano usa <strong>{totalConfiguredRaw}%</strong> das entradas e deixa{' '}
                    <strong className="text-emerald-500">{differencePct}%</strong> (
                    {formatCurrency(Math.max(0, differenceReais), privacyMode)}) de folga.
                  </p>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm font-semibold text-ink">
                    Perfeito! Você distribuiu exatamente 100% das entradas do mês.
                  </p>
                </>
              )
            ) : exceedsBudget ? (
              <>
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm font-semibold text-ink">
                  Seus limites + meta passam{' '}
                  <strong className="text-rose-500">
                    {formatCurrency(Math.abs(differenceReais), privacyMode)}
                  </strong>{' '}
                  das entradas de {monthLabel}. Reduza um pouco algum valor ou lance novas entradas!
                </p>
              </>
            ) : monthIncomeTotal <= 0 ? (
              <p className="text-xs sm:text-sm font-medium text-ink-muted">
                Lance suas entradas de {monthLabel} para conferir se a soma dos limites cabe no mês.
              </p>
            ) : differenceReais > 0 ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm font-semibold text-ink">
                  Ótimo! Seu plano cabe nas entradas de {monthLabel} e ainda sobram{' '}
                  <strong className="text-emerald-500">
                    {formatCurrency(differenceReais, privacyMode)}
                  </strong>{' '}
                  livres.
                </p>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm font-semibold text-ink">
                  Perfeito! Você planejou exatamente 100% das entradas de {monthLabel}.
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Seção: O que se repete todo mês */}
      <RecurringBillsSection
        recurringExpenses={recurringExpenses}
        privacyMode={privacyMode}
        onAddRecurring={onAddRecurring}
        onUpdateRecurring={onUpdateRecurring}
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
          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-extrabold text-ink leading-snug">
                Regras de Importação (Aprendidas e Ignoradas)
              </h2>
              <p className="text-xs text-ink-muted leading-snug mt-0.5">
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

      {/* Cópia de Segurança e Limpeza */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-extrabold text-ink">Cópia de segurança e limpeza</h2>
          <p className="text-xs text-ink-muted">
            Baixe uma cópia completa dos seus lançamentos, metas e comprovantes anexados para
            guardar com segurança ou restaurar em outro aparelho.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={async () => {
              await onExportBackup();
              onNotify('Cópia de segurança salva com sucesso!');
            }}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl border border-line bg-subtle hover:opacity-90 text-sm font-bold text-ink transition"
          >
            <Download className="w-4 h-4 text-accent-soft-ink" />
            Baixar cópia de segurança
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl border border-line bg-subtle hover:opacity-90 text-sm font-bold text-ink transition"
          >
            <Upload className="w-4 h-4 text-accent-soft-ink" />
            Restaurar cópia salva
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
                Isso apaga todos os gastos, entradas, contas recorrentes e aportes para você
                começar limpo. Confirmar?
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
