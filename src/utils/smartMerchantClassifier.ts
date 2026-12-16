import { useCallback, useEffect, useState } from 'react';
import { Expense } from '../types';

export const MAX_BRAIN_STORAGE_KEY = 'meu-controle-max-brain-v1';
export const MAX_BRAIN_CHANGE_EVENT = 'meu-controle-max-brain-change';

export type WatchlistIconKey =
  | 'utensils'
  | 'car'
  | 'coffee'
  | 'shopping'
  | 'gamepad'
  | 'bag'
  | 'tv'
  | 'flame'
  | 'target'
  | 'fuel'
  | 'pill';

export type SmartDomainId =
  | 'fuel'
  | 'delivery'
  | 'ride_app'
  | 'online_shopping'
  | 'grocery'
  | 'dining'
  | 'pharmacy'
  | 'subscriptions';

export interface SmartDomainDefinition {
  id: SmartDomainId;
  label: string;
  shortLabel: string;
  shortChip: string;
  emoji: string;
  icon: WatchlistIconKey;
  priority: number;
  featuredInQuickChips: boolean;
  keywords: string[];
  excludeKeywords: string[];
  labelAliases: string[];
}

export interface MaxBrainMemory {
  learnedIncludes: Record<string, string[]>;
  learnedExcludes: Record<string, string[]>;
  includedExpenseIds?: Record<string, string[]>;
  excludedExpenseIds?: Record<string, string[]>;
}

