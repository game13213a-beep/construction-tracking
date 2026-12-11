import React, { useEffect, useState } from 'react';
import { Split, X } from 'lucide-react';
import type { BoqItem } from '../types';
import { formatCurrency } from '../utils/thaiDate';

interface SplitRow {
  installmentNo: number;
  quantity: number;
  amount: number;
}

interface SplitBoqModalProps {
  item: BoqItem | null;
  maxInstallments: number;
  onClose: () => void;
  onConfirm: (originalId: string, splitItems: BoqItem[], neededInstallments: number) => void;
}

function formatQty(val: number): string {
  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(val || 0);
}

export const SplitBoqModal: React.FC<SplitBoqModalProps> = ({
  item,
  maxInstallments,
  onClose,
  onConfirm,
}) => {
  const [totalQty, setTotalQty] = useState<number>(1);
  const [unit, setUnit] = useState<string>('หน่วย');
  const [startInst, setStartInst] = useState<number>(1);
  const [splitCount, setSplitCount] = useState<number>(4);
  const [rows, setRows] = useState<SplitRow[]>([]);

  const generateEvenRows = (baseAmount: number, qtyTotal: number, start: number, count: number) => {
    const safeCount = Math.max(2, Math.min(24, count));
    const safeStart = Math.max(1, start);
    const safeQty = Math.max(0, qtyTotal);
    const evenQty = Math.floor((safeQty / safeCount) * 100) / 100;
    const unitPrice = safeQty > 0 ? baseAmount / safeQty : 0;

    const nextRows: SplitRow[] = [];
    let accQty = 0;
    let accAmt = 0;

    for (let i = 0; i < safeCount; i++) {
      const isLast = i === safeCount - 1;
      const q = isLast ? Math.round((safeQty - accQty) * 100) / 100 : evenQty;
      const amt = isLast
        ? Math.round((baseAmount - accAmt) * 100) / 100
        : Math.round(q * unitPrice * 100) / 100;
      accQty += q;
      accAmt += amt;
      nextRows.push({
        installmentNo: safeStart + i,
        quantity: q,
        amount: amt,
      });
    }
    setRows(nextRows);
  };

  useEffect(() => {
    if (item) {
      const initStart = item.installmentNo || 1;
      const initCount = Math.max(2, Math.min(4, maxInstallments >= 2 ? maxInstallments : 4));
      const initQty = item.quantity && item.quantity > 0 ? item.quantity : 100;
      const initUnit = item.unit || 'หน่วย';
      setTotalQty(initQty);
      setUnit(initUnit);
      setStartInst(initStart);
      setSplitCount(initCount);
      generateEvenRows(Number(item.amount) || 0, initQty, initStart, initCount);
    }
  }, [item, maxInstallments]);

  if (!item) return null;

  const baseAmount = Number(item.amount) || 0;
  const unitPrice = totalQty > 0 ? baseAmount / totalQty : 0;
  const sumQty = rows.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
  const sumAmt = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const remainingQty = Math.round((totalQty - sumQty) * 100) / 100;
  const maxUsedInst = rows.reduce((mx, r) => Math.max(mx, r.installmentNo), 1);

  const handleQtyChange = (idx: number, newQty: number) => {
    const next = [...rows];
    const amt = Math.round(newQty * unitPrice * 100) / 100;
    next[idx] = { ...next[idx], quantity: newQty, amount: amt };
    setRows(next);
  };

  const handleAmountChange = (idx: number, newAmt: number) => {
    const next = [...rows];
    const q = unitPrice > 0 ? Math.round((newAmt / unitPrice) * 100) / 100 : 0;
    next[idx] = { ...next[idx], amount: newAmt, quantity: q };
    setRows(next);
  };

  const handleConfirm = () => {
    const cleanBaseName = item.name.replace(/\s*\(งวดที่\s*\d+[^)]*\)\s*$/, '').trim();
    const newItems: BoqItem[] = rows
      .filter((r) => r.quantity > 0 || r.amount > 0)
      .map((r, idx) => ({
        id: `boq-split-${Date.now()}-${idx}`,
        name: `${cleanBaseName} (งวดที่ ${r.installmentNo} - ${formatQty(r.quantity)} ${unit})`,
        category: item.category,
        amount: Math.round(r.amount * 100) / 100,
        quantity: Math.round(r.quantity * 100) / 100,
        unit,
        unitPrice: Math.round(unitPrice * 100) / 100,
        installmentNo: r.installmentNo,
      }));
    onConfirm(item.id, newItems, maxUsedInst);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Split className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-heading text-base font-bold text-slate-900">
                แบ่งปริมาณงานเข้าหลายงวด
              </h3>
              <p className="text-xs text-slate-500">
                กรอกจำนวนปริมาณงานของแต่ละงวด ระบบจะคำนวณมูลค่าเงินให้ตามราคาต่อหน่วยอัตโนมัติ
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
          {/* Item Info & Total Quantity */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="font-bold text-slate-900">{item.name || '(ไม่มีชื่อรายการ)'}</div>
            <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                  ปริมาณงานรวมทั้งหมด
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={totalQty}
                  onChange={(e) => {
                    const q = Math.max(0, Number(e.target.value) || 0);
                    setTotalQty(q);
                    generateEvenRows(baseAmount, q, startInst, splitCount);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">หน่วย</label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="เช่น ลบ.ม., ตร.ม., ม."
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div className="flex flex-col justify-end text-xs text-slate-600">
                <div>
                  มูลค่ารวม:{' '}
                  <strong className="text-blue-700">{formatCurrency(baseAmount)} บ.</strong>
                </div>
                <div>
                  ราคาต่อหน่วย:{' '}
                  <strong className="text-slate-800">{formatCurrency(unitPrice)} บ./{unit || 'หน่วย'}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Split Controls */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                แบ่งออกเป็น (กี่งวด)
              </label>
              <input
                type="number"
                min={2}
                max={24}
                value={splitCount}
                onChange={(e) => {
                  const val = Math.max(2, Math.min(24, Number(e.target.value) || 2));
                  setSplitCount(val);
                  generateEvenRows(baseAmount, totalQty, startInst, val);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-blue-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                เริ่มตั้งแต่งวดที่
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={startInst}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(24, Number(e.target.value) || 1));
                  setStartInst(val);
                  generateEvenRows(baseAmount, totalQty, val, splitCount);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-800"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => generateEvenRows(baseAmount, totalQty, startInst, splitCount)}
                className="w-full rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                แบ่งปริมาณเท่าๆ กัน
              </button>
            </div>
          </div>

          {/* Per-Installment Quantity Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="w-28 px-3 py-2 text-center">งวดงานที่</th>
                  <th className="w-44 px-3 py-2 text-right">
                    จำนวนปริมาณ ({unit || 'หน่วย'})
                  </th>
                  <th className="px-3 py-2 text-right">มูลค่างานในงวดนี้ (บาท)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={1}
                        max={36}
                        value={r.installmentNo}
                        onChange={(e) => {
                          const next = [...rows];
                          next[idx] = { ...r, installmentNo: Number(e.target.value) || 1 };
                          setRows(next);
                        }}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-center text-sm font-bold text-indigo-700"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={r.quantity}
                        onChange={(e) => handleQtyChange(idx, Number(e.target.value) || 0)}
                        className="w-full rounded-lg border border-blue-300 bg-blue-50/30 px-2.5 py-1 text-right text-sm font-bold text-blue-900"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={r.amount}
                        onChange={(e) => handleAmountChange(idx, Number(e.target.value) || 0)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-right text-sm font-semibold text-slate-900"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold">
                  <td className="px-3 py-2 text-center text-xs text-slate-600">รวม</td>
                  <td
                    className={`px-3 py-2 text-right text-sm ${
                      Math.abs(remainingQty) <= 0.05 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {formatQty(sumQty)} / {formatQty(totalQty)} {unit}
                    {Math.abs(remainingQty) > 0.05 && (
                      <div className="text-[11px] font-medium">
                        ({remainingQty > 0 ? `เหลืออีก ${formatQty(remainingQty)}` : `เกิน ${formatQty(Math.abs(remainingQty))}`})
                      </div>
                    )}
                  </td>
                  <td
                    className={`px-3 py-2 text-right text-sm ${
                      Math.abs(sumAmt - baseAmount) <= 1 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {formatCurrency(sumAmt)} บาท
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            ยกเลิก
          </button>
          <button
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-amber-700"
          >
            <Split className="h-4 w-4" /> ยืนยันแบ่งเป็น {rows.length} งวด
          </button>
        </div>
      </div>
    </div>
  );
};
