import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  BookOpen,
  CheckSquare,
  Timer,
  BarChart3,
  Cloud,
  CloudOff,
  LogOut,
  Plus,
  Trash2,
  Star,
  Printer,
  Bell,
  Play,
  Pause,
  RotateCcw,
  RefreshCw,
  KeyRound,
  Download,
  Upload,
  CheckCircle2,
  Search
} from 'lucide-react';
import { DesktopRoleSession } from '../utils/desktopRoleSession';
import {
  isValidIndependentStudentKey,
  syncIndependentWorkspace
} from '../utils/independentWorkspaceSync';
import { printElement } from '../utils/printHelper';

interface DesktopStudentViewProps {
  session: DesktopRoleSession;
  onSwitchRole: () => void;
  onActivateCloudKey: (licenseKey: string, displayName: string) => void;
}

interface StudySheet {
  id: string;
  subject: string;
  title: string;
  content: string;
  pinned: boolean;
  updatedAt: string;
}

interface StudyTask {
  id: string;
  subject: string;
  title: string;
  dueDate: string;
  priority: 'high' | 'medium' | 'low';
  done: boolean;
}

interface StudyReminder {
  id: string;
  title: string;
  subject: string;
  examDate: string;
  notes: string;
}

interface PersonalGradeItem {
  id: string;
  subject: string;
  month1: string;
  month2: string;
  midterm: string;
  finalScore: string;
}

interface StudentTimetableCell {
  subject: string;
  note: string;
}

interface IndependentStudentData {
  studentName: string;
  gradeName: string;
  lessonTimes: string[];
  timetable: Record<string, StudentTimetableCell[]>;
  sheets: StudySheet[];
  tasks: StudyTask[];
  reminders: StudyReminder[];
  grades: PersonalGradeItem[];
}

const WEEK_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
const DEFAULT_SUBJECTS = [
  'الرياضيات',
  'اللغة العربية',
  'اللغة الإنكليزية',
  'الفيزياء',
  'الكيمياء',
  'الأحياء',
  'التربية الإسلامية',
  'الاجتماعيات',
  'الحاسوب',
  'مادة أخرى'
];
const STORAGE_KEY = 'the_principal_independent_student_workspace_v1';

function buildDefaultStudentData(initialName?: string): IndependentStudentData {
  const timetable: Record<string, StudentTimetableCell[]> = {};
  WEEK_DAYS.forEach((d) => {
    timetable[d] = Array.from({ length: 6 }, () => ({ subject: '', note: '' }));
  });
  return {
    studentName: initialName || 'طالب مستقل',
    gradeName: 'الصف الدراسي',
    lessonTimes: ['08:00', '08:50', '09:40', '10:35', '11:25', '12:15'],
    timetable,
    sheets: [],
    tasks: [],
    reminders: [],
    grades: []
  };
}

function loadLocalStudentData(initialName?: string): IndependentStudentData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...buildDefaultStudentData(initialName), ...parsed };
    }
  } catch {}
  return buildDefaultStudentData(initialName);
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.75);
  } catch {}
}

