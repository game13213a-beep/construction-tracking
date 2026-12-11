export type WeatherType = 'clear' | 'light_rain' | 'moderate_rain' | 'heavy_rain';

export interface CommitteeMember {
  id: string;
  name: string;
  role: 'ประธานกรรมการฯ' | 'กรรมการฯ';
}

export interface Supervisor {
  id: string;
  name: string;
  position: string;
}

export interface BoqItem {
  id: string;
  name: string;
  category?: string; // หมวดหมู่งานก่อสร้าง เช่น งานถนน, งานระบายน้ำ, งานสะพาน, งานอาคาร
  amount: number; // มูลค่างาน (บาท) -> สัดส่วน % คำนวณอัตโนมัติ
  quantity?: number; // ปริมาณงาน
  unit?: string; // หน่วย เช่น ลบ.ม., ตร.ม., ม., ชุด
  unitPrice?: number; // ราคาต่อหน่วย (บาท)
  installmentNo?: number; // ผูกกับงวดงานที่ (1, 2, 3, ...)
  planStartDate?: string; // วันเริ่มงานตามแผนผู้รับจ้าง (YYYY-MM-DD)
  planEndDate?: string; // วันสิ้นสุดงานตามแผนผู้รับจ้าง (YYYY-MM-DD)
}

export interface DailyLogEntry {
  date: string; // YYYY-MM-DD
  hasWork: boolean;
  details: string;
  note: string;
  foremanCount: number; // หัวหน้าคนงาน/ช่าง
  workerCount: number; // กรรมกร
  weather: WeatherType;
  rainTime: string;
}

export interface MachineryRow {
  id: string;
  name: string;
  dailyCounts: number[]; // length 7 (one per day of week)
}

export interface SitePhoto {
  id: string;
  dataUrl: string;
  caption: string;
  date: string;
}

export interface WeeklyReport {
  id: string;
  reportNo: number; // ครั้งที่
  weekNo: number; // สัปดาห์ที่
  buddhistYear: number; // พ.ศ.
  reportDate: string; // YYYY-MM-DD
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  plannedPercent: number; // แผนงานถึงปัจจุบัน (%)
  dailyLogs: DailyLogEntry[];
  machinery: MachineryRow[];
  photos: SitePhoto[];
  /** key = boqItem.id, value = % ผลงานในสัปดาห์นี้ (0-100 ของรายการนั้น) */
  boqWeeklyProgress: Record<string, number>;
  hasIssues: boolean;
  issuesText: string;
  disbursedAmount: number; // เบิกจ่ายแล้ว (บาท)
  inspectedInstallments: number; // ตรวจรับแล้ว (งวด)
}

export interface InstallmentRecord {
  id: string;
  installmentNo: number;
  submissionNo?: number; // ส่งครั้งที่ (1, 2, 3, ...)
  amount: number;
  completedDate: string;
  inspectedDate: string;
  status: 'รอส่งมอบ' | 'ส่งมอบแล้ว' | 'ไม่ผ่าน/ให้แก้ไข' | 'ตรวจรับแล้ว';
  note: string;
}

export interface MaterialTestRecord {
  id: string;
  materialName: string;
  sampleCount: string;
  testDate: string;
  testingAgency: string;
  location: string;
  result: 'ผ่าน' | 'ไม่ผ่าน' | 'รอผล';
}

export interface MaterialApprovalRecord {
  id: string;
  itemName: string;
  requestDate: string;
  reviewer: 'ผู้ว่าจ้าง' | 'คณะกรรมการตรวจรับพัสดุ';
  result: 'อนุมัติ' | 'ไม่อนุมัติ' | 'รอพิจารณา';
}

export interface ProjectIssue {
  id: string;
  description: string;
  solution: string;
  notifiedContractor: boolean;
  reportedChair: boolean;
  status: 'กำลังดำเนินการ' | 'แก้ไขแล้ว';
}

export interface MonthlyReportData {
  reportDate: string;
  monthName: string;
  buddhistYear: number;
  plannedPercent: number;
  fiscalYear: string;
  budgetAmount: number;
  disbursedAmount: number;
}

export interface OfficialMemosData {
  commenceNotice: {
    docNo: string;
    reportDate: string;
    orderReceivedDate: string;
    siteInspectDate: string;
    contractorStarted: boolean;
    contractorStartDate: string;
    isOnSchedule: boolean;
    delayDays: number;
    workDoneDetail: string;
  };
  deliveryNotice: {
    docNo: string;
    reportDate: string;
    dueDate: string;
    installmentNo?: number;
    submissionNo?: number;
    workStatus: string;
    deliveryStatus: string;
    deliveredDate: string;
    complianceResult: string;
    additionalNote: string;
  };
  accelerationMemo: {
    docNo: string;
    reportDate: string;
    attemptNo: number;
    reasonDelayOver10: boolean;
    reasonAbsentOver15: boolean;
    reasonNearEnd: boolean;
    reasonPastEnd: boolean;
    reasonNotImproved: boolean;
    actionAccelerate: boolean;
    actionReserveFine: boolean;
    additionalNote: string;
  };
}

export interface ContractorPlanPeriod {
  id: string;
  label: string; // เช่น สัปดาห์ที่ 1, เดือนที่ 1
  startDate: string;
  endDate: string;
  periodPlanPercent: number; // แผนงานในช่วงนี้ (%)
  cumPlanPercent: number; // แผนงานสะสม (%)
  /** แผนปริมาณงาน (หรือ % หากไม่ได้ระบุปริมาณ) แยกตามรายการ BOQ ในช่วงเวลานี้: key = boqItem.id */
  boqPlanMatrix?: Record<string, number>;
}

export interface ProjectData {
  id: string;
  organizationName: string; // ชื่อหน่วยงาน เช่น องค์การบริหารส่วนตำบลไทรเดี่ยว
  organizationLocation: string; // อำเภอ/จังหวัด
  projectName: string;
  location: string;
  workScope: string; // ปริมาณงาน
  contractNo: string;
  contractDate: string; // YYYY-MM-DD
  startDate: string;
  endDate: string;
  extendedEndDate: string; // ต่อสัญญาถึงวันที่ (optional)
  installmentsCount: number;
  contractAmount: number;
  dailyFine: number;
  designer: string;
  contractorName: string;
  contractorAddress: string;
  contractorRep: string;
  committee: CommitteeMember[];
  supervisors: Supervisor[];
  appointmentOrderNo: string;
  appointmentOrderDate: string;
  boqItems: BoqItem[];
  weeks: WeeklyReport[];
  contractorPlan?: ContractorPlanPeriod[];
  monthlyReport: MonthlyReportData;
  installments: InstallmentRecord[];
  materialTests: MaterialTestRecord[];
  materialApprovals: MaterialApprovalRecord[];
  issues: ProjectIssue[];
  memos: OfficialMemosData;
}
