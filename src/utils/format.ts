import { TrafficStatus } from '../types';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAY_NAMES = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

export const MASKED_CURRENCY = 'R$ ••••';

/** Gera UUID v4 nativo (com fallback compatível caso acessado via HTTP LAN sem HTTPS) */
export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function formatCurrency(value: number, privacyMode = false): string {
  if (privacyMode) return MASKED_CURRENCY;
  return brlFormatter.format(Number.isFinite(value) ? value : 0);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayISO().slice(0, 7);
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function buildDateForMonthDay(monthKey: string, dayOfMonth: number): string {
  const maxDay = getDaysInMonth(monthKey);
  const safeDay = Math.min(Math.max(1, Math.round(dayOfMonth)), maxDay);
  return `${monthKey}-${String(safeDay).padStart(2, '0')}`;
}

export function formatDateBR(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDayHeader(isoDate: string, todayIso: string): string {
  const br = formatDateBR(isoDate);
  if (isoDate === todayIso) return `Hoje • ${br}`;

  const [ty, tm, td] = todayIso.split('-').map(Number);
  const yesterday = new Date(ty, tm - 1, td - 1);
  const yIso = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(
    yesterday.getDate()
  ).padStart(2, '0')}`;
  if (isoDate === yIso) return `Ontem • ${br}`;

  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = WEEKDAY_NAMES[dt.getDay()] ?? '';
  return `${weekday} • ${br}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const monthIdx = Number(monthStr) - 1;
  const monthName = MONTH_NAMES[monthIdx] ?? monthStr;
  return `${monthName} ${yearStr}`;
}

export function shiftMonth(monthKey: string, delta: number): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const date = new Date(Number(yearStr), Number(monthStr) - 1 + delta, 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTrafficStatus(spent: number, limit: number): TrafficStatus {
  if (limit <= 0) {
    return spent > 0 ? 'red' : 'green';
  }
  const ratio = spent / limit;
  if (ratio <= 0.8) return 'green';
  if (ratio <= 1) return 'yellow';
  return 'red';
}
