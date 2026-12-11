import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  FileUp,
  GanttChart,
  Grid3X3,
  ListOrdered,
  Plus,
  Printer,
  RefreshCw,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { BoqItem, ContractorPlanPeriod, ProjectData } from '../types';
import { calculateWeekSummaries, getContractDuration, getEffectiveEndDate } from '../utils/calculations';
import {
  addDays,
  daysBetween,
  formatCurrency,
  formatPercent,
  formatThaiDate,
  toThaiDigits,
} from '../utils/thaiDate';
import { parseContractorPlanFile, type ImportedPlanData } from '../utils/planFileParser';

interface SCurveReportViewProps {
  project: ProjectData;
  onChange: (updated: ProjectData) => void;
}

type PlanInputMode = 'gantt' | 'matrix' | 'summary';

function formatQty(val: number): string {
  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(val || 0);
}

/** Generate a realistic S-Curve weight distribution across N periods summing to 100% */
function buildBellWeights(n: number): number[] {
  if (n <= 1) return [100];
  const raw: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const w = Math.pow(Math.sin(Math.PI * t), 1.4) + 0.2;
    raw.push(w);
  }
  const sum = raw.reduce((a, b) => a + b, 0);
  const pcts: number[] = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    if (i === n - 1) {
      pcts.push(Math.round((100 - acc) * 100) / 100);
    } else {
      const p = Math.round(((raw[i] / sum) * 100) * 100) / 100;
      pcts.push(p);
      acc += p;
    }
  }
  return pcts;
}

function generatePeriodsFromContract(
  startDate: string,
  endDate: string,
  mode: 'weekly' | 'monthly'
): ContractorPlanPeriod[] {
  const stepDays = mode === 'weekly' ? 7 : 30;
  const spans: { start: string; end: string }[] = [];
  let cur = startDate;
  let guard = 0;

  while (cur <= endDate && guard < 60) {
    const nextEnd = addDays(cur, stepDays - 1);
    const clampedEnd = nextEnd > endDate ? endDate : nextEnd;
    spans.push({ start: cur, end: clampedEnd });
    if (clampedEnd >= endDate) break;
    cur = addDays(clampedEnd, 1);
    guard++;
  }

  if (spans.length === 0) {
    spans.push({ start: startDate, end: endDate });
  }

  const weights = buildBellWeights(spans.length);
  let cum = 0;
  return spans.map((sp, idx) => {
    cum = Math.min(100, Math.round((cum + weights[idx]) * 100) / 100);
    if (idx === spans.length - 1) cum = 100;
    return {
      id: `plan-${mode}-${idx + 1}-${Date.now()}`,
      label: mode === 'weekly' ? `สัปดาห์ที่ ${idx + 1}` : `เดือนที่ ${idx + 1}`,
      startDate: sp.start,
      endDate: sp.end,
      periodPlanPercent: weights[idx],
      cumPlanPercent: cum,
      boqPlanMatrix: {},
    };
  });
}

/** Recalculate periodPlanPercent & cumPlanPercent from the BOQ × Period matrix */
function recalcPlanFromMatrix(
  periods: ContractorPlanPeriod[],
  boqItems: BoqItem[]
): ContractorPlanPeriod[] {
  const totalBoqAmount = boqItems.reduce((s, b) => s + (Number(b.amount) || 0), 0);
  if (totalBoqAmount <= 0) return periods;

  let cum = 0;
  return periods.map((p) => {
    const mat = p.boqPlanMatrix || {};
    let periodProjectPct = 0;

    for (const item of boqItems) {
      const weightPct = ((Number(item.amount) || 0) / totalBoqAmount) * 100;
      const entered = Number(mat[item.id]) || 0;
      if (entered <= 0) continue;

      const hasQty = item.quantity !== undefined && item.quantity > 0;
      const itemPct = hasQty ? (entered / item.quantity!) * 100 : entered;
      periodProjectPct += (weightPct * itemPct) / 100;
    }

    const roundedPeriod = Math.round(periodProjectPct * 100) / 100;
    cum = Math.min(100, Math.round((cum + roundedPeriod) * 100) / 100);

    return {
      ...p,
      periodPlanPercent: roundedPeriod,
      cumPlanPercent: cum,
    };
  });
}

/**
 * Calculate S-Curve weekly % plan from each BOQ item's Start & Finish dates
 * Formula (exact match to Department of Rural Roads Gantt S-Curve):
 *   itemWeeklyWeight = itemProjectWeight * (overlapDays / itemDurationDays)
 */
