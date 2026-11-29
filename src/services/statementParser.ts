import {
  CategoryKey,
  CategoryRulesMap,
  ConfidenceLevel,
  Expense,
  PaymentMethod,
} from '../types';
import {
  categorizeExpense,
  checkIgnoredMovement,
  extractMerchantKey,
  inferPaymentMethod,
  normalizeDescription,
  prettifyBankDescription,
} from './categorizer';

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
}

export interface StatementParseResult {
  format: 'OFX' | 'CSV' | 'PDF';
  items: ParsedStatementItem[];
  ignoredDuplicates: number;
}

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
  if (cleaned.endsWith('-')) {
    trailingNegative = true;
    cleaned = cleaned.slice(0, -1).trim();
  } else if (/\s+[dD]$/.test(cleaned)) {
    trailingNegative = true;
    cleaned = cleaned.replace(/\s+[dD]$/, '').trim();
  }

  cleaned = cleaned.replace(/[R$\s]/g, '');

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

  const brFull = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(trimmed);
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

  return null;
}

interface RawExtractedTx {
  date: string;
  description: string;
  amount: number;
  fitId?: string;
}

function extractOfxTag(block: string, tag: string): string {
  const xmlRegex = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const xmlMatch = xmlRegex.exec(block);
  if (xmlMatch) return xmlMatch[1].trim();

  const sgmlRegex = new RegExp(`<${tag}>([^\\r\\n<]+)`, 'i');
  const sgmlMatch = sgmlRegex.exec(block);
  return sgmlMatch ? sgmlMatch[1].trim() : '';
}

function parseOfxContent(content: string): RawExtractedTx[] {
  const results: RawExtractedTx[] = [];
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
    if (signedVal === null || signedVal >= 0) continue;

    const desc = prettifyBankDescription(memo || name || 'Compra no extrato');
    if (desc.length < 2) continue;

    results.push({
      date,
      description: desc,
      amount: Number(Math.abs(signedVal).toFixed(2)),
      fitId: fitId || undefined,
    });
  }

  return results;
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

function parseCsvContent(content: string, fallbackYear: number): RawExtractedTx[] {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];

  const sample = lines.slice(0, 8).join('\n');
  const semicolons = (sample.match(/;/g) || []).length;
  const commas = (sample.match(/,/g) || []).length;
  const tabs = (sample.match(/\t/g) || []).length;
  const delimiter = tabs > semicolons && tabs > commas ? '\t' : semicolons >= commas ? ';' : ',';

  const results: RawExtractedTx[] = [];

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

    if (signedAmount === null || signedAmount >= 0) continue;

    const descParts = cols.filter(
      (val, idx) => idx !== dateIdx && idx !== amountIdx && val.length > 0
    );
    const desc = prettifyBankDescription(descParts.join(' - ') || 'Lançamento importado');
    if (desc.length < 2) continue;

    results.push({
      date: dateIso,
      description: desc,
      amount: Number(Math.abs(signedAmount).toFixed(2)),
    });
  }

  return results;
}

async function parsePdfBuffer(
  buffer: ArrayBuffer,
  fallbackYear: number
): Promise<RawExtractedTx[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const allLines: string[] = [];
  let detectedYear = fallbackYear;

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    const rowsByY: Array<{ y: number; items: Array<{ x: number; str: string }> }> = [];

    for (const rawItem of textContent.items) {
      if (!('str' in rawItem)) continue;
      const str = rawItem.str.trim();
      if (!str) continue;
      const x = Number(rawItem.transform[4] || 0);
      const y = Number(rawItem.transform[5] || 0);

      let row = rowsByY.find((r) => Math.abs(r.y - y) <= 3.5);
      if (!row) {
        row = { y, items: [] };
        rowsByY.push(row);
      }
      row.items.push({ x, str });
    }

    rowsByY.sort((a, b) => b.y - a.y);
    for (const row of rowsByY) {
      row.items.sort((a, b) => a.x - b.x);
      const lineText = row.items.map((it) => it.str).join(' ');
      allLines.push(lineText);

      const yearMatch = /\b(202\d)\b/.exec(lineText);
      if (yearMatch && detectedYear === fallbackYear) {
        detectedYear = Number(yearMatch[1]);
      }
    }
  }

  const results: RawExtractedTx[] = [];
  const txLineRegex =
    /^(\d{2}\/\d{2}(?:\/\d{2,4})?)\s+(.+?)\s+(-?\s*(?:\d{1,3}(?:\.\d{3})*|\d+),\d{2}-?)(?:\s+.*)?$/;

  for (const line of allLines) {
    const cleanedLine = line.replace(/\s+/g, ' ').trim();
    const match = txLineRegex.exec(cleanedLine);
    if (!match) continue;

    const [, rawDate, rawDesc, rawVal] = match;
    const dateIso = parseDateToISO(rawDate, detectedYear);
    if (!dateIso) continue;

    const signedVal = parseFlexibleNumber(rawVal);
    if (signedVal === null || signedVal >= 0) continue;

    const desc = prettifyBankDescription(rawDesc);
    if (desc.length < 2) continue;

    results.push({
      date: dateIso,
      description: desc,
      amount: Number(Math.abs(signedVal).toFixed(2)),
    });
  }

  return results;
}

export async function parseBankStatementFile(
  file: File,
  existingExpenses: Expense[],
  userRules: CategoryRulesMap,
  userIgnoredRules: string[] = [],
  referenceYear: number = new Date().getFullYear()
): Promise<StatementParseResult> {
  const lowerName = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  let format: 'OFX' | 'CSV' | 'PDF';
  let rawTransactions: RawExtractedTx[] = [];

  if (lowerName.endsWith('.ofx') || lowerName.endsWith('.qfx')) {
    format = 'OFX';
    const text = decodeSmartBuffer(buffer);
    rawTransactions = parseOfxContent(text);
  } else if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
    format = 'CSV';
    const text = decodeSmartBuffer(buffer);
    rawTransactions = parseCsvContent(text, referenceYear);
  } else if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    format = 'PDF';
    rawTransactions = await parsePdfBuffer(buffer, referenceYear);
  } else {
    throw new Error('Formato não suportado. Envie um arquivo .OFX, .CSV ou .PDF.');
  }

  const existingHashes = new Set<string>();
  for (const exp of existingExpenses) {
    if (exp.importHash) {
      existingHashes.add(exp.importHash);
    }
  }

  const occurrenceCounter = new Map<string, number>();
  const items: ParsedStatementItem[] = [];
  let ignoredDuplicates = 0;

  rawTransactions.forEach((tx, idx) => {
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
      category: catResult.category,
      confidence: catResult.confidence,
      matchedRule: catResult.matchedRule,
      paymentMethod: inferPaymentMethod(tx.description),
      importHash,
    });
  });

  return {
    format,
    items,
    ignoredDuplicates,
  };
}
