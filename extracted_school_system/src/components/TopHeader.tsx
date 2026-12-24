import React, { useState, useEffect } from 'react';
import { APP_EDITION_LABEL } from '../constants/version';
import { AppConfig, ActiveView, DayScheduleMap } from '../types';
import { bellAudio } from '../utils/audio';
import { computeActiveTimelineState } from '../utils/timingHelper';
import { AppLogo } from './AppLogo';
import { 
  Menu,
  Home,
  X,
  Building2, 
  UserCheck, 
  Clock, 
  BellRing, 
  Lock, 
  Grid, 
  Palette, 
  Type,
  CalendarDays,
  GraduationCap,
  UserMinus,
  Users,
  BarChart3,
  Printer,
  Settings,
  ChevronLeft,
  Sparkles,
  Laptop,
  Mic,
  Smartphone,
  Square,
  Cloud,
  ClipboardList,
  QrCode,
  Copy,
  Check,
  Key,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import { QrCodeSvg } from './QrCodeSvg';
import { getSupabaseUrl, getSupabaseKey } from '../utils/supabaseClient';
import { LicenseModal } from './LicenseModal';
import { AndroidAppModal } from './AndroidAppModal';
import { IntegrationGuideModal } from './IntegrationGuideModal';
import { isDesktopActivated, parseDirectoratePoolFromKey } from '../utils/licenseService';
import { DesktopRoleSession } from '../utils/desktopRoleSession';
import { fetchCloudDirectorateStaffing } from '../utils/directorateCloudSync';

interface TopHeaderProps {
  config: AppConfig;
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  scheduleMap: DayScheduleMap;
  onOpenPasscode: () => void;
  onOpenVoiceModal?: () => void;
  studentsCount?: number;
  staffCount?: number;
  iconShape?: 'squircle' | 'round';
  setIconShape?: (shape: 'squircle' | 'round') => void;
  isAutoSyncEnabled?: boolean;
  onToggleAutoSync?: () => void;
  supervisorPortalMode?: 'primary' | 'secondary';
  setSupervisorPortalMode?: (mode: 'primary' | 'secondary') => void;
  roleSession?: DesktopRoleSession | null;
  onSwitchRole?: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  config,
  activeView,
  setActiveView,
  scheduleMap,
  onOpenPasscode,
  onOpenVoiceModal,
  studentsCount = 5,
  staffCount = 6,
  iconShape = 'squircle',
  setIconShape,
  isAutoSyncEnabled = true,
  onToggleAutoSync,
  supervisorPortalMode = 'secondary',
  setSupervisorPortalMode,
  roleSession,
  onSwitchRole
}) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showPairingModal, setShowPairingModal] = useState(false);
  const [showLicenseModal, setShowLicenseModal] = useState(false);
  const [isActivated, setIsActivated] = useState(() => isDesktopActivated());
  const [showAndroidModal, setShowAndroidModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showSupervisorModal, setShowSupervisorModal] = useState(false);
  const [supervisorPin, setSupervisorPin] = useState('');
  const [supervisorPinError, setSupervisorPinError] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [pairingTab, setPairingTab] = useState<'teacher' | 'student' | 'principal'>('teacher');
  const [now, setNow] = useState<Date>(new Date());
  const [activeLessonInfo, setActiveLessonInfo] = useState<{
    lessonName: string;
    remainingSeconds: number;
    status: 'in_lesson' | 'in_break' | 'before_school' | 'after_school';
    isWarning: boolean;
  }>({
    lessonName: 'خارج أوقات الدوام',
    remainingSeconds: 0,
    status: 'after_school',
    isWarning: false
  });

  // Live Clock update
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Compute active lesson timing based on current system time (matching Settings custom durations)
  useEffect(() => {
    const state = computeActiveTimelineState(config, now);

    if (config.enableBellSound) {
      if (state.remainingSeconds === 60) {
        bellAudio.playWarningChime();
      } else if (state.remainingSeconds === 1) {
        bellAudio.playTone(config.bellTone || 'classic_brass');
      }
    }

    setActiveLessonInfo({
      lessonName: state.currentTitle,
      remainingSeconds: state.remainingSeconds,
      status: state.status,
      isWarning: state.isWarning
    });
  }, [now, config]);

  const formatRemaining = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const daysArabic = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const dayName = daysArabic[now.getDay()];

  // Navigation Items for Sidebar
  const navMenuItems = [
    { id: 'launcher' as ActiveView, label: 'الشاشة الرئيسية (Home)', icon: Home, color: 'bg-amber-500' },
    { id: 'schedule' as ActiveView, label: '1. جدول الحصص والتوقيتات', icon: CalendarDays, color: 'bg-blue-600' },
    { id: 'students' as ActiveView, label: '2. الطلاب المستمرون والشعب', icon: GraduationCap, color: 'bg-emerald-600' },
    { id: 'student_codes' as ActiveView, label: '2.1 أكواد وباركود الطلبة (QR)', icon: ShieldCheck, color: 'bg-sky-600' },
    { id: 'student_grades' as ActiveView, label: '3. سجل الدرجات والتقييمات', icon: ClipboardList, color: 'bg-orange-600' },
    { id: 'attendance' as ActiveView, label: '4. سجل ومتابعة الغيابات', icon: UserCheck, color: 'bg-rose-600' },
    { id: 'staff' as ActiveView, label: '5. سجل وتوزيع الكادر', icon: Users, color: 'bg-purple-600' },
    { id: 'stats' as ActiveView, label: '6. الإحصاء والملاك الرسمي', icon: BarChart3, color: 'bg-amber-600' },
    { id: 'former_students' as ActiveView, label: '7. أرشيف الطلاب السابقين', icon: UserMinus, color: 'bg-rose-600' },
    { id: 'print' as ActiveView, label: '8. مركز الطباعة والوثائق الرسمية', icon: Printer, color: 'bg-cyan-600' },
    { id: 'alarm' as ActiveView, label: '9. المنبه والجرس الذكي', icon: BellRing, color: 'bg-yellow-600' },
    { id: 'themes' as ActiveView, label: '10. الثيمات والمظهر العام', icon: Palette, color: 'bg-pink-600' },
    { id: 'settings' as ActiveView, label: '11. إعدادات المدرسة وإدارة السنة', icon: Settings, color: 'bg-slate-700' },
    { id: 'sync_center' as ActiveView, label: '12. مركز المزامنة والربط السحابي (QR)', icon: Cloud, color: 'bg-indigo-600' },
    { id: 'directorate_portal' as ActiveView, label: '13. بوابة الإشراف وإدارة المدارس (PIN)', icon: ShieldCheck, color: 'bg-slate-900' },
  ];

  const handleNavClick = (view: ActiveView) => {
    if (view === 'directorate_portal') {
      setIsSidebarOpen(false);
      if (roleSession?.role === 'supervisor') {
        setActiveView('directorate_portal');
        return;
      }
      setShowSupervisorModal(true);
      return;
    }
    setActiveView(view);
    setIsSidebarOpen(false);
  };

  const handleSubmitSupervisorPin = async () => {
    const clean = supervisorPin.trim().toUpperCase();
    const parsedPool = parseDirectoratePoolFromKey(clean);
    if (!parsedPool) {
      setSupervisorPinError(true);
      return;
    }
    try {
      const res = await fetchCloudDirectorateStaffing(clean);
      if (res.authorized && res.pool) {
        setSupervisorPortalMode?.(res.pool);
        setActiveView('directorate_portal');
        setShowSupervisorModal(false);
        setSupervisorPin('');
        setSupervisorPinError(false);
        return;
      }
    } catch {}
    setSupervisorPinError(true);
  };

  return (
    <>
      {/* Royal Purple Top Header Bar with Bounded Side Borders & Sleek Compact Frame */}
      <div className="sticky top-0 z-40 w-full px-2 sm:px-3 py-1 pointer-events-none">
        <header 
          className="theme-shell-header max-w-[1440px] mx-auto rounded-xl bg-white text-slate-900 border-2 theme-accent-border relative overflow-hidden pointer-events-auto shadow-lg transition-colors duration-300"
          style={{
            boxShadow: '0px 4px 12px 0px rgba(15, 23, 42, 0.08)'
          }}
        >
          {/* Top Ornate Pattern Background Accent Line */}
          <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-300 to-indigo-500" />
          <div className="px-3 py-1 sm:py-1.5 flex items-center justify-between gap-2.5 relative z-10">
            
            {/* Right Section: Hamburger Menu + Dedicated Home Button + School & Manager Info */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Hamburger Menu Toggle (3 lines) */}
              <button
                onClick={() => setIsSidebarOpen(true)}
                aria-label="فتح القائمة الجانبية"
                title="القائمة الجانبية للتنقل"
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-indigo-600 border border-slate-200 flex items-center justify-center shrink-0 shadow-xs cursor-pointer transition-all active:scale-95"
              >
                <Menu className="w-4 h-4" />
              </button>

              {/* Dedicated Home Icon Button - Always Visible on All Pages */}
              <button
                onClick={() => setActiveView('launcher')}
                aria-label="الذهاب إلى الشاشة الرئيسية (Home)"
                title="الذهاب إلى الشاشة الرئيسية (Home)"
                className={`p-1.5 px-2.5 rounded-lg flex items-center gap-1.5 font-black text-xs shrink-0 shadow-xs cursor-pointer transition-all active:scale-95 border ${
                  activeView === 'launcher' 
                    ? 'bg-indigo-600 text-white border-indigo-500 font-black shadow-indigo-500/20'
                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-600 border-indigo-200 hover:text-indigo-800'
                }`}
              >
                <Home className="w-3.5 h-3.5 text-indigo-600" />
                <span className="hidden xs:inline font-bold">الرئيسية</span>
              </button>

              {/* School Name & Manager Info */}
              <div className="header-school-identity flex flex-col text-right leading-tight">
                <span className="font-black text-xs md:text-sm text-indigo-900 drop-shadow-xs">
                  {config.schoolName}
                </span>
                <span className="text-[10px] font-bold text-slate-500">
                  إشراف المدير: <span className="text-slate-900 font-black">{config.managerName}</span>
                </span>
              </div>
            </div>

            {/* Center Section: App Brand (The Principal Logo & Version) - Unbordered standalone brand */}
            <div 
              onClick={() => setActiveView('launcher')}
              className="header-brand cursor-pointer hover:opacity-85 transition-opacity flex items-center shrink-0 mx-2 z-30 select-none"
            >
              <AppLogo size="md" showText={true} />
            </div>

            {/* Left Section: Live Date & Time Widget */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
              <div className="header-clock hidden sm:flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg text-xs font-black text-slate-700 shadow-xs shrink-0 whitespace-nowrap">
                <Clock className="w-3.5 h-3.5 text-indigo-600 animate-pulse shrink-0" />
                <span className="hidden 2xl:inline">{dayName}، {now.toLocaleDateString('ar-IQ', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                <span className="hidden 2xl:inline text-slate-300">|</span>
                <span className="font-mono dir-ltr text-slate-900 text-xs font-black">{now.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
              </div>
              <div className={`header-lesson-status hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10px] font-black shrink-0 whitespace-nowrap ${activeLessonInfo.isWarning ? 'header-lesson-warning' : ''}`}>
                <BellRing className="w-3 h-3 shrink-0" />
                <span className="truncate max-w-[90px]">{activeLessonInfo.lessonName}</span>
                <span className="font-mono dir-ltr shrink-0">{formatRemaining(activeLessonInfo.remainingSeconds)}</span>
              </div>

              {/* Quick Mobile Pairing Button with Generated Code Display */}
              <button
                onClick={() => setShowPairingModal(true)}
                title={`رمز الاقتران المولد: ${config.pairingCode || 'غير محدد'} - انقر لعرض الباركود QR`}
                className="px-2 py-1 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-xs transition-all border border-emerald-400/50 shrink-0 cursor-pointer shadow-xs flex items-center gap-1 active:scale-95"
              >
                <QrCode className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="hidden md:inline text-[11px]">كود:</span>
                <span className="font-mono bg-emerald-950/60 px-1.5 py-0.5 rounded text-amber-300 font-black tracking-wider text-[10.5px] border border-amber-400/30 shrink-0">
                  {config.pairingCode || '---'}
                </span>
              </button>

              {/* Quick AI Assistant Access Button */}
              <button
                onClick={onOpenVoiceModal}
                title="مساعد الذكاء الاصطناعي (AI Assistant)"
                className="p-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 transition-all border border-amber-300 shrink-0 cursor-pointer shadow-sm animate-pulse"
              >
                <Sparkles className="w-4 h-4" />
              </button>

              {/* Android App Button */}
              <button
                onClick={() => setShowAndroidModal(true)}
                title="تحميل ومشاركة تطبيق أندرويد للكادر والطلبة"
                className="p-1 px-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition-colors border border-emerald-300 shrink-0 cursor-pointer flex items-center gap-1 font-black text-xs shadow-xs"
              >
                <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden xl:inline text-[11px]">أندرويد</span>
              </button>

              {/* License Status / Activation Trigger */}
              <button
                onClick={() => setShowLicenseModal(true)}
                title={isActivated ? "ترخيص الربط السحابي مفعل 💎" : "تفعيل ترخيص الربط السحابي ⚡"}
                className={`px-2.5 py-1 rounded-lg border font-black text-xs transition-all shrink-0 cursor-pointer shadow-xs flex items-center gap-1 ${
                  isActivated
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 hover:bg-amber-500/25'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500 animate-pulse'
                }`}
              >
                <Key className="w-3.5 h-3.5" />
                <span className="hidden lg:inline text-[11px]">{isActivated ? 'السحابة مفعلة 💎' : 'تفعيل السحابة ⚡'}</span>
              </button>

          {/* Auto-Sync Toggle Button */}
          {onToggleAutoSync && (
            <button
              onClick={onToggleAutoSync}
              title={isAutoSyncEnabled ? "المزامنة والتحديث اللحظي: نشط 🟢 (انقر لإيقاف المزامنة اللحظية)" : "المزامنة والتحديث اللحظي: متوقف 🔴 (انقر لتفعيل المزامنة اللحظية)"}
              className={`px-2.5 py-1 rounded-lg border font-black text-xs transition-all shrink-0 cursor-pointer flex items-center gap-1 shadow-xs active:scale-95 ${
                isAutoSyncEnabled
                  ? 'bg-emerald-50 border-emerald-400/60 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-rose-50 border-rose-400/60 text-rose-800 hover:bg-rose-100'
              }`}
            >
              <RefreshCw className={`w-3 h-3 ${isAutoSyncEnabled ? 'text-emerald-600' : 'text-rose-500'}`} />
              <span className={`w-1.5 h-1.5 rounded-full ${isAutoSyncEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span className="hidden sm:inline text-[11px]">{isAutoSyncEnabled ? 'لحظية: نشطة' : 'لحظية: متوقفة'}</span>
            </button>
          )}

              {/* Switch Role / Sign Out Gateway Button */}
              {onSwitchRole && (
                <button
                  onClick={onSwitchRole}
                  title="تبديل الدور (الإدارة • المشرف • الأستاذ)"
                  className="p-1 px-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 transition-all border border-blue-200 shrink-0 cursor-pointer shadow-2xs flex items-center gap-1"
                >
                  <Lock className="w-3.5 h-3.5 text-blue-700" />
                  <span className="hidden lg:inline text-[11px] font-black">
                    {roleSession?.role === 'supervisor' ? 'مشرف (تبديل)' : 'تبديل الدور'}
                  </span>
                </button>
              )}

              {/* Supervisor Mode Direct Gateway Button */}
              <button
                onClick={() => setShowSupervisorModal(true)}
                title="بوابة الإشراف والتخطيط التربوي المركزي (PIN: 2026)"
                className="p-1 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 transition-all border border-slate-700 shrink-0 cursor-pointer shadow-xs flex items-center gap-1 active:scale-95"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden xl:inline text-[11px] font-black">الإشراف</span>
              </button>

              {/* Lock / Settings Trigger (hidden in Supervisor Read-Only mode) */}
              {roleSession?.role !== 'supervisor' && (
                <button
                  onClick={onOpenPasscode}
                  title="رمز الحماية والإعدادات"
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors border border-slate-200 shrink-0 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}
            </div>

          </div>
        </header>
      </div>

      {/* Quick QR & Simple Code Pairing Modal */}
      {showPairingModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md overflow-y-auto p-4 dir-rtl">
          <div className="min-h-full flex items-center justify-center py-6">
            <div className="bg-white border-4 border-indigo-600 rounded-[2.5rem] p-6 sm:p-8 max-w-md w-full shadow-2xl relative text-right flex flex-col items-center my-auto">
            <button 
              onClick={() => setShowPairingModal(false)}
              className="absolute left-6 top-6 p-2 rounded-full bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="p-3 bg-emerald-100 text-emerald-800 rounded-2xl mb-4">
              <Smartphone className="w-8 h-8" />
            </div>

            <h3 className="text-xl font-black text-slate-900 mb-1">الربط السريع للتطبيقات</h3>
            <p className="text-xs text-slate-500 mb-4 text-center font-bold">
              اختر نوع الحساب لعرض الباركود والكود المخصص له:
            </p>

            {/* Triple Tabs for Teacher, Student, and Principal */}
            <div className="flex w-full bg-slate-100 p-1.5 rounded-2xl mb-4 gap-1.5">
              <button
                type="button"
                onClick={() => setPairingTab('teacher')}
                className={`flex-1 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  pairingTab === 'teacher'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>👨‍🏫 الأساتذة</span>
              </button>
              <button
                type="button"
                onClick={() => setPairingTab('student')}
                className={`flex-1 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  pairingTab === 'student'
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>🎓 الطلاب</span>
              </button>
              <button
                type="button"
                onClick={() => setPairingTab('principal')}
                className={`flex-1 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  pairingTab === 'principal'
                    ? 'bg-amber-600 text-white shadow-md'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>👑 المدير</span>
              </button>
            </div>

            {/* Giant QR Code */}
            <div className={`bg-white p-4 rounded-3xl shadow-xl border-4 mb-5 relative overflow-hidden ${
              pairingTab === 'teacher' ? 'border-indigo-400' : pairingTab === 'student' ? 'border-emerald-400' : 'border-amber-400'
            }`}>
              {isActivated ? (
                <QrCodeSvg
                  value={JSON.stringify({
                    url: getSupabaseUrl(),
                    apiKey: getSupabaseKey(),
                    schoolId: config.schoolId || localStorage.getItem('diyala_school_id') || '',
                    pairingCode: pairingTab === 'teacher' 
                      ? (config.pairingCode || '') 
                      : pairingTab === 'student' 
                        ? (config.studentPairingCode || '') 
                        : (config.principalPairingCode || ''),
                    studentPairingCode: config.studentPairingCode || '',
                    principalPairingCode: config.principalPairingCode || '',
                    schoolName: config.schoolName || 'المدرسة الذكية',
                    role: pairingTab
                  })}
                  size={180}
                />
              ) : (
                <div className="w-[180px] h-[180px] flex flex-col items-center justify-center text-center p-3 bg-slate-900/95 rounded-2xl text-white">
                  <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center border border-amber-500/40 mb-2">
                    <Lock className="w-5 h-5 text-amber-400" />
                  </div>
                  <span className="text-xs font-black text-amber-300 mb-1">الباركود مقفل</span>
                  <p className="text-[9px] text-slate-300 font-bold leading-tight mb-2.5">
                    يتطلب تفعيل ترخيص الربط السحابي
                  </p>
                  <button
                    onClick={() => { setShowPairingModal(false); setShowLicenseModal(true); }}
                    className="px-3 py-1 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-slate-950 rounded-lg text-[10px] font-black shadow transition-all cursor-pointer active:scale-95"
                  >
                    تفعيل الآن ⚡
                  </button>
                </div>
              )}
            </div>

            {/* Simple Pairing Code */}
            <div className="w-full bg-slate-50 border-2 border-dashed border-indigo-300 rounded-2xl p-4 flex items-center justify-between mb-4">
              <div>
                <span className="text-[10px] font-black text-slate-400 block uppercase">
                  {pairingTab === 'teacher' 
                    ? 'كود ربط الأساتذة والمشرفين:' 
                    : pairingTab === 'student' 
                      ? 'كود ربط الطلاب وأولياء الأمور:' 
                      : 'كود ربط وبوابة المدير / الإدارة:'}
                </span>

                {isActivated ? (
                  <span className={`text-2xl font-black tracking-widest ${
                    pairingTab === 'teacher' 
                      ? 'text-indigo-700' 
                      : pairingTab === 'student' 
                        ? 'text-emerald-700' 
                        : 'text-amber-700'
                  }`}>
                    {pairingTab === 'teacher' 
                      ? (config.pairingCode || 'غير محدد') 
                      : pairingTab === 'student' 
                        ? (config.studentPairingCode || 'غير محدد') 
                        : (config.principalPairingCode || 'غير محدد')}
                  </span>
                ) : (
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-2xl font-black tracking-widest text-slate-400 font-mono select-none">
                      ••••••
                    </span>
                    <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-[10px] font-black">
                      مقفل 🔒
                    </span>
                  </div>
                )}
              </div>

              {isActivated && (
                <button
                  onClick={() => {
                    const targetCode = pairingTab === 'teacher' 
                      ? (config.pairingCode || '') 
                      : pairingTab === 'student' 
                        ? (config.studentPairingCode || '') 
                        : (config.principalPairingCode || '');
                    navigator.clipboard.writeText(targetCode);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className={`p-2.5 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-all shadow-md ${
                    pairingTab === 'teacher' 
                      ? 'bg-indigo-600 hover:bg-indigo-700' 
                      : pairingTab === 'student' 
                        ? 'bg-emerald-600 hover:bg-emerald-700' 
                        : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              )}
            </div>

            <p className={`text-[11px] font-bold px-4 py-2 rounded-xl border text-center w-full mb-4 ${
              pairingTab === 'teacher' 
                ? 'text-indigo-700 bg-indigo-50 border-indigo-200' 
                : pairingTab === 'student' 
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200' 
                  : 'text-amber-800 bg-amber-50 border-amber-200'
            }`}>
              {pairingTab === 'teacher'
                ? '⚡ كود وبوابة الأساتذة: يربط سجل الدرجات التفاعلي وجداول الحصص والغيابات!'
                : pairingTab === 'student'
                  ? '🎓 كود وبوابة الطلاب: يربط جدول الدروس والواجبات اليومية ونتائج الامتحانات!'
                  : '👑 كود وبوابة المدير: يمنح الإدارة التحكم الكامل والمصادقة الإدارية الحية!'}
            </p>

            {/* Clear Close / Back Button */}
            <button
              onClick={() => setShowPairingModal(false)}
              className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm transition-all shadow-lg cursor-pointer flex items-center justify-center gap-2"
            >
              <span>إغلاق والعودة للرئيسية ✕</span>
            </button>
          </div>
          </div>
        </div>
      )}

      {/* Lifetime License Modal */}
      <LicenseModal
        isOpen={showLicenseModal}
        onClose={() => setShowLicenseModal(false)}
        onLicenseChanged={() => setIsActivated(isDesktopActivated())}
      />

      {/* Android App Download Modal */}
      <AndroidAppModal
        isOpen={showAndroidModal}
        onClose={() => setShowAndroidModal(false)}
        schoolName={config.schoolName || 'المدرسة النموذجية'}
      />

      {/* Integration Lifecycle Guide Modal */}
      <IntegrationGuideModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        onOpenLicenseModal={() => setShowLicenseModal(true)}
        onOpenAndroidModal={() => setShowAndroidModal(true)}
      />

      {/* Side Drawer Overlay (الشريط الجانبي) */}
      {isSidebarOpen && (
        <div className="fixed inset-0 z-50 flex">
          {/* Backdrop Blur */}
          <div 
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity animate-fade-in"
            onClick={() => setIsSidebarOpen(false)}
          />

          {/* Slide-out Sidebar Drawer */}
          <div className="relative w-80 max-w-[85vw] bg-white text-slate-900 shadow-2xl flex flex-col h-full border-l border-slate-200 z-10 transform transition-transform duration-300 animate-slide-in-right">
            
            {/* Sidebar Header */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AppLogo size="md" showText={true} />
              </div>
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 transition-colors"
                aria-label="إغلاق القائمة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* School Info Header in Sidebar */}
            <div className="p-4 bg-indigo-50 border-b border-indigo-100">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="overflow-hidden">
                  <h3 className="text-sm font-bold text-slate-900 truncate">{config.schoolName}</h3>
                  <p className="text-xs text-indigo-600 truncate">{config.directorateName}</p>
                </div>
              </div>
            </div>

            {/* Navigation Menu List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                صفحات وتطبيقات النظام
              </div>

              {navMenuItems
                .filter((item) => {
                  if (roleSession?.role === 'supervisor') {
                    return !['settings', 'sync_center', 'student_codes', 'directorate_portal'].includes(item.id);
                  }
                  return true;
                })
                .map((item) => {
                const IconComponent = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between p-3 rounded-xl text-right transition-all group ${
                      isActive 
                        ? 'bg-indigo-600 text-white font-bold shadow-md'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg ${isActive ? 'bg-white/20' : item.color} text-white flex items-center justify-center shrink-0 shadow-sm`}>
                        <IconComponent className="w-4 h-4" />
                      </div>
                      <span className="text-sm">{item.label}</span>
                    </div>

                    <ChevronLeft className={`w-4 h-4 text-slate-400 group-hover:text-slate-900 group-hover:-translate-x-1 transition-transform ${isActive ? 'text-white' : ''}`} />
                  </button>
                );
              })}
            </div>

            {/* Sidebar Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-500" />
                <span className="font-bold text-slate-700">إصدار المنظومة {APP_EDITION_LABEL}</span>
              </div>
              <span className="text-indigo-600 font-bold font-mono text-[10px] bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">The Principal</span>
            </div>

          </div>
        </div>
      )}

      {/* Supervisor Portal PIN Modal (Zero-Risk Protected Gateway) */}
      {showSupervisorModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-300 relative space-y-4 animate-scale-up" dir="rtl">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2 text-slate-900 font-black text-sm">
                <div className="p-2 rounded-lg bg-slate-900 text-amber-400">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">بوابة الإشراف المركزي</h3>
                  <p className="text-[11px] text-slate-500 font-bold">إدارة مجموعة المدارس والملاكات</p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowSupervisorModal(false);
                  setSupervisorPin('');
                  setSupervisorPinError(false);
                }}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed font-bold">
                أدخل مفتاح إدارة الملاك المولّد من تطبيق المفاتيح (نوع المفتاح يحدد ملاك الابتدائي أو الثانوي تلقائياً):
              </p>

              <div className="grid grid-cols-2 gap-2 text-center text-[10.5px] font-bold">
                <div className="p-2 rounded-lg border bg-amber-50/70 border-amber-200 text-amber-900">
                  <span className="block font-black text-xs">ملاك الابتدائي</span>
                  <span className="text-[10px] font-mono opacity-80">MLK-PRI-...</span>
                </div>
                <div className="p-2 rounded-lg border bg-indigo-50/70 border-indigo-200 text-indigo-900">
                  <span className="block font-black text-xs">ملاك الثانوي الموحد</span>
                  <span className="text-[10px] font-mono opacity-80">MLK-SEC-...</span>
                </div>
              </div>

              <div>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={32}
                  value={supervisorPin}
                  onChange={(e) => {
                    setSupervisorPin(e.target.value.toUpperCase());
                    setSupervisorPinError(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleSubmitSupervisorPin();
                    }
                  }}
                  placeholder="MLK-PRI-XXXX-XXXX-XX"
                  className="w-full text-center tracking-widest text-sm font-mono font-black py-2.5 px-3 rounded-xl border-2 border-slate-300 focus:border-indigo-600 focus:outline-hidden bg-slate-50 text-slate-900"
                  autoFocus
                />
                {supervisorPinError && (
                  <p className="text-rose-600 text-xs font-bold mt-1 text-center">
                    المفتاح غير معتمد. يجب استخدام مفتاح ملاك صحيح مولّد من تطبيق توليد المفاتيح (MLK-PRI أو MLK-SEC).
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setShowSupervisorModal(false);
                  setSupervisorPin('');
                  setSupervisorPinError(false);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSubmitSupervisorPin}
                className="px-4 py-2 rounded-xl text-xs font-black bg-slate-900 hover:bg-slate-800 text-amber-400 transition cursor-pointer shadow-md flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>دخول البوابة المحددة</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
