import { RatesData } from '../types';

const BRASIL_API_TAXAS_URL = 'https://brasilapi.com.br/api/taxas/v1';
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_FALLBACK_RATES: RatesData = {
  cdi: 14.15,
  selic: 14.25,
  updatedAt: new Date().toISOString(),
  source: 'fallback',
};

interface BrasilApiRateItem {
  nome: string;
  valor: number;
}

export function shouldRefreshRates(rates?: RatesData): boolean {
  if (!rates) return true;
  if (rates.source === 'fallback') return true;
  if (rates.source === 'manual') return false;
  const ts = Date.parse(rates.updatedAt);
  if (!Number.isFinite(ts)) return true;
  return Date.now() - ts > TWENTY_FOUR_HOURS_MS;
}

export async function fetchCurrentRates(): Promise<RatesData> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(BRASIL_API_TAXAS_URL, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      throw new Error(`Erro HTTP ${res.status}`);
    }

    const list = (await res.json()) as BrasilApiRateItem[];
    if (!Array.isArray(list)) {
      throw new Error('Resposta inesperada da API de taxas.');
    }

    let cdi: number | undefined;
    let selic: number | undefined;

    for (const item of list) {
      const name = String(item.nome || '').trim().toUpperCase();
      if (name === 'CDI' && typeof item.valor === 'number') {
        cdi = item.valor;
      } else if (name === 'SELIC' && typeof item.valor === 'number') {
        selic = item.valor;
      }
    }

    if (typeof cdi !== 'number' && typeof selic === 'number') {
      cdi = Math.max(0, Number((selic - 0.1).toFixed(2)));
    }
    if (typeof selic !== 'number' && typeof cdi === 'number') {
      selic = Number((cdi + 0.1).toFixed(2));
    }

    if (typeof cdi !== 'number' || typeof selic !== 'number') {
      throw new Error('Taxas CDI/Selic não encontradas na resposta.');
    }

    return {
      cdi,
      selic,
      updatedAt: new Date().toISOString(),
      source: 'api',
    };
  } finally {
    window.clearTimeout(timeout);
  }
}
