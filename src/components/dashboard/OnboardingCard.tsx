import { CheckCircle2, FileUp, Plus, SlidersHorizontal, Sparkles } from 'lucide-react';

interface OnboardingCardProps {
  hasIncome: boolean;
  hasExpense: boolean;
  hasConfiguredLimits: boolean;
  onOpenNewIncome: () => void;
  onOpenNewExpense: () => void;
  onOpenImportStatement: () => void;
  onGoToAjustes: () => void;
  onDismiss: () => void;
}

export function OnboardingCard({
  hasIncome,
  hasExpense,
  hasConfiguredLimits,
  onOpenNewIncome,
  onOpenNewExpense,
  onOpenImportStatement,
  onGoToAjustes,
  onDismiss,
}: OnboardingCardProps) {
  const completedCount =
    (hasIncome ? 1 : 0) + (hasExpense ? 1 : 0) + (hasConfiguredLimits ? 1 : 0);

  return (
    <section className="bg-card rounded-3xl p-4 sm:p-5 border border-line shadow-sm space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-ink leading-tight">
              Primeiros passos para organizar seu mês
            </h2>
            <p className="text-xs text-ink-muted">
              {completedCount} de 3 passos concluídos
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-bold text-ink-muted hover:text-ink px-2.5 py-1.5 rounded-xl hover:bg-subtle transition"
        >
          Já sei usar, ocultar
        </button>
      </div>

      <div className="space-y-2.5">
        {/* Passo 1 */}
        <div
          className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
            hasIncome
              ? 'bg-emerald-500/[0.06] border-emerald-500/25'
              : 'bg-elevated border-line-subtle'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {hasIncome ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <span className="w-5 h-5 rounded-full bg-accent text-accent-fg text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
            )}
            <div className="min-w-0">
              <p
                className={`text-xs sm:text-sm font-bold ${
                  hasIncome ? 'text-ink-muted line-through' : 'text-ink'
                }`}
              >
                Cadastrar sua primeira entrada
              </p>
              <p className="text-xs text-ink-muted">
                Ex.: seu salário ou valor que entrou neste mês
              </p>
            </div>
          </div>

          {!hasIncome && (
            <button
              type="button"
              onClick={onOpenNewIncome}
              className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Cadastrar entrada
            </button>
          )}
        </div>

        {/* Passo 2 */}
        <div
          className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
            hasExpense
              ? 'bg-emerald-500/[0.06] border-emerald-500/25'
              : 'bg-elevated border-line-subtle'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {hasExpense ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <span className="w-5 h-5 rounded-full bg-accent text-accent-fg text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
            )}
            <div className="min-w-0">
              <p
                className={`text-xs sm:text-sm font-bold ${
                  hasExpense ? 'text-ink-muted line-through' : 'text-ink'
                }`}
              >
                Lançar um gasto ou importar seu extrato
              </p>
              <p className="text-xs text-ink-muted">
                Anote uma compra rápida ou traga o arquivo do banco
              </p>
            </div>
          </div>

          {!hasExpense && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenNewExpense}
                className="inline-flex items-center justify-center gap-1.5 bg-accent hover:bg-accent-hover text-accent-fg text-xs font-bold px-3 py-2 rounded-xl transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Novo lançamento
              </button>
              <button
                type="button"
                onClick={onOpenImportStatement}
                className="inline-flex items-center justify-center gap-1.5 bg-card hover:bg-subtle border border-line text-ink text-xs font-bold px-3 py-2 rounded-xl transition"
              >
                <FileUp className="w-3.5 h-3.5" />
                Importar extrato
              </button>
            </div>
          )}
        </div>

        {/* Passo 3 */}
        <div
          className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
            hasConfiguredLimits
              ? 'bg-emerald-500/[0.06] border-emerald-500/25'
              : 'bg-elevated border-line-subtle'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {hasConfiguredLimits ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <span className="w-5 h-5 rounded-full bg-subtle border border-line text-ink-secondary text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
            )}
            <div className="min-w-0">
              <p
                className={`text-xs sm:text-sm font-bold ${
                  hasConfiguredLimits ? 'text-ink-muted line-through' : 'text-ink'
                }`}
              >
                Definir seus limites do mês (opcional)
              </p>
              <p className="text-xs text-ink-muted">
                Escolha quanto quer reservar para contas, rotina, lazer e investimentos
              </p>
            </div>
          </div>

          {!hasConfiguredLimits && (
            <button
              type="button"
              onClick={onGoToAjustes}
              className="inline-flex items-center justify-center gap-1.5 bg-card hover:bg-subtle border border-line text-ink text-xs font-bold px-3.5 py-2 rounded-xl transition shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Definir limites
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
