import React from 'react';
import type { CommitteeMember, Supervisor } from '../types';
import { toThaiDigits } from '../utils/thaiDate';

interface OfficialMemoShellProps {
  organizationLine: string;
  docNo: string;
  dateText: string;
  subject: string;
  recipient: string;
  useThaiDigits: boolean;
  supervisor?: Supervisor;
  committee: CommitteeMember[];
  closingPhrase?: string;
  children: React.ReactNode;
}

export const OfficialMemoShell: React.FC<OfficialMemoShellProps> = ({
  organizationLine,
  docNo,
  dateText,
  subject,
  recipient,
  useThaiDigits,
  supervisor,
  committee,
  closingPhrase = 'จึงเรียนมาเพื่อโปรดทราบ',
  children,
}) => {
  const n = (v: string | number) => toThaiDigits(v, useThaiDigits);
  const chair = committee.find((c) => c.role === 'ประธานกรรมการฯ') || committee[0];
  const members = committee.filter((c) => c.id !== chair?.id);

  return (
    <div className="print-page official-doc official-doc-sheet mx-auto max-w-full overflow-x-auto rounded-xl border border-slate-300 shadow-md">
      {/* Header: Garuda 1.5 cm Top-Left + Centered "บันทึกข้อความ" */}
      <div className="relative flex min-h-[1.65cm] items-end justify-center pb-1">
        <img
          src="/garuda.png"
          alt="ตราครุฑ"
          className="absolute top-0 left-0 h-[1.5cm] w-auto select-none object-contain"
        />
        <h1
          className="text-center font-bold tracking-wide text-black"
          style={{ fontSize: '26px', lineHeight: 1.15 }}
        >
          บันทึกข้อความ
        </h1>
      </div>

      {/* Saraban Metadata Lines */}
      <div className="mt-3 space-y-1 text-[16px]">
        {/* ส่วนราชการ */}
        <div className="flex items-baseline gap-2">
          <span className="shrink-0 font-bold text-black">ส่วนราชการ</span>
          <span className="flex-1 border-b border-dotted border-black/50 pb-0.5">
            {n(organizationLine)}
          </span>
        </div>

        {/* ที่ ... วันที่ ... (วันที่เริ่มที่กึ่งกลางหน้ากระดาษตามระเบียบงานสารบรรณ) */}
        <div className="grid grid-cols-12 items-baseline gap-2">
          <div className="col-span-6 flex items-baseline gap-2">
            <span className="shrink-0 font-bold text-black">ที่</span>
            <span className="flex-1 border-b border-dotted border-black/50 pb-0.5">
              {n(docNo || '-')}
            </span>
          </div>
          <div className="col-span-6 flex items-baseline gap-2 pl-2">
            <span className="shrink-0 font-bold text-black">วันที่</span>
            <span className="flex-1 border-b border-dotted border-black/50 pb-0.5">
              {n(dateText)}
            </span>
          </div>
        </div>

        {/* เรื่อง */}
        <div className="flex items-baseline gap-2 border-b-[1.5px] border-black pb-1.5">
          <span className="shrink-0 font-bold text-black">เรื่อง</span>
          <span className="flex-1">{n(subject)}</span>
        </div>
      </div>

      {/* เรียน */}
      <div className="mt-3.5 text-[16px]">
        <span className="font-bold text-black">เรียน</span>{' '}
        <span>{n(recipient)}</span>
      </div>

      {/* Body */}
      <div className="mt-2.5 space-y-2.5 text-justify text-[16px] text-black">
        {children}
      </div>

      {/* Closing phrase */}
      <p className="official-indent mt-4 text-[16px] text-black">{n(closingPhrase)}</p>

      {/* Supervisor Signature Block (Right-center aligned per Saraban standard) */}
      <div className="mt-6 grid grid-cols-12 text-[15.5px]">
        <div className="col-span-5" />
        <div className="col-span-7 text-center">
          <div className="flex items-baseline justify-center gap-1">
            <span>(ลงชื่อ)</span>
            <span className="inline-block w-44 border-b border-dotted border-black" />
            <span>{n(supervisor?.position || 'ผู้ควบคุมงาน')}</span>
          </div>
          <p className="mt-0.5">({n(supervisor?.name || '............................................')})</p>
          <p className="text-[14.5px]">{n(supervisor?.position || 'ผู้ควบคุมงาน')}</p>
        </div>
      </div>

      {/* Committee Acknowledgement Block */}
      <div className="mt-7 border-t border-black/30 pt-3.5 text-[15.5px]">
        <div className="space-y-1 pl-6">
          <p>- ทราบ</p>
          <p className="flex items-baseline gap-1">
            <span>-</span>
            <span className="inline-block flex-1 border-b border-dotted border-black" />
          </p>
        </div>

        {/* Chairman Signature */}
        <div className="mt-6 text-center">
          <div className="flex items-baseline justify-center gap-1">
            <span>(ลงชื่อ)</span>
            <span className="inline-block w-48 border-b border-dotted border-black" />
            <span>ประธานกรรมการฯ</span>
          </div>
          <p className="mt-0.5">({n(chair?.name || '............................................')})</p>
        </div>

        {/* Other Committee Members */}
        {members.length > 0 && (
          <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 text-center">
            {members.map((mem) => (
              <div key={mem.id}>
                <div className="flex items-baseline justify-center gap-1">
                  <span>(ลงชื่อ)</span>
                  <span className="inline-block w-36 border-b border-dotted border-black" />
                  <span>กรรมการฯ</span>
                </div>
                <p className="mt-0.5">({n(mem.name)})</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
