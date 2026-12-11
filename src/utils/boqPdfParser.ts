import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface ParsedBoqCandidate {
  id: string;
  itemCode: string;
  category: string;
  name: string;
  unit: string;
  quantity: number | null;
  unitPrice: number | null;
  amount: number;
  selected: boolean;
  page: number;
  level: 'main' | 'sub' | 'other';
  verifiedMath: boolean; // true when qty * unitPrice ≈ amount
}

export interface PdfParseResult {
  pageCount: number;
  rawLines: string[];
  candidates: ParsedBoqCandidate[];
  isScannedLikely: boolean;
}

const THAI_TO_ARABIC: Record<string, string> = {
  '๐': '0',
  '๑': '1',
  '๒': '2',
  '๓': '3',
  '๔': '4',
  '๕': '5',
  '๖': '6',
  '๗': '7',
  '๘': '8',
  '๙': '9',
};

function normalizeDigits(str: string): string {
  return str.replace(/[๐-๙]/g, (ch) => THAI_TO_ARABIC[ch] ?? ch);
}

const SUMMARY_KEYWORDS = [
  'รวมค่างาน',
  'รวมเงิน',
  'รวมทั้งสิ้น',
  'รวมเป็นเงิน',
  'รวมราคา',
  'รวมหมวด',
  'รวมงาน',
  'รวมข้อ',
  'รวมค่าวัสดุ',
  'รวมค่าแรง',
  'รวมค่าก่อสร้าง',
  'รวมยอด',
  'สรุปรวม',
  'ยอดรวม',
  'ยอดยกไป',
  'ยอดยกมา',
  'ยกไป',
  'ยกมา',
  'sub total',
  'subtotal',
  'grand total',
  'total',
  'ราคากลาง',
  'ค่าก่อสร้างรวม',
  'factor f',
  'แฟกเตอร์',
  'ภาษีมูลค่าเพิ่ม',
  'vat',
  'สรุปผลการประมาณราคา',
  'รวมต้นทุน',
  'ค่างานต้นทุน',
  'ค่างานสุทธิ',
  'ตัวอักษร',
  'บาทถ้วน',
  'หมายเหตุ',
  'ลงชื่อ',
  'ประธานกรรมการ',
  'กรรมการกำหนดราคากลาง',
  'ประมาณราคาโดย',
  'แผ่นที่',
  'หน้าที่',
  'หน้า ',
];

const UNIT_WORDS = [
  'ตร.ม.',
  'ลบ.ม.',
  'ตร.ว.',
  'ตร.กม.',
  'กม.',
  'กก.',
  'ตัน',
  'เมตร',
  'ม.',
  'ท่อน',
  'บ่อ',
  'ชุด',
  'อัน',
  'หลัง',
  'แห่ง',
  'จุด',
  'ต้น',
  'เส้น',
  'แผ่น',
  'ก้อน',
  'ถุง',
  'ถัง',
  'ลิตร',
  'เหมา',
  'งาน',
  'รายการ',
  'เที่ยว',
  'วัน',
  'เดือน',
  'ป้าย',
  'เสา',
  'ช่อง',
  'ls',
  'l.s.',
  'sq.m.',
  'cu.m.',
  'kg.',
  'pcs',
  'set',
];

function isSummaryOrHeaderLine(line: string): boolean {
  const lower = normalizeDigits(line).toLowerCase().trim();
  if (lower.length < 4) return true;
  if (/^รวม(\s|$)/.test(lower)) return true;
  if (SUMMARY_KEYWORDS.some((kw) => lower.includes(kw))) return true;
  if (
    (lower.includes('ลำดับ') || lower.includes('รายการ')) &&
    (lower.includes('จำนวนเงิน') || lower.includes('ราคาต่อหน่วย') || lower.includes('ค่าวัสดุ') || lower.includes('ปริมาณ'))
  ) {
    return true;
  }
  return false;
}

