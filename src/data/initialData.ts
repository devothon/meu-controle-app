import { AppData, CategoryKey, MonthPlan, PaymentMethod, ThemeKey } from '../types';

export interface ThemeMeta {
  key: ThemeKey;
  label: string;
  description: string;
  dotColor: string;
  metaThemeColor: string;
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
    metaThemeColor: '#2563EB',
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
    metaThemeColor: '#7C3AED',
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
    metaThemeColor: '#F261AC',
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
    dotColor: '#18181B',
    metaThemeColor: '#09090B',
    categoryColors: {
      fixas: '#FAFAFA',
      rotina: '#A1A1AA',
      lazer: '#52525B',
    },
    investmentPalette: ['#FAFAFA', '#D4D4D8', '#A1A1AA', '#71717A', '#52525B'],
    barGastoColor: '#FAFAFA',
    barLimitColor: '#3F3F46',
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

export const PAYMENT_METHODS: PaymentMethod[] = ['Pix', 'Débito', 'Dinheiro'];

export const INVESTMENT_SUGGESTIONS: string[] = [
  'Caixinha / Cofrinho',
  'CDB',
  'Tesouro Selic',
  'Poupança',
  'Ações / FIIs',
];

export const DEFAULT_DEMO_PLAN: MonthPlan = {
  salary: 1800,
  investmentGoal: 200,
  limits: {
    fixas: 850,
    rotina: 470,
    lazer: 280,
  },
};

function createDemoReceiptDataUrl(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="680" viewBox="0 0 520 680">
    <rect width="520" height="680" fill="#F1F5F9"/>
    <rect x="36" y="32" width="448" height="616" rx="24" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
    <circle cx="260" cy="96" r="28" fill="#DCFCE7"/>
    <path d="M248 96l8 8 16-17" stroke="#16A34A" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="260" y="152" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="700" fill="#0F172A">Comprovante de Pagamento</text>
    <text x="260" y="178" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748B">Exemplo ilustrativo • 10/${m}/${y} às 14:22</text>
    <line x1="68" y1="208" x2="452" y2="208" stroke="#E2E8F0" stroke-dasharray="6 4"/>
    <text x="260" y="252" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#64748B">VALOR PAGO</text>
    <text x="260" y="294" text-anchor="middle" font-family="sans-serif" font-size="36" font-weight="800" fill="#0F172A">R$ 130,00</text>
    <line x1="68" y1="330" x2="452" y2="330" stroke="#E2E8F0" stroke-dasharray="6 4"/>
    <text x="72" y="374" font-family="sans-serif" font-size="13" fill="#64748B">Descrição</text>
    <text x="448" y="374" text-anchor="end" font-family="sans-serif" font-size="14" font-weight="700" fill="#0F172A">Luz e Internet Residencial</text>
    <text x="72" y="418" font-family="sans-serif" font-size="13" fill="#64748B">Categoria</text>
    <text x="448" y="418" text-anchor="end" font-family="sans-serif" font-size="14" font-weight="600" fill="#0F172A">Contas Fixas</text>
    <text x="72" y="462" font-family="sans-serif" font-size="13" fill="#64748B">Forma de pagamento</text>
    <text x="448" y="462" text-anchor="end" font-family="sans-serif" font-size="14" font-weight="600" fill="#0F172A">Débito em conta</text>
    <text x="72" y="506" font-family="sans-serif" font-size="13" fill="#64748B">Código de autenticação</text>
    <text x="448" y="506" text-anchor="end" font-family="monospace" font-size="12" fill="#475569">E94A-8821-CTRL-2026</text>
    <rect x="68" y="552" width="384" height="58" rx="14" fill="#F8FAFC"/>
    <text x="260" y="586" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#64748B">Comprovante salvo no seu aparelho (Meu Controle)</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createInitialDemoData(monthKey: string, initialTheme: ThemeKey = 'azul'): AppData {
  const receiptUrl = createDemoReceiptDataUrl(monthKey);

  return {
    version: 2,
    isDemoData: true,
    theme: initialTheme,
    defaultPlan: {
      salary: DEFAULT_DEMO_PLAN.salary,
      investmentGoal: DEFAULT_DEMO_PLAN.investmentGoal,
      limits: { ...DEFAULT_DEMO_PLAN.limits },
    },
    monthlyPlans: {
      [monthKey]: {
        salary: DEFAULT_DEMO_PLAN.salary,
        investmentGoal: DEFAULT_DEMO_PLAN.investmentGoal,
        limits: { ...DEFAULT_DEMO_PLAN.limits },
      },
    },
    expenses: [
      {
        id: 'demo-1',
        date: `${monthKey}-05`,
        description: 'Aluguel / Moradia',
        amount: 550,
        category: 'fixas',
        paymentMethod: 'Pix',
      },
      {
        id: 'demo-2',
        date: `${monthKey}-10`,
        description: 'Luz e Internet',
        amount: 130,
        category: 'fixas',
        paymentMethod: 'Débito',
        attachment: {
          name: 'comprovante-luz-internet.svg',
          mimeType: 'image/svg+xml',
          dataUrl: receiptUrl,
          sizeBytes: receiptUrl.length,
        },
      },
      {
        id: 'demo-3',
        date: `${monthKey}-14`,
        description: 'Supermercado da Semana',
        amount: 290,
        category: 'rotina',
        paymentMethod: 'Débito',
      },
      {
        id: 'demo-4',
        date: `${monthKey}-19`,
        description: 'Transporte e Padaria',
        amount: 120,
        category: 'rotina',
        paymentMethod: 'Pix',
      },
      {
        id: 'demo-5',
        date: `${monthKey}-22`,
        description: 'Cinema e Lanche',
        amount: 115,
        category: 'lazer',
        paymentMethod: 'Pix',
      },
      {
        id: 'demo-6',
        date: `${monthKey}-26`,
        description: 'Passeio de Fim de Semana',
        amount: 65,
        category: 'lazer',
        paymentMethod: 'Dinheiro',
      },
    ],
    investments: [
      {
        id: 'inv-demo-1',
        date: `${monthKey}-06`,
        amount: 120,
        type: 'Caixinha / Cofrinho',
        institutionOrGoal: 'Caixinha Nubank - Emergência',
      },
      {
        id: 'inv-demo-2',
        date: `${monthKey}-15`,
        amount: 80,
        type: 'Tesouro Selic',
        institutionOrGoal: 'Tesouro Selic - Reserva',
      },
    ],
  };
}
