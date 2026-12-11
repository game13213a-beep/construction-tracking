import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileText,
  TrendingDown,
  TrendingUp,
  Wallet,
  ArrowRight,
  HardHat,
  Layers,
} from 'lucide-react';
import type { ProjectData } from '../types';
import { getLatestProjectMetrics } from '../utils/calculations';
import { formatCurrency, formatPercent, formatThaiDate } from '../utils/thaiDate';

interface DashboardViewProps {
  project: ProjectData;
  onNavigate: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ project, onNavigate }) => {
  const [boqViewMode, setBoqViewMode] = useState<'category' | 'items'>('category');
  const m = getLatestProjectMetrics(project);

  // Aggregate BOQ progress by construction category
  const categoryProgress = m.latest
    ? Array.from(
        m.latest.boqRows.reduce((map, row) => {
          const cat = row.category || 'งานทั่วไป';
          const cur = map.get(cat) || {
            name: cat,
            count: 0,
            amount: 0,
            weightPercent: 0,
            cumProjectPercent: 0,
          };
          cur.count += 1;
          cur.amount += row.amount;
          cur.weightPercent += row.weightPercent;
          cur.cumProjectPercent += row.cumProjectPercent;
          map.set(cat, cur);
          return map;
        }, new Map<string, { name: string; count: number; amount: number; weightPercent: number; cumProjectPercent: number }>())
      ).map(([, v]) => ({
        ...v,
        catCompletionPercent:
          v.weightPercent > 0 ? Math.min(100, (v.cumProjectPercent / v.weightPercent) * 100) : 0,
      }))
    : [];
  const isBehind = m.variancePercent < -0.01;
  const isSeverelyBehind = m.variancePercent <= -10;
  const readyInstallments = m.installmentSummaries.filter((i) => i.readyToDeliver);

  // S-Curve chart coordinates
  const chartW = 640;
  const chartH = 240;
  const padL = 44;
  const padR = 24;
  const padT = 20;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const points = [
    { label: 'เริ่ม', planned: 0, actual: 0 },
    ...m.summaries.map((s) => ({
      label: `ส.${s.weekNo}`,
      planned: Math.min(100, Math.max(0, s.plannedPercent)),
      actual: Math.min(100, Math.max(0, s.cumActualPercent)),
    })),
  ];

  const getX = (idx: number) =>
    points.length <= 1 ? padL : padL + (idx / (points.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - (val / 100) * plotH;

  const plannedPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.planned).toFixed(1)}`)
    .join(' ');
  const actualPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.actual).toFixed(1)}`)
    .join(' ');
  const actualArea =
    points.length > 1
      ? `${actualPath} L ${getX(points.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL} ${(padT + plotH).toFixed(1)} Z`
      : '';

  return (
    <div className="space-y-6">
      {/* Project Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 p-6 text-white shadow-lg">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-blue-200 backdrop-blur-sm">
              <HardHat className="h-3.5 w-3.5" />
              <span>{project.organizationName}</span>
              <span className="opacity-50">•</span>
              <span>สัญญาเลขที่ {project.contractNo}</span>
            </div>
            <h2 className="font-heading text-xl font-bold tracking-tight sm:text-2xl">
              {project.projectName}
            </h2>
            <p className="text-sm text-slate-300">
              {project.location} — {project.workScope}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => onNavigate('weekly')}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-400"
            >
              <ClipboardList className="h-4 w-4" />
              บันทึกรายงานสัปดาห์
            </button>
            <button
              onClick={() => onNavigate('monthly')}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/20"
            >
              <FileText className="h-4 w-4" />
              รายงานประจำเดือน
            </button>
          </div>
        </div>
      </div>

      {/* Ready-to-Deliver Installment Banner */}
      {readyInstallments.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div className="text-sm text-emerald-950">
              <p className="font-bold">
                มีงวดงานที่ทำเสร็จครบ 100% พร้อมส่งงานแล้ว ({readyInstallments.length} งวด)
              </p>
              <p className="mt-0.5 text-xs text-emerald-800">
                {readyInstallments
                  .map(
                    (i) =>
                      `งวดที่ ${i.installmentNo} (ส่งครั้งที่ ${i.submissionNo} • ${formatCurrency(i.totalAmount)} บ.)`
                  )
                  .join(' • ')}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              onClick={() => onNavigate('monthly')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              ไปบันทึกส่งมอบงวดงาน <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onNavigate('memos')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
            >
              พิมพ์รายงานส่งมอบงาน
            </button>
          </div>
        </div>
      )}

      {/* Alert Banner if behind schedule or has open issues */}
      {(isSeverelyBehind || m.openIssuesCount > 0) && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-sm text-amber-900">
              <p className="font-semibold">การแจ้งเตือนการบริหารสัญญา</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-800">
                {isSeverelyBehind && (
                  <li>
                    ผลงานก่อสร้างล่าช้ากว่าแผนเกิน 10% (ช้ากว่าแผน {formatPercent(Math.abs(m.variancePercent))}%) ควรพิจารณาออกบันทึกเร่งรัดการก่อสร้าง
                  </li>
                )}
                {m.openIssuesCount > 0 && (
                  <li>มีปัญหา/อุปสรรคในการก่อสร้างที่อยู่ระหว่างดำเนินการ {m.openIssuesCount} รายการ</li>
                )}
              </ul>
            </div>
          </div>
          <button
            onClick={() => onNavigate(isSeverelyBehind ? 'memos' : 'monthly')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
          >
            {isSeverelyBehind ? 'ออกบันทึกเร่งรัดงาน' : 'ดูรายการปัญหา'}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Progress KPI */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              ความคืบหน้าผลงานรวม
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isBehind
                  ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                  : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
              }`}
            >
              {isBehind ? (
                <TrendingDown className="h-3.5 w-3.5" />
              ) : (
                <TrendingUp className="h-3.5 w-3.5" />
              )}
              {isBehind
                ? `ช้ากว่าแผน ${formatPercent(Math.abs(m.variancePercent))}%`
                : `เร็วกว่า/ตามแผน +${formatPercent(m.variancePercent)}%`}
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-heading text-3xl font-bold text-slate-900">
              {formatPercent(m.actualPercent)}%
            </span>
            <span className="text-xs text-slate-500">
              / แผน {formatPercent(m.plannedPercent)}%
            </span>
          </div>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all ${
                isBehind ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, m.actualPercent)}%` }}
            />
          </div>
        </div>

        {/* Remaining Time KPI */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              ระยะเวลาก่อสร้างคงเหลือ
            </span>
            <CalendarClock className="h-5 w-5 text-blue-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-heading text-3xl font-bold text-slate-900">
              {m.remainingDays}
            </span>
            <span className="text-sm font-medium text-slate-600">วัน</span>
            <span className="text-xs text-slate-500">
              (จากทั้งหมด {m.totalDuration} วัน)
            </span>
          </div>
          <p className="mt-2.5 text-xs text-slate-500">
            สิ้นสุดสัญญา: <span className="font-medium text-slate-700">{formatThaiDate(project.extendedEndDate || project.endDate)}</span>
          </p>
        </div>

        {/* Contract Value & Disbursement KPI */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              ค่างานตามสัญญา / เบิกจ่าย
            </span>
            <Wallet className="h-5 w-5 text-indigo-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-heading text-2xl font-bold text-slate-900">
              {formatCurrency(project.contractAmount)}
            </span>
            <span className="text-xs text-slate-500">บาท</span>
          </div>
          <p className="mt-2.5 text-xs text-slate-500">
            เบิกจ่ายแล้ว:{' '}
            <span className="font-semibold text-indigo-700">
              {formatCurrency(m.totalDisbursed)} บาท
            </span>{' '}
            ({m.inspectedCount}/{project.installmentsCount} งวด)
          </p>
        </div>

        {/* Reports & Issues KPI */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              สถานะการรายงาน
            </span>
            <CheckCircle2 className="h-5 w-5 text-teal-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-heading text-3xl font-bold text-slate-900">
              {project.weeks.length}
            </span>
            <span className="text-sm font-medium text-slate-600">สัปดาห์ที่บันทึก</span>
          </div>
          <p className="mt-2.5 text-xs text-slate-500">
            ผู้รับจ้าง: <span className="font-medium text-slate-700">{project.contractorName}</span>
          </p>
        </div>
      </div>

      {/* Installment Completion Tracker */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-heading text-base font-bold text-slate-900">
              ติดตามความคืบหน้าแยกตามงวดงาน (เช็กว่างวดไหนแล้วเสร็จ)
            </h3>
            <p className="text-xs text-slate-500">
              คำนวณอัตโนมัติจากผลงานของรายการ BOQ ที่ผูกไว้กับแต่ละงวด • เสร็จครบ 100% จำนวน{' '}
              <strong className="text-emerald-700">
                {m.installmentSummaries.filter((x) => x.isComplete).length}/{m.installmentSummaries.length} งวด
              </strong>
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-semibold">
            <button
              onClick={() => onNavigate('info')}
              className="text-blue-600 hover:text-blue-700"
            >
              จัดกลุ่มรายการเข้าแต่ละงวด →
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {m.installmentSummaries.map((inst) => (
            <div
              key={inst.installmentNo}
              className={`rounded-xl border p-4 transition ${
                inst.isComplete
                  ? 'border-emerald-300 bg-emerald-50/50'
                  : inst.progressPercent > 0
                  ? 'border-blue-200 bg-blue-50/30'
                  : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-heading text-sm font-bold text-slate-900">
                    งวดที่ {inst.installmentNo}
                  </span>
                  <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 ring-1 ring-indigo-200">
                    ส่งครั้งที่ {inst.submissionNo}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      inst.workStatus === 'ไม่ผ่าน/ให้แก้ไข'
                        ? 'bg-rose-600 text-white'
                        : inst.readyToDeliver
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : inst.workStatus === 'ตรวจรับแล้ว'
                        ? 'bg-teal-600 text-white'
                        : inst.workStatus === 'ส่งมอบแล้ว'
                        ? 'bg-indigo-600 text-white'
                        : inst.progressPercent > 0
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {inst.workStatus === 'ไม่ผ่าน/ให้แก้ไข'
                      ? 'ไม่ผ่าน/ให้แก้ไข (รอส่งใหม่)'
                      : inst.readyToDeliver
                      ? 'พร้อมส่งงาน ✓'
                      : inst.workStatus === 'ตรวจรับแล้ว'
                      ? 'ตรวจรับแล้ว ✓'
                      : inst.workStatus === 'ส่งมอบแล้ว'
                      ? 'ส่งมอบแล้ว'
                      : inst.workStatus}
                  </span>
                </div>
                <span className="text-xs font-bold text-slate-700">
                  {formatPercent(inst.progressPercent)}%
                </span>
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white ring-1 ring-slate-200">
                <div
                  className={`h-full rounded-full transition-all ${
                    inst.isComplete ? 'bg-emerald-500' : 'bg-blue-600'
                  }`}
                  style={{ width: `${Math.min(100, inst.progressPercent)}%` }}
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600">
                <span>
                  เสร็จแล้ว <strong>{inst.completedItemsCount}/{inst.totalItemsCount}</strong> รายการ
                </span>
                <span className="font-semibold text-slate-800">
                  {formatCurrency(inst.totalAmount)} บ.
                </span>
              </div>

              {/* Submission History Trail (ครั้งที่ 1, ครั้งที่ 2, ...) */}
              {inst.submissions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {inst.submissions.map((sub) => (
                    <span
                      key={sub.id}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        sub.status === 'ตรวจรับแล้ว'
                          ? 'bg-teal-100 text-teal-800'
                          : sub.status === 'ไม่ผ่าน/ให้แก้ไข'
                          ? 'bg-rose-100 text-rose-700 line-through'
                          : sub.status === 'ส่งมอบแล้ว'
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      ครั้งที่ {sub.submissionNo}: {sub.status}
                      {sub.completedDate ? ` (${formatThaiDate(sub.completedDate)})` : ''}
                    </span>
                  ))}
                </div>
              )}

              {inst.items.length > 0 && (
                <ul className="mt-2.5 max-h-28 space-y-1 overflow-y-auto border-t border-slate-200/70 pt-2 text-[11px]">
                  {inst.items.map((it) => (
                    <li key={it.id} className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate ${
                          it.isDone ? 'font-medium text-emerald-800 line-through' : 'text-slate-700'
                        }`}
                      >
                        {it.isDone ? '✓ ' : '○ '}
                        {it.name}
                      </span>
                      <span
                        className={`shrink-0 font-semibold ${
                          it.isDone ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {it.cumItemPercent.toFixed(0)}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Main Content Grid: S-Curve + BOQ Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* S-Curve Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-base font-bold text-slate-900">
                กราฟเปรียบเทียบแผนงานกับผลงานสะสม (S-Curve)
              </h3>
              <p className="text-xs text-slate-500">
                แสดงร้อยละความคืบหน้าสะสมรายสัปดาห์ (แผนงาน % เทียบกับ ผลงานจริง %)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
                แผนงาน (%)
              </span>
              <span className="flex items-center gap-1.5 text-blue-700">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                ผลงานจริง (%)
              </span>
              <button
                onClick={() => onNavigate('scurve')}
                className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                กรอกแผน / พิมพ์ S-Curve →
              </button>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="h-auto w-full min-w-[460px]">
              <defs>
                <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#2563eb" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines */}
              {[0, 25, 50, 75, 100].map((val) => {
                const y = getY(val);
                return (
                  <g key={val}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={val === 0 ? undefined : '4 4'}
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[11px]"
                    >
                      {val}%
                    </text>
                  </g>
                );
              })}

              {/* Area under actual */}
              {actualArea && <path d={actualArea} fill="url(#actualGrad)" />}

              {/* Planned Line */}
              <path
                d={plannedPath}
                fill="none"
                stroke="#94a3b8"
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />

              {/* Actual Line */}
              <path d={actualPath} fill="none" stroke="#2563eb" strokeWidth="3" />

              {/* Dots and X Labels */}
              {points.map((p, i) => {
                const x = getX(i);
                const yPlan = getY(p.planned);
                const yAct = getY(p.actual);
                return (
                  <g key={i}>
                    <circle cx={x} cy={yPlan} r="4" fill="#94a3b8" stroke="#fff" strokeWidth="1.5" />
                    <circle cx={x} cy={yAct} r="5" fill="#2563eb" stroke="#fff" strokeWidth="2" />
                    {i > 0 && (
                      <text
                        x={x}
                        y={yAct - 10}
                        textAnchor="middle"
                        className="fill-blue-700 text-[10px] font-bold"
                      >
                        {p.actual.toFixed(1)}%
                      </text>
                    )}
                    <text
                      x={x}
                      y={chartH - 10}
                      textAnchor="middle"
                      className="fill-slate-500 text-[11px] font-medium"
                    >
                      {p.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* BOQ Progress Breakdown */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-blue-600" />
              <h3 className="font-heading text-base font-bold text-slate-900">
                ความคืบหน้าแยกตามหมวดหมู่ (BOQ)
              </h3>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
              <button
                onClick={() => setBoqViewMode('category')}
                className={`rounded-md px-2 py-1 ${
                  boqViewMode === 'category' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                ตามหมวดหมู่
              </button>
              <button
                onClick={() => setBoqViewMode('items')}
                className={`rounded-md px-2 py-1 ${
                  boqViewMode === 'items' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                ทุกรายการ
              </button>
            </div>
          </div>

          <div className="max-h-72 space-y-4 overflow-y-auto pr-1">
            {m.latest ? (
              boqViewMode === 'category' ? (
                categoryProgress.map((cat, idx) => (
                  <div key={cat.name} className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-800">
                        หมวด {idx + 1}: {cat.name}{' '}
                        <span className="font-normal text-slate-500">({cat.count} รายการ)</span>
                      </span>
                      <span className="shrink-0 font-bold text-blue-700">
                        {formatPercent(cat.catCompletionPercent)}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          cat.catCompletionPercent >= 99.9 ? 'bg-emerald-500' : 'bg-blue-600'
                        }`}
                        style={{ width: `${Math.min(100, cat.catCompletionPercent)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>
                        สัดส่วน {formatPercent(cat.weightPercent)}% ({formatCurrency(cat.amount)} บ.)
                      </span>
                      <span>ผลงานรวม {formatPercent(cat.cumProjectPercent)}%</span>
                    </div>
                  </div>
                ))
              ) : (
                m.latest.boqRows.map((row, idx) => (
                  <div key={row.id} className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800">
                        {idx + 1}. {row.name}
                        <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                          {row.category}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold text-blue-700">
                        {formatPercent(row.cumItemPercent)}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all"
                        style={{ width: `${Math.min(100, row.cumItemPercent)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>สัดส่วนงาน {formatPercent(row.weightPercent)}% ({formatCurrency(row.amount)} บ.)</span>
                      <span>คิดเป็นผลงานรวม {formatPercent(row.cumProjectPercent)}%</span>
                    </div>
                  </div>
                ))
              )
            ) : (
              <p className="py-8 text-center text-sm text-slate-400">ยังไม่มีข้อมูลการบันทึกรายสัปดาห์</p>
            )}
          </div>
        </div>
      </div>

      {/* Weekly Summary Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-heading text-base font-bold text-slate-900">
            สรุปผลการรายงานประจำสัปดาห์ทั้งหมด
          </h3>
          <button
            onClick={() => onNavigate('weekly')}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            จัดการรายสัปดาห์ทั้งหมด →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-3 py-2.5">สัปดาห์ / ครั้งที่</th>
                <th className="px-3 py-2.5">ช่วงวันที่ปฏิบัติงาน</th>
                <th className="px-3 py-2.5 text-right">แผนงาน (%)</th>
                <th className="px-3 py-2.5 text-right">ผลงานสัปดาห์นี้ (%)</th>
                <th className="px-3 py-2.5 text-right">ผลงานสะสม (%)</th>
                <th className="px-3 py-2.5 text-center">สถานะ</th>
                <th className="px-3 py-2.5 text-right">คงเหลือ (วัน)</th>
                <th className="px-3 py-2.5 text-center">แรงงานรวม</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {m.summaries.map((s) => {
                const behind = s.variancePercent < -0.01;
                return (
                  <tr key={s.weekId} className="hover:bg-slate-50/80">
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      สัปดาห์ที่ {s.weekNo} (ครั้งที่ {s.reportNo})
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {formatThaiDate(s.startDate)} – {formatThaiDate(s.endDate)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-slate-700">
                      {formatPercent(s.plannedPercent)}%
                    </td>
                    <td className="px-3 py-2.5 text-right text-blue-600 font-medium">
                      +{formatPercent(s.thisWeekActualPercent)}%
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-slate-900">
                      {formatPercent(s.cumActualPercent)}%
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          behind
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {behind
                          ? `ช้า ${formatPercent(Math.abs(s.variancePercent))}%`
                          : `เร็ว +${formatPercent(s.variancePercent)}%`}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600">{s.remainingDays} วัน</td>
                    <td className="px-3 py-2.5 text-center text-slate-600">
                      {s.totalLaborDays} คน-วัน ({s.workDaysCount} วันทำงาน)
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
