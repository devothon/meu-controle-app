import { useEffect, useState } from 'react';
import { CategoryKey } from '../../types';
import { MonthForecastStatus } from '../../utils/financialInsights';
import { formatCurrency } from '../../utils/format';
import { playTap } from '../../utils/soundEngine';
import { MaxMood } from './maxAnimations';

export type { MaxMood } from './maxAnimations';

const MAX_ENABLED_STORAGE_KEY = 'meu-controle-max-enabled';
const MAX_ENABLED_EVENT = 'meu-controle-max-change';

export function isMaxEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(MAX_ENABLED_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== '0' && raw !== 'false';
  } catch {
    return true;
  }
}

export function setMaxEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MAX_ENABLED_STORAGE_KEY, enabled ? '1' : '0');
    window.dispatchEvent(new CustomEvent(MAX_ENABLED_EVENT, { detail: enabled }));
  } catch {
    // ignora indisponibilidade de storage
  }
  playTap();
}

export function useMaxEnabled(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabledState] = useState<boolean>(() => isMaxEnabled());

  useEffect(() => {
    const onCustomChange = (ev: Event) => {
      const custom = ev as CustomEvent<boolean>;
      if (typeof custom.detail === 'boolean') {
        setEnabledState(custom.detail);
      } else {
        setEnabledState(isMaxEnabled());
      }
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === MAX_ENABLED_STORAGE_KEY) {
        setEnabledState(isMaxEnabled());
      }
    };

    window.addEventListener(MAX_ENABLED_EVENT, onCustomChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(MAX_ENABLED_EVENT, onCustomChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = (next: boolean) => {
    setEnabledState(next);
    setMaxEnabled(next);
  };

  return [enabled, update];
}

export type MaxActionType =
  | 'bills'
  | 'import'
  | 'income'
  | 'invest'
  | 'adjust'
  | 'new_expense';

export interface MaxCategorySnapshot {
  key: CategoryKey;
  label: string;
  spent: number;
  limit: number;
}

export interface MaxRacePoint {
  emoji: string;
  title: string;
  detail: string;
}

export interface MaxBrainInput {
  disponivel: number;
  orcamentoDiario: number;
  isCurrentMonth: boolean;
  isPastMonth?: boolean;
  contasPendentesCount: number;
  contasPendentesTotal: number;
  contasVencendoEmBreveCount: number;
  overdueOrDueTodayCount?: number;
  paidExpensesCount: number;
  categorias: MaxCategorySnapshot[];
  metaInvestimento: number;
  investidoNoMes: number;
  comparativoMesAnteriorPct: number | null;
  privacyMode: boolean;
  temEntradas: boolean;
  isCelebratingLive?: boolean;
  isThinking?: boolean;
  nextDueSoonSubscription?: {
    description: string;
    daysUntilDue: number;
    isOverdue?: boolean;
  } | null;
  forecast?: {
    status: MonthForecastStatus;
    projectedEndBalance: number;
    suggestedDailyTrim: number;
  } | null;
}

export interface MaxBrainOutput {
  mood: MaxMood;
  headline: string;
  action: {
    label: string;
    actionType: MaxActionType;
  };
  racePoints: [MaxRacePoint, MaxRacePoint, MaxRacePoint];
}

/**
 * Motor puro de contexto do Max (Piloto & Guia).
 * Avalia os dados reais do mês e devolve humor, frase amigável, CTA e resumo da corrida.
 */
export function evaluateMaxBrain(input: MaxBrainInput): MaxBrainOutput {
  const {
    disponivel,
    orcamentoDiario,
    isCurrentMonth,
    isPastMonth = false,
    contasPendentesCount,
    contasPendentesTotal,
    contasVencendoEmBreveCount,
    overdueOrDueTodayCount = 0,
    paidExpensesCount,
    categorias,
    metaInvestimento,
    investidoNoMes,
    comparativoMesAnteriorPct,
    privacyMode,
    temEntradas,
    isCelebratingLive = false,
    isThinking = false,
    nextDueSoonSubscription = null,
    forecast = null,
  } = input;

  // Resumo da Corrida do Mês (3 bullets sempre respeitando privacyMode)
  const fuelDetail = !temEntradas
    ? 'Ainda sem entradas neste mês'
    : disponivel >= 0
      ? isCurrentMonth && orcamentoDiario > 0
        ? `${formatCurrency(disponivel, privacyMode)} livres (${formatCurrency(
            orcamentoDiario,
            privacyMode
          )}/dia)`
        : `${formatCurrency(disponivel, privacyMode)} livres neste mês`
      : `Passou ${formatCurrency(Math.abs(disponivel), privacyMode)} do previsto`;

  const boxDetail =
    contasPendentesCount === 0
      ? paidExpensesCount > 0
        ? 'Nenhuma conta pendente — tudo quitado!'
        : 'Nenhuma conta pendente no mês'
      : `${contasPendentesCount} ${
          contasPendentesCount === 1 ? 'conta a pagar' : 'contas a pagar'
        } (${formatCurrency(contasPendentesTotal, privacyMode)})`;

  const invPct =
    metaInvestimento > 0
      ? Math.round((investidoNoMes / metaInvestimento) * 100)
      : investidoNoMes > 0
        ? 100
        : 0;
  const podiumDetail =
    metaInvestimento > 0
      ? `${formatCurrency(investidoNoMes, privacyMode)} de ${formatCurrency(
          metaInvestimento,
          privacyMode
        )} (${invPct}%)`
      : investidoNoMes > 0
        ? `${formatCurrency(investidoNoMes, privacyMode)} guardados no mês`
        : 'Defina uma meta mensal em Ajustes';

  const racePoints: [MaxRacePoint, MaxRacePoint, MaxRacePoint] = [
    { emoji: '🏁', title: 'Combustível', detail: fuelDetail },
    { emoji: '🛠️', title: 'No Box', detail: boxDetail },
    { emoji: '🏆', title: 'Rumo ao Pódio', detail: podiumDetail },
  ];

  // 1. Modo Privacidade tem prioridade máxima (viseira fechada!)
  if (privacyMode) {
    return {
      mood: 'privacy',
      headline: 'Viseira fechada! Seus valores estão protegidos no box.',
      action: !temEntradas
        ? { label: 'Cadastrar entrada', actionType: 'income' }
        : contasPendentesCount > 0
          ? { label: 'Ver contas a pagar', actionType: 'bills' }
          : { label: 'Novo lançamento', actionType: 'new_expense' },
      racePoints,
    };
  }

  // 1.5 Estado pensando (carregando telemetria / leitura de extrato)
  if (isThinking) {
    return {
      mood: 'thinking',
      headline: 'Telemetria rodando... estou analisando os números da sua volta!',
      action: { label: 'Importar extrato', actionType: 'import' },
      racePoints,
    };
  }

  const goalReached = metaInvestimento > 0 && investidoNoMes >= metaInvestimento;
  const allBillsClearedWithSurplus =
    temEntradas && paidExpensesCount > 0 && contasPendentesCount === 0 && disponivel >= 0;

  const overBudgetCategory = categorias
    .filter((c) => c.limit > 0 && c.spent > c.limit)
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)[0];

  // 2. Celebração ao vivo ou conquista do mês (Meta batida sem estourar limites)
  if (isCelebratingLive || (goalReached && disponivel >= 0 && !overBudgetCategory)) {
    return {
      mood: 'celebrating',
      headline: goalReached
        ? 'PÓDIO! Meta de investimento batida — seu dinheiro já está rendendo no CDI.'
        : 'Bandeira quadriculada! Todas as contas a pagar deste mês foram quitadas.',
      action: { label: 'Ver investimentos', actionType: 'invest' },
      racePoints,
    };
  }

  // 3. Pitstop: sem entradas no mês
  if (!temEntradas) {
    return {
      mood: 'pitstop',
      headline: 'Carro parado no grid! Bora cadastrar seu salário ou entrada deste mês?',
      action: { label: 'Cadastrar entrada', actionType: 'income' },
      racePoints,
    };
  }

  // 4. Frustrated (construtivo): orçamento ou teto de categoria > 100%, ou meta de mês fechado não atingida
  if (disponivel < 0) {
    return {
      mood: 'frustrated',
      headline: 'Essa volta escapou da meta, mas já dá pra ajustar o setup.',
      action: { label: 'Ajustar limites', actionType: 'adjust' },
      racePoints,
    };
  }

  if (overBudgetCategory) {
    const pct = Math.round((overBudgetCategory.spent / overBudgetCategory.limit) * 100);
    return {
      mood: 'frustrated',
      headline: `Essa volta escapou da meta em ${overBudgetCategory.label} (${pct}%), mas já dá pra ajustar o setup.`,
      action: { label: 'Ajustar limites', actionType: 'adjust' },
      racePoints,
    };
  }

  if (isPastMonth && metaInvestimento > 0 && investidoNoMes < metaInvestimento) {
    return {
      mood: 'frustrated',
      headline:
        'A meta de investimento escapou nessa volta fechada, mas já dá pra ajustar o setup do mês atual.',
      action: { label: 'Ver investimentos', actionType: 'invest' },
      racePoints,
    };
  }

  // 5. Alert: conta/assinatura vencendo hoje ou em atraso
  if (
    nextDueSoonSubscription &&
    (nextDueSoonSubscription.isOverdue || nextDueSoonSubscription.daysUntilDue <= 0)
  ) {
    const { description, isOverdue, daysUntilDue } = nextDueSoonSubscription;
    return {
      mood: 'alert',
      headline:
        isOverdue || daysUntilDue < 0
          ? `Bandeira amarela: ${description} passou do vencimento — bora dar baixa no box?`
          : `Atenção no rádio: ${description} vence hoje — vale quitar no box!`,
      action: { label: 'Ver contas a pagar', actionType: 'bills' },
      racePoints,
    };
  }

  if (overdueOrDueTodayCount > 0) {
    return {
      mood: 'alert',
      headline:
        overdueOrDueTodayCount === 1
          ? 'Atenção no rádio: você tem 1 conta vencendo hoje ou em atraso no box.'
          : `Atenção no rádio: você tem ${overdueOrDueTodayCount} contas vencendo hoje ou em atraso no box.`,
      action: { label: 'Ver contas a pagar', actionType: 'bills' },
      racePoints,
    };
  }

  // 6. Pitstop: contas vencendo em até 3 dias
  if (nextDueSoonSubscription) {
    const { description, daysUntilDue } = nextDueSoonSubscription;
    const soonHeadline =
      daysUntilDue === 1
        ? `Passadinha no box: ${description} vence amanhã (1 dia).`
        : `Passadinha no box: ${description} vence em ${daysUntilDue} dias.`;
    return {
      mood: 'pitstop',
      headline: soonHeadline,
      action: { label: 'Ver contas a pagar', actionType: 'bills' },
      racePoints,
    };
  }

  if (contasVencendoEmBreveCount > 0) {
    return {
      mood: 'pitstop',
      headline:
        contasVencendoEmBreveCount === 1
          ? 'Passadinha no box: você tem 1 conta vencendo nos próximos dias.'
          : `Passadinha no box: você tem ${contasVencendoEmBreveCount} contas vencendo em breve.`,
      action: { label: 'Ver contas a pagar', actionType: 'bills' },
      racePoints,
    };
  }

  // 7. Pitstop: alguma categoria entre 80% e 100% do limite
  const hotCategory = categorias
    .filter((c) => c.limit > 0 && c.spent / c.limit >= 0.8 && c.spent <= c.limit)
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)[0];

  if (hotCategory) {
    const pct = Math.round((hotCategory.spent / hotCategory.limit) * 100);
    return {
      mood: 'pitstop',
      headline: `Olho na curva: ${hotCategory.label} chegou em ${pct}%. Dá para segurar o pé até o fim do mês.`,
      action: { label: 'Revisar limites', actionType: 'adjust' },
      racePoints,
    };
  }

  // 7b. Pitstop leve: ritmo diário projetando fechamento no vermelho
  if (
    isCurrentMonth &&
    forecast?.status === 'over_pace' &&
    forecast.suggestedDailyTrim > 0
  ) {
    return {
      mood: 'pitstop',
      headline: `Ajuste fino na pista: segurar ${formatCurrency(
        forecast.suggestedDailyTrim,
        privacyMode
      )}/dia nos gastos livres ajuda a fechar o mês no azul.`,
      action: { label: 'Novo lançamento', actionType: 'new_expense' },
      racePoints,
    };
  }

  // 8. Pitstop: contas pendentes no mês
  if (contasPendentesCount > 0) {
    return {
      mood: 'pitstop',
      headline:
        contasPendentesCount === 1
          ? 'Passadinha no box: você tem 1 conta a pagar neste mês.'
          : `Passadinha no box: você tem ${contasPendentesCount} contas a pagar neste mês.`,
      action: { label: 'Ver contas a pagar', actionType: 'bills' },
      racePoints,
    };
  }

  // 8b. Focused: margem curta até o fim do mês
  if (isCurrentMonth && forecast?.status === 'tight') {
    return {
      mood: 'focused',
      headline:
        'Foco no traçado! Você fecha o mês no azul, mas com margem curta — olho no ritmo diário.',
      action: { label: 'Novo lançamento', actionType: 'new_expense' },
      racePoints,
    };
  }

  // 8. Celebração suave se todas as contas pagas no mês e sem pendências (com lançamentos)
  if (allBillsClearedWithSurplus && investidoNoMes > 0) {
    return {
      mood: 'calm',
      headline:
        comparativoMesAnteriorPct !== null && comparativoMesAnteriorPct < 0
          ? `Volta rápida! Você gastou ${Math.abs(
              comparativoMesAnteriorPct
            )}% a menos que até este dia no mês passado.`
          : isCurrentMonth && orcamentoDiario > 0
            ? `Ritmo de campeão! Você tem ${formatCurrency(
                orcamentoDiario,
                privacyMode
              )} por dia até o fim do mês.`
            : `Pista livre! Tudo quitado e ${formatCurrency(disponivel, privacyMode)} disponíveis.`,
      action: { label: 'Simular investimento', actionType: 'invest' },
      racePoints,
    };
  }

  // 9. Calm padrão (ritmo melhor ou orçamento diário)
  if (comparativoMesAnteriorPct !== null && comparativoMesAnteriorPct < 0) {
    return {
      mood: 'calm',
      headline: `Volta rápida! Você gastou ${Math.abs(
        comparativoMesAnteriorPct
      )}% a menos que até este dia no mês passado.`,
      action: { label: 'Simular investimento', actionType: 'invest' },
      racePoints,
    };
  }

  if (isCurrentMonth && forecast?.status === 'on_track' && forecast.projectedEndBalance > 0) {
    return {
      mood: 'calm',
      headline: `Ritmo de campeão! Mantendo essa média, você fecha o mês com +${formatCurrency(
        forecast.projectedEndBalance,
        privacyMode
      )} livres.`,
      action: { label: 'Simular investimento', actionType: 'invest' },
      racePoints,
    };
  }

  if (isCurrentMonth && orcamentoDiario > 0) {
    return {
      mood: 'calm',
      headline: `Ritmo de campeão! Você tem ${formatCurrency(
        orcamentoDiario,
        privacyMode
      )} por dia até o fim do mês.`,
      action: { label: 'Importar extrato', actionType: 'import' },
      racePoints,
    };
  }

  return {
    mood: 'hero',
    headline: `Pista livre! Você tem ${formatCurrency(
      disponivel,
      privacyMode
    )} disponíveis neste mês.`,
    action: { label: 'Novo lançamento', actionType: 'new_expense' },
    racePoints,
  };
}
