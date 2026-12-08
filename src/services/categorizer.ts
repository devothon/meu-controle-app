import {
  CategorizationResult,
  CategoryKey,
  CategoryRulesMap,
  PaymentMethod,
} from '../types';

/**
 * Converte para maiúsculas, remove acentos (NFD) e padroniza separadores em espaços
 * mantendo apenas caracteres úteis para avaliação sem falsos positivos.
 */
export function normalizeDescription(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9.*/-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Versão com pontuação convertida em espaço para casamento limpo por \b (word boundary) */
function toWordBoundaryTarget(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ITAU_AND_ACQUIRER_PREFIXES: RegExp[] = [
  /^RSHOP\s*-\s*/,
  /^RSHOP\s+/,
  /^PIX\s+TRANSF\s+/,
  /^PIX\s+QRS\s+/,
  /^PIX\s+QRC\s+/,
  /^PIX\s+ENVIADO\s+/,
  /^PIX\s+/,
  /^COMPRA\s+CARTAO\s+DEB\s+/,
  /^COMPRA\s+CARTAO\s+/,
  /^DEBITO\s+AUTOMATICO\s+/,
  /^DEB\s+AUT\s+/,
  /^INT\s+PAG\s+TIT\s+/,
  /^INT\s+/,
  /^SISPAG\s+/,
  /^PAG\s*\*\s*/,
  /^MP\s*\*\s*/,
  /^EBN\s*\*\s*/,
  /^DL\s*\*\s*/,
  /^EC\s*\*\s*/,
];

/**
 * Extrai a chave limpa do estabelecimento (ex.: "RSHOP-AMAZON BR-15/11" -> "AMAZON BR")
 * removendo prefixos do Itaú/maquininhas, datas e códigos numéricos longos.
 */
export function extractMerchantKey(raw: string): string {
  let cleaned = normalizeDescription(raw);

  // Remove prefixos encadeados (ex: "SISPAG PIX QRS SPOTIFY")
  let changed = true;
  while (changed) {
    changed = false;
    for (const prefixRegex of ITAU_AND_ACQUIRER_PREFIXES) {
      const next = cleaned.replace(prefixRegex, '').trim();
      if (next !== cleaned) {
        cleaned = next;
        changed = true;
      }
    }
  }

  cleaned = cleaned
    // Remove datas DD/MM ou DD/MM/YYYY no meio ou final (mesmo coladas com hífen: -15/11)
    .replace(/(?:^|[\s-])\d{1,2}\/\d{1,2}(?:\/\d{2,4})?(?=$|[\s-])/g, ' ')
    // Remove sequências numéricas longas de controle bancário (4+ dígitos)
    .replace(/\b\d{4,}\b/g, ' ')
    // Converte hífens/asteriscos/barras restantes em espaço
    .replace(/[^A-Z0-9\s]/g, ' ')
    // Remove números de 1 a 3 dígitos isolados no final (ex: parcelas/agência solta), preservando 99APP/99POP
    .replace(/\s+\d{1,3}$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 2) {
    return toWordBoundaryTarget(raw).slice(0, 32);
  }

  // Mantém até 4 termos principais para chave consistente mês a mês
  return cleaned.split(' ').slice(0, 4).join(' ');
}

/** Alias de compatibilidade com código existente */
export const extractRuleKey = extractMerchantKey;

function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compileBoundaryTerms(terms: string[]): Array<{ term: string; regex: RegExp }> {
  return terms.map((term) => {
    const cleanTerm = toWordBoundaryTarget(term);
    return {
      term,
      regex: new RegExp(`\\b${escapeRegex(cleanTerm)}\\b`, 'i'),
    };
  });
}

/**
 * Padrões de movimentações internas, aplicações, resgates e saldos
 * que NÃO devem entrar selecionados como gasto.
 */
export const IGNORED_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Aplicação automática / Investimento', regex: /\b(?:SAIDA\s+APLICACAO|APLICACAO|APLIC\s+AUT)\b/ },
  { label: 'Resgate de aplicação', regex: /\b(?:RESGATE|RESG\s+AUT)\b/ },
  { label: 'Investimento (CDB / RDB / Tesouro / Poupança)', regex: /\b(?:CDB\s+DI|CDB|RDB|POUPANCA|TESOURO|INVESTIMENTO)\b/ },
  { label: 'Rendimento em conta', regex: /\bREND(?:IMENTO|\s+PAGO)\b/ },
  { label: 'Estorno / Tarifa estornada', regex: /\b(?:TARIFA\s+ESTORNADA|ESTORNO)\b/ },
  { label: 'Linha de saldo bancário', regex: /\b(?:SALDO\s+ANTERIOR|SALDO\s+DO\s+DIA|SALDO\s+FINAL|SALDO\s+TOTAL|SALDO\s+DISPONIVEL|SALDO\s+EM\s+CONTA)\b|S\s+A\s+L\s+D\s+O/ },
  { label: 'Transferência entre contas próprias', regex: /\b(?:TRANSFERENCIA\s+ENTRE\s+CONTAS|TRANSF\s+MESMA\s+TITULARIDADE)\b/ },
  { label: 'Depósito / IOF', regex: /\b(?:DEPOSITO|IOF)\b/ },
];

export function checkIgnoredMovement(
  rawDescription: string,
  userIgnoredRules: string[] = []
): { ignored: boolean; reason?: string } {
  const merchantKey = extractMerchantKey(rawDescription);
  const wordTarget = toWordBoundaryTarget(rawDescription);

  // 1. Verifica lista "Ignorar sempre" do usuário
  for (const rawRule of userIgnoredRules) {
    const cleanRule = extractMerchantKey(rawRule) || toWordBoundaryTarget(rawRule);
    if (!cleanRule) continue;
    if (
      merchantKey === cleanRule ||
      (cleanRule.length >= 3 &&
        new RegExp(`\\b${escapeRegex(cleanRule)}\\b`).test(wordTarget))
    ) {
      return { ignored: true, reason: `Regra ignorada (${cleanRule})` };
    }
  }

  // 2. Verifica padrões bancários de aplicações, resgates e saldos
  for (const pat of IGNORED_PATTERNS) {
    if (pat.regex.test(wordTarget)) {
      return { ignored: true, reason: pat.label };
    }
  }

  return { ignored: false };
}

// Prioridade 2 — Padrões Bancários de Boletos e Débito Automático -> Contas Fixas
const PRIORITY_2_BILL_PATTERNS: Array<{ term: string; regex: RegExp }> = [
  ...compileBoundaryTerms([
    'BOLETO',
    'PAG TITULO',
    'PAGAMENTO TITULO',
    'PAGAMENTO DE BOLETO',
    'PAGAMENTO BOLETO',
    'PAGTO COBRANCA',
    'PAGTO BOLETO',
    'INT PAG TIT',
    'TITULO',
    'DEBITO AUTOMATICO',
    'DEB AUT',
    'CONCESSIONARIA',
    'DARF',
    'IPVA',
    'IPTU',
    'FATURA',
  ]),
  { term: 'DA (Débito Automático)', regex: /^DA\b/ },
];

// Prioridade 3A — Contas Fixas (Assinaturas recorrentes + Moradia, contas e educação)
// Avaliado ANTES de Lazer para que "AMAZON PRIME" / "PRIME VIDEO" caiam em Contas Fixas
const FIXED_DICTIONARY = [
  // Casos especiais com pontuação original
  { term: 'APPLE.COM/BILL', specialRawRegex: /APPLE\.COM\/BILL/i },
  ...compileBoundaryTerms([
    // Assinaturas e streaming
    'AMAZON PRIME',
    'PRIME VIDEO',
    'YOUTUBE PREMIUM',
    'GOOGLE ONE',
    'SMART FIT',
    'SMARTFIT',
    'SPOTIFY',
    'NETFLIX',
    'DISNEY',
    'HBO',
    'MAX',
    'ICLOUD',
    'CHATGPT',
    'OPENAI',
    'GYMPASS',
    'WELLHUB',
    'TOTALPASS',
    'ACADEMIA',
    'BLUEFIT',
    // Moradia, contas e educação
    'PLANO DE SAUDE',
    'LUZ',
    'ENERGIA',
    'CEMIG',
    'ENEL',
    'CPFL',
    'LIGHT',
    'AGUA',
    'COPASA',
    'SABESP',
    'SANEPAR',
    'GAS',
    'INTERNET',
    'FIBRA',
    'VIVO',
    'CLARO',
    'TIM',
    'OI',
    'ALUGUEL',
    'CONDOMINIO',
    'FACULDADE',
    'SENAI',
    'UNIVERSIDADE',
    'ESCOLA',
    'CURSO',
    'UNIMED',
    'SEGURO',
  ]).map((item) => ({ term: item.term, regex: item.regex })),
];

// Marketplaces multi-palavra com "MERCADO" avaliados antes da palavra isolada "MERCADO"
const LAZER_MARKETPLACE_PRIORITY = [
  { term: 'ML*', specialRawRegex: /\bML\s*\*/i },
  ...compileBoundaryTerms([
    'MERCADO LIVRE',
    'MERCADOLIVRE',
    'MERCADO PAGO',
    'MERCADOPAGO',
  ]),
];

// Prioridade 3B — Rotina (Alimentação do dia a dia, drogaria/saúde, combustível e transporte)
const ROUTINE_DICTIONARY = compileBoundaryTerms([
  // Comida e mercado
  'SUPERMERCADOS BH',
  'APOIO MINEIRO',
  'PAO DE ACUCAR',
  'SUPERMERCADO',
  'ATACADAO',
  'ASSAI',
  'CARREFOUR',
  'EPA',
  'VERDEMAR',
  'EXTRA',
  'MERCADO',
  'PADARIA',
  'PANIFICADORA',
  'ACOUGUE',
  'SACOLAO',
  'HORTIFRUTI',
  'RESTAURANTE',
  'ALMOCO',
  'MARMITA',
  'MARMITEX',
  'CANTINA',
  'REFEICAO',
  'CAFETERIA',
  'LANCHONETE',
  'ALIMENTOS',
  // Drogaria e saúde
  'PAGUE MENOS',
  'DROGARIA',
  'FARMACIA',
  'ARAUJO',
  'RAIA',
  'DROGASIL',
  'PACHECO',
  'PANVEL',
  'ULTRAFARMA',
  'DROGA',
  'LABORATORIO',
  'CLINICA',
  'DENTISTA',
  'EXAME',
  // Gasolina e transporte
  'AUTO POSTO',
  'ALE COMBUSTIVEIS',
  'POSTO BR',
  'SEM PARAR',
  'POSTO',
  'COMBUSTIVEL',
  'GASOLINA',
  'ETANOL',
  'SHELL',
  'IPIRANGA',
  'PETROBRAS',
  'UBER',
  '99APP',
  '99POP',
  'ONIBUS',
  'METRO',
  'PASSAGEM',
  'BILHETE',
  'RODOVIARIA',
  'ESTACIONAMENTO',
  'PEDAGIO',
]);

// Prioridade 3C — Lazer (E-commerce, vestuário, eletrônicos, delivery, rolês e jogos)
const LEISURE_DICTIONARY = compileBoundaryTerms([
  // Compras / E-commerce
  'MAGAZINE LUIZA',
  'CASAS BAHIA',
  'AMAZON',
  'SHOPEE',
  'SHEIN',
  'ALIEXPRESS',
  'MAGALU',
  'KABUM',
  'TERABYTE',
  'PICHAU',
  'AMERICANAS',
  'NETSHOES',
  'CENTAURO',
  'RENNER',
  'ZARA',
  'CEA',
  'RIACHUELO',
  'SHOPPING',
  // Delivery, saídas e entretenimento
  'ZE DELIVERY',
  'MC DONALDS',
  'BURGER KING',
  'IFOOD',
  'IFD',
  'RAPPI',
  'CINEMA',
  'CINEMARK',
  'CINEART',
  'INGRESSO',
  'SYMPLA',
  'EVENTIM',
  'STEAM',
  'PLAYSTATION',
  'XBOX',
  'NINTENDO',
  'RIOT',
  'PIZZARIA',
  'HAMBURGUERIA',
  'ACAI',
  'SORVETERIA',
  'MCDONALDS',
  'KFC',
  'SUBWAY',
  'OUTBACK',
  'CHOPERIA',
  'PUB',
  'BAR',
  'SHOW',
  'TEATRO',
]);

/**
 * Motor de categorização por ordem estrita de prioridade:
 * 1. Regras aprendidas pelo usuário (categoryRules) -> confidence: 'learned'
 * 2. Padrões bancários de boleto / débito automático -> Contas Fixas ('high')
 * 3. Dicionário refinado com word boundaries (\b) -> ('high')
 * 4. Fallback -> Rotina ('low')
 */
export function categorizeExpense(
  rawDescription: string,
  userRules: CategoryRulesMap = {}
): CategorizationResult {
  const rawNorm = normalizeDescription(rawDescription);
  const wordTarget = toWordBoundaryTarget(rawDescription);
  const merchantKey = extractMerchantKey(rawDescription);

  // Normaliza chaves salvas pelo usuário (compatível com chaves antigas em minúsculas)
  const normalizedEntries: Array<[string, CategoryKey]> = [];
  for (const [k, cat] of Object.entries(userRules)) {
    const cleanKey = extractMerchantKey(k) || toWordBoundaryTarget(k);
    if (cleanKey) {
      normalizedEntries.push([cleanKey, cat]);
    }
  }

  // PRIORIDADE 1: Regras Aprendidas pelo Usuário
  for (const [key, cat] of normalizedEntries) {
    if (key === merchantKey) {
      return { category: cat, confidence: 'learned', matchedRule: key };
    }
  }
  normalizedEntries.sort((a, b) => b[0].length - a[0].length);
  for (const [key, cat] of normalizedEntries) {
    if (
      key.length >= 3 &&
      (merchantKey.includes(key) ||
        new RegExp(`\\b${escapeRegex(key)}\\b`).test(wordTarget))
    ) {
      return { category: cat, confidence: 'learned', matchedRule: key };
    }
  }

  // PRIORIDADE 2: Padrões Bancários de Boletos e Débito Automático -> Contas Fixas
  for (const pat of PRIORITY_2_BILL_PATTERNS) {
    if (pat.regex.test(wordTarget)) {
      return { category: 'fixas', confidence: 'high', matchedRule: pat.term };
    }
  }

  // PRIORIDADE 3: Dicionário Refinado com Word Boundaries (\b)
  // 3.1 Contas Fixas primeiro (garante "AMAZON PRIME" -> Contas Fixas antes de "AMAZON" -> Lazer)
  for (const entry of FIXED_DICTIONARY) {
    if ('specialRawRegex' in entry && entry.specialRawRegex) {
      if (entry.specialRawRegex.test(rawNorm)) {
        return { category: 'fixas', confidence: 'high', matchedRule: entry.term };
      }
    } else if ('regex' in entry && entry.regex && entry.regex.test(wordTarget)) {
      return { category: 'fixas', confidence: 'high', matchedRule: entry.term };
    }
  }

  // 3.2 Marketplaces multi-palavra com "MERCADO" (ex: "MERCADO LIVRE") antes de "MERCADO" isolado
  for (const entry of LAZER_MARKETPLACE_PRIORITY) {
    if ('specialRawRegex' in entry && entry.specialRawRegex) {
      if (entry.specialRawRegex.test(rawNorm)) {
        return { category: 'lazer', confidence: 'high', matchedRule: entry.term };
      }
    } else if ('regex' in entry && entry.regex && entry.regex.test(wordTarget)) {
      return { category: 'lazer', confidence: 'high', matchedRule: entry.term };
    }
  }

  // 3.3 Lazer (e-commerce, delivery, entretenimento)
  for (const entry of LEISURE_DICTIONARY) {
    if (entry.regex.test(wordTarget)) {
      return { category: 'lazer', confidence: 'high', matchedRule: entry.term };
    }
  }

  // 3.4 Rotina (mercado, padaria, drogaria, combustível, transporte)
  for (const entry of ROUTINE_DICTIONARY) {
    if (entry.regex.test(wordTarget)) {
      return { category: 'rotina', confidence: 'high', matchedRule: entry.term };
    }
  }

  // PRIORIDADE 4: Fallback com baixa confiança para revisão rápida do usuário
  return { category: 'rotina', confidence: 'low' };
}

export function categorizeDescription(
  description: string,
  userRules: CategoryRulesMap = {}
): CategoryKey {
  return categorizeExpense(description, userRules).category;
}

export function inferPaymentMethod(rawDescription: string): PaymentMethod {
  const wordTarget = toWordBoundaryTarget(rawDescription);
  if (/\bPIX\b/.test(wordTarget)) return 'Pix';
  if (/\b(?:CREDITO|CARTAO\s+CRED|PARC\s+\d{1,2})\b/.test(wordTarget)) return 'Crédito';
  if (
    /\b(?:BOLETO|PAG\s+TITULO|PAGAMENTO\s+TITULO|PAGAMENTO\s+DE\s+BOLETO|PAGAMENTO\s+BOLETO|PAGTO\s+COBRANCA|INT\s+PAG\s+TIT|TITULO|DARF|IPVA|IPTU|FATURA)\b/.test(
      wordTarget
    )
  ) {
    return 'Boleto';
  }
  if (/\b(?:SAQUE|DINHEIRO|BANCO24HORAS)\b/.test(wordTarget)) {
    return 'Dinheiro';
  }
  return 'Débito';
}

export function prettifyBankDescription(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}
