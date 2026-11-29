export type ThemeKey = 'azul' | 'roxo' | 'rosa' | 'pb';

export type CategoryKey = 'fixas' | 'rotina' | 'lazer';

export type PaymentMethod = 'Pix' | 'Débito' | 'Dinheiro' | 'Boleto';

export type ExpenseStatus = 'pago' | 'pendente';

export type YieldType = 'cdi' | 'selic' | 'poupanca' | 'prefixado' | 'nenhum';

export type TabKey = 'inicio' | 'extrato' | 'investimentos' | 'ajustes';

export type TrafficStatus = 'green' | 'yellow' | 'red';

export interface ExpenseAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
}

export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number;
  category: CategoryKey;
  paymentMethod: PaymentMethod;
  status?: ExpenseStatus; // Padrão: 'pago'
  importHash?: string;
  attachment?: ExpenseAttachment;
}

export interface Investment {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  type: string; // Ex: CDB, Caixinha / Cofrinho, Tesouro Selic...
  institutionOrGoal: string; // Ex: CDB Itaú - Reserva
  yieldType?: YieldType; // Padrão retroativo: 'cdi'
  yieldPercent?: number; // Ex: 100 para 100% do CDI, ou taxa anual em % se prefixado
}

export interface RatesData {
  cdi: number; // % ao ano, ex: 11.15
  selic: number; // % ao ano, ex: 11.25
  updatedAt: string; // ISO string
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
  defaultPlan: MonthPlan;
  monthlyPlans: Record<string, MonthPlan>;
  expenses: Expense[];
  investments: Investment[];
  categoryRules: CategoryRulesMap;
  ignoredRules: string[];
  rates?: RatesData;
}
