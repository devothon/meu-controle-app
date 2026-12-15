import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  CategoryKey,
  CategoryRulesMap,
  ConfidenceLevel,
  Expense,
  ExtraIncome,
  IncomeTag,
  PaymentMethod,
  RecurringExpense,
} from '../types';
import {
  findMatchingPendingExpense,
  inferIncomeTagFromDescription,
} from '../utils/budgetMath';
import {
  categorizeExpense,
  checkIgnoredMovement,
  extractMerchantKey,
  inferPaymentMethod,
  normalizeDescription,
  prettifyBankDescription,
} from './categorizer';

export interface MatchedPendingSummary {
  id: string;
  description: string;
  currentAmount: number;
  isEstimated?: boolean;
}

export interface ParsedStatementItem {
  tempId: string;
  selected: boolean;
  autoIgnored: boolean;
  ignoreReason?: string;
  date: string; // YYYY-MM-DD
  description: string;
  rawDescription: string;
  merchantKey: string;
  amount: number;
  category: CategoryKey;
  confidence: ConfidenceLevel;
  matchedRule?: string;
  paymentMethod: PaymentMethod;
  importHash: string;
  matchedPendingExpense?: MatchedPendingSummary;
  reconcileEnabled?: boolean;
}

export interface ParsedIncomeStatementItem {
  tempId: string;
  selected: boolean;
  date: string; // YYYY-MM-DD
  description: string;
  rawDescription: string;
  amount: number;
  tag: IncomeTag;
  importHash: string;
}

export interface StatementParseResult {
  format: 'OFX' | 'CSV' | 'PDF';
  items: ParsedStatementItem[];
  incomeItems: ParsedIncomeStatementItem[];
  ignoredDuplicates: number;
  rawSampleLines?: string[];
}

const MAX_STATEMENT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const PT_MONTH_MAP: Record<string, string> = {
  JAN: '01',
  FEV: '02',
  MAR: '03',
  ABR: '04',
  MAI: '05',
  JUN: '06',
  JUL: '07',
  AGO: '08',
  SET: '09',
  OUT: '10',
  NOV: '11',
  DEZ: '12',
};

/**
 * ALGORITMO DE HASH PRESERVADO 100% INTOCADO (garante compatibilidade com Postgres e IndexedDB)
 */
function hashDeterministic(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 5381;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 = Math.imul(h2, 33) ^ ch;
  }
  return `stmt-${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}`;
}

function decodeSmartBuffer(buffer: ArrayBuffer): string {
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true });
    return utf8.decode(buffer);
  } catch {
    const latin1 = new TextDecoder('iso-8859-1');
    return latin1.decode(buffer);
  }
}

function parseFlexibleNumber(raw: string): number | null {
  let cleaned = raw.trim();
  if (!cleaned) return null;

  let trailingNegative = false;
  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    trailingNegative = true;
    cleaned = cleaned.slice(1, -1).trim();
  }

  if (cleaned.endsWith('-')) {
    trailingNegative = true;
    cleaned = cleaned.slice(0, -1).trim();
  } else if (/\s+[dD]$/.test(cleaned)) {
    trailingNegative = true;
    cleaned = cleaned.replace(/\s+[dD]$/, '').trim();
  } else if (cleaned.endsWith('+')) {
    cleaned = cleaned.slice(0, -1).trim();
  } else if (/\s+[cC]$/.test(cleaned)) {
    cleaned = cleaned.replace(/\s+[cC]$/, '').trim();
  }

  cleaned = cleaned.replace(/[R$\s+]/g, '');

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    cleaned = cleaned.replace(',', '.');
  }

  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return trailingNegative ? -Math.abs(num) : num;
}

