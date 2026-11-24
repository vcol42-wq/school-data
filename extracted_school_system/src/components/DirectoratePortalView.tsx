import React, { useState, useMemo } from 'react';
import { 
  Building2, 
  Users, 
  GraduationCap, 
  AlertTriangle, 
  CheckCircle2, 
  ArrowRightLeft, 
  Search, 
  Filter, 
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
  MapPin,
  Clock,
  UserCheck,
  Check,
  X
} from 'lucide-react';
import { 
  SupervisorSchool, 
  SupervisorTeacher, 
  SubjectStaffBalance, 
  ReallocationProposal,
  SchoolTier
} from '../types';
import { 
  INITIAL_MOCK_SCHOOLS, 
  INITIAL_MOCK_TEACHERS, 
  calculateStaffBalance, 
  computeSmartReallocations, 
  computeDirectorateStats 
} from '../utils/directorateEngine';

interface DirectoratePortalViewProps {
  onBackToApp: () => void;
}

export const DirectoratePortalView: React.FC<DirectoratePortalViewProps> = ({ onBackToApp }) => {
  // State for connected schools and teachers (initialized with verified mock dataset)
  const [schools] = useState<SupervisorSchool[]>(INITIAL_MOCK_SCHOOLS);
  const [teachers] = useState<SupervisorTeacher[]>(INITIAL_MOCK_TEACHERS);
  
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<'overview' | 'matrix' | 'reallocations' | 'capacity'>('overview');
  
  // Filtering
  const [selectedTier, setSelectedTier] = useState<'all' | SchoolTier>('all');
  const [matrixSearch, setMatrixSearch] = useState('');
  const [matrixStatusFilter, setMatrixStatusFilter] = useState<'all' | 'deficit' | 'surplus' | 'sufficient'>('all');
  
  // Approved / Rejected Reallocation Proposals
  const [approvedProposalIds, setApprovedProposalIds] = useState<string[]>([]);
  const [selectedProposalForOrder, setSelectedProposalForOrder] = useState<ReallocationProposal | null>(null);

  // Compute Balances, Proposals, and Dashboard Stats
  const allBalances = useMemo(() => calculateStaffBalance(schools, teachers), [schools, teachers]);
  const proposals = useMemo(() => computeSmartReallocations(allBalances, schools, teachers), [allBalances, schools, teachers]);
  const stats = useMemo(() => computeDirectorateStats(schools, teachers, allBalances), [schools, teachers, allBalances]);

  // Filtered Balances for Matrix Table
  const filteredBalances = useMemo(() => {
    return allBalances.filter(b => {
      const matchTier = selectedTier === 'all' || b.tier === selectedTier;
      const matchSearch = 
        b.schoolName.toLowerCase().includes(matrixSearch.toLowerCase()) ||
        b.subjectName.toLowerCase().includes(matrixSearch.toLowerCase());
      const matchStatus = matrixStatusFilter === 'all' || b.status === matrixStatusFilter;
      return matchTier && matchSearch && matchStatus;
    });
  }, [allBalances, selectedTier, matrixSearch, matrixStatusFilter]);

  // Handle Action on Proposals
  const toggleApproveProposal = (id: string) => {
    setApprovedProposalIds(prev => 
      prev.includes(id) ? prev.filter(pId => pId !== id) : [...prev, id]
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-16 font-sans antialiased" dir="rtl">
      
      {/* 1. Official Header & Ministry Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-xl border-b border-indigo-900/60 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shadow-inner">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-amber-400 bg-amber-950/70 border border-amber-500/30 px-2 py-0.5 rounded">
                  بوابة مركزية سرية
                </span>
                <span className="text-xs text-slate-400">نظام الإشراف والتخطيط التربوي الموحد</span>
              </div>
              <h1 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2 mt-0.5">
                إدارة مجموعة المدارس والملاكات المركزية
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onBackToApp}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95"
            >
              <span>العودة لإدارة المدرسة</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex gap-2 border-t border-slate-800/80 pt-2 pb-1 overflow-x-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <Compass className="w-4 h-4" />
            <span>لوحة المؤشرات العامة</span>
          </button>

          <button
            onClick={() => setActiveTab('matrix')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'matrix'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>ميزان الملاك والشواغر للمواد</span>
            <span className="bg-rose-500 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full">
              {stats.totalDeficits}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('reallocations')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'reallocations'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <ArrowRightLeft className="w-4 h-4 text-amber-400" />
            <span>محرك التسوية والتنسيب الذكي</span>
            <span className="bg-amber-500 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-full">
              {proposals.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('capacity')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'capacity'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            }`}
          >
            <Building2 className="w-4 h-4 text-emerald-400" />
            <span>خارطة الاستيعاب والصفوف الخالية</span>
            <span className="bg-emerald-500 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-full">
              {stats.totalVacantClassrooms}
            </span>
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">

        {/* 2. TAB 1: Overview Dashboard */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            
            {/* Top Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                  <span>المدارس المتصلة</span>
                  <School className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-slate-900">{stats.totalSchools}</span>
                  <span className="text-[11px] text-slate-500 font-bold">مدرسة</span>
                </div>
                <div className="mt-1 text-[10px] text-slate-500 flex justify-between">
                  <span>ابتدائي: {stats.primarySchoolsCount}</span>
                  <span>ثانوي: {stats.secondarySchoolsCount}</span>
                </div>
              </div>

              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                  <span>إجمالي الملاكات</span>
                  <Users className="w-4 h-4 text-blue-600" />
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-slate-900">{stats.totalTeachers}</span>
                  <span className="text-[11px] text-slate-500 font-bold">مدرس ومعلم</span>
                </div>
                <div className="mt-1 text-[10px] text-emerald-600 font-bold">
                  محدث لحظياً عبر السحابة
                </div>
              </div>

              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                  <span>إجمالي الطلاب</span>
                  <GraduationCap className="w-4 h-4 text-teal-600" />
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-slate-900">{stats.totalStudents}</span>
                  <span className="text-[11px] text-slate-500 font-bold">طالب</span>
                </div>
                <div className="mt-1 text-[10px] text-slate-500">
                  متوسط الشعبة: {(stats.totalStudents / 56).toFixed(0)} طالب
                </div>
              </div>

              <div className="bg-rose-50/70 p-3.5 rounded-xl border border-rose-200 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between text-rose-700 text-xs font-bold">
                  <span>الشواغر والعجوزات</span>
                  <TrendingDown className="w-4 h-4 text-rose-600" />
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-rose-700">{stats.totalDeficits}</span>
                  <span className="text-[11px] text-rose-600 font-bold">مادة بحاجة لملاك</span>
                </div>
                <div className="mt-1 text-[10px] text-rose-600 font-bold">
                  تتطلب تسوية فورية
                </div>
              </div>

              <div className="bg-indigo-50/70 p-3.5 rounded-xl border border-indigo-200 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between text-indigo-700 text-xs font-bold">
                  <span>الفوائض التعليمية</span>
                  <TrendingUp className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-indigo-700">{stats.totalSurpluses}</span>
                  <span className="text-[11px] text-indigo-600 font-bold">مادة بفائض حصص</span>
                </div>
                <div className="mt-1 text-[10px] text-indigo-600 font-bold">
                  جاهزة لإعادة التدوير
                </div>
              </div>

              <div className="bg-emerald-50/70 p-3.5 rounded-xl border border-emerald-200 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between text-emerald-800 text-xs font-bold">
                  <span>الصفوف الخالية</span>
                  <Building2 className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-emerald-800">{stats.totalVacantClassrooms}</span>
                  <span className="text-[11px] text-emerald-600 font-bold">صف صالح للاستيعاب</span>
                </div>
                <div className="mt-1 text-[10px] text-emerald-700 font-bold">
                  سعة إضافية متوفرة
                </div>
              </div>
            </div>

            {/* School Stage Classification Notice */}
            <div className="p-4 rounded-xl bg-gradient-to-r from-blue-900 to-indigo-900 text-white shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-blue-700 text-[11px] font-bold">المعيار الوزاري المعتمد</span>
                  <h3 className="font-black text-sm">التصنيف الثنائي الصارم: (ابتدائي مغلق) مقابل (ثانوي موحد)</h3>
                </div>
                <p className="text-xs text-blue-200 leading-relaxed max-w-3xl">
                  يمنع النظام انتقال الملاكات بين الابتدائي والثانوي. بينما يسمح بحرية التنقل والتسوية الكاملة داخل حوض 
                  <strong className="text-white mx-1">التعليم الثانوي الموحد</strong> 
                  الذي يشمل (المتوسط، الإعدادي، الثانوي العام، الصباحي، والمسائي).
                </p>
              </div>
              <button
                onClick={() => setActiveTab('reallocations')}
                className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs transition shadow-md shrink-0 flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                <span>فتح خطة التسوية الذكية ({proposals.length} توصيات)</span>
              </button>
            </div>

            {/* Connected Schools Cards Grid */}
            <div className="space-y-3">
              <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-600" />
                <span>قائمة المدارس التابعة للمديرية ووضعها الميداني</span>
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {schools.map(school => {
                  const schoolDeficits = allBalances.filter(b => b.schoolId === school.id && b.status === 'deficit');
                  const schoolSurpluses = allBalances.filter(b => b.schoolId === school.id && b.status === 'surplus');

                  return (
                    <div 
                      key={school.id} 
                      className="bg-white rounded-xl border border-slate-200 shadow-xs hover:border-indigo-300 transition-all p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${
                              school.tier === 'primary' ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-800'
                            }`}>
                              {school.tier === 'primary' ? 'ابتدائي' : 'ثانوي موحد'}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              {school.shift === 'evening' ? 'مسائي' : 'صباحي'}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              {school.gender === 'boys' ? 'بنين' : school.gender === 'girls' ? 'بنات' : 'مختلط'}
                            </span>
                          </div>
                          <h3 className="font-black text-slate-900 text-sm mt-1">{school.name}</h3>
                          <p className="text-[11px] text-slate-500">{school.managerName}</p>
                        </div>
                        <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200">
                          {school.pairingCode}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 py-2 border-y border-slate-100 text-center">
                        <div>
                          <span className="text-[10px] text-slate-400 font-bold block">الشعب</span>
                          <span className="text-xs font-black text-slate-800">{school.sectionsCount}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 font-bold block">الطلاب</span>
                          <span className="text-xs font-black text-slate-800">{school.studentsCount}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 font-bold block">صفوف خالية</span>
                          <span className="text-xs font-black text-emerald-700">{school.vacantClassrooms} صف</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs pt-1">
                        <div className="flex items-center gap-1">
                          {schoolDeficits.length > 0 && (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-black">
                              عجز {schoolDeficits.length} مادة
                            </span>
                          )}
                          {schoolSurpluses.length > 0 && (
                            <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-black">
                              فائض {schoolSurpluses.length} مادة
                            </span>
                          )}
                          {schoolDeficits.length === 0 && schoolSurpluses.length === 0 && (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>ملاك متوازن</span>
                            </span>
                          )}
                        </div>
                        <button 
                          onClick={() => {
                            setMatrixSearch(school.name);
                            setActiveTab('matrix');
                          }}
                          className="text-indigo-600 hover:text-indigo-800 text-[11px] font-bold underline cursor-pointer"
                        >
                          عرض تفاصيل الملاك
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        )}

        {/* 3. TAB 2: Staff Balance Matrix */}
        {activeTab === 'matrix' && (
          <div className="space-y-4">
            
            {/* Search and Filters Toolbar */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1 min-w-[240px]">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                  <input
                    type="text"
                    value={matrixSearch}
                    onChange={(e) => setMatrixSearch(e.target.value)}
                    placeholder="ابحث باسم المدرسة أو المادة الدراسية..."
                    className="w-full pl-3 pr-9 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:border-indigo-500 font-bold"
                  />
                  {matrixSearch && (
                    <button 
                      onClick={() => setMatrixSearch('')}
                      className="absolute left-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Tier Filter */}
                <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs font-bold">
                  <button
                    onClick={() => setSelectedTier('all')}
                    className={`px-2.5 py-1 rounded-md transition ${selectedTier === 'all' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'}`}
                  >
                    كل الأحواض
                  </button>
                  <button
                    onClick={() => setSelectedTier('secondary')}
                    className={`px-2.5 py-1 rounded-md transition ${selectedTier === 'secondary' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'}`}
                  >
                    الثانوي الموحد
                  </button>
                  <button
                    onClick={() => setSelectedTier('primary')}
                    className={`px-2.5 py-1 rounded-md transition ${selectedTier === 'primary' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'}`}
                  >
                    الابتدائي المغلق
                  </button>
                </div>

                {/* Status Filter */}
                <select
                  value={matrixStatusFilter}
                  onChange={(e) => setMatrixStatusFilter(e.target.value as any)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold bg-white text-slate-700"
                >
                  <option value="all">جميع الحالات (عجز، فائض، متوازن)</option>
                  <option value="deficit">العجوزات والشواغر فقط 🔴</option>
                  <option value="surplus">الفوائض التعليمية فقط 🔵</option>
                  <option value="sufficient">المكتفي والمتوازن فقط 🟢</option>
                </select>
              </div>
            </div>

            {/* Matrix Data Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-600 font-black">
                    <tr>
                      <th className="py-3 px-4">المدرسة</th>
                      <th className="py-3 px-3">الحوض</th>
                      <th className="py-3 px-4">المادة الدراسية</th>
                      <th className="py-3 px-3 text-center">عدد المدرسين</th>
                      <th className="py-3 px-3 text-center">الحصص المقررة</th>
                      <th className="py-3 px-3 text-center">النصاب المتوفر</th>
                      <th className="py-3 px-3 text-center">ميزان الحصص</th>
                      <th className="py-3 px-4 text-center">الحالة الإشرافية</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBalances.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400 font-bold">
                          لا توجد نتائج مطابقة لخيارات البحث
                        </td>
                      </tr>
                    ) : (
                      filteredBalances.map(balance => (
                        <tr key={balance.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-black text-slate-900">{balance.schoolName}</td>
                          <td className="py-3 px-3">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              balance.tier === 'primary' ? 'bg-amber-50 text-amber-800' : 'bg-indigo-50 text-indigo-800'
                            }`}>
                              {balance.tier === 'primary' ? 'ابتدائي' : 'ثانوي'}
                            </span>
                          </td>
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
                            {balance.status === 'deficit' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-rose-50 text-rose-700 border border-rose-200">
                                <AlertTriangle className="w-3 h-3 text-rose-600" />
                                <span>عجز وشاغر</span>
                              </span>
                            )}
                            {balance.status === 'surplus' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-blue-50 text-blue-700 border border-blue-200">
                                <TrendingUp className="w-3 h-3 text-blue-600" />
                                <span>فائض ملاك</span>
                              </span>
                            )}
                            {balance.status === 'sufficient' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>مكتفي</span>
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

        {/* 4. TAB 3: Smart Reallocation Engine */}
        {activeTab === 'reallocations' && (
          <div className="space-y-6">
            
            {/* Banner of Strict Ministerial Rules */}
            <div className="p-4 rounded-xl bg-slate-900 text-white shadow-md border-r-4 border-amber-400">
              <h3 className="text-sm font-black text-amber-300 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                <span>ضوابط التسوية الوزارية الآلية المطبقة في الخوارزمية</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mt-3 text-xs text-slate-300">
                <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700">
                  <span className="text-amber-400 font-bold block mb-1">1. أسبقية النقل للأحدث</span>
                  يُرشح الأستاذ الأحدث مباشرة في ملاك المدرسة، مع حماية أقدمية الكوادر المستقرة.
                </div>
                <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700">
                  <span className="text-amber-400 font-bold block mb-1">2. ضوابط الدوام المسائي</span>
                  حظر ترشيح الكوادر النسوية في المدارس المسائية؛ ترشيح ذكور حصراً.
                </div>
                <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700">
                  <span className="text-amber-400 font-bold block mb-1">3. توافق الجنس والبيئة</span>
                  تفضيل الذكور لمدارس البنين والإناث لمدارس البنات لدعم بيئة الاستقرار الدراسي.
                </div>
                <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700">
                  <span className="text-amber-400 font-bold block mb-1">4. معيار الصفوف الخالية</span>
                  احتساب عدد الصفوف الخالية الصالحة في المدرسة المستقبلة لضمان قدرتها على استيعاب الحصص.
                </div>
              </div>
            </div>

            {/* List of Proposals */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>توصيات التسوية والتنسيب الذكية المقترحة ({proposals.length} توصيات مطابقة للضوابط)</span>
                </h2>
                <span className="text-xs text-slate-500 font-bold">
                  المعتمد رسمياً: {approvedProposalIds.length} من {proposals.length}
                </span>
              </div>

              {proposals.length === 0 ? (
                <div className="bg-white p-12 text-center rounded-xl border border-slate-200">
                  <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-2" />
                  <h3 className="font-black text-slate-800 text-sm">جميع الملاكات متوازنة ومكتفية!</h3>
                  <p className="text-xs text-slate-500 mt-1">لا توجد حالات عجز أو فائض تتطلب إجراء تسوية في الوقت الراهن.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {proposals.map(proposal => {
                    const isApproved = approvedProposalIds.includes(proposal.id);

                    return (
                      <div 
                        key={proposal.id} 
                        className={`bg-white rounded-xl border transition-all p-5 shadow-xs ${
                          isApproved ? 'border-emerald-500 bg-emerald-50/20 ring-2 ring-emerald-500/20' : 'border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                          
                          {/* Transfer Journey Visualizer */}
                          <div className="flex items-center gap-3 flex-1">
                            {/* Source School (Surplus) */}
                            <div className="bg-blue-50/80 border border-blue-200 p-3 rounded-xl min-w-[200px]">
                              <span className="text-[10px] font-black text-blue-700 bg-blue-100 px-2 py-0.5 rounded block w-fit mb-1">
                                مدرسة الفائض (المصدّرة)
                              </span>
                              <h4 className="font-black text-slate-900 text-xs">{proposal.sourceSchool.name}</h4>
                              <span className="text-[11px] text-slate-500 font-bold block mt-0.5">
                                فائض بمادة: <strong className="text-blue-800">{proposal.subjectName}</strong>
                              </span>
                            </div>

                            {/* Arrow Transfer Icon */}
                            <div className="flex flex-col items-center justify-center text-indigo-600 px-1">
                              <ArrowRightLeft className="w-5 h-5 animate-pulse" />
                              <span className="text-[10px] font-black text-indigo-700 mt-0.5">تسوية / نقل</span>
                            </div>

                            {/* Target School (Deficit) */}
                            <div className="bg-rose-50/80 border border-rose-200 p-3 rounded-xl min-w-[200px]">
                              <span className="text-[10px] font-black text-rose-700 bg-rose-100 px-2 py-0.5 rounded block w-fit mb-1">
                                مدرسة العجز (المستقبلة)
                              </span>
                              <h4 className="font-black text-slate-900 text-xs">{proposal.targetSchool.name}</h4>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[11px] text-slate-500 font-bold">
                                  نقص: <strong className="text-rose-800">{proposal.subjectName}</strong>
                                </span>
                                <span className="text-[10px] font-black text-emerald-800 bg-emerald-100 px-1.5 py-0.2 rounded">
                                  {proposal.targetSchool.vacantClassrooms} صفوف خالية
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Nominated Teacher Info */}
                          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 min-w-[240px]">
                            <span className="text-[10px] font-black text-slate-500 block mb-1">المدرس المرشح للتسوية:</span>
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-800 font-black text-xs flex items-center justify-center">
                                {proposal.teacher.name.charAt(0)}
                              </div>
                              <div>
                                <h5 className="font-black text-slate-900 text-xs">{proposal.teacher.name}</h5>
                                <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
                                  <span>تاريخ المباشرة بالمدرسة:</span>
                                  <strong className="text-indigo-900 font-mono">{proposal.teacher.joinedSchoolDate}</strong>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => toggleApproveProposal(proposal.id)}
                              className={`px-3 py-2 rounded-lg text-xs font-black transition flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95 ${
                                isApproved
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                              }`}
                            >
                              {isApproved ? (
                                <>
                                  <Check className="w-4 h-4" />
                                  <span>تم اعتماد المقترح</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>اعتماد وتثبيت التوصية</span>
                                </>
                              )}
                            </button>

                            <button
                              onClick={() => setSelectedProposalForOrder(proposal)}
                              className="px-3 py-2 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                            >
                              <FileText className="w-4 h-4 text-slate-600" />
                              <span>أمر التسوية الرسمي</span>
                            </button>
                          </div>

                        </div>

                        {/* Ministerial Justification Checklist */}
                        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-black text-slate-600">الأسانيد الوزارية:</span>
                          {proposal.justificationNotes.map((note, idx) => (
                            <span 
                              key={idx} 
                              className="text-[10px] font-bold bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md flex items-center gap-1 shadow-2xs"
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

          </div>
        )}

        {/* 5. TAB 4: Infrastructure & Usable Classrooms Capacity */}
        {activeTab === 'capacity' && (
          <div className="space-y-4">
            
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-600" />
                <span>خارطة الاستيعاب والصفوف الخالية الصالحة ومعدل الكثافة الطلابية</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                تعتمد المديرية مؤشر <strong className="text-slate-800">الصفوف الخالية الصالحة</strong> لتحديد قابلية كل مدرسة لاستقبال شعب جديدة أو تحويل الروافد الطلابية لضبط الكثافة العالية وتفادي الاكتظاظ.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {schools.map(school => {
                const avgClassDensity = Math.round(school.studentsCount / school.sectionsCount);
                const isOvercrowded = avgClassDensity > 40;
                const canExpand = school.vacantClassrooms > 0;

                return (
                  <div key={school.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {school.district}
                        </span>
                        <h3 className="font-black text-slate-900 text-sm mt-1">{school.name}</h3>
                        <p className="text-[11px] text-slate-500">إدارة: {school.managerName}</p>
                      </div>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded ${
                        isOvercrowded ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {isOvercrowded ? 'كثافة عالية' : 'كثافة نموذجية'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 rounded-lg text-center">
                      <div>
                        <span className="text-[10px] text-slate-500 font-bold block">معدل كثافة الشعبة</span>
                        <span className={`text-base font-black ${isOvercrowded ? 'text-rose-700' : 'text-slate-800'}`}>
                          {avgClassDensity} طالب / صف
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 font-bold block">الصفوف الخالية الصالحة</span>
                        <span className="text-base font-black text-emerald-700">
                          {school.vacantClassrooms} من أصل {school.totalClassrooms}
                        </span>
                      </div>
                    </div>

                    <div className="text-xs pt-1">
                      {canExpand ? (
                        <div className="flex items-center gap-1.5 text-emerald-700 font-bold text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>جاهزة لاستيعاب {school.vacantClassrooms * 35} طالب إضافي (شعب جديدة)</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-amber-700 font-bold text-[11px]">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>المبنى مستغل بالكامل (لا توجد صفوف خالية للتوسع)</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

          </div>
        )}

      </div>

      {/* 6. Printable Official Ministerial Order Modal */}
      {selectedProposalForOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-300 relative space-y-6">
            
            {/* Modal Header Controls */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                <h3 className="font-black text-slate-900 text-sm">أمر تسوية وتنسيب رسمي (مسودة للتطبيق والطباعة)</h3>
              </div>
              <button
                onClick={() => setSelectedProposalForOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Official Formal Document Body */}
            <div className="p-6 border-2 border-slate-800 rounded-lg space-y-4 font-serif text-slate-900 bg-amber-50/10">
              <div className="text-center space-y-1 border-b pb-3 border-slate-400">
                <h4 className="font-black text-sm">جمهورية العراق - وزارة التربية</h4>
                <h5 className="font-bold text-xs text-slate-700">المديرية العامة للتربية / شعبة الملاك والتخطيط التربوي</h5>
                <p className="text-[11px] font-mono font-bold text-slate-600">العدد: ش.م/٢٠٢٦/ {Math.floor(1000 + Math.random() * 9000)} | التاريخ: {new Date().toLocaleDateString('ar-IQ')}</p>
              </div>

              <div className="text-center font-black text-base underline underline-offset-4 py-1">
                م/ أمر تسوية وتنسيب كادر تدريسي
              </div>

              <p className="text-xs leading-relaxed text-justify indent-6">
                استناداً إلى مقتضيات المصلحة العامة، ولغرض سد الشواغر ومعالجة العجز الدراسي الحاصل في 
                <strong> ({selectedProposalForOrder.targetSchool.name}) </strong> 
                ولوجود فائض في ملاك 
                <strong> ({selectedProposalForOrder.sourceSchool.name}) </strong>:
              </p>

              <div className="bg-slate-100 p-3 rounded text-xs space-y-1.5 font-sans">
                <div className="flex justify-between">
                  <span>اسم الأستاذ: <strong>{selectedProposalForOrder.teacher.name}</strong></span>
                  <span>الاختصاص: <strong>{selectedProposalForOrder.subjectName}</strong></span>
                </div>
                <div className="flex justify-between">
                  <span>تاريخ المباشرة بالمدرسة السابقة: <strong className="font-mono">{selectedProposalForOrder.teacher.joinedSchoolDate}</strong> (الأحدث مباشرة)</span>
                  <span>النصاب المقرر: <strong>{selectedProposalForOrder.teacher.weeklyQuota} حصة أسبوعياً</strong></span>
                </div>
              </div>

              <p className="text-xs leading-relaxed">
                تقرر <strong>تسوية ونقل / تنسيب</strong> المومأ إليه أعلاه من ملاك 
                <strong> {selectedProposalForOrder.sourceSchool.name} </strong> 
                إلى ملاك 
                <strong> {selectedProposalForOrder.targetSchool.name} </strong> 
                اعتباراً من تاريخ صدور هذا الأمر. على إدارتي المدرستين تزويدنا بانفكاكه ومباشرته أصولياً.
              </p>

              <div className="pt-6 flex justify-between items-end text-xs font-bold font-sans">
                <div>
                  <p>نسخة منه إلى:</p>
                  <ul className="text-[10px] list-disc list-inside text-slate-600 space-y-0.5">
                    <li>إدارة {selectedProposalForOrder.sourceSchool.name} (للانفكاك)</li>
                    <li>إدارة {selectedProposalForOrder.targetSchool.name} (للمباشرة وسد الشاغر)</li>
                    <li>شعبة التعليم العام والملاك</li>
                  </ul>
                </div>
                <div className="text-center">
                  <p className="font-black text-sm">المشرف التربوي المنسق</p>
                  <p className="text-[11px] text-slate-600">ع/ المدير العام للتربية</p>
                </div>
              </div>
            </div>

            {/* Modal Bottom Actions */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة الأمر الرسمي</span>
              </button>
              <button
                onClick={() => setSelectedProposalForOrder(null)}
                className="px-4 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs transition cursor-pointer"
              >
                إغلاق
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