export const SMART_DOMAIN_LIST: SmartDomainDefinition[] = [
  {
    id: 'fuel',
    label: 'Gasolina / Combustível',
    shortLabel: 'Gasolina',
    shortChip: '+ ⛽ Gasolina',
    emoji: '⛽',
    icon: 'fuel',
    priority: 80,
    featuredInQuickChips: true,
    keywords: [
      'gasolina',
      'combustivel',
      'combustiveis',
      'etanol',
      'alcool',
      'diesel',
      'gnv',
      'abastecimento',
      'abastece ai',
      'shell',
      'shell box',
      'ipiranga',
      'petrobras',
      'vibra',
      'vibra energia',
      'premmia',
      'posto',
      'auto posto',
      'autoposto',
      'postos',
      'ale combustiveis',
      'raizen',
      'br mania',
      'comercial moedense',
    ],
    excludeKeywords: [
      'imposto',
      'impostos',
      'posto de saude',
      'posto medico',
      'correios',
      'detran',
      'ipva',
      'iptu',
      'receita federal',
      'parking',
      'estacionamento',
    ],
    labelAliases: [
      'gasolina',
      'combustivel',
      'combustiveis',
      'posto',
      'postos',
      'etanol',
      'abastecimento',
    ],
  },
  {
    id: 'delivery',
    label: 'Delivery / Comida por App',
    shortLabel: 'Delivery',
    shortChip: '+ 🍔 Delivery',
    emoji: '🍔',
    icon: 'utensils',
    priority: 75,
    featuredInQuickChips: true,
    keywords: [
      'ifood',
      'ifd',
      'rappi',
      '99 food',
      '99food',
      'ze delivery',
      'aiqfome',
      'uber eats',
      'ubereats',
      'delivery',
      'james delivery',
    ],
    excludeKeywords: ['uber trip', '99app', '99pop'],
    labelAliases: ['ifood', 'delivery', 'comida por app', 'rappi', '99food', '99 food', 'ze delivery'],
  },
  {
    id: 'ride_app',
    label: 'Transporte por App',
    shortLabel: 'Transporte App',
    shortChip: '+ 🚗 Transporte',
    emoji: '🚗',
    icon: 'car',
    priority: 70,
    featuredInQuickChips: true,
    keywords: [
      'uber',
      'uber trip',
      '99app',
      '99pop',
      '99 corrida',
      '99 taxi',
      'indrive',
      'cabify',
      'blablacar',
      'buser',
    ],
    excludeKeywords: ['99 food', '99food', 'uber eats', 'ubereats', 'uber one'],
    labelAliases: ['uber', '99', 'transporte', 'transporte por app', 'uber / 99', 'corrida', 'indrive'],
  },
  {
    id: 'pharmacy',
    label: 'Farmácia & Saúde',
    shortLabel: 'Farmácia',
    shortChip: '+ 💊 Farmácia',
    emoji: '💊',
    icon: 'pill',
    priority: 65,
    featuredInQuickChips: false,
    keywords: [
      'drogaria',
      'farmacia',
      'araujo',
      'drogasil',
      'droga raia',
      'pacheco',
      'pague menos',
      'panvel',
      'ultrafarma',
      'sao paulo drogaria',
    ],
    excludeKeywords: [],
    labelAliases: ['farmacia', 'drogaria', 'saude', 'remedio', 'araujo', 'drogasil'],
  },
  {
    id: 'online_shopping',
    label: 'Compras Online',
    shortLabel: 'Compras Online',
    shortChip: '+ 📦 Online',
    emoji: '📦',
    icon: 'bag',
    priority: 60,
    featuredInQuickChips: true,
    keywords: [
      'amazon',
      'amzn',
      'mercado livre',
      'mercadolivre',
      'mlivre',
      'shopee',
      'shpp',
      'shein',
      'aliexpress',
      'temu',
      'magalu',
      'magazine luiza',
      'kabum',
      'pichau',
      'terabyte',
      'netshoes',
      'centauro',
      'americanas',
      'casas bahia',
      'mercado pago compras',
      'nuuvem',
      'steam',
      'epic games',
    ],
    excludeKeywords: ['prime video', 'amazon music', 'aws', 'mercado pago pix'],
    labelAliases: [
      'compras online',
      'online',
      'amazon',
      'shopee',
      'mercado livre',
      'mercadolivre',
      'shein',
      'aliexpress',
      'ecommerce',
    ],
  },
  {
    id: 'subscriptions',
    label: 'Assinaturas & Lazer',
    shortLabel: 'Assinaturas',
    shortChip: '+ 🎬 Assinaturas',
    emoji: '🎬',
    icon: 'tv',
    priority: 55,
    featuredInQuickChips: false,
    keywords: [
      'spotify',
      'netflix',
      'disney',
      'hbo',
      'max streaming',
      'prime video',
      'youtube',
      'apple com bill',
      'google brasil',
      'google play',
      'cinemark',
      'cineart',
      'uci',
      'ingresso',
      'sympla',
      'guiche web',
      'xbox',
      'playstation',
      'psn',
      'chatgpt',
      'openai',
    ],
    excludeKeywords: [],
    labelAliases: [
      'assinaturas',
      'assinatura',
      'streaming',
      'jogos',
      'jogos / lazer',
      'netflix',
      'spotify',
      'lazer',
    ],
  },
  {
    id: 'grocery',
    label: 'Mercado / Supermercado',
    shortLabel: 'Mercado',
    shortChip: '+ 🛒 Mercado',
    emoji: '🛒',
    icon: 'shopping',
    priority: 50,
    featuredInQuickChips: true,
    keywords: [
      'supermercado',
      'mercado',
      'atacadao',
      'assai',
      'carrefour',
      'supermercados bh',
      'supermercado bh',
      'epa',
      'verdemar',
      'apoio mineiro',
      'mart minas',
      'extra',
      'pao de acucar',
      'hortifruti',
      'sacolao',
      'acougue',
    ],
    excludeKeywords: ['mercado livre', 'mercadolivre', 'mercado pago', 'mercadopago'],
    labelAliases: ['mercado', 'supermercado', 'compras do mes', 'sacolao', 'hortifruti'],
  },
  {
    id: 'dining',
    label: 'Lanches, Restaurantes & Rolês',
    shortLabel: 'Lanches & Saídas',
    shortChip: '+ 🍕 Lanches',
    emoji: '🍕',
    icon: 'coffee',
    priority: 40,
    featuredInQuickChips: true,
    keywords: [
      'mc donalds',
      'mcdonalds',
      'burger king',
      'bk',
      'subway',
      'habibs',
      'madero',
      'outback',
      'pastel',
      'padaria',
      'lanchonete',
      'hamburgueria',
      'pizzaria',
      'pizza',
      'restaurante',
      'churrascaria',
      'acai',
      'sorveteria',
      'cafeteria',
      'starbucks',
      'bar do',
      'boteco',
      'pub',
      'cervejaria',
    ],
    excludeKeywords: [
      'barbearia',
      'barbeiro',
      'ifood',
      'ifd',
      'rappi',
      '99 food',
      '99food',
      'ze delivery',
      'aiqfome',
      'uber eats',
      'ubereats',
    ],
    labelAliases: [
      'lanches',
      'lanche',
      'lanches / cafe',
      'lanches & saidas',
      'cafe',
      'restaurante',
      'restaurantes',
      'roles',
      'padaria',
      'pizza',
    ],
  },
];