function parseDateToISO(raw: string, fallbackYear: number): string | null {
  const trimmed = raw.trim();

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  const brFull = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(trimmed);
  if (brFull) {
    const d = brFull[1].padStart(2, '0');
    const m = brFull[2].padStart(2, '0');
    const y = brFull[3].length === 2 ? `20${brFull[3]}` : brFull[3];
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  const brShort = /^(\d{1,2})\/(\d{1,2})$/.exec(trimmed);
  if (brShort) {
    const d = brShort[1].padStart(2, '0');
    const m = brShort[2].padStart(2, '0');
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${fallbackYear}-${m}-${d}`;
    }
  }

  const ptMonthMatch =
    /^(\d{1,2})\s+(?:de\s+)?(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)(?:\s+(?:de\s+)?(\d{2,4}))?$/i.exec(
      trimmed
    );
  if (ptMonthMatch) {
    const d = ptMonthMatch[1].padStart(2, '0');
    const m = PT_MONTH_MAP[ptMonthMatch[2].toUpperCase()];
    const rawYear = ptMonthMatch[3];
    const y = rawYear
      ? rawYear.length === 2
        ? `20${rawYear}`
        : rawYear
      : String(fallbackYear);
    if (m && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  return null;
}

export interface RawExtractedTx {
  date: string;
  description: string;
  amount: number;
  fitId?: string;
}

export interface RawSplitExtractions {
  debits: RawExtractedTx[];
  credits: RawExtractedTx[];
}

function extractOfxTag(block: string, tag: string): string {
  const xmlRegex = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const xmlMatch = xmlRegex.exec(block);
  if (xmlMatch) return xmlMatch[1].trim();

  const sgmlRegex = new RegExp(`<${tag}>([^\\r\\n<]+)`, 'i');
  const sgmlMatch = sgmlRegex.exec(block);
  return sgmlMatch ? sgmlMatch[1].trim() : '';
}

function parseOfxContent(content: string): RawSplitExtractions {
  const debits: RawExtractedTx[] = [];
  const credits: RawExtractedTx[] = [];
  const parts = content.split(/<STMTTRN>/i).slice(1);

  for (const part of parts) {
    const block = part.split(/<\/STMTTRN>/i)[0] ?? part;
    const dtPosted = extractOfxTag(block, 'DTPOSTED');
    const trnAmtStr = extractOfxTag(block, 'TRNAMT');
    const memo = extractOfxTag(block, 'MEMO');
    const name = extractOfxTag(block, 'NAME');
    const fitId = extractOfxTag(block, 'FITID');

    const dtDigits = dtPosted.replace(/\D/g, '');
    if (dtDigits.length < 8) continue;
    const date = `${dtDigits.slice(0, 4)}-${dtDigits.slice(4, 6)}-${dtDigits.slice(6, 8)}`;

    const signedVal = parseFlexibleNumber(trnAmtStr);
    if (signedVal === null || signedVal === 0) continue;

    const desc = prettifyBankDescription(memo || name || 'Lançamento no extrato');
    if (desc.length < 2) continue;

    const tx: RawExtractedTx = {
      date,
      description: desc,
      amount: Number(Math.abs(signedVal).toFixed(2)),
      fitId: fitId || undefined,
    };

    if (signedVal < 0) {
      debits.push(tx);
    } else {
      credits.push(tx);
    }
  }

  return { debits, credits };
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function parseCsvContent(content: string, fallbackYear: number): RawSplitExtractions {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return { debits: [], credits: [] };

  const sample = lines.slice(0, 8).join('\n');
  const semicolons = (sample.match(/;/g) || []).length;
  const commas = (sample.match(/,/g) || []).length;
  const tabs = (sample.match(/\t/g) || []).length;
  const delimiter = tabs > semicolons && tabs > commas ? '\t' : semicolons >= commas ? ';' : ',';

  const debits: RawExtractedTx[] = [];
  const credits: RawExtractedTx[] = [];

  for (const line of lines) {
    const cols = splitCsvLine(line, delimiter).map((c) => c.replace(/^"|"$/g, '').trim());
    if (cols.length < 2) continue;

    let dateIso: string | null = null;
    let dateIdx = -1;
    for (let i = 0; i < cols.length; i++) {
      const parsedDate = parseDateToISO(cols[i], fallbackYear);
      if (parsedDate) {
        dateIso = parsedDate;
        dateIdx = i;
        break;
      }
    }
    if (!dateIso) continue;

    let signedAmount: number | null = null;
    let amountIdx = -1;
    for (let i = cols.length - 1; i >= 0; i--) {
      if (i === dateIdx) continue;
      if (!/\d/.test(cols[i])) continue;
      const candidate = parseFlexibleNumber(cols[i]);
      if (candidate !== null && (/[.,]/.test(cols[i]) || cols.length <= 3)) {
        signedAmount = candidate;
        amountIdx = i;
        break;
      }
    }

    if (signedAmount === null || signedAmount === 0) continue;

    const descParts = cols.filter(
      (val, idx) => idx !== dateIdx && idx !== amountIdx && val.length > 0
    );
    const desc = prettifyBankDescription(descParts.join(' - ') || 'Lançamento importado');
    if (desc.length < 2) continue;

    const tx: RawExtractedTx = {
      date: dateIso,
      description: desc,
      amount: Number(Math.abs(signedAmount).toFixed(2)),
    };

    if (signedAmount < 0) {
      debits.push(tx);
    } else {
      credits.push(tx);
    }
  }

  return { debits, credits };
}

/** Mascara CPF, CNPJ, e-mail e sequências numéricas de conta para amostra diagnóstica segura */
export function maskSensitiveSampleLine(line: string): string {
  return line
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '***.***.***-**')
    .replace(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, '**.***.***/****-**')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '***@***')
    .replace(/\b\d{11}\b/g, '***********')
    .replace(/\b\d{4,}-\d\b/g, '****-*')
    .replace(/\b\d{5,}\b/g, '*****');
}

function normalizePdfLine(line: string): string {
  return line
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

const DATE_RANGE_HEADER_REGEX =
  /^\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\s*(?:a|ate|até|-)\s*\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b/i;

const LEADING_DATE_REGEX =
  /^(\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|\d{1,2}\s+(?:de\s+)?(?:JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)(?:\s+(?:de\s+)?\d{2,4})?)(?=\s|$|[-•|])/i;

const LEADING_TIME_REGEX = /^(?:(?:as|às)\s+|\s*[-•|]\s*)?(\d{2}:\d{2}(?::\d{2})?h?)\b/i;

const NOISE_HEADER_LINE_REGEX =
  /^(?:data\s+hora|data\s+historico|data\s+histórico|data\s+descri|pagina\s+\d|página\s+\d|extrato\s+(?:de|da|do)\s+|movimenta[çc][õo]es\s+do\s+per[ií]odo|emitido\s+em)/i;

// Captura qualquer valor monetário brasileiro (ex.: - R$ 1.250,50, R$ -45,90, (45,90), 21,90-, 45,90 D, + R$ 150,00, 1.800,00 C)
// Exige ausência de espaço após +/- quando NÃO houver "R$" para não confundir hífen separador ("Pix - 45,90") com sinal negativo.
const MONEY_TOKEN_REGEX =
  /(?:\(\s*(?:R\$\s*)?((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})\s*\)|([+-])\s*R\$\s*([+-])?\s*((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})(?:([+-])|\s+([DCdc])\b)?|R\$\s*([+-]\s*)?((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})(?:([+-])|\s+([DCdc])\b)?|([+-])?((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})(?:([+-])|\s+([DCdc])\b)?)(?!\s*%|\d)/g;

interface ParsedMoneyToken {
  raw: string;
  start: number;
  end: number;
  absAmount: number;
  explicitSign: -1 | 0 | 1;
}

function extractMoneyTokens(text: string): ParsedMoneyToken[] {
  const tokens: ParsedMoneyToken[] = [];
  const regex = new RegExp(MONEY_TOKEN_REGEX.source, 'g');
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const start = match.index;
    const end = start + raw.length;

    // Garante que não capturou apenas parte final de número/código colado antes (ex.: "COD123,45")
    if (start > 0 && /[A-Za-z0-9]/.test(text[start - 1])) {
      continue;
    }

    let numberStr = '';
    let explicitSign: -1 | 0 | 1 = 0;

    if (match[1]) {
      // Forma (45,90) ou (R$ 45,90)
      numberStr = match[1];
      explicitSign = -1;
    } else if (match[4]) {
      // Forma [+-]\s*R$ ...
      numberStr = match[4];
      const signChars = [match[2], match[3], match[5], match[6]].filter(Boolean).join('');
      if (/[+-]|^[DCdc]$/.test(signChars)) {
        explicitSign = /[-Dd]/.test(signChars) ? -1 : 1;
      }
    } else if (match[8]) {
      // Forma R$ [+-]? ...
      numberStr = match[8];
      const signChars = [match[7], match[9], match[10]].filter(Boolean).join('');
      if (signChars) {
        explicitSign = /[-Dd]/.test(signChars) ? -1 : 1;
      }
    } else if (match[12]) {
      // Forma decimal puro [+-]? 45,90 [-/+/D/C]?
      numberStr = match[12];
      const signChars = [match[11], match[13], match[14]].filter(Boolean).join('');
      if (signChars) {
        explicitSign = /[-Dd]/.test(signChars) ? -1 : 1;
      }
    }

    const parsedAbs = parseFlexibleNumber(numberStr);
    if (parsedAbs === null || parsedAbs <= 0) continue;

    tokens.push({
      raw,
      start,
      end,
      absAmount: Number(Math.abs(parsedAbs).toFixed(2)),
      explicitSign,
    });
  }

  return tokens;
}

function hasMonetaryValue(text: string): boolean {
  return extractMoneyTokens(text).length > 0;
}

function extractLeadingDate(
  line: string,
  fallbackYear: number
): { dateIso: string; rest: string } | null {
  if (DATE_RANGE_HEADER_REGEX.test(line)) return null;
  const match = LEADING_DATE_REGEX.exec(line);
  if (!match) return null;

  const dateIso = parseDateToISO(match[1], fallbackYear);
  if (!dateIso) return null;

  const rest = line.slice(match[0].length).trim();
  return { dateIso, rest };
}

function stripLeadingTime(text: string): string {
  return text.replace(LEADING_TIME_REGEX, '').replace(/^[\s\-•|:]+/, '').trim();
}

const PURE_BALANCE_LINE_REGEX =
  /^(?:SALDO|SALDO\s+(?:ANTERIOR|DO\s+DIA|FINAL|INICIAL|ATUAL|TOTAL|DISPONIVEL|EM\s+CONTA|BLOQUEADO))(?:\s+.*)?$/i;

const PDF_CREDIT_CONTEXT_REGEX =
  /\b(?:PIX\s+RECEBIDO|TRANSF(?:ERENCIA)?\s+RECEBIDA|TED\s+RECEBIDA|DOC\s+RECEBIDO|VALOR\s+RECEBIDO|RECEBIMENTO|CREDITO\s+SALARIO|REMUNERACAO|SALARIO|PROVENTOS|DEPOSITO|CASHBACK|REEMBOLSO|ESTORNO|DEVOLUCAO)\b/;

const PDF_DEBIT_CONTEXT_REGEX =
  /\b(?:PIX\s+ENVIADO|ENVIO\s+PIX|TRANSF(?:ERENCIA)?\s+ENVIADA|PAGAMENTO|PAGTO|PAG\s+TITULO|INT\s+PAG|COMPRA|RSHOP|DEBITO|DEB\s+AUT|SAQUE|BOLETO|TARIFA|IOF|ANUIDADE|FATURA|RECARGA|ASSINATURA|QR\s+CODE)\b/;

const CREDIT_CARD_INVOICE_HEADER_REGEX =
  /\b(?:FATURA\s+(?:DO\s+)?CARTAO|FATURA\s+PICPAY|PICPAY\s+CARD|FATURA\s+MENSAL|FATURA\s+FECHADA|LIMITE\s+TOTAL|LIMITE\s+DE\s+CREDITO|PAGAMENTO\s+MINIMO|RESUMO\s+DA\s+FATURA|TOTAL\s+DA\s+FATURA|VENCIMENTO\s+DA\s+FATURA|CARTAO\s+DE\s+CREDITO)\b/;

const INVOICE_SELF_PAYMENT_REGEX =
  /\b(?:PAGAMENTO\s+(?:DE\s+|DA\s+)?FATURA|PAGAMENTO\s+RECEBIDO|CREDITO\s+DE\s+FATURA|PAGAMENTO\s+EFETUADO\s+FATURA)\b/;

interface PdfCandidateTx {
  dateIso: string;
  description: string;
  absAmount: number;
  explicitSign: -1 | 0 | 1;
}

/**
 * Parser multibanco de linhas extraídas de PDF (Itaú, PicPay, Nubank, Inter, etc.).
 * Exportado para testes unitários mantendo `importHash` de Itaú 100% compatível.
 */
export function parsePdfTextLines(
  rawLines: string[],
  fallbackYear: number
): RawSplitExtractions {
  const lines = rawLines.map(normalizePdfLine).filter((l) => l.length > 0);
  if (lines.length === 0) return { debits: [], credits: [] };

  const headerSample = normalizeDescription(lines.slice(0, 40).join(' '));
  const isCreditCardInvoice = CREDIT_CARD_INVOICE_HEADER_REGEX.test(headerSample);

  // Detecta o ano predominante do documento (preferindo datas completas DD/MM/202X)
  let detectedYear = fallbackYear;
  for (const line of lines) {
    const fullDateYear = /\b\d{1,2}[/.-]\d{1,2}[/.-](202\d)\b/.exec(line);
    if (fullDateYear) {
      detectedYear = Number(fullDateYear[1]);
      break;
    }
  }
  if (detectedYear === fallbackYear) {
    for (const line of lines) {
      const anyYear = /\b(202\d)\b/.exec(line);
      if (anyYear) {
        detectedYear = Number(anyYear[1]);
        break;
      }
    }
  }

  // Etapa 1: Costura linhas quebradas (ex.: PicPay/Nubank que separam data+hora, descrição e valor em 2-3 linhas)
  const stitchedRecords: Array<{ dateIso: string; remainder: string }> = [];
  let lastSeenDateIso: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (DATE_RANGE_HEADER_REGEX.test(line) || NOISE_HEADER_LINE_REGEX.test(line)) {
      continue;
    }

    const leading = extractLeadingDate(line, detectedYear);
    if (leading) {
      let combinedRest = leading.rest;
      let lastConsumedIdx = i;

      if (!hasMonetaryValue(combinedRest)) {
        for (let j = i + 1; j < lines.length && j <= i + 3; j++) {
          const nextLine = lines[j];
          if (DATE_RANGE_HEADER_REGEX.test(nextLine)) break;
          if (extractLeadingDate(nextLine, detectedYear)) break;
          if (NOISE_HEADER_LINE_REGEX.test(nextLine)) {
            lastConsumedIdx = j;
            continue;
          }
          combinedRest = `${combinedRest} ${nextLine}`.trim();
          lastConsumedIdx = j;
          if (hasMonetaryValue(combinedRest)) {
            break;
          }
        }
      }
      i = lastConsumedIdx;

      if (hasMonetaryValue(combinedRest)) {
        lastSeenDateIso = leading.dateIso;
        stitchedRecords.push({ dateIso: leading.dateIso, remainder: combinedRest });
      } else if (combinedRest.replace(/\d{2}:\d{2}(?::\d{2})?/g, '').trim().length <= 4) {
        // Cabeçalho de seção por data (ex.: "14/12/2026" sozinho acima das transações daquele dia)
        lastSeenDateIso = leading.dateIso;
      }
      continue;
    }

    // Linha começa apenas com horário (HH:MM[:SS]) sob um cabeçalho de data anterior
    if (lastSeenDateIso && LEADING_TIME_REGEX.test(line)) {
      let combinedRest = line;
      let lastConsumedIdx = i;
      if (!hasMonetaryValue(combinedRest)) {
        for (let j = i + 1; j < lines.length && j <= i + 2; j++) {
          const nextLine = lines[j];
          if (
            DATE_RANGE_HEADER_REGEX.test(nextLine) ||
            extractLeadingDate(nextLine, detectedYear) ||
            LEADING_TIME_REGEX.test(nextLine)
          ) {
            break;
          }
          combinedRest = `${combinedRest} ${nextLine}`.trim();
          lastConsumedIdx = j;
          if (hasMonetaryValue(combinedRest)) break;
        }
      }
      i = lastConsumedIdx;

      if (hasMonetaryValue(combinedRest)) {
        stitchedRecords.push({ dateIso: lastSeenDateIso, remainder: combinedRest });
      }
    }
  }

  // Etapa 2: Extrai tokens monetários, aplica regra anti-saldo e limpa descrição
  const candidates: PdfCandidateTx[] = [];
  let docExplicitDebits = 0;
  let docExplicitCredits = 0;

  for (const rec of stitchedRecords) {
    const withoutTime = stripLeadingTime(rec.remainder);
    const tokens = extractMoneyTokens(withoutTime);
    if (tokens.length === 0) continue;

    // Regra anti-saldo: em linhas com 2+ valores (ex.: Valor + Saldo do dia), usa o PRIMEIRO
    const primaryToken = tokens[0];

    // Remove TODOS os tokens monetários para limpar descrição (inclusive o saldo final)
    let descRaw = '';
    let cursor = 0;
    for (const tok of tokens) {
      descRaw += withoutTime.slice(cursor, tok.start);
      cursor = tok.end;
    }
    descRaw += withoutTime.slice(cursor);

    const cleanedDesc = prettifyBankDescription(
      descRaw.replace(/^[\s\-•|:]+|[\s\-•|:]+$/g, '')
    );

    if (cleanedDesc.length < 2) continue;

    const normForBalanceCheck = normalizeDescription(cleanedDesc);
    if (PURE_BALANCE_LINE_REGEX.test(normForBalanceCheck)) continue;

    if (primaryToken.explicitSign === -1) docExplicitDebits++;
    if (primaryToken.explicitSign === 1) docExplicitCredits++;

    candidates.push({
      dateIso: rec.dateIso,
      description: cleanedDesc,
      absAmount: primaryToken.absAmount,
      explicitSign: primaryToken.explicitSign,
    });
  }

  // Etapa 3: Resolve sinal final (convenção de fatura de cartão vs. extrato de conta corrente)
  const debits: RawExtractedTx[] = [];
  const credits: RawExtractedTx[] = [];

  for (const cand of candidates) {
    const normDesc = normalizeDescription(cand.description);

    // Em faturas de cartão, ignora pagamento da própria fatura para não duplicar com o extrato da conta
    if (isCreditCardInvoice && INVOICE_SELF_PAYMENT_REGEX.test(normDesc)) {
      continue;
    }

    let finalSign: -1 | 1;

    if (isCreditCardInvoice) {
      // Em fatura de cartão (PicPay Card, Nubank, Itaú): compras vêm sem sinal (ou +) e estornos/créditos vêm com '-'
      if (cand.explicitSign === -1) {
        finalSign = 1;
      } else if (PDF_CREDIT_CONTEXT_REGEX.test(normDesc)) {
        finalSign = 1;
      } else {
        finalSign = -1;
      }
    } else if (cand.explicitSign !== 0) {
      finalSign = cand.explicitSign;
    } else {
      if (PDF_CREDIT_CONTEXT_REGEX.test(normDesc)) {
        finalSign = 1;
      } else if (PDF_DEBIT_CONTEXT_REGEX.test(normDesc)) {
        finalSign = -1;
      } else if (docExplicitDebits > 0 && docExplicitCredits === 0) {
        // Convenção Itaú/Bradesco: saídas vêm com '-' e entradas vêm sem sinal
        finalSign = 1;
      } else {
        finalSign = -1;
      }
    }

    const tx: RawExtractedTx = {
      date: cand.dateIso,
      description: cand.description,
      amount: cand.absAmount,
    };

    if (finalSign < 0) {
      debits.push(tx);
    } else {
      credits.push(tx);
    }
  }

  return { debits, credits };
}

async function parsePdfBuffer(
  buffer: ArrayBuffer,
  fallbackYear: number
): Promise<{ extracted: RawSplitExtractions; rawSampleLines: string[] }> {
  let pdfjs: typeof import('pdfjs-dist');
  try {
    pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  } catch {
    throw new Error(
      'Não foi possível iniciar o leitor de PDF neste navegador. Tente atualizar a página ou exportar em OFX/CSV.'
    );
  }

  let pdf: import('pdfjs-dist').PDFDocumentProxy;
  try {
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
    pdf = await loadingTask.promise;
  } catch (err) {
    const errName =
      err && typeof err === 'object' && 'name' in err
        ? String((err as { name: unknown }).name)
        : '';
    const errMsg = err instanceof Error ? err.message : String(err ?? '');

    if (errName === 'PasswordException' || /password/i.test(errMsg)) {
      throw new Error(
        'Este PDF está protegido por senha. No aplicativo do banco, salve ou exporte o extrato sem senha (ou em OFX/CSV) e tente novamente.'
      );
    }
    if (errName === 'InvalidPDFException' || /invalid pdf/i.test(errMsg)) {
      throw new Error(
        'Este arquivo PDF parece estar corrompido ou inválido. Tente baixar o extrato novamente no aplicativo do banco.'
      );
    }
    throw new Error(
      'Não foi possível abrir este arquivo PDF. Tente exportar em OFX/CSV ou gerar o PDF novamente no banco.'
    );
  }

  const allLines: string[] = [];
  let totalExtractedChars = 0;

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();

      const rowsByY: Array<{ y: number; items: Array<{ x: number; str: string }> }> = [];

      for (const rawItem of textContent.items) {
        if (!('str' in rawItem)) continue;
        const str = rawItem.str.trim();
        if (!str) continue;
        totalExtractedChars += str.length;
        const x = Number(rawItem.transform[4] || 0);
        const y = Number(rawItem.transform[5] || 0);

        let row = rowsByY.find((r) => Math.abs(r.y - y) <= 4.5);
        if (!row) {
          row = { y, items: [] };
          rowsByY.push(row);
        }
        row.items.push({ x, str });
      }

      rowsByY.sort((a, b) => b.y - a.y);
      for (const row of rowsByY) {
        row.items.sort((a, b) => a.x - b.x);
        const lineText = normalizePdfLine(row.items.map((it) => it.str).join(' '));
        if (lineText) {
          allLines.push(lineText);
        }
      }
    }
  } catch {
    throw new Error(
      'Ocorreu uma falha ao ler as páginas deste PDF. Tente exportar em OFX/CSV ou baixar outro PDF no banco.'
    );
  }

  if (pdf.numPages > 0 && totalExtractedChars < 20) {
    throw new Error(
      'Este PDF parece ser uma imagem escaneada (sem texto selecionável). Baixe o extrato original direto no aplicativo do banco em PDF, OFX ou CSV.'
    );
  }

  const extracted = parsePdfTextLines(allLines, fallbackYear);
  const rawSampleLines = allLines.slice(0, 15).map(maskSensitiveSampleLine);

  return { extracted, rawSampleLines };
}

export async function parseBankStatementFile(
  file: File,
  existingExpenses: Expense[],
  userRules: CategoryRulesMap,
  userIgnoredRules: string[] = [],
  referenceYear: number = new Date().getFullYear(),
  existingIncomes: ExtraIncome[] = [],
  recurringExpenses: RecurringExpense[] = []
): Promise<StatementParseResult> {
  if (file.size > MAX_STATEMENT_FILE_BYTES) {
    throw new Error(
      'Este arquivo ultrapassa 10 MB. Exporte apenas o extrato do mês desejado.'
    );
  }

  const lowerName = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  // Fallback por assinatura mágica de bytes caso celular compartilhe arquivo sem extensão
  const headText = new TextDecoder('latin1').decode(buffer.slice(0, 256));
  const looksLikePdf = headText.startsWith('%PDF-');
  const looksLikeOfx = /OFXHEADER|<OFX/i.test(headText);

  let format: 'OFX' | 'CSV' | 'PDF';
  let extracted: RawSplitExtractions = { debits: [], credits: [] };
  let rawSampleLines: string[] | undefined;

  if (lowerName.endsWith('.ofx') || lowerName.endsWith('.qfx') || looksLikeOfx) {
    format = 'OFX';
    const text = decodeSmartBuffer(buffer);
    extracted = parseOfxContent(text);
  } else if (lowerName.endsWith('.pdf') || file.type === 'application/pdf' || looksLikePdf) {
    format = 'PDF';
    const pdfResult = await parsePdfBuffer(buffer, referenceYear);
    extracted = pdfResult.extracted;
    rawSampleLines = pdfResult.rawSampleLines;
  } else if (
    lowerName.endsWith('.csv') ||
    lowerName.endsWith('.txt') ||
    file.type === 'text/csv' ||
    file.type === 'text/plain'
  ) {
    format = 'CSV';
    const text = decodeSmartBuffer(buffer);
    extracted = parseCsvContent(text, referenceYear);
  } else {
    throw new Error('Formato não suportado. Envie um arquivo .OFX, .CSV ou .PDF.');
  }

  const existingHashes = new Set<string>();
  for (const exp of existingExpenses) {
    if (exp.importHash) {
      existingHashes.add(exp.importHash);
    }
  }

  const existingIncomeHashes = new Set<string>();
  for (const inc of existingIncomes) {
    if (inc.importHash) {
      existingIncomeHashes.add(inc.importHash);
    }
  }

  const recurringMap = new Map<string, RecurringExpense>();
  for (const rec of recurringExpenses) {
    if (!rec.deletedAt) {
      recurringMap.set(rec.id, rec);
    }
  }

  // 1. Processa DÉBITOS (Gastos) mantendo `importHash` 100% idêntico à v3.0 + conciliação de contas A pagar
  const occurrenceCounter = new Map<string, number>();
  const alreadyMatchedPendingIds = new Set<string>();
  const items: ParsedStatementItem[] = [];
  let ignoredDuplicates = 0;

  extracted.debits.forEach((tx, idx) => {
    const normDesc = normalizeDescription(tx.description);
    const baseKey = `${tx.date}|${normDesc}|${tx.amount.toFixed(2)}`;
    const occ = (occurrenceCounter.get(baseKey) ?? 0) + 1;
    occurrenceCounter.set(baseKey, occ);

    const importHash =
      tx.fitId && tx.fitId !== '0'
        ? `ofx:${tx.fitId}`
        : hashDeterministic(`${baseKey}#${occ}`);

    if (existingHashes.has(importHash)) {
      ignoredDuplicates += 1;
      return;
    }

    const ignoreCheck = checkIgnoredMovement(tx.description, userIgnoredRules);
    const catResult = categorizeExpense(tx.description, userRules);
    const merchantKey = extractMerchantKey(tx.description);

    let matchedPendingSummary: MatchedPendingSummary | undefined;
    if (!ignoreCheck.ignored) {
      const matchedPending = findMatchingPendingExpense(
        {
          date: tx.date,
          description: tx.description,
          rawDescription: tx.description,
          merchantKey,
          category: catResult.category,
          amount: tx.amount,
        },
        existingExpenses,
        recurringMap,
        alreadyMatchedPendingIds
      );
      if (matchedPending) {
        alreadyMatchedPendingIds.add(matchedPending.id);
        matchedPendingSummary = {
          id: matchedPending.id,
          description: matchedPending.description,
          currentAmount: matchedPending.amount,
          isEstimated: matchedPending.isEstimated,
        };
      }
    }

    items.push({
      tempId: `imp-${idx}-${importHash}`,
      selected: !ignoreCheck.ignored,
      autoIgnored: ignoreCheck.ignored,
      ignoreReason: ignoreCheck.reason,
      date: tx.date,
      description: tx.description,
      rawDescription: tx.description,
      merchantKey,
      amount: tx.amount,
      category: matchedPendingSummary
        ? existingExpenses.find((e) => e.id === matchedPendingSummary!.id)?.category ??
          catResult.category
        : catResult.category,
      confidence: matchedPendingSummary ? 'learned' : catResult.confidence,
      matchedRule: catResult.matchedRule,
      paymentMethod: inferPaymentMethod(tx.description),
      importHash,
      matchedPendingExpense: matchedPendingSummary,
      reconcileEnabled: Boolean(matchedPendingSummary),
    });
  });

  // 2. Processa CRÉDITOS legítimos (Entradas opcionais: Salário, Pix recebido, etc.), filtrando CDB/resgates/saldos/estornos
  const incomeOccurrenceCounter = new Map<string, number>();
  const incomeItems: ParsedIncomeStatementItem[] = [];

  extracted.credits.forEach((tx, idx) => {
    const normDesc = normalizeDescription(tx.description);
    const baseKey = `${tx.date}|${normDesc}|${tx.amount.toFixed(2)}`;
    const occ = (incomeOccurrenceCounter.get(baseKey) ?? 0) + 1;
    incomeOccurrenceCounter.set(baseKey, occ);

    const importHash =
      tx.fitId && tx.fitId !== '0'
        ? `ofx:${tx.fitId}`
        : hashDeterministic(`${baseKey}#${occ}`);

    if (existingIncomeHashes.has(importHash) || existingHashes.has(importHash)) {
      ignoredDuplicates += 1;
      return;
    }

    const ignoreCheck = checkIgnoredMovement(tx.description, userIgnoredRules);
    if (ignoreCheck.ignored) {
      return;
    }

    incomeItems.push({
      tempId: `inc-${idx}-${importHash}`,
      selected: false, // Opcionais e desmarcadas por padrão para o usuário revisar e escolher
      date: tx.date,
      description: tx.description,
      rawDescription: tx.description,
      amount: tx.amount,
      tag: inferIncomeTagFromDescription(tx.description),
      importHash,
    });
  });

  return {
    format,
    items,
    incomeItems,
    ignoredDuplicates,
    rawSampleLines,
  };
}
