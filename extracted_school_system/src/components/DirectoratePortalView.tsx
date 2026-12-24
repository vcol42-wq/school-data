import React, { useState, useMemo } from 'react';
import { 
  Building2,
  Calendar,
  Home,
  RotateCcw, 
  Users, 
  GraduationCap, 
  AlertCircle, 
  CheckCircle2, 
  ArrowRightLeft, 
  Search, 
  Layers, 
  FileText, 
  Printer, 
  ShieldCheck, 
  School, 
  Compass, 
  Sparkles,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Clock,
  UserCheck,
  Check,
  X,
  LayoutGrid,
  ArrowLeft,
  Briefcase,
  SlidersHorizontal,
  FileCheck2,
  Lock,
  BookOpen,
  UserCog,
  Split,
  Eye,
  Info,
  Mail,
  Send,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Maximize2
} from 'lucide-react';
import { generateSmartFairSchedule, DAYS_OF_WEEK } from '../utils/scheduleSolver';
import { DayScheduleMap, SmartScheduleSection } from '../types';
import { 
  SupervisorSchool, 
  SupervisorTeacher, 
  SubjectStaffBalance, 
  ReallocationProposal,
  SupervisorPortalMode,
  StaffMovementType,
  SchoolComprehensiveProfile,
  SchoolSupervisorMessage
} from '../types';
import { 
  INITIAL_MOCK_SCHOOLS, 
  INITIAL_MOCK_TEACHERS, 
  calculateStaffBalance, 
  computeSmartReallocations, 
  computeDirectorateStats,
  getSchoolComprehensiveProfile,
  analyzeSchoolAdminStaff,
  analyzeSchoolSectionCapacity,
  SUBJECT_LESSONS_PER_SECTION
} from '../utils/directorateEngine';
import { 
  getSupervisorMessages, 
  updateSupervisorMessageStatus 
} from '../utils/directorateMessaging';
import { SimpleCloudDirectorateView } from './SimpleCloudDirectorateView';
import { AppConfig, StaffMember, Student } from '../types';

interface DirectoratePortalViewProps {
  portalMode?: SupervisorPortalMode; // 'primary' | 'secondary'
  poolPin?: string;
  onBackToApp: () => void;
  localConfig?: AppConfig;
  localStaff?: StaffMember[];
  localStudents?: Student[];
  localScheduleMap?: DayScheduleMap;
}

export const DirectoratePortalView: React.FC<DirectoratePortalViewProps> = ({ 
  portalMode = 'secondary', 
  poolPin,
  onBackToApp,
  localConfig,
  localStaff,
  localStudents,
  localScheduleMap
}) => {
  const [showAdvancedLegacyMode, setShowAdvancedLegacyMode] = useState(false);

  if (!showAdvancedLegacyMode) {
    return (
      <SimpleCloudDirectorateView
        initialPoolMode={portalMode}
        initialPoolPin={poolPin}
        onBackToApp={onBackToApp}
        onSwitchToAdvanced={() => setShowAdvancedLegacyMode(true)}
        localConfig={localConfig}
        localStaff={localStaff}
        localStudents={localStudents}
        localScheduleMap={localScheduleMap}
      />
    );
  }

  return (
    <div className="space-y-2">
      <div className="max-w-7xl mx-auto px-4 pt-3 no-print" dir="rtl">
        <button
          type="button"
          onClick={() => setShowAdvancedLegacyMode(false)}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-sm cursor-pointer"
        >
          ← العودة إلى العرض السحابي المبسط للملاكين (النصاب والشواغر الحية)
        </button>
      </div>
      <LegacyDirectoratePortalView portalMode={portalMode} onBackToApp={onBackToApp} />
    </div>
  );
};

