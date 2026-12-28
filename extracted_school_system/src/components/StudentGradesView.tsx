import React, { useState, useEffect } from 'react';
import { Student, AppConfig, StudentMark } from '../types';
import { 
  ClipboardList, 
  Search, 
  Filter, 
  Printer, 
  Sparkles, 
  X, 
  Award, 
  RefreshCw, 
  FileText, 
  CheckCircle2, 
  Save,
  Maximize2,
  Plus,
  Edit3,
  Check,
  GraduationCap,
  Layers,
  ChevronDown,
  Trash2,
  Calendar,
  Building2,
  BookOpen,
  Lock
} from 'lucide-react';
import { importGradesAndAttendance, normalizeArabic } from '../utils/syncService';
import { getSupabase } from '../utils/supabaseClient';
import { 
  standardizeSubjectName, 
  standardizeGradeName, 
  standardizeSectionName, 
  sortGradesList, 
  sortSectionsAlphabetically, 
  sanitizeStudents 
} from '../utils/syncEngine';
import { Portal } from './common/Portal';
import { DailyGradeRegister } from './grades/DailyGradeRegister';
import { TeacherGraduatedRegister } from './grades/TeacherGraduatedRegister';
import { AdminMasterRegister } from './grades/AdminMasterRegister';
import { StudentGradeProfileModal } from './grades/StudentGradeProfileModal';

interface StudentGradesViewProps {
  students: Student[];
  setStudents: React.Dispatch<React.SetStateAction<Student[]>>;
  config: AppConfig;
}

export type MasterRegisterTab = 'daily' | 'teacher' | 'admin';

