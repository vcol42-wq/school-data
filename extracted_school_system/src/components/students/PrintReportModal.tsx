import React from 'react';
import { Printer, X } from 'lucide-react';
import { Student, AppConfig } from '../../types';
import { printElement } from '../../utils/printHelper';
import { normalizeArabic } from '../../utils/syncService';

interface PrintReportModalProps {
  student: Student | null;
  config: AppConfig;
  onClose: () => void;
}

const PRIMARY_SUBJECTS = [
  'التربية الإسلامية',
  'اللغة العربية',
  'اللغة الإنكليزية',
  'الرياضيات',
  'العلوم',
  'الاجتماعيات',
  'التربية الأخلاقية',
  'التربية الفنية',
  'النشاط البدني'
];

const SECONDARY_SUBJECTS = [
  'التربية الإسلامية',
  'اللغة العربية',
  'اللغة الإنكليزية',
  'الرياضيات',
  'الاجتماعيات',
  'الفيزياء',
  'الكيمياء',
  'الأحياء',
  'الحاسوب',
  'التربية الأخلاقية',
  'التربية الفنية',
  'النشاط البدني'
];

export const PrintReportModal: React.FC<PrintReportModalProps> = ({
  student,
  config,
  onClose
}) => {
  if (!student) return null;

  const baseSubjects = config.schoolStage === 'primary' ? PRIMARY_SUBJECTS : SECONDARY_SUBJECTS;
  const savedRaw = localStorage.getItem('diyala_school_grade_subjects');
  let customSubs: string[] = [];
  try {
    const parsed = savedRaw ? JSON.parse(savedRaw) : [];
    if (Array.isArray(parsed) && parsed.length >= 4) customSubs = parsed;
  } catch {}
  const historySubs = (student.marksHistory || []).map(m => m.subject).filter(Boolean);
  const allSubjects = Array.from(new Set([...(customSubs.length >= 4 ? customSubs : baseSubjects), ...historySubs]));

  const rows = allSubjects.map(subj => {
    const norm = normalizeArabic(subj);
    const m = (student.marksHistory || []).find(x => normalizeArabic(x.subject) === norm);
    const t1 = Number(m?.term1Avg || 0);
    const mid = Number(m?.midtermFinalGrade || m?.midterm || 0);
    const t2 = Number(m?.term2Avg || 0);
    const annual = Number(m?.annualAverage || 0);
    const d1 = Number(m?.finalWrittenD1 || m?.final || 0);
    const d2 = m?.finalWrittenD2 !== null && m?.finalWrittenD2 !== undefined ? Number(m.finalWrittenD2) : 0;
    const finalD1 = d1 > 0
      ? (annual > 0 ? Math.round((annual + d1) / 2) : d1)
      : (d2 === 0 ? Number(m?.finalGrade || m?.total || 0) : 0);
    const finalD2 = d2 > 0
      ? (annual > 0 ? Math.round((annual + d2) / 2) : d2)
      : 0;
    const effective = finalD2 > 0 ? finalD2 : (finalD1 > 0 ? finalD1 : annual);
    return { subj, t1, mid, t2, annual, d1, finalD1, d2, finalD2, effective };
  });

  const scoredRows = rows.filter(r => r.effective > 0);
  const totalSum = scoredRows.reduce((acc, r) => acc + r.effective, 0);
  const avgScore = scoredRows.length > 0 ? Math.round(totalSum / scoredRows.length) : 0;

  const cleanFullName = [student.firstName, student.secondName, student.thirdName, student.fourthName, student.titleName]
    .filter(v => v && v.trim() !== '' && v.trim() !== 'لا يوجد')
    .join(' ');
  const cleanCodeOrRec = student.studentCode || (student.recordNumber && student.recordNumber !== 'لا يوجد' ? student.recordNumber : '—');

  const handlePrint = () => {
    printElement('student-print-document', {
      title: `بطاقة درجات الطالب - ${cleanFullName}`,
      orientation: 'portrait'
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto no-print-modal">
      <div className="bg-white text-slate-900 rounded-2xl p-6 sm:p-8 max-w-3xl w-full shadow-2xl space-y-5 my-8 border-2 border-slate-300 font-amiri" id="student-print-document">

        {/* Header Universal School Letterhead (ONLY School Name) */}
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
          <div className="text-right text-xs font-bold space-y-1">
            <p className="font-black text-xl text-slate-950">{config.schoolName || 'إدارة المدرسة'}</p>
            {config.managerName && <p className="text-slate-600">الإدارة: {config.managerName}</p>}
          </div>

          <div className="text-center space-y-1">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-900 text-amber-300 flex items-center justify-center font-black text-xl shadow">
              🎓
            </div>
            <span className="text-xs font-black tracking-wide text-slate-950 block">بطاقة الدرجات المدرسية العامة</span>
          </div>

          <div className="text-left text-xs font-mono space-y-1 font-bold">
            <p>الرمز: {cleanCodeOrRec}</p>
            <p>التاريخ: {new Date().toLocaleDateString('ar')}</p>
          </div>
        </div>

        {/* Student Info Box */}
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300 grid grid-cols-2 gap-2.5 text-xs">
          <p className="font-bold"><strong>اسم الطالب:</strong> <span className="font-black text-slate-950">{cleanFullName}</span></p>
          <p className="font-bold"><strong>الصف والشعبة:</strong> <span className="font-black">{student.currentGrade} ({student.section})</span></p>
          <p className="font-bold"><strong>الرمز / القيد:</strong> <span className="font-mono font-black">{cleanCodeOrRec}</span></p>
          <p className="font-bold"><strong>المعدل العام:</strong> <span className="font-mono font-black text-emerald-800">{avgScore > 0 ? `${avgScore}%` : '—'}</span></p>
        </div>

        {/* Full Subjects Grades Table (ALL Subjects at Once in Circulated Iraqi Order — Rounded Tile Cells) */}
        <div className="overflow-x-auto grade-tile-shell">
          <h4 className="font-black text-xs mb-2 border-r-4 border-emerald-600 pr-2 text-slate-900">كشف درجات جميع المواد الدراسية ({rows.length} مادة):</h4>
          <table className="grade-tile-table data-grid w-full text-center border-separate border-spacing-1 text-[11px]">
            <thead>
              <tr className="bg-gradient-to-r from-sky-900 via-indigo-900 to-slate-900 text-white font-black">
                <th className="py-2 px-2.5 rounded-xl bg-sky-900 text-right">المادة الدراسية</th>
                <th className="py-2 px-1 rounded-xl bg-blue-900">معدل ف1</th>
                <th className="py-2 px-1 rounded-xl bg-emerald-900">نصف السنة</th>
                <th className="py-2 px-1 rounded-xl bg-purple-900">معدل ف2</th>
                <th className="py-2 px-1 rounded-xl bg-amber-700 text-amber-100">السعي السنوي</th>
                <th className="py-2 px-1 rounded-xl bg-rose-900">آخر السنة د1</th>
                <th className="py-2 px-1 rounded-xl bg-emerald-700 text-white">النهائية د1</th>
                <th className="py-2 px-1 rounded-xl bg-violet-900">إكمال د2</th>
                <th className="py-2 px-1 rounded-xl bg-indigo-700 text-white">النهائية د2</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.subj + i}>
                  <td className="py-1.5 px-2.5 font-black text-right text-slate-900">{r.subj}</td>
                  <td className="py-1.5 px-1 font-mono font-bold text-slate-800">{r.t1 > 0 ? r.t1 : '—'}</td>
                  <td className="py-1.5 px-1 font-mono font-bold text-emerald-900">{r.mid > 0 ? r.mid : '—'}</td>
                  <td className="py-1.5 px-1 font-mono font-bold text-slate-800">{r.t2 > 0 ? r.t2 : '—'}</td>
                  <td className="py-1.5 px-1 font-mono font-black text-amber-950 bg-amber-50">{r.annual > 0 ? r.annual : '—'}</td>
                  <td className="py-1.5 px-1 font-mono font-bold text-slate-800">{r.d1 > 0 ? r.d1 : '—'}</td>
                  <td className={`py-1.5 px-1 font-mono font-black ${r.finalD1 > 0 && r.finalD1 < 50 ? 'text-rose-700 bg-rose-50' : 'text-emerald-800 bg-emerald-50/60'}`}>
                    {r.finalD1 > 0 ? r.finalD1 : '—'}
                  </td>
                  <td className="py-1.5 px-1 font-mono font-bold text-slate-800">{r.d2 > 0 ? r.d2 : '—'}</td>
                  <td className={`py-1.5 px-1 font-mono font-black ${r.finalD2 > 0 && r.finalD2 < 50 ? 'text-rose-700 bg-rose-50' : 'text-indigo-800 bg-indigo-50/60'}`}>
                    {r.finalD2 > 0 ? r.finalD2 : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-black">
                <td colSpan={4} className="py-2 px-2.5 text-right bg-slate-100 text-slate-900">المجموع والمعدل العام:</td>
                <td colSpan={2} className="py-2 px-2 font-mono bg-amber-50 text-amber-950">المجموع: {totalSum > 0 ? totalSum : '—'}</td>
                <td colSpan={3} className="py-2 px-2 font-mono bg-emerald-50 text-emerald-900">المعدل: {avgScore > 0 ? `${avgScore}%` : '—'}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Manager Signature Line */}
        <div className="pt-5 flex justify-between items-end text-xs">
          <div className="text-right space-y-1">
            <p className="font-bold">ملاحظات الإدارة:</p>
            <p className="text-slate-700 font-bold">{student.healthStatus || 'مستمر بالدوام ومستوفٍ للشروط'}</p>
          </div>

          <div className="text-center space-y-1">
            <p className="font-bold text-slate-800">توقيع مدير المدرسة والختم:</p>
            <p className="font-black text-sm text-slate-950">{config.managerName || 'مدير المدرسة'}</p>
            <p className="text-[10px] text-slate-500">التوقيع والختم الرسمي</p>
          </div>
        </div>

        {/* Print & Close Controls */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 no-print">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-black border-2 border-slate-300 cursor-pointer"
          >
            إغلاق
          </button>
          <button
            onClick={handlePrint}
            className="px-6 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black hover:bg-emerald-700 flex items-center gap-1.5 shadow-md cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة بطاقة الدرجات الرسمية 🖨️</span>
          </button>
        </div>

      </div>
    </div>
  );
};
