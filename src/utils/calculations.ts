import type { ProjectData } from '../types';
import { daysBetween } from './thaiDate';

export interface BoqWeekRow {
  id: string;
  name: string;
  category: string;
  amount: number;
  installmentNo: number;
  weightPercent: number; // สัดส่วนงาน (%)
  prevItemPercent: number; // % ของรายการนี้สะสมถึงสัปดาห์ก่อน
  thisWeekItemPercent: number; // % ของรายการนี้ในสัปดาห์นี้
  cumItemPercent: number; // % ของรายการนี้สะสมรวม
  prevProjectPercent: number; // ผลงานรวม % ของโครงการถึงสัปดาห์ก่อน
  thisWeekProjectPercent: number; // ผลงานรวม % ของโครงการในสัปดาห์นี้
  cumProjectPercent: number; // ผลงานรวม % ของโครงการสะสม
}

export interface InstallmentProgressSummary {
  installmentNo: number;
  submissionNo: number; // ส่งครั้งที่ (1, 2, 3, ...)
  totalAmount: number;
  progressPercent: number; // 0 - 100 (weighted by BOQ item amount within this installment)
  completedItemsCount: number;
  totalItemsCount: number;
  isComplete: boolean; // true when totalItemsCount > 0 and progressPercent >= 99.99
  readyToDeliver: boolean; // true when isComplete && (inspectionStatus === 'รอส่งมอบ' || 'ไม่ผ่าน/ให้แก้ไข')
  workStatus:
    | 'พร้อมส่งงาน'
    | 'ส่งมอบแล้ว'
    | 'ไม่ผ่าน/ให้แก้ไข'
    | 'ตรวจรับแล้ว'
    | 'กำลังดำเนินการ'
    | 'ยังไม่เริ่ม'
    | 'ยังไม่มีรายการ';
  inspectionStatus: 'รอส่งมอบ' | 'ส่งมอบแล้ว' | 'ไม่ผ่าน/ให้แก้ไข' | 'ตรวจรับแล้ว';
  submissions: {
    id: string;
    submissionNo: number;
    status: 'รอส่งมอบ' | 'ส่งมอบแล้ว' | 'ไม่ผ่าน/ให้แก้ไข' | 'ตรวจรับแล้ว';
    completedDate: string;
    inspectedDate: string;
    amount: number;
  }[];
  items: {
    id: string;
    name: string;
    amount: number;
    cumItemPercent: number;
    isDone: boolean;
  }[];
}

export interface WeekSummary {
  weekId: string;
  weekNo: number;
  reportNo: number;
  reportDate: string;
  startDate: string;
  endDate: string;
  plannedPercent: number;
  prevActualPercent: number;
  thisWeekActualPercent: number;
  cumActualPercent: number;
  variancePercent: number; // actual - planned (+ = เร็วกว่าแผน, - = ช้ากว่าแผน)
  remainingDays: number;
  remainingPercent: number;
  boqRows: BoqWeekRow[];
  totalLaborDays: number;
  workDaysCount: number;
  rainDaysCount: number;
}

export function getEffectiveEndDate(project: ProjectData): string {
  return project.extendedEndDate || project.endDate;
}

export function getContractDuration(project: ProjectData): number {
  const end = getEffectiveEndDate(project);
  return Math.max(1, daysBetween(project.startDate, end));
}

