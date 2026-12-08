export type ThemeKey = 'azul' | 'roxo' | 'rosa' | 'pb';

export type CategoryKey = 'fixas' | 'rotina' | 'lazer';

export type PaymentMethod = 'Pix' | 'Débito' | 'Crédito' | 'Dinheiro' | 'Boleto';

export type ExpenseStatus = 'pago' | 'pendente';

export type IncomeStatus = 'recebido' | 'previsto';

export type IncomeTag = 'Salário' | 'Adiantamento' | 'Extra' | '13º / Férias' | 'Outros';

export type RecurringKind = 'expense' | 'income';

export type BudgetMode = 'fixed' | 'percent';

export type YieldType = 'cdi' | 'selic' | 'poupanca' | 'prefixado' | 'nenhum';

export type TabKey = 'inicio' | 'extrato' | 'investimentos' | 'ajustes';

export type TrafficStatus = 'green' | 'yellow' | 'red';

export interface SyncMetadata {
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface AttachmentMeta {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storagePath?: string;
}

export interface Expense extends SyncMetadata {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number;
  category: CategoryKey;
  paymentMethod: PaymentMethod;
  status?: ExpenseStatus; // Padrão: 'pago'
  isEstimated?: boolean; // Conta variável com valor aproximado até quitar
  estimatedAmount?: number; // Valor estimado original preservado após pagar
  importHash?: string;
  recurringId?: string;
  installmentGroupId?: string;
  installmentNumber?: number;
  installmentTotal?: number;
  attachmentMeta?: AttachmentMeta;
}

export interface ExtraIncome extends SyncMetadata {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number;
  status?: IncomeStatus; // Padrão: 'recebido'
  tag?: IncomeTag; // Padrão: 'Extra'
  recurringId?: string;
  importHash?: string;
}

export interface RecurringExpense extends SyncMetadata {
  id: string;
  description: string;
  amount: number;
  category: CategoryKey;
  paymentMethod: PaymentMethod;
  dayOfMonth: number; // 1..31
  active: boolean;
  kind?: RecurringKind; // Padrão: 'expense'
  isVariableAmount?: boolean; // Padrão: false
  matchKeywords?: string[]; // Termos para conciliar no extrato (ex.: ['CEMIG', 'LUZ'])
  incomeTag?: IncomeTag; // Usado quando kind === 'income'
}

export interface Investment extends SyncMetadata {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  type: string;
  institutionOrGoal: string;
  yieldType?: YieldType;
  yieldPercent?: number;
}

export interface RatesData {
  cdi: number;
  selic: number;
  updatedAt: string;
  source: 'api' | 'manual' | 'fallback';
}

export type CategoryRulesMap = Record<string, CategoryKey>;

export type ConfidenceLevel = 'learned' | 'high' | 'low';

export interface CategorizationResult {
  category: CategoryKey;
  confidence: ConfidenceLevel;
  matchedRule?: string;
}

export interface MonthPlan {
  salary: number; // Mantido por retrocompatibilidade (0 na v5 após migrar para Entradas)
  investmentGoal: number; // Valor em R$ (fixed) ou % de 0..100 (percent)
  limits: Record<CategoryKey, number>; // Valores em R$ (fixed) ou % de 0..100 (percent)
  budgetMode?: BudgetMode; // Padrão: 'fixed'
}

export interface AppData {
  version: number;
  isDemoData: boolean;
  theme: ThemeKey;
  privacyMode: boolean;
  defaultPlan: MonthPlan;
  monthlyPlans: Record<string, MonthPlan>;
  expenses: Expense[];
  extraIncomes: ExtraIncome[];
  recurringExpenses: RecurringExpense[];
  investments: Investment[];
  categoryRules: CategoryRulesMap;
  ignoredRules: string[];
  rates?: RatesData;
}
