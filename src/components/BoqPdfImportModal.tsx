import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileText,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BoqItem } from '../types';
import {
  parseBoqFromPdfFile,
  parseBoqLines,
  type ParsedBoqCandidate,
} from '../utils/boqPdfParser';
import { formatCurrency, formatPercent } from '../utils/thaiDate';

interface BoqPdfImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (items: BoqItem[], mode: 'replace' | 'append') => void;
}

export const BoqPdfImportModal: React.FC<BoqPdfImportModalProps> = ({
  open,
  onClose,
  onImport,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [pageCount, setPageCount] = useState<number>(0);
  const [isScanned, setIsScanned] = useState<boolean>(false);
  const [rawLines, setRawLines] = useState<string[]>([]);
  const [showRaw, setShowRaw] = useState<boolean>(false);
  const [candidates, setCandidates] = useState<ParsedBoqCandidate[]>([]);
  const [pasteMode, setPasteMode] = useState<boolean>(false);
  const [pastedText, setPastedText] = useState<string>('');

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
      const result = await parseBoqFromPdfFile(file);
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

  const handleParsePastedText = () => {
    const lines = pastedText
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text) => ({ text, page: 1 }));
    const parsed = parseBoqLines(lines);
    setCandidates(parsed);
    setRawLines(lines.map((l) => l.text));
    setFileName('ข้อความที่วางจาก PDF/Excel');
    setPageCount(1);
    setPasteMode(false);
  };

  const selectedItems = candidates.filter((c) => c.selected && c.name.trim() && c.amount > 0);
  const totalSelected = selectedItems.reduce((s, c) => s + c.amount, 0);
  const uniquePages = Array.from(new Set(candidates.map((c) => c.page))).sort((a, b) => a - b);
  const hasMainAndSub =
    candidates.some((c) => c.level === 'main') && candidates.some((c) => c.level === 'sub');

  const handleConfirm = (mode: 'replace' | 'append') => {
    const boqItems: BoqItem[] = selectedItems.map((c, idx) => ({
      id: `boq-pdf-${Date.now()}-${idx}`,
      name: c.itemCode ? `${c.itemCode} ${c.name}` : c.name,
      category: c.category || 'งานทั่วไป',
      amount: c.amount,
      quantity: c.quantity ?? undefined,
      unit: c.unit || undefined,
      unitPrice: c.unitPrice ?? undefined,
    }));
    onImport(boqItems, mode);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-heading text-base font-bold text-slate-900">
                นำเข้ารายการปริมาณงาน (BOQ / ปร.4 / ปร.5) จากไฟล์ PDF อัตโนมัติ
              </h3>
              <p className="text-xs text-slate-500">
                อ่านชื่อรายการและมูลค่างานจากไฟล์ PDF อัตโนมัติ พร้อมตรวจสอบแก้ไขก่อนนำเข้าตาราง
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
          {/* Upload & Paste Switcher */}
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700">
              <Upload className="h-4 w-4" />
              เลือกไฟล์ PDF (BOQ / ปร.4 / ปร.5)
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
              {pasteMode ? 'ซ่อนช่องวางข้อความ' : 'หรือวางข้อความจาก PDF/Excel'}
            </button>

            {fileName && !loading && (
              <span className="text-xs text-slate-500">
                ไฟล์ล่าสุด: <span className="font-semibold text-slate-700">{fileName}</span> ({pageCount} หน้า)
              </span>
            )}
          </div>

          {/* Paste Text Helper */}
          {pasteMode && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <label className="block text-xs font-semibold text-slate-700">
                วางรายการ BOQ (1 บรรทัดต่อ 1 รายการ เช่น "1. งานเตรียมพื้นที่ 24,600.00")
              </label>
              <textarea
                rows={5}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={'1. งานเตรียมพื้นที่และขุดร่อง 24,600.00\n2. งานวางท่อระบายน้ำ คสล. 73,800.00'}
                className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"
              />
              <button
                onClick={handleParsePastedText}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                อ่านรายการอัตโนมัติ
              </button>
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 py-12">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                กำลังอ่านไฟล์ PDF และแยกตารางปริมาณงาน (BOQ)...
              </p>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Scanned PDF Warning */}
          {!loading && isScanned && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold">ไฟล์ PDF นี้อาจเป็นไฟล์สแกนภาพ (ไม่มีข้อความที่เลือกคัดลอกได้)</p>
                <p className="mt-0.5 text-xs text-amber-800">
                  ระบบอ่านข้อความจาก PDF ที่บันทึกจาก Excel/Word ได้ทันที หากเป็นไฟล์สแกนภาพ แนะนำให้ใช้ไฟล์ต้นฉบับที่แปลงจาก Excel หรือคัดลอกข้อความมาวางในปุ่ม "วางข้อความจาก PDF/Excel" ด้านบนครับ
                </p>
              </div>
            </div>
          )}

          {/* Detected BOQ Table */}
          {!loading && candidates.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    ตรวจพบรายการงาน {candidates.length} รายการ (เลือกนำเข้า {selectedItems.length} รายการ • รวม{' '}
                    {formatCurrency(totalSelected)} บาท)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    onClick={() =>
                      setCandidates((prev) => prev.map((c) => ({ ...c, selected: true })))
                    }
                    className="rounded-md bg-slate-100 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    เลือกทั้งหมด
                  </button>
                  {candidates.some((c) => c.level === 'main') && (
                    <button
                      onClick={() =>
                        setCandidates((prev) =>
                          prev.map((c) => ({ ...c, selected: c.level === 'main' }))
                        )
                      }
                      className="rounded-md bg-blue-50 px-2 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      เฉพาะหมวดหลัก (1, 2, 3)
                    </button>
                  )}
                  {candidates.some((c) => c.level === 'sub') && (
                    <button
                      onClick={() =>
                        setCandidates((prev) =>
                          prev.map((c) => ({ ...c, selected: c.level === 'sub' }))
                        )
                      }
                      className="rounded-md bg-indigo-50 px-2 py-1 font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      เฉพาะรายการย่อย (1.1, 1.2)
                    </button>
                  )}
                  {uniquePages.length > 1 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const pg = Number(e.target.value);
                        if (!pg) return;
                        setCandidates((prev) =>
                          prev.map((c) => ({ ...c, selected: c.page === pg }))
                        );
                        e.target.value = '';
                      }}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700"
                    >
                      <option value="">เลือกเฉพาะหน้า PDF...</option>
                      {uniquePages.map((pg) => (
                        <option key={pg} value={pg}>
                          เฉพาะหน้า {pg}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    onClick={() =>
                      setCandidates((prev) => prev.map((c) => ({ ...c, selected: false })))
                    }
                    className="rounded-md px-2 py-1 font-semibold text-slate-500 hover:bg-slate-100"
                  >
                    ล้างที่เลือก
                  </button>
                </div>
              </div>

              {(hasMainAndSub || uniquePages.length > 1) && (
                <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-900">
                  <strong>เคล็ดลับป้องกันยอดซ้ำ:</strong> หากไฟล์ PDF มีทั้งหน้า <strong>ปร.5 (ใบสรุป)</strong> และหน้า <strong>ปร.4 (รายละเอียด)</strong> ให้เลือก <em>"เฉพาะหน้า 1"</em> หรือเลือก <em>"เฉพาะหมวดหลัก"</em> หรือ <em>"เฉพาะรายการย่อย"</em> อย่างใดอย่างหนึ่ง เพื่อให้ยอดรวมตรงกับสัญญาเป๊ะครับ
                </div>
              )}

              <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr className="border-b border-slate-200">
                      <th className="w-10 px-3 py-2 text-center">เลือก</th>
                      <th className="w-12 px-2 py-2 text-center">หน้า</th>
                      <th className="w-16 px-2 py-2">รหัส</th>
                      <th className="px-2 py-2">รายการงานที่อ่านได้ (แก้ไขได้)</th>
                      <th className="w-24 px-2 py-2 text-right">ปริมาณ</th>
                      <th className="w-16 px-2 py-2 text-center">หน่วย</th>
                      <th className="w-36 px-2 py-2 text-right">จำนวนเงิน (บาท)</th>
                      <th className="w-16 px-2 py-2 text-right">%</th>
                      <th className="w-10 px-2 py-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {candidates.map((c, idx) => {
                      const weight =
                        c.selected && totalSelected > 0 ? (c.amount / totalSelected) * 100 : 0;
                      return (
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
                          <td className="px-2 py-1.5 text-center text-xs text-slate-500">
                            {c.page}
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={c.itemCode}
                              onChange={(e) => {
                                const next = [...candidates];
                                next[idx] = { ...c, itemCode: e.target.value };
                                setCandidates(next);
                              }}
                              className="w-full rounded border border-slate-200 px-1.5 py-1 text-xs"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={c.name}
                              onChange={(e) => {
                                const next = [...candidates];
                                next[idx] = { ...c, name: e.target.value };
                                setCandidates(next);
                              }}
                              className="w-full rounded border border-slate-200 px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-right text-xs font-medium text-slate-600">
                            {c.quantity !== null ? formatCurrency(c.quantity) : '-'}
                          </td>
                          <td className="px-2 py-1.5 text-center text-xs text-slate-500">
                            {c.unit || '-'}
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
                          <td className="px-2 py-1.5 text-right text-xs font-semibold text-blue-700">
                            {formatPercent(weight)}%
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
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* No items found after upload */}
          {!loading && fileName && !isScanned && candidates.length === 0 && !error && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              อ่านข้อความจากไฟล์ได้ {rawLines.length} บรรทัด แต่ไม่พบบรรทัดที่มีตัวเลขมูลค่างานชัดเจน คุณสามารถกดดู "ข้อความดิบที่อ่านได้จาก PDF" ด้านล่างเพื่อตรวจสอบได้
            </div>
          )}

          {/* Raw Extracted Lines Inspector */}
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
              className="rounded-xl border border-blue-600 bg-white px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              เพิ่มต่อท้ายรายการเดิม ({selectedItems.length})
            </button>
            <button
              disabled={selectedItems.length === 0}
              onClick={() => handleConfirm('replace')}
              className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              แทนที่รายการ BOQ ทั้งหมด ({selectedItems.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
