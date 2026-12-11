import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { BoqItem } from '../types';
import { addDays, THAI_MONTHS } from './thaiDate';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface ParsedInstallmentCandidate {
  id: string;
  installmentNo: number;
  amount: number;
  percent: number | null;
  dueDays: number | null;
  completedDate: string;
  note: string;
  fullText: string;
  selected: boolean;
  page: number;
}

export interface InstallmentPdfResult {
  pageCount: number;
  rawLines: string[];
  candidates: ParsedInstallmentCandidate[];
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

function extractMoneyAmount(text: string): number | null {
  const norm = normalizeDigits(text);
  // Prefer amounts near "บาท" or "จำนวนเงิน"
  const bahtMatch = norm.match(
    /(?:จำนวนเงิน|เป็นเงิน|มูลค่า|เงิน|ค่างาน)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d{4,}(?:\.\d{1,2})?)\s*บาท/
  );
  if (bahtMatch) {
    const val = parseFloat(bahtMatch[1].replace(/,/g, ''));
    if (!isNaN(val) && val > 0) return Math.round(val * 100) / 100;
  }

  // Fallback: largest comma-formatted monetary number in the block
  const matches = [...norm.matchAll(/(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?)/g)];
  if (matches.length > 0) {
    const nums = matches
      .map((m) => parseFloat(m[1].replace(/,/g, '')))
      .filter((n) => !isNaN(n) && n > 0);
    if (nums.length > 0) {
      return Math.round(Math.max(...nums) * 100) / 100;
    }
  }
  return null;
}

function extractPercent(text: string): number | null {
  const norm = normalizeDigits(text);
  const m =
    norm.match(/ร้อยละ\s*(\d+(?:\.\d{1,2})?)/) ||
    norm.match(/(\d+(?:\.\d{1,2})?)\s*%/);
  if (m) {
    const val = parseFloat(m[1]);
    if (!isNaN(val) && val > 0 && val <= 100) return val;
  }
  return null;
}

function extractDueDays(text: string): number | null {
  const norm = normalizeDigits(text);
  const m = norm.match(/(?:ภายใน|กำหนด|ระยะเวลา|ไม่เกิน)\s*(\d{1,4})\s*วัน/);
  if (m) {
    const val = parseInt(m[1], 10);
    if (!isNaN(val) && val > 0 && val <= 3650) return val;
  }
  return null;
}