export const SMART_DOMAINS: Record<SmartDomainId, SmartDomainDefinition> = SMART_DOMAIN_LIST.reduce(
  (acc, domain) => {
    acc[domain.id] = domain;
    return acc;
  },
  {} as Record<SmartDomainId, SmartDomainDefinition>
);

const WHOLE_WORD_TERMS = new Set<string>([
  'ale',
  'br',
  'bk',
  'bh',
  '99',
  'ml',
  'uber',
  'epa',
  'pub',
  'ifd',
  'gnv',
  'aws',
  'hbo',
  'psn',
  'uci',
  'amzn',
  'shpp',
  'temu',
  'xbox',
  'acai',
  'extra',
]);

const BANK_PREFIX_PATTERNS: RegExp[] = [
  /^pagamento\s+de\s+pix\s+qr\s+code\s+/,
  /^pagamento\s+pix\s+qr\s+code\s+/,
  /^pagamento\s+de\s+pix\s+/,
  /^pagamento\s+pix\s+/,
  /^pix\s+enviado\s+/,
  /^pix\s+transf\s+/,
  /^pix\s+qrs\s+/,
  /^pix\s+qrc\s+/,
  /^compra\s+no\s+debito\s+/,
  /^compra\s+debito\s+/,
  /^compra\s+cartao\s+deb\s+/,
  /^compra\s+cartao\s+/,
  /^debito\s+automatico\s+/,
  /^deb\s+aut\s+/,
  /^int\s+pag\s+tit\s+/,
  /^rshop\s+/,
  /^sispag\s+/,
  /^(?:pag|mp|dl|ec|pg|ebn|pgto)\s+/,
];

function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeBasicText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normaliza textos de extratos bancários preservando o nome útil do estabelecimento
 * e removendo prefixos operacionais (Pix, Compra Débito, PAG*, etc.).
 */
export function normalizeMerchantText(raw: string): string {
  let text = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  // Remove prefixos de adquirente com asterisco antes de transformar '*' em espaço
  let prev = '';
  while (prev !== text) {
    prev = text;
    text = text.replace(/^(?:pag|mp|dl|ec|pg|ebn)\s*\*\s*/, '').trim();
  }

  text = text
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let changed = true;
  while (changed) {
    changed = false;
    for (const pattern of BANK_PREFIX_PATTERNS) {
      const next = text.replace(pattern, '').trim();
      if (next && next !== text) {
        text = next;
        changed = true;
      }
    }
  }

  return text;
}

/**
 * Extrai a assinatura estável de um estabelecimento para treinamento local do Max
 * (ex.: "COMPRA DÉBITO COMERCIAL MOEDENSE LT" -> "comercial moedense").
 */