function parseNumericToken(tok: string): number | null {
  const cleaned = normalizeDigits(tok).replace(/,/g, '').replace(/%$/, '').trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

function extractItemCodeAndName(prefix: string): { itemCode: string; name: string } {
  let text = prefix.replace(/\s+/g, ' ').replace(/#REF!/g, '').trim();
  let itemCode = '';
  const codeMatch = text.match(/^((?:หมวด(?:ที่)?\s*)?\d+(?:\.\d+)*\.?)\s+(.+)$/);
  if (codeMatch) {
    itemCode = codeMatch[1].replace(/\.$/, '');
    text = codeMatch[2].trim();
  }
  return { itemCode, name: text };
}

interface TokenInfo {
  raw: string;
  idx: number;
  num: number | null;
  isUnit: boolean;
}

/**
 * Try to extract a strict BOQ row with: [description] [unit?] [quantity] [unitPrice] [amount] [optional %]
 * Verified mathematically: quantity * unitPrice ≈ amount (or qty * (matUnit + labUnit) ≈ amount)
 */
function parseStructuredBoqLine(
  normalized: string,
  page: number,
  lineIdx: number
): ParsedBoqCandidate | null {
  // Reject lines that clearly have "-" as quantity with no numbers after unit
  if (/\s-\s*$/.test(normalized)) return null;

  const rawTokens = normalized.split(' ').filter(Boolean);
  const tokens: TokenInfo[] = rawTokens.map((raw, idx) => {
    const low = normalizeDigits(raw).toLowerCase();
    return {
      raw,
      idx,
      num: parseNumericToken(raw),
      isUnit: UNIT_WORDS.includes(low),
    };
  });

  // Collect positive numeric tokens from the line
  const posNumTokens = tokens.filter((t) => t.num !== null && t.num > 0);
  if (posNumTokens.length < 3) return null;

  // Search from right to left for a valid (qty, unitPrice, amount) triple where qty * unitPrice ≈ amount
  // Skip the rightmost token if it's a negative or small percentage column (e.g., -0.04, -5.33)
  let bestMatch: {
    qtyTok: TokenInfo;
    unitPriceTok: TokenInfo;
    amountTok: TokenInfo;
  } | null = null;

  // Case 1: Standard 3-column BOQ (ปริมาณ | ราคาต่อหน่วย | จำนวนเงิน [| คิดเป็น %])
  for (let k = posNumTokens.length - 1; k >= 2; k--) {
    const amountTok = posNumTokens[k];
    const unitPriceTok = posNumTokens[k - 1];
    const qtyTok = posNumTokens[k - 2];

    // They should be consecutive tokens in the row (or separated only by non-word symbols)
    if (amountTok.idx - qtyTok.idx > 4) continue;

    const qty = qtyTok.num!;
    const unitPrice = unitPriceTok.num!;
    const amount = amountTok.num!;
    const expected = qty * unitPrice;
    const tol = Math.max(2.0, amount * 0.015); // allow 1.5% or 2 baht rounding

    if (Math.abs(expected - amount) <= tol) {
      bestMatch = { qtyTok, unitPriceTok, amountTok };
      break;
    }
  }

  // Case 2: ปร.4 with separate Material + Labor columns (ปริมาณ | ค่าวัสดุต่อหน่วย | รวมวัสดุ | ค่าแรงต่อหน่วย | รวมแรง | รวมเงิน)
  if (!bestMatch && posNumTokens.length >= 4) {
    const amountTok = posNumTokens[posNumTokens.length - 1];
    const amount = amountTok.num!;
    for (let i = posNumTokens.length - 4; i >= Math.max(0, posNumTokens.length - 7); i--) {
      const qtyTok = posNumTokens[i];
      const qty = qtyTok.num!;
      if (qty <= 0) continue;
      // Check if two earlier subtotals sum to amount
      for (let a = i + 1; a < posNumTokens.length - 1; a++) {
        for (let b = a + 1; b < posNumTokens.length - 1; b++) {
          const sum = posNumTokens[a].num! + posNumTokens[b].num!;
          if (Math.abs(sum - amount) <= Math.max(2.0, amount * 0.015)) {
            bestMatch = {
              qtyTok,
              unitPriceTok: { ...qtyTok, num: amount / qty },
              amountTok,
            };
            break;
          }
        }
        if (bestMatch) break;
      }
      if (bestMatch) break;
    }
  }

  if (!bestMatch) return null;

  // Determine unit token right before qtyTok (if present)
  let cutIdx = bestMatch.qtyTok.idx;
  let unit = '';
  if (cutIdx > 0 && tokens[cutIdx - 1].isUnit) {
    unit = tokens[cutIdx - 1].raw;
    cutIdx -= 1;
  }

  const prefix = rawTokens.slice(0, cutIdx).join(' ').trim();
  const { itemCode, name } = extractItemCodeAndName(prefix);
  if (!name || name.replace(/[^ก-๙a-zA-Z]/g, '').length < 2) return null;
  if (/^(?:วันที่|ลงวันที่|สัญญาเลขที่|เลขที่)/.test(name)) return null;

  let level: 'main' | 'sub' | 'other' = 'other';
  if (itemCode) {
    level = itemCode.includes('.') ? 'sub' : 'main';
  }

  return {
    id: `pdf-boq-${page}-${lineIdx}-${Date.now()}`,
    itemCode,
    category: 'งานทั่วไป',
    name,
    unit,
    quantity: Math.round(bestMatch.qtyTok.num! * 100) / 100,
    unitPrice: Math.round(bestMatch.unitPriceTok.num! * 100) / 100,
    amount: Math.round(bestMatch.amountTok.num! * 100) / 100,
    selected: true,
    page,
    level,
    verifiedMath: true,
  };
}

/**
 * Fallback parser for simple ปร.5 summary lines (only used when NO structured qty×price=amount rows exist in the PDF)
 */
function parseSimpleSummaryLine(
  normalized: string,
  page: number,
  lineIdx: number
): ParsedBoqCandidate | null {
  // Reject rows where quantity is "-" (e.g. "ตร.ม. -", "ม. -", "ชุด -")
  if (/(?:ตร\.ม\.|ลบ\.ม\.|ม\.|ชุด|ท่อน|บ่อ|กก\.|ตัน|อัน|แห่ง)\s+-\s*$/.test(normalized)) {
    return null;
  }

  // Must have a real monetary amount with comma (e.g. 24,600.00) or >= 100.00
  const moneyMatches = [
    ...normalized.matchAll(/(?:^|\s)(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d{3,}\.\d{2})(?=\s|$|บาท)/g),
  ];
  if (moneyMatches.length === 0) return null;

  const lastMatch = moneyMatches[moneyMatches.length - 1];
  const amount = parseNumericToken(lastMatch[1]);
  if (amount === null || amount <= 0) return null;

  const cutIdx = lastMatch.index ?? normalized.length;
  const prefix = normalized.slice(0, cutIdx).trim();
  const { itemCode, name } = extractItemCodeAndName(prefix);
  if (!name || name.replace(/[^ก-๙a-zA-Z]/g, '').length < 3) return null;
  if (/^(?:วันที่|ลงวันที่|สัญญาเลขที่|เลขที่)/.test(name)) return null;

  let level: 'main' | 'sub' | 'other' = 'other';
  if (itemCode) {
    level = itemCode.includes('.') ? 'sub' : 'main';
  }

  return {
    id: `pdf-boq-${page}-${lineIdx}-${Date.now()}`,
    itemCode,
    category: 'งานทั่วไป',
    name,
    unit: '',
    quantity: null,
    unitPrice: null,
    amount: Math.round(amount * 100) / 100,
    selected: true,
    page,
    level,
    verifiedMath: false,
  };
}

export function parseBoqLines(linesWithPage: { text: string; page: number }[]): ParsedBoqCandidate[] {
  const structuredCandidates: ParsedBoqCandidate[] = [];
  let currentCategory = 'งานทั่วไป';

  for (let i = 0; i < linesWithPage.length; i++) {
    const { text, page } = linesWithPage[i];
    const normalized = normalizeDigits(text).replace(/\s+/g, ' ').trim();
    if (!normalized || isSummaryOrHeaderLine(normalized)) continue;

    // Detect main category heading line like "10 งานผิวทาง", "12 งานระบายน้ำและทางเท้า", "หมวดที่ 1 งานโครงสร้าง"
    const catMatch = normalized.match(/^(?:(?:หมวด(?:ที่)?\s*)?\d{1,2}\.?\s+)?(งาน[ก-๙a-zA-Z\s/().-]{2,45}|ค่าใช้จ่าย[ก-๙a-zA-Z\s/().-]{2,45})$/);
    if (catMatch && !/\d{1,3}(?:,\d{3})+/.test(normalized) && !/\s-\s*$/.test(normalized)) {
      currentCategory = catMatch[1].trim();
      continue;
    }

    const structured = parseStructuredBoqLine(normalized, page, i);
    if (structured) {
      structured.category = currentCategory;
      structuredCandidates.push(structured);
    }
  }

  // If the PDF has structured BOQ rows (ปริมาณ × ราคาต่อหน่วย = จำนวนเงิน),
  // ONLY return those verified rows (strictly excludes rows without quantity/amount!)
  if (structuredCandidates.length > 0) {
    return structuredCandidates;
  }

  // Otherwise fallback to simple summary lines (e.g. ปร.5 summary sheet only)
  const fallbackCandidates: ParsedBoqCandidate[] = [];
  for (let i = 0; i < linesWithPage.length; i++) {
    const { text, page } = linesWithPage[i];
    const normalized = normalizeDigits(text).replace(/\s+/g, ' ').trim();
    if (!normalized || isSummaryOrHeaderLine(normalized)) continue;

    const simple = parseSimpleSummaryLine(normalized, page, i);
    if (simple) {
      fallbackCandidates.push(simple);
    }
  }

  return fallbackCandidates;
}

export async function parseBoqFromPdfFile(file: File): Promise<PdfParseResult> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const linesWithPage: { text: string; page: number }[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    interface TextChunk {
      str: string;
      x: number;
      y: number;
      w: number;
    }

    const chunks: TextChunk[] = [];
    for (const item of textContent.items) {
      if ('str' in item && item.str.trim() !== '') {
        const tx = item.transform;
        chunks.push({
          str: item.str,
          x: tx[4],
          y: tx[5],
          w: item.width || 0,
        });
      }
    }

    // Sort top-to-bottom (higher Y first in PDF coordinates), then left-to-right
    chunks.sort((a, b) => {
      if (Math.abs(a.y - b.y) > 4.5) return b.y - a.y;
      return a.x - b.x;
    });

    // Group chunks into rows by Y tolerance
    const rows: TextChunk[][] = [];
    for (const chunk of chunks) {
      const existingRow = rows.find((r) => Math.abs(r[0].y - chunk.y) <= 4.5);
      if (existingRow) {
        existingRow.push(chunk);
      } else {
        rows.push([chunk]);
      }
    }

    for (const row of rows) {
      row.sort((a, b) => a.x - b.x);
      let line = '';
      for (let idx = 0; idx < row.length; idx++) {
        const cur = row[idx];
        if (idx > 0) {
          const prev = row[idx - 1];
          const gap = cur.x - (prev.x + prev.w);
          if (gap > 2.5) {
            line += ' ';
          }
        }
        line += cur.str;
      }
      const cleaned = line.replace(/\s+/g, ' ').trim();
      if (cleaned) {
        linesWithPage.push({ text: cleaned, page: pageNum });
      }
    }
  }

  const rawLines = linesWithPage.map((l) => l.text);
  const candidates = parseBoqLines(linesWithPage);
  const totalChars = rawLines.join('').length;

  return {
    pageCount: pdf.numPages,
    rawLines,
    candidates,
    isScannedLikely: totalChars < 30,
  };
}