function extractThaiDateIso(text: string): string {
  const norm = normalizeDigits(text);
  for (let mIdx = 0; mIdx < THAI_MONTHS.length; mIdx++) {
    const mName = THAI_MONTHS[mIdx];
    const re = new RegExp(`(\\d{1,2})\\s+${mName}\\s+(25\\d{2}|20\\d{2})`);
    const match = norm.match(re);
    if (match) {
      const day = parseInt(match[1], 10);
      let year = parseInt(match[2], 10);
      if (year >= 2500) year -= 543;
      if (day >= 1 && day <= 31) {
        return `${year}-${String(mIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }
  }
  return '';
}

export function parseInstallmentLines(
  linesWithPage: { text: string; page: number }[],
  contractAmount = 0,
  startDate = ''
): ParsedInstallmentCandidate[] {
  // Group lines into installment blocks whenever a line mentions "งวดที่ X" or "งวดสุดท้าย"
  interface Block {
    installmentNo: number | null; // null means "งวดสุดท้าย"
    isFinal: boolean;
    page: number;
    lines: string[];
  }

  const blocks: Block[] = [];
  let current: Block | null = null;

  for (const item of linesWithPage) {
    const norm = normalizeDigits(item.text).replace(/\s+/g, ' ').trim();
    if (!norm) continue;

    // Match start of an installment section: "งวดที่ 1 ...", "1. งวดที่ 1 ...", "งวดสุดท้าย ..."
    // Only accept realistic installment numbers 1..36 (avoids matching random numbers like 74/77 from text)
    const instMatch = norm.match(/(?:^|\s)งวด(?:งาน)?(?:ที่)?\s*(\d{1,2})(?=\s|$|:|\.|เป็น|จำนวน|เมื่อ|-)/);
    const parsedNo = instMatch ? parseInt(instMatch[1], 10) : null;
    const validInstNo = parsedNo !== null && parsedNo >= 1 && parsedNo <= 36 ? parsedNo : null;
    const finalMatch = /(?:^|\s)งวด(?:งาน)?สุดท้าย/.test(norm);

    if (validInstNo !== null || finalMatch) {
      const no = validInstNo;
      const isHeading =
        /^(?:\d+[\.\)]\s*)?งวด/.test(norm) ||
        norm.includes('เป็นจำนวนเงิน') ||
        norm.includes('ร้อยละ') ||
        norm.includes('%') ||
        /\d{1,3}(?:,\d{3})+/.test(norm);

      if (isHeading) {
        current = {
          installmentNo: no,
          isFinal: finalMatch && !no,
          page: item.page,
          lines: [norm],
        };
        blocks.push(current);
        continue;
      }
    }

    if (current) {
      // Stop appending if we hit a major unrelated contract clause
      if (/^(?:ข้อ\s*\d+|ลงชื่อ|หมายเหตุ|ทั้งนี้|การจ่ายเงิน|ค่าปรับ)/.test(norm)) {
        current = null;
      } else if (current.lines.length < 10) {
        current.lines.push(norm);
      }
    }
  }

  // Deduplicate by installmentNo (keep the richest block with an amount or longest text)
  const byNo = new Map<number, ParsedInstallmentCandidate>();
  let runningMax = 0;

  for (let idx = 0; idx < blocks.length; idx++) {
    const blk = blocks[idx];
    const fullText = blk.lines.join(' ').replace(/\s+/g, ' ').trim();
    const instNo = blk.installmentNo ?? runningMax + 1;
    if (instNo > runningMax) runningMax = instNo;

    let amount = extractMoneyAmount(fullText) ?? 0;
    const percent = extractPercent(fullText);
    if (amount === 0 && percent !== null && contractAmount > 0) {
      amount = Math.round(((contractAmount * percent) / 100) * 100) / 100;
    }

    const dueDays = extractDueDays(fullText);
    let completedDate = extractThaiDateIso(fullText);
    if (!completedDate && dueDays && startDate) {
      completedDate = addDays(startDate, dueDays);
    }

    // Build clean note (truncate if very long)
    let note = fullText
      .replace(/^(?:\d+[\.\)]\s*)?งวด(?:งาน)?(?:ที่)?\s*\d{1,2}\s*/, '')
      .replace(/^(?:\d+[\.\)]\s*)?งวด(?:งาน)?สุดท้าย\s*/, '')
      .trim();
    if (note.length > 240) note = note.slice(0, 240) + '...';

    const candidate: ParsedInstallmentCandidate = {
      id: `pdf-inst-${instNo}-${idx}-${Date.now()}`,
      installmentNo: instNo,
      amount,
      percent,
      dueDays,
      completedDate,
      note,
      fullText,
      selected: true,
      page: blk.page,
    };

    const existing = byNo.get(instNo);
    if (!existing) {
      byNo.set(instNo, candidate);
    } else {
      // Prefer the block that has a positive amount or richer description
      if (
        (candidate.amount > 0 && existing.amount === 0) ||
        (candidate.amount > 0 && candidate.note.length > existing.note.length)
      ) {
        byNo.set(instNo, candidate);
      }
    }
  }

  return Array.from(byNo.values()).sort((a, b) => a.installmentNo - b.installmentNo);
}

export async function parseInstallmentsFromPdfFile(
  file: File,
  contractAmount = 0,
  startDate = ''
): Promise<InstallmentPdfResult> {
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

    chunks.sort((a, b) => {
      if (Math.abs(a.y - b.y) > 4.5) return b.y - a.y;
      return a.x - b.x;
    });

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
          if (gap > 2.5) line += ' ';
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
  const candidates = parseInstallmentLines(linesWithPage, contractAmount, startDate);
  const totalChars = rawLines.join('').length;

  return {
    pageCount: pdf.numPages,
    rawLines,
    candidates,
    isScannedLikely: totalChars < 30,
  };
}

/**
 * Automatically map BOQ items to installments parsed from a PDF.
 * Strategy:
 * 1) Match by item code (e.g. "10.2.1", "12.1.4") mentioned in the installment's text.
 * 2) Match by meaningful keyword overlap between BOQ item name and installment description.
 * 3) For remaining unmatched items, distribute sequentially across installments based on target amounts (or evenly if amounts are 0).
 */
export function autoAssignBoqToInstallments(
  boqItems: BoqItem[],
  installments: ParsedInstallmentCandidate[]
): { boqId: string; installmentNo: number; matchedBy: 'code' | 'keyword' | 'amount' }[] {
  if (installments.length === 0 || boqItems.length === 0) return [];

  const sortedInsts = [...installments].sort((a, b) => a.installmentNo - b.installmentNo);
  const assignments = new Map<string, { installmentNo: number; matchedBy: 'code' | 'keyword' | 'amount' }>();

  const stopWords = new Set([
    'งาน',
    'และ',
    'หรือ',
    'ของ',
    'ใน',
    'ที่',
    'ตาม',
    'แบบ',
    'ขนาด',
    'จำนวน',
    'บาท',
    'เมตร',
    'ตร.ม.',
    'ลบ.ม.',
    'ม.',
    'ซม.',
    'ชุด',
    'รายการ',
    'พร้อม',
    'ด้วย',
  ]);

  const extractKeywords = (text: string): string[] =>
    normalizeDigits(text)
      .toLowerCase()
      .split(/[\s,()\/\-:+]+/)
      .filter((w) => w.length >= 2 && !stopWords.has(w) && !/^\d+(\.\d+)?$/.test(w));

  const instNormalizedTexts = sortedInsts.map((inst) => ({
    instNo: inst.installmentNo,
    text: normalizeDigits(`${inst.fullText} ${inst.note}`).toLowerCase(),
    amount: Number(inst.amount) || 0,
  }));

  // Pass 1 & 2: Explicit item code or keyword matching
  for (const item of boqItems) {
    const normName = normalizeDigits(item.name).trim();
    const codeMatch = normName.match(/^(\d+(?:\.\d+)+)/);
    const itemCode = codeMatch ? codeMatch[1] : '';

    // 1) Exact code match (e.g., "10.2.1" or "12.1.4")
    if (itemCode) {
      const codeRe = new RegExp(`(?:^|[^\\d.])${itemCode.replace(/\./g, '\\.')}(?:$|[^\\d.])`);
      const found = instNormalizedTexts.find((it) => codeRe.test(it.text));
      if (found) {
        assignments.set(item.id, { installmentNo: found.instNo, matchedBy: 'code' });
        continue;
      }
    }

    // 2) Keyword overlap score
    const keywords = extractKeywords(normName);
    if (keywords.length > 0) {
      let bestInstNo: number | null = null;
      let bestScore = 0;
      for (const it of instNormalizedTexts) {
        let score = 0;
        for (const kw of keywords) {
          if (it.text.includes(kw)) {
            score += kw.length >= 4 ? 2 : 1;
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestInstNo = it.instNo;
        }
      }
      if (bestInstNo !== null && bestScore >= 2) {
        assignments.set(item.id, { installmentNo: bestInstNo, matchedBy: 'keyword' });
      }
    }
  }

  // Pass 3: Distribute remaining unmatched BOQ items sequentially across installments using target amounts
  const unmatched = boqItems.filter((b) => !assignments.has(b.id));
  if (unmatched.length > 0) {
    const totalInstAmount = sortedInsts.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const totalBoqAmount = boqItems.reduce((s, b) => s + (Number(b.amount) || 0), 0);

    if (totalInstAmount > 0 && totalBoqAmount > 0) {
      // Cumulative target threshold per installment
      let cumTarget = 0;
      const thresholds = sortedInsts.map((inst) => {
        cumTarget += ((Number(inst.amount) || 0) / totalInstAmount) * totalBoqAmount;
        return { instNo: inst.installmentNo, threshold: cumTarget };
      });

      let runningBoqSum = 0;
      for (const item of boqItems) {
        const amt = Number(item.amount) || 0;
        const midpoint = runningBoqSum + amt / 2;
        runningBoqSum += amt;
        if (assignments.has(item.id)) continue;

        const bucket =
          thresholds.find((t) => midpoint <= t.threshold) || thresholds[thresholds.length - 1];
        assignments.set(item.id, { installmentNo: bucket.instNo, matchedBy: 'amount' });
      }
    } else {
      // Even split by index
      unmatched.forEach((item, idx) => {
        const bucketIdx = Math.min(
          sortedInsts.length - 1,
          Math.floor((idx / unmatched.length) * sortedInsts.length)
        );
        assignments.set(item.id, {
          installmentNo: sortedInsts[bucketIdx].installmentNo,
          matchedBy: 'amount',
        });
      });
    }
  }

  return boqItems.map((b) => {
    const res = assignments.get(b.id) || {
      installmentNo: sortedInsts[0].installmentNo,
      matchedBy: 'amount' as const,
    };
    return { boqId: b.id, ...res };
  });
}