export function extractMerchantSignature(description: string): string {
  const withoutDates = description.replace(
    /(?:^|[\s\-/])\d{1,2}\/\d{1,2}(?:\/\d{2,4})?(?=$|[\s\-/])/g,
    ' '
  );
  let cleaned = normalizeMerchantText(withoutDates)
    .replace(/\b\d{4,}\b/g, ' ')
    .replace(/\s+\d{1,3}$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  let changed = true;
  while (changed) {
    changed = false;
    const stripped = cleaned.replace(/\s+(?:s\s+a|ltda|ltd|lt|eireli|epp|me|sa)$/, '').trim();
    if (stripped.length >= 2 && stripped !== cleaned) {
      cleaned = stripped;
      changed = true;
    }
  }

  if (cleaned.length < 2) {
    return normalizeMerchantText(description).slice(0, 32);
  }

  return cleaned.split(' ').slice(0, 4).join(' ');
}

/**
 * Casa termos sem falsos positivos:
 * - Termos curtos/ambíguos (<= 4 chars ou em WHOLE_WORD_TERMS) e frases compostas exigem palavra inteira.
 * - Raízes seguras (>= 5 chars) casam por prefixo de palavra (POSTOESPERANCA casa com 'posto'; IMPOSTO nunca).
 */
export function matchSmartKeyword(normalizedText: string, keyword: string): boolean {
  const normKw = normalizeBasicText(keyword);
  if (!normKw || !normalizedText) return false;

  if (normKw.includes(' ') || normKw.length <= 4 || WHOLE_WORD_TERMS.has(normKw)) {
    return new RegExp(`(?:^|\\s)${escapeRegex(normKw)}(?:\\s|$)`).test(normalizedText);
  }

  return new RegExp(`(?:^|\\s)${escapeRegex(normKw)}`).test(normalizedText);
}

function emptyBrainMemory(): MaxBrainMemory {
  return {
    learnedIncludes: {},
    learnedExcludes: {},
    includedExpenseIds: {},
    excludedExpenseIds: {},
  };
}

function sanitizeRuleMap(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string[]> = {};
  for (const [key, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !Array.isArray(list)) continue;
    const cleanList = Array.from(
      new Set(
        list
          .map((entry) => String(entry || '').trim().toLowerCase())
          .filter((entry) => entry.length >= 2)
      )
    );
    if (cleanList.length > 0) {
      out[key] = cleanList;
    }
  }
  return out;
}

function sanitizeIdMap(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string[]> = {};
  for (const [key, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !Array.isArray(list)) continue;
    const cleanList = Array.from(
      new Set(list.map((entry) => String(entry || '').trim()).filter(Boolean))
    );
    if (cleanList.length > 0) {
      out[key] = cleanList;
    }
  }
  return out;
}

export function loadMaxBrainMemory(): MaxBrainMemory {
  if (typeof window === 'undefined') return emptyBrainMemory();
  try {
    const raw = window.localStorage.getItem(MAX_BRAIN_STORAGE_KEY);
    if (!raw) return emptyBrainMemory();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return emptyBrainMemory();
    return {
      learnedIncludes: sanitizeRuleMap(parsed.learnedIncludes),
      learnedExcludes: sanitizeRuleMap(parsed.learnedExcludes),
      includedExpenseIds: sanitizeIdMap(parsed.includedExpenseIds),
      excludedExpenseIds: sanitizeIdMap(parsed.excludedExpenseIds),
    };
  } catch {
    return emptyBrainMemory();
  }
}

export function saveMaxBrainMemory(memory: MaxBrainMemory): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized: MaxBrainMemory = {
      learnedIncludes: sanitizeRuleMap(memory.learnedIncludes),
      learnedExcludes: sanitizeRuleMap(memory.learnedExcludes),
      includedExpenseIds: sanitizeIdMap(memory.includedExpenseIds),
      excludedExpenseIds: sanitizeIdMap(memory.excludedExpenseIds),
    };
    window.localStorage.setItem(MAX_BRAIN_STORAGE_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent(MAX_BRAIN_CHANGE_EVENT));
  } catch {
    // ignora falha de armazenamento privado/quota
  }
}

function matchesSignatureRule(
  signature: string,
  normalizedText: string,
  rules: string[]
): boolean {
  for (const rule of rules) {
    const ruleSig = normalizeBasicText(rule);
    if (!ruleSig) continue;
    if (signature && signature === ruleSig) return true;
    if (ruleSig.length >= 3 && matchSmartKeyword(normalizedText, ruleSig)) return true;
  }
  return false;
}

export type TargetMatchSource =
  | 'manual_include'
  | 'learned_include'
  | 'keyword'
  | 'excluded'
  | 'none';

export interface TargetMatchEvaluation {
  matched: boolean;
  source: TargetMatchSource;
}

