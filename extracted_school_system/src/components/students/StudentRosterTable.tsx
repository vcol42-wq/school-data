import React from 'react';
import { Maximize2, Printer, RotateCcw, FileText, Award, Edit2, Phone, MapPin, Building2, BookOpen, Trash2, User, Smartphone } from 'lucide-react';
import { Student } from '../../types';
import { UNKNOWN_FIELD_LABEL, isUnknownFieldValue } from '../../utils/syncEngine';

interface StudentRosterTableProps {
  activeTab: 'active' | 'archive';
  viewMode?: 'table' | 'cards';
  filteredStudents: Student[];
  recentPhoneChangesByStudent?: Record<string, { oldName?: string; type: string; timestamp: number }>;
  onSelectDetail: (student: Student) => void;
  onSelectPrint: (student: Student) => void;
  onRestore: (studentId: string) => void;
  onUpdateStatus: (studentId: string, status: Student['status']) => void;
  onSelectTranscript: (student: Student) => void;
  onUpdateStudent?: (student: Student) => void;
  onDeleteStudent?: (studentId: string, name: string) => void;
}

export const StudentRosterTable: React.FC<StudentRosterTableProps> = ({
  activeTab,
  viewMode = 'table',
  filteredStudents,
  recentPhoneChangesByStudent,
  onSelectDetail,
  onSelectPrint,
  onRestore,
  onUpdateStatus,
  onSelectTranscript,
  onUpdateStudent,
  onDeleteStudent
}) => {
  const displayOrUnknown = (v?: string) => (isUnknownFieldValue(v) ? UNKNOWN_FIELD_LABEL : String(v || '').trim());

  if (viewMode === 'cards' && activeTab === 'active') {
    return (
      <div className="space-y-3">
        {filteredStudents.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-slate-300 p-12 text-center text-slate-500 font-black text-sm">
            لا يوجد طلاب مستمرون مطابقون لخيارات البحث أو الفلترة.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredStudents.map((std, idx) => {
              const fullName = [std.firstName, std.secondName, std.thirdName, std.fourthName, std.titleName].filter(Boolean).join(' ').trim();
              const recDisplay = displayOrUnknown(std.recordNumber);
              const motherDisplay = displayOrUnknown(std.motherName);
              const natDisplay = displayOrUnknown(std.nationalCardNumber);
              const phoneDisplay = displayOrUnknown(std.guardianPhone);
              const marksCount = std.marksHistory ? std.marksHistory.length : 0;
              const phoneChange = recentPhoneChangesByStudent?.[std.id] || (std.recordNumber ? recentPhoneChangesByStudent?.[std.recordNumber] : undefined);

              return (
                <div
                  key={std.id}
                  className={`bg-white rounded-2xl border-2 shadow-md hover:shadow-lg transition-all overflow-hidden flex flex-col justify-between ${
                    phoneChange ? 'border-emerald-500 ring-2 ring-emerald-200' : 'border-slate-300 hover:border-emerald-500'
                  }`}
                >
                  {/* Top Bar */}
                  <div className="bg-gradient-to-l from-emerald-700 to-emerald-800 text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-amber-400 text-slate-950 font-mono font-black text-xs flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      {std.studentCode && (
                        <span className="px-1.5 py-0.5 rounded bg-white/15 border border-white/25 font-mono text-[10px] font-black text-amber-200 shrink-0">
                          {std.studentCode}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectDetail(std)}
                        className="font-black text-xs text-right truncate hover:text-amber-300 cursor-pointer"
                        title={phoneChange?.oldName ? `عُدّل من الهاتف — الاسم السابق: ${phoneChange.oldName}` : 'عرض وتعديل ملف الطالب'}
                      >
                        {fullName}
                      </button>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {phoneChange && (
                        <span
                          className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[9.5px] font-black flex items-center gap-0.5"
                          title={phoneChange.oldName ? `الاسم السابق: ${phoneChange.oldName}` : 'جديد من هاتف المدير'}
                        >
                          <Smartphone className="w-3 h-3" />
                          <span>{phoneChange.type === 'added' ? 'جديد' : 'مُعدّل'}</span>
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-lg bg-white/15 border border-white/25 text-[10px] font-black">
                        {std.currentGrade} ({std.section})
                      </span>
                    </div>
                  </div>

                  {/* Privacy-Safe Educational Fields Grid (No visible mother name, national ID, or phone!) */}
                  <div className="p-3.5 grid grid-cols-2 gap-2 text-[11px] bg-amber-50/30">
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <div className="text-[10px] text-slate-500 font-bold">رقم القيد</div>
                      <div className={`font-mono font-black mt-0.5 ${isUnknownFieldValue(std.recordNumber) ? 'text-amber-700' : 'text-blue-900'}`}>
                        {recDisplay}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <div className="text-[10px] text-slate-500 font-bold">الصف / الشعبة</div>
                      <div className="font-black mt-0.5 truncate text-slate-900">
                        {std.currentGrade} ({std.section})
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <div className="text-[10px] text-slate-500 font-bold">التمييز والملف</div>
                      <div className="font-black mt-0.5 truncate text-indigo-800">
                        {std.disambiguationMark ? `علامة تمييز (${std.disambiguationMark})` : 'محفوظ بالملف 🔒'}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <div className="text-[10px] text-slate-500 font-bold">المواد المسجّلة</div>
                      <div className="font-mono font-black mt-0.5 truncate text-emerald-900">
                        {marksCount} مادة
                      </div>
                    </div>
                  </div>

                  {/* Footer Actions */}
                  <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-full font-black text-[10.5px] border ${
                      (std.absencesCount || 0) === 0
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-rose-100 text-rose-800 border-rose-300'
                    }`}>
                      الغيابات: {std.absencesCount || 0}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectTranscript(std)}
                        className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-black text-[10.5px] flex items-center gap-1 cursor-pointer"
                      >
                        <Award className="w-3 h-3" />
                        <span>{marksCount > 0 ? `${marksCount} مادة` : 'الدرجات'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectDetail(std)}
                        title="تعديل ملف الطالب"
                        className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectPrint(std)}
                        title="طباعة"
                        className="p-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-600 text-emerald-900 hover:text-white cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      {onDeleteStudent && (
                        <button
                          type="button"
                          onClick={() => onDeleteStudent(std.id, `${std.firstName} ${std.secondName}`)}
                          title="حذف"
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="data-grid-shell bg-white rounded-2xl border-2 border-slate-400 shadow-xl overflow-hidden">
      <div id="students-roster-scroll-container" className="w-full">
        {activeTab === 'active' ? (
          <table className="data-grid w-full text-center border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white font-black border-b-3 border-amber-400 text-xs">
                <th className="py-2.5 px-1.5 border-r border-slate-700 w-8 text-center whitespace-nowrap text-amber-300">ت</th>
                <th className="py-2.5 px-1 border-r border-slate-700 w-16 text-center whitespace-nowrap">رقم القيد</th>
                <th className="py-2.5 px-1 border-r border-slate-700 w-14 text-center whitespace-nowrap bg-slate-800 text-amber-300">الصفحة</th>
                <th className="py-2.5 px-1.5 border-r border-slate-700 w-20 text-center whitespace-nowrap">الصف</th>
                <th className="py-2.5 px-1 border-r border-slate-700 w-12 text-center whitespace-nowrap">الشعبة</th>
                <th className="py-2.5 px-2 border-r border-slate-700 text-right whitespace-nowrap text-white">اسم الطالب الرباعي</th>
                <th className="py-2.5 px-1.5 border-r border-slate-700 text-center whitespace-nowrap text-emerald-200">الخصوصية / التمييز</th>
                <th className="py-2.5 px-1 border-r border-slate-700 text-center whitespace-nowrap w-20 bg-slate-800 text-amber-200">النتيجة</th>
                <th className="py-2.5 px-1.5 border-r border-slate-700 text-center whitespace-nowrap w-20">الدرجات</th>
                <th className="py-2.5 px-1 border-r border-slate-700 text-center whitespace-nowrap w-16 text-rose-300">الغيابات</th>
                <th className="py-2.5 px-1.5 text-center whitespace-nowrap w-24 text-amber-300">التحكم والطباعة</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-slate-300 text-xs font-bold">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-500 font-bold">
                    لا يوجد طلاب مستمرون مطابقون لخيارات البحث أو الفلترة.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((std, idx) => {
                  const marksCount = std.marksHistory ? std.marksHistory.length : 0;
                  const currentRes = std.currentResult || (std.marksHistory && std.marksHistory.length > 0 ? (std.marksHistory.every(m => (m.finalGrade || 0) >= 50) ? 'ناجح' : 'مكمل') : 'مستمر');
                  const phoneChange = recentPhoneChangesByStudent?.[std.id] || (std.recordNumber ? recentPhoneChangesByStudent?.[std.recordNumber] : undefined);

                  return (
                    <tr key={std.id} className={`transition-colors border-b border-slate-300 ${phoneChange ? 'bg-emerald-50/75 hover:bg-emerald-100/80' : 'hover:bg-amber-50/70'}`}>
                      <td className="py-2 px-1 font-mono font-black text-slate-950 border-r-2 border-slate-300 text-center whitespace-nowrap bg-slate-100">
                        {idx + 1}
                      </td>
                      <td className="py-1 px-0.5 border-r-2 border-slate-300 font-mono font-black text-center whitespace-nowrap bg-blue-50/40">
                        <input
                          type="text"
                          value={isUnknownFieldValue(std.recordNumber) ? '' : std.recordNumber}
                          onChange={(e) => onUpdateStudent && onUpdateStudent({ ...std, recordNumber: e.target.value.trim() || UNKNOWN_FIELD_LABEL })}
                          placeholder="لا يوجد"
                          className={`w-16 text-center py-0.5 px-0.5 rounded font-mono font-black text-xs bg-white border focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                            isUnknownFieldValue(std.recordNumber) ? 'border-amber-300 text-amber-700 placeholder:text-amber-600/80' : 'border-blue-300 text-blue-950'
                          }`}
                          title="تعديل رقم القيد المباشر (فارغ = لا يوجد)"
                        />
                      </td>
                      <td className="py-1 px-0.5 border-r-2 border-slate-300 font-mono text-center whitespace-nowrap bg-emerald-50/60 font-black">
                        <input
                          type="text"
                          value={isUnknownFieldValue(std.registerPageNumber) ? '' : std.registerPageNumber}
                          onChange={(e) => onUpdateStudent && onUpdateStudent({ ...std, registerPageNumber: e.target.value.trim() || UNKNOWN_FIELD_LABEL })}
                          placeholder="لا يوجد"
                          className={`w-14 text-center py-0.5 px-0.5 rounded font-mono font-black text-xs bg-white border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                            isUnknownFieldValue(std.registerPageNumber) ? 'border-amber-300 text-amber-700 placeholder:text-amber-600/80' : 'border-emerald-300 text-emerald-950'
                          }`}
                          title="تعديل رقم الصفحة المباشر (فارغ = لا يوجد)"
                        />
                      </td>
                      <td className="py-2 px-1 border-r-2 border-slate-300 font-black text-center whitespace-nowrap text-slate-850">
                        {std.currentGrade}
                      </td>
                      <td className="py-2 px-1 border-r-2 border-slate-300 font-black text-center whitespace-nowrap text-indigo-950 bg-indigo-50/40">
                        {std.section}
                      </td>
                      <td
                        onClick={() => onSelectDetail(std)}
                        className="py-2 px-2 border-r-2 border-slate-300 font-black text-slate-950 text-right whitespace-nowrap text-xs cursor-pointer hover:text-blue-700 hover:bg-blue-50 transition-all"
                        title={phoneChange?.oldName ? `عُدّل من الهاتف — الاسم السابق: ${phoneChange.oldName}` : 'انقر لعرض ملف ومعلومات الطالب المفصلة'}
                      >
                        <div className="flex items-center gap-1.5 justify-start">
                          {std.studentCode && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono text-[10px] font-black shrink-0">
                              {std.studentCode}
                            </span>
                          )}
                          <span>{[std.firstName, std.secondName, std.thirdName, std.fourthName, std.titleName].filter(v => v && !isUnknownFieldValue(v)).join(' ')}</span>
                          {std.disambiguationMark && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-900 border border-indigo-300 text-[10px] font-black">
                              ({std.disambiguationMark})
                            </span>
                          )}
                          {phoneChange && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9.5px] font-black shadow-2xs"
                              title={phoneChange.oldName ? `الاسم السابق: ${phoneChange.oldName}` : 'تمت إضافته من هاتف المدير'}
                            >
                              <Smartphone className="w-2.5 h-2.5" />
                              <span>{phoneChange.type === 'added' ? 'جديد من الهاتف' : 'عُدّل من الهاتف'}</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td
                        onClick={() => onSelectDetail(std)}
                        className="py-2 px-2 border-r-2 border-slate-300 text-center whitespace-nowrap text-xs cursor-pointer hover:bg-purple-50 transition-all"
                        title="اسم الأم محفوظ بخصوصية داخل ملف الطالب (انقر لفتح الملف)"
                      >
                        {std.disambiguationMark ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10.5px] font-black">
                            علامة تمييز ({std.disambiguationMark})
                          </span>
                        ) : isUnknownFieldValue(std.motherName) ? (
                          <span className="text-amber-700 font-bold text-[10.5px]">ناقص بالملف</span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-bold">
                            محفوظ بالملف 🔒
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-1 border-r-2 border-slate-300 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full font-black text-[11px] shadow-xs ${
                          currentRes === 'ناجح' 
                            ? 'bg-emerald-600 text-white' 
                            : currentRes === 'مكمل' 
                              ? 'bg-amber-500 text-slate-950' 
                              : 'bg-slate-200 text-slate-800'
                        }`}>
                          {currentRes}
                        </span>
                      </td>
                      <td className="py-1.5 px-1 border-r-2 border-slate-300 text-center whitespace-nowrap">
                        <button
                          onClick={() => onSelectTranscript(std)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded font-black text-[11px] transition-all cursor-pointer ${
                            marksCount > 0 
                              ? 'bg-emerald-100 text-emerald-950 border border-emerald-400 hover:bg-emerald-200' 
                              : 'bg-amber-50 text-amber-900 border border-amber-400 hover:bg-amber-100'
                          }`}
                          title="عرض سجل الدرجات"
                        >
                          <Award className="w-3 h-3 text-emerald-700" />
                          <span>{marksCount > 0 ? `${marksCount} مادة` : 'الدرجات'}</span>
                        </button>
                      </td>
                      <td className="py-2 px-1 border-r-2 border-slate-300 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full font-black text-[11px] border ${
                          (std.absencesCount || 0) === 0 
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300' 
                            : (std.absencesCount || 0) > 6 
                              ? 'bg-rose-100 text-rose-800 border-rose-300 font-black' 
                              : 'bg-amber-100 text-amber-800 border-amber-300'
                        }`}>
                          {std.absencesCount || 0} غ
                        </span>
                      </td>
                      <td className="py-1.5 px-1 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => onSelectDetail(std)}
                            title="تفاصيل الطالب"
                            className="p-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-all cursor-pointer"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onSelectPrint(std)}
                            title="طباعة وثيقة وسجل الطالب"
                            className="p-1 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white border border-emerald-300 transition-all cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {onDeleteStudent && (
                            <button
                              onClick={() => onDeleteStudent(std.id, `${std.firstName} ${std.secondName}`)}
                              title="حذف الطالب نهائياً من السجل"
                              className="p-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white border border-rose-300 transition-all cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        ) : (
          /* Former Students Archive Table */
          <table className="data-grid w-full text-center border-collapse text-xs">
            <thead>
              <tr className="bg-gradient-to-r from-rose-800 via-rose-700 to-amber-700 text-white font-black border-b-2 border-rose-400 text-xs">
                <th className="py-2.5 px-2 border-r border-rose-600 w-8 text-center whitespace-nowrap">ت</th>
                <th className="py-2.5 px-2 border-r border-rose-600 text-right whitespace-nowrap">اسم الطالب الكامل</th>
                <th className="py-2.5 px-1.5 border-r border-rose-600 text-center whitespace-nowrap w-16">القيد</th>
                <th className="py-2.5 px-1.5 border-r border-rose-600 text-center whitespace-nowrap w-14">الصفحة</th>
                <th className="py-2.5 px-2 border-r border-rose-600 text-center whitespace-nowrap w-24">الصف والشعبة</th>
                <th className="py-2.5 px-1.5 border-r border-rose-600 text-center whitespace-nowrap w-16">النتيجة</th>
                <th className="py-2.5 px-2 border-r border-rose-600 text-center whitespace-nowrap w-24">سبب الأرشفة</th>
                <th className="py-2.5 px-2 border-r border-rose-600 text-center whitespace-nowrap w-24">المدرسة المنقول إليها</th>
                <th className="py-2.5 px-2 w-20 text-center whitespace-nowrap">التحكم</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs font-medium">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 font-bold">
                    أرشيف الطلاب فارغ أو لا توجد نتائج مطابقة للبحث.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((std, idx) => {
                  return (
                    <tr key={std.id} className="hover:bg-rose-50/60 transition-colors">
                      <td className="py-2 px-1 font-mono font-black text-slate-950 border-r border-slate-200 text-center whitespace-nowrap bg-slate-50">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-2 border-r border-slate-200 font-black text-slate-950 text-right whitespace-nowrap text-xs">
                        {[std.firstName, std.secondName, std.thirdName, std.fourthName].filter(Boolean).join(' ')}
                      </td>
                      <td className="py-2 px-1.5 border-r border-slate-200 font-mono font-black text-blue-900 text-center whitespace-nowrap">
                        #{std.recordNumber}
                      </td>
                      <td className="py-2 px-1.5 border-r border-slate-200 font-mono text-center whitespace-nowrap text-amber-900 font-bold">
                        ص {std.registerPageNumber || '1'}
                      </td>
                      <td className="py-2 px-2 border-r border-slate-200 font-black text-slate-800 text-center whitespace-nowrap">
                        {std.currentGrade} ({std.section})
                      </td>
                      <td className="py-2 px-1.5 border-r border-slate-200 text-center whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded font-black text-[11px] bg-slate-100 text-slate-800">
                          {std.currentResult || std.previousYearResult || '—'}
                        </span>
                      </td>
                      <td className="py-2 px-2 border-r border-slate-200 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full font-black text-[11px] border shadow-xs ${
                          std.status === 'متخرج' || std.promotionDestination === 'تخرج'
                            ? 'bg-amber-100 text-amber-950 border-amber-300' 
                            : std.status === 'مفصول' || std.promotionDestination === 'فصل'
                              ? 'bg-rose-100 text-rose-950 border-rose-300'
                              : 'bg-indigo-100 text-indigo-950 border-indigo-300'
                        }`}>
                          {std.promotionDestination || std.status}
                        </span>
                      </td>
                      <td className="py-2 px-2 border-r border-slate-200 text-center whitespace-nowrap text-slate-700 font-bold">
                        {std.previousSchool || '—'}
                      </td>
                      <td className="py-1.5 px-2">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => onRestore(std.id)}
                            title="إعادة القيد من الأرشيف إلى الطلاب المستمرين بالدراسة"
                            className="p-1 rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-600 hover:text-white transition-all cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onSelectDetail(std)}
                            title="عرض وتعديل ملف الطالب الشامل"
                            className="p-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white transition-all cursor-pointer"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onSelectPrint(std)}
                            title="طباعة وثيقة وسجل الطالب"
                            className="p-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white transition-all cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
