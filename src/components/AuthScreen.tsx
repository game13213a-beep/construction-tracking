import React, { useState } from 'react';
import { HardHat, Loader2, Lock, LogIn, User, UserPlus } from 'lucide-react';
import { apiLogin, apiRegister, type AuthUser } from '../utils/api';

interface AuthScreenProps {
  onSuccess: (user: AuthUser) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [position, setPosition] = useState('ผู้ควบคุมงาน');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user =
        mode === 'login'
          ? await apiLogin(username, password)
          : await apiRegister({ username, password, fullName, position });
      onSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด กรุณาลองใหม่');
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (u: string, p: string) => {
    setMode('login');
    setUsername(u);
    setPassword(p);
    setError(null);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
        {/* Top Banner */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-8 py-7 text-center text-white">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
            <HardHat className="h-8 w-8 text-white" />
          </div>
          <h1 className="mt-3 font-heading text-xl font-bold">
            ระบบติดตามงานและรายงานผลการก่อสร้าง
          </h1>
          <p className="mt-1 text-xs text-blue-100">
            เข้าสู่ระบบด้วยไอดีของคุณ เพื่อจัดการเฉพาะโครงการที่คุณรับผิดชอบ
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 text-sm font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 py-3 transition ${
              mode === 'login'
                ? 'border-b-2 border-blue-600 bg-white text-blue-700'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <LogIn className="h-4 w-4" /> เข้าสู่ระบบ
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 py-3 transition ${
              mode === 'register'
                ? 'border-b-2 border-blue-600 bg-white text-blue-700'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <UserPlus className="h-4 w-4" /> สมัครไอดีใหม่
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 p-7">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              ชื่อผู้ใช้ (ID)
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="เช่น engineer1 หรือ somchai"
                className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  ชื่อ-นามสกุล (จะใช้ใส่ในช่องลงนามอัตโนมัติ)
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="เช่น นายสมชาย ใจดี"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">ตำแหน่ง</label>
                <input
                  type="text"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder="เช่น ผู้ควบคุมงาน / นายช่างโยธา"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">รหัสผ่าน</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="อย่างน้อย 4 ตัวอักษร"
                className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'login' ? 'เข้าสู่ระบบ' : 'สร้างบัญชีและเข้าใช้งาน'}
          </button>

          {/* Demo Accounts Helper */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
            <p className="font-bold text-slate-700">ไอดีทดลองใช้งาน (คลิกเพื่อกรอกอัตโนมัติ):</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => quickFill('engineer1', '1234')}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left hover:border-blue-400 hover:bg-blue-50"
              >
                <div className="font-bold text-blue-700">engineer1</div>
                <div className="text-[10px] text-slate-500">รหัส 1234 • ผู้ควบคุมงาน</div>
              </button>
              <button
                type="button"
                onClick={() => quickFill('admin', '1234')}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left hover:border-indigo-400 hover:bg-indigo-50"
              >
                <div className="font-bold text-indigo-700">admin</div>
                <div className="text-[10px] text-slate-500">รหัส 1234 • ผอ.กองช่าง</div>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
