import React, { useState } from 'react';
import {
  AlertCircle,
  CheckSquare,
  FileUp,
  FlaskConical,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type { InstallmentRecord, ProjectData } from '../types';
import { getLatestProjectMetrics } from '../utils/calculations';
import { formatCurrency, formatPercent, formatThaiDate, THAI_MONTHS, toThaiDigits } from '../utils/thaiDate';
import { OfficialMemoShell } from './OfficialMemoShell';
import { InstallmentPdfImportModal } from './InstallmentPdfImportModal';

interface MonthlyReportViewProps {
  project: ProjectData;
  onChange: (updated: ProjectData) => void;
}

type MonthlyTab = 'installments' | 'materials' | 'issues' | 'print';

export const MonthlyReportView: React.FC<MonthlyReportViewProps> = ({ project, onChange }) => {
  const [tab, setTab] = useState<MonthlyTab>('installments');
  const [instPdfOpen, setInstPdfOpen] = useState(false);
  const [useThaiDigits, setUseThaiDigits] = useState<boolean>(true);
  const [docNo, setDocNo] = useState<string>('-');
  const [departmentName, setDepartmentName] = useState<string>('กองช่าง');
  const m = getLatestProjectMetrics(project);
  const mr = project.monthlyReport;

  const chair = project.committee.find((c) => c.role === 'ประธานกรรมการฯ') || project.committee[0];
  const leadSupervisor = project.supervisors[0];
  const monthlyVariance = m.actualPercent - (Number(mr.plannedPercent) || 0);
  const isBehind = monthlyVariance < -0.01;
  const n = (v: string | number) => toThaiDigits(v, useThaiDigits);

  const updateMR = (patch: Partial<typeof mr>) => {
    onChange({ ...project, monthlyReport: { ...mr, ...patch } });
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
      installmentsCount: Math.max(project.installmentsCount, maxNo, next.length),
      installments: next,
      boqItems: nextBoqItems,
    });
  };

  return (
    <div className="space-y-5">
      {/* Monthly Header Config */}
      <div className="no-print grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-5">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">รายงานประจำเดือน</label>
          <select
            value={mr.monthName}
            onChange={(e) => updateMR({ monthName: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          >
            {THAI_MONTHS.map((mo) => (
              <option key={mo} value={mo}>
                {mo}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">พ.ศ.</label>
          <input
            type="number"
            value={mr.buddhistYear}
            onChange={(e) => updateMR({ buddhistYear: Number(e.target.value) || 2569 })}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
            วันที่ทำรายงาน ({formatThaiDate(mr.reportDate)})
          </label>
          <input
            type="date"
            value={mr.reportDate}
            onChange={(e) => updateMR({ reportDate: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">แผนงานถึงปัจจุบัน (%)</label>
          <input
            type="number"
            min={0}
            max={100}
            value={mr.plannedPercent}
            onChange={(e) => updateMR({ plannedPercent: Number(e.target.value) || 0 })}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold text-blue-700"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">ปีงบประมาณ</label>
          <input
            type="text"
            value={mr.fiscalYear}
            onChange={(e) => updateMR({ fiscalYear: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="no-print flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'installments', label: 'งวดงานและการตรวจรับ (5)', icon: CheckSquare },
          { id: 'materials', label: 'ทดสอบและอนุมัติวัสดุ (6)', icon: FlaskConical },
          { id: 'issues', label: `ปัญหา-อุปสรรค (7) (${project.issues.length})`, icon: AlertCircle },
          { id: 'print', label: 'พิมพ์ชุดรายงานประจำเดือน (A4)', icon: Printer },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as MonthlyTab)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                active
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: INSTALLMENTS */}
      {tab === 'installments' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-base font-bold text-slate-900">
                รายละเอียดงวดงานและการตรวจรับงาน
              </h3>
              <p className="text-xs text-slate-500">
                เชื่อมโยงความคืบหน้าอัตโนมัติจากรายการ BOQ ของแต่ละงวด
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setInstPdfOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <FileUp className="h-3.5 w-3.5" /> นำเข้างวดงานจาก PDF
              </button>
              <button
                onClick={() => {
                  const synced = m.installmentSummaries.map((s) => {
                    const existing = project.installments.find(
                      (i) => i.installmentNo === s.installmentNo
                    );
                    return {
                      id: existing?.id || `inst-${s.installmentNo}-${Date.now()}`,
                      installmentNo: s.installmentNo,
                      submissionNo: existing?.submissionNo || 1,
                      amount: Math.round(s.totalAmount * 100) / 100,
                      completedDate: existing?.completedDate || '',
                      inspectedDate: existing?.inspectedDate || '',
                      status: existing?.status || 'รอส่งมอบ',
                      note:
                        existing?.note ||
                        `รายการ BOQ ${s.totalItemsCount} รายการ`,
                    };
                  });
                  onChange({
                    ...project,
                    installmentsCount: synced.length,
                    installments: synced,
                  });
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                ซิงค์งวดงานและยอดเงินจาก BOQ
              </button>
              <button
                onClick={() =>
                  onChange({
                    ...project,
                    installments: [
                      ...project.installments,
                      {
                        id: `inst-${Date.now()}`,
                        installmentNo: project.installments.length + 1,
                        submissionNo: 1,
                        amount: 0,
                        completedDate: '',
                        inspectedDate: '',
                        status: 'รอส่งมอบ',
                        note: '',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" /> เพิ่มงวดงาน
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="w-16 px-2 py-2 text-center">งวดที่</th>
                  <th className="w-20 px-2 py-2 text-center">ส่งครั้งที่</th>
                  <th className="w-36 px-2 py-2 text-center">ความคืบหน้า (BOQ)</th>
                  <th className="w-32 px-2 py-2 text-right">จำนวนเงิน (บาท)</th>
                  <th className="w-36 px-2 py-2">วันที่แล้วเสร็จ</th>
                  <th className="w-36 px-2 py-2">วันที่ตรวจรับ</th>
                  <th className="w-32 px-2 py-2">สถานะตรวจรับ</th>
                  <th className="px-2 py-2">หมายเหตุ</th>
                  <th className="w-10 px-2 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {project.installments.map((inst, idx) => {
                  const boqStat = m.installmentSummaries.find(
                    (s) => s.installmentNo === inst.installmentNo
                  );
                  return (
                  <tr key={inst.id}>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min={1}
                        value={inst.installmentNo}
                        onChange={(e) => {
                          const next = [...project.installments];
                          next[idx] = { ...inst, installmentNo: Number(e.target.value) || 1 };
                          onChange({ ...project, installments: next });
                        }}
                        className="w-full rounded-lg border border-slate-300 px-1.5 py-1 text-center text-sm font-bold"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min={1}
                        value={inst.submissionNo || 1}
                        onChange={(e) => {
                          const next = [...project.installments];
                          next[idx] = { ...inst, submissionNo: Math.max(1, Number(e.target.value) || 1) };
                          onChange({ ...project, installments: next });
                        }}
                        className="w-full rounded-lg border border-indigo-300 bg-indigo-50/40 px-1.5 py-1 text-center text-sm font-bold text-indigo-800"
                        title="ระบุว่าเป็นการส่งงานครั้งที่เท่าไรของงวดนี้"
                      />
                    </td>
                    <td className="px-3 py-2 text-center">
                      {boqStat ? (
                        <div className="flex flex-col items-center gap-1">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              inst.status === 'ตรวจรับแล้ว'
                                ? 'bg-teal-100 text-teal-800'
                                : inst.status === 'ไม่ผ่าน/ให้แก้ไข'
                                ? 'bg-rose-100 text-rose-800'
                                : inst.status === 'ส่งมอบแล้ว'
                                ? 'bg-indigo-100 text-indigo-800'
                                : boqStat.readyToDeliver
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : boqStat.progressPercent > 0
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {inst.status === 'ตรวจรับแล้ว'
                              ? 'ตรวจรับแล้ว ✓'
                              : inst.status === 'ไม่ผ่าน/ให้แก้ไข'
                              ? 'ไม่ผ่าน/ให้แก้ไข'
                              : inst.status === 'ส่งมอบแล้ว'
                              ? 'ส่งมอบแล้ว'
                              : boqStat.readyToDeliver
                              ? 'พร้อมส่งงาน ✓'
                              : `${formatPercent(boqStat.progressPercent)}% (${boqStat.completedItemsCount}/${boqStat.totalItemsCount})`}
                          </span>
                          {inst.status === 'รอส่งมอบ' && boqStat.isComplete && (
                            <button
                              type="button"
                              onClick={() => {
                                const now = new Date();
                                const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                                const next = [...project.installments];
                                next[idx] = {
                                  ...inst,
                                  submissionNo: inst.submissionNo || 1,
                                  status: 'ส่งมอบแล้ว',
                                  completedDate: inst.completedDate || today,
                                };
                                onChange({ ...project, installments: next });
                              }}
                              className="text-[11px] font-semibold text-emerald-700 underline hover:text-emerald-900"
                            >
                              กดยืนยันส่งมอบแล้ว
                            </button>
                          )}
                          {(inst.status === 'ส่งมอบแล้ว' || inst.status === 'ไม่ผ่าน/ให้แก้ไข') && (
                            <button
                              type="button"
                              onClick={() => {
                                const maxSub = project.installments
                                  .filter((x) => x.installmentNo === inst.installmentNo)
                                  .reduce((mx, x) => Math.max(mx, x.submissionNo || 1), 1);
                                const next = [...project.installments];
                                // Keep history of this attempt as ไม่ผ่าน/ให้แก้ไข
                                next[idx] = { ...inst, status: 'ไม่ผ่าน/ให้แก้ไข' };
                                const newAttempt: InstallmentRecord = {
                                  id: `inst-${inst.installmentNo}-sub-${maxSub + 1}-${Date.now()}`,
                                  installmentNo: inst.installmentNo,
                                  submissionNo: maxSub + 1,
                                  amount: inst.amount,
                                  completedDate: '',
                                  inspectedDate: '',
                                  status: 'รอส่งมอบ',
                                  note: `ส่งงานแก้ไขครั้งที่ ${maxSub + 1}`,
                                };
                                next.splice(idx + 1, 0, newAttempt);
                                onChange({ ...project, installments: next });
                              }}
                              className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-300 hover:bg-amber-100"
                            >
                              + ส่งครั้งที่ {(inst.submissionNo || 1) + 1}
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        value={inst.amount}
                        onChange={(e) => {
                          const next = [...project.installments];
                          next[idx] = { ...inst, amount: Number(e.target.value) || 0 };
                          onChange({ ...project, installments: next });
                        }}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-right text-sm"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="date"
                        value={inst.completedDate}
                        onChange={(e) => {
                          const next = [...project.installments];
                          next[idx] = { ...inst, completedDate: e.target.value };
                          onChange({ ...project, installments: next });
                        }}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="date"
                        value={inst.inspectedDate}
                        onChange={(e) => {
                          const next = [...project.installments];
                          next[idx] = { ...inst, inspectedDate: e.target.value };
                          onChange({ ...project, installments: next });
                        }}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={inst.status}
                        onChange={(e) => {
                          const next = [...project.installments];
                          next[idx] = { ...inst, status: e.target.value as typeof inst.status };
                          onChange({ ...project, installments: next });
                        }}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                      >
                        <option value="รอส่งมอบ">รอส่งมอบ</option>
                        <option value="ส่งมอบแล้ว">ส่งมอบแล้ว</option>
                        <option value="ไม่ผ่าน/ให้แก้ไข">ไม่ผ่าน/ให้แก้ไข</option>
                        <option value="ตรวจรับแล้ว">ตรวจรับแล้ว</option>
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={inst.note}
                        onChange={(e) => {
                          const next = [...project.installments];
                          next[idx] = { ...inst, note: e.target.value };
                          onChange({ ...project, installments: next });
                        }}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="px-2 py-2 text-center">
                      <button
                        onClick={() =>
                          onChange({
                            ...project,
                            installments: project.installments.filter((i) => i.id !== inst.id),
                          })
                        }
                        className="rounded p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: MATERIALS */}
      {tab === 'materials' && (
        <div className="space-y-6">
          {/* 4.1 Material Tests */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-heading text-base font-bold text-slate-900">
                4.1 การทดสอบวัสดุ
              </h3>
              <button
                onClick={() =>
                  onChange({
                    ...project,
                    materialTests: [
                      ...project.materialTests,
                      {
                        id: `mt-${Date.now()}`,
                        materialName: '',
                        sampleCount: '',
                        testDate: '',
                        testingAgency: '',
                        location: '',
                        result: 'ผ่าน',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" /> เพิ่มรายการทดสอบ
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-2.5 py-2">รายการทดสอบวัสดุ</th>
                    <th className="w-28 px-2.5 py-2">จำนวนตัวอย่าง</th>
                    <th className="w-36 px-2.5 py-2">วันที่ทดสอบ</th>
                    <th className="px-2.5 py-2">หน่วยงานที่ทดสอบ</th>
                    <th className="w-28 px-2.5 py-2">ผลทดสอบ</th>
                    <th className="w-10 px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {project.materialTests.map((mt, idx) => (
                    <tr key={mt.id}>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={mt.materialName}
                          onChange={(e) => {
                            const next = [...project.materialTests];
                            next[idx] = { ...mt, materialName: e.target.value };
                            onChange({ ...project, materialTests: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={mt.sampleCount}
                          onChange={(e) => {
                            const next = [...project.materialTests];
                            next[idx] = { ...mt, sampleCount: e.target.value };
                            onChange({ ...project, materialTests: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="date"
                          value={mt.testDate}
                          onChange={(e) => {
                            const next = [...project.materialTests];
                            next[idx] = { ...mt, testDate: e.target.value };
                            onChange({ ...project, materialTests: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={mt.testingAgency}
                          onChange={(e) => {
                            const next = [...project.materialTests];
                            next[idx] = { ...mt, testingAgency: e.target.value };
                            onChange({ ...project, materialTests: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={mt.result}
                          onChange={(e) => {
                            const next = [...project.materialTests];
                            next[idx] = { ...mt, result: e.target.value as typeof mt.result };
                            onChange({ ...project, materialTests: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                        >
                          <option value="ผ่าน">ผ่าน</option>
                          <option value="ไม่ผ่าน">ไม่ผ่าน</option>
                          <option value="รอผล">รอผล</option>
                        </select>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          onClick={() =>
                            onChange({
                              ...project,
                              materialTests: project.materialTests.filter((x) => x.id !== mt.id),
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4.2 Material Approvals */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-heading text-base font-bold text-slate-900">
                4.2 การขออนุมัติใช้วัสดุ
              </h3>
              <button
                onClick={() =>
                  onChange({
                    ...project,
                    materialApprovals: [
                      ...project.materialApprovals,
                      {
                        id: `ma-${Date.now()}`,
                        itemName: '',
                        requestDate: '',
                        reviewer: 'คณะกรรมการตรวจรับพัสดุ',
                        result: 'อนุมัติ',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
              >
                <Plus className="h-3.5 w-3.5" /> เพิ่มรายการขออนุมัติ
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-2.5 py-2">รายการวัสดุที่ขออนุมัติ</th>
                    <th className="w-36 px-2.5 py-2">วันที่ขออนุมัติ</th>
                    <th className="w-48 px-2.5 py-2">ผู้พิจารณา</th>
                    <th className="w-32 px-2.5 py-2">ผลการพิจารณา</th>
                    <th className="w-10 px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {project.materialApprovals.map((ma, idx) => (
                    <tr key={ma.id}>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={ma.itemName}
                          onChange={(e) => {
                            const next = [...project.materialApprovals];
                            next[idx] = { ...ma, itemName: e.target.value };
                            onChange({ ...project, materialApprovals: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="date"
                          value={ma.requestDate}
                          onChange={(e) => {
                            const next = [...project.materialApprovals];
                            next[idx] = { ...ma, requestDate: e.target.value };
                            onChange({ ...project, materialApprovals: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={ma.reviewer}
                          onChange={(e) => {
                            const next = [...project.materialApprovals];
                            next[idx] = { ...ma, reviewer: e.target.value as typeof ma.reviewer };
                            onChange({ ...project, materialApprovals: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                        >
                          <option value="ผู้ว่าจ้าง">ผู้ว่าจ้าง</option>
                          <option value="คณะกรรมการตรวจรับพัสดุ">คณะกรรมการตรวจรับพัสดุ</option>
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={ma.result}
                          onChange={(e) => {
                            const next = [...project.materialApprovals];
                            next[idx] = { ...ma, result: e.target.value as typeof ma.result };
                            onChange({ ...project, materialApprovals: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                        >
                          <option value="อนุมัติ">อนุมัติ</option>
                          <option value="ไม่อนุมัติ">ไม่อนุมัติ</option>
                          <option value="รอพิจารณา">รอพิจารณา</option>
                        </select>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          onClick={() =>
                            onChange({
                              ...project,
                              materialApprovals: project.materialApprovals.filter((x) => x.id !== ma.id),
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ISSUES & OBSTACLES */}
      {tab === 'issues' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-heading text-base font-bold text-slate-900">
              5. ปัญหา / อุปสรรคในการก่อสร้าง และแนวทางการแก้ไข
            </h3>
            <button
              onClick={() =>
                onChange({
                  ...project,
                  issues: [
                    ...project.issues,
                    {
                      id: `iss-${Date.now()}`,
                      description: '',
                      solution: '',
                      notifiedContractor: false,
                      reportedChair: false,
                      status: 'กำลังดำเนินการ',
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <Plus className="h-3.5 w-3.5" /> เพิ่มรายการปัญหา
            </button>
          </div>
          <div className="space-y-4">
            {project.issues.map((iss, idx) => (
              <div key={iss.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">ปัญหาที่ {idx + 1}</span>
                  <div className="flex items-center gap-3">
                    <select
                      value={iss.status}
                      onChange={(e) => {
                        const next = [...project.issues];
                        next[idx] = { ...iss, status: e.target.value as typeof iss.status };
                        onChange({ ...project, issues: next });
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold"
                    >
                      <option value="กำลังดำเนินการ">กำลังดำเนินการ</option>
                      <option value="แก้ไขแล้ว">แก้ไขแล้ว</option>
                    </select>
                    <button
                      onClick={() =>
                        onChange({
                          ...project,
                          issues: project.issues.filter((x) => x.id !== iss.id),
                        })
                      }
                      className="rounded p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">ปัญหา / อุปสรรค</label>
                    <textarea
                      rows={2}
                      value={iss.description}
                      onChange={(e) => {
                        const next = [...project.issues];
                        next[idx] = { ...iss, description: e.target.value };
                        onChange({ ...project, issues: next });
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">แนวทางการแก้ไข</label>
                    <textarea
                      rows={2}
                      value={iss.solution}
                      onChange={(e) => {
                        const next = [...project.issues];
                        next[idx] = { ...iss, solution: e.target.value };
                        onChange({ ...project, issues: next });
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"
                    />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-5 text-xs font-medium text-slate-700">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={iss.notifiedContractor}
                      onChange={(e) => {
                        const next = [...project.issues];
                        next[idx] = { ...iss, notifiedContractor: e.target.checked };
                        onChange({ ...project, issues: next });
                      }}
                    />
                    แจ้งผู้รับจ้างดำเนินการแล้ว
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={iss.reportedChair}
                      onChange={(e) => {
                        const next = [...project.issues];
                        next[idx] = { ...iss, reportedChair: e.target.checked };
                        onChange({ ...project, issues: next });
                      }}
                    />
                    รายงานประธานกรรมการตรวจรับพัสดุทราบแล้ว
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: PRINTABLE MONTHLY REPORT PACK */}
      {tab === 'print' && (
        <div className="space-y-6">
          <div className="no-print flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">หน่วยงานเจ้าของเรื่อง</label>
                <input
                  type="text"
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  className="w-40 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">เลขที่หนังสือ (ที่)</label>
                <input
                  type="text"
                  value={docNo}
                  onChange={(e) => setDocNo(e.target.value)}
                  className="w-36 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={useThaiDigits}
                  onChange={(e) => setUseThaiDigits(e.target.checked)}
                />
                ใช้ตัวเลขไทย (๐๑๒๓)
              </label>
            </div>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" /> พิมพ์ / บันทึกเป็น PDF (A4)
            </button>
          </div>

          <OfficialMemoShell
            organizationLine={`${departmentName ? departmentName + ' ' : ''}${project.organizationName} ${project.organizationLocation}`}
            docNo={docNo}
            dateText={formatThaiDate(mr.reportDate)}
            subject={`รายงานผลการก่อสร้างประจำเดือน ${mr.monthName} ${mr.buddhistYear}`}
            recipient={`ประธานกรรมการตรวจรับพัสดุ (${chair?.name || '-'})`}
            useThaiDigits={useThaiDigits}
            supervisor={leadSupervisor}
            committee={project.committee}
            closingPhrase="จึงเรียนมาเพื่อโปรดทราบ"
          >
            <p className="official-indent">
              รายงานประจำเดือน <span className="font-bold">{n(`${mr.monthName} ${mr.buddhistYear}`)}</span> โครงการ{' '}
              <span className="font-bold">{n(project.projectName)}</span> สถานที่ {n(project.location)}{' '}
              ปริมาณงาน {n(project.workScope)} ตามสัญญาจ้างเลขที่ <span className="font-bold">{n(project.contractNo)}</span> ลงวันที่{' '}
              {n(formatThaiDate(project.contractDate))} ค่างาน <span className="font-bold">{n(formatCurrency(project.contractAmount))} บาท</span>{' '}
              ผู้รับจ้าง {n(project.contractorName)}
            </p>

            {/* Committee */}
            <div className="pt-1">
              <p className="font-bold">คณะกรรมการตรวจรับพัสดุ</p>
              <div className="mt-1 space-y-0.5 pl-8">
                {project.committee.map((c, idx) => (
                  <div key={c.id} className="grid grid-cols-12">
                    <span className="col-span-1">{n(idx + 1)}.</span>
                    <span className="col-span-6">{n(c.name)}</span>
                    <span className="col-span-5">{n(c.role)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Summary Table */}
            <div className="pt-2">
              <table className="w-full border-collapse border border-black text-center text-[14.5px] leading-snug">
                <thead>
                  <tr>
                    <th colSpan={3} className="border border-black py-1 font-bold">
                      การปฏิบัติงาน
                    </th>
                    <th colSpan={4} className="border border-black py-1 font-bold">
                      เงินงบประมาณและการเบิกจ่าย
                    </th>
                  </tr>
                  <tr>
                    <th className="border border-black px-1.5 py-1 font-bold">% ผลงานสะสม</th>
                    <th className="border border-black px-1.5 py-1 font-bold">เร็ว/ช้า กว่าแผน</th>
                    <th className="border border-black px-1.5 py-1 font-bold">ระยะเวลาคงเหลือ</th>
                    <th className="border border-black px-1.5 py-1 font-bold">งวดงาน (ตรวจรับ/ทั้งหมด)</th>
                    <th className="border border-black px-1.5 py-1 font-bold">ปีงบประมาณ</th>
                    <th className="border border-black px-1.5 py-1 font-bold">ค่างาน (บาท)</th>
                    <th className="border border-black px-1.5 py-1 font-bold">เบิกจ่ายแล้ว (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-black py-2 font-bold">{n(formatPercent(m.actualPercent))}%</td>
                    <td className="border border-black py-2">
                      {isBehind
                        ? `ช้า (${n(formatPercent(Math.abs(monthlyVariance)))}%)`
                        : `เร็ว (+${n(formatPercent(monthlyVariance))}%)`}
                    </td>
                    <td className="border border-black py-2">
                      {n(m.remainingDays)} วัน
                      <div className="text-[13px]">({n(formatPercent(m.remainingPercent))}%)</div>
                    </td>
                    <td className="border border-black py-2">
                      {n(`${m.inspectedCount}/${project.installmentsCount}`)} งวด
                    </td>
                    <td className="border border-black py-2">{n(mr.fiscalYear || '-')}</td>
                    <td className="border border-black px-1.5 py-2 text-right">
                      {n(formatCurrency(project.contractAmount))}
                    </td>
                    <td className="border border-black px-1.5 py-2 text-right">
                      {n(formatCurrency(m.totalDisbursed))}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Issues & Material Summary */}
            <div className="pt-2">
              <p className="font-bold">สรุปผลการทดสอบวัสดุและปัญหา/อุปสรรค</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-8 text-[15px]">
                <li>
                  การทดสอบวัสดุ: {n(project.materialTests.length)} รายการ (ผ่าน{' '}
                  {n(project.materialTests.filter((x) => x.result === 'ผ่าน').length)} รายการ) / ขออนุมัติใช้วัสดุ{' '}
                  {n(project.materialApprovals.length)} รายการ
                </li>
                {project.issues.length === 0 ? (
                  <li>ปัญหา/อุปสรรคในการก่อสร้าง: ไม่มี</li>
                ) : (
                  project.issues.map((iss, i) => (
                    <li key={iss.id}>
                      ปัญหาที่ {n(i + 1)}: {n(iss.description)} — แนวทางแก้ไข: {n(iss.solution)} ({n(iss.status)})
                    </li>
                  ))
                )}
              </ul>
            </div>
          </OfficialMemoShell>
        </div>
      )}

      <InstallmentPdfImportModal
        open={instPdfOpen}
        contractAmount={project.contractAmount}
        startDate={project.startDate}
        boqItems={project.boqItems}
        onClose={() => setInstPdfOpen(false)}
        onImport={handleImportInstallments}
      />
    </div>
  );
};