export function evaluateTargetMatch(params: {
  targetId: string;
  expenseId?: string;
  rawDescription: string;
  extraSearchText?: string;
  keywords: string[];
  excludeKeywords?: string[];
  memory?: MaxBrainMemory;
}): TargetMatchEvaluation {
  const {
    targetId,
    expenseId,
    rawDescription,
    extraSearchText,
    keywords,
    excludeKeywords = [],
    memory = emptyBrainMemory(),
  } = params;

  const normDescription = normalizeMerchantText(rawDescription);
  const signature = extractMerchantSignature(rawDescription);
  const fullSearchText = extraSearchText
    ? `${normDescription} ${normalizeBasicText(extraSearchText)}`.trim()
    : normDescription;

  // 1. Exclusões manuais ou aprendidas pelo Max (prioridade absoluta)
  const excludedIds = memory.excludedExpenseIds?.[targetId] ?? [];
  if (expenseId && excludedIds.includes(expenseId)) {
    return { matched: false, source: 'excluded' };
  }

  const learnedExcludes = memory.learnedExcludes[targetId] ?? [];
  if (
    learnedExcludes.length > 0 &&
    matchesSignatureRule(signature, normDescription, learnedExcludes)
  ) {
    return { matched: false, source: 'excluded' };
  }

  // 2. Inclusões manuais ou aprendidas pelo Max (sobrepõem excludeKeywords genéricas)
  const includedIds = memory.includedExpenseIds?.[targetId] ?? [];
  if (expenseId && includedIds.includes(expenseId)) {
    return { matched: true, source: 'manual_include' };
  }

  const learnedIncludes = memory.learnedIncludes[targetId] ?? [];
  if (
    learnedIncludes.length > 0 &&
    matchesSignatureRule(signature, normDescription, learnedIncludes)
  ) {
    return { matched: true, source: 'learned_include' };
  }

  // 3. excludeKeywords avaliadas sempre antes de keywords
  for (const exKw of excludeKeywords) {
    if (matchSmartKeyword(fullSearchText, exKw)) {
      return { matched: false, source: 'excluded' };
    }
  }

  // 4. Keywords inteligentes
  for (const kw of keywords) {
    if (matchSmartKeyword(fullSearchText, kw)) {
      return { matched: true, source: 'keyword' };
    }
  }

  return { matched: false, source: 'none' };
}

/**
 * Classifica um gasto em um único domínio vencedor dentre os 8 domínios inteligentes
 * (evitando contagem dupla em rankings automáticos e na retrospectiva).
 */
export function classifyExpenseSmartDomain(
  expense: Pick<Expense, 'id' | 'description'>,
  memory: MaxBrainMemory = loadMaxBrainMemory()
): SmartDomainDefinition | null {
  let winner: { domain: SmartDomainDefinition; score: number } | null = null;

  for (const domain of SMART_DOMAIN_LIST) {
    const res = evaluateTargetMatch({
      targetId: domain.id,
      expenseId: expense.id,
      rawDescription: expense.description,
      keywords: domain.keywords,
      excludeKeywords: domain.excludeKeywords,
      memory,
    });

    if (!res.matched) continue;

    const baseScore =
      res.source === 'manual_include' || res.source === 'learned_include' ? 200 : 100;
    const totalScore = baseScore + domain.priority;

    if (!winner || totalScore > winner.score) {
      winner = { domain, score: totalScore };
    }
  }

  return winner ? winner.domain : null;
}

export function detectSmartDomainFromLabel(label: string): SmartDomainDefinition | null {
  const norm = normalizeBasicText(label);
  if (!norm) return null;

  for (const domain of SMART_DOMAIN_LIST) {
    const candidates = [domain.label, domain.shortLabel, ...domain.labelAliases];
    for (const candidate of candidates) {
      const cleanCandidate = normalizeBasicText(candidate);
      if (!cleanCandidate) continue;
      if (
        norm === cleanCandidate ||
        matchSmartKeyword(norm, cleanCandidate) ||
        (norm.length >= 4 && cleanCandidate.includes(norm))
      ) {
        return domain;
      }
    }
  }

  return null;
}

function addUnique(list: string[] | undefined, value: string): string[] {
  const base = list ? [...list] : [];
  if (!base.includes(value)) base.push(value);
  return base;
}

function removeValue(list: string[] | undefined, value: string): string[] {
  return (list ?? []).filter((item) => item !== value);
}

/**
 * Ensina ao Max que um estabelecimento pertence ao hábito/domínio informado.
 */
