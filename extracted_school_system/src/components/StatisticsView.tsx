import React, { useState, useMemo } from 'react';
import { StaffMember, Student, DayScheduleMap } from '../types';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';
import { 
  BarChart3, 
  Users, 
  GraduationCap, 
  Layers, 
  CheckCircle2, 
  AlertTriangle, 
  Sparkles,
  ChevronDown,
  ChevronUp,
  Eye,
  Edit3,
  Trash2,
  Search,
  Printer,
  X,
  Save,
  Phone,
  User,
  Calendar,
  BookOpen
} from 'lucide-react';
import { canonicalSubject, shortenSubject, shortenClassSection, STANDARD_APPROVED_SUBJECTS } from '../utils/subjectHelper';

interface StatisticsViewProps {
  staffList: StaffMember[];
  setStaffList?: React.Dispatch<React.SetStateAction<StaffMember[]>>;
  students: Student[];
  scheduleMap: DayScheduleMap;
}

export const StatisticsView: React.FC<StatisticsViewProps> = ({
  staffList,
  setStaffList,
  students,
  scheduleMap
}) => {
  // State for search and filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'الكل' | 'مستمر' | 'منسب' | 'مجاز'>('الكل');

  // State for expanding details inline
  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(null);

  // State for editing modal
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<StaffMember>>({});

  // State for deleting confirmation
  const [deletingStaff, setDeletingStaff] = useState<StaffMember | null>(null);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Toggle expand/collapse
  const toggleExpand = (id: string) => {
    setExpandedStaffId(prev => (prev === id ? null : id));
  };

  // Open edit modal
  const handleOpenEdit = (staff: StaffMember) => {
    setEditingStaff(staff);
    setEditFormData({
      ...staff,
      classesTaught: Array.isArray(staff.classesTaught) ? [...staff.classesTaught] : []
    });
  };

  // Save edit
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff || !setStaffList) return;

    const updatedMember: StaffMember = {
      ...editingStaff,
      ...editFormData,
      firstName: (editFormData.firstName || editingStaff.firstName).trim(),
      secondName: (editFormData.secondName || editingStaff.secondName).trim(),
      thirdName: (editFormData.thirdName || editingStaff.thirdName).trim(),
      titleName: (editFormData.titleName || editingStaff.titleName).trim(),
      specialization: (editFormData.specialization || editingStaff.specialization).trim(),
      actualSubjectTaught: (editFormData.actualSubjectTaught || editingStaff.actualSubjectTaught || editFormData.specialization || editingStaff.specialization).trim(),
      teachingQuota: Number(editFormData.teachingQuota ?? editingStaff.teachingQuota ?? 18),
      status: (editFormData.status || editingStaff.status) as StaffMember['status'],
      classesTaught: Array.isArray(editFormData.classesTaught) ? editFormData.classesTaught : editingStaff.classesTaught
    };

    const updatedList = staffList.map(s => s.id === editingStaff.id ? updatedMember : s);
    setStaffList(updatedList);
    try {
      localStorage.setItem('diyala_school_staff', JSON.stringify(updatedList));
    } catch (_: unknown) {}

    showToast(`تم حفظ تعديل بيانات الأستاذ (${updatedMember.firstName} ${updatedMember.secondName}) بنجاح ✓`);
    setEditingStaff(null);
  };

  // Confirm delete
  const handleConfirmDelete = () => {
    if (!deletingStaff || !setStaffList) return;

    const updatedList = staffList.filter(s => s.id !== deletingStaff.id);
    setStaffList(updatedList);
    try {
      localStorage.setItem('diyala_school_staff', JSON.stringify(updatedList));
    } catch (_: unknown) {}

    showToast(`تم حذف الأستاذ (${deletingStaff.firstName} ${deletingStaff.secondName}) من سجل الملاك بنجاح`);
    setDeletingStaff(null);
  };

  // Business Rule: Long leave or seconded out are "خارج الملاك"
  const onRosterStaff = useMemo(() => {
    return staffList.filter(s => s.status !== 'مجاز إجازة طويلة' && s.status !== 'منسب خارج المدرسة');
  }, [staffList]);

  const offRosterStaff = useMemo(() => {
    return staffList.filter(s => s.status === 'مجاز إجازة طويلة' || s.status === 'منسب خارج المدرسة');
  }, [staffList]);

  // Student Statistics
  const grade1Students = useMemo(() => students.filter(s => s.currentGrade.includes('الأول')), [students]);
  const grade2Students = useMemo(() => students.filter(s => s.currentGrade.includes('الثاني')), [students]);
  const grade3Students = useMemo(() => students.filter(s => s.currentGrade.includes('الثالث')), [students]);

  const totalStudents = students.length;
  const activeStudents = students.filter(s => s.status === 'مستمر').length;
  const transferredStudents = students.filter(s => s.status === 'غادر المدرسة').length;

  // Grade Sections Count
  const grade1Sections = new Set(grade1Students.map(s => s.section)).size || 2;
  const grade2Sections = new Set(grade2Students.map(s => s.section)).size || 2;
  const grade3Sections = new Set(grade3Students.map(s => s.section)).size || 1;
  const totalSections = grade1Sections + grade2Sections + grade3Sections;

  // Filtered staff list for table
  const filteredStaffList = useMemo(() => {
    return staffList.filter(stf => {
      // 1. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const fullName = [stf.firstName, stf.secondName, stf.thirdName, stf.fourthName, stf.titleName].filter(Boolean).join(' ').toLowerCase();
        const spec = (stf.specialization || '').toLowerCase();
        const actual = (stf.actualSubjectTaught || '').toLowerCase();
        const phone = (stf.phoneNumber || '').toLowerCase();
        const classes = (Array.isArray(stf.classesTaught) ? stf.classesTaught.join(' ') : '').toLowerCase();
        if (!fullName.includes(q) && !spec.includes(q) && !actual.includes(q) && !phone.includes(q) && !classes.includes(q)) {
          return false;
        }
      }

      // 2. Status Filter
      if (statusFilter === 'مستمر') {
        return stf.status === 'مستمر' || stf.status === ('مستمر في الملاك' as any) || (!stf.status);
      } else if (statusFilter === 'منسب') {
        return (stf.status && stf.status.includes('منسب'));
      } else if (statusFilter === 'مجاز') {
        return (stf.status && stf.status.includes('مجاز'));
      }

      return true;
    });
  }, [staffList, searchQuery, statusFilter]);

  // Subject Census Statistics using Smart Canonical Subject Normalization
  const subjectList = [
    'التربية الإسلامية',
    'اللغة العربية',
    'اللغة الإنكليزية',
    'الرياضيات',
    'الاجتماعيات',
    'الأحياء',
    'الكيمياء',
    'الفيزياء',
    'الحاسوب',
    'النشاط البدني',
    'التربية الفنية',
    'التربية الأخلاقية'
  ];

  const subjectCensus = useMemo(() => {
    return subjectList.map(subj => {
      const canonicalTarget = canonicalSubject(subj);
      const totalTech = onRosterStaff.filter(s => {
        const specCanon = canonicalSubject(s.specialization);
        const actCanon = s.actualSubjectTaught ? canonicalSubject(s.actualSubjectTaught) : specCanon;
        return specCanon === canonicalTarget || actCanon === canonicalTarget;
      }).length;
      
      const required = 2;
      const surplus = totalTech > required ? totalTech - required : 0;
      const vacancy = totalTech < required ? required - totalTech : 0;

      return {
        subject: subj,
        shortSubject: shortenSubject(subj),
        teachersCount: totalTech,
        surplus,
        vacancy
      };
    });
  }, [onRosterStaff]);

  // Recharts Data Structures
  const studentChartData = [
    { name: 'الأول متوسط', studentsCount: grade1Students.length, sectionsCount: grade1Sections },
    { name: 'الثاني متوسط', studentsCount: grade2Students.length, sectionsCount: grade2Sections },
    { name: 'الثالث متوسط', studentsCount: grade3Students.length, sectionsCount: grade3Sections },
  ];

  const staffStatusData = [
    { name: 'مستمر في الملاك', value: onRosterStaff.length, color: '#10b981' },
    { name: 'مجاز / منسب خارج', value: offRosterStaff.length, color: '#f59e0b' },
  ];

  return (
    <div className="w-full px-2 sm:px-3 py-3 space-y-3.5 print:p-0">
      
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-4 py-2 rounded-xl shadow-2xl border border-slate-700 text-xs font-bold animate-bounce flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Title & Banner - Compact */}
      <div className="bg-[var(--theme-card)] p-3 rounded-xl border border-[var(--theme-card-border)] shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3 print:hidden">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-bold mb-1">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>لوحة الإحصاءات الرسمية والملاك المدرسي</span>
          </div>
          <h2 className="text-lg md:text-xl font-black text-[var(--theme-text-main)]">
            السجل المضغوط للملاك وتوزيع الحصص المدرسية
          </h2>
          <p className="text-[11px] text-[var(--theme-text-muted)]">
            عرض مضغوط وموجز بصفحة واحدة دون تمرير أفقي، مع إمكانية التوسعة والتعديل والحذف الفوري
          </p>
        </div>

        {/* Totals Pill Badges */}
        <div className="flex items-center gap-2 bg-white p-2 rounded-xl border border-slate-300 shadow-xs">
          <div className="text-center px-2.5 border-l border-slate-200">
            <span className="text-lg font-black text-blue-700 block font-mono leading-none">{totalStudents}</span>
            <span className="text-[10px] text-slate-700 font-extrabold">الطلاب</span>
          </div>
          <div className="text-center px-2.5 border-l border-slate-200">
            <span className="text-lg font-black text-indigo-700 block font-mono leading-none">{totalSections}</span>
            <span className="text-[10px] text-slate-700 font-extrabold">الشعب</span>
          </div>
          <div className="text-center px-2.5">
            <span className="text-lg font-black text-emerald-700 block font-mono leading-none">{onRosterStaff.length}</span>
            <span className="text-[10px] text-slate-700 font-extrabold">الملاك الفعلي</span>
          </div>
        </div>
      </div>

      {/* Top Stat Cards Grid - Slim */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 print:hidden">
        <div className="p-2.5 rounded-xl bg-white border border-blue-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10.5px] text-slate-600 font-bold block">إجمالي الطلاب</span>
            <span className="text-lg font-black text-blue-800 block font-mono">{totalStudents} طالب</span>
            <span className="text-[9.5px] text-emerald-700 font-semibold">مستمر: {activeStudents} | غادر: {transferredStudents}</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
            <GraduationCap className="w-4 h-4" />
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-white border border-indigo-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10.5px] text-slate-600 font-bold block">إجمالي الشعب</span>
            <span className="text-lg font-black text-indigo-800 block font-mono">{totalSections} شعبة</span>
            <span className="text-[9.5px] text-indigo-700 font-semibold">الأول: {grade1Sections} | الثاني: {grade2Sections} | الثالث: {grade3Sections}</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-white border border-emerald-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10.5px] text-slate-600 font-bold block">الكادر بالملاك</span>
            <span className="text-lg font-black text-emerald-800 block font-mono">{onRosterStaff.length} مدرس</span>
            <span className="text-[9.5px] text-slate-600 font-semibold">قوة تدريسية فعلية</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-white border border-amber-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10.5px] text-slate-600 font-bold block">المجازين / المنسبين</span>
            <span className="text-lg font-black text-amber-800 block font-mono">{offRosterStaff.length} منتسب</span>
            <span className="text-[9.5px] text-rose-700 font-semibold">خارج حساب الملاك</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Section 1: Staff Roster Table (استمارة الملاك المضغوطة بصفحة واحدة دون تمرير) */}
      <div className="bg-[var(--theme-card)] rounded-xl border border-[var(--theme-card-border)] shadow-xs overflow-hidden p-3 space-y-2.5">
        
        {/* Table Toolbar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="بحث باسم الأستاذ، المادة، أو الشعبة..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-2 pr-8 py-1 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Status Filter */}
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 text-[11px] font-bold">
              {(['الكل', 'مستمر', 'منسب', 'مجاز'] as const).map(tab => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                    statusFilter === tab
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-600">
              العدد المعروض: <strong className="text-slate-900 font-mono">{filteredStaffList.length}</strong> من أصل <strong className="text-slate-900 font-mono">{staffList.length}</strong>
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-2xs cursor-pointer"
              title="طباعة السجل في صفحة A4 مضغوطة"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span>طباعة A4</span>
            </button>
          </div>
        </div>

        {/* Compressed Staff Table - Fits 100% width on one page */}
        <div className="border border-slate-300 rounded-lg overflow-hidden bg-white shadow-2xs">
          <table className="w-full text-center border-collapse text-xs table-fixed">
            <thead>
              <tr className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white font-black border-b border-indigo-400 text-xs select-none">
                <th className="py-1.5 px-1 border-r border-slate-700 w-8">ت</th>
                <th className="py-1.5 px-2 border-r border-slate-700 text-right w-[24%]">الاسم واللقب</th>
                <th className="py-1.5 px-1 border-r border-slate-700 text-center w-[12%]">الاختصاص</th>
                <th className="py-1.5 px-1 border-r border-slate-700 text-center w-[12%]">المادة التي يدرسها</th>
                <th className="py-1.5 px-1 border-r border-slate-700 text-center w-[22%]">الصفوف والشعب</th>
                <th className="py-1.5 px-1 border-r border-slate-700 text-center w-[8%]">النصاب</th>
                <th className="py-1.5 px-1 border-r border-slate-700 text-center w-[11%]">حالة الملاك</th>
                <th className="py-1.5 px-1 text-center w-[10%] print:hidden">إجراءات</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {filteredStaffList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs font-bold">
                    لم يتم العثور على أي تدريسي يطابق معايير البحث
                  </td>
                </tr>
              ) : (
                filteredStaffList.map((stf, idx) => {
                  const isOffRoster = stf.status === 'مجاز إجازة طويلة' || stf.status === 'منسب خارج المدرسة';
                  const fullName = [stf.firstName, stf.secondName, stf.thirdName, stf.fourthName, stf.titleName].filter(Boolean).join(' ');
                  const isExpanded = expandedStaffId === stf.id;
                  const shortSpec = shortenSubject(stf.specialization);
                  const shortActual = shortenSubject(stf.actualSubjectTaught || stf.specialization);
                  const classesList = Array.isArray(stf.classesTaught) ? stf.classesTaught : [];

                  return (
                    <React.Fragment key={stf.id}>
                      <tr 
                        className={`transition-colors text-xs ${
                          isExpanded 
                            ? 'bg-indigo-50/70 border-b-0' 
                            : isOffRoster 
                            ? 'bg-amber-50/40 hover:bg-amber-100/50 text-slate-600' 
                            : 'hover:bg-sky-50/70 bg-white'
                        }`}
                      >
                        {/* 1. Seq */}
                        <td className="py-1 px-1 font-mono font-bold border-r border-slate-200 text-slate-600 text-center">
                          {idx + 1}
                        </td>

                        {/* 2. Name & Title */}
                        <td className="py-1 px-2 font-black border-r border-slate-200 text-right text-slate-900 truncate">
                          <div 
                            className="font-black text-slate-900 text-xs truncate cursor-pointer hover:text-indigo-700 flex items-center gap-1"
                            onClick={() => toggleExpand(stf.id)}
                            title={`انقر للتوسعة: أ. ${fullName}`}
                          >
                            <span>أ. {fullName}</span>
                          </div>
                        </td>

                        {/* 3. Specialization (Abbreviated) */}
                        <td className="py-1 px-1 border-r border-slate-200 text-center truncate">
                          <span 
                            className="font-bold text-slate-800 text-[11px] px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 inline-block max-w-full truncate"
                            title={`الاختصاص الكامل: ${stf.specialization || 'عام'}`}
                          >
                            {shortSpec}
                          </span>
                        </td>

                        {/* 4. Subject Taught (Abbreviated) */}
                        <td className="py-1 px-1 border-r border-slate-200 text-center truncate">
                          <span 
                            className={`font-black text-[11.5px] px-2 py-0.5 rounded border inline-block max-w-full truncate ${
                              shortActual === 'E' 
                                ? 'bg-indigo-50 text-indigo-900 border-indigo-300 font-mono text-xs' 
                                : shortActual === 'عربي'
                                ? 'bg-amber-50 text-amber-950 border-amber-300'
                                : shortActual === 'اسلامية'
                                ? 'bg-emerald-50 text-emerald-950 border-emerald-300'
                                : shortActual === 'اخلاقية'
                                ? 'bg-teal-50 text-teal-950 border-teal-300'
                                : 'bg-sky-50 text-sky-950 border-sky-200'
                            }`}
                            title={`المادة التي يدرسها فعلياً: ${stf.actualSubjectTaught || stf.specialization || 'عام'}`}
                          >
                            {shortActual}
                          </span>
                        </td>

                        {/* 5. Classes & Sections Taught (Compact) */}
                        <td className="py-1 px-1 border-r border-slate-200 text-center">
                          <div className="flex flex-wrap items-center justify-center gap-0.5 max-w-full">
                            {classesList.length > 0 ? (
                              classesList.map((cls, cIdx) => (
                                <span
                                  key={cIdx}
                                  className="px-1 py-0.2 rounded text-[10px] font-bold bg-indigo-50 text-indigo-950 border border-indigo-200 font-mono"
                                  title={cls}
                                >
                                  {shortenClassSection(cls)}
                                </span>
                              ))
                            ) : stf.teachingQuota === 0 ? (
                              <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.2 rounded border border-purple-200">
                                مفرغ إدارياً
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">لم تسند</span>
                            )}
                          </div>
                        </td>

                        {/* 6. Quota (الحصص) */}
                        <td className="py-1 px-1 border-r border-slate-200 text-center">
                          <span className="font-mono font-black text-emerald-900 bg-emerald-50 border border-emerald-300 px-1.5 py-0.2 rounded text-[11px]">
                            {stf.teachingQuota ?? 18} ح
                          </span>
                        </td>

                        {/* 7. Status (حالة الملاك) */}
                        <td className="py-1 px-1 border-r border-slate-200 text-center whitespace-nowrap">
                          <span className={`px-1.5 py-0.2 rounded-full font-bold text-[10px] border inline-block ${
                            stf.status === 'مجاز إجازة طويلة'
                              ? 'bg-amber-100 text-amber-900 border-amber-300'
                              : stf.status === 'منسب إلى المدرسة'
                              ? 'bg-sky-100 text-sky-900 border-sky-300'
                              : stf.status === 'منسب خارج المدرسة'
                              ? 'bg-purple-100 text-purple-900 border-purple-300'
                              : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          }`}>
                            {stf.status === 'مجاز إجازة طويلة' ? 'مجاز' : stf.status === 'منسب إلى المدرسة' ? 'منسب للمدرسة' : stf.status === 'منسب خارج المدرسة' ? 'منسب خارجها' : 'مستمر'}
                          </span>
                        </td>

                        {/* 8. Actions (توسعة / تعديل / حذف) */}
                        <td className="py-1 px-1 text-center whitespace-nowrap print:hidden">
                          <div className="inline-flex items-center gap-0.5 justify-center">
                            {/* Expand / Details */}
                            <button
                              type="button"
                              onClick={() => toggleExpand(stf.id)}
                              className={`p-1 rounded transition-colors cursor-pointer ${
                                isExpanded 
                                  ? 'bg-indigo-600 text-white' 
                                  : 'text-slate-600 hover:bg-slate-100'
                              }`}
                              title={isExpanded ? 'طي التفاصيل الإضافية' : 'توسعة لمعرفة بقية المعلومات'}
                            >
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>

                            {/* Edit */}
                            {setStaffList && (
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(stf)}
                                className="p-1 rounded text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                title="تعديل بيانات الأستاذ"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Delete */}
                            {setStaffList && (
                              <button
                                type="button"
                                onClick={() => setDeletingStaff(stf)}
                                className="p-1 rounded text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="حذف الأستاذ من سجل الملاك"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Expanded Details Row */}
                      {isExpanded && (
                        <tr className="bg-slate-50/95 border-b-2 border-indigo-200">
                          <td colSpan={8} className="p-2.5 text-right">
                            <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
                              <div className="space-y-0.5 border-l border-slate-100 pl-2">
                                <span className="text-slate-500 font-bold block text-[10.5px]">الوظيفة والشهادة:</span>
                                <span className="font-black text-slate-800">{stf.jobTitle || 'مدرس'} — {stf.academicDegree || 'بكالوريوس'}</span>
                                {stf.functionalTitle && (
                                  <span className="text-[10px] text-purple-700 block">العنوان الوظيفي: {stf.functionalTitle}</span>
                                )}
                              </div>

                              <div className="space-y-0.5 border-l border-slate-100 pl-2">
                                <span className="text-slate-500 font-bold block text-[10.5px]">رقم الهاتف والاتصال:</span>
                                <span className="font-mono font-bold text-slate-800 block">{stf.phoneNumber || '—'}</span>
                                {stf.nationalCardNumber && (
                                  <span className="text-[10px] text-slate-500 font-mono block">هوية: {stf.nationalCardNumber}</span>
                                )}
                              </div>

                              <div className="space-y-0.5 border-l border-slate-100 pl-2">
                                <span className="text-slate-500 font-bold block text-[10.5px]">الخدمة والمباشرة:</span>
                                <span className="font-bold text-slate-800 block">
                                  {stf.firstDirectYear ? `مباشرة أولى: ${stf.firstDirectYear}` : '—'}
                                  {stf.yearsOfService ? ` (${stf.yearsOfService} سنة)` : ''}
                                </span>
                                {stf.schoolDirectYear && (
                                  <span className="text-[10px] text-slate-500 block">مباشرة بالمدرسة: {stf.schoolDirectYear}</span>
                                )}
                              </div>

                              <div className="space-y-1 flex flex-col justify-between">
                                <div>
                                  <span className="text-slate-500 font-bold block text-[10.5px]">العنوان والملاحظات:</span>
                                  <span className="font-medium text-slate-800 text-[11px] block">
                                    {stf.residenceDistrict || '—'} {stf.nearestLandmark ? `(${stf.nearestLandmark})` : ''}
                                  </span>
                                  {stf.leaveType && (
                                    <span className="text-[10px] text-amber-700 font-bold block">إجازة: {stf.leaveType}</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 pt-1">
                                  {setStaffList && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEdit(stf)}
                                      className="px-2 py-0.5 text-[10.5px] rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold flex items-center gap-1 cursor-pointer border border-blue-200"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                      <span>تعديل السجل</span>
                                    </button>
                                  )}
                                  {setStaffList && (
                                    <button
                                      type="button"
                                      onClick={() => setDeletingStaff(stf)}
                                      className="px-2 py-0.5 text-[10.5px] rounded bg-rose-50 text-rose-700 hover:bg-rose-100 font-bold flex items-center gap-1 cursor-pointer border border-rose-200"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>حذف الأستاذ</span>
                                    </button>
                                  )}
                                </div>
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
          </table>
        </div>
      </div>

      {/* Edit Staff Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto border border-slate-300 p-4 space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-black text-slate-900">
                  تعديل بيانات الأستاذ: أ. {[editingStaff.firstName, editingStaff.secondName].filter(Boolean).join(' ')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              {/* Names Grid */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">الاسم الأول:</label>
                  <input
                    type="text"
                    value={editFormData.firstName || ''}
                    onChange={e => setEditFormData({ ...editFormData, firstName: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">اسم الأب (الثاني):</label>
                  <input
                    type="text"
                    value={editFormData.secondName || ''}
                    onChange={e => setEditFormData({ ...editFormData, secondName: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">اسم الجد (الثالث):</label>
                  <input
                    type="text"
                    value={editFormData.thirdName || ''}
                    onChange={e => setEditFormData({ ...editFormData, thirdName: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">اللقب / العشيرة:</label>
                  <input
                    type="text"
                    value={editFormData.titleName || ''}
                    onChange={e => setEditFormData({ ...editFormData, titleName: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Specialization & Subject */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">الاختصاص الرسمي:</label>
                  <input
                    type="text"
                    value={editFormData.specialization || ''}
                    onChange={e => setEditFormData({ ...editFormData, specialization: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">المادة التي يدرسها فعلياً:</label>
                  <select
                    value={editFormData.actualSubjectTaught || editFormData.specialization || 'اللغة العربية'}
                    onChange={e => setEditFormData({ ...editFormData, actualSubjectTaught: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {STANDARD_APPROVED_SUBJECTS.map(subj => (
                      <option key={subj} value={subj}>{subj}</option>
                    ))}
                    <option value="مفرغ إدارياً / إدارة">مفرغ إدارياً / إدارة</option>
                  </select>
                </div>
              </div>

              {/* Quota & Status */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">النصاب الأسبوعي (الحصص):</label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={editFormData.teachingQuota ?? 18}
                    onChange={e => setEditFormData({ ...editFormData, teachingQuota: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">حالة الملاك:</label>
                  <select
                    value={editFormData.status || 'مستمر في الملاك'}
                    onChange={e => setEditFormData({ ...editFormData, status: e.target.value as StaffMember['status'] })}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="مستمر في الملاك">مستمر في الملاك</option>
                    <option value="مجاز إجازة طويلة">مجاز إجازة طويلة</option>
                    <option value="منسب إلى المدرسة">منسب إلى المدرسة</option>
                    <option value="منسب خارج المدرسة">منسب خارج المدرسة</option>
                  </select>
                </div>
              </div>

              {/* Classes Taught */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                  الصفوف والشعب المسندة (مفصولة بفواصل):
                </label>
                <input
                  type="text"
                  placeholder="مثال: الأول أ، الأول ب، الثاني أ"
                  value={Array.isArray(editFormData.classesTaught) ? editFormData.classesTaught.join('، ') : ''}
                  onChange={e => {
                    const parts = e.target.value.split(/[،,]/).map(s => s.trim()).filter(Boolean);
                    setEditFormData({ ...editFormData, classesTaught: parts });
                  }}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              {/* Phone & Job Title */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">رقم الهاتف:</label>
                  <input
                    type="text"
                    value={editFormData.phoneNumber || ''}
                    onChange={e => setEditFormData({ ...editFormData, phoneNumber: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">الوظيفة / اللقب:</label>
                  <input
                    type="text"
                    value={editFormData.jobTitle || 'مدرس'}
                    onChange={e => setEditFormData({ ...editFormData, jobTitle: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ التعديلات</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Staff Confirmation Modal */}
      {deletingStaff && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full border border-slate-300 p-4 space-y-3 text-center">
            <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>

            <h3 className="text-sm font-black text-slate-900">
              تأكيد حذف الأستاذ من سجل الملاك
            </h3>

            <p className="text-xs text-slate-600 leading-relaxed">
              هل أنت متأكد من رغبتك في حذف الأستاذ{' '}
              <strong className="text-rose-700">
                أ. {[deletingStaff.firstName, deletingStaff.secondName, deletingStaff.thirdName].filter(Boolean).join(' ')}
              </strong>{' '}
              من الملاك؟
              <br />
              <span className="text-[10.5px] text-slate-400 block mt-1">
                (يمكنك إعادة إضافته لاحقاً في أي وقت دون التأثير على درجات الطلاب في السحابة)
              </span>
            </p>

            <div className="flex items-center justify-center gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setDeletingStaff(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-bold text-xs"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-sm flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>تأكيد الحذف نهائياً</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Section 2: Subject Census Stats (الشواغر والفائض) */}
      <div className="bg-[var(--theme-card)] rounded-xl border border-[var(--theme-card-border)] p-3 shadow-xs space-y-2.5 print:hidden">
        <h3 className="text-sm font-bold text-[var(--theme-text-main)] border-b pb-1.5">
          إحصاء أسماء المواد وعدد المدرسين والمدرسات والشواغر والفائض
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
          {subjectCensus.map((item) => (
            <div key={item.subject} className="p-2.5 rounded-lg bg-white border border-sky-200 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-slate-100 pb-1 mb-1">
                <span className="font-black text-xs text-slate-900" title={item.subject}>
                  {item.shortSubject}
                </span>
                <span className="bg-sky-100 text-sky-950 px-1.5 py-0.2 rounded-md font-bold text-[10px]">
                  {item.teachersCount} مدرس
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1 mt-0.5">
                <div className="p-1 rounded bg-emerald-50 text-emerald-950 border border-emerald-200 text-center">
                  <span className="block text-[9px] font-bold">فائض</span>
                  <span className="text-xs font-black">{item.surplus}</span>
                </div>

                <div className="p-1 rounded bg-rose-50 text-rose-950 border border-rose-200 text-center">
                  <span className="block text-[9px] font-bold">شاغر</span>
                  <span className="text-xs font-black">{item.vacancy}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Visual Analytics with Recharts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 print:hidden">
        
        {/* Student Density Chart */}
        <div className="bg-[var(--theme-card)] rounded-xl border border-[var(--theme-card-border)] p-3 shadow-xs space-y-2">
          <h4 className="text-xs font-bold text-[var(--theme-text-main)]">توزيع أعداد الطلاب والشعب بين المراحل الدراسية</h4>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={studentChartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="studentsCount" fill="#2563eb" name="عدد الطلاب" radius={[4, 4, 0, 0]} />
                <Bar dataKey="sectionsCount" fill="#059669" name="عدد الشعب" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Staff Roster Pie Chart */}
        <div className="bg-[var(--theme-card)] rounded-xl border border-[var(--theme-card-border)] p-3 shadow-xs space-y-2">
          <h4 className="text-xs font-bold text-[var(--theme-text-main)]">نسبة الملاك الفعلي مقابل الخارج الملاك</h4>
          <div className="h-48 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={staffStatusData}
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={65}
                  paddingAngle={5}
                  dataKey="value"
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {staffStatusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

    </div>
  );
};