function recalcPlanFromGanttDates(
  periods: ContractorPlanPeriod[],
  boqItems: BoqItem[],
  fallbackStart: string,
  fallbackEnd: string
): ContractorPlanPeriod[] {
  const totalBoqAmount = boqItems.reduce((s, b) => s + (Number(b.amount) || 0), 0);
  if (totalBoqAmount <= 0 || periods.length === 0) return periods;

  let cum = 0;
  return periods.map((p, pIdx) => {
    const pStart = new Date(p.startDate + 'T00:00:00').getTime();
    const pEnd = new Date(p.endDate + 'T00:00:00').getTime();
    let periodWeight = 0;
    const matrix: Record<string, number> = {};

    for (const item of boqItems) {
      const iStartStr = item.planStartDate || fallbackStart;
      const iEndStr = item.planEndDate || fallbackEnd;
      if (!iStartStr || !iEndStr) continue;

      const iStart = new Date(iStartStr + 'T00:00:00').getTime();
      const iEnd = new Date(iEndStr + 'T00:00:00').getTime();
      if (isNaN(iStart) || isNaN(iEnd) || iEnd < iStart) continue;

      const taskDurDays = Math.max(1, Math.round((iEnd - iStart) / 86400000) + 1);
      const overlapStart = Math.max(pStart, iStart);
      const overlapEnd = Math.min(pEnd, iEnd);

      if (overlapEnd >= overlapStart) {
        const overlapDays = Math.round((overlapEnd - overlapStart) / 86400000) + 1;
        const ratio = overlapDays / taskDurDays;
        const weightPct = ((Number(item.amount) || 0) / totalBoqAmount) * 100;
        periodWeight += weightPct * ratio;

        const hasQty = item.quantity !== undefined && item.quantity > 0;
        const target = hasQty ? item.quantity! : 100;
        matrix[item.id] = Math.round(target * ratio * 100) / 100;
      }
    }

    const roundedPeriod = Math.round(periodWeight * 100) / 100;
    cum = Math.min(100, Math.round((cum + roundedPeriod) * 100) / 100);
    if (pIdx === periods.length - 1 && cum > 99.5) cum = 100;

    return {
      ...p,
      periodPlanPercent: roundedPeriod,
      cumPlanPercent: cum,
      boqPlanMatrix: matrix,
    };
  });
}

