import React, { useState } from 'react';
import { Student, StudentMark } from '../../types';
import { 
  GraduationCap, 
  PlusCircle, 
  CheckCircle, 
  HelpCircle, 
  Printer, 
  Maximize2, 
  BookOpen,
  Sparkles
} from 'lucide-react';
import { normalizeArabic } from '../../utils/syncService';
import { calculateTermAverage, calculateYearlyEffort, calculateFinalGradeScore } from '../../utils/gradeCalculations';
import { GradeRegisterCoverPage } from './GradeRegisterCoverPage';
import { printElement } from '../../utils/printHelper';

interface TeacherGraduatedRegisterProps {
  students: Student[];
  onUpdateStudentMark: (studentId: string, subject: string, updater: (prevMark: StudentMark) => StudentMark) => void;
  onSelectStudent: (student: Student) => void;
  subjectsList: string[];
  selectedGrade?: string;
  selectedSection?: string;
  schoolName?: string;
}

export const TeacherGraduatedRegister: React.FC<TeacherGraduatedRegisterProps> = ({
  students,
  onUpdateStudentMark,
  onSelectStudent,
  subjectsList,
  selectedGrade,
  selectedSection,
  schoolName
}) => {
  const [selectedSubject, setSelectedSubject] = useState<string>(() => {
    const subjWithMarks = subjectsList.find(s => {
      const norm = normalizeArabic(s);
      return students.some(std => (std.marksHistory || []).some(m => normalizeArabic(m.subject) === norm && ((m.total && m.total > 0) || (m.m1MonthAvg && m.m1MonthAvg > 0) || (m.m1Written && m.m1Written > 0))));
    });
    return subjWithMarks || subjectsList[0] || 'الرياضيات';
  });
  const [optionalT1Map, setOptionalT1Map] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('diyala_optional_m3_t1') || '{}'); } catch { return {}; }
  });
  const [optionalT2Map, setOptionalT2Map] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('diyala_optional_m3_t2') || '{}'); } catch { return {}; }
  });

  const hasSyncedThirdMonthT1 = React.useMemo(() => {
    const norm = normalizeArabic(selectedSubject);
    return students.some(std => (std.marksHistory || []).some(m =>
      normalizeArabic(m.subject) === norm && Number(m.m1Month3Avg || m.m1Month3 || 0) > 0
    ));
  }, [students, selectedSubject]);

  const hasSyncedThirdMonthT2 = React.useMemo(() => {
    const norm = normalizeArabic(selectedSubject);
    return students.some(std => (std.marksHistory || []).some(m =>
      normalizeArabic(m.subject) === norm && Number(m.m2Month3Avg || m.m2Month3 || 0) > 0
    ));
  }, [students, selectedSubject]);

  const showThirdMonthTerm1 = Boolean(optionalT1Map[selectedSubject] || hasSyncedThirdMonthT1);
  const showThirdMonthTerm2 = Boolean(optionalT2Map[selectedSubject] || hasSyncedThirdMonthT2);

  const toggleThirdMonth = (term: 1 | 2, enable: boolean) => {
    if (!enable) {
      const hasData = term === 1 ? hasSyncedThirdMonthT1 : hasSyncedThirdMonthT2;
      const termTitle = term === 1 ? 'الفصل الأول' : 'الفصل الثاني';
      if (hasData) {
        const ok = window.confirm(`توجد درجات مسجلة في الشهر الثالث الاختياري (${termTitle}) لمادة ${selectedSubject}.\n\nهل تريد حذف الشهر الثالث وإعادة احتساب معدل ${termTitle} على أساس شهرين؟`);
        if (!ok) return;
        students.forEach(std => {
          onUpdateStudentMark(std.id, selectedSubject, prev => {
            if (term === 1) {
              const newT1 = calculateTermAverage(Number(prev.m1MonthAvg || 0), Number(prev.m2MonthAvg || 0));
              const newAnn = calculateYearlyEffort(newT1, Number(prev.midtermFinalGrade || 0), Number(prev.term2Avg || 0));
              return { ...prev, m1Month3Daily: [0, 0, 0, 0, 0], m1Month3Written: 0, m1Month3Avg: 0, m1Month3: 0, term1Avg: newT1, annualAverage: newAnn };
            } else {
              const newT2 = calculateTermAverage(Number(prev.m3MonthAvg || 0), Number(prev.m4MonthAvg || 0));
              const newAnn = calculateYearlyEffort(Number(prev.term1Avg || 0), Number(prev.midtermFinalGrade || 0), newT2);
              return { ...prev, m2Month3Daily: [0, 0, 0, 0, 0], m2Month3Written: 0, m2Month3Avg: 0, m2Month3: 0, term2Avg: newT2, annualAverage: newAnn };
            }
          });
        });
      }
    }
    if (term === 1) {
      const next = { ...optionalT1Map, [selectedSubject]: enable };
      setOptionalT1Map(next);
      try { localStorage.setItem('diyala_optional_m3_t1', JSON.stringify(next)); } catch {}
    } else {
      const next = { ...optionalT2Map, [selectedSubject]: enable };
      setOptionalT2Map(next);
      try { localStorage.setItem('diyala_optional_m3_t2', JSON.stringify(next)); } catch {}
    }
  };

  // استخراج أستاذ المادة تلقائياً من جدول الحصص الأسبوعي
  const teacherName = React.useMemo(() => {
    try {
      const raw = localStorage.getItem('the_principal_v6_schedule_map') || localStorage.getItem('school_schedule');
      if (raw) {
        const sched = JSON.parse(raw);
        for (const day of Object.keys(sched)) {
          const rows = sched[day] || [];
          for (const r of rows) {
            if (r.subject === selectedSubject || (r.subject && r.subject.includes(selectedSubject))) {
              if (r.teacherName && r.teacherName !== '-') {
                return r.teacherName;
              }
            }
          }
        }
      }
    } catch {}
    return 'مدرس المادة';
  }, [selectedSubject]);

  const getStudentMark = (std: Student, subject: string): StudentMark => {
    const norm = normalizeArabic(subject);
    const m = (std.marksHistory || []).find(x => normalizeArabic(x.subject) === norm);
    return m || {
      year: std.registrationYear || '2025-2026',
      subject,
      m1MonthAvg: 0,
      m2MonthAvg: 0,
      m1Month3: 0,
      term1Avg: 0,
      midtermFinalGrade: 0,
      m3MonthAvg: 0,
      m4MonthAvg: 0,
      m2Month3: 0,
      term2Avg: 0,
      annualAverage: 0,
      finalWrittenD1: 0,
      finalWrittenD2: null,
      finalGrade: 0
    };
  };

  // 🔒 رصد الدرجات محصور بتطبيق الأستاذ حصراً (شاشة سطح المكتب للعرض والطباعة فقط)
  const handleFieldChange = (
    _studentId: string,
    _field: keyof StudentMark,
    _val: number | null
  ) => {
    return;
  };

  return (
    <div className="space-y-4">

      {/* 1. Subject Selector Bar & Options */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
        
        {/* Subject dropdown or pills */}
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-indigo-600" />
          <span className="font-black text-slate-800">اختر مادة سجل المدرج:</span>
          <select
            value={selectedSubject}
            onChange={e => setSelectedSubject(e.target.value)}
            className="p-2 rounded-xl border border-slate-300 font-bold text-slate-900 bg-slate-50 focus:border-indigo-500 outline-none shadow-2xs"
          >
            {subjectsList.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {/* Third Month Toggles */}
        <div className="flex items-center gap-3 flex-wrap">
          {showThirdMonthTerm1 ? (
            <div className="inline-flex items-center gap-2 bg-cyan-50 text-cyan-900 px-3 py-1.5 rounded-xl border border-cyan-300">
              <span className="font-black text-[11px]">✓ شهر ثالث (الفصل الأول)</span>
              <button
                type="button"
                onClick={() => toggleThirdMonth(1, false)}
                className="px-2 py-0.5 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg font-black text-[10px] cursor-pointer"
                title="حذف الشهر الثالث الاختياري للفصل الأول"
              >
                حذف ✕
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => toggleThirdMonth(1, true)}
              className="flex items-center gap-1.5 cursor-pointer bg-blue-50/70 hover:bg-blue-100 text-blue-900 px-3 py-1.5 rounded-xl border border-dashed border-blue-300 font-black text-[11px] transition-colors"
            >
              + إضافة شهر ثالث (الفصل الأول)
            </button>
          )}

          {showThirdMonthTerm2 ? (
            <div className="inline-flex items-center gap-2 bg-purple-50 text-purple-900 px-3 py-1.5 rounded-xl border border-purple-300">
              <span className="font-black text-[11px]">✓ شهر ثالث (الفصل الثاني)</span>
              <button
                type="button"
                onClick={() => toggleThirdMonth(2, false)}
                className="px-2 py-0.5 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg font-black text-[10px] cursor-pointer"
                title="حذف الشهر الثالث الاختياري للفصل الثاني"
              >
                حذف ✕
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => toggleThirdMonth(2, true)}
              className="flex items-center gap-1.5 cursor-pointer bg-purple-50/70 hover:bg-purple-100 text-purple-900 px-3 py-1.5 rounded-xl border border-dashed border-purple-300 font-black text-[11px] transition-colors"
            >
              + إضافة شهر ثالث (الفصل الثاني)
            </button>
          )}

          <button
            type="button"
            onClick={() => printElement('teacher-graduated-print-area', { title: `سجل المدرج - ${selectedSubject}`, orientation: 'landscape' })}
            className="px-3 py-1.5 bg-indigo-900 hover:bg-indigo-800 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-95"
            title="طباعة سجل درجات المدرس الرسمي كـ A4 أفقي"
          >
            <Printer className="w-3.5 h-3.5 text-amber-300" />
            <span>طباعة سجل المدرج A4</span>
          </button>
        </div>

      </div>

      {/* 1.5. صفحة الغلاف الرسمية المنفردة لسجل المدرج */}
      <div className="hidden print:block">
        <GradeRegisterCoverPage
          registerTitle="سِجِلّ دَرَجَاتِ المُدَرِّس (المُدْرَج التَّفْصِيلِي)"
          subject={selectedSubject}
          grade={selectedGrade && selectedGrade !== 'الكل' ? selectedGrade : students[0]?.currentGrade || 'الصف الدراسي'}
          section={selectedSection && selectedSection !== 'الكل' ? selectedSection : students[0]?.section || 'أ'}
          teacherName={teacherName}
          schoolName={schoolName}
        />
      </div>

      {/* 2. جدول سجل المدرج الرسمي المتداول بخلايا مربعة ومستطيلة منحنية الزوايا مطابقة لجدول الدروس */}
      <div id="teacher-graduated-print-area" className="bg-white rounded-2xl border-2 border-sky-300 shadow-xl overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between text-xs font-black text-slate-800">
          <span>{schoolName || 'إدارة المدرسة'} — سجل درجات المدرس (المدرج الثلاثي المتداول)</span>
          <span>المادة: <strong className="text-indigo-700">{selectedSubject}</strong> • الصف: {selectedGrade || 'الكل'} ({selectedSection || 'الكل'})</span>
        </div>
        <div className="w-full overflow-x-auto grade-tile-shell">
          <table className="grade-tile-table w-full text-center border-separate border-spacing-1 text-xs min-w-[980px]">
            <thead>
              {/* الصف الأول من الترويسة — مطابق تماماً للترتيب المتداول في المدارس العراقية */}
              <tr className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 text-white font-black text-[11px]">
                <th rowSpan={2} className="py-2 px-1.5 border-r border-indigo-700 w-9 text-center">ت</th>
                <th rowSpan={2} className="py-2 px-1.5 border-r border-indigo-700 w-20 text-center">الرمز / القيد</th>
                <th rowSpan={2} className="py-2 px-2.5 border-r border-indigo-700 text-right min-w-[180px]">اسم الطالب</th>
                
                {/* الفصل الأول */}
                <th colSpan={showThirdMonthTerm1 ? 4 : 3} className="py-1.5 px-1 border-r border-indigo-700 bg-blue-900/70 text-blue-100">
                  الفصل الأول
                </th>

                {/* امتحان نصف السنة */}
                <th rowSpan={2} className="py-2 px-2 border-r border-indigo-700 bg-emerald-900/70 text-emerald-100 w-20">
                  نصف السنة
                </th>

                {/* الفصل الثاني */}
                <th colSpan={showThirdMonthTerm2 ? 4 : 3} className="py-1.5 px-1 border-r border-indigo-700 bg-purple-900/70 text-purple-100">
                  الفصل الثاني
                </th>

                {/* السعي السنوي */}
                <th rowSpan={2} className="py-2 px-2 border-r border-indigo-700 bg-amber-900/75 text-amber-100 w-20">
                  السعي السنوي
                </th>

                {/* الدور الأول (امتحان آخر السنة + الدرجة النهائية) */}
                <th colSpan={2} className="py-1.5 px-1 border-r border-indigo-700 bg-rose-900/75 text-rose-100">
                  الدور الأول
                </th>

                {/* الدور الثاني (امتحان الإكمال + الدرجة النهائية بعد الإكمال) */}
                <th colSpan={2} className="py-1.5 px-1 border-r border-indigo-700 bg-violet-900/75 text-violet-100">
                  الدور الثاني (الإكمال)
                </th>

                <th rowSpan={2} className="py-2 px-2 text-center w-20 bg-slate-950 text-amber-300">
                  النتيجة
                </th>
              </tr>

              {/* الصف الثاني من الترويسة الفرعية */}
              <tr className="bg-indigo-950 text-indigo-100 font-bold text-[10px] border-b-2 border-indigo-400">
                {/* ف1 */}
                <th className="py-1.5 px-1 border-r border-indigo-800 w-14">شهر 1</th>
                <th className="py-1.5 px-1 border-r border-indigo-800 w-14">شهر 2</th>
                {showThirdMonthTerm1 && <th className="py-1.5 px-1 border-r border-indigo-800 w-14 bg-indigo-900 text-amber-300">شهر 3</th>}
                <th className="py-1.5 px-1 border-r border-indigo-800 w-16 bg-blue-950 text-blue-200 font-black">معدل ف1</th>

                {/* ف2 */}
                <th className="py-1.5 px-1 border-r border-indigo-800 w-14">شهر 1</th>
                <th className="py-1.5 px-1 border-r border-indigo-800 w-14">شهر 2</th>
                {showThirdMonthTerm2 && <th className="py-1.5 px-1 border-r border-indigo-800 w-14 bg-indigo-900 text-amber-300">شهر 3</th>}
                <th className="py-1.5 px-1 border-r border-indigo-800 w-16 bg-purple-950 text-purple-200 font-black">معدل ف2</th>

                {/* دور 1 */}
                <th className="py-1.5 px-1 border-r border-indigo-800 w-16 bg-rose-950/70">آخر السنة</th>
                <th className="py-1.5 px-1 border-r border-indigo-800 w-16 bg-amber-600 text-slate-950 font-black">النهائية د1</th>

                {/* دور 2 */}
                <th className="py-1.5 px-1 border-r border-indigo-800 w-16 bg-violet-950/70">امتحان د2</th>
                <th className="py-1.5 px-1 border-r border-indigo-800 w-16 bg-violet-700 text-white font-black">النهائية د2</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {students.length === 0 ? (
                <tr>
                  <td colSpan={16} className="py-12 text-center text-slate-500 font-bold">
                    لا يوجد طلاب في هذه الشعبة.
                  </td>
                </tr>
              ) : (
                students.map((std, idx) => {
                  const mark = getStudentMark(std, selectedSubject);
                  const annual = Number(mark.annualAverage || 0);
                  const d1Exam = Number(mark.finalWrittenD1 || 0);
                  const d2Exam = mark.finalWrittenD2 !== null && mark.finalWrittenD2 !== undefined ? Number(mark.finalWrittenD2) : 0;
                  const finalD1 = d1Exam > 0
                    ? (annual > 0 ? Math.round((annual + d1Exam) / 2) : d1Exam)
                    : (d2Exam === 0 && mark.finalGrade ? Number(mark.finalGrade) : 0);
                  const finalD2 = d2Exam > 0
                    ? (annual > 0 ? Math.round((annual + d2Exam) / 2) : d2Exam)
                    : 0;
                  const effectiveFinal = finalD2 > 0 ? finalD2 : (finalD1 > 0 ? finalD1 : Number(mark.finalGrade || 0));
                  const isPass = effectiveFinal >= 50;
                  const isSecondRoundCandidate = !isPass && finalD1 > 0 && finalD2 === 0;
                  const isFail = effectiveFinal > 0 && effectiveFinal < 50;
                  const cleanCodeOrRec = std.studentCode || (std.recordNumber && std.recordNumber !== 'لا يوجد' ? `#${std.recordNumber}` : '—');

                  return (
                    <tr key={std.id} className="hover:bg-indigo-50/40 transition-colors">
                      {/* Seq */}
                      <td className="py-1.5 px-1 font-mono font-bold border-r border-slate-200 text-slate-600 bg-slate-50 text-[11px]">
                        {idx + 1}
                      </td>

                      {/* Student Code / Record No */}
                      <td className="py-1.5 px-1 font-mono font-bold border-r border-slate-200 text-blue-900 text-[11px]">
                        {cleanCodeOrRec}
                      </td>

                      {/* Student Name */}
                      <td 
                        onClick={() => onSelectStudent(std)}
                        className="py-1.5 px-3 border-r border-slate-200 text-right font-black text-slate-900 cursor-pointer hover:text-indigo-700 transition-colors"
                        title="انقر لعرض بطاقة درجات الطالب الكاملة"
                      >
                        <div className="flex items-center justify-between">
                          <span>{[std.firstName, std.secondName, std.thirdName, std.fourthName].filter(Boolean).join(' ').trim() || std.fullName || 'طالب'}</span>
                          <span className="text-[10px] text-indigo-600 opacity-60 hover:opacity-100 flex items-center gap-0.5">
                            كشف 🔍
                          </span>
                        </div>
                      </td>

                      {/* Month 1 */}
                      <td className="py-1 px-1 border-r border-slate-200">
                        <input
                          type="number"
                          readOnly
                          min="0"
                          max="100"
                          value={mark.m1MonthAvg && mark.m1MonthAvg > 0 ? mark.m1MonthAvg : ''}
                          title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                          placeholder="—"
                          className="w-13 text-center py-1 rounded-md font-mono text-xs border border-slate-200 bg-slate-50/70 text-slate-700 cursor-default outline-none"
                        />
                      </td>

                      {/* Month 2 */}
                      <td className="py-1 px-1 border-r border-slate-200">
                        <input
                          type="number"
                          readOnly
                          min="0"
                          max="100"
                          value={mark.m2MonthAvg && mark.m2MonthAvg > 0 ? mark.m2MonthAvg : ''}
                          title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                          placeholder="—"
                          className="w-13 text-center py-1 rounded-md font-mono text-xs border border-slate-200 bg-slate-50/70 text-slate-700 cursor-default outline-none"
                        />
                      </td>

                      {/* Optional Month 3 (Term 1) */}
                      {showThirdMonthTerm1 && (
                        <td className="py-1 px-1 border-r border-slate-200 bg-cyan-50/50">
                          <input
                            type="number"
                            readOnly
                            min="0"
                            max="100"
                            value={Number(mark.m1Month3Avg || mark.m1Month3 || 0) > 0 ? Number(mark.m1Month3Avg || mark.m1Month3) : ''}
                            title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                            placeholder="—"
                            className="w-13 text-center py-1 rounded-md font-mono text-xs border border-cyan-200 bg-cyan-50/40 text-slate-700 cursor-default outline-none"
                          />
                        </td>
                      )}

                      {/* Term 1 Average (Auto) */}
                      <td className="py-1.5 px-1 border-r border-slate-200 font-mono font-black text-blue-900 bg-blue-50/60 text-xs">
                        {mark.term1Avg && mark.term1Avg > 0 ? mark.term1Avg : '—'}
                      </td>

                      {/* Midterm Final Grade */}
                      <td className="py-1 px-1 border-r border-slate-200">
                        <input
                          type="number"
                          readOnly
                          min="0"
                          max="100"
                          value={mark.midtermFinalGrade && mark.midtermFinalGrade > 0 ? mark.midtermFinalGrade : ''}
                          title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                          placeholder="—"
                          className="w-14 text-center py-1 rounded-md font-mono font-bold text-xs border border-emerald-300 bg-emerald-50/40 text-slate-700 cursor-default outline-none"
                        />
                      </td>

                      {/* Month 3 (Term 2) */}
                      <td className="py-1 px-1 border-r border-slate-200">
                        <input
                          type="number"
                          readOnly
                          min="0"
                          max="100"
                          value={mark.m3MonthAvg && mark.m3MonthAvg > 0 ? mark.m3MonthAvg : ''}
                          title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                          placeholder="—"
                          className="w-13 text-center py-1 rounded-md font-mono text-xs border border-slate-200 bg-slate-50/70 text-slate-700 cursor-default outline-none"
                        />
                      </td>

                      {/* Month 4 (Term 2) */}
                      <td className="py-1 px-1 border-r border-slate-200">
                        <input
                          type="number"
                          readOnly
                          min="0"
                          max="100"
                          value={mark.m4MonthAvg && mark.m4MonthAvg > 0 ? mark.m4MonthAvg : ''}
                          title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                          placeholder="—"
                          className="w-13 text-center py-1 rounded-md font-mono text-xs border border-slate-200 bg-slate-50/70 text-slate-700 cursor-default outline-none"
                        />
                      </td>

                      {/* Optional Month 3 (Term 2) */}
                      {showThirdMonthTerm2 && (
                        <td className="py-1 px-1 border-r border-slate-200 bg-purple-50/50">
                          <input
                            type="number"
                            readOnly
                            min="0"
                            max="100"
                            value={Number(mark.m2Month3Avg || mark.m2Month3 || 0) > 0 ? Number(mark.m2Month3Avg || mark.m2Month3) : ''}
                            title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                            placeholder="—"
                            className="w-13 text-center py-1 rounded-md font-mono text-xs border border-purple-200 bg-purple-50/40 text-slate-700 cursor-default outline-none"
                          />
                        </td>
                      )}

                      {/* Term 2 Average (Auto) */}
                      <td className="py-1.5 px-1 border-r border-slate-200 font-mono font-black text-purple-900 bg-purple-50/60 text-xs">
                        {mark.term2Avg && mark.term2Avg > 0 ? mark.term2Avg : '—'}
                      </td>

                      {/* Annual Average / السعي السنوي (Auto) */}
                      <td className="py-1.5 px-2 border-r border-slate-200 font-mono font-black text-amber-950 bg-amber-100/70 text-xs">
                        {mark.annualAverage && mark.annualAverage > 0 ? mark.annualAverage : '—'}
                      </td>

                      {/* Final Exam D1 (امتحان آخر السنة - الدور الأول) */}
                      <td className="py-1 px-1 border-r border-slate-200 font-mono font-bold text-slate-800 bg-rose-50/35">
                        {d1Exam > 0 ? d1Exam : '—'}
                      </td>

                      {/* Final Grade D1 (الدرجة النهائية للدور الأول) */}
                      <td className="py-1.5 px-1.5 border-r border-slate-200 font-mono bg-amber-50/60">
                        <span className={`inline-block px-2 py-0.5 rounded-lg font-black text-xs ${
                          finalD1 > 0 && finalD1 < 50
                            ? 'bg-rose-100 text-rose-800 border border-rose-300'
                            : finalD1 >= 50
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              : 'text-slate-400'
                        }`}>
                          {finalD1 > 0 ? finalD1 : '—'}
                        </span>
                      </td>

                      {/* Final Exam D2 (امتحان الإكمال - الدور الثاني) */}
                      <td className="py-1 px-1 border-r border-slate-200 font-mono font-bold text-slate-800 bg-violet-50/35">
                        {d2Exam > 0 ? d2Exam : '—'}
                      </td>

                      {/* Final Grade D2 (الدرجة النهائية للدور الثاني) */}
                      <td className="py-1.5 px-1.5 border-r border-slate-200 font-mono bg-violet-50/60">
                        <span className={`inline-block px-2 py-0.5 rounded-lg font-black text-xs ${
                          finalD2 > 0 && finalD2 < 50
                            ? 'bg-rose-100 text-rose-800 border border-rose-300'
                            : finalD2 >= 50
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              : 'text-slate-400'
                        }`}>
                          {finalD2 > 0 ? finalD2 : '—'}
                        </span>
                      </td>

                      {/* Result */}
                      <td className="py-1.5 px-2 text-center font-bold">
                        {isPass ? (
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 font-black text-xs">ناجح</span>
                        ) : isSecondRoundCandidate ? (
                          <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 font-black text-xs">مكمل</span>
                        ) : isFail ? (
                          <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-800 font-black text-xs">راسب</span>
                        ) : (
                          <span className="text-slate-400 text-xs">—</span>
                        )}
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};