export function calculateWeekSummaries(project: ProjectData): WeekSummary[] {
  const totalBoqAmount = project.boqItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const totalDuration = getContractDuration(project);
  const effectiveEnd = getEffectiveEndDate(project);

  const runningItemPercent: Record<string, number> = {};
  project.boqItems.forEach((b) => {
    runningItemPercent[b.id] = 0;
  });

  return project.weeks.map((week) => {
    const boqRows: BoqWeekRow[] = project.boqItems.map((item) => {
      const weightPercent = totalBoqAmount > 0 ? (item.amount / totalBoqAmount) * 100 : 0;
      const prevItemPercent = runningItemPercent[item.id] || 0;
      const rawThisWeek = Number(week.boqWeeklyProgress[item.id]) || 0;
      const cumItemPercent = Math.min(100, Math.max(0, prevItemPercent + rawThisWeek));
      const actualThisWeek = Math.max(0, cumItemPercent - prevItemPercent);

      runningItemPercent[item.id] = cumItemPercent;

      return {
        id: item.id,
        name: item.name,
        category: item.category?.trim() || 'งานทั่วไป',
        amount: item.amount,
        installmentNo: item.installmentNo || 1,
        weightPercent,
        prevItemPercent,
        thisWeekItemPercent: actualThisWeek,
        cumItemPercent,
        prevProjectPercent: (weightPercent * prevItemPercent) / 100,
        thisWeekProjectPercent: (weightPercent * actualThisWeek) / 100,
        cumProjectPercent: (weightPercent * cumItemPercent) / 100,
      };
    });

    const prevActualPercent = boqRows.reduce((s, r) => s + r.prevProjectPercent, 0);
    const thisWeekActualPercent = boqRows.reduce((s, r) => s + r.thisWeekProjectPercent, 0);
    const cumActualPercent = boqRows.reduce((s, r) => s + r.cumProjectPercent, 0);
    const variancePercent = cumActualPercent - (Number(week.plannedPercent) || 0);

    const effectiveRef = week.endDate < project.startDate ? project.startDate : week.endDate;
    const remainingDays = Math.min(totalDuration, Math.max(0, daysBetween(effectiveRef, effectiveEnd)));
    const remainingPercent = totalDuration > 0 ? Math.min(100, (remainingDays / totalDuration) * 100) : 0;

    const totalLaborDays = week.dailyLogs.reduce(
      (s, d) => s + (Number(d.foremanCount) || 0) + (Number(d.workerCount) || 0),
      0
    );
    const workDaysCount = week.dailyLogs.filter((d) => d.hasWork).length;
    const rainDaysCount = week.dailyLogs.filter((d) => d.weather !== 'clear').length;

    return {
      weekId: week.id,
      weekNo: week.weekNo,
      reportNo: week.reportNo,
      reportDate: week.reportDate,
      startDate: week.startDate,
      endDate: week.endDate,
      plannedPercent: Number(week.plannedPercent) || 0,
      prevActualPercent,
      thisWeekActualPercent,
      cumActualPercent,
      variancePercent,
      remainingDays,
      remainingPercent,
      boqRows,
      totalLaborDays,
      workDaysCount,
      rainDaysCount,
    };
  });
}

export function getLatestProjectMetrics(project: ProjectData) {
  const summaries = calculateWeekSummaries(project);
  const latest = summaries.length > 0 ? summaries[summaries.length - 1] : null;
  const totalDuration = getContractDuration(project);
  const effectiveEnd = getEffectiveEndDate(project);

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  // Use latest week's endDate only if it falls on/after contract startDate; otherwise use today (clamped to startDate)
  let refDate = project.startDate;
  if (latest && latest.endDate >= project.startDate) {
    refDate = latest.endDate;
  } else if (todayIso >= project.startDate) {
    refDate = todayIso;
  }

  const elapsedDays = Math.min(totalDuration, Math.max(0, daysBetween(project.startDate, refDate)));
  const remainingDays = Math.min(totalDuration, Math.max(0, daysBetween(refDate, effectiveEnd)));
  const elapsedPercent = totalDuration > 0 ? Math.min(100, (elapsedDays / totalDuration) * 100) : 0;
  const remainingPercent = totalDuration > 0 ? Math.min(100, Math.max(0, (remainingDays / totalDuration) * 100)) : 0;

  const actualPercent = latest ? latest.cumActualPercent : 0;
  const plannedPercent = latest ? latest.plannedPercent : 0;
  const variancePercent = actualPercent - plannedPercent;

  const totalDisbursed = project.installments
    .filter((i) => i.status === 'ตรวจรับแล้ว')
    .reduce((s, i) => s + (Number(i.amount) || 0), 0);

  const inspectedCount = project.installments.filter((i) => i.status === 'ตรวจรับแล้ว').length;
  const openIssuesCount = project.issues.filter((i) => i.status !== 'แก้ไขแล้ว').length;
  const installmentSummaries = calculateInstallmentProgress(project, latest?.weekId);

  return {
    summaries,
    latest,
    totalDuration,
    elapsedDays,
    remainingDays,
    elapsedPercent,
    remainingPercent,
    actualPercent,
    plannedPercent,
    variancePercent,
    totalDisbursed,
    inspectedCount,
    openIssuesCount,
    installmentSummaries,
  };
}

