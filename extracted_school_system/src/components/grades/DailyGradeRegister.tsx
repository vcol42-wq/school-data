import React, { useState } from 'react';
import { Student, StudentMark } from '../../types';
import { 
  BookOpen, 
  Sparkles, 
  HelpCircle, 
  Layers, 
  Save, 
  CheckCircle2, 
  Calculator, 
  Sliders,
  ChevronRight,
  ChevronLeft,
  Calendar,
  Maximize2,
  Printer
} from 'lucide-react';
import { normalizeArabic } from '../../utils/syncService';
import { isOralAndWrittenSubject, calculateMonthScore, calculateExamScore } from '../../utils/gradeCalculations';
import { GradeRegisterCoverPage } from './GradeRegisterCoverPage';
import { printElement } from '../../utils/printHelper';

interface DailyGradeRegisterProps {
  students: Student[];
  onUpdateStudentMark: (studentId: string, subject: string, updater: (prevMark: StudentMark) => StudentMark) => void;
  onSelectStudent: (student: Student) => void;
  subjectsList: string[];
  selectedGrade?: string;
  selectedSection?: string;
  schoolName?: string;
}

export type SubStage = 'm1' | 'm2' | 'm1_3' | 'midterm' | 'm3' | 'm4' | 'm2_3' | 'final';

