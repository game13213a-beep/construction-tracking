import React, { useState } from 'react';
import { AlertTriangle, FileCheck2, Flag, Printer } from 'lucide-react';
import type { ProjectData } from '../types';
import { getLatestProjectMetrics } from '../utils/calculations';
import { formatCurrency, formatPercent, formatThaiDate, toThaiDigits } from '../utils/thaiDate';
import { OfficialMemoShell } from './OfficialMemoShell';

interface OfficialMemosViewProps {
  project: ProjectData;
  onChange: (updated: ProjectData) => void;
}

type MemoType = 'commence' | 'delivery' | 'acceleration';

export const OfficialMemosView: React.FC<OfficialMemosViewProps> = ({ project, onChange }) => {
  const [memoType, setMemoType] = useState<MemoType>('commence');
  const [useThaiDigits, setUseThaiDigits] = useState<boolean>(true);
  const [departmentName, setDepartmentName] = useState<string>('กองช่าง');
  const m = getLatestProjectMetrics(project);

  const chair = project.committee.find((c) => c.role === 'ประธานกรรมการฯ') || project.committee[0];
  const leadSupervisor = project.supervisors[0];
  const n = (v: string | number) => toThaiDigits(v, useThaiDigits);

  const { commenceNotice, deliveryNotice, accelerationMemo } = project.memos;

  const updateCommence = (patch: Partial<typeof commenceNotice>) =>
    onChange({ ...project, memos: { ...project.memos, commenceNotice: { ...commenceNotice, ...patch } } });

  const updateDelivery = (patch: Partial<typeof deliveryNotice>) =>
    onChange({ ...project, memos: { ...project.memos, deliveryNotice: { ...deliveryNotice, ...patch } } });

  const updateAccel = (patch: Partial<typeof accelerationMemo>) =>
    onChange({ ...project, memos: { ...project.memos, accelerationMemo: { ...accelerationMemo, ...patch } } });

  return (
    <div className="space-y-5">
      {/* Selector Tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'commence', label: '1. รายงานถึงกำหนดลงมือทำงาน', icon: Flag },
            { id: 'delivery', label: '2. รายงานถึงกำหนดส่งมอบงาน', icon: FileCheck2 },
            { id: 'acceleration', label: '3. บันทึกเร่งรัดการก่อสร้าง', icon: AlertTriangle },
          ].map((t) => {
            const Icon = t.icon;
            const active = memoType === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setMemoType(t.id as MemoType)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={departmentName}
            onChange={(e) => setDepartmentName(e.target.value)}
            placeholder="หน่วยงานย่อย เช่น กองช่าง"
            className="w-36 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          />
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={useThaiDigits}
              onChange={(e) => setUseThaiDigits(e.target.checked)}
            />
            เลขไทย (๐๑๒๓)
          </label>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Printer className="h-4 w-4" /> พิมพ์บันทึกข้อความ (A4)
          </button>
        </div>
      </div>

      {/* FORM CONTROLS (no-print) */}
      <div className="no-print rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {memoType === 'commence' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">วันที่รายงาน</label>
              <input
                type="date"
                value={commenceNotice.reportDate}
                onChange={(e) => updateCommence({ reportDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">วันที่ทราบคำสั่ง/สัญญา</label>
              <input
                type="date"
                value={commenceNotice.orderReceivedDate}
                onChange={(e) => updateCommence({ orderReceivedDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">วันที่เข้าตรวจสอบหน้างาน</label>
              <input
                type="date"
                value={commenceNotice.siteInspectDate}
                onChange={(e) => updateCommence({ siteInspectDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div className="flex items-center gap-4 md:col-span-2">
              <label className="inline-flex items-center gap-1.5 text-sm font-medium">
                <input
                  type="radio"
                  checked={!commenceNotice.contractorStarted}
                  onChange={() => updateCommence({ contractorStarted: false })}
                />
                ยังไม่เข้าดำเนินการ
              </label>
              <label className="inline-flex items-center gap-1.5 text-sm font-medium">
                <input
                  type="radio"
                  checked={commenceNotice.contractorStarted}
                  onChange={() => updateCommence({ contractorStarted: true })}
                />
                เข้าดำเนินการแล้วตั้งแต่วันที่:
              </label>
              {commenceNotice.contractorStarted && (
                <input
                  type="date"
                  value={commenceNotice.contractorStartDate}
                  onChange={(e) => updateCommence({ contractorStartDate: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                />
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">การปฏิบัติตามสัญญา</label>
              <select
                value={commenceNotice.isOnSchedule ? 'on' : 'late'}
                onChange={(e) => updateCommence({ isOnSchedule: e.target.value === 'on' })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              >
                <option value="on">เป็นไปตามข้อกำหนดของสัญญา</option>
                <option value="late">เกินข้อกำหนดของสัญญา</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-slate-600">รายละเอียดงานที่ผู้รับจ้างได้ดำเนินการ</label>
              <input
                type="text"
                value={commenceNotice.workDoneDetail}
                onChange={(e) => updateCommence({ workDoneDetail: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
        )}

        {memoType === 'delivery' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">งวดที่ / ส่งครั้งที่</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={deliveryNotice.installmentNo || 1}
                  onChange={(e) => updateDelivery({ installmentNo: Math.max(1, Number(e.target.value) || 1) })}
                  className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-bold"
                  placeholder="งวดที่"
                  title="งวดงานที่"
                />
                <input
                  type="number"
                  min={1}
                  value={deliveryNotice.submissionNo || 1}
                  onChange={(e) => updateDelivery({ submissionNo: Math.max(1, Number(e.target.value) || 1) })}
                  className="w-1/2 rounded-lg border border-indigo-300 bg-indigo-50/40 px-2.5 py-1.5 text-sm font-bold text-indigo-800"
                  placeholder="ส่งครั้งที่"
                  title="ส่งครั้งที่"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">วันที่รายงาน</label>
              <input
                type="date"
                value={deliveryNotice.reportDate}
                onChange={(e) => updateDelivery({ reportDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">วันถึงกำหนดส่งมอบงวดงาน</label>
              <input
                type="date"
                value={deliveryNotice.dueDate}
                onChange={(e) => updateDelivery({ dueDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">วันที่ส่งงานจริง (ถ้าส่งแล้ว)</label>
              <input
                type="date"
                value={deliveryNotice.deliveredDate}
                onChange={(e) => updateDelivery({ deliveredDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">สถานะการทำงาน</label>
              <input
                type="text"
                value={deliveryNotice.workStatus}
                onChange={(e) => updateDelivery({ workStatus: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">สถานะการส่งมอบงาน</label>
              <select
                value={deliveryNotice.deliveryStatus}
                onChange={(e) => updateDelivery({ deliveryStatus: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="ยังไม่ส่งมอบงวดงานจ้าง">ยังไม่ส่งมอบงวดงานจ้าง</option>
                <option value="ส่งมอบงวดงานจ้างแล้ว">ส่งมอบงวดงานจ้างแล้ว</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">ผลการปฏิบัติตามสัญญา</label>
              <select
                value={deliveryNotice.complianceResult}
                onChange={(e) => updateDelivery({ complianceResult: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="เป็นไปตามข้อกำหนดของสัญญา">เป็นไปตามข้อกำหนดของสัญญา</option>
                <option value="ไม่เป็นไปตามสัญญาจ้าง เนื่องจากล่าช้ากว่าวันที่กำหนด">
                  ไม่เป็นไปตามสัญญาจ้าง เนื่องจากล่าช้ากว่าวันที่กำหนด
                </option>
              </select>
            </div>
          </div>
        )}

        {memoType === 'acceleration' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">วันที่ทำบันทึก</label>
                <input
                  type="date"
                  value={accelerationMemo.reportDate}
                  onChange={(e) => updateAccel({ reportDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">เร่งรัดผู้รับจ้างครั้งที่</label>
                <input
                  type="number"
                  min={1}
                  value={accelerationMemo.attemptNo}
                  onChange={(e) => updateAccel({ attemptNo: Number(e.target.value) || 1 })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div className="flex items-end">
                <div className="w-full rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
                  เวลาผ่านไป {m.elapsedDays} วัน ({formatPercent(m.elapsedPercent)}%) • ผลงาน {formatPercent(m.actualPercent)}%
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-700">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={accelerationMemo.reasonDelayOver10}
                  onChange={(e) => updateAccel({ reasonDelayOver10: e.target.checked })}
                />
                ผลการปฏิบัติงานล่าช้ากว่าแผนเกิน 10%
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={accelerationMemo.reasonAbsentOver15}
                  onChange={(e) => updateAccel({ reasonAbsentOver15: e.target.checked })}
                />
                ไม่เข้าทำงานติดต่อกันเกิน 15 วัน
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={accelerationMemo.reasonNearEnd}
                  onChange={(e) => updateAccel({ reasonNearEnd: e.target.checked })}
                />
                ใกล้สิ้นสุดกำหนดเวลาในสัญญาแล้ว
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={accelerationMemo.reasonPastEnd}
                  onChange={(e) => updateAccel({ reasonPastEnd: e.target.checked })}
                />
                สิ้นสุดกำหนดเวลาในสัญญาแล้วงานยังไม่เสร็จ
              </label>
            </div>

            <div className="flex flex-wrap gap-5 border-t border-slate-100 pt-3 text-xs font-semibold text-blue-800">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={accelerationMemo.actionAccelerate}
                  onChange={(e) => updateAccel({ actionAccelerate: e.target.checked })}
                />
                เห็นควรมีหนังสือเร่งรัดผู้รับจ้าง
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={accelerationMemo.actionReserveFine}
                  onChange={(e) => updateAccel({ actionReserveFine: e.target.checked })}
                />
                เห็นควรมีหนังสือแจ้งสงวนสิทธิการปรับให้ผู้รับจ้างทราบ
              </label>
            </div>
          </div>
        )}
      </div>

      {/* PRINTABLE OFFICIAL MEMO */}
      <OfficialMemoShell
        organizationLine={`${departmentName ? departmentName + ' ' : ''}${project.organizationName} ${project.organizationLocation}`}
        docNo={
          memoType === 'commence'
            ? commenceNotice.docNo
            : memoType === 'delivery'
            ? deliveryNotice.docNo
            : accelerationMemo.docNo
        }
        dateText={formatThaiDate(
          memoType === 'commence'
            ? commenceNotice.reportDate
            : memoType === 'delivery'
            ? deliveryNotice.reportDate
            : accelerationMemo.reportDate
        )}
        subject={
          memoType === 'commence'
            ? 'รายงานวันกำหนดเริ่มงานของผู้รับจ้างตามสัญญา ตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 178 (4)'
            : memoType === 'delivery'
            ? 'รายงานวันถึงกำหนดส่งมอบงานของผู้รับจ้างตามข้อกำหนดของสัญญา ตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 178 (4)'
            : `ขอให้เร่งรัดผู้รับจ้าง ตามสัญญาจ้างเลขที่ ${project.contractNo} ลงวันที่ ${formatThaiDate(
                project.contractDate
              )} (ครั้งที่ ${accelerationMemo.attemptNo})`
        }
        recipient={`ประธานกรรมการตรวจรับพัสดุ (${chair?.name || '-'})`}
        useThaiDigits={useThaiDigits}
        supervisor={leadSupervisor}
        committee={project.committee}
        closingPhrase={
          memoType === 'acceleration'
            ? 'จึงเสนอมาเพื่อโปรดทราบและพิจารณา'
            : 'จึงเรียนมาเพื่อโปรดทราบและพิจารณา'
        }
      >
        <p className="official-indent">
          ตามคำสั่ง {n(project.organizationName)} ที่ {n(project.appointmentOrderNo)} ลงวันที่{' '}
          {n(formatThaiDate(project.appointmentOrderDate))} แต่งตั้งข้าพเจ้าเป็นผู้ควบคุมงาน โครงการ{' '}
          <span className="font-bold">{n(project.projectName)}</span> สถานที่ {n(project.location)} ตามสัญญาจ้างเลขที่{' '}
          <span className="font-bold">{n(project.contractNo)}</span> ลงวันที่ {n(formatThaiDate(project.contractDate))}{' '}
          ค่างาน {n(formatCurrency(project.contractAmount))} บาท วันเริ่มสัญญา {n(formatThaiDate(project.startDate))}{' '}
          วันสิ้นสุดสัญญา {n(formatThaiDate(project.extendedEndDate || project.endDate))} ผู้รับจ้าง {n(project.contractorName)} นั้น
        </p>

        {memoType === 'commence' && (
          <div className="space-y-2">
            <p className="official-indent">
              ผู้ควบคุมงานเมื่อได้รับทราบคำสั่งฯ / รายละเอียดของสัญญา เมื่อวันที่{' '}
              {n(formatThaiDate(commenceNotice.orderReceivedDate))} แล้วได้เข้าตรวจสอบสถานที่ก่อสร้างเมื่อวันที่{' '}
              {n(formatThaiDate(commenceNotice.siteInspectDate))} ปรากฏผลดังนี้
            </p>
            <div className="space-y-1 pl-[2.5cm]">
              <p>
                [{!commenceNotice.contractorStarted ? '✓' : ' '}] ยังไม่เข้าดำเนินการ ณ สถานที่ก่อสร้าง
              </p>
              <p>
                [{commenceNotice.contractorStarted ? '✓' : ' '}] เข้าดำเนินการแล้ว ตั้งแต่วันที่{' '}
                {commenceNotice.contractorStarted ? n(formatThaiDate(commenceNotice.contractorStartDate)) : '......................'} ซึ่ง
              </p>
              <div className="pl-6">
                <p>({commenceNotice.isOnSchedule ? '✓' : ' '}) เป็นไปตามข้อกำหนดของสัญญา</p>
                <p>({!commenceNotice.isOnSchedule ? '✓' : ' '}) เกินข้อกำหนดของสัญญา</p>
                {commenceNotice.workDoneDetail && (
                  <p className="pt-1">โดยผู้รับจ้างได้ดำเนินการ: {n(commenceNotice.workDoneDetail)}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {memoType === 'delivery' && (
          <p className="official-indent">
            บัดนี้ ถึงกำหนดส่งมอบงาน <span className="font-bold">งวดที่ {n(deliveryNotice.installmentNo || 1)} (ส่งครั้งที่ {n(deliveryNotice.submissionNo || 1)})</span>{' '}
            ในวันที่ {n(formatThaiDate(deliveryNotice.dueDate))} ปรากฏว่าผู้รับจ้างมีสถานะการทำงานคือ{' '}
            <span className="font-bold">{n(deliveryNotice.workStatus)}</span> และ{' '}
            <span className="font-bold">{n(deliveryNotice.deliveryStatus)}</span>
            {deliveryNotice.deliveredDate ? ` (เมื่อวันที่ ${n(formatThaiDate(deliveryNotice.deliveredDate))})` : ''}{' '}
            โดยผลการปฏิบัติงานของผู้รับจ้าง <span className="font-bold">{n(deliveryNotice.complianceResult)}</span>
          </p>
        )}

        {memoType === 'acceleration' && (
          <div className="space-y-2">
            <p className="official-indent">
              ปัจจุบัน โครงการ{n(project.projectName)} ระยะเวลาตามสัญญาได้ผ่านมาแล้ว{' '}
              <span className="font-bold">{n(m.elapsedDays)} วัน</span> คิดเป็น{' '}
              <span className="font-bold">{n(formatPercent(m.elapsedPercent))}%</span> คงเหลือเวลา{' '}
              <span className="font-bold">{n(m.remainingDays)} วัน</span> ผลงานก่อสร้างปัจจุบันทำได้{' '}
              <span className="font-bold">{n(formatPercent(m.actualPercent))}%</span> เทียบกับแผนงาน{' '}
              <span className="font-bold">{n(formatPercent(m.plannedPercent))}%</span> พบว่าผู้รับจ้างปฏิบัติงานล่าช้า ดังนี้
            </p>
            <div className="space-y-1 pl-[2.5cm]">
              <p>[{accelerationMemo.reasonDelayOver10 ? '✓' : ' '}] ผลการปฏิบัติงานล่าช้ากว่าแผนงานเกิน {n(10)}%</p>
              <p>[{accelerationMemo.reasonAbsentOver15 ? '✓' : ' '}] ผู้รับจ้างไม่เข้าทำงานในพื้นที่ก่อสร้างติดต่อกันเกิน {n(15)} วัน</p>
              <p>[{accelerationMemo.reasonNearEnd ? '✓' : ' '}] ใกล้สิ้นสุดกำหนดเวลาในสัญญาแล้ว งานอาจไม่แล้วเสร็จตามกำหนด</p>
              <p>[{accelerationMemo.reasonPastEnd ? '✓' : ' '}] สิ้นสุดกำหนดเวลาในสัญญาแล้ว งานยังไม่แล้วเสร็จ</p>
            </div>
            <p className="official-indent pt-1">
              เห็นควร ({accelerationMemo.actionAccelerate ? '✓' : ' '}) มีหนังสือเร่งรัดผู้รับจ้าง ({accelerationMemo.actionReserveFine ? '✓' : ' '}) มีหนังสือแจ้งสงวนสิทธิการปรับให้ผู้รับจ้างทราบ
            </p>
          </div>
        )}
      </OfficialMemoShell>
    </div>
  );
};
