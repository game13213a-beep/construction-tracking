import React, { useState } from 'react';
import {
  Camera,
  ClipboardCheck,
  CloudRain,
  FileText,
  Plus,
  Printer,
  Trash2,
  TrendingUp,
  Upload,
  Wrench,
} from 'lucide-react';
import type { ProjectData, WeatherType, WeeklyReport } from '../types';
import { buildEmptyDailyLogs } from '../data/defaultProject';
import { calculateInstallmentProgress, calculateWeekSummaries } from '../utils/calculations';
import {
  addDays,
  compressImageFile,
  formatCurrency,
  formatPercent,
  formatShortDay,
  formatThaiDate,
  toThaiDigits,
} from '../utils/thaiDate';
import { OfficialMemoShell } from './OfficialMemoShell';

interface WeeklyTrackingViewProps {
  project: ProjectData;
  onChange: (updated: ProjectData) => void;
}

type SubTab = 'daily' | 'photos' | 'progress' | 'memo';

const WEATHER_LABELS: Record<WeatherType, string> = {
  clear: 'แจ่มใส',
  light_rain: 'ฝนตกเล็กน้อย',
  moderate_rain: 'ฝนตกปานกลาง',
  heavy_rain: 'ฝนตกหนัก',
};

export const WeeklyTrackingView: React.FC<WeeklyTrackingViewProps> = ({ project, onChange }) => {
  const [selectedWeekId, setSelectedWeekId] = useState<string>(
    project.weeks[project.weeks.length - 1]?.id || ''
  );
  const [subTab, setSubTab] = useState<SubTab>('daily');
  const [boqCatFilter, setBoqCatFilter] = useState<string>('ALL');
  const [useThaiDigits, setUseThaiDigits] = useState<boolean>(true);
  const [docNo, setDocNo] = useState<string>('-');
  const [departmentName, setDepartmentName] = useState<string>('กองช่าง');

  const summaries = calculateWeekSummaries(project);
  const currentWeekIdx = Math.max(
    0,
    project.weeks.findIndex((w) => w.id === selectedWeekId)
  );
  const week = project.weeks[currentWeekIdx];
  const summary = summaries[currentWeekIdx];

  const updateWeek = (updatedWeek: WeeklyReport) => {
    const nextWeeks = [...project.weeks];
    nextWeeks[currentWeekIdx] = updatedWeek;
    onChange({ ...project, weeks: nextWeeks });
  };

  const addNewWeek = () => {
    const last = project.weeks[project.weeks.length - 1];
    const nextWeekNo = last ? last.weekNo + 1 : 1;
    const nextReportNo = last ? last.reportNo + 1 : 1;
    const nextStart = last ? addDays(last.endDate, 1) : project.startDate;
    const nextEnd = addDays(nextStart, 6);
    const nextReportDate = addDays(nextEnd, 2);
    const year = parseInt(nextStart.slice(0, 4), 10) + 543;

    const newWeek: WeeklyReport = {
      id: `week-${Date.now()}`,
      reportNo: nextReportNo,
      weekNo: nextWeekNo,
      buddhistYear: isNaN(year) ? 2569 : year,
      reportDate: nextReportDate,
      startDate: nextStart,
      endDate: nextEnd,
      plannedPercent: Math.min(100, (last?.plannedPercent || 0) + 15),
      dailyLogs: buildEmptyDailyLogs(nextStart, nextEnd),
      machinery: [
        { id: `m-${Date.now()}`, name: 'รถแบคโฮ / เครื่องจักรหลัก', dailyCounts: [0, 0, 0, 0, 0, 0, 0] },
      ],
      photos: [],
      boqWeeklyProgress: {},
      hasIssues: false,
      issuesText: '',
      disbursedAmount: last?.disbursedAmount || 0,
      inspectedInstallments: last?.inspectedInstallments || 0,
    };

    onChange({ ...project, weeks: [...project.weeks, newWeek] });
    setSelectedWeekId(newWeek.id);
  };

  const deleteCurrentWeek = () => {
    if (project.weeks.length <= 1 || !week) return;
    const nextWeeks = project.weeks.filter((w) => w.id !== week.id);
    onChange({ ...project, weeks: nextWeeks });
    setSelectedWeekId(nextWeeks[nextWeeks.length - 1].id);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!week || !e.target.files) return;
    const files = Array.from(e.target.files);
    const newPhotos = await Promise.all(
      files.map(async (f, idx) => ({
        id: `photo-${Date.now()}-${idx}`,
        dataUrl: await compressImageFile(f),
        caption: f.name.replace(/\.[^/.]+$/, ''),
        date: week.endDate,
      }))
    );
    updateWeek({ ...week, photos: [...week.photos, ...newPhotos] });
    e.target.value = '';
  };

  if (!week || !summary) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-slate-600">ยังไม่มีข้อมูลสัปดาห์</p>
        <button
          onClick={addNewWeek}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> เพิ่มสัปดาห์ที่ 1
        </button>
      </div>
    );
  }

  const chair = project.committee.find((c) => c.role === 'ประธานกรรมการฯ') || project.committee[0];
  const leadSupervisor = project.supervisors[0];
  const isBehind = summary.variancePercent < -0.01;
  const n = (v: string | number) => toThaiDigits(v, useThaiDigits);
  const weekInstallments = calculateInstallmentProgress(project, week.id);
  const matchedPlanPeriod =
    project.contractorPlan?.find(
      (p) => week.endDate >= p.startDate && week.endDate <= p.endDate
    ) || project.contractorPlan?.[currentWeekIdx];

  return (
    <div className="space-y-5">
      {/* Week Selector Strip */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-bold uppercase tracking-wider text-slate-500">
            เลือกสัปดาห์:
          </span>
          {project.weeks.map((w, idx) => {
            const active = w.id === week.id;
            const s = summaries[idx];
            return (
              <button
                key={w.id}
                onClick={() => setSelectedWeekId(w.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                สัปดาห์ที่ {w.weekNo}
                <span className={`ml-1.5 text-[11px] ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                  ({s ? s.cumActualPercent.toFixed(0) : 0}%)
                </span>
              </button>
            );
          })}
          <button
            onClick={addNewWeek}
            className="inline-flex items-center gap-1 rounded-xl border border-dashed border-blue-400 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <Plus className="h-3.5 w-3.5" /> เพิ่มสัปดาห์ใหม่
          </button>
        </div>

        {project.weeks.length > 1 && (
          <button
            onClick={deleteCurrentWeek}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> ลบสัปดาห์นี้
          </button>
        )}
      </div>

      {/* Week Metadata Bar */}
      <div className="no-print grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-5">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">ครั้งที่ / สัปดาห์ที่</label>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              value={week.reportNo}
              onChange={(e) => updateWeek({ ...week, reportNo: Number(e.target.value) || 1 })}
              className="w-1/2 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
              title="ครั้งที่"
            />
            <input
              type="number"
              min={1}
              value={week.weekNo}
              onChange={(e) => updateWeek({ ...week, weekNo: Number(e.target.value) || 1 })}
              className="w-1/2 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
              title="สัปดาห์ที่"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
            ตั้งแต่วันที่ ({formatThaiDate(week.startDate)})
          </label>
          <input
            type="date"
            value={week.startDate}
            onChange={(e) => {
              const newStart = e.target.value;
              const newEnd = addDays(newStart, 6);
              const updatedLogs = week.dailyLogs.map((log, i) => ({
                ...log,
                date: addDays(newStart, i),
              }));
              updateWeek({ ...week, startDate: newStart, endDate: newEnd, dailyLogs: updatedLogs });
            }}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
            ถึงวันที่ ({formatThaiDate(week.endDate)})
          </label>
          <input
            type="date"
            value={week.endDate}
            onChange={(e) => updateWeek({ ...week, endDate: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
            วันที่ทำรายงาน ({formatThaiDate(week.reportDate)})
          </label>
          <input
            type="date"
            value={week.reportDate}
            onChange={(e) => updateWeek({ ...week, reportDate: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
            แผนงานถึงปัจจุบัน (%)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            step={0.5}
            value={week.plannedPercent}
            onChange={(e) => updateWeek({ ...week, plannedPercent: Number(e.target.value) || 0 })}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold text-blue-700"
          />
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="no-print flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'daily', label: '1. บันทึกการปฏิบัติงานรายวัน', icon: ClipboardCheck },
          { id: 'photos', label: `2. ภาพถ่าย (${week.photos.length})`, icon: Camera },
          { id: 'progress', label: `3. ผลการดำเนินงาน (${formatPercent(summary.cumActualPercent)}%)`, icon: TrendingUp },
          { id: 'memo', label: '4. บันทึกข้อความรายงานประจำสัปดาห์ (พิมพ์ A4)', icon: FileText },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as SubTab)}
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

      {/* SUBTAB 1: DAILY LOG + LABOR + WEATHER + MACHINERY */}
      {subTab === 'daily' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 font-heading text-base font-bold text-slate-900">
              บันทึกการปฏิบัติงานของผู้รับจ้างรายวัน (ข้อ 178 ระเบียบพัสดุฯ)
            </h3>
            <div className="space-y-3">
              {week.dailyLogs.map((log, idx) => (
                <div
                  key={log.date + idx}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="rounded-lg bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-800">
                        {formatThaiDate(log.date)}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <input
                          type="radio"
                          checked={!log.hasWork}
                          onChange={() => {
                            const next = [...week.dailyLogs];
                            next[idx] = { ...log, hasWork: false };
                            updateWeek({ ...week, dailyLogs: next });
                          }}
                        />
                        ไม่มีการทำงาน
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <input
                          type="radio"
                          checked={log.hasWork}
                          onChange={() => {
                            const next = [...week.dailyLogs];
                            next[idx] = { ...log, hasWork: true };
                            updateWeek({ ...week, dailyLogs: next });
                          }}
                        />
                        ผู้รับจ้างทำงาน
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <CloudRain className="h-3.5 w-3.5 text-slate-400" />
                      <select
                        value={log.weather}
                        onChange={(e) => {
                          const next = [...week.dailyLogs];
                          next[idx] = { ...log, weather: e.target.value as WeatherType };
                          updateWeek({ ...week, dailyLogs: next });
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        {Object.entries(WEATHER_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                      {log.weather !== 'clear' && (
                        <input
                          type="text"
                          placeholder="เวลาฝนตก เช่น 14.00-15.30 น."
                          value={log.rainTime}
                          onChange={(e) => {
                            const next = [...week.dailyLogs];
                            next[idx] = { ...log, rainTime: e.target.value };
                            updateWeek({ ...week, dailyLogs: next });
                          }}
                          className="w-40 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                        />
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-12">
                    <div className="md:col-span-6">
                      <input
                        type="text"
                        placeholder="รายละเอียดขั้นตอนการปฏิบัติงานและวัสดุที่ใช้..."
                        value={log.details}
                        onChange={(e) => {
                          const next = [...week.dailyLogs];
                          next[idx] = { ...log, details: e.target.value, hasWork: e.target.value.trim() ? true : log.hasWork };
                          updateWeek({ ...week, dailyLogs: next });
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <input
                        type="text"
                        placeholder="หมายเหตุ / สาเหตุหยุดงาน"
                        value={log.note}
                        onChange={(e) => {
                          const next = [...week.dailyLogs];
                          next[idx] = { ...log, note: e.target.value };
                          updateWeek({ ...week, dailyLogs: next });
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div className="flex items-center gap-2 md:col-span-3">
                      <div className="flex-1">
                        <input
                          type="number"
                          min={0}
                          value={log.foremanCount}
                          onChange={(e) => {
                            const next = [...week.dailyLogs];
                            next[idx] = { ...log, foremanCount: Number(e.target.value) || 0 };
                            updateWeek({ ...week, dailyLogs: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-sm"
                          title="หัวหน้าคนงาน/ช่าง"
                        />
                        <span className="block text-center text-[10px] text-slate-500">ช่าง/หัวหน้า</span>
                      </div>
                      <div className="flex-1">
                        <input
                          type="number"
                          min={0}
                          value={log.workerCount}
                          onChange={(e) => {
                            const next = [...week.dailyLogs];
                            next[idx] = { ...log, workerCount: Number(e.target.value) || 0 };
                            updateWeek({ ...week, dailyLogs: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-sm"
                          title="กรรมกร"
                        />
                        <span className="block text-center text-[10px] text-slate-500">กรรมกร</span>
                      </div>
                      <div className="w-12 text-center">
                        <div className="rounded-lg bg-slate-200 py-1.5 text-sm font-bold text-slate-800">
                          {log.foremanCount + log.workerCount}
                        </div>
                        <span className="block text-[10px] text-slate-500">รวม</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Machinery & Equipment Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wrench className="h-5 w-5 text-blue-600" />
                <h3 className="font-heading text-base font-bold text-slate-900">
                  บัญชีแสดงจำนวนเครื่องจักร เครื่องมือ วัสดุและอุปกรณ์
                </h3>
              </div>
              <button
                onClick={() =>
                  updateWeek({
                    ...week,
                    machinery: [
                      ...week.machinery,
                      {
                        id: `m-${Date.now()}`,
                        name: '',
                        dailyCounts: week.dailyLogs.map(() => 0),
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <Plus className="h-3.5 w-3.5" /> เพิ่มรายการเครื่องจักร
              </button>
            </div>
            {/* Category Filter Pills for BOQ Progress */}
            {Array.from(new Set(summary.boqRows.map((r) => r.category))).length > 1 && (
              <div className="mb-3 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-500">กรองหมวดหมู่:</span>
                <button
                  type="button"
                  onClick={() => setBoqCatFilter('ALL')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    boqCatFilter === 'ALL'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  ทั้งหมด ({summary.boqRows.length})
                </button>
                {Array.from(new Set(summary.boqRows.map((r) => r.category))).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setBoqCatFilter(boqCatFilter === cat ? 'ALL' : cat)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      boqCatFilter === cat
                        ? 'bg-blue-600 text-white'
                        : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                    }`}
                  >
                    {cat} ({summary.boqRows.filter((r) => r.category === cat).length})
                  </button>
                ))}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-3 py-2">รายการเครื่องจักร / อุปกรณ์</th>
                    {week.dailyLogs.map((d) => (
                      <th key={d.date} className="w-16 px-2 py-2 text-center">
                        {formatShortDay(d.date)}
                      </th>
                    ))}
                    <th className="w-10 px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {week.machinery.map((row, rIdx) => (
                    <tr key={row.id}>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          placeholder="เช่น รถแบคโฮ, เครื่องตบดิน..."
                          value={row.name}
                          onChange={(e) => {
                            const next = [...week.machinery];
                            next[rIdx] = { ...row, name: e.target.value };
                            updateWeek({ ...week, machinery: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                        />
                      </td>
                      {week.dailyLogs.map((_, dIdx) => (
                        <td key={dIdx} className="px-1.5 py-2">
                          <input
                            type="number"
                            min={0}
                            value={row.dailyCounts[dIdx] || 0}
                            onChange={(e) => {
                              const next = [...week.machinery];
                              const counts = [...row.dailyCounts];
                              counts[dIdx] = Number(e.target.value) || 0;
                              next[rIdx] = { ...row, dailyCounts: counts };
                              updateWeek({ ...week, machinery: next });
                            }}
                            className="w-full rounded-lg border border-slate-300 px-1 py-1 text-center text-sm"
                          />
                        </td>
                      ))}
                      <td className="px-2 py-2 text-center">
                        <button
                          onClick={() =>
                            updateWeek({
                              ...week,
                              machinery: week.machinery.filter((m) => m.id !== row.id),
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

      {/* SUBTAB 2: SITE PHOTOS */}
      {subTab === 'photos' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-heading text-base font-bold text-slate-900">
                ภาพถ่ายสภาพการปฏิบัติงานของผู้รับจ้าง (สัปดาห์ที่ {week.weekNo})
              </h3>
              <p className="text-xs text-slate-500">
                ตามหนังสือกระทรวงมหาดไทย ที่ มท 0808.2/ว 0523 ต้องแนบภาพถ่ายประกอบทุกสัปดาห์
              </p>
            </div>
            <div className="flex gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
                <Upload className="h-4 w-4" />
                อัปโหลดภาพถ่ายหน้างาน
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              {week.photos.length > 0 && (
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-4 w-4" /> พิมพ์ชุดภาพถ่าย
                </button>
              )}
            </div>
          </div>

          {week.photos.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-slate-200 py-16 text-center">
              <Camera className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-500">
                ยังไม่มีภาพถ่ายในสัปดาห์นี้ — กดปุ่ม "อัปโหลดภาพถ่ายหน้างาน" ด้านบน
              </p>
            </div>
          ) : (
            <div className="print-page grid grid-cols-1 gap-5 sm:grid-cols-2">
              {week.photos.map((photo, idx) => (
                <div
                  key={photo.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                >
                  <div className="relative aspect-video bg-slate-200">
                    <img
                      src={photo.dataUrl}
                      alt={photo.caption}
                      className="h-full w-full object-cover"
                    />
                    <button
                      onClick={() =>
                        updateWeek({
                          ...week,
                          photos: week.photos.filter((p) => p.id !== photo.id),
                        })
                      }
                      className="no-print absolute top-2 right-2 rounded-lg bg-black/60 p-1.5 text-white hover:bg-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="space-y-2 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-500">ภาพที่ {idx + 1}</span>
                      <input
                        type="date"
                        value={photo.date}
                        onChange={(e) => {
                          const next = [...week.photos];
                          next[idx] = { ...photo, date: e.target.value };
                          updateWeek({ ...week, photos: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="คำอธิบายภาพถ่าย..."
                      value={photo.caption}
                      onChange={(e) => {
                        const next = [...week.photos];
                        next[idx] = { ...photo, caption: e.target.value };
                        updateWeek({ ...week, photos: next });
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: WEEKLY BOQ PROGRESS */}
      {subTab === 'progress' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-heading text-base font-bold text-slate-900">
                  ผลการดำเนินงานในสัปดาห์ที่ {week.weekNo} (คำนวณตามสัดส่วน BOQ อัตโนมัติ)
                </h3>
                <p className="text-xs text-slate-500">
                  กรอก "% ของแต่ละรายการที่ทำได้ในสัปดาห์นี้" ระบบจะคำนวณสะสมและ % ผลงานรวมของโครงการให้ทันที
                </p>
              </div>
              <div className="rounded-xl bg-blue-50 px-4 py-2 text-right">
                <div className="text-[11px] font-semibold text-blue-600">ผลงานรวมสะสมถึงสัปดาห์นี้</div>
                <div className="font-heading text-xl font-bold text-blue-900">
                  {formatPercent(summary.cumActualPercent)}%
                </div>
              </div>
            </div>

            {/* Live Installment Completion Status Bar */}
            <div className="mb-4 flex flex-wrap gap-2">
              {weekInstallments.map((inst) => (
                <div
                  key={inst.installmentNo}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    inst.workStatus === 'ไม่ผ่าน/ให้แก้ไข'
                      ? 'border-rose-300 bg-rose-50 text-rose-800'
                      : inst.readyToDeliver
                      ? 'border-emerald-400 bg-emerald-600 text-white shadow-xs'
                      : inst.workStatus === 'ตรวจรับแล้ว'
                      ? 'border-teal-300 bg-teal-50 text-teal-800'
                      : inst.workStatus === 'ส่งมอบแล้ว'
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                      : inst.progressPercent > 0
                      ? 'border-blue-200 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <span>งวดที่ {inst.installmentNo}</span>
                  <span>
                    {inst.workStatus === 'ไม่ผ่าน/ให้แก้ไข'
                      ? `• ไม่ผ่าน (ครั้งที่ ${inst.submissionNo}) รอส่งใหม่`
                      : inst.readyToDeliver
                      ? `• พร้อมส่งงาน (ครั้งที่ ${inst.submissionNo}) ✓`
                      : inst.workStatus === 'ตรวจรับแล้ว'
                      ? `• ตรวจรับแล้ว (ครั้งที่ ${inst.submissionNo}) ✓`
                      : inst.workStatus === 'ส่งมอบแล้ว'
                      ? `• ส่งมอบแล้ว (ครั้งที่ ${inst.submissionNo})`
                      : `${formatPercent(inst.progressPercent)}% (${inst.completedItemsCount}/${inst.totalItemsCount} รายการ)`}
                  </span>
                </div>
              ))}
            </div>

            {/* Category Filter Pills for BOQ Progress */}
            {Array.from(new Set(summary.boqRows.map((r) => r.category))).length > 1 && (
              <div className="mb-3 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-500">กรองหมวดหมู่:</span>
                <button
                  type="button"
                  onClick={() => setBoqCatFilter('ALL')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    boqCatFilter === 'ALL'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  ทั้งหมด ({summary.boqRows.length})
                </button>
                {Array.from(new Set(summary.boqRows.map((r) => r.category))).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setBoqCatFilter(boqCatFilter === cat ? 'ALL' : cat)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      boqCatFilter === cat
                        ? 'bg-blue-600 text-white'
                        : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                    }`}
                  >
                    {cat} ({summary.boqRows.filter((r) => r.category === cat).length})
                  </button>
                ))}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="w-10 px-3 py-2.5">ที่</th>
                    <th className="w-20 px-2 py-2.5 text-center">งวดที่</th>
                    <th className="px-3 py-2.5">งานที่ดำเนินการ</th>
                    <th className="px-2 py-2.5 text-right">สัดส่วน (%)</th>
                    <th className="px-2 py-2.5 text-right">สะสมก่อน (%)</th>
                    <th className="w-28 px-2 py-2.5 text-center bg-slate-100 text-slate-700">
                      แผนสัปดาห์นี้
                    </th>
                    <th className="w-40 px-2 py-2.5 text-center bg-blue-50/70 text-blue-800">
                      ผลงานจริงสัปดาห์นี้
                    </th>
                    <th className="px-2 py-2.5 text-right">สะสมรวม (%)</th>
                    <th className="px-2 py-2.5 text-right">ผลงานรวม (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.boqRows.map((row, idx) => {
                    if (boqCatFilter !== 'ALL' && row.category !== boqCatFilter) return null;
                    const boqMeta = project.boqItems.find((b) => b.id === row.id);
                    const hasQty = boqMeta?.quantity !== undefined && boqMeta.quantity > 0;
                    const unitLabel = hasQty ? boqMeta!.unit || 'หน่วย' : '%';
                    const plannedVal = matchedPlanPeriod?.boqPlanMatrix?.[row.id] ?? 0;
                    const pctVal = week.boqWeeklyProgress[row.id] ?? 0;
                    const actualQtyVal = hasQty
                      ? Math.round(((pctVal / 100) * boqMeta!.quantity!) * 100) / 100
                      : pctVal;

                    return (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2.5 text-slate-500">{idx + 1}</td>
                      <td className="px-2 py-2.5 text-center">
                        <span className="inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700">
                          งวด {row.installmentNo}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-800">
                        <div>{row.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">
                            {row.category}
                          </span>
                          {hasQty && (
                            <span className="text-slate-400">
                              ปริมาณรวม {boqMeta!.quantity!.toLocaleString('th-TH')} {unitLabel}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right text-slate-600">
                        {formatPercent(row.weightPercent)}%
                      </td>
                      <td className="px-2 py-2.5 text-right text-slate-500">
                        {formatPercent(row.prevItemPercent)}%
                      </td>
                      <td className="bg-slate-50 px-2 py-2 text-center text-xs font-semibold text-slate-700">
                        {plannedVal > 0 ? (
                          <div className="flex flex-col items-center gap-1">
                            <span>
                              {plannedVal.toLocaleString('th-TH')} {unitLabel}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const newPct = hasQty
                                  ? Math.round(((plannedVal / boqMeta!.quantity!) * 100) * 100) / 100
                                  : plannedVal;
                                updateWeek({
                                  ...week,
                                  boqWeeklyProgress: {
                                    ...week.boqWeeklyProgress,
                                    [row.id]: newPct,
                                  },
                                });
                              }}
                              className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-blue-600 hover:text-white"
                            >
                              ทำตามแผน
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="bg-blue-50/30 px-2 py-2">
                        {hasQty ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={actualQtyVal}
                                onChange={(e) => {
                                  const q = Math.max(0, Number(e.target.value) || 0);
                                  const newPct =
                                    Math.round(((q / boqMeta!.quantity!) * 100) * 100) / 100;
                                  updateWeek({
                                    ...week,
                                    boqWeeklyProgress: {
                                      ...week.boqWeeklyProgress,
                                      [row.id]: newPct,
                                    },
                                  });
                                }}
                                className="w-full rounded-lg border border-blue-300 bg-white px-2 py-1 text-center font-semibold text-blue-800"
                              />
                              <span className="shrink-0 text-[11px] text-slate-500">{unitLabel}</span>
                            </div>
                            <div className="text-center text-[10px] text-blue-600">
                              = {formatPercent(pctVal)}%
                            </div>
                          </div>
                        ) : (
                          <input
                            type="number"
                            min={0}
                            max={Math.max(0, 100 - row.prevItemPercent)}
                            step={1}
                            value={pctVal}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              updateWeek({
                                ...week,
                                boqWeeklyProgress: {
                                  ...week.boqWeeklyProgress,
                                  [row.id]: val,
                                },
                              });
                            }}
                            className="w-full rounded-lg border border-blue-300 bg-white px-2 py-1 text-center font-semibold text-blue-800"
                          />
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-right font-semibold text-slate-800">
                        {formatPercent(row.cumItemPercent)}%
                      </td>
                      <td className="px-2 py-2.5 text-right font-bold text-blue-700">
                        {formatPercent(row.cumProjectPercent)}%
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold">
                    <td colSpan={3} className="px-3 py-2.5 text-right">
                      รวมทั้งหมด
                    </td>
                    <td className="px-2 py-2.5 text-right">100.00%</td>
                    <td className="px-2 py-2.5 text-right text-slate-600">
                      {formatPercent(summary.prevActualPercent)}%
                    </td>
                    <td className="px-2 py-2.5 text-center text-slate-600">
                      {matchedPlanPeriod ? `${formatPercent(matchedPlanPeriod.periodPlanPercent)}%` : '-'}
                    </td>
                    <td className="px-2 py-2.5 text-center text-blue-700">
                      +{formatPercent(summary.thisWeekActualPercent)}%
                    </td>
                    <td className="px-2 py-2.5 text-right text-slate-500">—</td>
                    <td className="px-2 py-2.5 text-right text-blue-800">
                      {formatPercent(summary.cumActualPercent)}%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Weekly Issues */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="flex items-center gap-4">
                <span className="text-sm font-bold text-slate-800">ปัญหา - อุปสรรคประจำสัปดาห์:</span>
                <label className="inline-flex items-center gap-1.5 text-sm">
                  <input
                    type="radio"
                    checked={!week.hasIssues}
                    onChange={() => updateWeek({ ...week, hasIssues: false })}
                  />
                  ไม่มี
                </label>
                <label className="inline-flex items-center gap-1.5 text-sm">
                  <input
                    type="radio"
                    checked={week.hasIssues}
                    onChange={() => updateWeek({ ...week, hasIssues: true })}
                  />
                  มี ดังนี้
                </label>
              </div>
              {week.hasIssues && (
                <textarea
                  rows={3}
                  value={week.issuesText}
                  onChange={(e) => updateWeek({ ...week, issuesText: e.target.value })}
                  placeholder="ระบุปัญหา อุปสรรค และแนวทางการแก้ไขในสัปดาห์นี้..."
                  className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 4: PRINTABLE OFFICIAL WEEKLY MEMO */}
      {subTab === 'memo' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">หน่วยงานเจ้าของเรื่อง</label>
                <input
                  type="text"
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  placeholder="เช่น กองช่าง"
                  className="w-40 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">เลขที่หนังสือ (ที่)</label>
                <input
                  type="text"
                  value={docNo}
                  onChange={(e) => setDocNo(e.target.value)}
                  placeholder="-"
                  className="w-36 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={useThaiDigits}
                  onChange={(e) => setUseThaiDigits(e.target.checked)}
                />
                ใช้ตัวเลขไทย (๐๑๒๓) ตามระเบียบงานสารบรรณ
              </label>
            </div>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" /> พิมพ์ / บันทึกเป็น PDF (A4)
            </button>
          </div>

          <OfficialMemoShell
            organizationLine={`${departmentName ? departmentName + ' ' : ''}${project.organizationName} ${project.organizationLocation}`}
            docNo={docNo}
            dateText={formatThaiDate(week.reportDate)}
            subject="รายงานผลการก่อสร้างประจำสัปดาห์"
            recipient={`ประธานกรรมการตรวจรับพัสดุ (${chair?.name || '-'})`}
            useThaiDigits={useThaiDigits}
            supervisor={leadSupervisor}
            committee={project.committee}
            closingPhrase="จึงเรียนมาเพื่อโปรดทราบ"
          >
            <p className="official-indent">
              รายงานครั้งที่ <span className="font-bold">{n(week.reportNo)}</span> สัปดาห์ที่{' '}
              <span className="font-bold">
                {n(`${week.weekNo}/${week.buddhistYear}`)}
              </span>{' '}
              ระหว่างวันที่ <span className="font-bold">{n(formatThaiDate(week.startDate))}</span> ถึงวันที่{' '}
              <span className="font-bold">{n(formatThaiDate(week.endDate))}</span>
            </p>
            <p className="official-indent">
              งานก่อสร้าง <span className="font-bold">{n(project.projectName)}</span> สถานที่{' '}
              {n(project.location)} ปริมาณงาน {n(project.workScope)} ตามสัญญาจ้างเลขที่{' '}
              <span className="font-bold">{n(project.contractNo)}</span> ลงวันที่{' '}
              {n(formatThaiDate(project.contractDate))} วันเริ่มสัญญา {n(formatThaiDate(project.startDate))}{' '}
              วันสิ้นสุดสัญญา {n(formatThaiDate(project.extendedEndDate || project.endDate))} ค่างาน{' '}
              <span className="font-bold">{n(formatCurrency(project.contractAmount))} บาท</span> ผู้รับจ้าง{' '}
              {n(project.contractorName)}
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

            {/* Official Performance & Budget Table (matching รายงาน 1 in Excel) */}
            <div className="pt-2">
              <table className="w-full border-collapse border border-black text-center text-[14.5px] leading-snug">
                <thead>
                  <tr>
                    <th colSpan={3} className="border border-black py-1 font-bold">
                      การปฏิบัติงาน
                    </th>
                    <th colSpan={5} className="border border-black py-1 font-bold">
                      เงินงบประมาณและการเบิกจ่าย
                    </th>
                  </tr>
                  <tr>
                    <th rowSpan={2} className="border border-black px-1.5 py-1 font-bold">
                      % ผลงาน<br />ปัจจุบัน
                    </th>
                    <th rowSpan={2} className="border border-black px-1.5 py-1 font-bold">
                      เร็ว/ช้า
                    </th>
                    <th rowSpan={2} className="border border-black px-1.5 py-1 font-bold">
                      ระยะเวลา<br />ก่อสร้างคงเหลือ
                    </th>
                    <th colSpan={2} className="border border-black px-1.5 py-1 font-bold">
                      จำนวนงวดงาน
                    </th>
                    <th rowSpan={2} className="border border-black px-1.5 py-1 font-bold">
                      ปีงบประมาณ
                    </th>
                    <th rowSpan={2} className="border border-black px-1.5 py-1 font-bold">
                      จำนวน<br />(บาท)
                    </th>
                    <th rowSpan={2} className="border border-black px-1.5 py-1 font-bold">
                      เบิกจ่ายแล้ว<br />(บาท)
                    </th>
                  </tr>
                  <tr>
                    <th className="border border-black px-1 py-0.5 font-bold">ทั้งหมด</th>
                    <th className="border border-black px-1 py-0.5 font-bold">ตรวจรับแล้ว</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-black py-2 font-bold">
                      {n(formatPercent(summary.cumActualPercent))}
                    </td>
                    <td className="border border-black py-2">
                      {isBehind
                        ? `ช้า (${n(formatPercent(Math.abs(summary.variancePercent)))}%)`
                        : `เร็ว (+${n(formatPercent(summary.variancePercent))}%)`}
                    </td>
                    <td className="border border-black py-2">
                      {n(summary.remainingDays)} วัน
                      <div className="text-[13px]">({n(formatPercent(summary.remainingPercent))}%)</div>
                    </td>
                    <td className="border border-black py-2">{n(project.installmentsCount)}</td>
                    <td className="border border-black py-2">
                      {week.inspectedInstallments > 0 ? n(week.inspectedInstallments) : '-'}
                    </td>
                    <td className="border border-black py-2">{n(project.monthlyReport.fiscalYear || '-')}</td>
                    <td className="border border-black px-1.5 py-2 text-right">
                      {n(formatCurrency(project.contractAmount))}
                    </td>
                    <td className="border border-black px-1.5 py-2 text-right">
                      {n(formatCurrency(week.disbursedAmount))}
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={6} className="border border-black px-2 py-1 text-right font-bold">
                      รวม
                    </td>
                    <td className="border border-black px-1.5 py-1 text-right font-bold">
                      {n(formatCurrency(project.contractAmount))}
                    </td>
                    <td className="border border-black px-1.5 py-1 text-right font-bold">
                      {n(formatCurrency(week.disbursedAmount))}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </OfficialMemoShell>
        </div>
      )}
    </div>
  );
};
