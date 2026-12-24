import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Lock,
  LogOut,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Users
} from 'lucide-react';
import { AppConfig, Student } from '../types';
import { DesktopRoleSession } from '../utils/desktopRoleSession';
import { importGradesAndAttendance } from '../utils/syncService';
import {
  standardizeGradeName,
  standardizeSectionName,
  standardizeSubjectName
} from '../utils/syncEngine';
import { printElement } from '../utils/printHelper';
import { APP_VERSION_TAG } from '../constants/version';

interface DesktopTeacherViewProps {
  session: DesktopRoleSession;
  students: Student[];
  setStudents: React.Dispatch<React.SetStateAction<Student[]>>;
  config: AppConfig;
  onSwitchRole: () => void;
}

/**
 * بوابة الأستاذ المعزولة تماماً على سطح المكتب:
 * - تعرض حصراً الشعب والمواد المسندة للأستاذ من قِبل الإدارة.
 * - لا تصل لأي شاشة إدارية ولا تشغّل المزامنة الإدارية الصادرة.
 * - للمعاينة وسحب أحدث الدرجات وطباعة الكشوفات الرسمية A4 فقط (التعديل حصراً من تطبيق الأستاذ على الأندرويد كـ Single Source of Truth).
 */
export const DesktopTeacherView: React.FC<DesktopTeacherViewProps> = ({
  session,
  students,
  setStudents,
  config,
  onSwitchRole
}) => {
  const assignments = session.teacherAssignments || [];
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [isPulling, setIsPulling] = useState(false);
  const [pullNotice, setPullNotice] = useState<string | null>(null);

  const activeSlot = assignments[selectedIdx] || assignments[0];
  const activeSchoolId = (config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01').trim();

  const handlePullLatestGrades = async (silent = false) => {
    if (!activeSchoolId || activeSchoolId === 'school_01') return;
    setIsPulling(true);
    try {
      const res = await importGradesAndAttendance(activeSchoolId, students);
      if (res.success && res.updatedStudents) {
        setStudents(res.updatedStudents);
        try {
          localStorage.setItem('diyala_school_students', JSON.stringify(res.updatedStudents));
        } catch {}
        if (!silent) {
          setPullNotice('✅ تم سحب أحدث الدرجات والغيابات المرصودة من تطبيق الأستاذ بنجاح.');
          setTimeout(() => setPullNotice(null), 4000);
        }
      } else if (!silent) {
        setPullNotice(res.message || 'تم التحقق من السحابة.');
        setTimeout(() => setPullNotice(null), 4000);
      }
    } catch {
      if (!silent) setPullNotice('⚠️ تعذر الاتصال بالسحابة حالياً — يتم عرض آخر نسخة محفوظة.');
    } finally {
      setIsPulling(false);
    }
  };

  useEffect(() => {
    handlePullLatestGrades(true);
  }, []);

  const scopedStudents = useMemo(() => {
    if (!activeSlot) return [];
    const targetGrade = standardizeGradeName(activeSlot.grade);
    const targetSec = standardizeSectionName(activeSlot.section);
    const q = searchQuery.trim().toLowerCase();

    return students
      .filter(s => {
        const isActive = !s.status || ['مستمر', 'active', 'نشط', 'muted'].includes(String(s.status).trim());
        if (!isActive) return false;
        const g = standardizeGradeName(s.currentGrade || '');
        const sec = standardizeSectionName(s.section || 'أ');
        if (g !== targetGrade || sec !== targetSec) return false;
        if (q) {
          const fullName = [s.firstName, s.secondName, s.thirdName, s.fourthName, s.titleName]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!fullName.includes(q) && !String(s.recordNumber || '').toLowerCase().includes(q)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const na = [a.firstName, a.secondName, a.thirdName].filter(Boolean).join(' ');
        const nb = [b.firstName, b.secondName, b.thirdName].filter(Boolean).join(' ');
        return na.localeCompare(nb, 'ar');
      });
  }, [students, activeSlot, searchQuery]);

  const getMarkForActiveSubject = (std: Student) => {
    if (!activeSlot) return null;
    const targetSubj = standardizeSubjectName(activeSlot.subject);
    return (
      (std.marksHistory || []).find(
        m => standardizeSubjectName(m.subject || '') === targetSubj
      ) || null
    );
  };

  const handlePrintSheet = () => {
    if (!activeSlot) return;
    printElement('teacher-isolated-grade-sheet', {
      title: `كشف درجات ${activeSlot.subject} - ${activeSlot.grade} (${activeSlot.section})`,
      orientation: 'landscape'
    });
  };

  const formatScore = (val?: number | null) => {
    if (val === null || val === undefined || val <= 0) return '—';
    return String(Math.round(val));
  };

  return (
    <div className="min-h-screen bg-[#f4f8ff] text-slate-900 dir-rtl flex flex-col">
      {/* Isolated Teacher Top Bar */}
      <header className="bg-gradient-to-l from-indigo-700 via-blue-700 to-sky-700 text-white px-5 py-3.5 shadow-lg no-print">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
              <GraduationCap className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base md:text-lg font-black">بوابة أستاذ المادة — {session.displayName}</h1>
                <span className="px-2 py-0.5 rounded-lg bg-white/15 border border-white/25 text-[10.5px] font-mono font-black text-amber-200">
                  {APP_VERSION_TAG}
                </span>
              </div>
              <p className="text-[11px] text-blue-100 font-bold">
                {config.schoolName || 'المدرسة الذكية'} • عرض وطباعة الشعب والمواد المسندة لك من الإدارة فقط ({assignments.length} حصة/شعبة)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={isPulling}
              onClick={() => handlePullLatestGrades(false)}
              className="px-3.5 py-2 rounded-xl bg-white text-indigo-800 hover:bg-blue-50 font-black text-xs flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isPulling ? 'animate-spin' : ''}`} />
              <span>{isPulling ? 'جاري التحديث...' : 'سحب أحدث الدرجات من الهاتف ☁️'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrintSheet}
              disabled={!activeSlot || scopedStudents.length === 0}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-black text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة الكشف الرسمي A4 🖨️</span>
            </button>

            <button
              type="button"
              onClick={onSwitchRole}
              className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-rose-600 text-white border border-white/25 font-black text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>خروج / تبديل الدور</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 py-5 space-y-4 flex-1">
        {/* Single Source of Truth Protection Banner */}
        <div className="bg-white border border-blue-200 rounded-2xl p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-2 text-xs no-print">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <span className="font-black text-slate-900">حماية دقة الدرجات (مصدر وحيد للتعديل): </span>
              <span className="font-bold text-slate-600">
                رصد وتعديل الدرجات محصور في تطبيق الأستاذ على الأندرويد لمنع أي تعارض أو فقدان؛ وتُعرض هنا مباشرةً للمراجعة والطباعة الرسمية فقط.
              </span>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-black text-[11px] flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>صلاحية معزولة لشعبك فقط</span>
          </span>
        </div>

        {pullNotice && (
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-black flex items-center gap-2 no-print">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{pullNotice}</span>
          </div>
        )}

        {/* Authorized Class/Subject Selector */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-black text-slate-800">
              <BookOpen className="w-4 h-4 text-blue-600" />
              <span>الشعب والمواد المسندة لك رسمياً من الإدارة:</span>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="بحث باسم الطالب..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none text-xs font-bold"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {assignments.map((slot, idx) => {
              const isSelected = idx === selectedIdx;
              return (
                <button
                  key={`${slot.grade}-${slot.section}-${slot.subject}-${idx}`}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black border-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                      : 'bg-slate-50 hover:bg-blue-50 text-slate-800 border-slate-200'
                  }`}
                >
                  <span>{slot.subject}</span>
                  <span className={`px-1.5 py-0.5 rounded-md text-[10.5px] ${isSelected ? 'bg-white/20 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}>
                    {slot.grade} ({slot.section})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Printable Official Teacher Grade Sheet */}
        <div id="teacher-isolated-grade-sheet" className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
            <div>
              <h2 className="text-base font-black text-slate-900">
                {activeSlot
                  ? `سجل درجات مادة (${activeSlot.subject}) — ${activeSlot.grade} / شعبة (${activeSlot.section})`
                  : 'لا توجد شعب مسندة'}
              </h2>
              <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                {config.schoolName} • الأستاذ: {session.displayName} • عدد الطلبة: {scopedStudents.length}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-black text-blue-800 bg-blue-50 px-3 py-1.5 rounded-xl border border-blue-200">
              <Users className="w-4 h-4" />
              <span>{scopedStudents.length} طالب</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-center border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white font-black">
                  <th className="py-2.5 px-2 border-l border-slate-700 w-10">ت</th>
                  <th className="py-2.5 px-3 border-l border-slate-700 text-right">اسم الطالب</th>
                  <th className="py-2.5 px-2 border-l border-slate-700">ش1</th>
                  <th className="py-2.5 px-2 border-l border-slate-700">ش2</th>
                  <th className="py-2.5 px-2 border-l border-slate-700 bg-slate-800">ف1</th>
                  <th className="py-2.5 px-2 border-l border-slate-700 bg-indigo-900">نصف السنة</th>
                  <th className="py-2.5 px-2 border-l border-slate-700">ش3</th>
                  <th className="py-2.5 px-2 border-l border-slate-700">ش4</th>
                  <th className="py-2.5 px-2 border-l border-slate-700 bg-slate-800">ف2</th>
                  <th className="py-2.5 px-2 border-l border-slate-700 bg-emerald-900">السعي</th>
                  <th className="py-2.5 px-2 border-l border-slate-700 bg-blue-900">النهائي</th>
                  <th className="py-2.5 px-2">الغيابات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-bold">
                {scopedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-12 text-slate-500">
                      لا يوجد طلبة مسجلون في هذه الشعبة حالياً.
                    </td>
                  </tr>
                ) : (
                  scopedStudents.map((std, idx) => {
                    const m = getMarkForActiveSubject(std);
                    const fullName = [std.firstName, std.secondName, std.thirdName, std.fourthName, std.titleName]
                      .filter(Boolean)
                      .join(' ')
                      .trim();
                    const scoreClass = (v?: number | null) =>
                      !v || v <= 0 ? 'text-slate-400' : v >= 50 ? 'text-emerald-700 font-black' : 'text-rose-600 font-black';

                    return (
                      <tr key={std.id} className="hover:bg-blue-50/40">
                        <td className="py-2 px-2 border-l border-slate-200 font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-2 px-3 border-l border-slate-200 text-right font-black text-slate-900 whitespace-nowrap">
                          {fullName}
                        </td>
                        <td className={`py-2 px-2 border-l border-slate-200 font-mono ${scoreClass(m?.m1MonthAvg)}`}>{formatScore(m?.m1MonthAvg)}</td>
                        <td className={`py-2 px-2 border-l border-slate-200 font-mono ${scoreClass(m?.m2MonthAvg)}`}>{formatScore(m?.m2MonthAvg)}</td>
                        <td className={`py-2 px-2 border-l border-slate-200 font-mono bg-slate-50 ${scoreClass(m?.term1Avg)}`}>{formatScore(m?.term1Avg)}</td>
                        <td className={`py-2 px-2 border-l border-slate-200 font-mono bg-indigo-50/40 ${scoreClass(m?.midtermFinalGrade)}`}>{formatScore(m?.midtermFinalGrade)}</td>
                        <td className={`py-2 px-2 border-l border-slate-200 font-mono ${scoreClass(m?.m3MonthAvg)}`}>{formatScore(m?.m3MonthAvg)}</td>
                        <td className={`py-2 px-2 border-l border-slate-200 font-mono ${scoreClass(m?.m4MonthAvg)}`}>{formatScore(m?.m4MonthAvg)}</td>
                        <td className={`py-2 px-2 border-l border-slate-200 font-mono bg-slate-50 ${scoreClass(m?.term2Avg)}`}>{formatScore(m?.term2Avg)}</td>
                        <td className={`py-2 px-2 border-l border-slate-200 font-mono bg-emerald-50/40 ${scoreClass(m?.annualAverage)}`}>{formatScore(m?.annualAverage)}</td>
                        <td className={`py-2 px-2 border-l border-slate-200 font-mono bg-blue-50/50 ${scoreClass(m?.finalGrade)}`}>{formatScore(m?.finalGrade)}</td>
                        <td className="py-2 px-2 font-mono text-rose-700">{std.absencesCount || 0}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
};
