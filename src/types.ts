export type ThemeKey = 'azul' | 'roxo' | 'rosa' | 'pb';

export type CategoryKey = 'fixas' | 'rotina' | 'lazer';

export type PaymentMethod = 'Pix' | 'Débito' | 'Dinheiro' | 'Boleto';

export type ExpenseStatus = 'pago' | 'pendente';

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
  importHash?: string;
  recurringId?: string;
  attachmentMeta?: AttachmentMeta;
}

export interface ExtraIncome extends SyncMetadata {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number;
}

export interface RecurringExpense extends SyncMetadata {
  id: string;
  description: string;
  amount: number;
  category: CategoryKey;
  paymentMethod: PaymentMethod;
  dayOfMonth: number; // 1..31
  active: boolean;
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
  salary: number;
  investmentGoal: number;
  limits: Record<CategoryKey, number>;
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