export const StudentGradesView: React.FC<StudentGradesViewProps> = ({
  students,
  setStudents,
  config
}) => {
  const uniqueGrades = sortGradesList(Array.from(new Set(students.map(s => s.currentGrade).filter(Boolean))));
  const uniqueSections = sortSectionsAlphabetically(Array.from(new Set(students.map(s => s.section).filter(Boolean))));

  const [selectedGrade, setSelectedGrade] = useState<string>(() => uniqueGrades[0] || 'الصف الأول');
  const [selectedSection, setSelectedSection] = useState<string>(() => uniqueSections[0] || 'أ');
  const [searchQuery, setSearchQuery] = useState('');
  
  // 1. التبويب الرئيسي للسجلات الثلاثية
  const [activeTab, setActiveTab] = useState<MasterRegisterTab>('daily');

  // 2. بطاقة درجات الطالب الشاملة 360° المنبثقة
  const [selectedStudentForProfile, setSelectedStudentForProfile] = useState<Student | null>(null);

  // 3. حالة سحب الدرجات السحابية
  const [isPulling, setIsPulling] = useState<boolean>(false);
  const [pullMsg, setPullMsg] = useState<string>('');

  // 4. قائمة المواد الدراسية المعتمدة بالترتيب الوزاري المتداول (حسب المرحلة مع إصلاح تلقائي لأي قائمة ناقصة)
  const getDefaultOfficialSubjects = (): string[] => {
    if (config.schoolStage === 'primary') {
      return [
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
    }
    return [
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
  };

  const [subjectList, setSubjectList] = useState<string[]>(() => {
    const defaults = getDefaultOfficialSubjects();
    try {
      const saved = localStorage.getItem('diyala_school_grade_subjects');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length >= 4) {
          return parsed;
        }
        // Self-heal if previous bug collapsed subject list to 1 subject (e.g., ['الاجتماعيات'])
        const merged = Array.from(new Set([...defaults, ...(Array.isArray(parsed) ? parsed : [])]));
        localStorage.setItem('diyala_school_grade_subjects', JSON.stringify(merged));
        return merged;
      }
      return defaults;
    } catch {
      return defaults;
    }
  });

  // نافذة إضافة / تعديل مادة
  const [showAddSubjectModal, setShowAddSubjectModal] = useState<boolean>(false);
  const [editingSubjectIndex, setEditingSubjectIndex] = useState<number | null>(null);
  const [editingSubjectName, setEditingSubjectName] = useState<string>('');
  const [newSubjectName, setNewSubjectName] = useState<string>('');

  // تحديث وحفظ قائمة المواد
  const saveSubjects = (newList: string[]) => {
    setSubjectList(newList);
    try {
      localStorage.setItem('diyala_school_grade_subjects', JSON.stringify(newList));
    } catch {}
  };

  const handleAddSubject = () => {
    const trimmed = newSubjectName.trim();
    if (!trimmed) return;
    if (subjectList.includes(trimmed)) {
      alert('المادة موجودة بالفعل مسبقاً');
      return;
    }
    const updated = [...subjectList, trimmed];
    saveSubjects(updated);
    setNewSubjectName('');
    setShowAddSubjectModal(false);
  };

  const handleUpdateSubjectName = (index: number) => {
    const trimmed = editingSubjectName.trim();
    if (!trimmed) return;
    const oldName = subjectList[index];
    const updated = [...subjectList];
    updated[index] = trimmed;
    saveSubjects(updated);

    // تحديث درجات الطلاب الحالية للاسم الجديد
    setStudents(prev => {
      const cloned = prev.map(std => {
        const history = (std.marksHistory || []).map(m => {
          if (m.subject === oldName) {
            return { ...m, subject: trimmed };
          }
          return m;
        });
        return { ...std, marksHistory: history };
      });
      try {
        localStorage.setItem('diyala_school_students', JSON.stringify(cloned));
      } catch {}
      return cloned;
    });

    setEditingSubjectIndex(null);
    setEditingSubjectName('');
  };

  const handleDeleteSubject = (subjToDelete: string) => {
    if (!confirm(`هل أنت متأكد من حذف مادة (${subjToDelete})؟`)) return;
    const updated = subjectList.filter(s => s !== subjToDelete);
    saveSubjects(updated);
  };

  // 🔒 قفل تعديل الدرجات في سطح المكتب: الرصد والتعديل محصور حصراً بتطبيق الأستاذ
  const handleUpdateStudentMark = (
    _studentId: string,
    _subject: string,
    _updater: (prevMark: StudentMark) => StudentMark
  ) => {
    setPullMsg('🔒 رصد وتعديل الدرجات محصور بتطبيق الأستاذ حصراً — شاشة سطح المكتب للعرض والطباعة والإحصاء فقط.');
  };

  const resolvedSchoolId = (config.schoolId && config.schoolId !== 'school_01')
    ? config.schoolId
    : (localStorage.getItem('diyala_school_id') && localStorage.getItem('diyala_school_id') !== 'school_01')
      ? localStorage.getItem('diyala_school_id')!
      : '';
  const isOfflineLocalSchool = !resolvedSchoolId || resolvedSchoolId.startsWith('SCH-LOCAL-');

  // سحب الدرجات المرفوعة من تطبيق الأستاذ مع دعم الوضع الصامت للعمل التلقائي
  const handlePullCloudGrades = async (silent: boolean = false) => {
    if (isOfflineLocalSchool) {
      if (!silent) {
        setPullMsg('💻 المدرسة تعمل في الوضع المحلي الأوفلاين — سحب الدرجات من تطبيق الأستاذ يتطلب تفعيل الربط السحابي أولاً.');
        setTimeout(() => setPullMsg(''), 5000);
      }
      return;
    }
    const schoolId = resolvedSchoolId;
    if (!silent) {
      setIsPulling(true);
      setPullMsg('جارٍ جلب وتحديث درجات الطلاب من سحابة تطبيق الأستاذ...');
    }
    try {
      const result = await importGradesAndAttendance(schoolId, students, config.customSupabaseUrl, config.customSupabaseKey);
      if (result.success && result.updatedStudents) {
        setStudents(result.updatedStudents);
        // Merge any newly received cloud subjects WITHOUT ever shrinking the official subject list
        try {
          const updatedSubsRaw = localStorage.getItem('diyala_school_grade_subjects');
          if (updatedSubsRaw) {
            const parsed = JSON.parse(updatedSubsRaw);
            if (Array.isArray(parsed) && parsed.length >= 4) {
              setSubjectList(parsed);
            }
          }
        } catch (_) {}

        if (!silent) {
          setPullMsg(`✅ تم تحديث ${result.gradesCount || 0} سجلاً للدرجات بنجاح من تطبيق الأستاذ!`);
        } else if (result.gradesCount && result.gradesCount > 0) {
          setPullMsg(`⚡ مزامنة تلقائية: تم استلام ${result.gradesCount} سجلاً للدرجات وتحديث السجل فوراً!`);
        }
      } else if (!silent) {
        setPullMsg(`⚠️ تعذر جلب الدرجات: ${result.message || 'تحقق من اتصال الإنترنت'}`);
      }
    } catch (err: any) {
      if (!silent) {
        setPullMsg(`❌ خطأ في الاتصال: ${err.message || err}`);
      }
    } finally {
      if (!silent) {
        setIsPulling(false);
      }
      setTimeout(() => setPullMsg(''), 6000);
    }
  };

  // 1. مزامنة فورية صامتة عند فتح شاشة الدرجات
  useEffect(() => {
    handlePullCloudGrades(true);
  }, []);

  // 2. الاستماع اللحظي (Supabase Realtime) للتحديث التلقائي الفوري فور قيام أي أستاذ بالرفع
  useEffect(() => {
    if (isOfflineLocalSchool) return;
    const schoolId = resolvedSchoolId;
    const client = getSupabase(schoolId);
    const channelName = `grades_live_${Date.now()}`;
    const channel = client.channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'grades' }, (payload) => {
        console.log('[Realtime] Grades updated in cloud:', payload);
        handlePullCloudGrades(true);
      })
      .subscribe();

    return () => {
      try {
        client.removeChannel(channel);
      } catch (_) {}
    };
  }, [config.schoolId]);

  // 3. فحص دوري كل 10 ثوانٍ كضمان إضافي لجلب الدرجات تلقائياً
  useEffect(() => {
    if (localStorage.getItem('diyala_auto_sync_enabled') === 'false') return;
    const interval = setInterval(() => {
      if (localStorage.getItem('diyala_auto_sync_enabled') === 'false') return;
      handlePullCloudGrades(true);
    }, 10000);
    return () => clearInterval(interval);
  }, [students]);

  // استكشاف المواد التي تحتوي على درجات فعلية مسجلة
  const subjectsWithGrades = React.useMemo(() => {
    const set = new Set<string>();
    students.forEach(s => {
      (s.marksHistory || []).forEach(m => {
        const hasScore = (m.total && m.total > 0) || 
                         (m.finalGrade && m.finalGrade > 0) ||
                         (m.m1MonthAvg && m.m1MonthAvg > 0) ||
                         (m.m1Written && m.m1Written > 0) ||
                         (Array.isArray(m.m1Daily) && m.m1Daily.some(d => d > 0));
        if (hasScore && m.subject) {
          set.add(m.subject);
        }
      });
    });
    return Array.from(set);
  }, [students]);

  // تصفية الطلاب
  const filteredStudents = students
    .filter(s => {
      const isContinuing = !s.status || ['active', 'مستمر', 'muted', 'نشط'].includes(s.status);
      if (!isContinuing) return false;

      if (selectedGrade !== 'الكل') {
        const stdGrade = standardizeGradeName(s.currentGrade || '');
        const selGrade = standardizeGradeName(selectedGrade);
        if (stdGrade !== selGrade) return false;
      }

      if (selectedSection !== 'الكل') {
        const stdSec = standardizeSectionName(s.section || '');
        const selSec = standardizeSectionName(selectedSection);
        if (stdSec !== selSec) return false;
      }

      if (searchQuery.trim()) {
        const q = normalizeArabic(searchQuery.trim().toLowerCase());
        const name = normalizeArabic((s.fullName || `${s.firstName} ${s.secondName} ${s.thirdName || ''} ${s.titleName || ''}`).toLowerCase());
        const rec = (s.recordNumber || '').toLowerCase();
        if (!name.includes(q) && !rec.includes(q)) return false;
      }

      return true;
    })
    .sort((a, b) => {
      const nameA = `${a.firstName || ''} ${a.secondName || ''} ${a.thirdName || ''}`.trim();
      const nameB = `${b.firstName || ''} ${b.secondName || ''} ${b.thirdName || ''}`.trim();
      return nameA.localeCompare(nameB, 'ar');
    });

  return (
    <div className="space-y-5 pb-12 dir-rtl">
      
      {/* 1. Master Header Banner with Quick Actions */}
      <div className="bg-gradient-to-r from-amber-700 via-amber-600 to-orange-700 p-5 rounded-3xl text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center border-2 border-white/30 shadow-inner">
            <ClipboardList className="w-8 h-8 text-amber-200" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">سجلات الدرجات المدرسية الشاملة</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-white/20 text-white border border-white/30">
                الإصدار الثلاثي المتزامن
              </span>
            </div>
            <p className="text-amber-100 text-xs sm:text-sm font-bold mt-0.5">
              سجل اليومي والنشاط • سجل المدرس (المدرج) • سجل الإدارة العام • بطاقة درجات الطالب 360°
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Cloud Pull Button */}
          <button
            type="button"
            onClick={() => handlePullCloudGrades(false)}
            disabled={isPulling}
            className={`px-4 py-2.5 rounded-xl font-black text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer ${
              isPulling 
                ? 'bg-amber-800 text-amber-200 cursor-not-allowed' 
                : 'bg-white text-slate-900 hover:bg-amber-50 active:scale-95'
            }`}
            title="سحب ومزامنة الدرجات المدخلة من قبل المدرسين عبر تطبيق الأندرويد"
          >
            <RefreshCw className={`w-4 h-4 text-amber-600 ${isPulling ? 'animate-spin' : ''}`} />
            <span>{isPulling ? 'جارٍ السحب...' : 'سحب درجات تطبيق الأستاذ ☁️'}</span>
          </button>

          {/* Add Subject Button */}
          <button
            type="button"
            onClick={() => setShowAddSubjectModal(true)}
            className="px-4 py-2.5 rounded-xl font-black text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all flex items-center gap-1.5 shadow-md active:scale-95 cursor-pointer"
            title="إضافة مادة دراسية جديدة للسجل"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مادة</span>
          </button>

          {/* Restore Full Official Subjects Button */}
          <button
            type="button"
            onClick={() => {
              const merged = Array.from(new Set([...getDefaultOfficialSubjects(), ...subjectList]));
              saveSubjects(merged);
              setPullMsg(`✅ تم اعتماد واستعادة كامل المواد الوزارية (${merged.length} مادة) بالترتيب الرسمي المتداول.`);
              setTimeout(() => setPullMsg(''), 4000);
            }}
            className="px-3.5 py-2.5 rounded-xl font-black text-xs bg-white/15 hover:bg-white/25 text-white border border-white/30 transition-all flex items-center gap-1.5 cursor-pointer"
            title="استعادة جميع المواد الدراسية الوزارية بالترتيب المعتمد"
          >
            <BookOpen className="w-4 h-4 text-amber-200" />
            <span>المواد الوزارية ({subjectList.length})</span>
          </button>
        </div>
      </div>

      {/* Grade Ownership Lock Banner */}
      <div className="bg-slate-900 text-amber-100 border border-amber-500/40 px-4 py-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm">
        <div className="flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="font-black text-amber-300">سياسة حماية الدرجات (للقراءة والطباعة فقط):</span>
          <span className="font-bold text-slate-200">
            رصد وتعديل درجات الطلاب محصور حصراً بتطبيق الأستاذ على الأندرويد، وتُستقبل هنا تلقائياً بدون أي تعارض.
          </span>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 font-black text-[11px]">
          🔒 محمي ضد التعديل اليدوي
        </span>
      </div>

      {/* Cloud Pull Status Notice */}
      {pullMsg && (
        <div className={`p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2 border shadow-xs animate-in fade-in duration-200 ${
          pullMsg.startsWith('✅') || pullMsg.startsWith('⚡')
            ? 'bg-emerald-50 text-emerald-900 border-emerald-300' 
            : pullMsg.startsWith('❌') 
              ? 'bg-rose-50 text-rose-900 border-rose-300' 
              : 'bg-amber-50 text-amber-900 border-amber-300'
        }`}>
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{pullMsg}</span>
        </div>
      )}

      {/* Discovered Grades Live Badge */}
      {subjectsWithGrades.length > 0 && (
        <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200/80 p-3 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-950 font-bold shadow-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="flex h-2.5 w-2.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
            <span className="font-black text-slate-800">درجات مستلمة من الأستاذ ومحفوظة في السجل للمواد:</span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {subjectsWithGrades.map(subj => (
                <span key={subj} className="bg-emerald-600 text-white px-2.5 py-0.5 rounded-lg text-[11px] font-black shadow-2xs">
                  {subj}
                </span>
              ))}
            </div>
          </div>
          <span className="text-[10px] text-emerald-800 bg-emerald-100/70 px-2.5 py-1 rounded-lg border border-emerald-300/60 font-black">
            مزامنة سحابية لحظية نشطة ⚡
          </span>
        </div>
      )}

      {/* 2. The 3 Master Register Tabs */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('daily')}
          className={`flex-1 py-3 px-4 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'daily'
              ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md scale-101'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>1. سجل اليومي والنشاط</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('teacher')}
          className={`flex-1 py-3 px-4 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'teacher'
              ? 'bg-gradient-to-r from-indigo-700 to-indigo-600 text-white shadow-md scale-101'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span>2. سجل المدرس (المدرج)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('admin')}
          className={`flex-1 py-3 px-4 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'admin'
              ? 'bg-gradient-to-r from-slate-900 to-slate-800 text-white shadow-md scale-101'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Building2 className="w-4 h-4 text-amber-400" />
          <span>3. سجل الإدارة العام</span>
        </button>
      </div>

      {/* 3. Class & Section & Search Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          
          {/* Grade Selector */}
          <div>
            <label className="block font-bold text-slate-500 mb-1">الصف الدراسي:</label>
            <select 
              value={selectedGrade} 
              onChange={e => setSelectedGrade(e.target.value)} 
              className="w-full p-2.5 rounded-xl border border-slate-300 font-bold text-slate-900 outline-none focus:border-amber-500 bg-slate-50 text-xs shadow-2xs"
            >
              <option value="الكل">جميع الصفوف</option>
              {uniqueGrades.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>

          {/* Section Selector */}
          <div>
            <label className="block font-bold text-slate-500 mb-1">الشعبة:</label>
            <select 
              value={selectedSection} 
              onChange={e => setSelectedSection(e.target.value)} 
              className="w-full p-2.5 rounded-xl border border-slate-300 font-bold text-slate-900 outline-none focus:border-amber-500 bg-slate-50 text-xs shadow-2xs"
            >
              <option value="الكل">جميع الشعب</option>
              {uniqueSections.map(s => <option key={s} value={s}>شعبة ({s})</option>)}
            </select>
          </div>

          {/* Search Input */}
          <div>
            <label className="block font-bold text-slate-500 mb-1">بحث سريع:</label>
            <div className="relative">
              <Search className="w-4 h-4 absolute right-3 top-3 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم الطالب أو رقم القيد..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-300 font-bold text-slate-900 outline-none focus:border-amber-500 bg-slate-50 text-xs shadow-2xs"
              />
            </div>
          </div>

        </div>

        {/* Quick Grade Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => { setSelectedGrade('الكل'); setSelectedSection('الكل'); }}
            className={`px-3 py-1 rounded-xl text-xs font-black transition-all cursor-pointer border ${
              selectedGrade === 'الكل' && selectedSection === 'الكل'
                ? 'bg-amber-600 text-white border-amber-500 shadow-2xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
            }`}
          >
            كافة الصفوف ({students.length} طالب)
          </button>
          {uniqueGrades.map(g => (
            <button
              key={g}
              type="button"
              onClick={() => setSelectedGrade(g)}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                selectedGrade === g
                  ? 'bg-amber-100 text-amber-950 border-amber-300 font-black shadow-2xs'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Active Register Component */}
      {activeTab === 'daily' && (
        <DailyGradeRegister
          students={filteredStudents}
          subjectsList={subjectList}
          onUpdateStudentMark={handleUpdateStudentMark}
          onSelectStudent={std => setSelectedStudentForProfile(std)}
          selectedGrade={selectedGrade}
          selectedSection={selectedSection}
          schoolName={config.schoolName}
        />
      )}

      {activeTab === 'teacher' && (
        <TeacherGraduatedRegister
          students={filteredStudents}
          subjectsList={subjectList}
          onUpdateStudentMark={handleUpdateStudentMark}
          onSelectStudent={std => setSelectedStudentForProfile(std)}
          selectedGrade={selectedGrade}
          selectedSection={selectedSection}
          schoolName={config.schoolName}
        />
      )}

      {activeTab === 'admin' && (
        <AdminMasterRegister
          students={filteredStudents}
          subjectsList={subjectList}
          onSelectStudent={std => setSelectedStudentForProfile(std)}
          selectedGrade={selectedGrade}
          selectedSection={selectedSection}
          schoolName={config.schoolName}
        />
      )}

      {/* 5. Student 360° Academic Transcript Modal */}
      {selectedStudentForProfile && (
        <StudentGradeProfileModal
          student={selectedStudentForProfile}
          isOpen={Boolean(selectedStudentForProfile)}
          onClose={() => setSelectedStudentForProfile(null)}
          subjectsList={subjectList}
          schoolName={config.schoolName || 'ثانوية المتميزين للبنين'}
        />
      )}

      {/* 6. Modal: Add New Subject */}
      {showAddSubjectModal && (
        <Portal>
          <div className="fixed inset-0 z-[80] bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4 dir-rtl">
            <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border-2 border-amber-500 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-lg font-black text-slate-900">إضافة مادة دراسية جديدة</h3>
                <button
                  onClick={() => setShowAddSubjectModal(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1.5">اسم المادة الجديدة:</label>
                <input
                  type="text"
                  value={newSubjectName}
                  onChange={e => setNewSubjectName(e.target.value)}
                  placeholder="مثال: علم الأرض، الفرنسية..."
                  className="w-full p-3 rounded-xl border border-slate-300 font-bold text-slate-900 text-sm outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSubjectModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 font-bold text-xs hover:bg-slate-100 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleAddSubject}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs shadow-md cursor-pointer"
                >
                  حفظ المادة
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}

    </div>
  );
};
