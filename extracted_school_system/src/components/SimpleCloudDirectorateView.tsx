import React, { useState, useEffect, useMemo } from 'react';
import {
  Building2,
  Users,
  RefreshCw,
  Printer,
  ShieldCheck,
  Search,
  KeyRound,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  ArrowRight,
  SlidersHorizontal,
  Cloud,
  Sparkles,
  BookOpen,
  UserCheck
} from 'lucide-react';
import { AppConfig, DayScheduleMap, SchoolTier, StaffMember, Student } from '../types';
import {
  CloudStaffingSnapshot,
  buildCloudStaffingSnapshot,
  fetchCloudDirectorateStaffing
} from '../utils/directorateCloudSync';
import { printElement } from '../utils/printHelper';

interface SimpleCloudDirectorateViewProps {
  initialPoolMode?: SchoolTier;
  initialPoolPin?: string;
  onBackToApp: () => void;
  onSwitchToAdvanced?: () => void;
  isStandaloneDirectorate?: boolean;
  localConfig?: AppConfig;
  localStaff?: StaffMember[];
  localStudents?: Student[];
  localScheduleMap?: DayScheduleMap;
}

export const SimpleCloudDirectorateView: React.FC<SimpleCloudDirectorateViewProps> = ({
  initialPoolMode = 'secondary',
  initialPoolPin,
  onBackToApp,
  onSwitchToAdvanced,
  isStandaloneDirectorate = false,
  localConfig,
  localStaff,
  localStudents,
  localScheduleMap
}) => {
  const defaultPin = (initialPoolPin || '').trim().toUpperCase();
  const [poolPin, setPoolPin] = useState<string>(defaultPin);
  const [pinInput, setPinInput] = useState<string>(defaultPin);
  const [showPinSwitch, setShowPinSwitch] = useState<boolean>(!defaultPin);

  const [activePool, setActivePool] = useState<SchoolTier>(initialPoolMode);
  const [poolLabel, setPoolLabel] = useState<string>(
    initialPoolMode === 'primary' ? 'ملاك التعليم الابتدائي المعزول' : 'ملاك التعليم الثانوي الموحد'
  );
  const [schools, setSchools] = useState<CloudStaffingSnapshot[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<string>('');
  const [dataSourceMode, setDataSourceMode] = useState<'cloud' | 'local_preview'>('cloud');

  // 3 Simple Tabs
  const [activeTab, setActiveTab] = useState<'schools' | 'subjects' | 'teachers'>('schools');

  // Clean Filters
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('all');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'vacancy' | 'surplus' | 'balanced'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const loadFromCloud = async (pinToUse: string) => {
    const clean = (pinToUse || '').trim();
    if (!clean) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchCloudDirectorateStaffing(clean);
      if (!res.authorized) {
        setErrorMsg(res.error || 'تعذر التحقق من رمز الملاك.');
        setSchools([]);
        return;
      }
      setPoolPin(clean);
      if (res.pool) setActivePool(res.pool);
      if (res.label) setPoolLabel(res.label);
      setSchools(res.schools);
      setLastFetchedAt(res.fetchedAt || new Date().toISOString());
      setDataSourceMode('cloud');
      setShowPinSwitch(false);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (defaultPin) {
      loadFromCloud(defaultPin);
    }
  }, [defaultPin]);

  const handleLoadLocalPreview = () => {
    if (!localConfig) return;
    const snap = buildCloudStaffingSnapshot(
      localConfig.schoolId || 'local_school',
      localConfig,
      localStaff || [],
      localStudents || [],
      localScheduleMap
    );
    setSchools([snap]);
    setActivePool(snap.tier);
    setPoolLabel(
      snap.tier === 'primary'
        ? 'معاينة فورية — ملاك التعليم الابتدائي (المدرسة الحالية)'
        : 'معاينة فورية — ملاك التعليم الثانوي الموحد (المدرسة الحالية)'
    );
    setDataSourceMode('local_preview');
    setErrorMsg(null);
    setLastFetchedAt(new Date().toISOString());
  };

  // All flattened subject rows across schools
  const allSubjectRows = useMemo(() => {
    const rows: {
      schoolId: string;
      schoolName: string;
      shift: string;
      gender: string;
      subject: string;
      teachersCount: number;
      requiredLessons: number;
      availableQuota: number;
      assignedLessons: number;
      diffHours: number;
      status: 'balanced' | 'surplus' | 'vacancy';
    }[] = [];

    schools.forEach((s) => {
      (s.subject_summary || []).forEach((sub) => {
        rows.push({
          schoolId: s.school_id,
          schoolName: s.school_name,
          shift: s.shift === 'evening' ? 'مسائي' : 'صباحي',
          gender: s.gender === 'girls' ? 'بنات' : s.gender === 'mixed' ? 'مختلط' : 'بنين',
          subject: sub.subject,
          teachersCount: sub.teachers_count,
          requiredLessons: sub.required_lessons,
          availableQuota: sub.available_quota,
          assignedLessons: sub.assigned_lessons,
          diffHours: sub.diff_hours,
          status: sub.status
        });
      });
    });

    return rows;
  }, [schools]);

  // All flattened teacher rows across schools
  const allTeacherRows = useMemo(() => {
    const rows: {
      schoolId: string;
      schoolName: string;
      name: string;
      jobTitle: string;
      subject: string;
      assignedLessons: number;
      legalQuota: number;
      diffHours: number;
      directYear: string;
      status: string;
    }[] = [];

    schools.forEach((s) => {
      (s.staff || []).forEach((st) => {
        rows.push({
          schoolId: s.school_id,
          schoolName: s.school_name,
          name: st.name,
          jobTitle: st.job_title,
          subject: st.actual_subject || st.specialization,
          assignedLessons: st.assigned_lessons,
          legalQuota: st.legal_quota,
          diffHours: st.diff_hours,
          directYear: st.school_direct_year || '—',
          status: st.status || 'مستمر'
        });
      });
    });

    return rows;
  }, [schools]);

  const distinctSubjects = useMemo(() => {
    const set = new Set<string>();
    allSubjectRows.forEach((r) => set.add(r.subject));
    allTeacherRows.forEach((r) => {
      if (r.subject) set.add(r.subject);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [allSubjectRows, allTeacherRows]);

  const filteredSubjectRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allSubjectRows.filter((r) => {
      if (selectedSchoolId !== 'all' && r.schoolId !== selectedSchoolId) return false;
      if (selectedSubject !== 'all' && r.subject !== selectedSubject) return false;
      if (balanceFilter !== 'all' && r.status !== balanceFilter) return false;
      if (q && !r.schoolName.toLowerCase().includes(q) && !r.subject.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allSubjectRows, selectedSchoolId, selectedSubject, balanceFilter, searchQuery]);

  const filteredTeacherRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTeacherRows.filter((r) => {
      if (selectedSchoolId !== 'all' && r.schoolId !== selectedSchoolId) return false;
      if (selectedSubject !== 'all' && r.subject !== selectedSubject) return false;
      if (
        q &&
        !r.name.toLowerCase().includes(q) &&
        !r.schoolName.toLowerCase().includes(q) &&
        !r.subject.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allTeacherRows, selectedSchoolId, selectedSubject, searchQuery]);

  const kpis = useMemo(() => {
    const totalTeachers = schools.reduce((sum, s) => sum + (s.teachers_total || 0), 0);
    const totalSurplus = allSubjectRows.filter((r) => r.status === 'surplus').length;
    const totalVacancy = allSubjectRows.filter((r) => r.status === 'vacancy').length;
    return {
      schoolsCount: schools.length,
      totalTeachers,
      totalSurplus,
      totalVacancy
    };
  }, [schools, allSubjectRows]);

  const isPrimary = activePool === 'primary';

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto" dir="rtl">
      {/* Header Banner */}
      <div
        className={`rounded-3xl p-5 sm:p-6 border-2 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          isPrimary
            ? 'bg-gradient-to-l from-amber-50 via-white to-orange-50/60 border-amber-200'
            : 'bg-gradient-to-l from-blue-50 via-white to-indigo-50/60 border-blue-200'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`w-13 h-13 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0 ${
              isPrimary ? 'bg-amber-600' : 'bg-blue-700'
            }`}
          >
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900">{poolLabel}</h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                  dataSourceMode === 'cloud'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {dataSourceMode === 'cloud' ? '☁️ سحابة حية • قراءة فقط' : '👁️ معاينة المدرسة الحالية'}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-bold text-slate-600 mt-1">
              عرض مبسط لملاك المدارس المرتبطة بالسحابة: نصاب كل مدرس، عدد مدرسي المادة، والفائض والشاغر (بدون بيانات الطلاب).
            </p>
            {lastFetchedAt && (
              <p className="text-[11px] font-bold text-slate-400 mt-1">
                آخر تحديث: {new Date(lastFetchedAt).toLocaleString('ar-IQ')}
              </p>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => loadFromCloud(poolPin)}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>تحديث من السحابة</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPinSwitch((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-amber-600" />
            <span>دخول الملاك (ابتدائي / ثانوي)</span>
          </button>

          <button
            type="button"
            onClick={() => printElement('simple-directorate-print-area', poolLabel)}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة الكشف</span>
          </button>

          {onSwitchToAdvanced && !isStandaloneDirectorate && (
            <button
              type="button"
              onClick={onSwitchToAdvanced}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title="فتح نوافذ التحليل المتقدمة والتنسيب"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>الأدوات المتقدمة</span>
            </button>
          )}

          <button
            type="button"
            onClick={onBackToApp}
            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>{isStandaloneDirectorate ? 'تبديل البوابة' : 'رجوع'}</span>
          </button>
        </div>
      </div>

      {/* KeyGen Two-Pool Key Switcher Bar (NO demo codes!) */}
      {showPinSwitch && (
        <div className="bg-white border-2 border-blue-200 rounded-2xl p-4 shadow-sm space-y-3 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-600" />
              <span>أدخل مفتاح الملاك المولّد من تطبيق المفاتيح (MLK-PRI-... للابتدائي أو MLK-SEC-... للثانوي)</span>
            </h3>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadFromCloud(pinInput);
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              dir="ltr"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.toUpperCase())}
              placeholder="MLK-PRI-XXXX-XXXX-XX  أو  MLK-SEC-XXXX-XXXX-XX"
              className="flex-1 min-w-[240px] px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-blue-600 focus:outline-none text-sm font-mono font-black tracking-widest text-center bg-slate-50"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black cursor-pointer disabled:opacity-60"
            >
              فتح الملاك وجلب المدارس
            </button>
          </form>
        </div>
      )}

      {/* Error / Setup Notice with Local Preview Option */}
      {errorMsg && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-amber-950">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs font-bold leading-relaxed">
              <p className="font-black text-sm">{errorMsg}</p>
              <p className="mt-1 opacity-90">
                يمكنك تجربة الحسابات الآن على بيانات مدرستك الحالية بالضغط على زر المعاينة الفورية، أو تشغيل سكريبت الملحق في Supabase لجلب جميع المدارس المرتبطة.
              </p>
            </div>
          </div>
          {localConfig && (
            <button
              type="button"
              onClick={handleLoadLocalPreview}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shrink-0 cursor-pointer flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              <span>معاينة ببيانات مدرستي الآن</span>
            </button>
          )}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">المدارس المرتبطة</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{kpis.schoolsCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Building2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">إجمالي الكادر</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{kpis.totalTeachers}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-emerald-700">مواد فيها فائض</p>
            <p className="text-2xl font-black text-emerald-700 mt-1">{kpis.totalSurplus}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-rose-700">مواد فيها شاغر</p>
            <p className="text-2xl font-black text-rose-700 mt-1">{kpis.totalVacancy}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 3 Simple Tabs + Clean Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs space-y-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('schools')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'schools'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>1. ملخص المدارس ({schools.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('subjects')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'subjects'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>2. الفائض والشاغر حسب المادة ({filteredSubjectRows.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('teachers')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'teachers'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>3. كشف أنصبة المدرسين ({filteredTeacherRows.length})</span>
          </button>

          {localConfig && dataSourceMode === 'cloud' && (
            <button
              type="button"
              onClick={handleLoadLocalPreview}
              className="mr-auto px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold cursor-pointer"
            >
              معاينة بيانات مدرستي محلياً
            </button>
          )}
        </div>

        {activeTab !== 'schools' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث باسم المدرس أو المدرسة..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50 focus:bg-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <select
              value={selectedSchoolId}
              onChange={(e) => setSelectedSchoolId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50 focus:bg-white focus:border-blue-500"
            >
              <option value="all">كل المدارس ({schools.length})</option>
              {schools.map((s) => (
                <option key={s.school_id} value={s.school_id}>
                  {s.school_name}
                </option>
              ))}
            </select>

            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50 focus:bg-white focus:border-blue-500"
            >
              <option value="all">كل المواد ({distinctSubjects.length})</option>
              {distinctSubjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            {activeTab === 'subjects' && (
              <select
                value={balanceFilter}
                onChange={(e) => setBalanceFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50 focus:bg-white focus:border-blue-500"
              >
                <option value="all">كل الحالات (شاغر + فائض + مكتفٍ)</option>
                <option value="vacancy">الشواغر فقط 🔴</option>
                <option value="surplus">الفائض فقط 🟢</option>
                <option value="balanced">المكتفية فقط ⚪</option>
              </select>
            )}
          </div>
        )}
      </div>

      {/* Printable Main Content Area */}
      <div id="simple-directorate-print-area" className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center space-y-3">
            <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
            <p className="text-sm font-black text-slate-700">جاري سحب بيانات الملاك الحية من السحابة...</p>
          </div>
        ) : schools.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Cloud className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-base font-black text-slate-800">لا توجد مدارس مرتبطة بهذا الملاك في السحابة بعد</p>
            <p className="text-xs font-bold text-slate-500 max-w-md mx-auto leading-relaxed">
              بمجرد أن تضغط أي مدرسة تابعة لهذا الملاك على «مزامنة السحابة» في إصدار v8.0.5، سيظهر ملاكها ونصابها وشواغرها هنا تلقائياً.
            </p>
            {localConfig && (
              <button
                type="button"
                onClick={handleLoadLocalPreview}
                className="mt-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black cursor-pointer inline-flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                <span>معاينة فورية ببيانات المدرسة الحالية</span>
              </button>
            )}
          </div>
        ) : activeTab === 'schools' ? (
          /* TAB 1: Schools Summary */
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-700">
                  <th className="p-3.5">#</th>
                  <th className="p-3.5">اسم المدرسة</th>
                  <th className="p-3.5">المدير</th>
                  <th className="p-3.5 text-center">الدوام / الجنس</th>
                  <th className="p-3.5 text-center">الشعب</th>
                  <th className="p-3.5 text-center">عدد الكادر</th>
                  <th className="p-3.5 text-center">مواد فيها فائض</th>
                  <th className="p-3.5 text-center">مواد فيها شاغر</th>
                  <th className="p-3.5 text-center no-print">استعراض</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm font-bold text-slate-800">
                {schools.map((s, idx) => (
                  <tr key={s.school_id || idx} className="hover:bg-blue-50/40 transition-colors">
                    <td className="p-3.5 text-slate-400 font-mono">{idx + 1}</td>
                    <td className="p-3.5">
                      <p className="font-black text-slate-900">{s.school_name}</p>
                      <p className="text-[11px] text-slate-400 font-mono">{s.school_id}</p>
                    </td>
                    <td className="p-3.5 text-slate-600">{s.manager_name || '—'}</td>
                    <td className="p-3.5 text-center">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-black">
                        {s.shift === 'evening' ? 'مسائي' : 'صباحي'} •{' '}
                        {s.gender === 'girls' ? 'بنات' : s.gender === 'mixed' ? 'مختلط' : 'بنين'}
                      </span>
                    </td>
                    <td className="p-3.5 text-center font-black">{s.sections_count}</td>
                    <td className="p-3.5 text-center font-black text-blue-700">{s.teachers_total}</td>
                    <td className="p-3.5 text-center">
                      {s.surplus_subjects_count > 0 ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">
                          +{s.surplus_subjects_count} فائض
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">لا يوجد</span>
                      )}
                    </td>
                    <td className="p-3.5 text-center">
                      {s.vacancy_subjects_count > 0 ? (
                        <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-black">
                          {s.vacancy_subjects_count} شاغر
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-bold">
                          مكتفية ✓
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-center no-print">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSchoolId(s.school_id);
                            setActiveTab('subjects');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-black cursor-pointer"
                        >
                          المواد
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSchoolId(s.school_id);
                            setActiveTab('teachers');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-black cursor-pointer"
                        >
                          الأنصبة
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : activeTab === 'subjects' ? (
          /* TAB 2: Subject Balance (Teachers Count + Required + Available + Surplus/Vacancy) */
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-700">
                  <th className="p-3.5">المدرسة</th>
                  <th className="p-3.5">المادة</th>
                  <th className="p-3.5 text-center">عدد مدرسي المادة</th>
                  <th className="p-3.5 text-center">الحصص المطلوبة</th>
                  <th className="p-3.5 text-center">النصاب المتاح</th>
                  <th className="p-3.5 text-center">الفرق (الفائض / الشاغر)</th>
                  <th className="p-3.5 text-center">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm font-bold text-slate-800">
                {filteredSubjectRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-slate-500">
                      لا توجد نتائج مطابقة للفلتر المحدد.
                    </td>
                  </tr>
                ) : (
                  filteredSubjectRows.map((row, idx) => {
                    const estTeachers = Math.max(1, Math.round(Math.abs(row.diffHours) / 20));
                    return (
                      <tr key={`${row.schoolId}_${row.subject}_${idx}`} className="hover:bg-slate-50/80">
                        <td className="p-3.5">
                          <p className="font-black text-slate-900">{row.schoolName}</p>
                          <p className="text-[11px] text-slate-400">
                            {row.shift} • {row.gender}
                          </p>
                        </td>
                        <td className="p-3.5 font-black text-blue-800">{row.subject}</td>
                        <td className="p-3.5 text-center">
                          <span className="inline-flex items-center justify-center min-w-[2.2rem] px-2.5 py-1 rounded-lg bg-slate-100 text-slate-900 font-black">
                            {row.teachersCount}
                          </span>
                        </td>
                        <td className="p-3.5 text-center font-mono font-black text-slate-700">
                          {row.requiredLessons} حصة
                        </td>
                        <td className="p-3.5 text-center font-mono font-black text-indigo-700">
                          {row.availableQuota} حصة
                        </td>
                        <td className="p-3.5 text-center font-mono font-black">
                          <span
                            className={
                              row.diffHours < 0
                                ? 'text-rose-700'
                                : row.diffHours > 0
                                  ? 'text-emerald-700'
                                  : 'text-slate-600'
                            }
                          >
                            {row.diffHours > 0 ? `+${row.diffHours}` : row.diffHours} حصة
                          </span>
                        </td>
                        <td className="p-3.5 text-center">
                          {row.status === 'vacancy' ? (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-black">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>شاغر (~{estTeachers} مدرس)</span>
                            </span>
                          ) : row.status === 'surplus' ? (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">
                              <TrendingUp className="w-3.5 h-3.5" />
                              <span>فائض (~{estTeachers} مدرس)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-black">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>مكتفٍ ومتوازن</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* TAB 3: Individual Teacher Quotas */
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-black text-slate-700">
                  <th className="p-3.5">#</th>
                  <th className="p-3.5">المدرسة</th>
                  <th className="p-3.5">اسم المدرس / المعلم</th>
                  <th className="p-3.5">المادة / الاختصاص</th>
                  <th className="p-3.5 text-center">النصاب الفعلي</th>
                  <th className="p-3.5 text-center">النصاب القانوني</th>
                  <th className="p-3.5 text-center">حالة النصاب</th>
                  <th className="p-3.5 text-center">سنة المباشرة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm font-bold text-slate-800">
                {filteredTeacherRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-10 text-center text-slate-500">
                      لا توجد أسماء كادر مطابقة للبحث.
                    </td>
                  </tr>
                ) : (
                  filteredTeacherRows.map((t, idx) => (
                    <tr key={`${t.schoolId}_${t.name}_${idx}`} className="hover:bg-slate-50/80">
                      <td className="p-3.5 text-slate-400 font-mono">{idx + 1}</td>
                      <td className="p-3.5 text-slate-600 text-xs font-black">{t.schoolName}</td>
                      <td className="p-3.5">
                        <p className="font-black text-slate-900">{t.name}</p>
                        <p className="text-[11px] text-slate-400">{t.jobTitle}</p>
                      </td>
                      <td className="p-3.5 font-black text-blue-800">{t.subject}</td>
                      <td className="p-3.5 text-center font-mono font-black text-slate-900">
                        {t.assignedLessons} حصة
                      </td>
                      <td className="p-3.5 text-center font-mono font-bold text-slate-600">
                        {t.legalQuota} حصة
                      </td>
                      <td className="p-3.5 text-center">
                        {t.diffHours >= 6 ? (
                          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-black">
                            متبقي لإكمال النصاب: {t.diffHours} حصة
                          </span>
                        ) : t.diffHours < 0 ? (
                          <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-black">
                            محاضرات إضافية: +{Math.abs(t.diffHours)}
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">
                            مكتمل النصاب ✓
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-center font-mono text-slate-600">{t.directYear}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
