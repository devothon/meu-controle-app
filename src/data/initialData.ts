import {
  AppData,
  CategoryKey,
  MonthPlan,
  PaymentMethod,
  ThemeKey,
  YieldType,
} from '../types';
import { dataUrlToBlob } from '../utils/attachments';
import { shiftMonth } from '../utils/format';

export interface ThemeMeta {
  key: ThemeKey;
  label: string;
  description: string;
  dotColor: string;
  metaThemeColor: string;
  rootBgColor: string;
  categoryColors: Record<CategoryKey, string>;
  investmentPalette: string[];
  barGastoColor: string;
  barLimitColor: string;
}

export const THEMES: ThemeMeta[] = [
  {
    key: 'azul',
    label: 'Azul',
    description: 'Clássico, calmo e confiável',
    dotColor: '#2563EB',
    metaThemeColor: '#FFFFFF',
    rootBgColor: '#FFFFFF',
    categoryColors: {
      fixas: '#2563EB',
      rotina: '#0EA5E9',
      lazer: '#6366F1',
    },
    investmentPalette: ['#2563EB', '#0EA5E9', '#6366F1', '#14B8A6', '#3B82F6'],
    barGastoColor: '#2563EB',
    barLimitColor: '#CBD5E1',
  },
  {
    key: 'roxo',
    label: 'Roxo',
    description: 'Moderno e cheio de personalidade',
    dotColor: '#7C3AED',
    metaThemeColor: '#FFFFFF',
    rootBgColor: '#FFFFFF',
    categoryColors: {
      fixas: '#7C3AED',
      rotina: '#A855F7',
      lazer: '#EC4899',
    },
    investmentPalette: ['#7C3AED', '#A855F7', '#EC4899', '#6366F1', '#C084FC'],
    barGastoColor: '#7C3AED',
    barLimitColor: '#DDD6FE',
  },
  {
    key: 'rosa',
    label: 'Rosa',
    description: 'Delicado, leve e vibrante',
    dotColor: '#F261AC',
    metaThemeColor: '#FFFFFF',
    rootBgColor: '#FFFFFF',
    categoryColors: {
      fixas: '#F261AC',
      rotina: '#F78CC4',
      lazer: '#B83280',
    },
    investmentPalette: ['#F261AC', '#F78CC4', '#D94694', '#A855F7', '#F9A8D4'],
    barGastoColor: '#F261AC',
    barLimitColor: '#FBCFE8',
  },
  {
    key: 'pb',
    label: 'Preto e Branco',
    description: 'Modo escuro minimalista de alto contraste',
    dotColor: '#171717',
    metaThemeColor: '#171717',
    rootBgColor: '#171717',
    categoryColors: {
      fixas: '#FFFFFF',
      rotina: '#A1A1AA',
      lazer: '#52525B',
    },
    investmentPalette: ['#FFFFFF', '#D4D4D8', '#A1A1AA', '#71717A', '#52525B'],
    barGastoColor: '#FFFFFF',
    barLimitColor: '#404040',
  },
];

export const THEME_MAP: Record<ThemeKey, ThemeMeta> = {
  azul: THEMES[0],
  roxo: THEMES[1],
  rosa: THEMES[2],
  pb: THEMES[3],
};

export interface CategoryMeta {
  key: CategoryKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    key: 'fixas',
    label: 'Contas Fixas',
    shortLabel: 'Contas Fixas',
    description: 'Aluguel, luz, água, internet, celular',
  },
  {
    key: 'rotina',
    label: 'Rotina / Dia a Dia',
    shortLabel: 'Rotina',
    description: 'Mercado, padaria, transporte, farmácia',
  },
  {
    key: 'lazer',
    label: 'Lazer',
    shortLabel: 'Lazer',
    description: 'Passeios, lanches, cinema, presentes',
  },
];

export const CATEGORY_MAP: Record<CategoryKey, CategoryMeta> = {
  fixas: CATEGORIES[0],
  rotina: CATEGORIES[1],
  lazer: CATEGORIES[2],
};

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Pix',
  'Débito',
  'Crédito',
  'Dinheiro',
  'Boleto',
];

export interface InvestmentShortcut {
  id: string;
  chipLabel: string;
  type: string;
  yieldType: YieldType;
  yieldPercent: number;
  suggestedGoalPlaceholder: string;
}

export const INVESTMENT_SHORTCUTS: InvestmentShortcut[] = [
  {
    id: 'cdb-itau',
    chipLabel: 'CDB Itaú (100% CDI)',
    type: 'CDB',
    yieldType: 'cdi',
    yieldPercent: 100,
    suggestedGoalPlaceholder: 'Ex: CDB Itaú - Reserva',
  },
  {
    id: 'caixinha',
    chipLabel: 'Caixinha / Cofrinho (100% CDI)',
    type: 'Caixinha / Cofrinho',
    yieldType: 'cdi',
    yieldPercent: 100,
    suggestedGoalPlaceholder: 'Ex: Caixinha Nubank - Emergência',
  },
  {
    id: 'selic',
    chipLabel: 'Tesouro Selic',
    type: 'Tesouro Selic',
    yieldType: 'selic',
    yieldPercent: 100,
    suggestedGoalPlaceholder: 'Ex: Tesouro Selic - Reserva',
  },
  {
    id: 'poupanca',
    chipLabel: 'Poupança',
    type: 'Poupança',
    yieldType: 'poupanca',
    yieldPercent: 100,
    suggestedGoalPlaceholder: 'Ex: Poupança Itaú',
  },
  {
    id: 'personalizado',
    chipLabel: 'Personalizado',
    type: 'Personalizado',
    yieldType: 'prefixado',
    yieldPercent: 12,
    suggestedGoalPlaceholder: 'Ex: LCI / CDB Prefixado / Ações',
  },
];

