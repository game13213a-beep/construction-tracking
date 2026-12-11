import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarRange,
  ClipboardList,
  Download,
  FileSignature,
  FolderPlus,
  HardHat,
  Loader2,
  LogOut,
  Menu,
  Save,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type { ProjectData } from './types';
import { buildEmptyDailyLogs, createDefaultProject } from './data/defaultProject';
import { addDays } from './utils/thaiDate';
import {
  apiDeleteProject,
  apiGetMe,
  apiGetProjects,
  apiLogout,
  apiSaveProject,
  type AuthUser,
  type OwnedProjectData,
} from './utils/api';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { ProjectInfoView } from './components/ProjectInfoView';
import { WeeklyTrackingView } from './components/WeeklyTrackingView';
import { MonthlyReportView } from './components/MonthlyReportView';
import { OfficialMemosView } from './components/OfficialMemosView';
import { SCurveReportView } from './components/SCurveReportView';

type NavTab = 'dashboard' | 'info' | 'scurve' | 'weekly' | 'monthly' | 'memos';

function buildFreshProjectForUser(
  user: AuthUser,
  name: string,
  contractNo: string
): OwnedProjectData {
  const base = createDefaultProject();
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const end30 = addDays(today, 30);
  const week1End = addDays(today, 6);
  const beYear = now.getFullYear() + 543;
  const id = `proj-${user.username}-${Date.now()}`;

  return {
    ...base,
    id,
    ownerId: user.id,
    ownerName: user.fullName,
    projectName: name,
    contractNo,
    contractDate: today,
    startDate: today,
    endDate: end30,
    extendedEndDate: '',
    contractAmount: 0,
    supervisors: [{ id: 's1', name: user.fullName, position: user.position || 'ผู้ควบคุมงาน' }],
    boqItems: [{ id: `boq-${Date.now()}`, name: '', amount: 0, installmentNo: 1 }],
    weeks: [
      {
        id: `week-${Date.now()}`,
        reportNo: 1,
        weekNo: 1,
        buddhistYear: beYear,
        reportDate: addDays(week1End, 2),
        startDate: today,
        endDate: week1End,
        plannedPercent: 25,
        dailyLogs: buildEmptyDailyLogs(today, week1End),
        machinery: [],
        photos: [],
        boqWeeklyProgress: {},
        hasIssues: false,
        issuesText: '',
        disbursedAmount: 0,
        inspectedInstallments: 0,
      },
    ],
    monthlyReport: {
      ...base.monthlyReport,
      reportDate: today,
      buddhistYear: beYear,
      fiscalYear: String(beYear),
    },
    installments: [],
    materialTests: [],
    materialApprovals: [],
    issues: [],
  };
}

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [adminScope, setAdminScope] = useState<'mine' | 'all'>('mine');

  const [projects, setProjects] = useState<OwnedProjectData[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const saveTimerRef = useRef<number | null>(null);

  // Check existing login session on startup
  useEffect(() => {
    apiGetMe()
      .then((u) => setUser(u))
      .finally(() => setAuthChecking(false));
  }, []);

  // Load projects belonging to the logged-in user (or all for admin when toggled)
  const loadUserProjects = useCallback(
    async (currentUser: AuthUser, scope: 'mine' | 'all') => {
      setProjectsLoading(true);
      try {
        let list = await apiGetProjects(scope);

        // If user has no projects yet in 'mine' scope, seed a starter project owned by them
        if (list.length === 0 && scope === 'mine') {
          let starter: OwnedProjectData;
          if (currentUser.username === 'engineer1') {
            starter = {
              ...createDefaultProject(),
              id: `proj-demo-${currentUser.id}`,
              ownerId: currentUser.id,
              ownerName: currentUser.fullName,
            };
          } else {
            const beYear = new Date().getFullYear() + 543;
            starter = buildFreshProjectForUser(
              currentUser,
              `โครงการของ ${currentUser.fullName}`,
              `1/${beYear}`
            );
          }
          await apiSaveProject(starter);
          list = [starter];
        }

        setProjects(list);
        setActiveProjectId((prev) =>
          list.some((p) => p.id === prev) ? prev : list[0]?.id || ''
        );
      } catch (err) {
        console.error('Failed to load projects:', err);
      } finally {
        setProjectsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (user) {
      loadUserProjects(user, user.role === 'admin' ? adminScope : 'mine');
    } else {
      setProjects([]);
      setActiveProjectId('');
    }
  }, [user, adminScope, loadUserProjects]);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) || projects[0] || null;

  const scheduleServerSave = (updated: OwnedProjectData) => {
    setSaveState('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        await apiSaveProject(updated);
        setSaveState('saved');
        window.setTimeout(() => setSaveState('idle'), 1500);
      } catch {
        setSaveState('error');
      }
    }, 400);
  };

  const updateActiveProject = (updated: ProjectData) => {
    const owned: OwnedProjectData = {
      ...updated,
      ownerId: activeProject?.ownerId || user?.id,
      ownerName: activeProject?.ownerName || user?.fullName,
    };
    setProjects((prev) => prev.map((p) => (p.id === owned.id ? owned : p)));
    scheduleServerSave(owned);
  };

  const handleCreateProject = async () => {
    if (!user) return;
    const beYear = new Date().getFullYear() + 543;
    const next = buildFreshProjectForUser(
      user,
      `โครงการก่อสร้างใหม่ (${projects.length + 1})`,
      `${projects.length + 1}/${beYear}`
    );
    setProjects((prev) => [...prev, next]);
    setActiveProjectId(next.id);
    setActiveTab('info');
    setSidebarOpen(false);
    await apiSaveProject(next).catch(() => {});
  };

  const handleDeleteProject = async () => {
    if (!user || !activeProject) return;
    const msg =
      projects.length > 1
        ? `ต้องการลบโครงการ "${activeProject.projectName}" (สัญญา ${activeProject.contractNo}) ใช่หรือไม่? ข้อมูลทั้งหมดของโครงการนี้จะถูกลบถาวร`
        : `นี่เป็นโครงการสุดท้ายในบัญชีของคุณ ต้องการลบ "${activeProject.projectName}" และสร้างโครงการว่างใหม่แทนหรือไม่?`;
    if (!confirm(msg)) return;

    await apiDeleteProject(activeProject.id).catch(() => {});

    if (projects.length > 1) {
      const remaining = projects.filter((p) => p.id !== activeProject.id);
      setProjects(remaining);
      setActiveProjectId(remaining[0].id);
    } else {
      const beYear = new Date().getFullYear() + 543;
      const blank = buildFreshProjectForUser(user, 'โครงการก่อสร้างใหม่', `1/${beYear}`);
      await apiSaveProject(blank).catch(() => {});
      setProjects([blank]);
      setActiveProjectId(blank.id);
      setActiveTab('info');
    }
  };

  const handleExportJson = () => {
    if (!activeProject) return;
    const blob = new Blob([JSON.stringify(activeProject, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `project-${activeProject.contractNo.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(reader.result as string) as ProjectData;
        if (parsed && parsed.projectName && Array.isArray(parsed.weeks)) {
          const imported: OwnedProjectData = {
            ...parsed,
            id: `proj-${user.username}-${Date.now()}`,
            ownerId: user.id,
            ownerName: user.fullName,
          };
          await apiSaveProject(imported);
          setProjects((prev) => [...prev, imported]);
          setActiveProjectId(imported.id);
          setActiveTab('dashboard');
        }
      } catch {
        alert('ไฟล์ JSON ไม่ถูกต้อง');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLogout = async () => {
    await apiLogout();
    setUser(null);
    setAdminScope('mine');
  };

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onSuccess={(u) => setUser(u)} />;
  }

  const navItems: {
    id: NavTab;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'แดชบอร์ดภาพรวม', desc: 'กราฟ S-Curve & สรุปผล', icon: BarChart3 },
    { id: 'info', label: 'ข้อมูลโครงการ & BOQ', desc: 'สัญญา กรรมการ และหมวดงาน', icon: Building2 },
    { id: 'scurve', label: 'แผนงาน & กราฟ S-Curve', desc: 'กรอกแผนผู้รับจ้าง & พิมพ์ A4', icon: TrendingUp },
    { id: 'weekly', label: 'รายงานประจำสัปดาห์', desc: 'รายวัน ภาพถ่าย ผลงาน พิมพ์', icon: ClipboardList },
    { id: 'monthly', label: 'รายงานประจำเดือน', desc: 'งวดงาน วัสดุ ปัญหา ชุดพิมพ์', icon: CalendarRange },
    { id: 'memos', label: 'บันทึกข้อความราชการ', desc: 'เริ่มงาน ส่งงาน เร่งรัดงาน', icon: FileSignature },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="no-print fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <HardHat className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-heading text-sm font-bold leading-tight text-slate-900">
                ระบบติดตามงานก่อสร้าง
              </h1>
              <p className="text-[11px] text-slate-500">แยกข้อมูลตามไอดีผู้ใช้งาน</p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Logged-in User Profile Card */}
        <div className="border-b border-slate-100 bg-slate-50/80 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white ${
                  user.role === 'admin' ? 'bg-indigo-600' : 'bg-blue-600'
                }`}
              >
                {user.role === 'admin' ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : (
                  <UserCheck className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-slate-900">{user.fullName}</div>
                <div className="truncate text-[11px] text-slate-500">
                  @{user.username} • {user.position}
                </div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="ออกจากระบบ / สลับไอดี"
              className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>

          {user.role === 'admin' && (
            <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-0.5 text-[11px] font-semibold">
              <button
                onClick={() => setAdminScope('mine')}
                className={`rounded-md py-1 transition ${
                  adminScope === 'mine' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                เฉพาะของฉัน
              </button>
              <button
                onClick={() => setAdminScope('all')}
                className={`rounded-md py-1 transition ${
                  adminScope === 'all' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                ดูทั้งหมดในหน่วยงาน
              </button>
            </div>
          )}
        </div>

        {/* Project Switcher */}
        <div className="border-b border-slate-100 px-4 py-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {user.role === 'admin' && adminScope === 'all'
                ? `โครงการทั้งหมด (${projects.length})`
                : `โครงการของฉัน (${projects.length})`}
            </span>
            <button
              onClick={handleCreateProject}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
            >
              <FolderPlus className="h-3.5 w-3.5" /> โครงการใหม่
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <select
              value={activeProject?.id || ''}
              onChange={(e) => setActiveProjectId(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectName} ({p.contractNo})
                  {user.role === 'admin' && adminScope === 'all' && p.ownerName
                    ? ` — ${p.ownerName}`
                    : ''}
                </option>
              ))}
            </select>
            {activeProject && (
              <button
                onClick={handleDeleteProject}
                title="ลบโครงการนี้"
                className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{item.label}</div>
                  <div className={`truncate text-[11px] ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                    {item.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Backup / Restore Footer */}
        <div className="space-y-2 border-t border-slate-100 p-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleExportJson}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> สำรอง JSON
            </button>
            <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" /> นำเข้า JSON
              <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
            </label>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="h-3.5 w-3.5" /> ออกจากระบบ ({user.username})
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="lg:pl-72">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="font-heading text-base font-bold text-slate-900 sm:text-lg">
                {navItems.find((n) => n.id === activeTab)?.label}
              </h2>
              {activeProject && (
                <p className="hidden text-xs text-slate-500 sm:block">
                  {activeProject.projectName} • สัญญาเลขที่ {activeProject.contractNo}
                  {activeProject.ownerName ? ` • ผู้รับผิดชอบ: ${activeProject.ownerName}` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                saveState === 'saved'
                  ? 'bg-emerald-50 text-emerald-700'
                  : saveState === 'saving'
                  ? 'bg-blue-50 text-blue-700'
                  : saveState === 'error'
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Save className="h-3.5 w-3.5" />
              {saveState === 'saving'
                ? 'กำลังบันทึก...'
                : saveState === 'saved'
                ? 'บันทึกขึ้นเซิร์ฟเวอร์แล้ว'
                : saveState === 'error'
                ? 'บันทึกไม่สำเร็จ'
                : 'เชื่อมต่อเซิร์ฟเวอร์แล้ว'}
            </span>
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto max-w-7xl p-4 sm:p-6">
          {projectsLoading || !activeProject ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  project={activeProject}
                  onNavigate={(tab) => setActiveTab(tab as NavTab)}
                />
              )}
              {activeTab === 'info' && (
                <ProjectInfoView project={activeProject} onChange={updateActiveProject} />
              )}
              {activeTab === 'scurve' && (
                <SCurveReportView project={activeProject} onChange={updateActiveProject} />
              )}
              {activeTab === 'weekly' && (
                <WeeklyTrackingView project={activeProject} onChange={updateActiveProject} />
              )}
              {activeTab === 'monthly' && (
                <MonthlyReportView project={activeProject} onChange={updateActiveProject} />
              )}
              {activeTab === 'memos' && (
                <OfficialMemosView project={activeProject} onChange={updateActiveProject} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