export const DesktopStudentView: React.FC<DesktopStudentViewProps> = ({
  session,
  onSwitchRole,
  onActivateCloudKey
}) => {
  const cloudKey = (session.independentLicenseKey || '').trim().toUpperCase();
  const isCloudEnabled = isValidIndependentStudentKey(cloudKey);

  const [data, setData] = useState<IndependentStudentData>(() =>
    loadLocalStudentData(session.displayName?.replace(/^طالب مستقل.*?—\s*/, ''))
  );
  const [activeTab, setActiveTab] = useState<'timetable' | 'sheets' | 'tasks' | 'timer' | 'grades'>('timetable');

  // Cloud Sync UI state
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeKeyInput, setUpgradeKeyInput] = useState('');
  const [upgradeError, setUpgradeError] = useState<string | null>(null);

  // Sheets Editor State
  const [sheetSearch, setSheetSearch] = useState('');
  const [sheetSubjectFilter, setSheetSubjectFilter] = useState('الكل');
  const [editingSheetId, setEditingSheetId] = useState<string | null>(null);
  const [sheetSubject, setSheetSubject] = useState(DEFAULT_SUBJECTS[0]);
  const [sheetTitle, setSheetTitle] = useState('');
  const [sheetContent, setSheetContent] = useState('');

  // Task Editor State
  const [taskSubject, setTaskSubject] = useState(DEFAULT_SUBJECTS[0]);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState(() => new Date().toISOString().slice(0, 10));
  const [taskPriority, setTaskPriority] = useState<'high' | 'medium' | 'low'>('medium');

  // Reminder Editor State
  const [remTitle, setRemTitle] = useState('');
  const [remSubject, setRemSubject] = useState(DEFAULT_SUBJECTS[0]);
  const [remDate, setRemDate] = useState(() => new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10));
  const [remNotes, setRemNotes] = useState('');

  // Pomodoro Focus Timer State
  const [timerPresetMinutes, setTimerPresetMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerDoneBanner, setTimerDoneBanner] = useState(false);

  // Personal Grade Editor State
  const [gradeSubjectInput, setGradeSubjectInput] = useState(DEFAULT_SUBJECTS[0]);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  // Persist locally on every change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {}
  }, [data]);

  // Pull cloud workspace automatically when activated with STD-IND-...
  useEffect(() => {
    if (!isCloudEnabled) return;
    let mounted = true;
    (async () => {
      setSyncing(true);
      const res = await syncIndependentWorkspace(cloudKey, 'pull', data.studentName);
      if (!mounted) return;
      setSyncing(false);
      if (res.ok && res.payload && typeof res.payload === 'object' && Object.keys(res.payload).length > 0) {
        setData((prev) => ({ ...prev, ...res.payload }));
        setSyncMsg('تمت استعادة ومزامنة مساحة الطالب من السحابة ✓');
      }
    })();
    return () => {
      mounted = false;
    };
  }, [cloudKey, isCloudEnabled]);

  // Countdown tick for Study Timer
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setTimerRunning(false);
          setTimerDoneBanner(true);
          playGentleChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const handleCloudPush = async () => {
    if (!isCloudEnabled) {
      setShowUpgradeModal(true);
      return;
    }
    setSyncing(true);
    setSyncMsg(null);
    const res = await syncIndependentWorkspace(cloudKey, 'push', data.studentName, data);
    setSyncing(false);
    setSyncMsg(res.ok ? (res.message || 'تم حفظ مساحة المذاكرة في السحابة ✓') : (res.error || 'تعذر الحفظ السحابي'));
  };

  const handleCloudPull = async () => {
    if (!isCloudEnabled) {
      setShowUpgradeModal(true);
      return;
    }
    setSyncing(true);
    setSyncMsg(null);
    const res = await syncIndependentWorkspace(cloudKey, 'pull', data.studentName);
    setSyncing(false);
    if (res.ok && res.payload && typeof res.payload === 'object' && Object.keys(res.payload).length > 0) {
      setData((prev) => ({ ...prev, ...res.payload }));
      setSyncMsg('تمت مزامنة أحدث نسخة من السحابة ✓');
    } else if (res.ok) {
      setSyncMsg('لا توجد نسخة سحابية سابقة بعد — اضغط «حفظ للسحابة» لرفع بياناتك.');
    } else {
      setSyncMsg(res.error || 'تعذر السحب من السحابة');
    }
  };

  const handleUpgradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = upgradeKeyInput.trim().toUpperCase();
    if (!isValidIndependentStudentKey(clean)) {
      setUpgradeError('الكود غير صحيح. يجب أن يكون كود طالب مستقل معتمد بصيغة (STD-IND-XXXX-XXXX-CC).');
      return;
    }
    setUpgradeError(null);
    setSyncing(true);
    const res = await syncIndependentWorkspace(clean, 'push', data.studentName, data);
    setSyncing(false);
    if (!res.ok) {
      setUpgradeError(res.error || 'تعذر التفعيل السحابي.');
      return;
    }
    setShowUpgradeModal(false);
    setUpgradeKeyInput('');
    onActivateCloudKey(clean, data.studentName);
  };

  const completedTasksCount = useMemo(() => data.tasks.filter((t) => t.done).length, [data.tasks]);
  const taskProgressPct = data.tasks.length > 0 ? Math.round((completedTasksCount / data.tasks.length) * 100) : 0;

  const filteredSheets = useMemo(() => {
    const q = sheetSearch.trim().toLowerCase();
    return [...data.sheets]
      .filter((s) => {
        if (sheetSubjectFilter !== 'الكل' && s.subject !== sheetSubjectFilter) return false;
        if (q && !s.title.toLowerCase().includes(q) && !s.content.toLowerCase().includes(q) && !s.subject.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  }, [data.sheets, sheetSearch, sheetSubjectFilter]);

  const personalAvg = useMemo(() => {
    const nums = data.grades
      .map((g) => {
        const vals = [g.finalScore, g.midterm, g.month2, g.month1]
          .map((v) => parseFloat(v))
          .filter((n) => !Number.isNaN(n) && n > 0);
        return vals.length > 0 ? vals[0] : null;
      })
      .filter((n): n is number => n !== null);
    if (nums.length === 0) return null;
    return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
  }, [data.grades]);

  const saveSheet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetTitle.trim() || !sheetContent.trim()) return;
    if (editingSheetId) {
      setData((prev) => ({
        ...prev,
        sheets: prev.sheets.map((s) =>
          s.id === editingSheetId
            ? { ...s, subject: sheetSubject, title: sheetTitle.trim(), content: sheetContent.trim(), updatedAt: new Date().toISOString() }
            : s
        )
      }));
      setEditingSheetId(null);
    } else {
      const next: StudySheet = {
        id: `sh_${Date.now()}`,
        subject: sheetSubject,
        title: sheetTitle.trim(),
        content: sheetContent.trim(),
        pinned: false,
        updatedAt: new Date().toISOString()
      };
      setData((prev) => ({ ...prev, sheets: [next, ...prev.sheets] }));
    }
    setSheetTitle('');
    setSheetContent('');
  };

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const next: StudyTask = {
      id: `tk_${Date.now()}`,
      subject: taskSubject,
      title: taskTitle.trim(),
      dueDate: taskDue,
      priority: taskPriority,
      done: false
    };
    setData((prev) => ({ ...prev, tasks: [next, ...prev.tasks] }));
    setTaskTitle('');
  };

  const addReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim() || !remDate) return;
    const next: StudyReminder = {
      id: `rm_${Date.now()}`,
      title: remTitle.trim(),
      subject: remSubject,
      examDate: remDate,
      notes: remNotes.trim()
    };
    setData((prev) => ({
      ...prev,
      reminders: [...prev.reminders, next].sort((a, b) => a.examDate.localeCompare(b.examDate))
    }));
    setRemTitle('');
    setRemNotes('');
  };

  const addGradeRow = () => {
    if (!gradeSubjectInput.trim()) return;
    if (data.grades.some((g) => g.subject === gradeSubjectInput.trim())) return;
    setData((prev) => ({
      ...prev,
      grades: [
        ...prev.grades,
        { id: `gr_${Date.now()}`, subject: gradeSubjectInput.trim(), month1: '', month2: '', midterm: '', finalScore: '' }
      ]
    }));
  };

  const exportBackupJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `student_study_workspace_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        setData((prev) => ({ ...prev, ...parsed }));
        setSyncMsg('تم استيراد النسخة الاحتياطية بنجاح ✓');
      } catch {
        alert('ملف النسخة الاحتياطية غير صالح.');
      }
    };
    reader.readAsText(file);
  };

  const formatMmSs = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const daysUntil = (isoDate: string) => {
    const target = new Date(isoDate + 'T00:00:00').getTime();
    const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00').getTime();
    return Math.round((target - today) / 86400000);
  };

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-900 flex flex-col" dir="rtl">
      {/* Top Executive Student Workspace Header */}
      <header className="bg-gradient-to-l from-[#0f172a] via-[#1e1b4b] to-[#312e81] text-white px-4 sm:px-6 py-4 shadow-md no-print">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-pink-500/20 border border-pink-400/50 flex items-center justify-center text-xl">
              🎓
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={data.studentName}
                  onChange={(e) => setData((p) => ({ ...p, studentName: e.target.value }))}
                  className="bg-white/10 hover:bg-white/15 focus:bg-white/20 px-2.5 py-0.5 rounded-lg text-base font-black text-white outline-none border border-white/15 w-44"
                  title="اضغط لتعديل اسمك"
                />
                <input
                  type="text"
                  value={data.gradeName}
                  onChange={(e) => setData((p) => ({ ...p, gradeName: e.target.value }))}
                  className="bg-white/10 hover:bg-white/15 focus:bg-white/20 px-2.5 py-0.5 rounded-lg text-xs font-bold text-indigo-100 outline-none border border-white/15 w-36"
                  title="اضغط لتعديل صفّك"
                />
              </div>
              <p className="text-[11px] font-bold text-indigo-200 mt-1">
                مساحة الطالب المستقل للدراسة — الجدول • الشيتات والملخصات • خطة المذاكرة • التذكير • سجل الدرجات
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isCloudEnabled ? (
              <>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handleCloudPush}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Cloud className="w-4 h-4" />
                  <span>{syncing ? 'جاري المزامنة...' : 'حفظ للسحابة ☁️'}</span>
                </button>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handleCloudPull}
                  className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span>سحب</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowUpgradeModal(true)}
                className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <CloudOff className="w-4 h-4" />
                <span>محلي • تفعيل السحابة (STD-IND)</span>
              </button>
            )}

            <button
              type="button"
              onClick={exportBackupJson}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              title="تصدير نسخة احتياطية"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => importFileRef.current?.click()}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              title="استيراد نسخة احتياطية"
            >
              <Upload className="w-4 h-4" />
            </button>
            <input ref={importFileRef} type="file" accept=".json" className="hidden" onChange={handleImportJson} />

            <button
              type="button"
              onClick={onSwitchRole}
              className="px-3.5 py-2 rounded-xl bg-rose-500/90 hover:bg-rose-600 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تبديل البوابة</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        {syncMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl px-4 py-2.5 text-xs font-black flex items-center justify-between no-print">
            <span>{syncMsg}</span>
            <button type="button" onClick={() => setSyncMsg(null)} className="text-emerald-700 hover:underline cursor-pointer">
              إغلاق
            </button>
          </div>
        )}

        {/* Quick Overview Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 no-print">
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
            <span className="text-[11px] font-bold text-slate-500">الشيتات والملخصات</span>
            <p className="text-2xl font-black text-indigo-700 mt-0.5 font-mono">{data.sheets.length}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
            <span className="text-[11px] font-bold text-slate-500">إنجاز مهام المذاكرة</span>
            <p className="text-2xl font-black text-emerald-700 mt-0.5 font-mono">{taskProgressPct}%</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
            <span className="text-[11px] font-bold text-slate-500">تذكيرات الامتحانات</span>
            <p className="text-2xl font-black text-amber-700 mt-0.5 font-mono">{data.reminders.length}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
            <span className="text-[11px] font-bold text-slate-500">معدّلي الذاتي</span>
            <p className="text-2xl font-black text-pink-700 mt-0.5 font-mono">{personalAvg !== null ? `${personalAvg}%` : '—'}</p>
          </div>
        </div>

        {/* 5 Clean Tabs */}
        <div className="bg-white rounded-2xl border border-slate-200 p-2 flex flex-wrap gap-2 shadow-xs no-print">
          {[
            { id: 'timetable', label: '📅 جدولي الأسبوعي', icon: Calendar },
            { id: 'sheets', label: `📝 شيتاتي وملخصاتي (${data.sheets.length})`, icon: BookOpen },
            { id: 'tasks', label: `✅ خطة المذاكرة (${data.tasks.length - completedTasksCount})`, icon: CheckSquare },
            { id: 'timer', label: `⏱️ المؤقّت والتذكير (${data.reminders.length})`, icon: Timer },
            { id: 'grades', label: '📊 سجل درجاتي', icon: BarChart3 }
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* ==================== TAB 1: WEEKLY TIMETABLE ==================== */}
        {activeTab === 'timetable' && (
          <div id="student-timetable-print" className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-900">📅 جدولي الأسبوعي الدراسي ({data.studentName})</h2>
                <p className="text-xs font-bold text-slate-500">أضف موادك وأوقات دروسك الأسبوعية مباشرة داخل الخانات مع إمكانية الطباعة</p>
              </div>
              <button
                type="button"
                onClick={() => printElement('student-timetable-print', `جدول الطالب — ${data.studentName}`)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer no-print"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة الجدول</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-separate border-spacing-1.5 text-center">
                <thead>
                  <tr>
                    <th className="p-2.5 rounded-xl bg-indigo-950 text-white text-xs font-black w-28">اليوم / الدرس</th>
                    {data.lessonTimes.map((tm, idx) => (
                      <th key={idx} className="p-2 rounded-xl bg-indigo-900 text-white text-xs font-black">
                        <div>الدرس {idx + 1}</div>
                        <input
                          type="text"
                          value={tm}
                          onChange={(e) => {
                            const next = [...data.lessonTimes];
                            next[idx] = e.target.value;
                            setData((p) => ({ ...p, lessonTimes: next }));
                          }}
                          className="mt-1 w-16 text-center bg-white/15 rounded-md text-[10.5px] font-mono text-indigo-100 outline-none"
                        />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {WEEK_DAYS.map((day) => {
                    const rowCells = data.timetable[day] || Array.from({ length: 6 }, () => ({ subject: '', note: '' }));
                    return (
                      <tr key={day}>
                        <td className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 font-black text-indigo-950 text-xs">
                          {day}
                        </td>
                        {rowCells.map((cell, cIdx) => (
                          <td key={cIdx} className="p-1.5 rounded-xl bg-slate-50 border border-slate-200 align-top">
                            <input
                              type="text"
                              value={cell.subject}
                              onChange={(e) => {
                                const updatedDay = [...rowCells];
                                updatedDay[cIdx] = { ...updatedDay[cIdx], subject: e.target.value };
                                setData((p) => ({
                                  ...p,
                                  timetable: { ...p.timetable, [day]: updatedDay }
                                }));
                              }}
                              placeholder="المادة..."
                              className="w-full text-center font-black text-xs text-slate-900 bg-white rounded-lg px-2 py-1.5 border border-slate-200 focus:border-indigo-500 outline-none"
                            />
                            <input
                              type="text"
                              value={cell.note}
                              onChange={(e) => {
                                const updatedDay = [...rowCells];
                                updatedDay[cIdx] = { ...updatedDay[cIdx], note: e.target.value };
                                setData((p) => ({
                                  ...p,
                                  timetable: { ...p.timetable, [day]: updatedDay }
                                }));
                              }}
                              placeholder="ملاحظة / قاعة"
                              className="w-full mt-1 text-center font-bold text-[10.5px] text-slate-500 bg-transparent rounded px-1 py-0.5 outline-none"
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: STUDY SHEETS & NOTES ==================== */}
        {activeTab === 'sheets' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Sheet Editor */}
            <form onSubmit={saveSheet} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3 h-fit no-print">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-600" />
                <span>{editingSheetId ? 'تعديل الشيت / الملخص' : 'إضافة شيت أو ملخص دراسي جديد'}</span>
              </h3>
              <select
                value={sheetSubject}
                onChange={(e) => setSheetSubject(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-black bg-slate-50"
              >
                {DEFAULT_SUBJECTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <input
                type="text"
                value={sheetTitle}
                onChange={(e) => setSheetTitle(e.target.value)}
                placeholder="عنوان الشيت أو الفصل (مثال: قوانين الفصل الثاني — الفيزياء)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold bg-slate-50 focus:bg-white focus:border-indigo-500 outline-none"
              />
              <textarea
                rows={8}
                value={sheetContent}
                onChange={(e) => setSheetContent(e.target.value)}
                placeholder="اكتب الملخص، القوانين، التعاريف، أو النقاط المهمة للمراجعة..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold bg-slate-50 focus:bg-white focus:border-indigo-500 outline-none leading-relaxed"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
                >
                  {editingSheetId ? 'حفظ التعديل ✓' : 'حفظ الشيت في مكتبتي 📝'}
                </button>
                {editingSheetId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSheetId(null);
                      setSheetTitle('');
                      setSheetContent('');
                    }}
                    className="px-3 py-2.5 rounded-xl bg-slate-200 text-slate-700 text-xs font-black cursor-pointer"
                  >
                    إلغاء
                  </button>
                )}
              </div>
            </form>

            {/* Saved Sheets Library */}
            <div id="student-sheets-print" className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 no-print">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={sheetSearch}
                    onChange={(e) => setSheetSearch(e.target.value)}
                    placeholder="ابحث داخل شيتاتك وملخصاتك..."
                    className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                  />
                </div>
                <select
                  value={sheetSubjectFilter}
                  onChange={(e) => setSheetSubjectFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-black bg-slate-50"
                >
                  <option value="الكل">كل المواد</option>
                  {DEFAULT_SUBJECTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => printElement('student-sheets-print', `شيتات وملخصات — ${data.studentName}`)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>
              </div>

              {filteredSheets.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs font-bold">
                  لم تضف أي شيتات أو ملخصات بعد — ابدأ بكتابة أول ملخص من النموذج المجاور!
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredSheets.map((sh) => (
                    <div
                      key={sh.id}
                      className={`rounded-2xl border p-4 space-y-2 ${
                        sh.pinned ? 'bg-amber-50/60 border-amber-300' : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="px-2 py-0.5 rounded-lg bg-indigo-100 text-indigo-800 text-[10.5px] font-black">
                            {sh.subject}
                          </span>
                          <h4 className="text-sm font-black text-slate-900 mt-1">{sh.title}</h4>
                        </div>
                        <div className="flex items-center gap-1.5 no-print">
                          <button
                            type="button"
                            onClick={() =>
                              setData((p) => ({
                                ...p,
                                sheets: p.sheets.map((x) => (x.id === sh.id ? { ...x, pinned: !x.pinned } : x))
                              }))
                            }
                            className={`p-1.5 rounded-lg cursor-pointer ${sh.pinned ? 'text-amber-500 bg-amber-100' : 'text-slate-400 hover:bg-slate-200'}`}
                            title="تثبيت كمهم"
                          >
                            <Star className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSheetId(sh.id);
                              setSheetSubject(sh.subject);
                              setSheetTitle(sh.title);
                              setSheetContent(sh.content);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 text-[11px] font-black cursor-pointer"
                          >
                            تعديل
                          </button>
                          <button
                            type="button"
                            onClick={() => setData((p) => ({ ...p, sheets: p.sheets.filter((x) => x.id !== sh.id) }))}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs font-bold text-slate-700 whitespace-pre-wrap leading-relaxed">{sh.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: STUDY TASKS & HOMEWORK PLAN ==================== */}
        {activeTab === 'tasks' && (
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
            <form onSubmit={addTask} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <select
                value={taskSubject}
                onChange={(e) => setTaskSubject(e.target.value)}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-black bg-slate-50"
              >
                {DEFAULT_SUBJECTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="مهمة مذاكرة أو واجب بيتي (مثال: حل تمارين صفحة 42)..."
                className="sm:col-span-5 px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold bg-slate-50"
              />
              <input
                type="date"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-mono font-bold bg-slate-50"
              />
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as any)}
                className="sm:col-span-1 px-2 py-2.5 rounded-xl border border-slate-300 text-xs font-black bg-slate-50"
              >
                <option value="high">عاجل</option>
                <option value="medium">متوسط</option>
                <option value="low">عادي</option>
              </select>
              <button
                type="submit"
                className="sm:col-span-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
              >
                + إضافة مهمة
              </button>
            </form>

            {/* Progress Bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-black text-slate-600">
                <span>نسبة إنجاز خطة المذاكرة</span>
                <span>{completedTasksCount} / {data.tasks.length} ({taskProgressPct}%)</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-emerald-500 transition-all" style={{ width: `${taskProgressPct}%` }} />
              </div>
            </div>

            {data.tasks.length === 0 ? (
              <div className="py-10 text-center text-xs font-bold text-slate-400">
                قائمة المذاكرة فارغة حالياً — أضف واجباتك أو فصول المراجعة أعلاه.
              </div>
            ) : (
              <div className="space-y-2">
                {data.tasks.map((tk) => (
                  <div
                    key={tk.id}
                    className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                      tk.done ? 'bg-emerald-50/50 border-emerald-200 opacity-75' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <label className="flex items-center gap-3 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={tk.done}
                        onChange={() =>
                          setData((p) => ({
                            ...p,
                            tasks: p.tasks.map((x) => (x.id === tk.id ? { ...x, done: !x.done } : x))
                          }))
                        }
                        className="w-5 h-5 rounded accent-emerald-600 cursor-pointer"
                      />
                      <div>
                        <p className={`text-sm font-black ${tk.done ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                          {tk.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] font-bold text-slate-500">
                          <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800">{tk.subject}</span>
                          <span>📅 {tk.dueDate}</span>
                          <span
                            className={`px-2 py-0.5 rounded ${
                              tk.priority === 'high'
                                ? 'bg-rose-100 text-rose-800'
                                : tk.priority === 'medium'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {tk.priority === 'high' ? 'عاجل' : tk.priority === 'medium' ? 'متوسط' : 'عادي'}
                          </span>
                        </div>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => setData((p) => ({ ...p, tasks: p.tasks.filter((x) => x.id !== tk.id) }))}
                      className="p-2 rounded-xl text-rose-600 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 4: FOCUS TIMER & EXAM REMINDERS ==================== */}
        {activeTab === 'timer' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Pomodoro Focus Timer */}
            <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 shadow-lg flex flex-col items-center justify-center space-y-5">
              <div className="flex items-center gap-2 text-indigo-200 text-xs font-black">
                <Timer className="w-4 h-4" />
                <span>مؤقّت التركيز والمذاكرة الذكي (Pomodoro)</span>
              </div>

              <div className="text-6xl font-mono font-black tracking-wider text-amber-300">
                {formatMmSs(secondsLeft)}
              </div>

              {timerDoneBanner && (
                <div className="px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400 text-emerald-200 text-xs font-black">
                  🎉 أحسنت! انتهت جلسة المذاكرة — خذ استراحة قصيرة الآن.
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-2">
                {[15, 25, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setTimerDoneBanner(false);
                      setTimerPresetMinutes(mins);
                      setSecondsLeft(mins * 60);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                      timerPresetMinutes === mins
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/10 text-indigo-100 hover:bg-white/20'
                    }`}
                  >
                    {mins} دقيقة
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setTimerDoneBanner(false);
                    setTimerRunning((r) => !r);
                  }}
                  className="px-6 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-sm flex items-center gap-2 cursor-pointer"
                >
                  {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{timerRunning ? 'إيقاف مؤقت' : 'ابدأ المذاكرة'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerDoneBanner(false);
                    setSecondsLeft(timerPresetMinutes * 60);
                  }}
                  className="p-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  title="إعادة ضبط"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Exam & Study Reminders */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-600" />
                <span>🔔 تذكيرات الامتحانات والمراجعة (العدّ التنازلي)</span>
              </h3>
              <form onSubmit={addReminder} className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={remSubject}
                    onChange={(e) => setRemSubject(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-black bg-slate-50"
                  >
                    {DEFAULT_SUBJECTS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={remDate}
                    onChange={(e) => setRemDate(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold bg-slate-50"
                  />
                </div>
                <input
                  type="text"
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder="عنوان التذكير (مثال: امتحان الشهر الأول رياضيات — فصل 1 و 2)"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-slate-50"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black cursor-pointer"
                >
                  + إضافة تذكير امتحان / مراجعة
                </button>
              </form>

              <div className="space-y-2">
                {data.reminders.length === 0 ? (
                  <p className="text-center text-xs font-bold text-slate-400 py-6">لا توجد تذكيرات مضافة حالياً.</p>
                ) : (
                  data.reminders.map((rm) => {
                    const left = daysUntil(rm.examDate);
                    const badge =
                      left < 0
                        ? 'انتهى الموعد'
                        : left === 0
                          ? '🔥 اليوم!'
                          : left === 1
                            ? '⚡ غداً!'
                            : `متبقي ${left} يوم`;
                    return (
                      <div key={rm.id} className="p-3 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-black text-slate-900">{rm.title}</p>
                          <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                            {rm.subject} • 📅 {rm.examDate}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-black ${
                              left <= 2 && left >= 0 ? 'bg-rose-100 text-rose-800' : 'bg-indigo-100 text-indigo-800'
                            }`}
                          >
                            {badge}
                          </span>
                          <button
                            type="button"
                            onClick={() => setData((p) => ({ ...p, reminders: p.reminders.filter((x) => x.id !== rm.id) }))}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 5: PERSONAL GRADES TRACKER ==================== */}
        {activeTab === 'grades' && (
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900">📊 سجل درجاتي الذاتي لمتابعة مستواي الدراسي</h3>
              <div className="flex items-center gap-2">
                <select
                  value={gradeSubjectInput}
                  onChange={(e) => setGradeSubjectInput(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-black bg-slate-50"
                >
                  {DEFAULT_SUBJECTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={addGradeRow}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
                >
                  + إضافة مادة
                </button>
              </div>
            </div>

            {data.grades.length === 0 ? (
              <p className="text-center text-xs font-bold text-slate-400 py-8">
                أضف موادك الدراسية لتسجيل درجاتك ومتابعة معدّلك التراكمي تلقائياً.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-1.5 text-center text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white font-black">
                      <th className="p-2.5 rounded-xl text-right">المادة</th>
                      <th className="p-2.5 rounded-xl">الشهر الأول</th>
                      <th className="p-2.5 rounded-xl">الشهر الثاني</th>
                      <th className="p-2.5 rounded-xl">نصف السنة</th>
                      <th className="p-2.5 rounded-xl">النهائي</th>
                      <th className="p-2.5 rounded-xl">حذف</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.grades.map((g) => (
                      <tr key={g.id}>
                        <td className="p-2.5 rounded-xl bg-indigo-50 font-black text-indigo-950 text-right">{g.subject}</td>
                        {(['month1', 'month2', 'midterm', 'finalScore'] as const).map((field) => (
                          <td key={field} className="p-1.5 rounded-xl bg-slate-50 border border-slate-200">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={g[field]}
                              onChange={(e) =>
                                setData((p) => ({
                                  ...p,
                                  grades: p.grades.map((x) => (x.id === g.id ? { ...x, [field]: e.target.value } : x))
                                }))
                              }
                              className="w-20 text-center font-mono font-black text-sm bg-white rounded-lg py-1 border border-slate-200 outline-none"
                            />
                          </td>
                        ))}
                        <td className="p-1.5">
                          <button
                            type="button"
                            onClick={() => setData((p) => ({ ...p, grades: p.grades.filter((x) => x.id !== g.id) }))}
                            className="p-2 rounded-lg text-rose-600 hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Cloud Upgrade Modal (Enter STD-IND-... Code to Enable Cloud Sync!) */}
      {showUpgradeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4" dir="rtl">
          <form
            onSubmit={handleUpgradeSubmit}
            className="bg-white rounded-3xl border-2 border-indigo-200 max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">تفعيل السحابة للطالب المستقل</h3>
                <p className="text-xs font-bold text-slate-500">أدخل كود الطالب المستقل (STD-IND-...) لحفظ ومزامنة شيتاتك وجدولك سحابياً</p>
              </div>
            </div>

            <input
              type="text"
              dir="ltr"
              value={upgradeKeyInput}
              onChange={(e) => {
                setUpgradeKeyInput(e.target.value);
                setUpgradeError(null);
              }}
              placeholder="STD-IND-XXXX-XXXX-CC"
              className="w-full px-4 py-3 rounded-xl border-2 border-slate-300 focus:border-indigo-600 font-mono font-black text-center text-sm outline-none"
            />

            {upgradeError && (
              <p className="text-xs font-black text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                {upgradeError}
              </p>
            )}

            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowUpgradeModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-black text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={syncing || !upgradeKeyInput.trim()}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{syncing ? 'جاري التفعيل...' : 'تفعيل ومزامنة السحابة'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
