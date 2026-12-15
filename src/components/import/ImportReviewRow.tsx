import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CheckSquare,
  EyeOff,
  Link2,
  Link2Off,
  Sparkles,
  Square,
} from 'lucide-react';
import { CATEGORIES, PAYMENT_METHODS } from '../../data/initialData';
import { ParsedStatementItem } from '../../services/statementParser';
import { CategoryKey, ConfidenceLevel, PaymentMethod } from '../../types';
import { formatCurrency, formatDateBR } from '../../utils/format';
import { CategoryIcon } from '../CategoryIcon';

interface ImportReviewRowProps {
  item: ParsedStatementItem;
  isFromIgnoredList?: boolean;
  privacyMode?: boolean;
  onToggleSelect: (tempId: string) => void;
  onToggleReconcile?: (tempId: string) => void;
  onChangeDescription: (tempId: string, description: string) => void;
  onChangeCategory: (item: ParsedStatementItem, category: CategoryKey) => void;
  onChangePaymentMethod: (tempId: string, method: PaymentMethod) => void;
  onIgnoreAlways: (item: ParsedStatementItem) => void;
}

function formatHumanIgnoreReason(reason?: string): string {
  if (!reason) {
    return 'Ignorado: movimentação interna — não conta como gasto';
  }
  const lower = reason.toLowerCase();
  if (lower.includes('regra ignorada') || lower.includes('ignorado sempre')) {
    return 'Ignorado por regra sua';
  }
  if (
    lower.includes('aplicação') ||
    lower.includes('resgate') ||
    lower.includes('investimento') ||
    lower.includes('rendimento')
  ) {
    return 'Ignorado: aplicação/resgate interno — não conta como gasto';
  }
  if (lower.includes('saldo')) {
    return 'Ignorado: linha de saldo do banco — não é um gasto';
  }
  if (lower.includes('transferência')) {
    return 'Ignorado: transferência entre contas próprias — não conta como gasto';
  }
  if (lower.includes('estorno')) {
    return 'Ignorado: estorno ou devolução — não conta como gasto';
  }
  if (lower.includes('depósito') || lower.includes('iof')) {
    return 'Ignorado: depósito ou ajuste bancário — não conta como gasto';
  }
  return 'Ignorado: movimentação interna — não conta como gasto';
}

function ConfidenceBadge({ confidence }: { confidence: ConfidenceLevel }) {
  if (confidence === 'low') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-amber-500/15 text-amber-500 border border-amber-500/30 px-2 py-0.5 rounded-full">
        <AlertTriangle className="w-3 h-3" />
        Revisar
      </span>
    );
  }
  if (confidence === 'learned') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 px-2 py-0.5 rounded-full">
        <Sparkles className="w-3 h-3" />
        Aprendido
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-subtle text-ink-muted px-2 py-0.5 rounded-full">
      <Check className="w-3 h-3" />
      Automático
    </span>
  );
}

export function ImportReviewRow({
  item,
  isFromIgnoredList = false,
  privacyMode = false,
  onToggleSelect,
  onToggleReconcile,
  onChangeDescription,
  onChangeCategory,
  onChangePaymentMethod,
  onIgnoreAlways,
}: ImportReviewRowProps) {
  const matched = item.matchedPendingExpense;
  const isReconciling = Boolean(matched && item.reconcileEnabled);

  return (
    <div
      className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
        item.selected
          ? isReconciling
            ? 'bg-card border-emerald-500/45 shadow-sm'
            : item.confidence === 'low' && !isFromIgnoredList
              ? 'bg-card border-amber-500/40 shadow-sm'
              : 'bg-card border-line shadow-sm'
          : 'bg-subtle/40 border-line-subtle opacity-70'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onToggleSelect(item.tempId)}
            className="inline-flex items-center gap-2 text-xs font-bold text-ink-secondary"
          >
            {item.selected ? (
              <CheckSquare className="w-4 h-4 text-accent-soft-ink shrink-0" />
            ) : (
              <Square className="w-4 h-4 text-ink-muted shrink-0" />
            )}
            <span>{formatDateBR(item.date)}</span>
          </button>

          {!isFromIgnoredList ? (
            isReconciling ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                <CheckCircle2 className="w-3 h-3" />
                Conciliado
              </span>
            ) : (
              <ConfidenceBadge confidence={item.confidence} />
            )
          ) : (
            <span className="text-[11px] font-semibold bg-subtle text-ink-muted px-2.5 py-0.5 rounded-full">
              {formatHumanIgnoreReason(item.ignoreReason)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!isFromIgnoredList && (
            <button
              type="button"
              onClick={() => onIgnoreAlways(item)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-muted hover:text-rose-500 px-2 py-1 rounded-lg hover:bg-rose-500/10 transition"
              title={`Ignorar sempre "${item.merchantKey}" nas próximas importações`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ignorar sempre</span>
            </button>
          )}

          <span className="text-sm sm:text-base font-extrabold text-ink">
            {formatCurrency(item.amount, privacyMode)}
          </span>
        </div>
      </div>

      {/* Selo visual alternável de Conciliação Automática com Conta A Pagar */}
      {matched && !isFromIgnoredList && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs border transition ${
            isReconciling
              ? 'bg-emerald-500/10 border-emerald-500/30 text-ink'
              : 'bg-subtle border-line text-ink-muted'
          }`}
        >
          <span className="flex items-center gap-1.5 font-semibold">
            {isReconciling ? (
              <>
                <Link2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>
                  Quita sua conta pendente: <strong>{matched.description}</strong> (
                  {matched.isEstimated ? '~' : ''}
                  {formatCurrency(matched.currentAmount, privacyMode)} →{' '}
                  <strong className="text-emerald-500">
                    {formatCurrency(item.amount, privacyMode)}
                  </strong>
                  ) — não cria gasto duplicado
                </span>
              </>
            ) : (
              <>
                <Link2Off className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Importar como gasto novo (sem quitar <strong>{matched.description}</strong>)
                </span>
              </>
            )}
          </span>

          {onToggleReconcile && (
            <button
              type="button"
              onClick={() => onToggleReconcile(item.tempId)}
              className="text-[11px] font-extrabold text-accent-soft-ink hover:underline shrink-0"
            >
              {isReconciling ? 'Importar separado' : 'Quitar conta pendente'}
            </button>
          )}
        </div>
      )}

      {!isReconciling && (
        <input
          type="text"
          value={item.description}
          onChange={(e) => onChangeDescription(item.tempId, e.target.value)}
          className="w-full rounded-xl bg-subtle border border-line px-3 py-2 text-base font-semibold text-ink focus:outline-none focus:border-accent focus:bg-card transition"
          aria-label="Descrição do lançamento"
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        {!isReconciling ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => {
              const active = item.category === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => onChangeCategory(item, cat.key)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold border transition ${
                    active
                      ? 'border-accent bg-accent-soft text-accent-soft-ink'
                      : 'border-line bg-subtle text-ink-muted hover:text-ink'
                  }`}
                >
                  <CategoryIcon category={cat.key} className="w-3.5 h-3.5" />
                  {cat.shortLabel}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="text-[11px] text-ink-muted font-medium">
            Original no extrato: {item.rawDescription}
          </span>
        )}

        <select
          value={item.paymentMethod}
          onChange={(e) =>
            onChangePaymentMethod(item.tempId, e.target.value as PaymentMethod)
          }
          aria-label="Forma de pagamento"
          className="rounded-xl bg-subtle border border-line px-2.5 py-1 text-base sm:text-xs font-bold text-ink focus:outline-none focus:border-accent"
        >
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
