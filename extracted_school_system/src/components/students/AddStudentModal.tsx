import React, { useEffect, useRef } from 'react';
import { X, UserPlus, CheckCircle2, AlertCircle } from 'lucide-react';
import { Student } from '../../types';
import { Portal } from '../common/Portal';

interface AddStudentModalProps {
  isOpen: boolean;
  onClose: () => void;
  newStudent: Partial<Student>;
  setNewStudent: React.Dispatch<React.SetStateAction<Partial<Student>>>;
  onSubmit: (e: React.FormEvent, keepOpen?: boolean) => void;
  feedback?: { type: 'success' | 'error'; text: string } | null;
  focusTrigger?: number;
}

export const AddStudentModal: React.FC<AddStudentModalProps> = ({
  isOpen,
  onClose,
  newStudent,
  setNewStudent,
  onSubmit,
  feedback,
  focusTrigger = 0
}) => {
  const firstNameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => {
        firstNameRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, focusTrigger]);

  if (!isOpen) return null;

  const previewFullName = [
    newStudent.firstName,
    newStudent.secondName,
    newStudent.thirdName,
    newStudent.fourthName,
    newStudent.titleName
  ].filter(Boolean).join(' ').trim();

  return (
    <Portal>
      <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4">
      <form 
        onSubmit={(e) => onSubmit(e, false)} 
        className="modal-surface bg-slate-100 border-2 border-emerald-600 rounded-3xl p-5 md:p-6 max-w-3xl w-full shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto text-slate-900 dir-rtl"
      >
        {/* Top Executive Header */}
        <div className="flex items-center justify-between bg-emerald-700 text-white rounded-2xl px-4 py-3 shadow-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center">
              <UserPlus className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="text-base font-black">إضافة طالب جديد لسجل المدرسة</h3>
              <p className="text-[11px] text-emerald-100 font-bold">
                {previewFullName ? `الاسم الكامل: ${previewFullName}` : 'أي حقل اختياري يُترك فارغاً يُحفظ تلقائياً بعبارة «لا يوجد» بدون توليد وهمي'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border-2 text-xs font-black flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                : 'bg-rose-50 border-rose-400 text-rose-950'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Zone 1: الاسم الرباعي واللقب (Emerald Zone) */}
        <div className="bg-white rounded-2xl p-4 border-2 border-emerald-300 shadow-sm space-y-3">
          <div className="text-xs font-black text-emerald-900 border-b border-emerald-100 pb-1.5">
            1. الاسم الكامل واسم الأم للطالب (الاسم الثلاثي واسم الأم مطلوبة إلزامياً *)
          </div>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5 text-xs">
            <div>
              <label className="block font-black text-slate-800 mb-1">الاسم الأول <span className="text-rose-600">*</span></label>
              <input
                ref={firstNameRef}
                type="text"
                required
                value={newStudent.firstName || ''}
                onChange={e => setNewStudent(p => ({ ...p, firstName: e.target.value }))}
                placeholder="مثال: علي"
                className="w-full p-2.5 rounded-xl border-2 border-slate-300 bg-white text-slate-950 font-black focus:border-emerald-600 outline-none"
              />
            </div>
            <div>
              <label className="block font-black text-slate-800 mb-1">اسم الأب <span className="text-rose-600">*</span></label>
              <input
                type="text"
                required
                value={newStudent.secondName || ''}
                onChange={e => setNewStudent(p => ({ ...p, secondName: e.target.value }))}
                placeholder="مثال: محمد"
                className="w-full p-2.5 rounded-xl border-2 border-slate-300 bg-white text-slate-950 font-black focus:border-emerald-600 outline-none"
              />
            </div>
            <div>
              <label className="block font-black text-slate-800 mb-1">اسم الجد <span className="text-rose-600">*</span></label>
              <input
                type="text"
                required
                value={newStudent.thirdName || ''}
                onChange={e => setNewStudent(p => ({ ...p, thirdName: e.target.value }))}
                placeholder="مثال: حسن"
                className="w-full p-2.5 rounded-xl border-2 border-slate-300 bg-white text-slate-950 font-black focus:border-emerald-600 outline-none"
              />
            </div>
            <div>
              <label className="block font-black text-purple-900 mb-1">اسم الأم <span className="text-rose-600">*</span></label>
              <input
                type="text"
                required
                value={newStudent.motherName || ''}
                onChange={e => setNewStudent(p => ({ ...p, motherName: e.target.value }))}
                placeholder="إلزامي"
                className="w-full p-2.5 rounded-xl border-2 border-purple-300 bg-white text-purple-950 font-black focus:border-purple-600 outline-none"
              />
            </div>
            <div>
              <label className="block font-black text-slate-700 mb-1">اسم والد الجد</label>
              <input
                type="text"
                value={newStudent.fourthName || ''}
                onChange={e => setNewStudent(p => ({ ...p, fourthName: e.target.value }))}
                placeholder="لا يوجد"
                className="w-full p-2.5 rounded-xl border-2 border-slate-300 bg-white text-slate-950 font-black focus:border-emerald-600 outline-none"
              />
            </div>
            <div>
              <label className="block font-black text-slate-700 mb-1">اللقب</label>
              <input
                type="text"
                value={newStudent.titleName || ''}
                onChange={e => setNewStudent(p => ({ ...p, titleName: e.target.value }))}
                placeholder="لا يوجد"
                className="w-full p-2.5 rounded-xl border-2 border-slate-300 bg-white text-slate-950 font-black focus:border-emerald-600 outline-none"
              />
            </div>
          </div>
        </div>

        {/* Zone 2: الصف والشعبة والقيد (Warm Amber Zone) */}
        <div className="bg-amber-50/90 rounded-2xl p-4 border-2 border-amber-300 shadow-sm space-y-3">
          <div className="text-xs font-black text-amber-950 border-b border-amber-200 pb-1.5">
            2. الصف الدراسي والشعبة وبيانات السجل (إن لم يتوفر قيد اتركه فارغاً ليُحفظ «لا يوجد»)
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
            <div>
              <label className="block font-black text-slate-800 mb-1">الصف الحالي:</label>
              <select
                value={newStudent.currentGrade || 'الأول المتوسط'}
                onChange={e => setNewStudent(p => ({ ...p, currentGrade: e.target.value }))}
                className="w-full p-2.5 rounded-xl border-2 border-amber-300 bg-white text-slate-950 font-black focus:border-amber-600 outline-none"
              >
                <optgroup label="المرحلة الابتدائية">
                  <option value="الأول الابتدائي">الأول الابتدائي</option>
                  <option value="الثاني الابتدائي">الثاني الابتدائي</option>
                  <option value="الثالث الابتدائي">الثالث الابتدائي</option>
                  <option value="الرابع الابتدائي">الرابع الابتدائي</option>
                  <option value="الخامس الابتدائي">الخامس الابتدائي</option>
                  <option value="السادس الابتدائي">السادس الابتدائي</option>
                </optgroup>
                <optgroup label="المرحلة المتوسطة">
                  <option value="الأول المتوسط">الأول المتوسط</option>
                  <option value="الثاني المتوسط">الثاني المتوسط</option>
                  <option value="الثالث المتوسط">الثالث المتوسط</option>
                </optgroup>
                <optgroup label="الفرع العلمي">
                  <option value="الرابع العلمي">الرابع العلمي</option>
                  <option value="الخامس العلمي">الخامس العلمي</option>
                  <option value="السادس العلمي">السادس العلمي</option>
                </optgroup>
                <optgroup label="الفرع الأدبي">
                  <option value="الرابع الأدبي">الرابع الأدبي</option>
                  <option value="الخامس الأدبي">الخامس الأدبي</option>
                  <option value="السادس الأدبي">السادس الأدبي</option>
                </optgroup>
                <optgroup label="الفرع المهني والصناعي والتجاري">
                  <option value="الرابع الصناعي">الرابع الصناعي</option>
                  <option value="الخامس الصناعي">الخامس الصناعي</option>
                  <option value="السادس الصناعي">السادس الصناعي</option>
                  <option value="الرابع التجاري">الرابع التجاري</option>
                  <option value="الخامس التجاري">الخامس التجاري</option>
                  <option value="السادس التجاري">السادس التجاري</option>
                </optgroup>
              </select>
            </div>

            <div>
              <label className="block font-black text-slate-800 mb-1">الشعبة:</label>
              <select
                value={newStudent.section || 'أ'}
                onChange={e => setNewStudent(p => ({ ...p, section: e.target.value }))}
                className="w-full p-2.5 rounded-xl border-2 border-amber-300 bg-white text-slate-950 font-black focus:border-amber-600 outline-none"
              >
                {['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح'].map(s => (
                  <option key={s} value={s}>شعبة ({s})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-black text-slate-800 mb-1">رقم القيد الرسمي:</label>
              <input
                type="text"
                value={newStudent.recordNumber || ''}
                onChange={e => setNewStudent(p => ({ ...p, recordNumber: e.target.value }))}
                placeholder="لا يوجد"
                className="w-full p-2.5 rounded-xl border-2 border-amber-300 bg-white text-slate-950 font-mono font-black focus:border-amber-600 outline-none"
              />
            </div>

            <div>
              <label className="block font-black text-slate-800 mb-1">رقم الصفحة بالسجل:</label>
              <input
                type="text"
                value={newStudent.registerPageNumber || ''}
                onChange={e => setNewStudent(p => ({ ...p, registerPageNumber: e.target.value }))}
                placeholder="لا يوجد"
                className="w-full p-2.5 rounded-xl border-2 border-amber-300 bg-white text-slate-950 font-mono font-black focus:border-amber-600 outline-none"
              />
            </div>
          </div>
        </div>

        {/* Zone 3: البيانات الشخصية والتواصل (Clean White/Sky Zone) */}
        <div className="bg-white rounded-2xl p-4 border-2 border-slate-300 shadow-sm space-y-3">
          <div className="text-xs font-black text-slate-800 border-b border-slate-100 pb-1.5">
            3. البيانات الشخصية والتواصل (اختياري — يُحفظ «لا يوجد» تلقائياً إذا تُرك فارغاً)
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
            <div>
              <label className="block font-black text-slate-800 mb-1">المواليد (اختياري):</label>
              <input
                type="date"
                value={newStudent.birthDate || ''}
                onChange={e => setNewStudent(p => ({ ...p, birthDate: e.target.value }))}
                className="w-full p-2.5 rounded-xl border-2 border-slate-300 bg-white text-slate-950 font-mono font-black focus:border-emerald-600 outline-none"
              />
            </div>

            <div>
              <label className="block font-black text-slate-800 mb-1">رقم البطاقة الموحدة:</label>
              <input
                type="text"
                value={newStudent.nationalCardNumber || ''}
                onChange={e => setNewStudent(p => ({ ...p, nationalCardNumber: e.target.value }))}
                placeholder="لا يوجد"
                className="w-full p-2.5 rounded-xl border-2 border-slate-300 bg-white text-blue-900 font-mono font-black focus:border-emerald-600 outline-none"
              />
            </div>

            <div>
              <label className="block font-black text-slate-800 mb-1">هاتف ولي الأمر:</label>
              <input
                type="text"
                value={newStudent.guardianPhone || ''}
                onChange={e => setNewStudent(p => ({ ...p, guardianPhone: e.target.value }))}
                placeholder="لا يوجد"
                className="w-full p-2.5 rounded-xl border-2 border-slate-300 bg-white text-slate-950 font-mono font-black focus:border-emerald-600 outline-none dir-ltr"
              />
            </div>

            <div>
              <label className="block font-black text-slate-800 mb-1">محل السكن والعنوان:</label>
              <input
                type="text"
                value={newStudent.address || ''}
                onChange={e => setNewStudent(p => ({ ...p, address: e.target.value }))}
                placeholder="لا يوجد"
                className="w-full p-2.5 rounded-xl border-2 border-slate-300 bg-white text-slate-950 font-black focus:border-emerald-600 outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-200 text-slate-800 border-2 border-slate-300 text-xs font-black transition-all cursor-pointer"
          >
            إلغاء / إغلاق
          </button>
          <button
            type="button"
            onClick={(e) => onSubmit(e, true)}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-lg transition-all cursor-pointer flex items-center gap-1.5"
          >
            <span>حفظ وإضافة طالب آخر ➕</span>
          </button>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-lg transition-all cursor-pointer flex items-center gap-1.5"
          >
            <span>حفظ وإغلاق ✓</span>
          </button>
        </div>
      </form>
    </div>
    </Portal>
  );
};