const LegacyDirectoratePortalView: React.FC<{
  portalMode?: SupervisorPortalMode;
  onBackToApp: () => void;
}> = ({
  portalMode = 'secondary',
  onBackToApp
}) => {
  // Is this portal Primary or Secondary?
  const isPrimary = portalMode === 'primary';
  const tierFilter = portalMode; // 'primary' or 'secondary'

  // Filter schools and teachers strictly according to the portal mode
  const initialSchools = useMemo(() => {
    return INITIAL_MOCK_SCHOOLS.filter(s => s.tier === tierFilter);
  }, [tierFilter]);

  const initialTeachers = useMemo(() => {
    const schoolIds = new Set(initialSchools.map(s => s.id));
    return INITIAL_MOCK_TEACHERS.filter(t => schoolIds.has(t.schoolId));
  }, [initialSchools]);

  const [schools] = useState<SupervisorSchool[]>(initialSchools);
  const [teachers] = useState<SupervisorTeacher[]>(initialTeachers);

  // Active Window / View (Icon Launcher System)
  // 'home' represents the central icon launcher window
  const [activeWindow, setActiveWindow] = useState<'home' | 'directory' | 'messages' | 'schools' | 'matrix' | 'movements' | 'capacity' | 'orders' | 'schedules'>('home');

  // Messages inbox state
  const [messages, setMessages] = useState<SchoolSupervisorMessage[]>(() => getSupervisorMessages());
  const [selectedMessage, setSelectedMessage] = useState<SchoolSupervisorMessage | null>(null);
  const [supervisorReplyText, setSupervisorReplyText] = useState('');

  // Reload messages
  const refreshMessages = () => {
    setMessages(getSupervisorMessages());
  };

  const pendingMessagesCount = useMemo(() => {
    return messages.filter(m => m.status === 'pending' && m.tier === tierFilter).length;
  }, [messages, tierFilter]);

  // Selected school for deep-dive profile modal
  const [selectedSchoolForProfile, setSelectedSchoolForProfile] = useState<SupervisorSchool | null>(null);

  // Filters for School Directory window
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryFilter, setDirectoryFilter] = useState<'all' | 'stable' | 'vacancy' | 'surplus' | 'mixed'>('all');
  const [directorySubjectFilter, setDirectorySubjectFilter] = useState<string>('all');
  const [expandedSchoolId, setExpandedSchoolId] = useState<string | null>(null);

  // Filters for 'schools' Register Window (سجل الملاك الابتدائي / الملاك الثانوي)
  const [registerSelectedSubject, setRegisterSelectedSubject] = useState<string>('all');
  const [registerSearch, setRegisterSearch] = useState<string>('');

  // Schedules Window State (إدارة واستعراض جداول المدارس وفرض الجداول من الإشراف)
  const [selectedScheduleSchoolId, setSelectedScheduleSchoolId] = useState<string>(initialSchools[0]?.id || '');
  const [selectedScheduleDay, setSelectedScheduleDay] = useState<string>('الأحد');
  const [imposedSchedules, setImposedSchedules] = useState<Record<string, { scheduleMap: DayScheduleMap; imposedAt: string; reason: string }>>({});
  const [scheduleGenerationNotice, setScheduleGenerationNotice] = useState<string | null>(null);

  // Filters for Staff Balance Matrix window
  const [matrixSearch, setMatrixSearch] = useState('');
  const [matrixStatusFilter, setMatrixStatusFilter] = useState<'all' | 'vacancy' | 'surplus' | 'stable'>('all');

  // Filters for Movement window
  const [movementFilter, setMovementFilter] = useState<'all' | StaffMovementType>('all');

  // Approved proposals for official orders
  const [approvedProposalIds, setApprovedProposalIds] = useState<string[]>([]);
  const [selectedProposalForOrder, setSelectedProposalForOrder] = useState<ReallocationProposal | null>(null);

  // Calculate Balances, Proposed Movements, and Stats strictly for this isolated tier
  const balances = useMemo(() => calculateStaffBalance(schools, teachers, tierFilter), [schools, teachers, tierFilter]);
  const proposals = useMemo(() => computeSmartReallocations(balances, schools, teachers, tierFilter), [balances, schools, teachers, tierFilter]);
  const stats = useMemo(() => computeDirectorateStats(schools, teachers, balances, tierFilter), [schools, teachers, balances, tierFilter]);

  // Filtered Balances
  const filteredBalances = useMemo(() => {
    return balances.filter(b => {
      const matchSearch = 
        b.schoolName.toLowerCase().includes(matrixSearch.toLowerCase()) ||
        b.subjectName.toLowerCase().includes(matrixSearch.toLowerCase());
      const matchStatus = matrixStatusFilter === 'all' || b.status === matrixStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [balances, matrixSearch, matrixStatusFilter]);

  // Filtered Proposals
  const filteredProposals = useMemo(() => {
    return proposals.filter(p => {
      return movementFilter === 'all' || p.movementType === movementFilter;
    });
  }, [proposals, movementFilter]);

  // Filtered Schools for School Directory Window
  const filteredDirectorySchools = useMemo(() => {
    return schools.filter(school => {
      const matchSearch = 
        school.name.toLowerCase().includes(directorySearch.toLowerCase()) ||
        school.managerName.toLowerCase().includes(directorySearch.toLowerCase()) ||
        school.pairingCode.toLowerCase().includes(directorySearch.toLowerCase()) ||
        school.district.toLowerCase().includes(directorySearch.toLowerCase());
      
      if (!matchSearch) return false;
      if (directoryFilter === 'all') return true;

      const profile = getSchoolComprehensiveProfile(school, teachers, balances);
      return profile.overallStatus === directoryFilter;
    });
  }, [schools, teachers, balances, directorySearch, directoryFilter]);

  // Available Subjects for this tier
  const availableSubjects = useMemo(() => {
    return Object.keys(SUBJECT_LESSONS_PER_SECTION[tierFilter] || {});
  }, [tierFilter]);

  // Master Analytical Table Aggregates
  const analyticalAggregates = useMemo(() => {
    const totalSchoolsCount = filteredDirectorySchools.length;
    const totalSectionsCount = filteredDirectorySchools.reduce((acc, s) => acc + (s.sectionsCount || 0), 0);
    const totalStudentsCount = filteredDirectorySchools.reduce((acc, s) => acc + (s.studentsCount || 0), 0);
    
    // If a subject is filtered, count teachers and balance for that subject
    let subjectTeachersCount = 0;
    let subjectVacanciesCount = 0;
    let subjectSurplusesCount = 0;

    const schoolIds = new Set(filteredDirectorySchools.map(s => s.id));
    teachers.forEach(t => {
      if (schoolIds.has(t.schoolId)) {
        if (directorySubjectFilter === 'all' || t.specialization === directorySubjectFilter) {
          subjectTeachersCount++;
        }
      }
    });

    balances.forEach(b => {
      if (schoolIds.has(b.schoolId)) {
        if (directorySubjectFilter === 'all' || b.subjectName === directorySubjectFilter) {
          if (b.status === 'vacancy') subjectVacanciesCount++;
          if (b.status === 'surplus') subjectSurplusesCount++;
        }
      }
    });

    return {
      totalSchoolsCount,
      totalSectionsCount,
      totalStudentsCount,
      subjectTeachersCount,
      subjectVacanciesCount,
      subjectSurplusesCount
    };
  }, [filteredDirectorySchools, teachers, balances, directorySubjectFilter]);

  const toggleApproveProposal = (id: string) => {
    setApprovedProposalIds(prev => 
      prev.includes(id) ? prev.filter(pId => pId !== id) : [...prev, id]
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 pb-20 font-sans antialiased" dir="rtl">
      
      {/* 1. Official Header & Ministry Banner */}
      <div className={`shadow-xl border-b sticky top-0 z-40 transition-colors ${
        isPrimary 
          ? 'bg-gradient-to-r from-amber-950 via-amber-900 to-slate-950 border-amber-800/60 text-white' 
          : 'bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-950 border-indigo-900/60 text-white'
      }`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-inner border ${
              isPrimary 
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300' 
                : 'bg-indigo-500/20 border-indigo-400/50 text-indigo-300'
            }`}>
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className={`text-[11px] font-black px-2 py-0.5 rounded border ${
                  isPrimary
                    ? 'bg-amber-900/80 border-amber-500/40 text-amber-300'
                    : 'bg-indigo-900/80 border-indigo-500/40 text-indigo-300'
                }`}>
                  {isPrimary ? 'إدارة التعليم الابتدائي (مغلقة)' : 'إدارة التعليم الثانوي الموحد (متوسط + إعدادي + ثانوي)'}
                </span>
                <span className="text-xs text-slate-400 font-bold hidden sm:inline">وزارة التربية - شعبة الملاك والتخطيط</span>
              </div>
              <h1 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2 mt-0.5">
                {isPrimary ? 'بوابة الإشراف التربوي - إدارة ملاكات التعليم الابتدائي' : 'بوابة الإشراف الاختصاصي - إدارة ملاكات التعليم الثانوي الموحد'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeWindow !== 'home' ? (
              <button
                onClick={() => setActiveWindow('home')}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black border border-indigo-400/30 transition flex items-center gap-1.5 cursor-pointer shadow-md active:scale-95"
                title="الرجوع إلى الصفحة الرئيسية لبوابة الإشراف"
              >
                <Home className="w-4 h-4" />
                <span>الرئيسية (Home)</span>
              </button>
            ) : null}

            <button
              onClick={onBackToApp}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-rose-900/60 text-slate-200 hover:text-white text-xs font-bold border border-white/20 transition flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
              title="العودة إلى تطبيق المدرسة"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>تطبيق المدرسة</span>
            </button>
          </div>
        </div>

        {/* Top Breadcrumb Bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-1.5 bg-black/25 flex items-center justify-between text-xs text-slate-300 border-t border-white/10">
          <div className="flex items-center gap-2 font-bold">
            <span className="cursor-pointer hover:text-white" onClick={() => setActiveWindow('home')}>الرئيسية</span>
            {activeWindow !== 'home' && (
              <>
                <ChevronRight className="w-3 h-3 text-slate-500 rotate-180" />
                <span className="text-amber-400 font-black">
                  {activeWindow === 'directory' && 'نافذة فهرس بطاقات المدارس والملاك الشامل'}
                  {activeWindow === 'schools' && 'نافذة سجل المدارس والشعب'}
                  {activeWindow === 'matrix' && 'نافذة ميزان الملاك والشواغر'}
                  {activeWindow === 'movements' && 'نافذة حركة الملاك المقترحة وإكمال النصاب'}
                  {activeWindow === 'capacity' && 'نافذة الصفوف الخالية والاستيعاب'}
                  {activeWindow === 'orders' && 'نافذة الأوامر الإدارية الرسمية'}
                  {activeWindow === 'schedules' && 'نافذة جداول الحصص والتوزيع المدرسي'}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono">
            <span>المدارس: <strong className="text-white">{stats.totalSchools}</strong></span>
            <span>الملاكات: <strong className="text-white">{stats.totalTeachers}</strong></span>
            <span>الشواغر: <strong className="text-rose-400">{stats.totalVacancies}</strong></span>
            <span>الفوائض: <strong className="text-blue-400">{stats.totalSurpluses}</strong></span>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">

        {/* 2. WINDOW: Central Icon Launcher (لوحة النوافذ والأيقونات الرئيسية) */}
        {activeWindow === 'home' && (
          <div className="space-y-6">
            
            {/* Stage Notice Banner */}
            <div className={`p-4 rounded-2xl shadow-md border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
              isPrimary 
                ? 'bg-gradient-to-r from-amber-900 via-amber-950 to-slate-900 border-amber-700/50 text-white' 
                : 'bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border-indigo-800/50 text-white'
            }`}>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-[11px] font-black ${isPrimary ? 'bg-amber-600 text-white' : 'bg-indigo-600 text-white'}`}>
                    {isPrimary ? 'إدارة مغلقة مستقلة' : 'إدارة موحدة متعددة المراحل'}
                  </span>
                  <h3 className="font-black text-sm sm:text-base">
                    {isPrimary 
                      ? 'بوابة ملاكات المدارس الابتدائية (معزولة عن المدارس الثانوية)'
                      : 'بوابة ملاكات التعليم الثانوي الموحد (المتوسط، الإعدادي، الثانوي الصباحي والمسائي)'}
                  </h3>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
                  {isPrimary
                    ? 'تعمل هذه البوابة بنظام الإدارة المغلقة، حيث تُمنع التسوية أو إكمال النصاب خارج نطاق مدارس ومعلمي المرحلة الابتدائية حصراً.'
                    : 'تسمح هذه الإدارة بإكمال النصاب والتسوية المرنة بين كافة تشكيلات التعليم الثانوي (متوسط وإعدادي وثانوي) مع الالتزام بضوابط الدوام المسائي.'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="text-center px-3 py-1.5 rounded-xl bg-white/10 border border-white/10">
                  <span className="text-[10px] text-slate-400 block font-bold">الحركات المقترحة</span>
                  <span className="text-lg font-black text-amber-400">{proposals.length}</span>
                </div>
                <div className="text-center px-3 py-1.5 rounded-xl bg-white/10 border border-white/10">
                  <span className="text-[10px] text-slate-400 block font-bold">شواغر الإدارة</span>
                  <span className="text-lg font-black text-rose-400">{stats.totalVacancies}</span>
                </div>
              </div>
            </div>

            {/* Quick Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-500 font-bold block">شواغر الملاك (غير المكتمل)</span>
                  <span className="text-2xl font-black text-rose-700">{stats.totalVacancies}</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertCircle className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-500 font-bold block">الفوائض التدريسية</span>
                  <span className="text-2xl font-black text-blue-700">{stats.totalSurpluses}</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-500 font-bold block">مستقر ومكتمل الملاك</span>
                  <span className="text-2xl font-black text-emerald-700">{stats.totalStable}</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-500 font-bold block">الصفوف الخالية الصالحة</span>
                  <span className="text-2xl font-black text-slate-800">{stats.totalVacantClassrooms}</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
              </div>
            </div>

            {/* Central 3D Squircle Icon Launcher Grid (أيقونات مشابهة للتطبيق الأصلي) */}
            <div className="bg-white border-2 border-slate-200 rounded-3xl p-6 md:p-8 shadow-xl relative overflow-hidden space-y-6">
              
              <div className="flex items-center justify-between pb-3 border-b-2 border-slate-100">
                <div className="flex items-center gap-2">
                  <LayoutGrid className="w-5 h-5 text-indigo-600" />
                  <h2 className="text-base md:text-lg font-black text-slate-900">
                    نوافذ وتطبيقات إدارة الملاك المركزي
                  </h2>
                </div>
                <span className="text-xs font-black text-indigo-600 bg-indigo-50 border border-indigo-100 px-3 py-1 rounded-xl shadow-xs">
                  اضغط على أي تطبيق للفتح الفوري 🚀
                </span>
              </div>

              {/* Responsive App Launcher Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 gap-6 md:gap-8 justify-items-center">
                
                {/* 1. جدول التحليل الإحصائي */}
                <button
                  onClick={() => setActiveWindow('directory')}
                  className="group flex flex-col items-center text-center cursor-pointer transition-all duration-200 transform hover:-translate-y-1.5 focus:outline-hidden rounded-2xl p-2 w-full max-w-[150px]"
                >
                  <div className="relative w-20 h-20 md:w-22 md:h-22 bg-gradient-to-br from-purple-600 via-indigo-600 to-purple-800 text-white flex items-center justify-center transition-all duration-300 group-hover:scale-105 border-2 border-white shadow-lg rounded-[26%]">
                    <div className="absolute inset-0 bg-gradient-to-t from-transparent via-white/10 to-white/20 rounded-[inherit] pointer-events-none" />
                    <BookOpen className="w-9 h-9 md:w-10 md:h-10 text-white drop-shadow-xs group-hover:rotate-3 transition-transform duration-300 z-10" />
                    <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full text-[10px] font-black shadow-lg border-2 border-white bg-purple-100 text-purple-950">
                      {schools.length} مدرسة
                    </span>
                  </div>
                  <span className="mt-3 text-xs md:text-sm font-extrabold text-slate-800 group-hover:text-purple-600 transition-colors leading-tight">
                    جدول التحليل الإحصائي
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5 line-clamp-1 font-medium">
                    فهرس المواد والشعب
                  </span>
                </button>

                {/* 2. الملاك الابتدائي / الثانوي */}
                <button
                  onClick={() => setActiveWindow('schools')}
                  className="group flex flex-col items-center text-center cursor-pointer transition-all duration-200 transform hover:-translate-y-1.5 focus:outline-hidden rounded-2xl p-2 w-full max-w-[150px]"
                >
                  <div className="relative w-20 h-20 md:w-22 md:h-22 bg-gradient-to-br from-blue-600 via-cyan-600 to-blue-800 text-white flex items-center justify-center transition-all duration-300 group-hover:scale-105 border-2 border-white shadow-lg rounded-[26%]">
                    <div className="absolute inset-0 bg-gradient-to-t from-transparent via-white/10 to-white/20 rounded-[inherit] pointer-events-none" />
                    <School className="w-9 h-9 md:w-10 md:h-10 text-white drop-shadow-xs group-hover:rotate-3 transition-transform duration-300 z-10" />
                    <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full text-[10px] font-black shadow-lg border-2 border-white bg-blue-100 text-blue-950">
                      {isPrimary ? 'ابتدائي' : 'ثانوي'}
                    </span>
                  </div>
                  <span className="mt-3 text-xs md:text-sm font-extrabold text-slate-800 group-hover:text-blue-600 transition-colors leading-tight">
                    {isPrimary ? 'الملاك الابتدائي' : 'الملاك الثانوي'}
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5 line-clamp-1 font-medium">
                    شريط المواد والعمر والإدارة
                  </span>
                </button>

                {/* 3. جداول الحصص والتوزيع */}
                <button
                  onClick={() => setActiveWindow('schedules')}
                  className="group flex flex-col items-center text-center cursor-pointer transition-all duration-200 transform hover:-translate-y-1.5 focus:outline-hidden rounded-2xl p-2 w-full max-w-[150px]"
                >
                  <div className="relative w-20 h-20 md:w-22 md:h-22 bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-700 text-white flex items-center justify-center transition-all duration-300 group-hover:scale-105 border-2 border-white shadow-lg rounded-[26%]">
                    <div className="absolute inset-0 bg-gradient-to-t from-transparent via-white/10 to-white/20 rounded-[inherit] pointer-events-none" />
                    <Calendar className="w-9 h-9 md:w-10 md:h-10 text-white drop-shadow-xs group-hover:rotate-3 transition-transform duration-300 z-10" />
                    <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full text-[10px] font-black shadow-lg border-2 border-white bg-sky-100 text-sky-950">
                      الجداول 📅
                    </span>
                  </div>
                  <span className="mt-3 text-xs md:text-sm font-extrabold text-slate-800 group-hover:text-sky-600 transition-colors leading-tight">
                    جداول الحصص المدرسية
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5 line-clamp-1 font-medium">
                    استعراض وفرض الجداول
                  </span>
                </button>

                {/* 4. حركة الملاك المقترحة */}
                <button
                  onClick={() => setActiveWindow('movements')}
                  className="group flex flex-col items-center text-center cursor-pointer transition-all duration-200 transform hover:-translate-y-1.5 focus:outline-hidden rounded-2xl p-2 w-full max-w-[150px]"
                >
                  <div className="relative w-20 h-20 md:w-22 md:h-22 bg-gradient-to-br from-amber-500 via-orange-500 to-amber-700 text-slate-950 flex items-center justify-center transition-all duration-300 group-hover:scale-105 border-2 border-white shadow-lg rounded-[26%]">
                    <div className="absolute inset-0 bg-gradient-to-t from-transparent via-white/10 to-white/20 rounded-[inherit] pointer-events-none" />
                    <ArrowRightLeft className="w-9 h-9 md:w-10 md:h-10 text-slate-950 drop-shadow-xs group-hover:rotate-3 transition-transform duration-300 z-10" />
                    <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full text-[10px] font-black shadow-lg border-2 border-white bg-amber-100 text-amber-950">
                      {proposals.length} حركة
                    </span>
                  </div>
                  <span className="mt-3 text-xs md:text-sm font-extrabold text-slate-800 group-hover:text-amber-600 transition-colors leading-tight">
                    حركة الملاك المقترحة
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5 line-clamp-1 font-medium">
                    إكمال النصاب وسد الشواغر
                  </span>
                </button>

                {/* 5. ميزان الملاك والشواغر */}
                <button
                  onClick={() => setActiveWindow('matrix')}
                  className="group flex flex-col items-center text-center cursor-pointer transition-all duration-200 transform hover:-translate-y-1.5 focus:outline-hidden rounded-2xl p-2 w-full max-w-[150px]"
                >
                  <div className="relative w-20 h-20 md:w-22 md:h-22 bg-gradient-to-br from-indigo-600 via-purple-600 to-indigo-800 text-white flex items-center justify-center transition-all duration-300 group-hover:scale-105 border-2 border-white shadow-lg rounded-[26%]">
                    <div className="absolute inset-0 bg-gradient-to-t from-transparent via-white/10 to-white/20 rounded-[inherit] pointer-events-none" />
                    <Layers className="w-9 h-9 md:w-10 md:h-10 text-white drop-shadow-xs group-hover:rotate-3 transition-transform duration-300 z-10" />
                    <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full text-[10px] font-black shadow-lg border-2 border-white bg-rose-100 text-rose-950">
                      {stats.totalVacancies} شاغر
                    </span>
                  </div>
                  <span className="mt-3 text-xs md:text-sm font-extrabold text-slate-800 group-hover:text-indigo-600 transition-colors leading-tight">
                    ميزان الملاك والشواغر
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5 line-clamp-1 font-medium">
                    المقرر vs الفعلي
                  </span>
                </button>

                {/* 6. الصفوف الخالية والاستيعاب */}
                <button
                  onClick={() => setActiveWindow('capacity')}
                  className="group flex flex-col items-center text-center cursor-pointer transition-all duration-200 transform hover:-translate-y-1.5 focus:outline-hidden rounded-2xl p-2 w-full max-w-[150px]"
                >
                  <div className="relative w-20 h-20 md:w-22 md:h-22 bg-gradient-to-br from-emerald-500 via-teal-600 to-emerald-800 text-white flex items-center justify-center transition-all duration-300 group-hover:scale-105 border-2 border-white shadow-lg rounded-[26%]">
                    <div className="absolute inset-0 bg-gradient-to-t from-transparent via-white/10 to-white/20 rounded-[inherit] pointer-events-none" />
                    <Building2 className="w-9 h-9 md:w-10 md:h-10 text-white drop-shadow-xs group-hover:rotate-3 transition-transform duration-300 z-10" />
                    <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full text-[10px] font-black shadow-lg border-2 border-white bg-emerald-100 text-emerald-950">
                      {stats.totalVacantClassrooms} صف خالٍ
                    </span>
                  </div>
                  <span className="mt-3 text-xs md:text-sm font-extrabold text-slate-800 group-hover:text-emerald-600 transition-colors leading-tight">
                    الصفوف الخالية والاستيعاب
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5 line-clamp-1 font-medium">
                    قياس الكثافة والتوسع
                  </span>
                </button>

                {/* 7. الأوامر والكتب الإدارية */}
                <button
                  onClick={() => setActiveWindow('orders')}
                  className="group flex flex-col items-center text-center cursor-pointer transition-all duration-200 transform hover:-translate-y-1.5 focus:outline-hidden rounded-2xl p-2 w-full max-w-[150px]"
                >
                  <div className="relative w-20 h-20 md:w-22 md:h-22 bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 text-white flex items-center justify-center transition-all duration-300 group-hover:scale-105 border-2 border-white shadow-lg rounded-[26%]">
                    <div className="absolute inset-0 bg-gradient-to-t from-transparent via-white/10 to-white/20 rounded-[inherit] pointer-events-none" />
                    <FileCheck2 className="w-9 h-9 md:w-10 md:h-10 text-amber-400 drop-shadow-xs group-hover:rotate-3 transition-transform duration-300 z-10" />
                    <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full text-[10px] font-black shadow-lg border-2 border-white bg-slate-200 text-slate-900">
                      {approvedProposalIds.length} أمر
                    </span>
                  </div>
                  <span className="mt-3 text-xs md:text-sm font-extrabold text-slate-800 group-hover:text-slate-900 transition-colors leading-tight">
                    الأوامر الرسمية
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5 line-clamp-1 font-medium">
                    كتب التنسيب والتسوية
                  </span>
                </button>

                {/* 8. صندوق رسائل المدارس */}
                <button
                  onClick={() => { refreshMessages(); setActiveWindow('messages'); }}
                  className="group flex flex-col items-center text-center cursor-pointer transition-all duration-200 transform hover:-translate-y-1.5 focus:outline-hidden rounded-2xl p-2 w-full max-w-[150px]"
                >
                  <div className="relative w-20 h-20 md:w-22 md:h-22 bg-gradient-to-br from-rose-500 via-pink-600 to-purple-700 text-white flex items-center justify-center transition-all duration-300 group-hover:scale-105 border-2 border-white shadow-lg rounded-[26%]">
                    <div className="absolute inset-0 bg-gradient-to-t from-transparent via-white/10 to-white/20 rounded-[inherit] pointer-events-none" />
                    <Mail className="w-9 h-9 md:w-10 md:h-10 text-white drop-shadow-xs group-hover:rotate-3 transition-transform duration-300 z-10" />
                    {pendingMessagesCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 animate-ping" />
                    )}
                    <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full text-[10px] font-black shadow-lg border-2 border-white bg-rose-100 text-rose-950">
                      {pendingMessagesCount > 0 ? `${pendingMessagesCount} وارد` : 'وارد 📩'}
                    </span>
                  </div>
                  <span className="mt-3 text-xs md:text-sm font-extrabold text-slate-800 group-hover:text-rose-600 transition-colors leading-tight">
                    رسائل المدارس
                  </span>
                  <span className="text-[11px] text-slate-400 mt-0.5 line-clamp-1 font-medium">
                    طلبات إضافة الملاك
                  </span>
                </button>

              </div>
            </div>

          </div>
        )}
        
        {/* 2.5 WINDOW: Master Analytical Table & School Register (جدول التحليل الإحصائي الموزع وفهرس الشعب والمواد) */}
        {activeWindow === 'directory' && (
          <div className="space-y-4">
            
            {/* Top Bar */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <LayoutGrid className="w-5 h-5 text-purple-600" />
                  <span>جدول التحليل الإحصائي وإدارة ملاك المواد والشعب</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  جدول قياسي موزع بأعداد المدرسين لكل مادة وعدد الشعب الإجمالي، مع فلاتر سريعة للفرز وعزل المواد وكبسولات بطاقات سريعة لكل مدرسة.
                </p>
              </div>

              <button
                onClick={() => setActiveWindow('home')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 rotate-180" />
                <span>الرئيسية (Home)</span>
              </button>
            </div>

            {/* Quick School Badges / Compact Icons Row (البطاقات على شكل أيقونات صغيرة مصفوفة بأعلى الجدول) */}
            <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs px-1">
                <span className="font-black text-slate-700 flex items-center gap-1.5">
                  <School className="w-4 h-4 text-purple-600" />
                  <span>كبسولات المدارس الميدانية (انقر لفتح البطاقة الفردية السريعة):</span>
                </span>
                <span className="text-[11px] text-slate-400 font-bold">
                  {filteredDirectorySchools.length} مدرسة
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1.5 pt-0.5">
                {filteredDirectorySchools.map(school => {
                  const profile = getSchoolComprehensiveProfile(school, teachers, balances);
                  const isStable = profile.overallStatus === 'stable';
                  const isVacancy = profile.overallStatus === 'vacancy';
                  const isSurplus = profile.overallStatus === 'surplus';
                  const isMixed = profile.overallStatus === 'mixed';

                  return (
                    <button
                      key={school.id}
                      onClick={() => setSelectedSchoolForProfile(school)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-black transition flex items-center gap-2 shrink-0 shadow-2xs hover:shadow-xs cursor-pointer ${
                        isVacancy ? 'bg-rose-50/80 border-rose-300 text-rose-900 hover:bg-rose-100' :
                        isSurplus ? 'bg-blue-50/80 border-blue-300 text-blue-900 hover:bg-blue-100' :
                        isMixed ? 'bg-amber-50/80 border-amber-300 text-amber-900 hover:bg-amber-100' :
                        'bg-slate-50 border-slate-200 text-slate-800 hover:bg-emerald-50 hover:border-emerald-300'
                      }`}
                      title={`${school.name} - ${profile.statusBadge.label}`}
                    >
                      {/* Pulsing Dot */}
                      <span className="relative flex h-2 w-2 shrink-0">
                        {isVacancy && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-80" />}
                        <span className={`relative inline-flex rounded-full h-2 w-2 ${
                          isVacancy ? 'bg-rose-600' : isSurplus ? 'bg-blue-600' : isMixed ? 'bg-amber-500' : 'bg-emerald-500'
                        }`} />
                      </span>
                      <span className="truncate max-w-[150px]">{school.name}</span>
                      <span className="text-[10px] font-mono px-1 py-0.2 rounded bg-white/80 border border-black/5 text-slate-600">
                        {school.sectionsCount} ش
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Smart Analytical Aggregate Summary Bar (شريط المجاميع والتحليل السريع) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs text-center">
                <span className="text-[10px] font-bold text-slate-400 block">إجمالي المدارس المفروزة</span>
                <span className="text-base font-black text-slate-900">{analyticalAggregates.totalSchoolsCount}</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs text-center">
                <span className="text-[10px] font-bold text-slate-400 block">إجمالي الشعب الفعلية</span>
                <span className="text-base font-black text-indigo-700">{analyticalAggregates.totalSectionsCount} شعبة</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs text-center">
                <span className="text-[10px] font-bold text-slate-400 block">إجمالي الطلاب</span>
                <span className="text-base font-black text-slate-800">{analyticalAggregates.totalStudentsCount} طالب</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-purple-200 bg-purple-50/30 shadow-2xs text-center">
                <span className="text-[10px] font-bold text-purple-700 block">
                  {directorySubjectFilter === 'all' ? 'إجمالي كادر المدرسين' : `مدرسي ${directorySubjectFilter}`}
                </span>
                <span className="text-base font-black text-purple-900">{analyticalAggregates.subjectTeachersCount} تدريسي</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-rose-200 bg-rose-50/30 shadow-2xs text-center">
                <span className="text-[10px] font-bold text-rose-700 block">شواغر ونقص ملاك</span>
                <span className="text-base font-black text-rose-700">{analyticalAggregates.subjectVacanciesCount} مادة/شاغر</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-blue-200 bg-blue-50/30 shadow-2xs text-center">
                <span className="text-[10px] font-bold text-blue-700 block">فوائض تدريسية</span>
                <span className="text-base font-black text-blue-700">{analyticalAggregates.subjectSurplusesCount} مادة/فائض</span>
              </div>
            </div>

            {/* Filter Toolbar (فلاتر الجدول الدقيقة) */}
            <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  placeholder="ابحث باسم المدرسة، المدير، القضاء، أو الرمز..."
                  className="w-full pl-3 pr-9 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-hidden focus:border-purple-500 font-bold"
                />
              </div>

              {/* Subject Filter (فلترة المادة الدراسية لتظهر كل مادة كم عدد المدرسين فيها) */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 bg-purple-50 px-2.5 py-1 rounded-xl border border-purple-200 text-xs">
                  <span className="font-black text-purple-900">المادة الدراسية:</span>
                  <select
                    value={directorySubjectFilter}
                    onChange={(e) => setDirectorySubjectFilter(e.target.value)}
                    className="bg-transparent font-bold text-purple-800 text-xs focus:outline-hidden"
                  >
                    <option value="all">عرض جدول جميع المواد المشتركة</option>
                    {availableSubjects.map(sub => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                </div>

                {/* Status Filter */}
                <select
                  value={directoryFilter}
                  onChange={(e) => setDirectoryFilter(e.target.value as any)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold bg-white text-slate-700"
                >
                  <option value="all">جميع الحالات ({schools.length})</option>
                  <option value="stable">مستقرة ومكتملة الملاك 🟢</option>
                  <option value="vacancy">بها شواغر وملاك غير مكتمل 🔴</option>
                  <option value="surplus">بها ملاك فائض 🔵</option>
                  <option value="mixed">تفاوت ومزيج 🟠</option>
                </select>
              </div>
            </div>

            {/* Master Analytical Table (جدول بأعداد المدرسين لكل مادة في كل مدرسة وعدد الشعب) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto max-h-[650px] overflow-y-auto">
                <table className="w-full text-right text-xs border-collapse">
                  <thead className="bg-slate-100/90 text-slate-700 font-black sticky top-0 z-20 shadow-2xs border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3 w-10 text-center">#</th>
                      <th className="py-3 px-3 min-w-[180px]">المدرسة والرمز</th>
                      <th className="py-3 px-2 text-center min-w-[70px]">الشعب</th>
                      <th className="py-3 px-2 text-center min-w-[70px]">الطلاب</th>
                      <th className="py-3 px-2 text-center min-w-[80px]">صفوف خالية</th>
                      <th className="py-3 px-2 text-center min-w-[90px]">إجمالي الكادر</th>
                      
                      {/* Dynamic Subject Columns or Single Focused Subject Column */}
                      {directorySubjectFilter === 'all' ? (
                        availableSubjects.map(sub => (
                          <th key={sub} className="py-3 px-2 text-center min-w-[85px] border-r border-slate-200 text-[11px]">
                            {sub}
                          </th>
                        ))
                      ) : (
                        <>
                          <th className="py-3 px-3 text-center min-w-[120px] border-r border-purple-200 bg-purple-100/70 text-purple-900 font-black">
                            مدرسي {directorySubjectFilter}
                          </th>
                          <th className="py-3 px-3 text-center min-w-[100px] border-r border-purple-200 bg-purple-50 text-purple-900">
                            الحصص المطلوبة
                          </th>
                          <th className="py-3 px-3 text-center min-w-[100px] border-r border-purple-200 bg-purple-50 text-purple-900">
                            النصاب المتوفر
                          </th>
                          <th className="py-3 px-3 text-center min-w-[110px] border-r border-purple-200 bg-purple-100/70 text-purple-900 font-black">
                            موقف المادة
                          </th>
                        </>
                      )}

                      <th className="py-3 px-3 text-center min-w-[120px] border-r border-slate-200">الحالة العامة</th>
                      <th className="py-3 px-2 text-center w-24">إجراء</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {filteredDirectorySchools.length === 0 ? (
                      <tr>
                        <td colSpan={availableSubjects.length + 8} className="py-12 text-center text-slate-400 font-bold">
                          لا توجد مدارس مطابقة لبحثك في هذه الإدارة
                        </td>
                      </tr>
                    ) : (
                      filteredDirectorySchools.map((school, sIdx) => {
                        const profile = getSchoolComprehensiveProfile(school, teachers, balances);
                        const isStable = profile.overallStatus === 'stable';
                        const isVacancy = profile.overallStatus === 'vacancy';
                        const isSurplus = profile.overallStatus === 'surplus';
                        const isMixed = profile.overallStatus === 'mixed';
                        const schoolTeachers = teachers.filter(t => t.schoolId === school.id);

                        return (
                          <React.Fragment key={school.id}>
                            <tr className="hover:bg-purple-50/30 transition-colors">
                            {/* # Index */}
                            <td className="py-2.5 px-3 text-center font-mono text-slate-400 text-[11px]">
                              {sIdx + 1}
                            </td>

                            {/* School Name & District */}
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${
                                  isVacancy ? 'bg-rose-500 animate-pulse' :
                                  isSurplus ? 'bg-blue-500' :
                                  isMixed ? 'bg-amber-500' : 'bg-emerald-500'
                                }`} />
                                <div className="truncate">
                                  <span className="font-black text-slate-900 text-xs block truncate hover:text-purple-700 cursor-pointer"
                                    onClick={() => setSelectedSchoolForProfile(school)}>
                                    {school.name}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-bold block">
                                    {school.district} • {school.shift === 'evening' ? 'مسائي' : 'صباحي'}
                                  </span>
                                </div>
                              </div>
                            </td>

                            {/* Sections Count */}
                            <td className="py-2.5 px-2 text-center font-mono font-black text-indigo-700 bg-indigo-50/20">
                              {school.sectionsCount}
                            </td>

                            {/* Students Count */}
                            <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-700">
                              {school.studentsCount}
                            </td>

                            {/* Vacant Classrooms */}
                            <td className="py-2.5 px-2 text-center font-mono font-black">
                              <span className={school.vacantClassrooms > 0 ? 'text-emerald-700' : 'text-slate-400'}>
                                {school.vacantClassrooms}
                              </span>
                            </td>

                            {/* Total Teachers */}
                            <td className="py-2.5 px-2 text-center font-mono font-black text-purple-700 bg-purple-50/20">
                              {schoolTeachers.length}
                            </td>

                            {/* Multi-Subject Columns OR Focused Single Subject View */}
                            {directorySubjectFilter === 'all' ? (
                              availableSubjects.map(sub => {
                                const subTeachers = schoolTeachers.filter(t => t.specialization === sub);
                                const balance = balances.find(b => b.schoolId === school.id && b.subjectName === sub);
                                const count = subTeachers.length;
                                const isVac = balance?.status === 'vacancy';
                                const isSur = balance?.status === 'surplus';

                                return (
                                  <td 
                                    key={sub} 
                                    className={`py-2.5 px-2 text-center font-mono border-r border-slate-100 ${
                                      isVac ? 'bg-rose-50/60 font-black text-rose-800' :
                                      isSur ? 'bg-blue-50/60 font-black text-blue-800' :
                                      count === 0 ? 'text-slate-300' : 'font-bold text-slate-700'
                                    }`}
                                    title={`${sub}: ${count} مدرس (${balance?.requiredLessons || 0} حصة مطلوبة vs ${balance?.totalQuota || 0} نصاب)`}
                                  >
                                    <span className={`px-1.5 py-0.5 rounded text-[11px] ${
                                      isVac ? 'border border-rose-200' :
                                      isSur ? 'border border-blue-200' : ''
                                    }`}>
                                      {count}
                                    </span>
                                  </td>
                                );
                              })
                            ) : (() => {
                              const subTeachers = schoolTeachers.filter(t => t.specialization === directorySubjectFilter);
                              const balance = balances.find(b => b.schoolId === school.id && b.subjectName === directorySubjectFilter);
                              const isVac = balance?.status === 'vacancy';
                              const isSur = balance?.status === 'surplus';

                              return (
                                <>
                                  {/* Teachers Count */}
                                  <td className={`py-2.5 px-3 text-center font-mono font-black border-r border-purple-100 text-sm ${
                                    isVac ? 'text-rose-700 bg-rose-50/50' :
                                    isSur ? 'text-blue-700 bg-blue-50/50' :
                                    'text-purple-800 bg-purple-50/30'
                                  }`}>
                                    {subTeachers.length}
                                  </td>

                                  {/* Required Lessons */}
                                  <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-600 border-r border-slate-100">
                                    {balance?.requiredLessons ?? (school.sectionsCount * (SUBJECT_LESSONS_PER_SECTION[tierFilter]?.[directorySubjectFilter] || 0))} حصة
                                  </td>

                                  {/* Available Quota */}
                                  <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-600 border-r border-slate-100">
                                    {balance?.totalQuota ?? (subTeachers.reduce((acc, t) => acc + (t.weeklyQuota || 24), 0))} حصة
                                  </td>

                                  {/* Status */}
                                  <td className="py-2.5 px-3 text-center border-r border-purple-100">
                                    {isVac ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300">
                                        شاغر ({balance?.balanceHours} ح)
                                      </span>
                                    ) : isSur ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800 border border-blue-300">
                                        فائض (+{balance?.balanceHours} ح)
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                                        مكتفٍ ومستقر
                                      </span>
                                    )}
                                  </td>
                                </>
                              );
                            })()}

                            {/* Overall Status Badge */}
                            <td className="py-2.5 px-3 text-center border-r border-slate-100">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${
                                isStable ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' :
                                isVacancy ? 'bg-rose-50 text-rose-800 border border-rose-200' :
                                isSurplus ? 'bg-blue-50 text-blue-800 border border-blue-200' :
                                'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}>
                                {profile.statusBadge.label}
                              </span>
                            </td>

                            {/* Action / View Profile Button */}
                            <td className="py-2.5 px-2 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  onClick={() => setExpandedSchoolId(expandedSchoolId === school.id ? null : school.id)}
                                  className={`p-1.5 rounded-lg transition cursor-pointer flex items-center gap-0.5 ${
                                    expandedSchoolId === school.id 
                                      ? 'bg-purple-700 text-white shadow-xs' 
                                      : 'bg-purple-50 hover:bg-purple-100 text-purple-700'
                                  }`}
                                  title={expandedSchoolId === school.id ? 'طي التفاصيل' : 'توسعة نصاب الكادر والجدول'}
                                >
                                  {expandedSchoolId === school.id ? (
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  onClick={() => setSelectedSchoolForProfile(school)}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                                  title="عرض البطاقة الكاملة"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>

                          {/* Expanded School Details Row (نصاب الأساتذة والصفوف الموكلين بها وجدول المدرسة) */}
                          {expandedSchoolId === school.id && (
                            <tr className="bg-slate-50/90 border-b-2 border-purple-300">
                              <td colSpan={directorySubjectFilter === 'all' ? availableSubjects.length + 8 : 11} className="p-4">
                                <div className="bg-white rounded-2xl border-2 border-purple-200 p-4 shadow-md space-y-4 text-right">
                                  
                                  {/* Header inside expansion */}
                                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                                    <div className="flex items-center gap-2">
                                      <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center">
                                        <Users className="w-4 h-4" />
                                      </div>
                                      <div>
                                        <h4 className="font-black text-slate-900 text-sm flex items-center gap-2">
                                          <span>تفاصيل ملاك وأنصبة:</span>
                                          <span className="text-purple-700">{school.name}</span>
                                        </h4>
                                        <p className="text-[11px] text-slate-400 font-bold">
                                          الصفوف والشعب الموكلين بها ومطابقة نصاب جدول الدروس الأسبوعي
                                        </p>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-black bg-indigo-50 text-indigo-800 border border-indigo-200 px-3 py-1 rounded-xl font-mono">
                                        عدد الشعب: {school.sectionsCount} • الكادر: {schoolTeachers.length} مدرس
                                      </span>
                                      <button
                                        onClick={() => setActiveWindow('schedules')}
                                        className="text-xs font-black bg-purple-600 hover:bg-purple-700 text-white px-3 py-1 rounded-xl transition flex items-center gap-1 cursor-pointer shadow-xs"
                                      >
                                        <Calendar className="w-3.5 h-3.5" />
                                        <span>عرض جدول الحصص الأسبوعي</span>
                                      </button>
                                    </div>
                                  </div>

                                  {/* Teachers Breakdown Table */}
                                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                                    <table className="w-full text-right text-xs">
                                      <thead className="bg-slate-100 text-slate-700 font-black border-b border-slate-200">
                                        <tr>
                                          <th className="py-2 px-3">اسم المدرس / الأستاذ</th>
                                          <th className="py-2 px-3">الاختصاص التدريسي</th>
                                          <th className="py-2 px-2 text-center">النصاب القانوني</th>
                                          <th className="py-2 px-2 text-center">الحصص المسندة</th>
                                          <th className="py-2 px-3 text-center">حالة النصاب</th>
                                          <th className="py-2 px-3">الصفوف والشعب الموكل بها (من الجدول)</th>
                                          <th className="py-2 px-3 font-mono text-[11px]">تاريخ المباشرة</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {schoolTeachers.length === 0 ? (
                                          <tr>
                                            <td colSpan={7} className="py-4 text-center text-slate-400 font-bold">
                                              لا يوجد مدرسون مسجلون في هذه المدرسة
                                            </td>
                                          </tr>
                                        ) : (
                                          schoolTeachers.map(t => {
                                            const quota = t.weeklyQuota || 24;
                                            const assigned = t.assignedLessons || 0;
                                            const diff = quota - assigned;
                                            const classes = t.assignedClasses && t.assignedClasses.length > 0
                                              ? t.assignedClasses
                                              : [`الشعبة الأولى`, `الشعبة الثانية`];

                                            return (
                                              <tr key={t.id} className="hover:bg-purple-50/20">
                                                <td className="py-2.5 px-3 font-black text-slate-900">
                                                  {t.name}
                                                </td>
                                                <td className="py-2.5 px-3 font-bold text-slate-800">
                                                  {t.specialization}
                                                </td>
                                                <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-700">
                                                  {quota} حصة
                                                </td>
                                                <td className="py-2.5 px-2 text-center font-mono font-black text-indigo-700 bg-indigo-50/40">
                                                  {assigned} حصة
                                                </td>
                                                <td className="py-2.5 px-3 text-center">
                                                  {diff === 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                                                      مكتمل النصاب ({assigned}/{quota})
                                                    </span>
                                                  )}
                                                  {diff > 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800">
                                                      فائض (+{diff} حصة فراغ)
                                                    </span>
                                                  )}
                                                  {diff < 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
                                                      عبء زائد (+{Math.abs(diff)})
                                                    </span>
                                                  )}
                                                </td>
                                                <td className="py-2.5 px-3">
                                                  <div className="flex items-center gap-1 flex-wrap">
                                                    {classes.map((cls, cIdx) => (
                                                      <span key={cIdx} className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-900 border border-purple-200 text-[10px] font-bold">
                                                        {cls}
                                                      </span>
                                                    ))}
                                                  </div>
                                                </td>
                                                <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                                  {t.joinedSchoolDate}
                                                </td>
                                              </tr>
                                            );
                                          })
                                        )}
                                      </tbody>
                                    </table>
                                  </div>

                                </div>
                              </td>
                            </tr>
                          )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>

                  {/* Summary Footer Row (سطر المجاميع الإجمالية لأسفل الجدول) */}
                  <tfoot className="bg-slate-100 font-black text-slate-800 border-t-2 border-slate-300 sticky bottom-0 z-10">
                    <tr>
                      <td colSpan={2} className="py-2.5 px-3 font-black text-xs text-slate-900">
                        المجموع الكلي ({analyticalAggregates.totalSchoolsCount} مدرسة)
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono font-black text-indigo-800 bg-indigo-50/50">
                        {analyticalAggregates.totalSectionsCount}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono font-black text-slate-900">
                        {analyticalAggregates.totalStudentsCount}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono font-black text-emerald-800">
                        {filteredDirectorySchools.reduce((acc, s) => acc + (s.vacantClassrooms || 0), 0)}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono font-black text-purple-900 bg-purple-50/50">
                        {directorySubjectFilter === 'all' ? (
                          teachers.filter(t => filteredDirectorySchools.some(s => s.id === t.schoolId)).length
                        ) : analyticalAggregates.subjectTeachersCount}
                      </td>

                      {/* Subject Totals */}
                      {directorySubjectFilter === 'all' ? (
                        availableSubjects.map(sub => {
                          const schoolIds = new Set(filteredDirectorySchools.map(s => s.id));
                          const totalSubTeachers = teachers.filter(t => schoolIds.has(t.schoolId) && t.specialization === sub).length;
                          return (
                            <td key={sub} className="py-2.5 px-2 text-center font-mono text-[11px] border-r border-slate-200">
                              {totalSubTeachers}
                            </td>
                          );
                        })
                      ) : (
                        <>
                          <td className="py-2.5 px-3 text-center font-mono font-black text-purple-900 border-r border-purple-200">
                            {analyticalAggregates.subjectTeachersCount}
                          </td>
                          <td colSpan={3} className="py-2.5 px-3 text-center text-[11px] text-slate-500 border-r border-purple-200">
                            تحليل مادة: {directorySubjectFilter}
                          </td>
                        </>
                      )}

                      <td colSpan={2} className="py-2.5 px-3 text-center text-slate-500 font-bold text-[10px]">
                        مديرية التخطيط والملاك
                      </td>
                    </tr>
                  </tfoot>

                </table>
              </div>
            </div>

          </div>
        )}

        {/* 2.6 WINDOW: School Requests & Principal Messages (صندوق رسائل وطلبات المدارس الواردة) */}
        {activeWindow === 'messages' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <Mail className="w-5 h-5 text-pink-600" />
                  <span>صندوق رسائل وطلبات المدارس الواردة للإشراف</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  استعراض مباشر لطلبات إدارات المدارس لإضافة أو تعديل الملاك وسد الشواغر، مع إمكانية الرد الفوري أو التوجيه بالتسوية.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={refreshMessages}
                  className="px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>تحديث الرسائل</span>
                </button>
                <button
                  onClick={() => setActiveWindow('home')}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 rotate-180" />
                  <span>الرئيسية (Home)</span>
                </button>
              </div>
            </div>

            {/* Messages List & Review Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              
              {/* Message List Column */}
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between px-2">
                  <span className="text-xs font-black text-slate-700">قائمة الطلبات الواردة ({messages.filter(m => m.tier === tierFilter).length})</span>
                  <span className="text-[11px] font-bold text-pink-700 bg-pink-50 px-2 py-0.5 rounded-full border border-pink-200">
                    {pendingMessagesCount} بانتظار المراجعة
                  </span>
                </div>

                <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
                  {messages.filter(m => m.tier === tierFilter).length === 0 ? (
                    <div className="py-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-400 font-bold">
                      لا توجد أي رسائل واردة من المدارس في هذه الإدارة
                    </div>
                  ) : (
                    messages
                      .filter(m => m.tier === tierFilter)
                      .map(msg => (
                        <div
                          key={msg.id}
                          onClick={() => {
                            setSelectedMessage(msg);
                            setSupervisorReplyText(msg.supervisorReply || '');
                          }}
                          className={`p-4 rounded-2xl border-2 transition-all cursor-pointer relative text-right space-y-2 ${
                            selectedMessage?.id === msg.id
                              ? 'border-pink-600 bg-pink-50/50 shadow-md'
                              : 'border-slate-200 bg-white hover:border-pink-300 shadow-xs'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              msg.urgency === 'critical' ? 'bg-rose-100 text-rose-800 animate-pulse' :
                              msg.urgency === 'urgent' ? 'bg-amber-100 text-amber-800' :
                              'bg-slate-100 text-slate-700'
                            }`}>
                              {msg.urgency === 'critical' ? '🔴 أسبقية قصوى' : msg.urgency === 'urgent' ? '🟡 عاجل' : '⚪ عادي'}
                            </span>

                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              msg.status === 'resolved' ? 'bg-emerald-100 text-emerald-800' :
                              msg.status === 'reviewed' ? 'bg-blue-100 text-blue-800' :
                              'bg-rose-100 text-rose-800'
                            }`}>
                              {msg.status === 'resolved' ? 'تمت التسوية' :
                               msg.status === 'reviewed' ? 'قيد المتابعة' :
                               'طلب جديد وارد'}
                            </span>
                          </div>

                          <h4 className="font-black text-xs text-slate-900 leading-snug">
                            {msg.title}
                          </h4>

                          <div className="flex items-center justify-between text-[11px] text-slate-500 font-bold pt-1 border-t border-slate-100">
                            <span>{msg.schoolName}</span>
                            <span className="font-mono text-[10px]">{new Date(msg.timestamp).toLocaleDateString('ar-IQ')}</span>
                          </div>
                        </div>
                      ))
                  )}
                </div>
              </div>

              {/* Message Details & Reply Panel */}
              <div className="lg:col-span-7">
                {selectedMessage ? (
                  <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 shadow-sm space-y-5 text-right">
                    
                    {/* Header */}
                    <div className="border-b border-slate-100 pb-4">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-mono px-2 py-0.5 bg-slate-100 rounded text-slate-600 font-bold">
                          رمز: {selectedMessage.schoolId}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-black ${
                            selectedMessage.urgency === 'critical' ? 'bg-rose-100 text-rose-800' :
                            selectedMessage.urgency === 'urgent' ? 'bg-amber-100 text-amber-800' :
                            'bg-slate-100 text-slate-700'
                          }`}>
                            الأسبقية: {selectedMessage.urgency === 'critical' ? 'حرجة وقصوى' : selectedMessage.urgency === 'urgent' ? 'عاجلة' : 'عادية'}
                          </span>
                        </div>
                      </div>

                      <h3 className="text-base font-black text-slate-900">
                        {selectedMessage.title}
                      </h3>
                      
                      <div className="flex items-center gap-2 mt-2 text-xs text-slate-500 font-bold flex-wrap">
                        <span className="text-indigo-700">{selectedMessage.schoolName}</span>
                        <span>•</span>
                        <span>المرسل: {selectedMessage.managerName}</span>
                        <span>•</span>
                        <span className="font-mono">{new Date(selectedMessage.timestamp).toLocaleString('ar-IQ')}</span>
                      </div>
                    </div>

                    {/* Details Content */}
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <strong className="text-xs font-black text-slate-700 block">نص الطلب والمبررات الميدانية:</strong>
                      <p className="text-xs text-slate-800 leading-relaxed font-bold whitespace-pre-wrap">
                        {selectedMessage.details}
                      </p>
                      {selectedMessage.subjectName && (
                        <div className="pt-2 text-xs font-black text-purple-700 flex items-center gap-1.5">
                          <span>المادة الدراسية المعنية:</span>
                          <span className="px-2 py-0.5 rounded bg-purple-100 border border-purple-200">{selectedMessage.subjectName}</span>
                        </div>
                      )}
                    </div>

                    {/* Quick Link to School Profile */}
                    <div className="flex items-center justify-between p-3 rounded-xl bg-purple-50 border border-purple-200 text-xs">
                      <div className="font-black text-purple-900">
                        هل تريد فحص بطاقة ملاك هذه المدرسة مباشرة؟
                      </div>
                      <button
                        onClick={() => {
                          const target = schools.find(s => s.id === selectedMessage.schoolId);
                          if (target) setSelectedSchoolForProfile(target);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-black text-xs flex items-center gap-1 transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>فتح بطاقة المدرسة</span>
                      </button>
                    </div>

                    {/* Supervisor Response & Actions */}
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                      <label className="block text-xs font-black text-slate-800">
                        توجيه ورد الإشراف التربوي / الاختصاصي:
                      </label>
                      <textarea
                        rows={3}
                        value={supervisorReplyText}
                        onChange={e => setSupervisorReplyText(e.target.value)}
                        placeholder="اكتب التوجيه أو الإجراء المتخذ، مثلاً: تمت إحالة الطلب لخوارزمية حركة الملاك لإكمال النصاب من إعدادية بعقوبة للبنين..."
                        className="w-full p-3 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:outline-hidden focus:border-pink-500 leading-relaxed"
                      />

                      <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                          onClick={() => {
                            updateSupervisorMessageStatus(selectedMessage.id, 'reviewed', supervisorReplyText);
                            refreshMessages();
                            alert('تم تحديث حالة الطلب إلى (قيد المتابعة) وحفظ التوجيه.');
                          }}
                          className="px-4 py-2 rounded-xl bg-blue-100 hover:bg-blue-200 text-blue-800 text-xs font-black transition cursor-pointer"
                        >
                          تحديد كـ "قيد المتابعة"
                        </button>

                        <button
                          onClick={() => {
                            updateSupervisorMessageStatus(selectedMessage.id, 'resolved', supervisorReplyText || 'تمت التسوية والمعالجة بنجاح وفق الضوابط الوزارية.');
                            refreshMessages();
                            alert('✅ تم اعتماد تسوية الطلب وإشعار المدرسة بالمعالجة.');
                          }}
                          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md transition cursor-pointer flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>إتمام المعالجة والتسوية</span>
                        </button>
                      </div>
                    </div>

                  </div>
                ) : (
                  <div className="h-full min-h-[300px] flex flex-col items-center justify-center p-8 bg-white rounded-3xl border-2 border-dashed border-slate-200 text-slate-400 font-bold text-center">
                    <Mail className="w-12 h-12 text-slate-300 mb-2" />
                    <span>اختر رسالة من القائمة لعرض تفاصيلها والرد عليها</span>
                  </div>
                )}
              </div>

            </div>

          </div>
        )}

        {/* 3. WINDOW: Proposed Staff Movement (نافذة حركة الملاك المقترحة وإكمال النصاب) */}
        {activeWindow === 'movements' && (
          <div className="space-y-5">
            
            <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <ArrowRightLeft className="w-5 h-5 text-amber-600" />
                  <span>حركة الملاك المقترحة (إكمال النصاب وسد الشواغر)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  خطة التدوير والتنسيب الذكية لسد شواغر الملاكات دون إضرار باستقرار المدارس.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-bold">
                  <button
                    onClick={() => setMovementFilter('all')}
                    className={`px-3 py-1 rounded-lg transition ${movementFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
                  >
                    الكل ({proposals.length})
                  </button>
                  <button
                    onClick={() => setMovementFilter('quota_completion')}
                    className={`px-3 py-1 rounded-lg transition ${movementFilter === 'quota_completion' ? 'bg-white text-amber-700 shadow-xs' : 'text-slate-600'}`}
                  >
                    إكمال نصاب فقط
                  </button>
                  <button
                    onClick={() => setMovementFilter('reallocation')}
                    className={`px-3 py-1 rounded-lg transition ${movementFilter === 'reallocation' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'}`}
                  >
                    تسوية ملاك فقط
                  </button>
                </div>

                <button
                  onClick={() => setActiveWindow('home')}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 transition"
                >
                  <ArrowLeft className="w-4 h-4 rotate-180" />
                  <span>الرئيسية (Home)</span>
                </button>
              </div>
            </div>

            {/* Strict Ministerial Rule Bar */}
            <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-md border-r-4 border-amber-400 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="bg-slate-800/90 p-2.5 rounded-xl border border-slate-700">
                <span className="text-amber-400 font-bold block mb-1">1. إكمال النصاب التدريسي</span>
                يتم إكمال نصاب المدرس في مدرسة الشاغر مع <strong className="text-white">بقائه ضمن كادر مدرسته الأولى</strong> دون نقله كلياً.
              </div>
              <div className="bg-slate-800/90 p-2.5 rounded-xl border border-slate-700">
                <span className="text-amber-400 font-bold block mb-1">2. أسبقية النقل للأحدث</span>
                حماية أقدمية الكادر المستقر وترشيح الأستاذ الأحدث مباشرة في المدرسة.
              </div>
              <div className="bg-slate-800/90 p-2.5 rounded-xl border border-slate-700">
                <span className="text-amber-400 font-bold block mb-1">3. مراعاة الدوام المسائي والجنس</span>
                حظر ترشيح الكوادر النسوية في المسائي، وتفضيل الذكور للبنين والإناث للبنات.
              </div>
            </div>

            {/* Movement Cards */}
            {filteredProposals.length === 0 ? (
              <div className="bg-white p-12 text-center rounded-2xl border border-slate-200">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-2" />
                <h3 className="font-black text-slate-800 text-sm">ملاك الإدارة مستقر ولا يتطلب حركات إضافية</h3>
                <p className="text-xs text-slate-500 mt-1">جميع الحصص والشواغر متوافقة مع الأنصبة المحددة حالياً.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {filteredProposals.map(proposal => {
                  const isApproved = approvedProposalIds.includes(proposal.id);
                  const isQuota = proposal.movementType === 'quota_completion';

                  return (
                    <div 
                      key={proposal.id}
                      className={`bg-white rounded-2xl border transition-all p-5 shadow-xs ${
                        isApproved ? 'border-emerald-500 bg-emerald-50/20 ring-2 ring-emerald-500/20' : 'border-slate-200 hover:border-amber-300'
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                        
                        {/* Journey Visualizer */}
                        <div className="flex items-center gap-3 flex-1 flex-wrap sm:flex-nowrap">
                          {/* Source School */}
                          <div className="bg-blue-50 border border-blue-200 p-3 rounded-2xl min-w-[210px] flex-1">
                            <span className="text-[10px] font-black text-blue-700 bg-blue-100 px-2 py-0.5 rounded block w-fit mb-1">
                              مدرسة الملاك الفائض (المصدّرة)
                            </span>
                            <h4 className="font-black text-slate-900 text-xs">{proposal.sourceSchool.name}</h4>
                            <span className="text-[11px] text-slate-500 font-bold block mt-0.5">
                              فائض مادة: <strong className="text-blue-800">{proposal.subjectName}</strong>
                            </span>
                          </div>

                          {/* Badge of Movement Type */}
                          <div className="flex flex-col items-center justify-center px-1 text-center">
                            <div className={`p-2 rounded-xl mb-1 ${isQuota ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-800'}`}>
                              <ArrowRightLeft className="w-5 h-5 animate-pulse" />
                            </div>
                            <span className={`text-[10.5px] font-black px-2 py-0.5 rounded-full ${
                              isQuota ? 'bg-amber-500 text-slate-950' : 'bg-indigo-600 text-white'
                            }`}>
                              {isQuota ? 'إكمال نصاب' : 'تسوية ملاك'}
                            </span>
                            <span className="text-[10px] font-mono font-bold text-slate-500 mt-0.5">
                              {proposal.lessonsCount} حصة / أسبوع
                            </span>
                          </div>

                          {/* Target School */}
                          <div className="bg-rose-50 border border-rose-200 p-3 rounded-2xl min-w-[210px] flex-1">
                            <span className="text-[10px] font-black text-rose-700 bg-rose-100 px-2 py-0.5 rounded block w-fit mb-1">
                              مدرسة الشاغر (المستقبلة)
                            </span>
                            <h4 className="font-black text-slate-900 text-xs">{proposal.targetSchool.name}</h4>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[11px] text-slate-500 font-bold">
                                شاغر: <strong className="text-rose-800">{proposal.subjectName}</strong>
                              </span>
                              <span className="text-[10px] font-black text-emerald-800 bg-emerald-100 px-1.5 py-0.2 rounded">
                                {proposal.targetSchool.vacantClassrooms} صفوف خالية
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Nominated Teacher Info */}
                        <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 min-w-[230px]">
                          <span className="text-[10px] font-black text-slate-400 block mb-1">المدرس المرشح للحركة:</span>
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center">
                              {proposal.teacher.name.charAt(0)}
                            </div>
                            <div>
                              <h5 className="font-black text-slate-900 text-xs">{proposal.teacher.name}</h5>
                              <div className="text-[10px] text-slate-500 flex items-center gap-1">
                                <span>المباشرة:</span>
                                <strong className="text-slate-900 font-mono">{proposal.teacher.joinedSchoolDate}</strong>
                                <span className="text-[9px] text-amber-700 bg-amber-100 px-1 rounded">الأحدث</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => toggleApproveProposal(proposal.id)}
                            className={`px-3 py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95 ${
                              isApproved
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : 'bg-slate-900 hover:bg-slate-800 text-amber-400'
                            }`}
                          >
                            {isApproved ? (
                              <>
                                <Check className="w-4 h-4" />
                                <span>تم اعتماد التوصية</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-4 h-4" />
                                <span>اعتماد وتثبيت الحركة</span>
                              </>
                            )}
                          </button>

                          <button
                            onClick={() => setSelectedProposalForOrder(proposal)}
                            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <FileText className="w-4 h-4 text-slate-600" />
                            <span>الأمر الإداري</span>
                          </button>
                        </div>

                      </div>

                      {/* Ministerial Justifications */}
                      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-black text-slate-600">الأسانيد والضوابط:</span>
                        {proposal.justificationNotes.map((note, idx) => (
                          <span 
                            key={idx} 
                            className="text-[10px] font-bold bg-slate-50 border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md flex items-center gap-1"
                          >
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>{note}</span>
                          </span>
                        ))}
                      </div>

                    </div>
                  );
                })}
              </div>
            )}

          </div>
        )}

        {/* 4. WINDOW: Staff Balance Matrix (ميزان الملاك والشواغر للمواد) */}
        {activeWindow === 'matrix' && (
          <div className="space-y-4">
            
            <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-indigo-600" />
                  <span>ميزان الملاك والشواغر للمواد الدراسية</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  استعراض دقيق لميزان الحصص المقررة vs النصاب الفعلي لكل مادة.
                </p>
              </div>

              <button
                onClick={() => setActiveWindow('home')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 transition"
              >
                <ArrowLeft className="w-4 h-4 rotate-180" />
                <span>الرئيسية (Home)</span>
              </button>
            </div>

            {/* Filter Toolbar */}
            <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={matrixSearch}
                  onChange={(e) => setMatrixSearch(e.target.value)}
                  placeholder="ابحث باسم المدرسة أو المادة الدراسية..."
                  className="w-full pl-3 pr-9 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-hidden focus:border-indigo-500 font-bold"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={matrixStatusFilter}
                  onChange={(e) => setMatrixStatusFilter(e.target.value as any)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold bg-white text-slate-700"
                >
                  <option value="all">جميع الحالات (شواغر، فوائض، مستقر)</option>
                  <option value="vacancy">شواغر وملاك غير مكتمل فقط 🔴</option>
                  <option value="surplus">ملاكات فائضة فقط 🔵</option>
                  <option value="stable">مستقر ومكتمل الملاك فقط 🟢</option>
                </select>
              </div>
            </div>

            {/* Data Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-100 border-b border-slate-200 text-slate-600 font-black">
                    <tr>
                      <th className="py-3 px-4">المدرسة</th>
                      <th className="py-3 px-4">المادة الدراسية</th>
                      <th className="py-3 px-3 text-center">عدد الكادر</th>
                      <th className="py-3 px-3 text-center">الحصص المقررة</th>
                      <th className="py-3 px-3 text-center">النصاب المتوفر</th>
                      <th className="py-3 px-3 text-center">ميزان الحصص</th>
                      <th className="py-3 px-4 text-center">حالة الملاك</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBalances.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 font-bold">
                          لا توجد نتائج مطابقة لخيارات البحث
                        </td>
                      </tr>
                    ) : (
                      filteredBalances.map(balance => (
                        <tr key={balance.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-black text-slate-900">{balance.schoolName}</td>
                          <td className="py-3 px-4 font-bold text-slate-800">{balance.subjectName}</td>
                          <td className="py-3 px-3 text-center font-bold">{balance.teachersCount}</td>
                          <td className="py-3 px-3 text-center font-bold text-slate-600">{balance.requiredLessons} حصة</td>
                          <td className="py-3 px-3 text-center font-bold text-slate-600">{balance.totalQuota} حصة</td>
                          <td className="py-3 px-3 text-center font-mono font-black">
                            <span className={`px-2 py-0.5 rounded text-[11px] ${
                              balance.balanceHours < 0 
                                ? 'bg-rose-100 text-rose-800' 
                                : balance.balanceHours > 0 
                                  ? 'bg-blue-100 text-blue-800' 
                                  : 'bg-emerald-100 text-emerald-800'
                            }`}>
                              {balance.balanceHours > 0 ? `+${balance.balanceHours}` : balance.balanceHours}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {balance.status === 'vacancy' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-rose-50 text-rose-700 border border-rose-200">
                                <AlertCircle className="w-3 h-3 text-rose-600" />
                                <span>شاغر (غير مكتمل)</span>
                              </span>
                            )}
                            {balance.status === 'surplus' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-blue-50 text-blue-700 border border-blue-200">
                                <TrendingUp className="w-3 h-3 text-blue-600" />
                                <span>ملاك فائض</span>
                              </span>
                            )}
                            {balance.status === 'stable' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>مستقر ومكتمل</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* 5. WINDOW: School Register (الملاك الابتدائي / الملاك الثانوي - جدول إحصائي مفروز بالدروس والشعب) */}
        {activeWindow === 'schools' && (
          <div className="space-y-4">
            
            {/* Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <School className="w-5 h-5 text-blue-600" />
                  <span>{isPrimary ? 'الملاك الابتدائي' : 'الملاك الثانوي'}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  جدول إحصائي موزع لإدارة {isPrimary ? 'التعليم الابتدائي' : 'التعليم الثانوي'}؛ يفرز عدد المدرسين والشعب حسب الدرس مع احتساب العمر ونصاب الإدارة.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة الجدول</span>
                </button>
                <button
                  onClick={() => setActiveWindow('home')}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 rotate-180" />
                  <span>الرئيسية (Home)</span>
                </button>
              </div>
            </div>

            {/* Top Lessons / Subjects Bar (شريط أسماء الدروس في الأعلى للفرز السريع) */}
            <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs px-1">
                <span className="font-black text-slate-800 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  <span>اختر الدرس لفرز جدول المدارس والكوادر حسبه:</span>
                </span>
                <span className="text-[11px] font-bold text-indigo-700">
                  {registerSelectedSubject === 'all' ? 'عرض كافة المواد' : `مفرز حسب: ${registerSelectedSubject}`}
                </span>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 pt-0.5">
                <button
                  onClick={() => setRegisterSelectedSubject('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition shrink-0 cursor-pointer ${
                    registerSelectedSubject === 'all'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  جميع المواد
                </button>

                {availableSubjects.map(sub => {
                  const isSelected = registerSelectedSubject === sub;
                  return (
                    <button
                      key={sub}
                      onClick={() => setRegisterSelectedSubject(sub)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition shrink-0 cursor-pointer flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-indigo-700 text-white shadow-xs'
                          : 'bg-indigo-50/70 text-indigo-900 border border-indigo-100 hover:bg-indigo-100'
                      }`}
                    >
                      <span>{sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Search and Summary Ribbon */}
            <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={registerSearch}
                  onChange={(e) => setRegisterSearch(e.target.value)}
                  placeholder="ابحث باسم المدرسة، المدير، القضاء، أو الرمز..."
                  className="w-full pl-3 pr-9 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-hidden focus:border-blue-500 font-bold"
                />
              </div>

              {/* Stats for currently selected subject */}
              <div className="flex items-center gap-3 font-mono font-bold text-slate-700">
                <span className="bg-slate-100 px-2.5 py-1 rounded-lg">
                  المدارس: <strong className="text-slate-900">{schools.length}</strong>
                </span>
                <span className="bg-indigo-50 px-2.5 py-1 rounded-lg text-indigo-900">
                  إجمالي الشعب: <strong className="text-indigo-700">{schools.reduce((acc, s) => acc + (s.sectionsCount || 0), 0)}</strong>
                </span>
                <span className="bg-purple-50 px-2.5 py-1 rounded-lg text-purple-900">
                  {registerSelectedSubject === 'all' ? 'إجمالي المدرسين: ' : `مدرسي ${registerSelectedSubject}: `}
                  <strong className="text-purple-700">
                    {teachers.filter(t => registerSelectedSubject === 'all' || t.specialization === registerSelectedSubject).length}
                  </strong>
                </span>
              </div>
            </div>

            {/* Master Table (جدول الملاك الابتدائي / الثانوي الموزع والمقنن) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs border-collapse">
                  <thead className="bg-slate-100 border-b border-slate-200 text-slate-700 font-black">
                    <tr>
                      <th className="py-3 px-3 w-10 text-center">#</th>
                      <th className="py-3 px-3 min-w-[180px]">اسم المدرسة والإدارة</th>
                      <th className="py-3 px-2 text-center min-w-[70px]">عدد الشعب</th>
                      <th className="py-3 px-2 text-center min-w-[70px]">عدد الطلاب</th>
                      <th className="py-3 px-2 text-center min-w-[80px]">صفوف خالية</th>
                      <th className="py-3 px-2 text-center min-w-[120px]">نصاب الإدارة (المدير والمعاونين)</th>

                      {/* Subject Columns: Filtered Single Subject OR All Subjects */}
                      {registerSelectedSubject === 'all' ? (
                        availableSubjects.map(sub => (
                          <th key={sub} className="py-3 px-2 text-center min-w-[85px] border-r border-slate-200 text-[11px]">
                            {sub}
                          </th>
                        ))
                      ) : (
                        <>
                          <th className="py-3 px-3 text-center min-w-[110px] border-r border-indigo-200 bg-indigo-100/70 text-indigo-900 font-black">
                            مدرسي {registerSelectedSubject}
                          </th>
                          <th className="py-3 px-3 text-center min-w-[110px] border-r border-indigo-200 bg-indigo-50 text-indigo-900">
                            الحصص المطلوبة
                          </th>
                          <th className="py-3 px-3 text-center min-w-[120px] border-r border-indigo-200 bg-indigo-50 text-indigo-900">
                            النصاب القانوني (بعد العمر)
                          </th>
                          <th className="py-3 px-3 text-center min-w-[110px] border-r border-indigo-200 bg-indigo-100/70 text-indigo-900 font-black">
                            موقف المادة
                          </th>
                        </>
                      )}

                      <th className="py-3 px-3 text-center min-w-[100px] border-r border-slate-200">إجراء</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {schools
                      .filter(school => {
                        const q = registerSearch.toLowerCase();
                        return (
                          school.name.toLowerCase().includes(q) ||
                          school.managerName.toLowerCase().includes(q) ||
                          school.pairingCode.toLowerCase().includes(q) ||
                          school.district.toLowerCase().includes(q)
                        );
                      })
                      .map((school, idx) => {
                        const schoolTeachers = teachers.filter(t => t.schoolId === school.id);
                        const profile = getSchoolComprehensiveProfile(school, teachers, balances);
                        const isStable = profile.overallStatus === 'stable';
                        const isVacancy = profile.overallStatus === 'vacancy';
                        const isSurplus = profile.overallStatus === 'surplus';
                        const isMixed = profile.overallStatus === 'mixed';

                        // Principal & Vice Principals teaching quotas
                        const principalQuota = school.sectionsCount >= 10 ? 0 : 4;
                        const vpCount = school.vicePrincipalsCount ?? 1;
                        const vpSingleQuota = school.sectionsCount >= 14 ? 4 : 6;
                        const vpTotalQuota = vpCount * vpSingleQuota;

                        return (
                          <React.Fragment key={school.id}>
                            <tr className="hover:bg-blue-50/20 transition-colors">
                            {/* Index */}
                            <td className="py-2.5 px-3 text-center font-mono text-slate-400 text-[11px]">
                              {idx + 1}
                            </td>

                            {/* School Details */}
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${
                                  isVacancy ? 'bg-rose-500 animate-pulse' :
                                  isSurplus ? 'bg-blue-500' :
                                  isMixed ? 'bg-amber-500' : 'bg-emerald-500'
                                }`} />
                                <div>
                                  <span 
                                    onClick={() => setSelectedSchoolForProfile(school)}
                                    className="font-black text-slate-900 text-xs block hover:text-blue-700 cursor-pointer"
                                  >
                                    {school.name}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-bold block">
                                    المدير: {school.managerName} ({school.shift === 'evening' ? 'مسائي' : 'صباحي'})
                                  </span>
                                </div>
                              </div>
                            </td>

                            {/* Sections */}
                            <td className="py-2.5 px-2 text-center font-mono font-black text-indigo-700 bg-indigo-50/20 text-sm">
                              {school.sectionsCount}
                            </td>

                            {/* Students */}
                            <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-700">
                              {school.studentsCount}
                            </td>

                            {/* Vacant Classrooms */}
                            <td className="py-2.5 px-2 text-center font-mono font-black">
                              <span className={school.vacantClassrooms > 0 ? 'text-emerald-700' : 'text-slate-400'}>
                                {school.vacantClassrooms}
                              </span>
                            </td>

                            {/* Principal & VP Assigned Quota Calculation */}
                            <td className="py-2.5 px-2 text-center font-mono text-[11px]">
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 block"
                                title={`المدير: ${principalQuota} حصة • المعاونون (${vpCount}): ${vpTotalQuota} حصة`}>
                                مدير: {principalQuota}ح • معاونون: {vpTotalQuota}ح
                              </span>
                            </td>

                            {/* Subject Distribution */}
                            {registerSelectedSubject === 'all' ? (
                              availableSubjects.map(sub => {
                                const subTeachers = schoolTeachers.filter(t => t.specialization === sub);
                                const balance = balances.find(b => b.schoolId === school.id && b.subjectName === sub);
                                const count = subTeachers.length;
                                const isVac = balance?.status === 'vacancy';
                                const isSur = balance?.status === 'surplus';

                                return (
                                  <td 
                                    key={sub}
                                    className={`py-2.5 px-2 text-center font-mono border-r border-slate-100 ${
                                      isVac ? 'bg-rose-50/60 font-black text-rose-800' :
                                      isSur ? 'bg-blue-50/60 font-black text-blue-800' :
                                      count === 0 ? 'text-slate-300' : 'font-bold text-slate-700'
                                    }`}
                                  >
                                    <span className={`px-1.5 py-0.5 rounded text-[11px] ${
                                      isVac ? 'border border-rose-200' : isSur ? 'border border-blue-200' : ''
                                    }`}>
                                      {count}
                                    </span>
                                  </td>
                                );
                              })
                            ) : (() => {
                              const subTeachers = schoolTeachers.filter(t => t.specialization === registerSelectedSubject);
                              const balance = balances.find(b => b.schoolId === school.id && b.subjectName === registerSelectedSubject);
                              const isVac = balance?.status === 'vacancy';
                              const isSur = balance?.status === 'surplus';

                              return (
                                <>
                                  {/* Teachers Count */}
                                  <td className={`py-2.5 px-3 text-center font-mono font-black border-r border-indigo-100 text-sm ${
                                    isVac ? 'text-rose-700 bg-rose-50/50' :
                                    isSur ? 'text-blue-700 bg-blue-50/50' :
                                    'text-indigo-800 bg-indigo-50/30'
                                  }`}>
                                    {subTeachers.length}
                                  </td>

                                  {/* Required Lessons */}
                                  <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-600 border-r border-slate-100">
                                    {balance?.requiredLessons || 0} حصة
                                  </td>

                                  {/* Legal Quota (including age and role deductions) */}
                                  <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-700 border-r border-slate-100">
                                    {balance?.totalQuota || 0} حصة
                                  </td>

                                  {/* Status */}
                                  <td className="py-2.5 px-3 text-center border-r border-indigo-100">
                                    {isVac ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300">
                                        شاغر ({balance?.balanceHours} ح)
                                      </span>
                                    ) : isSur ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800 border border-blue-300">
                                        فائض (+{balance?.balanceHours} ح)
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                                        مستقر الملاك
                                      </span>
                                    )}
                                  </td>
                                </>
                              );
                            })()}

                            {/* Profile Action */}
                            <td className="py-2.5 px-3 text-center border-r border-slate-100">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  onClick={() => setExpandedSchoolId(expandedSchoolId === school.id ? null : school.id)}
                                  className={`px-2 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 text-[11px] font-bold ${
                                    expandedSchoolId === school.id 
                                      ? 'bg-blue-700 text-white shadow-xs' 
                                      : 'bg-blue-50 hover:bg-blue-100 text-blue-700'
                                  }`}
                                  title={expandedSchoolId === school.id ? 'طي التفاصيل' : 'توسعة نصاب الكادر والجدول'}
                                >
                                  {expandedSchoolId === school.id ? (
                                    <>
                                      <ChevronUp className="w-3 h-3" />
                                      <span>طي</span>
                                    </>
                                  ) : (
                                    <>
                                      <ChevronDown className="w-3 h-3" />
                                      <span>النصاب والجدول</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  onClick={() => setSelectedSchoolForProfile(school)}
                                  className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                                  title="عرض البطاقة الشاملة"
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>

                          {/* Expanded School Details Row in Schools Window */}
                          {expandedSchoolId === school.id && (
                            <tr className="bg-slate-50/90 border-b-2 border-blue-300">
                              <td colSpan={registerSelectedSubject === 'all' ? availableSubjects.length + 7 : 11} className="p-4">
                                <div className="bg-white rounded-2xl border-2 border-blue-200 p-4 shadow-md space-y-4 text-right">
                                  
                                  {/* Header inside expansion */}
                                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                                    <div className="flex items-center gap-2">
                                      <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center">
                                        <Users className="w-4 h-4" />
                                      </div>
                                      <div>
                                        <h4 className="font-black text-slate-900 text-sm flex items-center gap-2">
                                          <span>كادر وأنصبة مدرسة:</span>
                                          <span className="text-blue-700">{school.name}</span>
                                        </h4>
                                        <p className="text-[11px] text-slate-400 font-bold">
                                          الصفوف والشعب الموكل بها كل مدرس ومطابقة النصاب الفعلي مع جدول الحصص الأسبوعي
                                        </p>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-black bg-indigo-50 text-indigo-800 border border-indigo-200 px-3 py-1 rounded-xl font-mono">
                                        الشعب: {school.sectionsCount} • الكادر: {schoolTeachers.length} مدرس
                                      </span>
                                      <button
                                        onClick={() => setActiveWindow('schedules')}
                                        className="text-xs font-black bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded-xl transition flex items-center gap-1 cursor-pointer shadow-xs"
                                      >
                                        <Calendar className="w-3.5 h-3.5" />
                                        <span>جدول الحصص والتوزيع الأسبوعي</span>
                                      </button>
                                    </div>
                                  </div>

                                  {/* Teachers Breakdown Table */}
                                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                                    <table className="w-full text-right text-xs">
                                      <thead className="bg-slate-100 text-slate-700 font-black border-b border-slate-200">
                                        <tr>
                                          <th className="py-2 px-3">اسم المدرس / المعلم</th>
                                          <th className="py-2 px-3">الاختصاص التدريسي</th>
                                          <th className="py-2 px-2 text-center">النصاب القانوني (بعد العمر)</th>
                                          <th className="py-2 px-2 text-center">الحصص المسندة</th>
                                          <th className="py-2 px-3 text-center">الموقف التدريسي</th>
                                          <th className="py-2 px-3">الصفوف والشعب الموكل بها (من الجدول)</th>
                                          <th className="py-2 px-3 font-mono text-[11px]">تاريخ المباشرة</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {schoolTeachers.length === 0 ? (
                                          <tr>
                                            <td colSpan={7} className="py-4 text-center text-slate-400 font-bold">
                                              لا يوجد مدرسون مسجلون في هذه المدرسة
                                            </td>
                                          </tr>
                                        ) : (
                                          schoolTeachers.map(t => {
                                            const quota = t.weeklyQuota || 24;
                                            const assigned = t.assignedLessons || 0;
                                            const diff = quota - assigned;
                                            const classes = t.assignedClasses && t.assignedClasses.length > 0
                                              ? t.assignedClasses
                                              : [`الشعبة الأولى`, `الشعبة الثانية`];

                                            return (
                                              <tr key={t.id} className="hover:bg-blue-50/20">
                                                <td className="py-2.5 px-3 font-black text-slate-900">
                                                  {t.name}
                                                </td>
                                                <td className="py-2.5 px-3 font-bold text-slate-800">
                                                  {t.specialization}
                                                </td>
                                                <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-700">
                                                  {quota} حصة
                                                </td>
                                                <td className="py-2.5 px-2 text-center font-mono font-black text-indigo-700 bg-indigo-50/40">
                                                  {assigned} حصة
                                                </td>
                                                <td className="py-2.5 px-3 text-center">
                                                  {diff === 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                                                      مكتمل ({assigned}/{quota})
                                                    </span>
                                                  )}
                                                  {diff > 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800">
                                                      فائض (+{diff} فراغ)
                                                    </span>
                                                  )}
                                                  {diff < 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
                                                      عبء زائد (+{Math.abs(diff)})
                                                    </span>
                                                  )}
                                                </td>
                                                <td className="py-2.5 px-3">
                                                  <div className="flex items-center gap-1 flex-wrap">
                                                    {classes.map((cls, cIdx) => (
                                                      <span key={cIdx} className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-900 border border-blue-200 text-[10px] font-bold">
                                                        {cls}
                                                      </span>
                                                    ))}
                                                  </div>
                                                </td>
                                                <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                                  {t.joinedSchoolDate}
                                                </td>
                                              </tr>
                                            );
                                          })
                                        )}
                                      </tbody>
                                    </table>
                                  </div>

                                </div>
                              </td>
                            </tr>
                          )}
                          </React.Fragment>
                        );
                      })}
                  </tbody>

                  {/* Summary Footer */}
                  <tfoot className="bg-slate-100 font-black text-slate-800 border-t-2 border-slate-300">
                    <tr>
                      <td colSpan={2} className="py-2.5 px-3 text-xs text-slate-900">
                        المجموع الكلي ({schools.length} مدرسة)
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono font-black text-indigo-800 bg-indigo-50/50">
                        {schools.reduce((acc, s) => acc + (s.sectionsCount || 0), 0)}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono font-black text-slate-900">
                        {schools.reduce((acc, s) => acc + (s.studentsCount || 0), 0)}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono font-black text-emerald-800">
                        {schools.reduce((acc, s) => acc + (s.vacantClassrooms || 0), 0)}
                      </td>
                      <td className="py-2.5 px-2 text-center text-[10px] text-slate-500">
                        أنصبة إدارية معتمدة
                      </td>

                      {/* Subject Totals */}
                      {registerSelectedSubject === 'all' ? (
                        availableSubjects.map(sub => {
                          const total = teachers.filter(t => t.specialization === sub).length;
                          return (
                            <td key={sub} className="py-2.5 px-2 text-center font-mono text-[11px] border-r border-slate-200">
                              {total}
                            </td>
                          );
                        })
                      ) : (
                        <>
                          <td className="py-2.5 px-3 text-center font-mono font-black text-indigo-900 border-r border-indigo-200">
                            {teachers.filter(t => t.specialization === registerSelectedSubject).length}
                          </td>
                          <td colSpan={3} className="py-2.5 px-3 text-center text-[11px] text-slate-500 border-r border-indigo-200">
                            المجموع التراكمي لمادة: {registerSelectedSubject}
                          </td>
                        </>
                      )}

                      <td className="py-2.5 px-3 text-center text-slate-500 font-bold text-[10px]">
                        شعبة الملاك
                      </td>
                    </tr>
                  </tfoot>

                </table>
              </div>
            </div>

          </div>
        )}

        {/* 5.5 WINDOW: School Schedules & Supervisor Override (جداول الحصص المدرسية وفرض الجداول) */}
        {activeWindow === 'schedules' && (() => {
          const activeSchool = schools.find(s => s.id === selectedScheduleSchoolId) || schools[0];
          const schoolTeachers = teachers.filter(t => t.schoolId === activeSchool?.id);
          const isImposed = activeSchool ? !!imposedSchedules[activeSchool.id] : false;

          // Helper to generate a default mock schedule for a school if not imposed yet
          const getSchoolSchedule = (school: SupervisorSchool): DayScheduleMap => {
            if (imposedSchedules[school.id]) {
              return imposedSchedules[school.id].scheduleMap;
            }
            // Generate standard mock schedule map
            const grades = school.tier === 'primary' 
              ? ['الرابع', 'الخامس', 'السادس'] 
              : ['الأول متوسط', 'الثاني متوسط', 'الثالث متوسط', 'الرابع العلمي'];
            
            const scheduleMap: DayScheduleMap = {};
            const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
            
            days.forEach(day => {
              scheduleMap[day] = [];
              const sectionCount = Math.min(school.sectionsCount || 6, 6);
              for (let i = 0; i < sectionCount; i++) {
                const gradeName = grades[i % grades.length];
                const sectionLetter = String.fromCharCode(1571 + Math.floor(i / grades.length)); // أ, ب, ج...
                const rowId = `${school.id}_${gradeName}_${sectionLetter}`;
                
                // Distribute subjects
                const sub1 = schoolTeachers[0]?.specialization || 'التربية الإسلامية';
                const teach1 = schoolTeachers[0]?.name || 'كادر المدرسة';
                const sub2 = schoolTeachers[1]?.specialization || 'اللغة العربية';
                const teach2 = schoolTeachers[1]?.name || 'كادر المدرسة';
                const sub3 = schoolTeachers[2]?.specialization || 'الرياضيات';
                const teach3 = schoolTeachers[2]?.name || 'كادر المدرسة';
                const sub4 = schoolTeachers[3]?.specialization || 'اللغة الإنكليزية';
                const teach4 = schoolTeachers[3]?.name || 'كادر المدرسة';
                const sub5 = schoolTeachers[4]?.specialization || 'العلوم';
                const teach5 = schoolTeachers[4]?.name || 'كادر المدرسة';

                scheduleMap[day].push({
                  id: rowId,
                  grade: gradeName,
                  section: sectionLetter,
                  teacherInCharge: teach1,
                  lessons: {
                    lesson1: { subject: sub1, teacher: teach1 },
                    break1: false,
                    lesson2: { subject: sub2, teacher: teach2 },
                    break2: false,
                    lesson3: { subject: sub3, teacher: teach3 },
                    break3: false,
                    lesson4: { subject: sub4, teacher: teach4 },
                    break4: false,
                    lesson5: { subject: sub5, teacher: teach5 },
                    break5: false,
                    lesson6: { 
                      subject: day === 'الخميس' ? 'نشاط حر / شاغر' : (schoolTeachers[5]?.specialization || 'التربية الفنية'),
                      teacher: day === 'الخميس' ? '-' : (schoolTeachers[5]?.name || 'كادر المدرسة')
                    }
                  }
                });
              }
            });
            return scheduleMap;
          };

          const currentScheduleMap = activeSchool ? getSchoolSchedule(activeSchool) : {};
          const currentDayRows = currentScheduleMap[selectedScheduleDay] || [];

          // Handler to impose supervisor smart fair schedule
          const handleImposeSupervisorSchedule = () => {
            if (!activeSchool) return;

            // Build SmartScheduleSection inputs
            const grades = activeSchool.tier === 'primary' 
              ? ['الرابع', 'الخامس', 'السادس'] 
              : ['الأول متوسط', 'الثاني متوسط', 'الثالث متوسط', 'الرابع العلمي'];

            const smartSections: SmartScheduleSection[] = [];
            const count = Math.min(activeSchool.sectionsCount || 6, 6);

            for (let i = 0; i < count; i++) {
              const grade = grades[i % grades.length];
              const section = String.fromCharCode(1571 + Math.floor(i / grades.length));
              const secSubjects = schoolTeachers.slice(0, 6).map((t, tIdx) => ({
                id: `sub_${t.id}_${i}`,
                subjectName: t.specialization,
                teacherName: t.name,
                weeklyLessons: tIdx === 0 ? 5 : tIdx === 1 ? 5 : 4
              }));

              // If fewer teachers, fill with general subjects
              if (secSubjects.length === 0) {
                secSubjects.push({
                  id: `sub_def_${i}`,
                  subjectName: 'اللغة العربية',
                  teacherName: 'أستاذ المادة',
                  weeklyLessons: 5
                });
              }

              smartSections.push({
                id: `sec_${activeSchool.id}_${i}`,
                grade,
                section,
                subjects: secSubjects
              });
            }

            const solverResult = generateSmartFairSchedule(smartSections);
            if (solverResult.success) {
              setImposedSchedules(prev => ({
                ...prev,
                [activeSchool.id]: {
                  scheduleMap: solverResult.scheduleMap,
                  imposedAt: new Date().toLocaleDateString('ar-IQ') + ' ' + new Date().toLocaleTimeString('ar-IQ'),
                  reason: 'توجيه إشرافي رسمي ملزم لضمان العدالة وتكافؤ الأنصبة ومنع الإجحاف'
                }
              }));
              setScheduleGenerationNotice(`تم فرض وتطبيق جدول الحصص الذكي والعادل لمدرسة (${activeSchool.name}) بنجاح.`);
              setTimeout(() => setScheduleGenerationNotice(null), 6000);
            } else {
              setScheduleGenerationNotice('تعذر توليد الجدول: ' + (solverResult.errorMsg || 'يرجى مراجعة أنصبة الكادر.'));
            }
          };

          const handleResetSchedule = () => {
            if (!activeSchool) return;
            setImposedSchedules(prev => {
              const updated = { ...prev };
              delete updated[activeSchool.id];
              return updated;
            });
            setScheduleGenerationNotice(`تمت استعادة الجدول الأصلي المقرر لمدرسة (${activeSchool.name}).`);
            setTimeout(() => setScheduleGenerationNotice(null), 5000);
          };

          return (
            <div className="space-y-4 text-right">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                <div>
                  <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-sky-600" />
                    <span>جداول الحصص المدرسية وتوزيع الأنصبة (رقابة وفرض الإشراف)</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    استعراض جداول الحصص الأسبوعية المقررة لكل مدرسة، مع إمكانية فرض جدول عادل وملزم من الإشراف عند وجود شكاوى أو عدم عدالة.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => window.print()}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>طباعة الجدول</span>
                  </button>
                  <button
                    onClick={() => setActiveWindow('home')}
                    className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                  >
                    <Home className="w-4 h-4" />
                    <span>الرئيسية (Home)</span>
                  </button>
                </div>
              </div>

              {/* Notification Banner */}
              {scheduleGenerationNotice && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center justify-between shadow-xs">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>{scheduleGenerationNotice}</span>
                  </div>
                  <button onClick={() => setScheduleGenerationNotice(null)} className="text-emerald-700 hover:text-emerald-950 font-black">
                    ✕
                  </button>
                </div>
              )}

              {/* Controls Bar: Select School + Select Day + Impose Override */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
                
                {/* School Selector */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black text-slate-700">المدرسة المستهدفة:</span>
                  <select
                    value={selectedScheduleSchoolId}
                    onChange={(e) => setSelectedScheduleSchoolId(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold bg-white text-slate-900 focus:outline-hidden focus:border-sky-500 shadow-2xs"
                  >
                    {schools.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.sectionsCount} شعبة) {imposedSchedules[s.id] ? '⚡ [جدول مفروض]' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Days of Week Tabs */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  {DAYS_OF_WEEK.map(day => (
                    <button
                      key={day}
                      onClick={() => setSelectedScheduleDay(day)}
                      className={`px-3 py-1 rounded-lg text-xs font-black transition cursor-pointer ${
                        selectedScheduleDay === day 
                          ? 'bg-sky-600 text-white shadow-xs' 
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {day}
                    </button>
                  ))}
                </div>

                {/* Supervisor Impose / Reset Action Buttons */}
                <div className="flex items-center gap-2">
                  {isImposed ? (
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                        <span>جدول مفروض من الإشراف</span>
                      </span>
                      <button
                        onClick={handleResetSchedule}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                        title="إلغاء الفرض الإشرافي والعودة لجدول المدرسة الأصلي"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>استعادة جدول المدرسة</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={handleImposeSupervisorSchedule}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-700 via-indigo-700 to-sky-700 hover:from-purple-800 hover:to-sky-800 text-white text-xs font-black shadow-md hover:shadow-lg transition flex items-center gap-1.5 cursor-pointer active:scale-95"
                      title="توليد وفرض جدول عادل يراعي معايير وزارة التربية وضوابط الدرس السادس ومنع الإجحاف"
                    >
                      <Sparkles className="w-4 h-4 text-amber-300" />
                      <span>فرض جدول عادل من الإشراف ⚖️</span>
                    </button>
                  )}
                </div>

              </div>

              {/* Status Banner when imposed */}
              {isImposed && activeSchool && (
                <div className="bg-amber-50 border border-amber-300 p-3.5 rounded-2xl flex items-center justify-between text-xs text-amber-950">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-amber-600" />
                    <div>
                      <strong className="block">جدول موجه ومفروض إشرافياً بقرار رسمي:</strong>
                      <span className="text-[11px] text-amber-800">
                        {imposedSchedules[activeSchool.id].reason} • تاريخ الاعتماد: {imposedSchedules[activeSchool.id].imposedAt}
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-amber-200/80 font-mono text-[10px] font-bold">
                    معايير العدالة الوزارية مطبقة
                  </span>
                </div>
              )}

              {/* Schedule Table */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                    <span className="text-xs font-black text-slate-800">
                      جدول يوم ({selectedScheduleDay}) - مدرسة: {activeSchool?.name}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-slate-500">
                    عدد الصفوف والشعب: {currentDayRows.length} شعبة
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-100 text-slate-700 font-black border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 w-12 text-center">#</th>
                        <th className="py-2.5 px-4 min-w-[130px]">الصف والشعبة</th>
                        <th className="py-2.5 px-3 min-w-[140px] text-center border-r border-slate-200">الدرس الأول</th>
                        <th className="py-2.5 px-3 min-w-[140px] text-center border-r border-slate-200">الدرس الثاني</th>
                        <th className="py-2.5 px-3 min-w-[140px] text-center border-r border-slate-200">الدرس الثالث</th>
                        <th className="py-2.5 px-3 min-w-[140px] text-center border-r border-slate-200">الدرس الرابع</th>
                        <th className="py-2.5 px-3 min-w-[140px] text-center border-r border-slate-200">الدرس الخامس</th>
                        <th className="py-2.5 px-3 min-w-[140px] text-center border-r border-slate-200 bg-amber-50/50">
                          الدرس السادس
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-sans">
                      {currentDayRows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400 font-bold">
                            لا توجد بيانات جدول مسجلة لهذا اليوم
                          </td>
                        </tr>
                      ) : (
                        currentDayRows.map((row, rIdx) => {
                          const l1 = row.lessons.lesson1;
                          const l2 = row.lessons.lesson2;
                          const l3 = row.lessons.lesson3;
                          const l4 = row.lessons.lesson4;
                          const l5 = row.lessons.lesson5;
                          const l6 = row.lessons.lesson6;

                          return (
                            <tr key={row.id || rIdx} className="hover:bg-sky-50/20 transition">
                              <td className="py-2.5 px-3 text-center font-mono text-slate-400 text-[11px]">
                                {rIdx + 1}
                              </td>

                              <td className="py-2.5 px-4 font-black text-slate-900 bg-slate-50/60">
                                <div>{row.grade}</div>
                                <span className="text-[11px] text-sky-700 font-bold font-mono">
                                  الشعبة ({row.section})
                                </span>
                              </td>

                              {/* Lesson 1 */}
                              <td className="py-2 px-3 text-center border-r border-slate-100">
                                <span className="font-bold text-slate-900 block text-xs">{l1?.subject || '-'}</span>
                                <span className="text-[10px] text-slate-500 truncate block">{l1?.teacher || '-'}</span>
                              </td>

                              {/* Lesson 2 */}
                              <td className="py-2 px-3 text-center border-r border-slate-100">
                                <span className="font-bold text-slate-900 block text-xs">{l2?.subject || '-'}</span>
                                <span className="text-[10px] text-slate-500 truncate block">{l2?.teacher || '-'}</span>
                              </td>

                              {/* Lesson 3 */}
                              <td className="py-2 px-3 text-center border-r border-slate-100">
                                <span className="font-bold text-slate-900 block text-xs">{l3?.subject || '-'}</span>
                                <span className="text-[10px] text-slate-500 truncate block">{l3?.teacher || '-'}</span>
                              </td>

                              {/* Lesson 4 */}
                              <td className="py-2 px-3 text-center border-r border-slate-100">
                                <span className="font-bold text-slate-900 block text-xs">{l4?.subject || '-'}</span>
                                <span className="text-[10px] text-slate-500 truncate block">{l4?.teacher || '-'}</span>
                              </td>

                              {/* Lesson 5 */}
                              <td className="py-2 px-3 text-center border-r border-slate-100">
                                <span className="font-bold text-slate-900 block text-xs">{l5?.subject || '-'}</span>
                                <span className="text-[10px] text-slate-500 truncate block">{l5?.teacher || '-'}</span>
                              </td>

                              {/* Lesson 6 (الدرس السادس مع تمييز الشاغر أو المواد) */}
                              <td className="py-2 px-3 text-center border-r border-slate-100 bg-amber-50/40">
                                <span className={`font-bold block text-xs ${
                                  l6?.subject?.includes('شاغر') || l6?.subject?.includes('نشاط')
                                    ? 'text-amber-800'
                                    : 'text-slate-900'
                                }`}>
                                  {l6?.subject || '-'}
                                </span>
                                <span className="text-[10px] text-slate-500 truncate block">{l6?.teacher || '-'}</span>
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
        })()}

        {/* 6. WINDOW: Capacity & Usable Rooms (خارطة الاستيعاب والصفوف الخالية) */}
        {activeWindow === 'capacity' && (
          <div className="space-y-4">
            
            <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-emerald-600" />
                  <span>خارطة الاستيعاب والصفوف الخالية الصالحة ومعدل الكثافة</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  معيار تحديد المدارس الصالحة للتوسع واستقبال الروافد الطلابية لضبط الكثافة العالية.
                </p>
              </div>

              <button
                onClick={() => setActiveWindow('home')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 transition"
              >
                <ArrowLeft className="w-4 h-4 rotate-180" />
                <span>الرئيسية (Home)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {schools.map(school => {
                const density = Math.round(school.studentsCount / school.sectionsCount);
                const isOvercrowded = density > 40;

                return (
                  <div key={school.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-black text-slate-900 text-sm">{school.name}</h3>
                        <p className="text-[11px] text-slate-500 font-bold">إدارة: {school.managerName}</p>
                      </div>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded ${
                        isOvercrowded ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {isOvercrowded ? 'كثافة عالية' : 'كثافة نموذجية'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 rounded-xl text-center">
                      <div>
                        <span className="text-[10px] text-slate-500 font-bold block">معدل كثافة الشعبة</span>
                        <span className={`text-base font-black ${isOvercrowded ? 'text-rose-700' : 'text-slate-800'}`}>
                          {density} طالب / صف
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 font-bold block">الصفوف الخالية</span>
                        <span className="text-base font-black text-emerald-700">
                          {school.vacantClassrooms} من أصل {school.totalClassrooms}
                        </span>
                      </div>
                    </div>

                    <div className="text-xs pt-1">
                      {school.vacantClassrooms > 0 ? (
                        <span className="text-emerald-700 font-bold text-[11px] flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>جاهزة لاستيعاب {school.vacantClassrooms * 35} طالب إضافي (شعب جديدة)</span>
                        </span>
                      ) : (
                        <span className="text-amber-700 font-bold text-[11px] flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                          <span>المبنى مستغل بالكامل (لا توجد صفوف خالية للتوسع)</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

          </div>
        )}

        {/* 7. WINDOW: Orders & Letters (نافذة الأوامر الإدارية والكتب الرسمية) */}
        {activeWindow === 'orders' && (
          <div className="space-y-4">
            
            <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-slate-800" />
                  <span>مركز الأوامر الإدارية والكتب الرسمية الجاهزة للطباعة</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  استعراض الأوامر المعتمدة لإكمال النصاب وتسوية الملاكات وطباعتها بصيغة وزارية معتمدة.
                </p>
              </div>

              <button
                onClick={() => setActiveWindow('home')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 transition"
              >
                <ArrowLeft className="w-4 h-4 rotate-180" />
                <span>الرئيسية (Home)</span>
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
              <h3 className="text-xs font-black text-slate-800">قائمة أوامر إكمال النصاب والتسوية المعتمدة:</h3>

              {proposals.length === 0 ? (
                <p className="text-xs text-slate-400">لا توجد أوامر حالياً.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {proposals.map(proposal => {
                    const isApproved = approvedProposalIds.includes(proposal.id);

                    return (
                      <div key={proposal.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded ${
                              proposal.movementType === 'quota_completion' ? 'bg-amber-100 text-amber-900' : 'bg-indigo-100 text-indigo-900'
                            }`}>
                              {proposal.movementType === 'quota_completion' ? 'أمر إكمال نصاب' : 'أمر تسوية ملاك'}
                            </span>
                            <span className="font-black text-xs text-slate-900">{proposal.teacher.name}</span>
                            <span className="text-xs text-slate-500">({proposal.subjectName})</span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            من ملاك: <strong>{proposal.sourceSchool.name}</strong> إلى: <strong>{proposal.targetSchool.name}</strong> ({proposal.lessonsCount} حصة)
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setSelectedProposalForOrder(proposal)}
                            className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold border border-indigo-200 flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>معاينة وطباعة الكتاب الرسمي</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>
        )}

      </div>

      {/* 8. Printable Official Ministerial Order Modal */}
      {selectedProposalForOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-300 relative space-y-6">
            
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                <h3 className="font-black text-slate-900 text-sm">
                  {selectedProposalForOrder.movementType === 'quota_completion' ? 'أمر إكمال نصاب تدريسي رسمي' : 'أمر تسوية ونقل ملاك رسمي'}
                </h3>
              </div>
              <button
                onClick={() => setSelectedProposalForOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Official Ministerial Body */}
            <div className="p-8 border-2 border-slate-900 rounded-xl space-y-4 font-serif text-slate-900 bg-amber-50/15">
              <div className="text-center space-y-1 border-b pb-3 border-slate-400">
                <h4 className="font-black text-sm">جمهورية العراق - وزارة التربية</h4>
                <h5 className="font-bold text-xs text-slate-700">
                  {isPrimary ? 'المديرية العامة للتربية / قسم الإشراف التربوي (التعليم الابتدائي)' : 'المديرية العامة للتربية / قسم الإشراف الاختصاصي (التعليم الثانوي)'}
                </h5>
                <p className="text-[11px] font-mono font-bold text-slate-600">
                  العدد: ش.م/٢٠٢٦/ {Math.floor(1000 + Math.random() * 9000)} | التاريخ: {new Date().toLocaleDateString('ar-IQ')}
                </p>
              </div>

              <div className="text-center font-black text-base underline underline-offset-4 py-1">
                {selectedProposalForOrder.movementType === 'quota_completion'
                  ? 'م/ أمر إكمال نصاب تدريسي لسد شاغر'
                  : 'م/ أمر تسوية ونقل ملاك تدريسي'}
              </div>

              <p className="text-xs leading-relaxed text-justify indent-6">
                استناداً إلى مقتضيات المصلحة العامة، وضوابط التسوية الوزارية لسد الشواغر ومعالجة نقص الحصص الحاصل في 
                <strong> ({selectedProposalForOrder.targetSchool.name}) </strong> 
                ولوجود فائض في نصاب 
                <strong> ({selectedProposalForOrder.sourceSchool.name}) </strong>:
              </p>

              <div className="bg-slate-100/80 p-3.5 rounded-lg text-xs space-y-1.5 font-sans border border-slate-200">
                <div className="flex justify-between">
                  <span>اسم الأستاذ: <strong>{selectedProposalForOrder.teacher.name}</strong></span>
                  <span>الاختصاص: <strong>{selectedProposalForOrder.subjectName}</strong></span>
                </div>
                <div className="flex justify-between">
                  <span>تاريخ المباشرة بالمدرسة السابقة: <strong className="font-mono">{selectedProposalForOrder.teacher.joinedSchoolDate}</strong> (الأحدث مباشرة)</span>
                  <span>الحصص المكلف بها: <strong className="text-indigo-800">{selectedProposalForOrder.lessonsCount} حصة أسبوعياً</strong></span>
                </div>
              </div>

              <p className="text-xs leading-relaxed">
                {selectedProposalForOrder.movementType === 'quota_completion' ? (
                  <>
                    تقرر <strong>تكليف المومأ إليه بإكمال نصابه التدريسي</strong> بواقع ({selectedProposalForOrder.lessonsCount} حصة أسبوعياً) في 
                    <strong> {selectedProposalForOrder.targetSchool.name} </strong> 
                    مع <strong>بقائه واستمرار ملاكه الأصلي</strong> ضمن كادر 
                    <strong> {selectedProposalForOrder.sourceSchool.name} </strong> اعتباراً من تاريخه.
                  </>
                ) : (
                  <>
                    تقرر <strong>تسوية ونقل ملاك</strong> المومأ إليه أعلاه من ملاك 
                    <strong> {selectedProposalForOrder.sourceSchool.name} </strong> 
                    إلى ملاك 
                    <strong> {selectedProposalForOrder.targetSchool.name} </strong> 
                    اعتباراً من تاريخ صدور هذا الأمر. على إدارتي المدرستين تزويدنا بالانفكاك والمباشرة أصولياً.
                  </>
                )}
              </p>

              <div className="pt-6 flex justify-between items-end text-xs font-bold font-sans">
                <div>
                  <p>نسخة منه إلى:</p>
                  <ul className="text-[10px] list-disc list-inside text-slate-600 space-y-0.5">
                    <li>إدارة {selectedProposalForOrder.sourceSchool.name} (للتنفيذ)</li>
                    <li>إدارة {selectedProposalForOrder.targetSchool.name} (للمباشرة وسد الشاغر)</li>
                    <li>شعبة الملاك والتخطيط التربوي</li>
                  </ul>
                </div>
                <div className="text-center">
                  <p className="font-black text-sm">{isPrimary ? 'المشرف التربوي المنسق' : 'المشرف الاختصاصي المنسق'}</p>
                  <p className="text-[11px] text-slate-600">ع/ المدير العام للتربية</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة الكتاب الرسمي</span>
              </button>
              <button
                onClick={() => setSelectedProposalForOrder(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs transition cursor-pointer"
              >
                إغلاق
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 9. Comprehensive School Profile & Staff Modal (بطاقة المدرسة والملاك الشاملة) */}
      {selectedSchoolForProfile && (() => {
        const profile = getSchoolComprehensiveProfile(selectedSchoolForProfile, teachers, balances);
        const { school, teachers: schoolTeachers, subjectBalances, adminAnalysis, capacityAnalysis } = profile;

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-5xl w-full p-4 sm:p-6 shadow-2xl border border-slate-300 relative space-y-5 my-8 max-h-[92vh] overflow-y-auto text-slate-800">
              
              {/* Modal Top Nav Bar */}
              <div className="flex items-center justify-between border-b pb-3 sticky top-0 bg-white z-10">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-6 h-6 text-purple-600" />
                  <div>
                    <h3 className="font-black text-slate-900 text-base flex items-center gap-2">
                      <span>البطاقة الوزارية الشاملة للمدرسة والملاك:</span>
                      <span className="text-purple-700">{school.name}</span>
                    </h3>
                    <p className="text-xs text-slate-500 font-bold">
                      {school.district} | المدير: {school.managerName} | رمز المدرسة: {school.pairingCode}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => window.print()}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>طباعة البطاقة</span>
                  </button>
                  <button
                    onClick={() => setSelectedSchoolForProfile(null)}
                    className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* SECTION 1: علامة في أعلى معلومات المدرسة تبين اكتفائها أو وجود عجز أو شواغر */}
              <div className={`p-5 rounded-2xl shadow-md border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                profile.overallStatus === 'stable'
                  ? 'bg-gradient-to-r from-emerald-700 via-teal-800 to-slate-900 border-emerald-500 text-white'
                  : profile.overallStatus === 'vacancy'
                    ? 'bg-gradient-to-r from-rose-800 via-red-900 to-slate-900 border-rose-500 text-white'
                    : profile.overallStatus === 'surplus'
                      ? 'bg-gradient-to-r from-blue-700 via-indigo-900 to-slate-900 border-blue-500 text-white'
                      : 'bg-gradient-to-r from-amber-700 via-orange-900 to-slate-900 border-amber-500 text-white'
              }`}>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-white/20 backdrop-blur-xs border border-white/30">
                      الحالة المعتمدة للملاك
                    </span>
                    <h4 className="text-base sm:text-lg font-black tracking-wide flex items-center gap-2">
                      {profile.overallStatus === 'stable' && <CheckCircle2 className="w-6 h-6 text-emerald-300" />}
                      {profile.overallStatus === 'vacancy' && <AlertCircle className="w-6 h-6 text-rose-300" />}
                      {profile.overallStatus === 'surplus' && <TrendingUp className="w-6 h-6 text-blue-300" />}
                      {profile.overallStatus === 'mixed' && <AlertCircle className="w-6 h-6 text-amber-300" />}
                      <span>{profile.statusBadge.label}</span>
                    </h4>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed font-bold">
                    {profile.statusBadge.sublabel}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-center px-4 py-2 rounded-xl bg-black/30 border border-white/10 backdrop-blur-xs">
                    <span className="text-[10px] text-slate-300 block font-bold">الحصص الشاغرة</span>
                    <span className="text-xl font-black text-rose-300">
                      {profile.totalShortageHours > 0 ? `-${profile.totalShortageHours}` : '0'}
                    </span>
                  </div>
                  <div className="text-center px-4 py-2 rounded-xl bg-black/30 border border-white/10 backdrop-blur-xs">
                    <span className="text-[10px] text-slate-300 block font-bold">الحصص الفائضة</span>
                    <span className="text-xl font-black text-blue-300">
                      {profile.totalSurplusHours > 0 ? `+${profile.totalSurplusHours}` : '0'}
                    </span>
                  </div>
                </div>
              </div>

              {/* SECTION 1.5: رسائل وطلبات إدارة المدرسة الواردة (إن وجدت) */}
              {(() => {
                const schoolMsgs = messages.filter(m => m.schoolId === school.id);
                if (schoolMsgs.length === 0) return null;

                return (
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-pink-50 to-purple-50 border-2 border-pink-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="font-black text-xs sm:text-sm text-pink-900 flex items-center gap-2">
                        <Mail className="w-4 h-4 text-pink-600" />
                        <span>طلبات ومخاطبات إدارة المدرسة الواردة ({schoolMsgs.length})</span>
                      </h4>
                      <span className="text-[10px] font-bold text-pink-700 bg-white px-2 py-0.5 rounded-full border border-pink-200">
                        مباشر من المدير
                      </span>
                    </div>

                    <div className="space-y-2">
                      {schoolMsgs.map(m => (
                        <div key={m.id} className="p-3 bg-white rounded-xl border border-pink-100 shadow-2xs space-y-1.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-black text-slate-900">{m.title}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${
                              m.status === 'resolved' ? 'bg-emerald-100 text-emerald-800' :
                              m.status === 'reviewed' ? 'bg-blue-100 text-blue-800' :
                              'bg-rose-100 text-rose-800 animate-pulse'
                            }`}>
                              {m.status === 'resolved' ? 'تمت التسوية' : m.status === 'reviewed' ? 'قيد المتابعة' : 'طلب جديد'}
                            </span>
                          </div>
                          <p className="text-slate-600 text-[11px] leading-relaxed">{m.details}</p>
                          {m.supervisorReply && (
                            <div className="p-2 rounded-lg bg-purple-50 text-[11px] text-purple-900 font-bold border border-purple-100">
                              توجيه الإشراف: {m.supervisorReply}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* SECTION 2: معلومات الشعب الفعلية وعدد الصفوف وإمكانية شطر أو دمج الشعب وعدد الطلاب */}
              <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-sm text-slate-900 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-emerald-600" />
                    <span>الطاقة الاستيعابية، الشعب الفعلية، وتقييم الشطر والدمج</span>
                  </h4>
                  <span className="text-xs font-bold text-slate-500 font-mono">
                    الكثافة: {capacityAnalysis.density.toFixed(1)} طالب / شعبة
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                  <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                    <span className="text-[11px] text-slate-500 font-bold block">الطلاب الكلي</span>
                    <span className="text-lg font-black text-slate-900">{school.studentsCount}</span>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                    <span className="text-[11px] text-slate-500 font-bold block">الشعب الفعلية</span>
                    <span className="text-lg font-black text-indigo-700">{school.sectionsCount}</span>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                    <span className="text-[11px] text-slate-500 font-bold block">الصفوف الكلية</span>
                    <span className="text-lg font-black text-slate-800">{school.totalClassrooms}</span>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                    <span className="text-[11px] text-slate-500 font-bold block">صفوف خالية صالحة</span>
                    <span className="text-lg font-black text-emerald-700">{school.vacantClassrooms}</span>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs col-span-2 sm:col-span-1">
                    <span className="text-[11px] text-slate-500 font-bold block">معدل الكثافة</span>
                    <span className={`text-lg font-black ${
                      capacityAnalysis.density >= 40 ? 'text-rose-700' : capacityAnalysis.density < 22 ? 'text-amber-700' : 'text-emerald-700'
                    }`}>
                      {capacityAnalysis.density.toFixed(1)}
                    </span>
                  </div>
                </div>

                {/* Box for Section Split / Merge Recommendation */}
                <div className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                  capacityAnalysis.recommendationType === 'split_possible'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : capacityAnalysis.recommendationType === 'split_needed_no_space'
                      ? 'bg-rose-50 border-rose-300 text-rose-950'
                      : capacityAnalysis.recommendationType === 'merge_recommended'
                        ? 'bg-blue-50 border-blue-300 text-blue-950'
                        : 'bg-slate-100 border-slate-300 text-slate-800'
                }`}>
                  <Split className="w-5 h-5 shrink-0 mt-0.5 text-slate-700" />
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-xs sm:text-sm">
                        {capacityAnalysis.recommendationTitle}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700 font-bold">
                      {capacityAnalysis.recommendationDetails}
                    </p>
                  </div>
                </div>
              </div>

              {/* SECTION 3: عدد المعاونين نسبة للطلاب وحقل الكتاب وموظف الخدمة حسب النظام المعتمد */}
              <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-sm text-slate-900 flex items-center gap-2">
                    <UserCog className="w-4 h-4 text-indigo-600" />
                    <span>الكادر الإداري والخدمي وفق المعايير الوزارية المعتمدة</span>
                  </h4>
                  <span className="text-[11px] font-bold text-slate-500">
                    ضوابط أنصبة الإدارة المدرسية والخدمات
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  
                  {/* Card 1: معاونو المدير */}
                  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-800">معاونو المدير</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        adminAnalysis.vicePrincipals.status === 'surplus'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : adminAnalysis.vicePrincipals.status === 'deficit'
                            ? 'bg-rose-100 text-rose-900 border border-rose-300'
                            : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      }`}>
                        {adminAnalysis.vicePrincipals.statusText}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between text-xs pt-1 border-t border-slate-100">
                      <span className="text-slate-500 font-bold">الفعلي: <strong>{adminAnalysis.vicePrincipals.actual}</strong></span>
                      <span className="text-slate-500 font-bold">المستحق نظاماً: <strong className="text-indigo-700">{adminAnalysis.vicePrincipals.required}</strong></span>
                    </div>
                    <p className="text-[10px] text-slate-400 font-bold leading-tight">
                      الضابطة: حتى 300 طالب (1) | 301-600 (2) | 601-900 (3) | أكثر من 900 (4 فأكثر).
                    </p>
                  </div>

                  {/* Card 2: الكُتّاب والموظفون الإداريون */}
                  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-800">الكُتّاب والموظفون</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        adminAnalysis.clerks.status === 'surplus'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : adminAnalysis.clerks.status === 'deficit'
                            ? 'bg-rose-100 text-rose-900 border border-rose-300'
                            : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      }`}>
                        {adminAnalysis.clerks.statusText}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between text-xs pt-1 border-t border-slate-100">
                      <span className="text-slate-500 font-bold">الفعلي: <strong>{adminAnalysis.clerks.actual}</strong></span>
                      <span className="text-slate-500 font-bold">المستحق نظاماً: <strong className="text-indigo-700">{adminAnalysis.clerks.required}</strong></span>
                    </div>
                    <p className="text-[10px] text-slate-400 font-bold leading-tight">
                      الضابطة: حتى 400 طالب (1 كاتب) | أكثر من 400 طالب (2 كاتب).
                    </p>
                  </div>

                  {/* Card 3: موظفو الخدمة والحرفيون */}
                  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-800">موظفو الخدمة</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        adminAnalysis.serviceWorkers.status === 'surplus'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : adminAnalysis.serviceWorkers.status === 'deficit'
                            ? 'bg-rose-100 text-rose-900 border border-rose-300'
                            : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      }`}>
                        {adminAnalysis.serviceWorkers.statusText}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between text-xs pt-1 border-t border-slate-100">
                      <span className="text-slate-500 font-bold">الفعلي: <strong>{adminAnalysis.serviceWorkers.actual}</strong></span>
                      <span className="text-slate-500 font-bold">المستحق نظاماً: <strong className="text-indigo-700">{adminAnalysis.serviceWorkers.required}</strong></span>
                    </div>
                    <p className="text-[10px] text-slate-400 font-bold leading-tight">
                      الضابطة: حد أدنى 2 موظف للمدرسة + موظف لكل 5 قاعات صالحة.
                    </p>
                  </div>

                </div>
              </div>

              {/* SECTION 4: جدول كادر الملاك التدريسي التفصيلي للمدرسة (كل مدرس ونصابه والفائض والعجز أو الشاغر) */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs space-y-2">
                <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h4 className="font-black text-sm text-slate-900 flex items-center gap-2">
                      <Users className="w-4 h-4 text-indigo-600" />
                      <span>جدول ملاك التدريسيين وأنصبتهم (الأنصبة المقررة، الفعلية، والفائض/الشاغر الفردي)</span>
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      تاريخ المباشرة بالمدرسة يُحدد الأسبقية لحركة الملاك وإكمال النصاب (الأحدث مباشرة يُرشح أولاً).
                    </p>
                  </div>
                  <span className="text-xs font-black text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                    إجمالي الكادر: {schoolTeachers.length} تدريسي
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-100 border-b border-slate-200 text-slate-600 font-black">
                      <tr>
                        <th className="py-2.5 px-3">اسم المدرس / المعلم</th>
                        <th className="py-2.5 px-3">المادة / الاختصاص</th>
                        <th className="py-2.5 px-2 text-center">النصاب المقرر</th>
                        <th className="py-2.5 px-2 text-center">الحصص المسندة</th>
                        <th className="py-2.5 px-3 text-center">الموقف والنصاب الفردي</th>
                        <th className="py-2.5 px-3">تاريخ المباشرة بالمدرسة</th>
                        <th className="py-2.5 px-3">أول مباشرة والمواليد</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {schoolTeachers.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-400 font-bold">
                            لا يوجد معلمون أو مدرسون مسجلون في هذه المدرسة حالياً
                          </td>
                        </tr>
                      ) : (
                        schoolTeachers.map(teacher => {
                          const quota = teacher.weeklyQuota || 24;
                          const assigned = teacher.assignedLessons || 0;
                          const diff = quota - assigned; // positive = surplus hours, 0 = stable, negative = overloaded

                          return (
                            <tr key={teacher.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-2.5 px-3 font-black text-slate-900">
                                {teacher.name}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-slate-800">
                                {teacher.specialization}
                              </td>
                              <td className="py-2.5 px-2 text-center font-bold text-slate-600">
                                {quota} حصة
                              </td>
                              <td className="py-2.5 px-2 text-center font-bold text-indigo-700">
                                {assigned} حصة
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {diff === 0 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span>نصاب مكتمل ومستقر ({assigned}/{quota})</span>
                                  </span>
                                )}
                                {diff > 0 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800">
                                    <TrendingUp className="w-3 h-3 text-blue-600" />
                                    <span>ساعات فراغ / فائض (+{diff} حصة متاح لإكمال النصاب)</span>
                                  </span>
                                )}
                                {diff < 0 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
                                    <AlertCircle className="w-3 h-3 text-rose-600" />
                                    <span>عبء زائد (+{Math.abs(diff)} فوق النصاب)</span>
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-slate-700">
                                <div>{teacher.joinedSchoolDate}</div>
                                <span className="text-[10px] text-slate-400 font-sans">
                                  {teacher.joinedSchoolDate >= '2023-01-01' ? '(أحدث مباشرة)' : '(مباشرة سابقة)'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                                <div>أول مباشرة: {teacher.firstEmploymentDate}</div>
                                <div>المواليد: {teacher.birthDate}</div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Close Button */}
              <div className="flex items-center justify-end pt-2 border-t">
                <button
                  onClick={() => setSelectedSchoolForProfile(null)}
                  className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer"
                >
                  إغلاق بطاقة المدرسة
                </button>
              </div>

            </div>
          </div>
        );
      })()}

    </div>
  );
};
