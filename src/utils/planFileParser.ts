import * as XLSX from 'xlsx';
import type { BoqItem, ContractorPlanPeriod } from '../types';
import { addDays, daysBetween, THAI_MONTHS } from './thaiDate';

export interface ImportedPlanData {
  fileName: string;
  sheetName: string;
  projectTitle: string;
  contractStart: string;
  contractEnd: string;
  totalAmount: number;
  tasks: BoqItem[];
  periods: ContractorPlanPeriod[];
}

/**
 * Convert Excel serial date (including Thai Buddhist Era serials like 244341 -> 2025-12-23)
 * or date strings into ISO YYYY-MM-DD.
 */
export function parseFlexibleDate(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';

  // Numeric Excel serial date
  const num = typeof val === 'number' ? val : Number(String(val).replace(/,/g, '').trim());
  if (!isNaN(num) && num > 20000 && num < 400000) {
    // Excel epoch: Dec 30, 1899 (accounts for 1900 leap-year bug)
    const utcMs = Date.UTC(1899, 11, 30) + Math.round(num) * 86400000;
    const d = new Date(utcMs);
    let year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    // Handle Thai Buddhist Era dates entered directly into Excel (e.g., year 2568 -> 2025)
    if (year >= 2400) {
      year -= 543;
    }
    if (year >= 1990 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const str = String(val).trim();
  // ISO YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    let y = parseInt(isoMatch[1], 10);
    if (y >= 2400) y -= 543;
    return `${y}-${String(parseInt(isoMatch[2], 10)).padStart(2, '0')}-${String(parseInt(isoMatch[3], 10)).padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10);
    let y = parseInt(dmyMatch[3], 10);
    if (y < 100) y += 2000;
    if (y >= 2400) y -= 543;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // Thai month text date e.g. "23 ธันวาคม 2568"
  for (let i = 0; i < THAI_MONTHS.length; i++) {
    const re = new RegExp(`(\\d{1,2})\\s+${THAI_MONTHS[i]}\\s+(\\d{4})`);
    const m = str.match(re);
    if (m) {
      let y = parseInt(m[2], 10);
      if (y >= 2400) y -= 543;
      return `${y}-${String(i + 1).padStart(2, '0')}-${String(parseInt(m[1], 10)).padStart(2, '0')}`;
    }
  }

  return '';
}

function parseNumber(val: unknown): number {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (val === null || val === undefined) return 0;
  const cleaned = String(val).replace(/,/g, '').replace(/%/g, '').trim();
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}

export async function parseContractorPlanFile(file: File): Promise<ImportedPlanData> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', raw: true });
  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const rows: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  // 1. Locate header row containing Task Name / รายการ and Start / Finish / Amount
  let headerRowIdx = -1;
  let colTask = -1;
  let colStart = -1;
  let colFinish = -1;
  let colAmount = -1;
  let colCode = -1;

  for (let r = 0; r < Math.min(25, rows.length); r++) {
    const row = rows[r];
    if (!row) continue;
    const lowered = row.map((c) => String(c ?? '').toLowerCase().trim());
    const tIdx = lowered.findIndex(
      (c) => c.includes('task name') || c === 'รายการ' || c.includes('รายการงาน')
    );
    const sIdx = lowered.findIndex((c) => c === 'start' || c.includes('วันเริ่ม'));
    const fIdx = lowered.findIndex((c) => c === 'finish' || c.includes('วันสิ้นสุด'));
    const aIdx = lowered.findIndex(
      (c) => c === 'amount' || c.includes('มูลค่า') || c.includes('จำนวนเงิน') || c.includes('ค่างาน')
    );

    if (tIdx !== -1 && (sIdx !== -1 || aIdx !== -1)) {
      headerRowIdx = r;
      colTask = tIdx;
      colStart = sIdx;
      colFinish = fIdx;
      colAmount = aIdx;
      colCode = lowered.findIndex((c) => c === 'ลำดับ' || c === 'ที่' || c === 'no' || c === 'item');
      break;
    }
  }

  if (headerRowIdx === -1) {
    throw new Error(
      'ไม่พบหัวตาราง (Task Name / รายการ, Start / วันเริ่ม, Finish / วันสิ้นสุด, Amount / มูลค่า) ในไฟล์นี้'
    );
  }

  // 2. Scan rows below header for project title, tasks, and % PLAN PROGRESS / % ACCUMULATIVE PLAN PROGRESS
  let projectTitle = '';
  let contractStart = '';
  let contractEnd = '';
  let currentCategory = 'งานทั่วไป';
  const tasks: BoqItem[] = [];

  let planProgressRowIdx = -1;
  let planProgressStartCol = -1;
  let periodDayCountsRowIdx = -1;

  // Check if a row above header has day counts per week (like 9, 7, 8, 8, ...)
  for (let r = 0; r < headerRowIdx; r++) {
    const row = rows[r] || [];
    let smallIntCount = 0;
    for (let c = 10; c < row.length; c++) {
      const n = parseNumber(row[c]);
      if (n >= 1 && n <= 31 && Number.isInteger(n)) smallIntCount++;
    }
    if (smallIntCount >= 4) {
      periodDayCountsRowIdx = r;
      break;
    }
  }

  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;

    const rowJoined = row.map((c) => String(c ?? '')).join(' ').toLowerCase();

    // Detect % PLAN PROGRESS row (used to extract exact weekly plan periods!)
    if (planProgressRowIdx === -1 && rowJoined.includes('% plan progress')) {
      planProgressRowIdx = r;
      // Find first numeric column after "% plan progress" label
      for (let c = row.length - 1; c >= 0; c--) {
        const txt = String(row[c] ?? '').toLowerCase();
        if (txt.includes('% plan progress')) {
          planProgressStartCol = c + 1;
          break;
        }
      }
      continue;
    }

    const taskName = String(row[colTask] ?? '').trim();
    if (!taskName) continue;

    const lowerName = taskName.toLowerCase();
    if (
      lowerName === 'total' ||
      lowerName.startsWith('รวม') ||
      lowerName.includes('ลงชื่อ') ||
      lowerName.includes('ผู้ควบคุมงาน') ||
      lowerName.includes('วิศวกร')
    ) {
      continue;
    }

    const startIso = colStart !== -1 ? parseFlexibleDate(row[colStart]) : '';
    const finishIso = colFinish !== -1 ? parseFlexibleDate(row[colFinish]) : '';
    const amount = colAmount !== -1 ? parseNumber(row[colAmount]) : 0;

    // Project title row (usually has "โครงการ" and Start/Finish, no amount)
    if (!projectTitle && taskName.includes('โครงการ') && amount === 0) {
      projectTitle = taskName;
      if (startIso) contractStart = startIso;
      if (finishIso) contractEnd = finishIso;
      continue;
    }

    // Category / section header row (e.g. "งานถนน", "งานขยายสะพาน กม. 4+086", "ค่าใช้จ่ายพิเศษตามข้อกำหนดฯ")
    if (amount === 0 && !startIso && !finishIso && taskName.length >= 3) {
      currentCategory = taskName;
      continue;
    }

    // Real BOQ task row must have positive amount
    if (amount > 0) {
      const codeStr = colCode !== -1 ? String(row[colCode] ?? '').replace(/\.0$/, '').trim() : '';
      const fullName = codeStr && !taskName.startsWith(codeStr) ? `${codeStr}. ${taskName}` : taskName;

      tasks.push({
        id: `imp-boq-${r}-${Date.now()}`,
        name: fullName,
        category: currentCategory,
        amount: Math.round(amount * 100) / 100,
        planStartDate: startIso || undefined,
        planEndDate: finishIso || undefined,
        installmentNo: 1,
      });

      if (startIso && (!contractStart || startIso < contractStart)) {
        contractStart = startIso;
      }
      if (finishIso && (!contractEnd || finishIso > contractEnd)) {
        contractEnd = finishIso;
      }
    }
  }

  if (tasks.length === 0) {
    throw new Error('ไม่พบรายการงานที่มีมูลค่า (Amount > 0) ในไฟล์นี้');
  }

  const totalAmount = Math.round(tasks.reduce((s, t) => s + t.amount, 0) * 100) / 100;

  // 3. Build Weekly S-Curve Periods
  const periods: ContractorPlanPeriod[] = [];

  // Try extracting exact periods from the file's "% PLAN PROGRESS" row first
  if (planProgressRowIdx !== -1 && planProgressStartCol !== -1) {
    const planRow = rows[planProgressRowIdx];
    const dayCountRow = periodDayCountsRowIdx !== -1 ? rows[periodDayCountsRowIdx] : null;
    // Find label row (like "23-31", "1-7", "8-15") near headerRowIdx + 2
    const labelRow = rows[headerRowIdx + 2] || [];

    let curDate = contractStart || '2025-01-01';
    let cum = 0;
    let wIdx = 1;

    for (let c = planProgressStartCol; c < planRow.length; c++) {
      const rawVal = planRow[c];
      if (rawVal === '' || rawVal === null || rawVal === undefined) continue;
      const pct = parseNumber(rawVal);
      if (pct < 0 || pct > 100) continue;

      const daySpan = dayCountRow ? Math.max(1, Math.round(parseNumber(dayCountRow[c])) || 7) : 7;
      const pStart = curDate;
      const pEnd = addDays(pStart, daySpan - 1);
      curDate = addDays(pEnd, 1);

      const rawLabel = String(labelRow[c] ?? '').trim();
      const label = rawLabel ? `ส.${wIdx} (${rawLabel})` : `สัปดาห์ที่ ${wIdx}`;

      cum = Math.min(100, Math.round((cum + pct) * 100) / 100);
      periods.push({
        id: `imp-plan-${wIdx}-${Date.now()}`,
        label,
        startDate: pStart,
        endDate: pEnd,
        periodPlanPercent: Math.round(pct * 100) / 100,
        cumPlanPercent: cum,
        boqPlanMatrix: {},
      });
      wIdx++;
    }

    if (periods.length > 0 && periods[periods.length - 1].cumPlanPercent > 99.5) {
      periods[periods.length - 1].cumPlanPercent = 100;
    }
  }

  // Fallback: generate weekly periods from contractStart..contractEnd and compute weights from task Start/Finish dates
  if (periods.length === 0 && contractStart && contractEnd) {
    let cur = contractStart;
    let wIdx = 1;
    let cum = 0;
    while (cur <= contractEnd && wIdx <= 60) {
      const nextEnd = addDays(cur, 6);
      const pEnd = nextEnd > contractEnd ? contractEnd : nextEnd;
      const pStartMs = new Date(cur + 'T00:00:00').getTime();
      const pEndMs = new Date(pEnd + 'T00:00:00').getTime();

      let periodWeight = 0;
      for (const t of tasks) {
        if (!t.planStartDate || !t.planEndDate) continue;
        const tStartMs = new Date(t.planStartDate + 'T00:00:00').getTime();
        const tEndMs = new Date(t.planEndDate + 'T00:00:00').getTime();
        const dur = Math.max(1, daysBetween(t.planStartDate, t.planEndDate) + 1);
        const ovStart = Math.max(pStartMs, tStartMs);
        const ovEnd = Math.min(pEndMs, tEndMs);
        if (ovEnd >= ovStart) {
          const ovDays = Math.round((ovEnd - ovStart) / 86400000) + 1;
          periodWeight += ((t.amount / totalAmount) * 100 * ovDays) / dur;
        }
      }

      const roundedPct = Math.round(periodWeight * 100) / 100;
      cum = Math.min(100, Math.round((cum + roundedPct) * 100) / 100);
      periods.push({
        id: `imp-plan-${wIdx}-${Date.now()}`,
        label: `สัปดาห์ที่ ${wIdx}`,
        startDate: cur,
        endDate: pEnd,
        periodPlanPercent: roundedPct,
        cumPlanPercent: cum,
        boqPlanMatrix: {},
      });

      if (pEnd >= contractEnd) break;
      cur = addDays(pEnd, 1);
      wIdx++;
    }
    if (periods.length > 0 && periods[periods.length - 1].cumPlanPercent > 99.5) {
      periods[periods.length - 1].cumPlanPercent = 100;
    }
  }

  return {
    fileName: file.name,
    sheetName,
    projectTitle,
    contractStart,
    contractEnd,
    totalAmount,
    tasks,
    periods,
  };
}