export function calculateInstallmentProgress(
  project: ProjectData,
  weekId?: string
): InstallmentProgressSummary[] {
  const summaries = calculateWeekSummaries(project);
  const targetSummary = weekId
    ? summaries.find((s) => s.weekId === weekId) || summaries[summaries.length - 1]
    : summaries[summaries.length - 1];

  const maxAssignedInstallment = project.boqItems.reduce(
    (max, b) => Math.max(max, b.installmentNo || 1),
    1
  );
  const maxRecordInstallment = project.installments.reduce(
    (max, i) => Math.max(max, i.installmentNo || 1),
    1
  );
  const count = Math.max(
    1,
    project.installmentsCount || 1,
    maxAssignedInstallment,
    maxRecordInstallment
  );

  const results: InstallmentProgressSummary[] = [];

  for (let instNo = 1; instNo <= count; instNo++) {
    const boqItemsInInst = project.boqItems.filter((b) => (b.installmentNo || 1) === instNo);
    const items = boqItemsInInst.map((b) => {
      const row = targetSummary?.boqRows.find((r) => r.id === b.id);
      const cumItemPercent = row ? row.cumItemPercent : 0;
      return {
        id: b.id,
        name: b.name,
        amount: Number(b.amount) || 0,
        cumItemPercent,
        isDone: cumItemPercent >= 99.99,
      };
    });

    const totalAmount = items.reduce((s, it) => s + it.amount, 0);
    const completedItemsCount = items.filter((it) => it.isDone).length;
    const totalItemsCount = items.length;

    let progressPercent = 0;
    if (totalAmount > 0) {
      progressPercent = items.reduce(
        (s, it) => s + (it.amount / totalAmount) * it.cumItemPercent,
        0
      );
    } else if (totalItemsCount > 0) {
      progressPercent =
        items.reduce((s, it) => s + it.cumItemPercent, 0) / totalItemsCount;
    }

    // Pick the latest submission attempt (highest submissionNo) for this installment
    const recsForInst = project.installments
      .filter((i) => i.installmentNo === instNo)
      .sort((a, b) => (b.submissionNo || 1) - (a.submissionNo || 1));
    const rec = recsForInst[0];
    const inspectionStatus = rec?.status || 'รอส่งมอบ';
    const submissionNo = rec?.submissionNo || 1;

    const isComplete = totalItemsCount > 0 && progressPercent >= 99.99;
    const readyToDeliver =
      isComplete && (inspectionStatus === 'รอส่งมอบ' || inspectionStatus === 'ไม่ผ่าน/ให้แก้ไข');

    let workStatus: InstallmentProgressSummary['workStatus'] = 'ยังไม่เริ่ม';
    if (inspectionStatus === 'ตรวจรับแล้ว') {
      workStatus = 'ตรวจรับแล้ว';
    } else if (inspectionStatus === 'ส่งมอบแล้ว') {
      workStatus = 'ส่งมอบแล้ว';
    } else if (inspectionStatus === 'ไม่ผ่าน/ให้แก้ไข') {
      workStatus = 'ไม่ผ่าน/ให้แก้ไข';
    } else if (totalItemsCount === 0) {
      workStatus = 'ยังไม่มีรายการ';
    } else if (isComplete) {
      workStatus = 'พร้อมส่งงาน';
    } else if (progressPercent > 0.01) {
      workStatus = 'กำลังดำเนินการ';
    }

    results.push({
      installmentNo: instNo,
      submissionNo,
      totalAmount,
      progressPercent,
      completedItemsCount,
      totalItemsCount,
      isComplete,
      readyToDeliver,
      workStatus,
      inspectionStatus,
      submissions: recsForInst
        .slice()
        .sort((a, b) => (a.submissionNo || 1) - (b.submissionNo || 1))
        .map((r) => ({
          id: r.id,
          submissionNo: r.submissionNo || 1,
          status: r.status,
          completedDate: r.completedDate,
          inspectedDate: r.inspectedDate,
          amount: Number(r.amount) || 0,
        })),
      items,
    });
  }

  return results;
}