export const SCurveReportView: React.FC<SCurveReportViewProps> = ({ project, onChange }) => {
  const [inputMode, setInputMode] = useState<PlanInputMode>('gantt');
  const [useThaiDigits, setUseThaiDigits] = useState(true);
  const [syncedToast, setSyncedToast] = useState(false);
  const [importPreview, setImportPreview] = useState<ImportedPlanData | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importReplaceBoq, setImportReplaceBoq] = useState(true);
  const [importUpdateContract, setImportUpdateContract] = useState(true);

  const weekSummaries = calculateWeekSummaries(project);
  const totalDuration = getContractDuration(project);
  const effectiveEnd = getEffectiveEndDate(project);
  const totalBoqAmount = project.boqItems.reduce((s, b) => s + (Number(b.amount) || 0), 0);
  const chair = project.committee.find((c) => c.role === 'ประธานกรรมการฯ') || project.committee[0];
  const leadSupervisor = project.supervisors[0];
  const n = (v: string | number) => toThaiDigits(v, useThaiDigits);

  const plan: ContractorPlanPeriod[] = useMemo(() => {
    if (project.contractorPlan && project.contractorPlan.length > 0) {
      return project.contractorPlan;
    }
    let prev = 0;
    return project.weeks.map((w) => {
      const cum = Number(w.plannedPercent) || 0;
      const period = Math.max(0, Math.round((cum - prev) * 100) / 100);
      prev = cum;
      return {
        id: `plan-w-${w.id}`,
        label: `สัปดาห์ที่ ${w.weekNo}`,
        startDate: w.startDate,
        endDate: w.endDate,
        periodPlanPercent: period,
        cumPlanPercent: cum,
        boqPlanMatrix: {},
      };
    });
  }, [project.contractorPlan, project.weeks]);

  const savePlan = (nextPlan: ContractorPlanPeriod[]) => {
    onChange({ ...project, contractorPlan: nextPlan });
  };

  const recalcFromPeriod = (rows: ContractorPlanPeriod[]): ContractorPlanPeriod[] => {
    let acc = 0;
    return rows.map((r) => {
      acc = Math.min(100, Math.round((acc + (Number(r.periodPlanPercent) || 0)) * 100) / 100);
      return { ...r, cumPlanPercent: acc };
    });
  };

  const handleMatrixCellChange = (periodIdx: number, boqId: string, val: number) => {
    const next = plan.map((p, idx) => {
      if (idx !== periodIdx) return p;
      return {
        ...p,
        boqPlanMatrix: {
          ...(p.boqPlanMatrix || {}),
          [boqId]: Math.max(0, val),
        },
      };
    });
    savePlan(recalcPlanFromMatrix(next, project.boqItems));
  };

  const handleTaskDateChange = (
    boqIdx: number,
    field: 'planStartDate' | 'planEndDate',
    value: string
  ) => {
    const nextBoq = [...project.boqItems];
    nextBoq[boqIdx] = { ...nextBoq[boqIdx], [field]: value };
    const nextPlan = recalcPlanFromGanttDates(plan, nextBoq, project.startDate, effectiveEnd);
    onChange({ ...project, boqItems: nextBoq, contractorPlan: nextPlan });
  };

  const handleApplyGanttToSCurve = () => {
    const nextPlan = recalcPlanFromGanttDates(
      plan,
      project.boqItems,
      project.startDate,
      effectiveEnd
    );
    savePlan(nextPlan);
  };

  const handlePlanFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const parsed = await parseContractorPlanFile(file);
      setImportPreview(parsed);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์แผนงานได้ กรุณาตรวจสอบรูปแบบไฟล์'
      );
      setImportPreview(null);
    }
    e.target.value = '';
  };

  const handleConfirmPlanImport = () => {
    if (!importPreview) return;
    const nextBoq = importReplaceBoq ? importPreview.tasks : project.boqItems;
    const nextStart =
      importUpdateContract && importPreview.contractStart
        ? importPreview.contractStart
        : project.startDate;
    const nextEnd =
      importUpdateContract && importPreview.contractEnd
        ? importPreview.contractEnd
        : project.endDate;
    const nextAmount =
      importUpdateContract && importPreview.totalAmount > 0
        ? importPreview.totalAmount
        : project.contractAmount;
    const nextName =
      importUpdateContract && importPreview.projectTitle
        ? importPreview.projectTitle
        : project.projectName;

    // Also compute boqPlanMatrix for each period so Weekly Tracking shows planned qty/pct per item!
    const enrichedPeriods = recalcPlanFromGanttDates(
      importPreview.periods,
      nextBoq,
      nextStart,
      nextEnd
    );
    // Preserve exact imported weekly % if the file had an explicit % PLAN PROGRESS row
    const finalPeriods = importPreview.periods.map((orig, idx) => ({
      ...orig,
      boqPlanMatrix: enrichedPeriods[idx]?.boqPlanMatrix || {},
    }));

    onChange({
      ...project,
      projectName: nextName,
      startDate: nextStart,
      endDate: nextEnd,
      contractAmount: nextAmount,
      boqItems: nextBoq,
      contractorPlan: finalPeriods,
    });
    setImportPreview(null);
  };

  /** Quick helper: distribute a BOQ item evenly across all periods */
  const handleDistributeItemEvenly = (item: BoqItem) => {
    if (plan.length === 0) return;
    const totalTarget = item.quantity && item.quantity > 0 ? item.quantity : 100;
    const even = Math.floor((totalTarget / plan.length) * 100) / 100;
    let acc = 0;
    const next = plan.map((p, idx) => {
      const val =
        idx === plan.length - 1
          ? Math.round((totalTarget - acc) * 100) / 100
          : even;
      acc += val;
      return {
        ...p,
        boqPlanMatrix: {
          ...(p.boqPlanMatrix || {}),
          [item.id]: val,
        },
      };
    });
    savePlan(recalcPlanFromMatrix(next, project.boqItems));
  };

  const handlePeriodPercentChange = (idx: number, val: number) => {
    const next = [...plan];
    next[idx] = { ...next[idx], periodPlanPercent: Math.max(0, val) };
    savePlan(recalcFromPeriod(next));
  };

  const handleCumPercentChange = (idx: number, val: number) => {
    const clamped = Math.min(100, Math.max(0, val));
    const next = [...plan];
    const prevCum = idx > 0 ? next[idx - 1].cumPlanPercent : 0;
    next[idx] = {
      ...next[idx],
      cumPlanPercent: clamped,
      periodPlanPercent: Math.max(0, Math.round((clamped - prevCum) * 100) / 100),
    };
    if (idx + 1 < next.length) {
      next[idx + 1] = {
        ...next[idx + 1],
        periodPlanPercent: Math.max(
          0,
          Math.round((next[idx + 1].cumPlanPercent - clamped) * 100) / 100
        ),
      };
    }
    savePlan(next);
  };

  const handleGenerate = (mode: 'weekly' | 'monthly') => {
    const generated = generatePeriodsFromContract(project.startDate, effectiveEnd, mode);
    savePlan(generated);
  };

  const handleAddRow = () => {
    const last = plan[plan.length - 1];
    const nextStart = last ? addDays(last.endDate, 1) : project.startDate;
    const nextEnd = addDays(nextStart, 6);
    const next: ContractorPlanPeriod[] = [
      ...plan,
      {
        id: `plan-custom-${Date.now()}`,
        label: `สัปดาห์ที่ ${plan.length + 1}`,
        startDate: nextStart,
        endDate: nextEnd,
        periodPlanPercent: 0,
        cumPlanPercent: last ? last.cumPlanPercent : 0,
        boqPlanMatrix: {},
      },
    ];
    savePlan(next);
  };

  const handleSyncToWeeks = () => {
    const nextWeeks = project.weeks.map((w, idx) => {
      const matched =
        plan.find((p) => w.endDate >= p.startDate && w.endDate <= p.endDate) || plan[idx];
      if (!matched) return w;
      return { ...w, plannedPercent: matched.cumPlanPercent };
    });
    onChange({ ...project, contractorPlan: plan, weeks: nextWeeks });
    setSyncedToast(true);
    setTimeout(() => setSyncedToast(false), 2000);
  };

  // Match actual progress from weekly reports to each plan period
  const chartRows = useMemo(() => {
    return plan.map((p, idx) => {
      const matchingByDate = weekSummaries.filter(
        (ws) => ws.endDate >= p.startDate && ws.endDate <= p.endDate
      );
      let actualCum: number | null = null;
      if (matchingByDate.length > 0) {
        actualCum = matchingByDate[matchingByDate.length - 1].cumActualPercent;
      } else if (idx < weekSummaries.length) {
        actualCum = weekSummaries[idx].cumActualPercent;
      }
      const variance = actualCum !== null ? actualCum - p.cumPlanPercent : null;
      return {
        ...p,
        actualCum,
        variance,
      };
    });
  }, [plan, weekSummaries]);

  const totalPlanSum = plan.reduce((s, r) => s + (Number(r.periodPlanPercent) || 0), 0);

  // SVG S-Curve Dimensions
  const svgW = 760;
  const svgH = 300;
  const padL = 50;
  const padR = 26;
  const padT = 26;
  const padB = 46;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const plotPoints = [
    { label: 'เริ่ม', planCum: 0, actualCum: 0 as number | null },
    ...chartRows.map((r) => ({
      label: r.label.replace('สัปดาห์ที่ ', 'ส.').replace('เดือนที่ ', 'ด.'),
      planCum: Math.min(100, Math.max(0, r.cumPlanPercent)),
      actualCum: r.actualCum !== null ? Math.min(100, Math.max(0, r.actualCum)) : null,
    })),
  ];

  const getX = (i: number) =>
    plotPoints.length <= 1 ? padL : padL + (i / (plotPoints.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - (val / 100) * plotH;

  const planPath = plotPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.planCum).toFixed(1)}`)
    .join(' ');

  const actualDefined = plotPoints
    .map((p, i) => ({ i, val: p.actualCum }))
    .filter((x): x is { i: number; val: number } => x.val !== null);

  const actualPath = actualDefined
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(pt.i).toFixed(1)} ${getY(pt.val).toFixed(1)}`)
    .join(' ');

  const actualArea =
    actualDefined.length > 1
      ? `${actualPath} L ${getX(actualDefined[actualDefined.length - 1].i).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL} ${(padT + plotH).toFixed(1)} Z`
      : '';

  return (
    <div className="space-y-6">
      {/* Editor Controls (no-print) */}
      <div className="no-print space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-heading text-base font-bold text-slate-900">
                กรอกแผนงานของผู้รับจ้าง (ปริมาณงานต่อสัปดาห์) & สร้างกราฟ S-Curve
              </h3>
              <p className="text-xs text-slate-500">
                กรอกปริมาณงานที่ผู้รับจ้างวางแผนในแต่ละสัปดาห์ ระบบจะคำนวณ % แผนงานสะสม S-Curve และส่งไปเทียบกับผลงานจริงให้อัตโนมัติ
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700">
              <FileUp className="h-3.5 w-3.5" /> นำเข้าแผนจาก Excel / CSV
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handlePlanFileUpload}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => handleGenerate('weekly')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <CalendarRange className="h-3.5 w-3.5" /> สร้างสัปดาห์ตามสัญญา
            </button>
            <button
              type="button"
              onClick={() => handleGenerate('monthly')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <Sparkles className="h-3.5 w-3.5" /> สร้างรายเดือนตามสัญญา
            </button>
            <button
              type="button"
              onClick={handleAddRow}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Plus className="h-3.5 w-3.5" /> เพิ่มสัปดาห์
            </button>
          </div>
        </div>

        {/* Import Error */}
        {importError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{importError}</span>
          </div>
        )}

        {/* Import Preview Confirmation Box */}
        {importPreview && (
          <div className="space-y-3 rounded-xl border-2 border-emerald-300 bg-emerald-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <span>อ่านไฟล์แผนงานสำเร็จ: {importPreview.fileName}</span>
              </div>
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                ยกเลิก
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 text-xs text-emerald-950 sm:grid-cols-3">
              <div className="rounded-lg bg-white/80 p-2.5">
                <span className="text-slate-500">รายการงานที่พบ:</span>{' '}
                <strong>{importPreview.tasks.length} รายการ</strong>
                <div className="text-[11px] font-semibold text-blue-700">
                  รวม {formatCurrency(importPreview.totalAmount)} บาท
                </div>
              </div>
              <div className="rounded-lg bg-white/80 p-2.5">
                <span className="text-slate-500">ระยะเวลาตามแผน:</span>
                <div className="font-bold">
                  {formatThaiDate(importPreview.contractStart)} – {formatThaiDate(importPreview.contractEnd)}
                </div>
              </div>
              <div className="rounded-lg bg-white/80 p-2.5">
                <span className="text-slate-500">จำนวนช่วงเวลา S-Curve:</span>{' '}
                <strong>{importPreview.periods.length} สัปดาห์</strong>
                <div className="text-[11px] text-emerald-700">
                  แผนสะสมปลายทาง {importPreview.periods[importPreview.periods.length - 1]?.cumPlanPercent ?? 0}%
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={importReplaceBoq}
                    onChange={(e) => setImportReplaceBoq(e.target.checked)}
                  />
                  นำเข้ารายการ BOQ พร้อมวันเริ่ม–สิ้นสุดทั้ง {importPreview.tasks.length} รายการ
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={importUpdateContract}
                    onChange={(e) => setImportUpdateContract(e.target.checked)}
                  />
                  อัปเดตวันเริ่ม–สิ้นสุดและค่างานตามสัญญา
                </label>
              </div>
              <button
                type="button"
                onClick={handleConfirmPlanImport}
                className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
              >
                ยืนยันนำเข้าแผนงานทั้งหมด
              </button>
            </div>
          </div>
        )}

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setInputMode('gantt')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                inputMode === 'gantt'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GanttChart className="h-3.5 w-3.5" /> กรอกวันเริ่ม–วันสิ้นสุด (Gantt + S-Curve อัตโนมัติ)
            </button>
            <button
              type="button"
              onClick={() => setInputMode('matrix')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                inputMode === 'matrix'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" /> กรอกปริมาณรายสัปดาห์ (Matrix)
            </button>
            <button
              type="button"
              onClick={() => setInputMode('summary')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                inputMode === 'summary'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListOrdered className="h-3.5 w-3.5" /> กรอก % รวมแบบย่อ
            </button>
          </div>

          {inputMode === 'gantt' && (
            <button
              type="button"
              onClick={handleApplyGanttToSCurve}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <RefreshCw className="h-3.5 w-3.5" /> คำนวณ S-Curve จากวันเริ่ม–สิ้นสุด
            </button>
          )}
        </div>

        {/* MODE 0: GANTT START/FINISH SCHEDULE (Exact match to Department of Rural Roads Plan) */}
        {inputMode === 'gantt' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600">
              กรอก <strong>วันเริ่ม (Start)</strong> และ <strong>วันสิ้นสุด (Finish)</strong> ของแต่ละรายการตามแผนผู้รับจ้าง — ระบบจะคำนวณ <strong>ระยะเวลา (วัน)</strong>, <strong>%Project Weight</strong> และเฉลี่ยค่าน้ำหนักลงแต่ละสัปดาห์สร้างกราฟ <strong>S-Curve</strong> ให้อัตโนมัติ
            </p>
            <div className="max-h-96 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 font-semibold text-slate-700">
                  <tr className="border-b border-slate-200">
                    <th className="w-10 px-2 py-2 text-center">ลำดับ</th>
                    <th className="min-w-[200px] px-2 py-2">รายการงาน (Task Name)</th>
                    <th className="w-32 px-2 py-2">วันเริ่ม (Start)</th>
                    <th className="w-32 px-2 py-2">วันสิ้นสุด (Finish)</th>
                    <th className="w-16 px-2 py-2 text-center">ระยะเวลา</th>
                    <th className="w-28 px-2 py-2 text-right">มูลค่า (บาท)</th>
                    <th className="w-20 px-2 py-2 text-right">% Weight</th>
                    <th className="min-w-[160px] px-2 py-2">แถบแผนงาน (Gantt)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {project.boqItems.map((item, idx) => {
                    const startStr = item.planStartDate || project.startDate;
                    const endStr = item.planEndDate || effectiveEnd;
                    const dur = Math.max(1, daysBetween(startStr, endStr) + 1);
                    const weightPct =
                      totalBoqAmount > 0 ? ((Number(item.amount) || 0) / totalBoqAmount) * 100 : 0;

                    // Gantt bar positioning within contract duration
                    const offsetDays = Math.max(0, daysBetween(project.startDate, startStr));
                    const leftPct = Math.min(100, (offsetDays / Math.max(1, totalDuration)) * 100);
                    const widthPct = Math.min(
                      100 - leftPct,
                      Math.max(4, (dur / Math.max(1, totalDuration)) * 100)
                    );

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-2 py-1.5 text-center text-slate-500">{idx + 1}</td>
                        <td className="px-2 py-1.5 font-semibold text-slate-800">
                          {item.name || '(ไม่มีชื่อรายการ)'}
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="date"
                            value={startStr}
                            onChange={(e) => handleTaskDateChange(idx, 'planStartDate', e.target.value)}
                            className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="date"
                            value={endStr}
                            onChange={(e) => handleTaskDateChange(idx, 'planEndDate', e.target.value)}
                            className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-center font-bold text-slate-700">
                          {dur} วัน
                        </td>
                        <td className="px-2 py-1.5 text-right text-slate-700">
                          {formatCurrency(item.amount)}
                        </td>
                        <td className="px-2 py-1.5 text-right font-bold text-blue-700">
                          {formatPercent(weightPct)}%
                        </td>
                        <td className="px-2 py-1.5">
                          <div className="relative h-4 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="absolute top-0 bottom-0 rounded-full bg-blue-600/85"
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              title={`${formatThaiDate(startStr)} – ${formatThaiDate(endStr)} (${dur} วัน)`}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MODE 1: BOQ × WEEK QUANTITY MATRIX */}
        {inputMode === 'matrix' && (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-700">
                <tr className="border-b border-slate-200">
                  <th className="sticky left-0 z-10 min-w-[230px] bg-slate-50 px-3 py-2.5">
                    รายการงาน (BOQ)
                  </th>
                  <th className="w-24 px-2 py-2.5 text-right">ปริมาณรวม</th>
                  <th className="w-16 px-2 py-2.5 text-right">สัดส่วน</th>
                  {plan.map((p, pIdx) => (
                    <th key={p.id} className="min-w-[88px] px-1.5 py-2 text-center">
                      <div className="font-bold text-slate-900">
                        {p.label.replace('สัปดาห์ที่ ', 'ส.')}
                      </div>
                      <div className="text-[10px] font-normal text-slate-400">
                        {p.startDate.slice(5)}
                      </div>
                      {plan.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            savePlan(
                              recalcPlanFromMatrix(
                                plan.filter((_, i) => i !== pIdx),
                                project.boqItems
                              )
                            )
                          }
                          title="ลบคอลัมน์นี้"
                          className="mt-0.5 text-[10px] text-rose-400 hover:text-rose-600"
                        >
                          ลบ
                        </button>
                      )}
                    </th>
                  ))}
                  <th className="w-28 px-2 py-2.5 text-right">วางแผนแล้ว</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {project.boqItems.map((item, rIdx) => {
                  const weightPct =
                    totalBoqAmount > 0 ? ((Number(item.amount) || 0) / totalBoqAmount) * 100 : 0;
                  const hasQty = item.quantity !== undefined && item.quantity > 0;
                  const targetTotal = hasQty ? item.quantity! : 100;
                  const unitLabel = hasQty ? item.unit || 'หน่วย' : '%';
                  const rowSum = plan.reduce(
                    (s, p) => s + (Number(p.boqPlanMatrix?.[item.id]) || 0),
                    0
                  );
                  const isExact = Math.abs(rowSum - targetTotal) <= 0.05;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="sticky left-0 z-10 bg-white px-3 py-2">
                        <div className="font-semibold text-slate-800">
                          {rIdx + 1}. {item.name || '(ไม่มีชื่อรายการ)'}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDistributeItemEvenly(item)}
                          className="mt-0.5 text-[10px] font-semibold text-blue-600 hover:underline"
                        >
                          กระจายเท่ากันทุกสัปดาห์
                        </button>
                      </td>
                      <td className="px-2 py-2 text-right font-semibold text-slate-700">
                        {formatQty(targetTotal)} {unitLabel}
                      </td>
                      <td className="px-2 py-2 text-right text-blue-700 font-semibold">
                        {formatPercent(weightPct)}%
                      </td>
                      {plan.map((p, pIdx) => {
                        const cellVal = p.boqPlanMatrix?.[item.id] ?? 0;
                        return (
                          <td key={p.id} className="px-1 py-1.5">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={cellVal === 0 ? '' : cellVal}
                              placeholder="0"
                              onChange={(e) =>
                                handleMatrixCellChange(
                                  pIdx,
                                  item.id,
                                  Number(e.target.value) || 0
                                )
                              }
                              className={`w-full rounded-md border px-1.5 py-1 text-right text-xs font-semibold ${
                                cellVal > 0
                                  ? 'border-blue-400 bg-blue-50/60 text-blue-900'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            />
                          </td>
                        );
                      })}
                      <td
                        className={`px-2 py-2 text-right font-bold ${
                          isExact
                            ? 'text-emerald-700'
                            : rowSum > targetTotal
                            ? 'text-rose-600'
                            : 'text-amber-700'
                        }`}
                      >
                        {formatQty(rowSum)} / {formatQty(targetTotal)}
                        <div className="text-[10px] font-medium">
                          {isExact ? 'ครบ 100% ✓' : `${unitLabel}`}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-blue-50/60 font-bold text-slate-800">
                  <td colSpan={3} className="sticky left-0 bg-blue-50/90 px-3 py-2 text-right">
                    แผนงานประจำสัปดาห์ (% โครงการ)
                  </td>
                  {plan.map((p) => (
                    <td key={p.id} className="px-1.5 py-2 text-center text-blue-800">
                      {formatPercent(p.periodPlanPercent)}%
                    </td>
                  ))}
                  <td className="px-2 py-2 text-right text-blue-900">
                    {formatPercent(totalPlanSum)}%
                  </td>
                </tr>
                <tr className="border-t border-slate-200 bg-indigo-50/70 font-bold text-indigo-900">
                  <td colSpan={3} className="sticky left-0 bg-indigo-50/90 px-3 py-2 text-right">
                    แผนงานสะสม S-Curve (%)
                  </td>
                  {plan.map((p) => (
                    <td key={p.id} className="px-1.5 py-2 text-center">
                      {formatPercent(p.cumPlanPercent)}%
                    </td>
                  ))}
                  <td className="px-2 py-2 text-right">
                    {plan.length > 0 ? `${formatPercent(plan[plan.length - 1].cumPlanPercent)}%` : '0%'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* MODE 2: COMPACT SUMMARY % TABLE */}
        {inputMode === 'summary' && (
          <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="w-32 px-3 py-2">ช่วงเวลา</th>
                  <th className="w-36 px-2 py-2">ตั้งแต่วันที่</th>
                  <th className="w-36 px-2 py-2">ถึงวันที่</th>
                  <th className="w-32 px-2 py-2 text-right bg-blue-50/70 text-blue-800">
                    แผนในช่วงนี้ (%)
                  </th>
                  <th className="w-32 px-2 py-2 text-right bg-indigo-50/70 text-indigo-800">
                    แผนสะสม (%)
                  </th>
                  <th className="w-28 px-2 py-2 text-right">ผลงานจริง (%)</th>
                  <th className="w-10 px-2 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {chartRows.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-slate-50/60">
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={row.label}
                        onChange={(e) => {
                          const next = [...plan];
                          next[idx] = { ...plan[idx], label: e.target.value };
                          savePlan(next);
                        }}
                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="date"
                        value={row.startDate}
                        onChange={(e) => {
                          const next = [...plan];
                          next[idx] = { ...plan[idx], startDate: e.target.value };
                          savePlan(next);
                        }}
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="date"
                        value={row.endDate}
                        onChange={(e) => {
                          const next = [...plan];
                          next[idx] = { ...plan[idx], endDate: e.target.value };
                          savePlan(next);
                        }}
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs"
                      />
                    </td>
                    <td className="bg-blue-50/30 px-2 py-1.5">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={row.periodPlanPercent}
                        onChange={(e) => handlePeriodPercentChange(idx, Number(e.target.value) || 0)}
                        className="w-full rounded border border-blue-300 bg-white px-2 py-1 text-right text-sm font-semibold text-blue-800"
                      />
                    </td>
                    <td className="bg-indigo-50/30 px-2 py-1.5">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={row.cumPlanPercent}
                        onChange={(e) => handleCumPercentChange(idx, Number(e.target.value) || 0)}
                        className="w-full rounded border border-indigo-300 bg-white px-2 py-1 text-right text-sm font-bold text-indigo-800"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-right text-xs font-bold text-slate-700">
                      {row.actualCum !== null ? `${formatPercent(row.actualCum)}%` : '-'}
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      {plan.length > 1 && (
                        <button
                          onClick={() =>
                            savePlan(recalcFromPeriod(plan.filter((p) => p.id !== row.id)))
                          }
                          className="rounded p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span>
              รวมแผนงานทั้งหมด:{' '}
              <strong
                className={
                  Math.abs(totalPlanSum - 100) <= 0.1 ? 'text-emerald-700' : 'text-rose-600'
                }
              >
                {formatPercent(totalPlanSum)}%
              </strong>
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={useThaiDigits}
                onChange={(e) => setUseThaiDigits(e.target.checked)}
              />
              ใช้ตัวเลขไทยในรายงานพิมพ์ (๐๑๒๓)
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleSyncToWeeks}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-600 bg-white px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
            >
              {syncedToast ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> ซิงค์แผนเข้าทุกสัปดาห์แล้ว!
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" /> ซิงค์แผนนี้ไปที่รายงานสัปดาห์
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" /> พิมพ์ / บันทึกกราฟ S-Curve (A4)
            </button>
          </div>
        </div>
      </div>

      {/* PRINTABLE OFFICIAL S-CURVE REPORT (A4) */}
      <div className="print-page official-doc official-doc-sheet mx-auto max-w-full overflow-x-auto rounded-xl border border-slate-300 shadow-md">
        <div className="relative flex min-h-[1.5cm] items-center justify-center border-b-2 border-black pb-2">
          <img
            src="/garuda.png"
            alt="ตราครุฑ"
            className="absolute top-0 left-0 h-[1.35cm] w-auto object-contain"
          />
          <div className="text-center">
            <h2 className="text-[20px] font-bold text-black">
              กราฟเปรียบเทียบแผนงานกับผลการปฏิบัติงาน (S-Curve)
            </h2>
            <p className="text-[14.5px] font-semibold text-black">
              {n(project.organizationName)} {n(project.organizationLocation)}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-0.5 text-[14.5px]">
          <p className="col-span-2">
            <span className="font-bold">โครงการ:</span> {n(project.projectName)} ({n(project.location)})
          </p>
          <p>
            <span className="font-bold">สัญญาจ้างเลขที่:</span> {n(project.contractNo)} ลงวันที่{' '}
            {n(formatThaiDate(project.contractDate))}
          </p>
          <p>
            <span className="font-bold">ค่างานตามสัญญา:</span> {n(formatCurrency(project.contractAmount))} บาท
          </p>
          <p>
            <span className="font-bold">ระยะเวลาก่อสร้าง:</span> {n(formatThaiDate(project.startDate))} –{' '}
            {n(formatThaiDate(effectiveEnd))} ({n(totalDuration)} วัน)
          </p>
          <p>
            <span className="font-bold">ผู้รับจ้าง:</span> {n(project.contractorName)}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-end gap-5 text-[13px] font-semibold">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-6 border-t-2 border-dashed border-slate-700" />
            แผนงานสะสมของผู้รับจ้าง (%)
          </span>
          <span className="flex items-center gap-1.5 text-blue-800">
            <span className="inline-block h-1 w-6 rounded bg-blue-700" />
            ผลงานจริงสะสม (%)
          </span>
        </div>

        <div className="mt-1 rounded-lg border border-black/80 bg-white p-2">
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-auto w-full">
            <defs>
              <linearGradient id="scurvePrintGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((v) => {
              const y = getY(v);
              const major = v % 20 === 0;
              return (
                <g key={v}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={svgW - padR}
                    y2={y}
                    stroke={major ? '#94a3b8' : '#e2e8f0'}
                    strokeWidth={v === 0 ? 1.5 : 1}
                    strokeDasharray={v === 0 ? undefined : '3 3'}
                  />
                  {major && (
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#1e293b"
                      fontWeight="600"
                    >
                      {n(v)}%
                    </text>
                  )}
                </g>
              );
            })}

            {plotPoints.map((_, i) => (
              <line
                key={i}
                x1={getX(i)}
                y1={padT}
                x2={getX(i)}
                y2={padT + plotH}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
            ))}

            {actualArea && <path d={actualArea} fill="url(#scurvePrintGrad)" />}

            <path
              d={planPath}
              fill="none"
              stroke="#334155"
              strokeWidth="2.5"
              strokeDasharray="6 4"
            />

            {actualPath && (
              <path d={actualPath} fill="none" stroke="#1d4ed8" strokeWidth="3" />
            )}

            {plotPoints.map((p, i) => {
              const x = getX(i);
              const yPlan = getY(p.planCum);
              const yAct = p.actualCum !== null ? getY(p.actualCum) : null;
              const showEvery = plotPoints.length > 16 ? 2 : 1;
              return (
                <g key={i}>
                  <circle cx={x} cy={yPlan} r="3.5" fill="#334155" stroke="#fff" strokeWidth="1.2" />
                  {i > 0 && i % showEvery === 0 && (
                    <text
                      x={x}
                      y={yPlan - 7}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="#334155"
                    >
                      {n(p.planCum.toFixed(0))}%
                    </text>
                  )}
                  {yAct !== null && p.actualCum !== null && (
                    <>
                      <circle cx={x} cy={yAct} r="4.5" fill="#1d4ed8" stroke="#fff" strokeWidth="1.5" />
                      {i > 0 && (
                        <text
                          x={x}
                          y={yAct + 14}
                          textAnchor="middle"
                          fontSize="9.5"
                          fill="#1d4ed8"
                          fontWeight="700"
                        >
                          {n(p.actualCum.toFixed(1))}%
                        </text>
                      )}
                    </>
                  )}
                  {i % showEvery === 0 && (
                    <text
                      x={x}
                      y={svgH - 14}
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="#0f172a"
                      fontWeight="600"
                    >
                      {n(p.label)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="mt-3">
          <table className="w-full border-collapse border border-black text-center text-[13px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-black px-2 py-1 font-bold">ช่วงเวลา</th>
                <th className="border border-black px-2 py-1 font-bold">ระยะเวลา</th>
                <th className="border border-black px-2 py-1 font-bold">แผนงานช่วงนี้ (%)</th>
                <th className="border border-black px-2 py-1 font-bold">แผนงานสะสม (%)</th>
                <th className="border border-black px-2 py-1 font-bold">ผลงานจริงสะสม (%)</th>
                <th className="border border-black px-2 py-1 font-bold">เร็ว / ช้า กว่าแผน (%)</th>
              </tr>
            </thead>
            <tbody>
              {chartRows.map((r) => (
                <tr key={r.id}>
                  <td className="border border-black px-2 py-1 text-left font-semibold">{n(r.label)}</td>
                  <td className="border border-black px-2 py-1 text-[12px]">
                    {n(formatThaiDate(r.startDate))} – {n(formatThaiDate(r.endDate))}
                  </td>
                  <td className="border border-black px-2 py-1">{n(formatPercent(r.periodPlanPercent))}</td>
                  <td className="border border-black px-2 py-1 font-semibold">
                    {n(formatPercent(r.cumPlanPercent))}
                  </td>
                  <td className="border border-black px-2 py-1 font-bold">
                    {r.actualCum !== null ? n(formatPercent(r.actualCum)) : '-'}
                  </td>
                  <td className="border border-black px-2 py-1">
                    {r.variance !== null
                      ? r.variance < -0.01
                        ? `ช้า ${n(formatPercent(Math.abs(r.variance)))}%`
                        : `เร็ว +${n(formatPercent(r.variance))}%`
                      : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-6 text-center text-[14.5px]">
          <div>
            <p>(ลงชื่อ) .................................................... ผู้ควบคุมงาน</p>
            <p className="mt-0.5">({n(leadSupervisor?.name || '............................................')})</p>
          </div>
          <div>
            <p>(ลงชื่อ) .................................................... ประธานกรรมการฯ</p>
            <p className="mt-0.5">({n(chair?.name || '............................................')})</p>
          </div>
        </div>
      </div>
    </div>
  );
};
