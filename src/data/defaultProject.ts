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
  const boqItems = [
    { id: 'boq-1', name: 'งานเตรียมพื้นที่ วางผัง และขุดร่องวางท่อ', amount: 24600 },
    { id: 'boq-2', name: 'งานทรายรองพื้นและวางท่อระบายน้ำ คสล. Ø 0.40 x 1.00 ม. ยาว 100 ม.', amount: 73800 },
    { id: 'boq-3', name: 'งานก่อสร้างบ่อพัก คสล. พร้อมฝาปิด จำนวน 12 บ่อ', amount: 49200 },
    { id: 'boq-4', name: 'งานกลบดินบดอัดแน่นและคืนสภาพผิวจราจร', amount: 16400 },
  ];

  const week1Logs: DailyLogEntry[] = [
    { date: '2018-07-29', hasWork: false, details: '', note: 'วันหยุดประจำสัปดาห์', foremanCount: 0, workerCount: 0, weather: 'clear', rainTime: '' },
    { date: '2018-07-30', hasWork: true, details: 'ผู้รับจ้างเข้าสำรวจแนววางท่อและปักหมุดแนวศูนย์กลางระยะทาง 100 ม.', note: 'เรียบร้อยตามแบบ', foremanCount: 1, workerCount: 4, weather: 'clear', rainTime: '' },
    { date: '2018-07-31', hasWork: true, details: 'ขนย้ายเครื่องจักรและนำส่งท่อ คสล. ขนาด 40x100 ซม. เข้าพื้นที่หน้างาน', note: 'ตรวจสอบ มอก. แล้ว', foremanCount: 1, workerCount: 5, weather: 'clear', rainTime: '' },
    { date: '2018-08-01', hasWork: true, details: 'เริ่มขุดร่องวางท่อช่วง กม. 0+000 ถึง 0+040 พร้อมปรับระดับก้นร่อง', note: '', foremanCount: 1, workerCount: 5, weather: 'light_rain', rainTime: '15.30-16.15 น.' },
    { date: '2018-08-02', hasWork: true, details: 'ขุดร่องวางท่อต่อเนื่องช่วง กม. 0+040 ถึง 0+080 และลงทรายหยาบรองพื้น', note: '', foremanCount: 1, workerCount: 6, weather: 'clear', rainTime: '' },
    { date: '2018-08-03', hasWork: true, details: 'ขุดร่องวางท่อช่วงที่เหลือ 0+080 ถึง 0+100 และเตรียมพื้นที่บ่อพัก', note: '', foremanCount: 1, workerCount: 6, weather: 'clear', rainTime: '' },
    { date: '2018-08-04', hasWork: true, details: 'วางท่อ คสล. ช่วง กม. 0+000 ถึง 0+030 และยาแนวรอยต่อด้วยปูนทราย', note: 'ตรวจสอบระดับถูกต้อง', foremanCount: 1, workerCount: 5, weather: 'clear', rainTime: '' },
  ];

  const week2Logs: DailyLogEntry[] = [
    { date: '2018-08-05', hasWork: false, details: '', note: 'วันอาทิตย์ หยุดงาน', foremanCount: 0, workerCount: 0, weather: 'clear', rainTime: '' },
    { date: '2018-08-06', hasWork: true, details: 'วางท่อ คสล. ช่วง กม. 0+030 ถึง 0+065 พร้อมตรวจสอบแนวและระดับความลาดเอียง', note: '', foremanCount: 1, workerCount: 6, weather: 'clear', rainTime: '' },
    { date: '2018-08-07', hasWork: true, details: 'วางท่อ คสล. ช่วง กม. 0+065 ถึง 0+100 แล้วเสร็จครบตามความยาว', note: '', foremanCount: 1, workerCount: 6, weather: 'moderate_rain', rainTime: '14.00-15.30 น.' },
    { date: '2018-08-08', hasWork: true, details: 'เทคอนกรีตหยาบรองพื้นบ่อพัก บ่อที่ 1-6 และประกอบเหล็กเสริมฐานราก', note: '', foremanCount: 1, workerCount: 5, weather: 'clear', rainTime: '' },
    { date: '2018-08-09', hasWork: true, details: 'ก่ออิฐ/ติดตั้งผนังบ่อพัก บ่อที่ 1-4 และฉาบปูนกันซึมภายใน', note: '', foremanCount: 1, workerCount: 5, weather: 'clear', rainTime: '' },
    { date: '2018-08-10', hasWork: true, details: 'ดำเนินการบ่อพัก บ่อที่ 5-6 และเทคอนกรีตพื้นบ่อพักที่ 7-12', note: '', foremanCount: 1, workerCount: 5, weather: 'light_rain', rainTime: '16.00-16.40 น.' },
    { date: '2018-08-11', hasWork: true, details: 'เก็บงานยาแนวรอยต่อท่อและบ่มคอนกรีตบ่อพัก', note: '', foremanCount: 1, workerCount: 4, weather: 'clear', rainTime: '' },
  ];

  const week3Logs: DailyLogEntry[] = [
    { date: '2018-08-12', hasWork: false, details: '', note: 'วันหยุดนักขัตฤกษ์', foremanCount: 0, workerCount: 0, weather: 'clear', rainTime: '' },
    { date: '2018-08-13', hasWork: true, details: 'ติดตั้งบ่อพัก บ่อที่ 7-10 และเชื่อมแนวท่อเข้าบ่อพัก', note: '', foremanCount: 1, workerCount: 5, weather: 'clear', rainTime: '' },
    { date: '2018-08-14', hasWork: true, details: 'ติดตั้งบ่อพัก บ่อที่ 11-12 และหล่อฝาบ่อพัก คสล.', note: '', foremanCount: 1, workerCount: 5, weather: 'clear', rainTime: '' },
    { date: '2018-08-15', hasWork: false, details: '', note: 'ฝนตกหนัก พื้นที่ดินชุ่มน้ำไม่สามารถบดอัดได้', foremanCount: 0, workerCount: 0, weather: 'heavy_rain', rainTime: '08.30-13.00 น.' },
    { date: '2018-08-16', hasWork: true, details: 'สูบน้ำออกจากร่องวางท่อและเริ่มกลบดินบดอัดเป็นชั้นช่วง กม. 0+000 ถึง 0+050', note: '', foremanCount: 1, workerCount: 5, weather: 'clear', rainTime: '' },
    { date: '2018-08-17', hasWork: true, details: 'กลบดินบดอัดแน่นช่วง กม. 0+050 ถึง 0+100 และวางฝาบ่อพักบางส่วน', note: '', foremanCount: 1, workerCount: 5, weather: 'clear', rainTime: '' },
    { date: '2018-08-18', hasWork: true, details: 'เก็บรายละเอียดขอบบ่อพักและทำความสะอาดพื้นที่บางส่วน', note: '', foremanCount: 1, workerCount: 4, weather: 'clear', rainTime: '' },
  ];

  const weeks: WeeklyReport[] = [
    {
      id: 'week-1',
      reportNo: 1,
      weekNo: 1,
      buddhistYear: 2561,
      reportDate: '2018-08-06',
      startDate: '2018-07-29',
      endDate: '2018-08-04',
      plannedPercent: 25,
      dailyLogs: week1Logs,
      machinery: [
        { id: 'm1', name: 'รถแบคโฮขนาดเล็ก (PC30)', dailyCounts: [0, 1, 1, 1, 1, 1, 1] },
        { id: 'm2', name: 'รถบรรทุก 6 ล้อ', dailyCounts: [0, 0, 1, 1, 0, 0, 1] },
        { id: 'm3', name: 'เครื่องตบดิน (Plate Compactor)', dailyCounts: [0, 0, 0, 0, 1, 1, 1] },
      ],
      photos: [],
      boqWeeklyProgress: { 'boq-1': 100, 'boq-2': 30, 'boq-3': 0, 'boq-4': 0 },
      hasIssues: false,
      issuesText: '',
      disbursedAmount: 0,
      inspectedInstallments: 0,
    },
    {
      id: 'week-2',
      reportNo: 2,
      weekNo: 2,
      buddhistYear: 2561,
      reportDate: '2018-08-14',
      startDate: '2018-08-05',
      endDate: '2018-08-11',
      plannedPercent: 60,
      dailyLogs: week2Logs,
      machinery: [
        { id: 'm1', name: 'รถแบคโฮขนาดเล็ก (PC30)', dailyCounts: [0, 1, 1, 1, 1, 1, 0] },
        { id: 'm2', name: 'เครื่องผสมคอนกรีต', dailyCounts: [0, 0, 0, 1, 1, 1, 1] },
      ],
      photos: [],
      boqWeeklyProgress: { 'boq-1': 0, 'boq-2': 70, 'boq-3': 45, 'boq-4': 0 },
      hasIssues: false,
      issuesText: '',
      disbursedAmount: 0,
      inspectedInstallments: 0,
    },
    {
      id: 'week-3',
      reportNo: 3,
      weekNo: 3,
      buddhistYear: 2561,
      reportDate: '2018-08-20',
      startDate: '2018-08-12',
      endDate: '2018-08-18',
      plannedPercent: 85,
      dailyLogs: week3Logs,
      machinery: [
        { id: 'm1', name: 'รถแบคโฮขนาดเล็ก (PC30)', dailyCounts: [0, 1, 1, 0, 1, 1, 0] },
        { id: 'm2', name: 'เครื่องสูบน้ำ', dailyCounts: [0, 0, 0, 0, 2, 1, 0] },
        { id: 'm3', name: 'เครื่องตบดิน (Plate Compactor)', dailyCounts: [0, 0, 0, 0, 1, 1, 1] },
      ],
      photos: [],
      boqWeeklyProgress: { 'boq-1': 0, 'boq-2': 0, 'boq-3': 40, 'boq-4': 50 },
      hasIssues: true,
      issuesText: 'วันที่ 15 ส.ค. 2561 มีฝนตกหนักช่วงเช้า ทำให้มีน้ำขังในร่องวางท่อ ผู้รับจ้างได้ดำเนินการสูบน้ำออกและเร่งงานบดอัดในวันถัดมาแล้ว',
      disbursedAmount: 0,
      inspectedInstallments: 0,
    },
  ];

  return {
    id: 'proj-saitiao-78-2561',
    organizationName: 'องค์การบริหารส่วนตำบลไทรเดี่ยว',
    organizationLocation: 'อำเภอคลองหาด จังหวัดสระแก้ว',
    projectName: 'โครงการวางท่อระบายน้ำคอนกรีตเสริมเหล็ก',
    location: 'หมู่ที่ 1 ตำบลไทรเดี่ยว อำเภอคลองหาด จังหวัดสระแก้ว',
    workScope: 'ขนาดเส้นผ่านศูนย์กลาง 40 x 100 เซนติเมตร ยาว 100 ม. พร้อมบ่อพัก จำนวน 12 บ่อ',
    contractNo: '78/2561',
    contractDate: '2018-07-05',
    startDate: '2018-07-06',
    endDate: '2018-11-09',
    extendedEndDate: '',
    installmentsCount: 1,
    contractAmount: 164000,
    dailyFine: 164,
    designer: 'คณะกรรมการจัดทำแบบรูปรายการงานก่อสร้าง',
    contractorName: 'สาม อ.การค้า',
    contractorAddress: 'เลขที่ 10 หมู่ 3 ตำบลเบญจขร อำเภอคลองหาด จังหวัดสระแก้ว',
    contractorRep: 'นางสาวอารีรัตน์ อดทน',
    committee: [
      { id: 'c1', name: 'นายธราเทพ ทองเบ้า', role: 'ประธานกรรมการฯ' },
      { id: 'c2', name: 'นายสัมพันธ์ พรมที', role: 'กรรมการฯ' },
      { id: 'c3', name: 'นางสาวสุทธิกานต์ ศรีสมอ', role: 'กรรมการฯ' },
    ],
    supervisors: [
      { id: 's1', name: 'นายนิธิพันธ์ ประเสริฐศรี', position: 'ผู้ควบคุมงาน' },
    ],
    appointmentOrderNo: '303/2561',
    appointmentOrderDate: '2018-08-31',
    boqItems,
    weeks,
    monthlyReport: {
      reportDate: '2018-09-03',
      monthName: 'สิงหาคม',
      buddhistYear: 2561,
      plannedPercent: 85,
      fiscalYear: '2561',
      budgetAmount: 164000,
      disbursedAmount: 0,
    },
    installments: [
      {
        id: 'inst-1',
        installmentNo: 1,
        amount: 164000,
        completedDate: '',
        inspectedDate: '',
        status: 'รอส่งมอบ',
        note: 'ส่งมอบงานครั้งเดียวเมื่อแล้วเสร็จ 100%',
      },
    ],
    materialTests: [
      {
        id: 'mt-1',
        materialName: 'ท่อระบายน้ำ คสล. มอก. 128-2549 ชั้น 3 ขนาด Ø 0.40 ม.',
        sampleCount: '2 ท่อน',
        testDate: '2018-07-31',
        testingAgency: 'ตรวจรับรองใบ มอก. และตรวจพินิจหน้างาน',
        location: 'พื้นที่ก่อสร้าง หมู่ที่ 1',
        result: 'ผ่าน',
      },
    ],
    materialApprovals: [
      {
        id: 'ma-1',
        itemName: 'ท่อระบายน้ำ คสล. ชั้น 3 และทรายหยาบรองพื้น',
        requestDate: '2018-07-30',
        reviewer: 'คณะกรรมการตรวจรับพัสดุ',
        result: 'อนุมัติ',
      },
    ],
    issues: [
      {
        id: 'iss-1',
        description: 'มีฝนตกหนักในช่วงสัปดาห์ที่ 3 ทำให้ดินชุ่มน้ำและมีน้ำขังในร่องวางท่อ',
        solution: 'แจ้งผู้รับจ้างเตรียมเครื่องสูบน้ำและปรับแผนเร่งรัดงานบดอัดคืนผิวจราจรเมื่อสภาพอากาศเอื้ออำนวย',
        notifiedContractor: true,
        reportedChair: true,
        status: 'กำลังดำเนินการ',
      },
    ],
    memos: {
      commenceNotice: {
        docNo: '-',
        reportDate: '2018-07-09',
        orderReceivedDate: '2018-07-06',
        siteInspectDate: '2018-07-07',
        contractorStarted: true,
        contractorStartDate: '2018-07-06',
        isOnSchedule: true,
        delayDays: 0,
        workDoneDetail: 'เข้าสำรวจแนวพื้นที่ก่อสร้าง ปักผัง และเตรียมขนย้ายวัสดุเข้าหน้างาน',
      },
      deliveryNotice: {
        docNo: '-',
        reportDate: '2018-11-12',
        dueDate: '2018-11-09',
        workStatus: 'อยู่ระหว่างดำเนินการก่อสร้างใกล้แล้วเสร็จ',
        deliveryStatus: 'ยังไม่ส่งมอบงวดงานจ้าง',
        deliveredDate: '',
        complianceResult: 'เป็นไปตามข้อกำหนดของสัญญา',
        additionalNote: '',
      },
      accelerationMemo: {
        docNo: '-',
        reportDate: '2018-09-03',
        attemptNo: 1,
        reasonDelayOver10: false,
        reasonAbsentOver15: false,
        reasonNearEnd: true,
        reasonPastEnd: false,
        reasonNotImproved: false,
        actionAccelerate: true,
        actionReserveFine: false,
        additionalNote: 'ขอให้ผู้รับจ้างเพิ่มจำนวนแรงงานและเร่งรัดงานเก็บรายละเอียดบ่อพักและคืนผิวจราจรให้แล้วเสร็จโดยเร็ว',
      },
    },
  };
}
