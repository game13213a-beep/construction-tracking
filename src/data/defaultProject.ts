import type { DailyLogEntry, ProjectData, WeeklyReport } from '../types';
import { addDays } from '../utils/thaiDate';

export function buildEmptyDailyLogs(startDate: string, endDate: string): DailyLogEntry[] {
  const logs: DailyLogEntry[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(startDate, i);
    if (d > endDate && i > 0) break;
    logs.push({
      date: d,
      hasWork: false,
      details: '',
      note: '',
      foremanCount: 0,
      workerCount: 0,
      weather: 'clear',
      rainTime: '',
    });
  }
  return logs;
}

export function createDefaultProject(): ProjectData {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const end30 = addDays(today, 30);
  const week1End = addDays(today, 6);
  const beYear = now.getFullYear() + 543;

  const weeks: WeeklyReport[] = [
    {
      id: `week-1-${Date.now()}`,
      reportNo: 1,
      weekNo: 1,
      buddhistYear: beYear,
      reportDate: addDays(week1End, 2),
      startDate: today,
      endDate: week1End,
      plannedPercent: 0,
      dailyLogs: buildEmptyDailyLogs(today, week1End),
      machinery: [],
      photos: [],
      boqWeeklyProgress: {},
      hasIssues: false,
      issuesText: '',
      disbursedAmount: 0,
      inspectedInstallments: 0,
    },
  ];

  return {
    id: `proj-${Date.now()}`,
    organizationName: '',
    organizationLocation: '',
    projectName: 'โครงการใหม่',
    location: '',
    workScope: '',
    contractNo: '',
    contractDate: today,
    startDate: today,
    endDate: end30,
    extendedEndDate: '',
    installmentsCount: 1,
    contractAmount: 0,
    dailyFine: 0,
    designer: '',
    contractorName: '',
    contractorAddress: '',
    contractorRep: '',
    committee: [
      { id: 'c1', name: '', role: 'ประธานกรรมการฯ' },
      { id: 'c2', name: '', role: 'กรรมการฯ' },
      { id: 'c3', name: '', role: 'กรรมการฯ' },
    ],
    supervisors: [{ id: 's1', name: '', position: 'ผู้ควบคุมงาน' }],
    appointmentOrderNo: '',
    appointmentOrderDate: today,
    boqItems: [
      {
        id: `boq-1-${Date.now()}`,
        category: 'งานทั่วไป',
        name: '',
        amount: 0,
        installmentNo: 1,
      },
    ],
    weeks,
    monthlyReport: {
      reportDate: today,
      monthName: 'มกราคม',
      buddhistYear: beYear,
      plannedPercent: 0,
      fiscalYear: String(beYear),
      budgetAmount: 0,
      disbursedAmount: 0,
    },
    installments: [],
    materialTests: [],
    materialApprovals: [],
    issues: [],
    memos: {
      commenceNotice: {
        docNo: '-',
        reportDate: today,
        orderReceivedDate: today,
        siteInspectDate: today,
        contractorStarted: false,
        contractorStartDate: '',
        isOnSchedule: true,
        delayDays: 0,
        workDoneDetail: '',
      },
      deliveryNotice: {
        docNo: '-',
        reportDate: today,
        dueDate: end30,
        installmentNo: 1,
        submissionNo: 1,
        workStatus: '',
        deliveryStatus: 'ยังไม่ส่งมอบงวดงานจ้าง',
        deliveredDate: '',
        complianceResult: 'เป็นไปตามข้อกำหนดของสัญญา',
        additionalNote: '',
      },
      accelerationMemo: {
        docNo: '-',
        reportDate: today,
        attemptNo: 1,
        reasonDelayOver10: false,
        reasonAbsentOver15: false,
        reasonNearEnd: false,
        reasonPastEnd: false,
        reasonNotImproved: false,
        actionAccelerate: true,
        actionReserveFine: false,
        additionalNote: '',
      },
    },
  };
}
