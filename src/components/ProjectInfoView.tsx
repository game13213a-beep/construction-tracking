import React, { useState } from 'react';
import { Building2, FileSignature, FileUp, Plus, Split, Trash2, Users, Layers } from 'lucide-react';
import type { BoqItem, InstallmentRecord, ProjectData } from '../types';
import { calculateInstallmentProgress, getContractDuration } from '../utils/calculations';
import { addDays, formatCurrency, formatPercent, formatThaiDate } from '../utils/thaiDate';
import { buildEmptyDailyLogs } from '../data/defaultProject';
import { BoqPdfImportModal } from './BoqPdfImportModal';
import { InstallmentPdfImportModal } from './InstallmentPdfImportModal';
import { SplitBoqModal } from './SplitBoqModal';

interface ProjectInfoViewProps {
  project: ProjectData;
  onChange: (updated: ProjectData) => void;
}

const DEFAULT_CATEGORIES = [
  'งานเตรียมพื้นที่และงานดิน',
  'งานถนน',
  'งานผิวทาง',
  'งานระบายน้ำ',
  'งานสะพาน',
  'งานไฟฟ้าแสงสว่าง',
  'งานป้ายจราจรและความปลอดภัย',
  'งานโครงสร้าง',
  'งานสถาปัตยกรรม',
  'งานระบบประปาและสุขาภิบาล',
  'งานผิวจราจรและคืนสภาพ',
  'ค่าใช้จ่ายพิเศษตามข้อกำหนดฯ',
  'งานทั่วไป',
];

