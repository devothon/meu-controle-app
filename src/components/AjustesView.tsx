import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  EyeOff,
  Palette,
  PiggyBank,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { CATEGORIES, CATEGORY_MAP, THEMES } from '../data/initialData';
import { CategoryKey, CategoryRulesMap, MonthPlan, ThemeKey } from '../types';
import { formatCurrency } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';
import { CurrencyInput } from './CurrencyInput';

interface AjustesViewProps {
  theme: ThemeKey;
  onChangeTheme: (theme: ThemeKey) => void;
  plan: MonthPlan;
  onUpdatePlan: (plan: MonthPlan) => void;
  categoryRules: CategoryRulesMap;
  ignoredRules: string[];
  onRemoveCategoryRule: (key: string) => void;
  onRemoveIgnoredRule: (key: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<{ ok: boolean; message: string }>;
  onResetAll: () => void;
  onNotify: (msg: string) => void;
}

export function AjustesView({
  theme,
  onChangeTheme,
  plan,
  onUpdatePlan,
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
  const [confirmReset, setConfirmReset] = useState(false);
  const [showRulesSection, setShowRulesSection] = useState(false);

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

  const handleLimitChange = (cat: CategoryKey, value: number) => {
    onUpdatePlan({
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
            Deixe o app com a sua cara e combine os limites do seu mês
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-bold text-accent-soft-ink bg-accent-soft border border-line px-3 py-1 rounded-full shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Salvo na hora
        </span>
      </div>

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
                        ? 'linear-gradient(135deg, #09090B 50%, #FAFAFA 50%)'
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

      {/* Renda e Meta Mensal de Investimento */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
        <h2 className="text-base font-extrabold text-ink">Sua renda e quanto quer guardar</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="plan-salary"
              className="flex items-center gap-1.5 text-xs font-bold text-ink-secondary mb-1.5"
            >
              <Wallet className="w-4 h-4 text-accent-soft-ink" />
              Salário líquido do mês
            </label>
            <CurrencyInput
              id="plan-salary"
              value={plan.salary}
              onChange={(salary) => onUpdatePlan({ ...plan, salary })}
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
              onChange={(investmentGoal) => onUpdatePlan({ ...plan, investmentGoal })}
            />
          </div>
        </div>
      </section>

      {/* Limites por Categoria + Validador Visual */}
      <section className="bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-extrabold text-ink">Limite mensal por área</h2>
          <p className="text-xs text-ink-muted">
            Quanto você quer deixar separado para gastar em cada parte
          </p>
        </div>

        <div className="space-y-3">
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

        <div
          className={`rounded-2xl p-4 border space-y-2.5 transition ${
            exceedsSalary
              ? 'bg-rose-500/10 border-rose-500/30'
              : 'bg-emerald-500/10 border-emerald-500/30'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold">
            <span className={exceedsSalary ? 'text-rose-500' : 'text-emerald-500'}>
              Limites + Meta: {formatCurrency(totalPlanned)}
            </span>
            <span className="text-ink-secondary">Salário: {formatCurrency(plan.salary)}</span>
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
                  Seus limites + meta de reserva passam{' '}
                  <strong className="text-rose-500">
                    {formatCurrency(Math.abs(difference))}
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
                  <strong className="text-emerald-500">{formatCurrency(difference)}</strong> livres.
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

      {/* Seção recolhível: Regras de Importação (Aprendidas e Ignoradas) */}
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
            {/* Regras de Categorias Aprendidas */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                Categorias aprendidas ({learnedRuleEntries.length})
              </h3>

              {learnedRuleEntries.length === 0 ? (
                <p className="text-xs text-ink-muted bg-subtle/60 rounded-2xl p-3.5">
                  Nenhuma regra personalizada ainda. Quando você ajustar a categoria de um item ao
                  importar um extrato, ela aparecerá aqui automaticamente.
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
                        title="Excluir regra"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Termos Ignorados Sempre */}
            <div className="space-y-2.5 pt-2 border-t border-line-subtle">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                <EyeOff className="w-3.5 h-3.5 text-amber-500" />
                Termos marcados como &ldquo;Ignorar sempre&rdquo; ({sortedIgnored.length})
              </h3>

              {sortedIgnored.length === 0 ? (
                <p className="text-xs text-ink-muted bg-subtle/60 rounded-2xl p-3.5">
                  Nenhum termo personalizado ignorado. Aplicações em CDB, resgates e linhas de saldo
                  já são ignorados nativamente pelo aplicativo.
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
                        title="Parar de ignorar"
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
            Seus gastos, comprovantes, investimentos e regras ficam salvos neste aparelho
            (IndexedDB).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              onExportBackup();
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
                Isso apaga todos os gastos e aportes registrados para você começar limpo. Confirmar?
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