export const DEFAULT_DEMO_PLAN: MonthPlan = {
  salary: 0,
  investmentGoal: 200,
  budgetMode: 'fixed',
  limits: {
    fixas: 850,
    rotina: 470,
    lazer: 280,
  },
};

export const DEMO_RECEIPT_ATTACHMENT_ID = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

export function createDemoReceiptBlob(monthKey: string): Blob {
  const [y, m] = monthKey.split('-');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="680" viewBox="0 0 520 680">
    <rect width="520" height="680" fill="#F1F5F9"/>
    <rect x="36" y="32" width="448" height="616" rx="24" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
    <circle cx="260" cy="96" r="28" fill="#FEF3C7"/>
    <path d="M260 82v16l10 6" stroke="#D97706" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="260" y="152" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="700" fill="#0F172A">Conta de Luz Residencial</text>
    <text x="260" y="178" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748B">Exemplo ilustrativo • Vencimento 28/${m}/${y}</text>
    <line x1="68" y1="208" x2="452" y2="208" stroke="#E2E8F0" stroke-dasharray="6 4"/>
    <text x="260" y="252" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748B">VALOR ESTIMADO DA CONTA</text>
    <text x="260" y="294" text-anchor="middle" font-family="sans-serif" font-size="36" font-weight="800" fill="#0F172A">~R$ 130,00</text>
    <line x1="68" y1="330" x2="452" y2="330" stroke="#E2E8F0" stroke-dasharray="6 4"/>
    <text x="72" y="374" font-family="sans-serif" font-size="13" fill="#64748B">Descrição</text>
    <text x="448" y="374" text-anchor="end" font-family="sans-serif" font-size="14" font-weight="700" fill="#0F172A">Conta de Luz</text>
    <text x="72" y="418" font-family="sans-serif" font-size="13" fill="#64748B">Categoria</text>
    <text x="448" y="418" text-anchor="end" font-family="sans-serif" font-size="14" font-weight="600" fill="#0F172A">Contas Fixas</text>
    <text x="72" y="462" font-family="sans-serif" font-size="13" fill="#64748B">Forma prevista</text>
    <text x="448" y="462" text-anchor="end" font-family="sans-serif" font-size="14" font-weight="600" fill="#0F172A">Boleto</text>
    <text x="72" y="506" font-family="sans-serif" font-size="13" fill="#64748B">Código de referência</text>
    <text x="448" y="506" text-anchor="end" font-family="monospace" font-size="12" fill="#475569">FAT-8821-CTRL-2026</text>
    <rect x="68" y="552" width="384" height="58" rx="14" fill="#F8FAFC"/>
    <text x="260" y="586" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#64748B">Armazenado em Blob separado no IndexedDB</text>
  </svg>`;
  return dataUrlToBlob(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
}

export function createInitialDemoData(
  monthKey: string,
  initialTheme: ThemeKey = 'azul',
  initialPrivacy = false
): AppData {
  const nowIso = new Date().toISOString();
  const prevMonth = shiftMonth(monthKey, -1);
  const twoMonthsAgo = shiftMonth(monthKey, -2);
  const threeMonthsAgo = shiftMonth(monthKey, -3);
  const demoBlob = createDemoReceiptBlob(monthKey);

  const recSalarioId = '11111111-1111-4111-8111-111111111100';
  const recAluguelId = '11111111-1111-4111-8111-111111111101';
  const recLuzId = '11111111-1111-4111-8111-111111111102';
  const recSpotifyId = '11111111-1111-4111-8111-111111111103';

  return {
    version: 5,
    isDemoData: true,
    theme: initialTheme,
    privacyMode: initialPrivacy,
    defaultPlan: {
      salary: 0,
      investmentGoal: DEFAULT_DEMO_PLAN.investmentGoal,
      budgetMode: 'fixed',
      limits: { ...DEFAULT_DEMO_PLAN.limits },
    },
    monthlyPlans: {
      [monthKey]: {
        salary: 0,
        investmentGoal: DEFAULT_DEMO_PLAN.investmentGoal,
        budgetMode: 'fixed',
        limits: { ...DEFAULT_DEMO_PLAN.limits },
      },
    },
    expenses: [
      {
        id: '22222222-2222-4222-8222-222222222201',
        date: `${monthKey}-05`,
        description: 'Aluguel / Moradia',
        amount: 550,
        category: 'fixas',
        paymentMethod: 'Pix',
        status: 'pago',
        isEstimated: false,
        recurringId: recAluguelId,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: '22222222-2222-4222-8222-222222222202',
        date: `${monthKey}-28`,
        description: 'Conta de Luz',
        amount: 130,
        estimatedAmount: 130,
        isEstimated: true,
        category: 'fixas',
        paymentMethod: 'Boleto',
        status: 'pendente',
        recurringId: recLuzId,
        attachmentMeta: {
          id: DEMO_RECEIPT_ATTACHMENT_ID,
          name: 'conta-de-luz.svg',
          mimeType: 'image/svg+xml',
          sizeBytes: demoBlob.size,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: '22222222-2222-4222-8222-222222222209',
        date: `${monthKey}-18`,
        description: 'Spotify',
        amount: 21.9,
        isEstimated: false,
        category: 'lazer',
        paymentMethod: 'Pix',
        status: 'pendente',
        recurringId: recSpotifyId,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: '22222222-2222-4222-8222-222222222203',
        date: `${monthKey}-14`,
        description: 'Supermercado da Semana',
        amount: 290,
        category: 'rotina',
        paymentMethod: 'Débito',
        status: 'pago',
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: '22222222-2222-4222-8222-222222222204',
        date: `${monthKey}-19`,
        description: 'Transporte e Padaria',
        amount: 120,
        category: 'rotina',
        paymentMethod: 'Pix',
        status: 'pago',
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: '22222222-2222-4222-8222-222222222205',
        date: `${monthKey}-22`,
        description: 'Cinema e Lanche',
        amount: 95,
        category: 'lazer',
        paymentMethod: 'Pix',
        status: 'pago',
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: '22222222-2222-4222-8222-222222222206',
        date: `${monthKey}-25`,
        description: 'Passeio de Fim de Semana',
        amount: 63.1,
        category: 'lazer',
        paymentMethod: 'Dinheiro',
        status: 'pago',
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      // Dois gastos no mês anterior para demonstrar o comparativo silencioso de ritmo
      {
        id: '22222222-2222-4222-8222-222222222207',
        date: `${prevMonth}-05`,
        description: 'Aluguel / Moradia',
        amount: 550,
        category: 'fixas',
        paymentMethod: 'Pix',
        status: 'pago',
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: '22222222-2222-4222-8222-222222222208',
        date: `${prevMonth}-15`,
        description: 'Supermercado e Feira',
        amount: 890,
        category: 'rotina',
        paymentMethod: 'Débito',
        status: 'pago',
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    extraIncomes: [
      {
        id: '44444444-4444-4444-8444-444444444401',
        date: `${monthKey}-05`,
        description: 'Salário',
        amount: 1800,
        status: 'recebido',
        tag: 'Salário',
        recurringId: recSalarioId,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: '44444444-4444-4444-8444-444444444402',
        date: `${prevMonth}-05`,
        description: 'Salário',
        amount: 1800,
        status: 'recebido',
        tag: 'Salário',
        recurringId: recSalarioId,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    recurringExpenses: [
      {
        id: recSalarioId,
        description: 'Salário',
        amount: 1800,
        category: 'fixas',
        paymentMethod: 'Pix',
        dayOfMonth: 5,
        active: true,
        kind: 'income',
        isVariableAmount: false,
        matchKeywords: ['SALARIO', 'PAGTO SALARIO'],
        incomeTag: 'Salário',
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: recAluguelId,
        description: 'Aluguel / Moradia',
        amount: 550,
        category: 'fixas',
        paymentMethod: 'Pix',
        dayOfMonth: 5,
        active: true,
        kind: 'expense',
        isVariableAmount: false,
        matchKeywords: ['ALUGUEL'],
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: recSpotifyId,
        description: 'Spotify',
        amount: 21.9,
        category: 'lazer',
        paymentMethod: 'Pix',
        dayOfMonth: 18,
        active: true,
        kind: 'expense',
        isVariableAmount: false,
        matchKeywords: ['SPOTIFY'],
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: recLuzId,
        description: 'Conta de Luz',
        amount: 130,
        category: 'fixas',
        paymentMethod: 'Boleto',
        dayOfMonth: 28,
        active: true,
        kind: 'expense',
        isVariableAmount: true,
        matchKeywords: ['CEMIG', 'ENERGIA', 'LUZ'],
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    investments: [
      {
        id: '33333333-3333-4333-8333-333333333301',
        date: `${threeMonthsAgo}-10`,
        amount: 600,
        type: 'CDB',
        institutionOrGoal: 'CDB Itaú - Reserva de Emergência',
        yieldType: 'cdi',
        yieldPercent: 100,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: '33333333-3333-4333-8333-333333333302',
        date: `${twoMonthsAgo}-12`,
        amount: 400,
        type: 'Caixinha / Cofrinho',
        institutionOrGoal: 'Caixinha Nubank - Objetivos',
        yieldType: 'cdi',
        yieldPercent: 100,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    categoryRules: {},
    ignoredRules: [],
  };
}