export const ProjectInfoView: React.FC<ProjectInfoViewProps> = ({ project, onChange }) => {
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [instPdfOpen, setInstPdfOpen] = useState(false);
  const [splittingItem, setSplittingItem] = useState<BoqItem | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const duration = getContractDuration(project);
  const totalBoq = project.boqItems.reduce((s, b) => s + (Number(b.amount) || 0), 0);
  const installmentStats = calculateInstallmentProgress(project);

  // Build category summary stats
  const categoryStats = Array.from(
    project.boqItems.reduce((map, b) => {
      const cat = b.category?.trim() || 'งานทั่วไป';
      const cur = map.get(cat) || { name: cat, count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += Number(b.amount) || 0;
      map.set(cat, cur);
      return map;
    }, new Map<string, { name: string; count: number; amount: number }>())
  ).map(([, v]) => v);

  const allCategorySuggestions = Array.from(
    new Set([...DEFAULT_CATEGORIES, ...categoryStats.map((c) => c.name)])
  );

  const handleSetInstallmentsCount = (newCount: number) => {
    const clamped = Math.max(1, Math.min(36, newCount || 1));
    const fixedBoq = project.boqItems.map((b) => ({
      ...b,
      installmentNo: Math.min(clamped, Math.max(1, b.installmentNo || 1)),
    }));
    const fixedInsts = project.installments.filter((i) => i.installmentNo <= clamped);
    onChange({
      ...project,
      installmentsCount: clamped,
      boqItems: fixedBoq,
      installments: fixedInsts,
    });
  };

  const handleConfirmSplit = (originalId: string, splitItems: BoqItem[], neededInstallments: number) => {
    const idx = project.boqItems.findIndex((b) => b.id === originalId);
    if (idx === -1) return;
    const nextBoq = [
      ...project.boqItems.slice(0, idx),
      ...splitItems,
      ...project.boqItems.slice(idx + 1),
    ];
    onChange({
      ...project,
      installmentsCount: Math.max(project.installmentsCount || 1, neededInstallments),
      boqItems: nextBoq,
    });
  };

  const handleImportInstallments = (
    records: InstallmentRecord[],
    mode: 'replace' | 'append',
    boqInstallmentMap?: Record<string, number>
  ) => {
    const next = mode === 'replace' ? records : [...project.installments, ...records];
    const maxNo = next.reduce((mx, r) => Math.max(mx, r.installmentNo), 1);
    const nextBoqItems = boqInstallmentMap
      ? project.boqItems.map((item) => ({
          ...item,
          installmentNo: boqInstallmentMap[item.id] ?? item.installmentNo ?? 1,
        }))
      : project.boqItems;
    onChange({
      ...project,
      installmentsCount: Math.max(maxNo, next.length),
      installments: next,
      boqItems: nextBoqItems,
    });
  };

  const handleImportBoq = (items: BoqItem[], mode: 'replace' | 'append') => {
    const nextItems = mode === 'replace' ? items : [...project.boqItems, ...items];
    const nextTotal = nextItems.reduce((s, b) => s + (Number(b.amount) || 0), 0);
    onChange({
      ...project,
      boqItems: nextItems,
      contractAmount: mode === 'replace' && nextTotal > 0 ? nextTotal : project.contractAmount,
    });
  };

  const updateField = <K extends keyof ProjectData>(key: K, value: ProjectData[K]) => {
    // If startDate changes and Week 1 still has an outdated date before the new startDate, sync Week 1 automatically
    if (key === 'startDate' && typeof value === 'string' && value && project.weeks.length === 1) {
      const w1 = project.weeks[0];
      if (w1.endDate < value) {
        const w1End = addDays(value, 6);
        const beYear = parseInt(value.slice(0, 4), 10) + 543;
        onChange({
          ...project,
          startDate: value,
          weeks: [
            {
              ...w1,
              buddhistYear: isNaN(beYear) ? w1.buddhistYear : beYear,
              startDate: value,
              endDate: w1End,
              reportDate: addDays(w1End, 2),
              dailyLogs: buildEmptyDailyLogs(value, w1End),
            },
          ],
        });
        return;
      }
    }
    onChange({ ...project, [key]: value });
  };

  const addCommitteeMember = () => {
    updateField('committee', [
      ...project.committee,
      { id: `c-${Date.now()}`, name: '', role: 'กรรมการฯ' },
    ]);
  };

  const addSupervisor = () => {
    updateField('supervisors', [
      ...project.supervisors,
      { id: `s-${Date.now()}`, name: '', position: 'ผู้ควบคุมงาน' },
    ]);
  };

  const addBoqItem = () => {
    updateField('boqItems', [
      ...project.boqItems,
      {
        id: `boq-${Date.now()}`,
        name: '',
        category: selectedCategory !== 'ALL' ? selectedCategory : 'งานทั่วไป',
        amount: 0,
        installmentNo: 1,
      },
    ]);
  };

  const installmentOptions = Array.from(
    { length: Math.max(1, project.installmentsCount || 1) },
    (_, i) => i + 1
  );

  return (
    <div className="space-y-6">
      {/* 1. Organization & Project Details */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
          <Building2 className="h-5 w-5 text-blue-600" />
          <h3 className="font-heading text-base font-bold text-slate-900">
            1. ข้อมูลหน่วยงานและโครงการก่อสร้าง
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">ชื่อหน่วยงาน (ผู้ว่าจ้าง)</label>
            <input
              type="text"
              value={project.organizationName}
              onChange={(e) => updateField('organizationName', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">อำเภอ / จังหวัดของหน่วยงาน</label>
            <input
              type="text"
              value={project.organizationLocation}
              onChange={(e) => updateField('organizationLocation', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">ชื่อโครงการ</label>
            <input
              type="text"
              value={project.projectName}
              onChange={(e) => updateField('projectName', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">สถานที่ก่อสร้าง</label>
            <input
              type="text"
              value={project.location}
              onChange={(e) => updateField('location', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">ปริมาณงาน</label>
            <textarea
              rows={2}
              value={project.workScope}
              onChange={(e) => updateField('workScope', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* 2. Contract & Contractor */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
          <FileSignature className="h-5 w-5 text-blue-600" />
          <h3 className="font-heading text-base font-bold text-slate-900">
            2. ข้อมูลสัญญาจ้างและผู้รับจ้าง
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">เลขที่สัญญา</label>
            <input
              type="text"
              value={project.contractNo}
              onChange={(e) => updateField('contractNo', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              ลงวันที่ ({formatThaiDate(project.contractDate)})
            </label>
            <input
              type="date"
              value={project.contractDate}
              onChange={(e) => updateField('contractDate', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-600">จำนวนงวดงาน</label>
              <button
                type="button"
                onClick={() => setInstPdfOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
              >
                <FileUp className="h-3 w-3" /> นำเข้างวดงานจาก PDF
              </button>
            </div>
            <input
              type="number"
              min={1}
              max={36}
              value={project.installmentsCount}
              onChange={(e) => handleSetInstallmentsCount(Number(e.target.value) || 1)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              วันเริ่มสัญญา ({formatThaiDate(project.startDate)})
            </label>
            <input
              type="date"
              value={project.startDate}
              onChange={(e) => updateField('startDate', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              วันสิ้นสุดสัญญา ({formatThaiDate(project.endDate)})
            </label>
            <input
              type="date"
              value={project.endDate}
              onChange={(e) => updateField('endDate', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              ต่อสัญญาถึงวันที่ (ถ้ามี) — รวม {duration} วัน
            </label>
            <input
              type="date"
              value={project.extendedEndDate}
              onChange={(e) => updateField('extendedEndDate', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">ค่างานตามสัญญา (บาท)</label>
            <input
              type="number"
              value={project.contractAmount}
              onChange={(e) => updateField('contractAmount', Number(e.target.value) || 0)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">ค่าปรับวันละ (บาท)</label>
            <input
              type="number"
              value={project.dailyFine}
              onChange={(e) => updateField('dailyFine', Number(e.target.value) || 0)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">ผู้ออกแบบ</label>
            <input
              type="text"
              value={project.designer}
              onChange={(e) => updateField('designer', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">ชื่อผู้รับจ้าง</label>
            <input
              type="text"
              value={project.contractorName}
              onChange={(e) => updateField('contractorName', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">ตัวแทนผู้รับจ้าง</label>
            <input
              type="text"
              value={project.contractorRep}
              onChange={(e) => updateField('contractorRep', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">ที่อยู่ผู้รับจ้าง</label>
            <input
              type="text"
              value={project.contractorAddress}
              onChange={(e) => updateField('contractorAddress', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* 3. Committee & Supervisors */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-blue-600" />
              <h3 className="font-heading text-base font-bold text-slate-900">
                3. คณะกรรมการตรวจรับพัสดุ ({project.committee.length} คน)
              </h3>
            </div>
            <button
              onClick={addCommitteeMember}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Plus className="h-3.5 w-3.5" /> เพิ่มกรรมการ
            </button>
          </div>
          <div className="space-y-3">
            {project.committee.map((member, idx) => (
              <div key={member.id} className="flex items-center gap-2">
                <span className="w-5 text-xs font-semibold text-slate-400">{idx + 1}.</span>
                <input
                  type="text"
                  placeholder="ชื่อ-นามสกุล"
                  value={member.name}
                  onChange={(e) => {
                    const next = [...project.committee];
                    next[idx] = { ...member, name: e.target.value };
                    updateField('committee', next);
                  }}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <select
                  value={member.role}
                  onChange={(e) => {
                    const next = [...project.committee];
                    next[idx] = { ...member, role: e.target.value as 'ประธานกรรมการฯ' | 'กรรมการฯ' };
                    updateField('committee', next);
                  }}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                >
                  <option value="ประธานกรรมการฯ">ประธานกรรมการฯ</option>
                  <option value="กรรมการฯ">กรรมการฯ</option>
                </select>
                {project.committee.length > 1 && (
                  <button
                    onClick={() =>
                      updateField(
                        'committee',
                        project.committee.filter((c) => c.id !== member.id)
                      )
                    }
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-teal-600" />
              <h3 className="font-heading text-base font-bold text-slate-900">
                4. ผู้ควบคุมงานและคำสั่งแต่งตั้ง
              </h3>
            </div>
            <button
              onClick={addSupervisor}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-100"
            >
              <Plus className="h-3.5 w-3.5" /> เพิ่มผู้ควบคุมงาน
            </button>
          </div>
          <div className="mb-4 grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">เลขที่คำสั่งแต่งตั้ง</label>
              <input
                type="text"
                value={project.appointmentOrderNo}
                onChange={(e) => updateField('appointmentOrderNo', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                ลงวันที่ ({formatThaiDate(project.appointmentOrderDate)})
              </label>
              <input
                type="date"
                value={project.appointmentOrderDate}
                onChange={(e) => updateField('appointmentOrderDate', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div className="space-y-3">
            {project.supervisors.map((sup, idx) => (
              <div key={sup.id} className="flex items-center gap-2">
                <span className="w-5 text-xs font-semibold text-slate-400">{idx + 1}.</span>
                <input
                  type="text"
                  placeholder="ชื่อ-นามสกุล"
                  value={sup.name}
                  onChange={(e) => {
                    const next = [...project.supervisors];
                    next[idx] = { ...sup, name: e.target.value };
                    updateField('supervisors', next);
                  }}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="ตำแหน่ง"
                  value={sup.position}
                  onChange={(e) => {
                    const next = [...project.supervisors];
                    next[idx] = { ...sup, position: e.target.value };
                    updateField('supervisors', next);
                  }}
                  className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                {project.supervisors.length > 1 && (
                  <button
                    onClick={() =>
                      updateField(
                        'supervisors',
                        project.supervisors.filter((s) => s.id !== sup.id)
                      )
                    }
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 4. BOQ Master Items */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-blue-600" />
            <div>
              <h3 className="font-heading text-base font-bold text-slate-900">
                5. รายการงานก่อสร้างและมูลค่างาน (BOQ) สำหรับคำนวณสัดส่วน % อัตโนมัติ
              </h3>
              <p className="text-xs text-slate-500">
                รายการเหล่านี้จะถูกนำไปใช้คำนวณผลงานประจำสัปดาห์และประจำเดือนโดยอัตโนมัติ
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setPdfModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
            >
              <FileUp className="h-3.5 w-3.5" /> นำเข้าจาก PDF (อ่าน BOQ อัตโนมัติ)
            </button>
            <button
              onClick={() => setInstPdfOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
            >
              <FileUp className="h-3.5 w-3.5" /> แบ่งงวดงานจาก PDF
            </button>
            <button
              onClick={addBoqItem}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" /> เพิ่มรายการงาน
            </button>
          </div>
        </div>

        {/* Per-Installment BOQ Summary Pills + Quick Installment Count */}
        <div className="mb-4 space-y-2.5">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-slate-600">จำนวนงวดงานทั้งหมดของโครงการ:</span>
            <input
              type="number"
              min={1}
              max={36}
              value={project.installmentsCount}
              onChange={(e) => handleSetInstallmentsCount(Number(e.target.value) || 1)}
              className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-center text-sm font-bold text-indigo-700"
            />
            <span className="text-slate-500">
              งวด (กดปุ่ม <strong className="text-amber-700">"แบ่งงวด"</strong> ที่ท้ายแต่ละรายการเพื่อแตก 1 รายการไปหลายงวด เช่น แบ่งงานดินตัดไป 4 งวด)
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {installmentOptions.map((instNo) => {
              const itemsInInst = project.boqItems.filter((b) => (b.installmentNo || 1) === instNo);
              const sumAmt = itemsInInst.reduce((s, b) => s + (Number(b.amount) || 0), 0);
              const stat = installmentStats.find((s) => s.installmentNo === instNo);
              return (
                <div
                  key={instNo}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${
                    stat?.readyToDeliver
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                      : itemsInInst.length > 0
                      ? 'border-blue-200 bg-blue-50/50'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <span className="font-bold text-slate-800">งวดที่ {instNo}:</span>
                  <span className="text-slate-600">{itemsInInst.length} รายการ</span>
                  <span className="font-semibold text-blue-700">({formatCurrency(sumAmt)} บ.)</span>
                  {stat?.readyToDeliver && (
                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      พร้อมส่งงาน ✓
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {/* Category Filter & Subtotal Bar */}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
            <span className="mr-1 text-xs font-semibold text-slate-500">หมวดหมู่งาน:</span>
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                selectedCategory === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              ทั้งหมด ({project.boqItems.length})
            </button>
            {categoryStats.map((cat) => {
              const active = selectedCategory === cat.name;
              const pct = totalBoq > 0 ? (cat.amount / totalBoq) * 100 : 0;
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => setSelectedCategory(active ? 'ALL' : cat.name)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-blue-50/70 text-blue-800 hover:bg-blue-100'
                  }`}
                >
                  {cat.name} ({cat.count}) • {formatCurrency(cat.amount)} บ. ({pct.toFixed(1)}%)
                </button>
              );
            })}
          </div>
        </div>

        <datalist id="boq-category-suggestions">
          {allCategorySuggestions.map((cat) => (
            <option key={cat} value={cat} />
          ))}
        </datalist>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="w-10 px-2 py-2">ที่</th>
                <th className="w-44 px-2 py-2">หมวดหมู่งาน</th>
                <th className="px-2 py-2">รายการงานที่ดำเนินการ</th>
                <th className="w-24 px-2 py-2 text-right">ปริมาณ</th>
                <th className="w-16 px-2 py-2 text-center">หน่วย</th>
                <th className="w-28 px-2 py-2 text-center">งวดงานที่</th>
                <th className="w-36 px-2 py-2 text-right">มูลค่างาน (บาท)</th>
                <th className="w-24 px-2 py-2 text-right">สัดส่วน (%)</th>
                <th className="w-28 px-2 py-2 text-center">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {project.boqItems.map((item, idx) => {
                const catName = item.category?.trim() || 'งานทั่วไป';
                if (selectedCategory !== 'ALL' && catName !== selectedCategory) return null;
                const weight = totalBoq > 0 ? (item.amount / totalBoq) * 100 : 0;
                return (
                  <tr key={item.id}>
                    <td className="px-2 py-2 text-slate-500">{idx + 1}</td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        list="boq-category-suggestions"
                        value={item.category ?? ''}
                        placeholder="เลือก/พิมพ์หมวดหมู่"
                        onChange={(e) => {
                          const next = [...project.boqItems];
                          next[idx] = { ...item, category: e.target.value };
                          updateField('boqItems', next);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-slate-50/70 px-2 py-1.5 text-xs font-semibold text-slate-700"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={item.name}
                        placeholder="ชื่อหมวดงาน / รายการก่อสร้าง"
                        onChange={(e) => {
                          const next = [...project.boqItems];
                          next[idx] = { ...item, name: e.target.value };
                          updateField('boqItems', next);
                        }}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={item.quantity ?? ''}
                        placeholder="-"
                        onChange={(e) => {
                          const next = [...project.boqItems];
                          const q = e.target.value === '' ? undefined : Number(e.target.value);
                          next[idx] = { ...item, quantity: q };
                          updateField('boqItems', next);
                        }}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-right text-sm"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={item.unit ?? ''}
                        placeholder="หน่วย"
                        onChange={(e) => {
                          const next = [...project.boqItems];
                          next[idx] = { ...item, unit: e.target.value };
                          updateField('boqItems', next);
                        }}
                        className="w-full rounded-lg border border-slate-300 px-1.5 py-1.5 text-center text-xs"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={item.installmentNo || 1}
                        onChange={(e) => {
                          const next = [...project.boqItems];
                          next[idx] = { ...item, installmentNo: Number(e.target.value) || 1 };
                          updateField('boqItems', next);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-sm font-semibold text-indigo-700"
                      >
                        {installmentOptions.map((no) => (
                          <option key={no} value={no}>
                            งวดที่ {no}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        value={item.amount}
                        onChange={(e) => {
                          const next = [...project.boqItems];
                          next[idx] = { ...item, amount: Number(e.target.value) || 0 };
                          updateField('boqItems', next);
                        }}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-right text-sm"
                      />
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-blue-700">
                      {formatPercent(weight)}%
                    </td>
                    <td className="px-2 py-2 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSplittingItem(item)}
                          title="แบ่งรายการนี้ไปหลายงวด (เช่น แบ่งไป 4 งวด)"
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200 hover:bg-amber-100"
                        >
                          <Split className="h-3 w-3" /> แบ่งงวด
                        </button>
                        {project.boqItems.length > 1 && (
                          <button
                            onClick={() =>
                              updateField(
                                'boqItems',
                                project.boqItems.filter((b) => b.id !== item.id)
                              )
                            }
                            className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold">
                <td colSpan={6} className="px-3 py-2.5 text-right text-slate-700">
                  รวมมูลค่างานทั้งหมด (BOQ)
                </td>
                <td className="px-3 py-2.5 text-right text-slate-900">
                  {formatCurrency(totalBoq)} บาท
                </td>
                <td className="px-3 py-2.5 text-right text-blue-700">
                  {totalBoq > 0 ? '100.00%' : '0.00%'}
                </td>
                <td></td>
              </tr>
              {Math.abs(totalBoq - (Number(project.contractAmount) || 0)) > 0.01 && (
                <tr className="bg-amber-50 text-xs">
                  <td colSpan={9} className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-amber-900">
                      <span>
                        <strong>หมายเหตุ:</strong> ยอดรวม BOQ ({formatCurrency(totalBoq)} บาท) ต่างจากค่างานตามสัญญาในหัวข้อที่ 2 ({formatCurrency(project.contractAmount)} บาท) อยู่{' '}
                        <strong className="text-rose-700">
                          {totalBoq > project.contractAmount ? '+' : ''}
                          {formatCurrency(totalBoq - project.contractAmount)} บาท
                        </strong>{' '}
                        (อาจเกิดจากการนับซ้ำหมวดหลักกับรายการย่อย หรือยังไม่ได้รวม/หัก Factor F)
                      </span>
                      <button
                        onClick={() => updateField('contractAmount', Math.round(totalBoq * 100) / 100)}
                        className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        ปรับค่างานตามสัญญาให้เท่ากับ BOQ
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tfoot>
          </table>
        </div>
      </section>

      <BoqPdfImportModal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        onImport={handleImportBoq}
      />

      <InstallmentPdfImportModal
        open={instPdfOpen}
        contractAmount={project.contractAmount}
        startDate={project.startDate}
        boqItems={project.boqItems}
        onClose={() => setInstPdfOpen(false)}
        onImport={handleImportInstallments}
      />

      <SplitBoqModal
        item={splittingItem}
        maxInstallments={project.installmentsCount}
        onClose={() => setSplittingItem(null)}
        onConfirm={handleConfirmSplit}
      />
    </div>
  );
};
