import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BoqItem, InstallmentRecord } from '../types';
import {
  autoAssignBoqToInstallments,
  parseInstallmentLines,
  parseInstallmentsFromPdfFile,
  type ParsedInstallmentCandidate,
} from '../utils/installmentPdfParser';
import { formatCurrency } from '../utils/thaiDate';

interface InstallmentPdfImportModalProps {
  open: boolean;
  contractAmount: number;
  startDate: string;
  boqItems: BoqItem[];
  onClose: () => void;
  onImport: (
    records: InstallmentRecord[],
    mode: 'replace' | 'append',
    boqInstallmentMap?: Record<string, number>
  ) => void;
}

export const InstallmentPdfImportModal: React.FC<InstallmentPdfImportModalProps> = ({
  open,
  contractAmount,
  startDate,
  boqItems,
  onClose,
  onImport,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [pageCount, setPageCount] = useState(0);
  const [isScanned, setIsScanned] = useState(false);
  const [rawLines, setRawLines] = useState<string[]>([]);
  const [showRaw, setShowRaw] = useState(false);
  const [candidates, setCandidates] = useState<ParsedInstallmentCandidate[]>([]);
  const [autoSplitBoq, setAutoSplitBoq] = useState(true);
  const [pasteMode, setPasteMode] = useState(false);
  const [pastedText, setPastedText] = useState('');

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError(null);
    setFileName(file.name);
    setIsScanned(false);
    setPasteMode(false);

    try {
      const result = await parseInstallmentsFromPdfFile(file, contractAmount, startDate);
      setPageCount(result.pageCount);
      setRawLines(result.rawLines);
      setCandidates(result.candidates);
      setIsScanned(result.isScannedLikely);
    } catch (err) {
      setError(
        `ไม่สามารถอ่านไฟล์ PDF ได้: ${err instanceof Error ? err.message : 'ไฟล์อาจเสียหายหรือมีการป้องกัน'}`
      );
      setCandidates([]);
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const handleParsePasted = () => {
    const lines = pastedText
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text) => ({ text, page: 1 }));
    const parsed = parseInstallmentLines(lines, contractAmount, startDate);
    setCandidates(parsed);
    setRawLines(lines.map((l) => l.text));
    setFileName('ข้อความเงื่อนไขงวดงานที่วาง');
    setPageCount(1);
    setPasteMode(false);
  };

  const selectedItems = candidates.filter((c) => c.selected);
  const totalSelected = selectedItems.reduce((s, c) => s + (Number(c.amount) || 0), 0);

  const boqPreviewAssignments =
    autoSplitBoq && selectedItems.length > 0 && boqItems.length > 0
      ? autoAssignBoqToInstallments(boqItems, selectedItems)
      : [];

  const handleConfirm = (mode: 'replace' | 'append') => {
    const records: InstallmentRecord[] = selectedItems.map((c, idx) => ({
      id: `inst-pdf-${c.installmentNo}-${Date.now()}-${idx}`,
      installmentNo: c.installmentNo,
      amount: c.amount,
      completedDate: c.completedDate,
      inspectedDate: '',
      status: 'รอส่งมอบ',
      note: c.note,
    }));

    let boqMap: Record<string, number> | undefined;
    if (autoSplitBoq && boqPreviewAssignments.length > 0) {
      boqMap = {};
      for (const a of boqPreviewAssignments) {
        boqMap[a.boqId] = a.installmentNo;
      }
    }

    onImport(records, mode, boqMap);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-heading text-base font-bold text-slate-900">
                นำเข้างวดงานและเงื่อนไขการจ่ายเงินจากไฟล์ PDF อัตโนมัติ
              </h3>
              <p className="text-xs text-slate-500">
                รองรับไฟล์สัญญาจ้าง ตารางแบ่งงวดงาน และเอกสารแนบท้ายสัญญา (อ่าน งวดที่, จำนวนเงิน, % และเงื่อนไข)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700">
              <Upload className="h-4 w-4" />
              เลือกไฟล์ PDF งวดงาน / สัญญาจ้าง
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <button
              onClick={() => setPasteMode(!pasteMode)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileText className="h-4 w-4" />
              {pasteMode ? 'ซ่อนช่องวางข้อความ' : 'หรือวางข้อความงวดงานจากสัญญา'}
            </button>

            {fileName && !loading && (
              <span className="text-xs text-slate-500">
                ไฟล์ล่าสุด: <span className="font-semibold text-slate-700">{fileName}</span> ({pageCount} หน้า)
              </span>
            )}
          </div>

          {pasteMode && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <label className="block text-xs font-semibold text-slate-700">
                วางข้อความแบ่งงวดงานจากสัญญาจ้าง (เช่น "งวดที่ 1 เป็นจำนวนเงิน 500,000.00 บาท เมื่อผู้รับจ้าง...")
              </label>
              <textarea
                rows={5}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={'งวดที่ 1 เป็นจำนวนเงิน 500,000.00 บาท ภายใน 30 วัน เมื่อทำงานเตรียมพื้นที่แล้วเสร็จ\nงวดที่ 2 เป็นจำนวนเงิน 1,000,000.00 บาท ภายใน 60 วัน เมื่อวางท่อแล้วเสร็จ'}
                className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"
              />
              <button
                onClick={handleParsePasted}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                อ่านงวดงานอัตโนมัติ
              </button>
            </div>
          )}

          {loading && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 py-12">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                กำลังอ่านไฟล์ PDF และแยกข้อมูลงวดงาน...
              </p>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {!loading && isScanned && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold">ไฟล์ PDF นี้อาจเป็นไฟล์สแกนภาพ (ไม่มีข้อความที่เลือกคัดลอกได้)</p>
                <p className="mt-0.5 text-xs text-amber-800">
                  สามารถใช้ไฟล์ต้นฉบับที่แปลงจาก Word/Excel หรือคัดลอกข้อความมาวางที่ปุ่ม "วางข้อความงวดงานจากสัญญา" ด้านบนได้เลยครับ
                </p>
              </div>
            </div>
          )}

          {!loading && candidates.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    ตรวจพบ {candidates.length} งวดงาน (เลือก {selectedItems.length} งวด • รวม{' '}
                    {formatCurrency(totalSelected)} บาท)
                  </span>
                </div>
                {contractAmount > 0 && Math.abs(totalSelected - contractAmount) > 0.01 && (
                  <span className="text-xs font-semibold text-amber-700">
                    ค่างานตามสัญญา: {formatCurrency(contractAmount)} บาท
                  </span>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr className="border-b border-slate-200">
                      <th className="w-10 px-3 py-2 text-center">เลือก</th>
                      <th className="w-20 px-2 py-2 text-center">งวดที่</th>
                      <th className="w-36 px-2 py-2 text-right">จำนวนเงิน (บาท)</th>
                      <th className="w-36 px-2 py-2">กำหนดแล้วเสร็จ</th>
                      <th className="px-2 py-2">เงื่อนไข / รายละเอียดงวดงาน</th>
                      <th className="w-10 px-2 py-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {candidates.map((c, idx) => (
                      <tr
                        key={c.id}
                        className={c.selected ? 'bg-white' : 'bg-slate-50/70 opacity-60'}
                      >
                        <td className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={c.selected}
                            onChange={(e) => {
                              const next = [...candidates];
                              next[idx] = { ...c, selected: e.target.checked };
                              setCandidates(next);
                            }}
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min={1}
                            value={c.installmentNo}
                            onChange={(e) => {
                              const next = [...candidates];
                              next[idx] = { ...c, installmentNo: Number(e.target.value) || 1 };
                              setCandidates(next);
                            }}
                            className="w-full rounded border border-slate-200 px-1.5 py-1 text-center text-sm font-bold text-indigo-700"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            value={c.amount}
                            onChange={(e) => {
                              const next = [...candidates];
                              next[idx] = { ...c, amount: Number(e.target.value) || 0 };
                              setCandidates(next);
                            }}
                            className="w-full rounded border border-slate-200 px-2 py-1 text-right text-sm font-semibold"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="date"
                            value={c.completedDate}
                            onChange={(e) => {
                              const next = [...candidates];
                              next[idx] = { ...c, completedDate: e.target.value };
                              setCandidates(next);
                            }}
                            className="w-full rounded border border-slate-200 px-1.5 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={c.note}
                            onChange={(e) => {
                              const next = [...candidates];
                              next[idx] = { ...c, note: e.target.value };
                              setCandidates(next);
                            }}
                            className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          <button
                            onClick={() =>
                              setCandidates((prev) => prev.filter((x) => x.id !== c.id))
                            }
                            className="rounded p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {boqItems.length > 0 && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-indigo-900">
                    <input
                      type="checkbox"
                      checked={autoSplitBoq}
                      onChange={(e) => setAutoSplitBoq(e.target.checked)}
                    />
                    แบ่งงวดให้รายการ BOQ ทั้ง {boqItems.length} รายการตามไฟล์ PDF นี้อัตโนมัติ (จับคู่จากรหัสงาน / ชื่อรายการ / สัดส่วนยอดเงิน)
                  </label>
                  {autoSplitBoq && boqPreviewAssignments.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {selectedItems.map((inst) => {
                        const countInInst = boqPreviewAssignments.filter(
                          (a) => a.installmentNo === inst.installmentNo
                        ).length;
                        return (
                          <span
                            key={inst.id}
                            className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-800 ring-1 ring-indigo-200"
                          >
                            งวดที่ {inst.installmentNo}: จัดเข้า {countInInst} รายการ BOQ
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {!loading && fileName && !isScanned && candidates.length === 0 && !error && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              อ่านข้อความได้ {rawLines.length} บรรทัด แต่ไม่พบคำว่า "งวดที่ ..." ในไฟล์ ลองเปิดดูข้อความดิบด้านล่างเพื่อตรวจสอบได้ครับ
            </div>
          )}

          {rawLines.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50">
              <button
                onClick={() => setShowRaw(!showRaw)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <span>ดูข้อความดิบที่อ่านได้จาก PDF ({rawLines.length} บรรทัด)</span>
                {showRaw ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {showRaw && (
                <pre className="max-h-48 overflow-auto border-t border-slate-200 bg-white p-3 text-[11px] leading-relaxed text-slate-700">
                  {rawLines.join('\n')}
                </pre>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            ยกเลิก
          </button>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={selectedItems.length === 0}
              onClick={() => handleConfirm('append')}
              className="rounded-xl border border-indigo-600 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              เพิ่มต่อท้ายงวดเดิม ({selectedItems.length})
            </button>
            <button
              disabled={selectedItems.length === 0}
              onClick={() => handleConfirm('replace')}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              แทนที่งวดงานทั้งหมด ({selectedItems.length} งวด)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
