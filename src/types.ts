export type ThemeKey = 'azul' | 'roxo' | 'rosa' | 'pb';

export type CategoryKey = 'fixas' | 'rotina' | 'lazer';

export type PaymentMethod = 'Pix' | 'Débito' | 'Dinheiro';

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
  attachment?: ExpenseAttachment;
}

export interface Investment {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  type: string; // Ex: Caixinha / Cofrinho, CDB, Tesouro Selic...
  institutionOrGoal: string; // Ex: Caixinha Nubank - Reserva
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
}