export const DailyGradeRegister: React.FC<DailyGradeRegisterProps> = ({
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
    return subjWithMarks || subjectsList[0] || 'اللغة العربية';
  });
  const [subStage, setSubStage] = useState<SubStage>('m1');

  // الشهر الثالث الاختياري لكل فصل (إضافة / حذف + إظهار تلقائي عند وجود درجات مزامنة)
  const [optionalT1Subjects, setOptionalT1Subjects] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('diyala_optional_m3_t1') || '{}'); } catch { return {}; }
  });
  const [optionalT2Subjects, setOptionalT2Subjects] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('diyala_optional_m3_t2') || '{}'); } catch { return {}; }
  });

  const hasSyncedT1M3 = React.useMemo(() => {
    const norm = normalizeArabic(selectedSubject);
    return students.some(std => (std.marksHistory || []).some(m =>
      normalizeArabic(m.subject) === norm &&
      (Number(m.m1Month3Avg || m.m1Month3 || 0) > 0 || Number(m.m1Month3Written || 0) > 0 || (Array.isArray(m.m1Month3Daily) && m.m1Month3Daily.some(d => d > 0)))
    ));
  }, [students, selectedSubject]);

  const hasSyncedT2M3 = React.useMemo(() => {
    const norm = normalizeArabic(selectedSubject);
    return students.some(std => (std.marksHistory || []).some(m =>
      normalizeArabic(m.subject) === norm &&
      (Number(m.m2Month3Avg || m.m2Month3 || 0) > 0 || Number(m.m2Month3Written || 0) > 0 || (Array.isArray(m.m2Month3Daily) && m.m2Month3Daily.some(d => d > 0)))
    ));
  }, [students, selectedSubject]);

  const showT1Month3 = Boolean(optionalT1Subjects[selectedSubject] || hasSyncedT1M3);
  const showT2Month3 = Boolean(optionalT2Subjects[selectedSubject] || hasSyncedT2M3);

  const handleAddOptionalMonth3 = (term: 1 | 2) => {
    if (term === 1) {
      const next = { ...optionalT1Subjects, [selectedSubject]: true };
      setOptionalT1Subjects(next);
      try { localStorage.setItem('diyala_optional_m3_t1', JSON.stringify(next)); } catch {}
      setSubStage('m1_3');
    } else {
      const next = { ...optionalT2Subjects, [selectedSubject]: true };
      setOptionalT2Subjects(next);
      try { localStorage.setItem('diyala_optional_m3_t2', JSON.stringify(next)); } catch {}
      setSubStage('m2_3');
    }
  };

  const handleRemoveOptionalMonth3 = (term: 1 | 2) => {
    const hasData = term === 1 ? hasSyncedT1M3 : hasSyncedT2M3;
    const termTitle = term === 1 ? 'الفصل الأول' : 'الفصل الثاني';
    if (hasData) {
      const ok = window.confirm(`توجد درجات مسجلة في الشهر الثالث الاختياري (${termTitle}) لمادة ${selectedSubject}.\n\nهل تريد إزالة الشهر الثالث وإعادة احتساب معدل ${termTitle} على أساس شهرين؟`);
      if (!ok) return;
      students.forEach(std => {
        onUpdateStudentMark(std.id, selectedSubject, prev => {
          if (term === 1) {
            const m1 = Number(prev.m1MonthAvg || 0);
            const m2 = Number(prev.m2MonthAvg || 0);
            const newT1 = m1 > 0 && m2 > 0 ? Math.round((m1 + m2) / 2) : (m2 > 0 ? m2 : m1);
            const mid = Number(prev.midtermFinalGrade || 0);
            const t2 = Number(prev.term2Avg || 0);
            const newAnn = newT1 > 0 && mid > 0 && t2 > 0 ? Math.round((newT1 + mid + t2) / 3) : 0;
            return { ...prev, m1Month3Daily: [0, 0, 0, 0, 0], m1Month3Written: 0, m1Month3Avg: 0, m1Month3: 0, term1Avg: newT1, annualAverage: newAnn };
          } else {
            const m3 = Number(prev.m3MonthAvg || 0);
            const m4 = Number(prev.m4MonthAvg || 0);
            const newT2 = m3 > 0 && m4 > 0 ? Math.round((m3 + m4) / 2) : (m4 > 0 ? m4 : m3);
            const t1 = Number(prev.term1Avg || 0);
            const mid = Number(prev.midtermFinalGrade || 0);
            const newAnn = t1 > 0 && mid > 0 && newT2 > 0 ? Math.round((t1 + mid + newT2) / 3) : 0;
            return { ...prev, m2Month3Daily: [0, 0, 0, 0, 0], m2Month3Written: 0, m2Month3Avg: 0, m2Month3: 0, term2Avg: newT2, annualAverage: newAnn };
          }
        });
      });
    }
    if (term === 1) {
      const next = { ...optionalT1Subjects, [selectedSubject]: false };
      setOptionalT1Subjects(next);
      try { localStorage.setItem('diyala_optional_m3_t1', JSON.stringify(next)); } catch {}
      if (subStage === 'm1_3') setSubStage('m2');
    } else {
      const next = { ...optionalT2Subjects, [selectedSubject]: false };
      setOptionalT2Subjects(next);
      try { localStorage.setItem('diyala_optional_m3_t2', JSON.stringify(next)); } catch {}
      if (subStage === 'm2_3') setSubStage('m4');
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
  
  // طريقة حساب اليومي لكل مادة (تخزن في localStorage أو بحالة المكون)
  const [calcModes, setCalcModes] = useState<{ [subject: string]: 'sum' | 'average' }>(() => {
    try {
      const saved = localStorage.getItem('diyala_daily_calc_modes');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const isOral = isOralAndWrittenSubject(selectedSubject);
  const currentCalcMode = calcModes[selectedSubject] || 'average';

  const toggleCalcMode = (mode: 'sum' | 'average') => {
    const updated = { ...calcModes, [selectedSubject]: mode };
    setCalcModes(updated);
    try {
      localStorage.setItem('diyala_daily_calc_modes', JSON.stringify(updated));
    } catch {}
  };

  const getStudentMark = (std: Student, subject: string): StudentMark => {
    const norm = normalizeArabic(subject);
    const m = (std.marksHistory || []).find(x => normalizeArabic(x.subject) === norm);
    return m || {
      year: std.registrationYear || '2025-2026',
      subject,
      m1Daily: [0, 0, 0, 0, 0],
      m1Written: 0,
      m1MonthAvg: 0,
      m2Daily: [0, 0, 0, 0, 0],
      m2Written: 0,
      m2MonthAvg: 0,
      m1Month3Daily: [0, 0, 0, 0, 0],
      m1Month3Written: 0,
      m1Month3Avg: 0,
      m1Month3: 0,
      midtermOral: [0],
      midtermScore: 0,
      midtermFinalGrade: 0,
      m3Daily: [0, 0, 0, 0, 0],
      m3Written: 0,
      m3MonthAvg: 0,
      m4Daily: [0, 0, 0, 0, 0],
      m4Written: 0,
      m4MonthAvg: 0,
      m2Month3Daily: [0, 0, 0, 0, 0],
      m2Month3Written: 0,
      m2Month3Avg: 0,
      m2Month3: 0,
      finalOral: [0],
      finalWrittenD1: 0,
      finalWrittenD2: null,
      finalGrade: 0
    };
  };

  // 🔒 رصد الدرجات محصور بتطبيق الأستاذ حصراً (شاشة سطح المكتب للعرض والطباعة فقط)
  const handleDailyChange = (_studentId: string, _dailyIndex: number, _val: number) => {
    return;
  };

  const handleScoreChange = (_studentId: string, _field: 'written' | 'oral' | 'finalD2', _val: number) => {
    return;
  };

  return (
    <div className="space-y-4">
      
      {/* 1. الشريط العلوي: أسماء الدروس وتمييز الدروس بطبيعتها (شفهي + تحريري / تحريري) */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between text-xs pb-1 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-amber-600" />
            <span className="font-black text-slate-800">اختر المادة الدراسية لتسجيل اليومي والنشاط:</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              مادة لغوية / إسلامية (تحتاج شفهي)
            </span>
            <span className="flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              مادة علمية / عامة (تحريري ونشاط)
            </span>
          </div>
        </div>

        {/* Subjects Horizontal Ribbon */}
        <div className="flex flex-wrap items-center gap-2">
          {subjectsList.map(subj => {
            const oral = isOralAndWrittenSubject(subj);
            const isSelected = selectedSubject === subj;
            const normSubj = normalizeArabic(subj);
            const hasGrades = students.some(std => 
              (std.marksHistory || []).some(m => 
                normalizeArabic(m.subject) === normSubj && 
                ((m.total && m.total > 0) || (m.m1MonthAvg && m.m1MonthAvg > 0) || (m.m1Written && m.m1Written > 0) || (Array.isArray(m.m1Daily) && m.m1Daily.some(d => d > 0)))
              )
            );

            return (
              <button
                key={subj}
                type="button"
                onClick={() => setSelectedSubject(subj)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 border shadow-2xs ${
                  isSelected
                    ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white border-amber-500 shadow-sm scale-102 ring-2 ring-amber-300'
                    : hasGrades
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-950 border-emerald-300 font-black ring-1 ring-emerald-200'
                      : oral
                        ? 'bg-amber-50/70 hover:bg-amber-100 text-amber-950 border-amber-200'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                }`}
              >
                <span>{subj}</span>
                {hasGrades && (
                  <span className={`text-[9px] px-1 py-0.2 rounded-md font-black ${
                    isSelected ? 'bg-emerald-400 text-slate-950' : 'bg-emerald-200 text-emerald-900'
                  }`}>
                    درجات مرصودة ✓
                  </span>
                )}
                <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold ${
                  isSelected 
                    ? 'bg-white/20 text-white' 
                    : oral ? 'bg-amber-200 text-amber-900' : 'bg-slate-200 text-slate-700'
                }`}>
                  {oral ? 'شفهي+تحريري' : 'تحريري'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. شريط ضبط طريقة حساب اليومي والمراحل الداخلية (سجل داخله سجلات) */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
        
        {/* Sub-stages: الفصل الأول (ش1، ش2) -> نصف السنة -> الفصل الثاني (ش3، ش4) -> آخر السنة */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-bold text-slate-500 ml-1">المحطة:</span>
          
          <button
            type="button"
            onClick={() => setSubStage('m1')}
            className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer border ${
              subStage === 'm1' 
                ? 'bg-blue-600 text-white border-blue-700 shadow-xs' 
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
            }`}
          >
            ف1: الشهر الأول
          </button>

          <button
            type="button"
            onClick={() => setSubStage('m2')}
            className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer border ${
              subStage === 'm2' 
                ? 'bg-blue-600 text-white border-blue-700 shadow-xs' 
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
            }`}
          >
            ف1: الشهر الثاني
          </button>

          {showT1Month3 ? (
            <div className={`inline-flex items-center rounded-xl border overflow-hidden ${
              subStage === 'm1_3' ? 'bg-cyan-700 text-white border-cyan-800 shadow-xs' : 'bg-cyan-50 text-cyan-900 border-cyan-300'
            }`}>
              <button
                type="button"
                onClick={() => setSubStage('m1_3')}
                className="px-2.5 py-1.5 font-black text-xs cursor-pointer"
              >
                ف1: الشهر الثالث
              </button>
              <button
                type="button"
                onClick={() => handleRemoveOptionalMonth3(1)}
                title="حذف الشهر الثالث الاختياري (ف1)"
                className={`px-2 py-1.5 text-[11px] font-black cursor-pointer border-r ${
                  subStage === 'm1_3' ? 'border-cyan-600 hover:bg-rose-600 text-white' : 'border-cyan-200 hover:bg-rose-100 text-rose-600'
                }`}
              >
                ✕
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleAddOptionalMonth3(1)}
              className="px-2.5 py-1.5 rounded-xl font-black text-[11px] transition-all cursor-pointer border border-dashed border-cyan-400 bg-cyan-50/70 hover:bg-cyan-100 text-cyan-800"
              title="إضافة شهر ثالث اختياري للفصل الأول (يومي + تحريري + معدل)"
            >
              + ش3 ف1
            </button>
          )}

          <button
            type="button"
            onClick={() => setSubStage('midterm')}
            className={`px-3.5 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer border ${
              subStage === 'midterm' 
                ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs' 
                : 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100 border-emerald-200'
            }`}
          >
            🌟 امتحان نصف السنة {isOral && '(شفهي+تحريري)'}
          </button>

          <button
            type="button"
            onClick={() => setSubStage('m3')}
            className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer border ${
              subStage === 'm3' 
                ? 'bg-purple-600 text-white border-purple-700 shadow-xs' 
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
            }`}
          >
            ف2: الشهر الثالث
          </button>

          <button
            type="button"
            onClick={() => setSubStage('m4')}
            className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer border ${
              subStage === 'm4' 
                ? 'bg-purple-600 text-white border-purple-700 shadow-xs' 
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
            }`}
          >
            ف2: الشهر الرابع
          </button>

          {showT2Month3 ? (
            <div className={`inline-flex items-center rounded-xl border overflow-hidden ${
              subStage === 'm2_3' ? 'bg-violet-700 text-white border-violet-800 shadow-xs' : 'bg-violet-50 text-violet-900 border-violet-300'
            }`}>
              <button
                type="button"
                onClick={() => setSubStage('m2_3')}
                className="px-2.5 py-1.5 font-black text-xs cursor-pointer"
              >
                ف2: الشهر الثالث
              </button>
              <button
                type="button"
                onClick={() => handleRemoveOptionalMonth3(2)}
                title="حذف الشهر الثالث الاختياري (ف2)"
                className={`px-2 py-1.5 text-[11px] font-black cursor-pointer border-r ${
                  subStage === 'm2_3' ? 'border-violet-600 hover:bg-rose-600 text-white' : 'border-violet-200 hover:bg-rose-100 text-rose-600'
                }`}
              >
                ✕
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleAddOptionalMonth3(2)}
              className="px-2.5 py-1.5 rounded-xl font-black text-[11px] transition-all cursor-pointer border border-dashed border-violet-400 bg-violet-50/70 hover:bg-violet-100 text-violet-800"
              title="إضافة شهر ثالث اختياري للفصل الثاني (يومي + تحريري + معدل)"
            >
              + ش3 ف2
            </button>
          )}

          <button
            type="button"
            onClick={() => setSubStage('final')}
            className={`px-3.5 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer border ${
              subStage === 'final' 
                ? 'bg-rose-600 text-white border-rose-700 shadow-xs' 
                : 'bg-rose-50 text-rose-900 hover:bg-rose-100 border-rose-200'
            }`}
          >
            🏆 الامتحان النهائي {isOral && '(شفهي+د1/د2)'}
          </button>
        </div>

        {/* طريقة حساب اليومي: جمع أو تقسيم */}
        <div className="flex items-center gap-2 bg-slate-50 p-1.5 rounded-xl border border-slate-200">
          <span className="font-bold text-slate-600 flex items-center gap-1 text-[11px]">
            <Calculator className="w-3.5 h-3.5 text-amber-600" />
            طريقة حساب اليومي:
          </span>
          <div className="inline-flex rounded-lg bg-slate-200 p-0.5 border border-slate-300">
            <button
              type="button"
              onClick={() => toggleCalcMode('average')}
              className={`px-2.5 py-0.5 rounded-md font-black text-[11px] transition-all cursor-pointer ${
                currentCalcMode === 'average'
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
              title="احتساب معدل الامتحانات اليومية تلقائياً"
            >
              ➗ التقسيم (المعدل)
            </button>
            <button
              type="button"
              onClick={() => toggleCalcMode('sum')}
              className={`px-2.5 py-0.5 rounded-md font-black text-[11px] transition-all cursor-pointer ${
                currentCalcMode === 'sum'
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
              title="جمع درجات اليومي والنشاط المباشر"
            >
              ➕ الجمع المباشر
            </button>
          </div>

          <button
            type="button"
            onClick={() => printElement('daily-grade-print-area', { title: `سجل اليومي - ${selectedSubject}`, orientation: 'landscape' })}
            className="px-3.5 py-1.5 mr-auto bg-amber-700 hover:bg-amber-800 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-95"
            title="طباعة سجل اليومي والنشاط كـ A4"
          >
            <Printer className="w-3.5 h-3.5 text-amber-200" />
            <span>طباعة سجل اليومي A4</span>
          </button>
        </div>

      </div>

      {/* 2.5. صفحة الغلاف الرسمية المنفردة لسجل اليومي */}
      <div className="hidden print:block">
        <GradeRegisterCoverPage
          registerTitle="سِجِلّ اليَوْمِي وَالأَنْشِطَةِ الصَّفِّيَّة"
          subject={selectedSubject}
          grade={selectedGrade && selectedGrade !== 'الكل' ? selectedGrade : students[0]?.currentGrade || 'الصف الدراسي'}
          section={selectedSection && selectedSection !== 'الكل' ? selectedSection : students[0]?.section || 'أ'}
          teacherName={teacherName}
          schoolName={schoolName}
        />
      </div>

      {/* 3. جدول الرصد والإدخال اليومي بخلايا مربعة ومستطيلة منحنية الزوايا مطابقة لجدول الدروس */}
      <div id="daily-grade-print-area" className="bg-white rounded-2xl border-2 border-sky-300 shadow-xl overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between text-xs font-black text-slate-800">
          <span>{schoolName || 'إدارة المدرسة'} — سجل اليومي والأنشطة الصفية</span>
          <span>المادة: <strong className="text-amber-700">{selectedSubject}</strong> • الصف: {selectedGrade || 'الكل'} ({selectedSection || 'الكل'})</span>
        </div>
        <div className="w-full overflow-x-auto grade-tile-shell">
          <table className="grade-tile-table w-full text-center border-separate border-spacing-1 text-xs min-w-[820px]">
            <thead>
              <tr className="bg-gradient-to-r from-amber-700 via-amber-600 to-orange-700 text-white font-black text-[11px]">
                <th className="py-2.5 px-1.5 rounded-xl bg-amber-800 w-9 text-center">ت</th>
                <th className="py-2.5 px-1.5 rounded-xl bg-amber-800 w-20 text-center">القيد</th>
                <th className="py-2.5 px-3 rounded-xl bg-amber-900 text-right min-w-[175px]">اسم الطالب الرباعي</th>
                
                {/* أعمدة حسب المحطة المحددة */}
                {['m1', 'm2', 'm1_3', 'm3', 'm4', 'm2_3'].includes(subStage) && (
                  <>
                    <th className="py-2 px-1 border-r border-amber-500 w-14">يومي 1</th>
                    <th className="py-2 px-1 border-r border-amber-500 w-14">يومي 2</th>
                    <th className="py-2 px-1 border-r border-amber-500 w-14">يومي 3</th>
                    <th className="py-2 px-1 border-r border-amber-500 w-14">يومي 4</th>
                    <th className="py-2 px-1 border-r border-amber-500 w-14">يومي 5</th>
                    {isOral && <th className="py-2 px-1 border-r border-amber-500 w-16 bg-amber-800/50">شفهي</th>}
                    <th className="py-2 px-1 border-r border-amber-500 w-16 bg-blue-900/50">تحريري</th>
                    <th className="py-2 px-2 border-r border-amber-500 w-24 bg-amber-950 text-amber-300 font-black">
                      درجة الشهر ({currentCalcMode === 'average' ? 'تقسيم' : 'جمع'})
                    </th>
                  </>
                )}

                {subStage === 'midterm' && (
                  <>
                    {isOral && <th className="py-2 px-2 border-r border-amber-500 w-24 bg-amber-800/60">امتحان شفهي</th>}
                    <th className="py-2 px-2 border-r border-amber-500 w-24 bg-blue-900/60">امتحان تحريري</th>
                    <th className="py-2 px-2 border-r border-amber-500 w-28 bg-emerald-950 text-emerald-300 font-black">
                      درجة نصف السنة
                    </th>
                  </>
                )}

                {subStage === 'final' && (
                  <>
                    {isOral && <th className="py-2 px-2 border-r border-amber-500 w-24 bg-amber-800/60">شفهي نهائي</th>}
                    <th className="py-2 px-2 border-r border-amber-500 w-24 bg-rose-900/60">تحريري دور 1</th>
                    <th className="py-2 px-2 border-r border-amber-500 w-24 bg-rose-900/40">تحريري دور 2</th>
                    <th className="py-2 px-2 border-r border-amber-500 w-28 bg-slate-950 text-amber-400 font-black">
                      درجة الامتحان
                    </th>
                  </>
                )}

                <th className="py-2.5 px-2 text-center w-16">بطاقة الطالب</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {students.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-slate-500 font-bold">
                    لا يوجد طلاب في هذه الشعبة.
                  </td>
                </tr>
              ) : (
                students.map((std, idx) => {
                  const mark = getStudentMark(std, selectedSubject);
                  
                  // استخراج القيم الحالية للمحطة
                  let dailyArray: number[] = [0, 0, 0, 0, 0];
                  let writtenVal: number = 0;
                  let oralVal: number = 0;
                  let monthVal: number = 0;

                  if (subStage === 'm1') {
                    dailyArray = mark.m1Daily || [0, 0, 0, 0, 0];
                    writtenVal = mark.m1Written || 0;
                    monthVal = mark.m1MonthAvg || 0;
                  } else if (subStage === 'm2') {
                    dailyArray = mark.m2Daily || [0, 0, 0, 0, 0];
                    writtenVal = mark.m2Written || 0;
                    monthVal = mark.m2MonthAvg || 0;
                  } else if (subStage === 'm1_3') {
                    dailyArray = mark.m1Month3Daily || [0, 0, 0, 0, 0];
                    writtenVal = mark.m1Month3Written || 0;
                    monthVal = Number(mark.m1Month3Avg || mark.m1Month3 || 0);
                  } else if (subStage === 'midterm') {
                    writtenVal = mark.midtermScore || 0;
                    oralVal = mark.midtermOral?.[0] || 0;
                    monthVal = mark.midtermFinalGrade || 0;
                  } else if (subStage === 'm3') {
                    dailyArray = mark.m3Daily || [0, 0, 0, 0, 0];
                    writtenVal = mark.m3Written || 0;
                    monthVal = mark.m3MonthAvg || 0;
                  } else if (subStage === 'm4') {
                    dailyArray = mark.m4Daily || [0, 0, 0, 0, 0];
                    writtenVal = mark.m4Written || 0;
                    monthVal = mark.m4MonthAvg || 0;
                  } else if (subStage === 'm2_3') {
                    dailyArray = mark.m2Month3Daily || [0, 0, 0, 0, 0];
                    writtenVal = mark.m2Month3Written || 0;
                    monthVal = Number(mark.m2Month3Avg || mark.m2Month3 || 0);
                  } else if (subStage === 'final') {
                    oralVal = mark.finalOral?.[0] || 0;
                    writtenVal = mark.finalWrittenD1 || 0;
                    monthVal = mark.finalExamTotal || 0;
                  }

                  return (
                    <tr key={std.id} className="hover:bg-amber-50/50 transition-colors">
                      {/* Seq */}
                      <td className="py-1.5 px-1 font-mono font-bold border-r border-slate-200 text-slate-600 bg-slate-50 text-[11px]">
                        {idx + 1}
                      </td>

                      {/* Record No */}
                      <td className="py-1.5 px-1 font-mono font-bold border-r border-slate-200 text-blue-900 text-[11px]">
                        #{std.recordNumber}
                      </td>

                      {/* Student Name (Clickable to view full transcript) */}
                      <td 
                        onClick={() => onSelectStudent(std)}
                        className="py-1.5 px-3 border-r border-slate-200 text-right font-black text-slate-900 cursor-pointer hover:text-amber-700 transition-colors"
                        title="انقر لعرض بطاقة درجات الطالب الكاملة"
                      >
                        <div className="flex items-center justify-between">
                          <span>{[std.firstName, std.secondName, std.thirdName, std.fourthName].filter(Boolean).join(' ').trim() || std.fullName || 'طالب'}</span>
                          <span className="text-[10px] text-amber-600 opacity-60 hover:opacity-100 flex items-center gap-0.5">
                            كشف 🔍
                          </span>
                        </div>
                      </td>

                      {/* Daily 1..5 for Monthly stages */}
                      {['m1', 'm2', 'm1_3', 'm3', 'm4', 'm2_3'].includes(subStage) && (
                        <>
                          {[0, 1, 2, 3, 4].map(dIdx => (
                            <td key={dIdx} className="py-1 px-1 border-r border-slate-200">
                              <input
                                type="number"
                                readOnly
                                min="0"
                                max="100"
                                value={dailyArray[dIdx] > 0 ? dailyArray[dIdx] : ''}
                                title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                                placeholder="—"
                                className="w-12 text-center py-1 rounded-md font-mono text-xs border border-slate-200 bg-slate-50/70 text-slate-700 cursor-default outline-none"
                              />
                            </td>
                          ))}

                          {isOral && (
                            <td className="py-1 px-1 border-r border-slate-200 bg-amber-50/40">
                              <input
                                type="number"
                                readOnly
                                min="0"
                                max="100"
                                value={oralVal > 0 ? oralVal : ''}
                                title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                                placeholder="—"
                                className="w-13 text-center py-1 rounded-md font-mono font-bold text-xs border border-amber-200 bg-amber-50/40 text-slate-700 cursor-default outline-none"
                              />
                            </td>
                          )}

                          <td className="py-1 px-1 border-r border-slate-200 bg-blue-50/30">
                            <input
                              type="number"
                              readOnly
                              min="0"
                              max="100"
                              value={writtenVal > 0 ? writtenVal : ''}
                              title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                              placeholder="—"
                              className="w-13 text-center py-1 rounded-md font-mono font-bold text-xs border border-blue-200 bg-blue-50/40 text-slate-700 cursor-default outline-none"
                            />
                          </td>

                          {/* Calculated Month Total */}
                          <td className="py-1.5 px-2 border-r border-slate-200 font-mono font-black text-amber-950 bg-amber-50/80 text-xs">
                            <span className={`inline-block px-2.5 py-0.5 rounded-lg border ${
                              monthVal >= 50 
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300' 
                                : monthVal > 0 
                                  ? 'bg-rose-100 text-rose-900 border-rose-300' 
                                  : 'text-slate-400 border-transparent'
                            }`}>
                              {monthVal > 0 ? monthVal : '—'}
                            </span>
                          </td>
                        </>
                      )}

                      {/* Midterm Stage */}
                      {subStage === 'midterm' && (
                        <>
                          {isOral && (
                            <td className="py-1 px-2 border-r border-slate-200">
                              <input
                                type="number"
                                readOnly
                                min="0"
                                max="100"
                                value={oralVal > 0 ? oralVal : ''}
                                title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                                placeholder="—"
                                className="w-16 text-center py-1 rounded-md font-mono font-bold text-xs border border-amber-300 bg-amber-50/40 text-slate-700 cursor-default outline-none"
                              />
                            </td>
                          )}

                          <td className="py-1 px-2 border-r border-slate-200">
                            <input
                              type="number"
                              readOnly
                              min="0"
                              max="100"
                              value={writtenVal > 0 ? writtenVal : ''}
                              title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                              placeholder="—"
                              className="w-16 text-center py-1 rounded-md font-mono font-bold text-xs border border-blue-300 bg-blue-50/40 text-slate-700 cursor-default outline-none"
                            />
                          </td>

                          <td className="py-1.5 px-2 border-r border-slate-200 font-mono font-black text-emerald-950 bg-emerald-50">
                            <span className={`inline-block px-3 py-1 rounded-lg border text-xs font-black ${
                              monthVal >= 50 
                                ? 'bg-emerald-200 text-emerald-950 border-emerald-400' 
                                : monthVal > 0 
                                  ? 'bg-rose-100 text-rose-900 border-rose-300' 
                                  : 'text-slate-400 border-transparent'
                            }`}>
                              {monthVal > 0 ? monthVal : '—'}
                            </span>
                          </td>
                        </>
                      )}

                      {/* Final Exam Stage */}
                      {subStage === 'final' && (
                        <>
                          {isOral && (
                            <td className="py-1 px-2 border-r border-slate-200">
                              <input
                                type="number"
                                readOnly
                                min="0"
                                max="100"
                                value={oralVal > 0 ? oralVal : ''}
                                title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                                placeholder="—"
                                className="w-16 text-center py-1 rounded-md font-mono font-bold text-xs border border-amber-300 bg-amber-50/40 text-slate-700 cursor-default outline-none"
                              />
                            </td>
                          )}

                          <td className="py-1 px-2 border-r border-slate-200">
                            <input
                              type="number"
                              readOnly
                              min="0"
                              max="100"
                              value={writtenVal > 0 ? writtenVal : ''}
                              title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                              placeholder="—"
                              className="w-16 text-center py-1 rounded-md font-mono font-bold text-xs border border-rose-300 bg-rose-50/40 text-slate-700 cursor-default outline-none"
                            />
                          </td>

                          <td className="py-1 px-2 border-r border-slate-200">
                            <input
                              type="number"
                              readOnly
                              min="0"
                              max="100"
                              value={mark.finalWrittenD2 && mark.finalWrittenD2 > 0 ? mark.finalWrittenD2 : ''}
                              title="رصد وتعديل الدرجات محصور بتطبيق الأستاذ فقط"
                              placeholder="—"
                              className="w-16 text-center py-1 rounded-md font-mono font-bold text-xs border border-purple-300 bg-purple-50/40 text-slate-700 cursor-default outline-none"
                            />
                          </td>

                          <td className="py-1.5 px-2 border-r border-slate-200 font-mono font-black text-slate-900 bg-slate-50">
                            <span className={`inline-block px-3 py-1 rounded-lg border text-xs font-black ${
                              monthVal >= 50 
                                ? 'bg-emerald-200 text-emerald-950 border-emerald-400' 
                                : monthVal > 0 
                                  ? 'bg-rose-100 text-rose-900 border-rose-300' 
                                  : 'text-slate-400 border-transparent'
                            }`}>
                              {monthVal > 0 ? monthVal : '—'}
                            </span>
                          </td>
                        </>
                      )}

                      {/* Action to open Modal */}
                      <td className="py-1.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => onSelectStudent(std)}
                          className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer transition-colors"
                          title="عرض بطاقة درجات الطالب الكاملة"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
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