export function teachMerchant(
  targetId: string,
  rawDescription: string,
  expenseId?: string
): { signature: string; undo: () => void } {
  const snapshot = loadMaxBrainMemory();
  const signature =
    extractMerchantSignature(rawDescription) || normalizeMerchantText(rawDescription);

  const next: MaxBrainMemory = {
    learnedIncludes: { ...snapshot.learnedIncludes },
    learnedExcludes: { ...snapshot.learnedExcludes },
    includedExpenseIds: { ...(snapshot.includedExpenseIds ?? {}) },
    excludedExpenseIds: { ...(snapshot.excludedExpenseIds ?? {}) },
  };

  if (signature) {
    next.learnedExcludes[targetId] = removeValue(next.learnedExcludes[targetId], signature);
    next.learnedIncludes[targetId] = addUnique(next.learnedIncludes[targetId], signature);
  }
  if (expenseId) {
    next.excludedExpenseIds![targetId] = removeValue(
      next.excludedExpenseIds![targetId],
      expenseId
    );
    next.includedExpenseIds![targetId] = addUnique(
      next.includedExpenseIds![targetId],
      expenseId
    );
  }

  saveMaxBrainMemory(next);

  return {
    signature: signature || rawDescription.trim(),
    undo: () => saveMaxBrainMemory(snapshot),
  };
}

/**
 * Ensina ao Max que um estabelecimento NÃO pertence ao hábito/domínio informado.
 */
export function rejectMerchant(
  targetId: string,
  rawDescription: string,
  expenseId?: string
): { signature: string; undo: () => void } {
  const snapshot = loadMaxBrainMemory();
  const signature =
    extractMerchantSignature(rawDescription) || normalizeMerchantText(rawDescription);

  const next: MaxBrainMemory = {
    learnedIncludes: { ...snapshot.learnedIncludes },
    learnedExcludes: { ...snapshot.learnedExcludes },
    includedExpenseIds: { ...(snapshot.includedExpenseIds ?? {}) },
    excludedExpenseIds: { ...(snapshot.excludedExpenseIds ?? {}) },
  };

  if (signature) {
    next.learnedIncludes[targetId] = removeValue(next.learnedIncludes[targetId], signature);
    next.learnedExcludes[targetId] = addUnique(next.learnedExcludes[targetId], signature);
  }
  if (expenseId) {
    next.includedExpenseIds![targetId] = removeValue(
      next.includedExpenseIds![targetId],
      expenseId
    );
    next.excludedExpenseIds![targetId] = addUnique(
      next.excludedExpenseIds![targetId],
      expenseId
    );
  }

  saveMaxBrainMemory(next);

  return {
    signature: signature || rawDescription.trim(),
    undo: () => saveMaxBrainMemory(snapshot),
  };
}

export function undoMerchantRule(targetId: string, signature: string): void {
  const normSig = signature.trim().toLowerCase();
  if (!normSig) return;
  const current = loadMaxBrainMemory();
  const next: MaxBrainMemory = {
    learnedIncludes: {
      ...current.learnedIncludes,
      [targetId]: removeValue(current.learnedIncludes[targetId], normSig),
    },
    learnedExcludes: {
      ...current.learnedExcludes,
      [targetId]: removeValue(current.learnedExcludes[targetId], normSig),
    },
    includedExpenseIds: { ...(current.includedExpenseIds ?? {}) },
    excludedExpenseIds: { ...(current.excludedExpenseIds ?? {}) },
  };
  saveMaxBrainMemory(next);
}

export function resetBrain(): void {
  saveMaxBrainMemory(emptyBrainMemory());
}

export function useMaxBrain() {
  const [memory, setMemory] = useState<MaxBrainMemory>(() => loadMaxBrainMemory());

  useEffect(() => {
    const sync = () => setMemory(loadMaxBrainMemory());
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === MAX_BRAIN_STORAGE_KEY) {
        sync();
      }
    };
    window.addEventListener(MAX_BRAIN_CHANGE_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(MAX_BRAIN_CHANGE_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const teach = useCallback((targetId: string, rawDescription: string, expenseId?: string) => {
    return teachMerchant(targetId, rawDescription, expenseId);
  }, []);

  const reject = useCallback((targetId: string, rawDescription: string, expenseId?: string) => {
    return rejectMerchant(targetId, rawDescription, expenseId);
  }, []);

  const undoRule = useCallback((targetId: string, signature: string) => {
    undoMerchantRule(targetId, signature);
  }, []);

  const reset = useCallback(() => {
    resetBrain();
  }, []);

  return {
    memory,
    teachMerchant: teach,
    rejectMerchant: reject,
    undoMerchantRule: undoRule,
    resetBrain: reset,
  };
}
