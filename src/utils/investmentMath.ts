import { Investment, RatesData, YieldType } from '../types';
import { getTodayISO } from './format';

const BUSINESS_DAYS_PER_YEAR = 252;

export type ProjectionHorizon = '1m' | '6m' | '1y';

export const PROJECTION_HORIZONS: Record<
  ProjectionHorizon,
  { label: string; businessDays: number; calendarDays: number }
> = {
  '1m': { label: '1 mês', businessDays: 21, calendarDays: 30 },
  '6m': { label: '6 meses', businessDays: 126, calendarDays: 180 },
  '1y': { label: '1 ano', businessDays: 252, calendarDays: 365 },
};

export interface InvestmentYieldSummary {
  principal: number;
  grossYield: number;
  irRatePercent: number;
  irTax: number;
  netYield: number;
  grossTotal: number;
  netTotal: number;
  businessDays: number;
  calendarDays: number;
  annualRatePercent: number;
}

function parseIsoLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Conta dias corridos entre duas datas YYYY-MM-DD */
export function countCalendarDays(startIso: string, endIso: string): number {
  const start = parseIsoLocal(startIso);
  const end = parseIsoLocal(endIso);
  const diffMs = end.getTime() - start.getTime();
  if (diffMs <= 0) return 0;
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

/** Conta dias úteis (segunda a sexta) entre startIso e endIso */
export function countBusinessDays(startIso: string, endIso: string): number {
  const start = parseIsoLocal(startIso);
  const end = parseIsoLocal(endIso);
  if (end <= start) return 0;

  let count = 0;
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);

  while (cursor <= end) {
    const dow = cursor.getDay();
    if (dow !== 0 && dow !== 6) {
      count += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return count;
}

/** Alíquota regressiva do IR para renda fixa tributável no Brasil */
export function getRegressiveIrRate(calendarDays: number, yieldType: YieldType): number {
  if (yieldType === 'poupanca' || yieldType === 'nenhum') {
    return 0;
  }
  if (calendarDays <= 180) return 22.5;
  if (calendarDays <= 360) return 20.0;
  if (calendarDays <= 720) return 17.5;
  return 15.0;
}

/** Calcula a taxa anual efetiva (% a.a.) da aplicação */
export function getEffectiveAnnualRate(
  yieldType: YieldType,
  yieldPercent: number,
  rates: RatesData
): number {
  switch (yieldType) {
    case 'cdi':
      return Math.max(0, rates.cdi * (yieldPercent / 100));
    case 'selic':
      return Math.max(0, rates.selic * (yieldPercent / 100));
    case 'poupanca':
      // Regra brasileira: Selic > 8,5% a.a. -> 0,5% a.m. (~6,17% a.a.); caso contrário 70% da Selic
      return rates.selic > 8.5 ? 6.17 : Math.max(0, rates.selic * 0.7);
    case 'prefixado':
      return Math.max(0, yieldPercent);
    case 'nenhum':
      return 0;
  }
}

export function formatYieldBadge(inv: Investment): string {
  const yType = inv.yieldType ?? 'cdi';
  const yPct = typeof inv.yieldPercent === 'number' ? inv.yieldPercent : 100;
  switch (yType) {
    case 'cdi':
      return `${yPct}% do CDI`;
    case 'selic':
      return `${yPct}% da Selic`;
    case 'poupanca':
      return 'Poupança (Isenta)';
    case 'prefixado':
      return `${yPct.toString().replace('.', ',')}% a.a.`;
    case 'nenhum':
      return 'Sem taxa fixa';
  }
}

/** Calcula o rendimento acumulado de um aporte desde sua data até hoje */
export function calculateInvestmentYieldToDate(
  inv: Investment,
  rates: RatesData,
  todayIso: string = getTodayISO()
): InvestmentYieldSummary {
  const principal = Math.max(0, inv.amount);
  const yieldType: YieldType = inv.yieldType ?? 'cdi';
  const yieldPercent = typeof inv.yieldPercent === 'number' ? inv.yieldPercent : 100;

  const businessDays = countBusinessDays(inv.date, todayIso);
  const calendarDays = countCalendarDays(inv.date, todayIso);
  const annualRatePercent = getEffectiveAnnualRate(yieldType, yieldPercent, rates);

  if (principal <= 0 || businessDays <= 0 || annualRatePercent <= 0) {
    return {
      principal,
      grossYield: 0,
      irRatePercent: getRegressiveIrRate(calendarDays, yieldType),
      irTax: 0,
      netYield: 0,
      grossTotal: principal,
      netTotal: principal,
      businessDays,
      calendarDays,
      annualRatePercent,
    };
  }

  const compoundFactor = Math.pow(
    1 + annualRatePercent / 100,
    businessDays / BUSINESS_DAYS_PER_YEAR
  );
  const grossTotal = principal * compoundFactor;
  const grossYield = Math.max(0, grossTotal - principal);

  const irRatePercent = getRegressiveIrRate(calendarDays, yieldType);
  const irTax = grossYield * (irRatePercent / 100);
  const netYield = Math.max(0, grossYield - irTax);
  const netTotal = principal + netYield;

  return {
    principal,
    grossYield,
    irRatePercent,
    irTax,
    netYield,
    grossTotal,
    netTotal,
    businessDays,
    calendarDays,
    annualRatePercent,
  };
}

/** Projeta quanto os investimentos atuais tendem a render nos próximos 1m / 6m / 1a */
export function projectInvestmentsHorizon(
  investments: Investment[],
  rates: RatesData,
  horizon: ProjectionHorizon,
  todayIso: string = getTodayISO()
): {
  currentNetBalance: number;
  projectedGrossYield: number;
  projectedIrTax: number;
  projectedNetYield: number;
  projectedFutureNetBalance: number;
} {
  const spec = PROJECTION_HORIZONS[horizon];
  let currentNetBalance = 0;
  let projectedGrossYield = 0;
  let projectedIrTax = 0;

  for (const inv of investments) {
    const toDate = calculateInvestmentYieldToDate(inv, rates, todayIso);
    const baseAmount = toDate.netTotal;
    currentNetBalance += baseAmount;

    const yieldType: YieldType = inv.yieldType ?? 'cdi';
    const yieldPercent = typeof inv.yieldPercent === 'number' ? inv.yieldPercent : 100;
    const annualRate = getEffectiveAnnualRate(yieldType, yieldPercent, rates);

    if (baseAmount <= 0 || annualRate <= 0) continue;

    const factor = Math.pow(1 + annualRate / 100, spec.businessDays / BUSINESS_DAYS_PER_YEAR);
    const futureGrossGain = Math.max(0, baseAmount * factor - baseAmount);

    const totalCalendarDaysAtRedemption = toDate.calendarDays + spec.calendarDays;
    const irRate = getRegressiveIrRate(totalCalendarDaysAtRedemption, yieldType);
    const irOnGain = futureGrossGain * (irRate / 100);

    projectedGrossYield += futureGrossGain;
    projectedIrTax += irOnGain;
  }

  const projectedNetYield = Math.max(0, projectedGrossYield - projectedIrTax);
  return {
    currentNetBalance,
    projectedGrossYield,
    projectedIrTax,
    projectedNetYield,
    projectedFutureNetBalance: currentNetBalance + projectedNetYield,
  };
}

export interface GrowthCurvePoint {
  label: string;
  semJuros: number;
  naPoupanca: number;
  comRendimento: number;
  ganhoLiquido: number;
}

/** Constrói pontos da curva de crescimento (Hoje até +12 meses) comparando Carteira vs Poupança vs Parado */
export function buildGrowthCurve12Months(
  investments: Investment[],
  rates: RatesData,
  todayIso: string = getTodayISO()
): GrowthCurvePoint[] {
  const steps = [
    { label: 'Hoje', months: 0 },
    { label: '2m', months: 2 },
    { label: '4m', months: 4 },
    { label: '6m', months: 6 },
    { label: '8m', months: 8 },
    { label: '10m', months: 10 },
    { label: '1 ano', months: 12 },
  ];

  const baseItems = investments.map((inv) => ({
    inv,
    toDate: calculateInvestmentYieldToDate(inv, rates, todayIso),
  }));

  const currentNetTotal = baseItems.reduce((acc, r) => acc + r.toDate.netTotal, 0);
  const poupancaAnnual = getEffectiveAnnualRate('poupanca', 100, rates);

  return steps.map((step) => {
    if (step.months === 0) {
      return {
        label: step.label,
        semJuros: Number(currentNetTotal.toFixed(2)),
        naPoupanca: Number(currentNetTotal.toFixed(2)),
        comRendimento: Number(currentNetTotal.toFixed(2)),
        ganhoLiquido: 0,
      };
    }

    const extraBusinessDays = step.months * 21;
    const extraCalendarDays = step.months * 30;
    let projectedNetSum = 0;

    for (const { inv, toDate } of baseItems) {
      const base = toDate.netTotal;
      const yieldType: YieldType = inv.yieldType ?? 'cdi';
      const yieldPercent = typeof inv.yieldPercent === 'number' ? inv.yieldPercent : 100;
      const annualRate = getEffectiveAnnualRate(yieldType, yieldPercent, rates);

      if (base <= 0 || annualRate <= 0) {
        projectedNetSum += base;
        continue;
      }

      const factor = Math.pow(1 + annualRate / 100, extraBusinessDays / BUSINESS_DAYS_PER_YEAR);
      const grossGain = Math.max(0, base * factor - base);
      const irRate = getRegressiveIrRate(toDate.calendarDays + extraCalendarDays, yieldType);
      const netGain = grossGain * (1 - irRate / 100);
      projectedNetSum += base + netGain;
    }

    const poupFactor = Math.pow(1 + poupancaAnnual / 100, extraBusinessDays / BUSINESS_DAYS_PER_YEAR);
    const poupTotal = currentNetTotal * poupFactor;

    return {
      label: step.label,
      semJuros: Number(currentNetTotal.toFixed(2)),
      naPoupanca: Number(poupTotal.toFixed(2)),
      comRendimento: Number(projectedNetSum.toFixed(2)),
      ganhoLiquido: Number(Math.max(0, projectedNetSum - currentNetTotal).toFixed(2)),
    };
  });
}

export interface BenchmarkBarPoint {
  name: string;
  total: number;
  ganho: number;
  kind: 'parado' | 'poupanca' | 'carteira';
}

/** Compara em 1 ano: Dinheiro Parado vs Poupança vs Sua Carteira */
export function buildBenchmarkComparison1Year(
  investments: Investment[],
  rates: RatesData,
  todayIso: string = getTodayISO()
): BenchmarkBarPoint[] {
  const oneYear = projectInvestmentsHorizon(investments, rates, '1y', todayIso);
  const base = oneYear.currentNetBalance;

  const poupancaAnnual = getEffectiveAnnualRate('poupanca', 100, rates);
  const poupancaTotal = base > 0 ? base * (1 + poupancaAnnual / 100) : 0;
  const poupancaGain = Math.max(0, poupancaTotal - base);

  return [
    {
      name: 'Parado',
      total: Number(base.toFixed(2)),
      ganho: 0,
      kind: 'parado',
    },
    {
      name: 'Poupança',
      total: Number(poupancaTotal.toFixed(2)),
      ganho: Number(poupancaGain.toFixed(2)),
      kind: 'poupanca',
    },
    {
      name: 'Seus aportes',
      total: Number(oneYear.projectedFutureNetBalance.toFixed(2)),
      ganho: Number(oneYear.projectedNetYield.toFixed(2)),
      kind: 'carteira',
    },
  ];
}
