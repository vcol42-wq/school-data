import React, { useEffect, useState } from 'react';
import { ActiveView } from '../types';
import { 
  CalendarDays, 
  GraduationCap, 
  UserMinus,
  Users, 
  BarChart3, 
  Printer, 
  Palette, 
  BellRing, 
  Settings,
  Sparkles,
  LayoutGrid,
  Circle,
  Square,
  Mic,
  Cloud,
  ClipboardList,
  UserCheck,
  Trash2,
  KeyRound,
  Clock3,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Megaphone,
  Send,
  Clock,
  QrCode,
  ImagePlus,
  X
} from 'lucide-react';
import { DirectivesModal } from './DirectivesModal';
import { sendDirective, compressImageForDirective } from '../utils/syncService';
import { APP_EDITION_LABEL } from '../constants/version';
import { computeActiveTimelineState } from '../utils/timingHelper';
import { isDesktopActivated } from '../utils/licenseService';

interface MainLauncherProps {
  setActiveView: (view: ActiveView) => void;
  studentsCount: number;
  staffCount: number;
  onOpenVoiceModal?: () => void;
  students: any[];
  setStudents: React.Dispatch<React.SetStateAction<any[]>>;
  scheduleMap: any;
  config?: any;
  onResetData?: () => void;
}

export const MainLauncher: React.FC<MainLauncherProps> = ({
  setActiveView,
  studentsCount,
  staffCount,
  onOpenVoiceModal,
  config,
  onResetData,
  scheduleMap
}) => {
  const [iconShape, setIconShape] = useState<'squircle' | 'round'>('squircle');
  const [copiedCode, setCopiedCode] = useState(false);
  const [now, setNow] = useState(() => new Date());

  // Quick Directives state
  const [isDirectivesModalOpen, setIsDirectivesModalOpen] = useState(false);
  const [quickDirectiveTitle, setQuickDirectiveTitle] = useState('');
  const [quickDirectiveContent, setQuickDirectiveContent] = useState('');
  const [quickDirectiveRole, setQuickDirectiveRole] = useState<'all' | 'teachers' | 'students'>('all');
  const [quickDirectiveImage, setQuickDirectiveImage] = useState<{ dataUrl: string; sizeKb: number; name?: string } | null>(null);
  const [isQuickCompressing, setIsQuickCompressing] = useState(false);
  const quickImageInputRef = React.useRef<HTMLInputElement>(null);
  const [isQuickSending, setIsQuickSending] = useState(false);
  const [quickDirectiveFeedback, setQuickDirectiveFeedback] = useState<{ success: boolean; text: string } | null>(null);

  const activeSchoolId = config?.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';

  const handleQuickImageSelect = async (file?: File | Blob | null, labelName?: string) => {
    if (!file) return;
    setIsQuickCompressing(true);
    setQuickDirectiveFeedback(null);
    try {
      const compressed = await compressImageForDirective(file);
      setQuickDirectiveImage({ ...compressed, name: labelName || (file instanceof File ? file.name : 'صورة ملصوقة') });
    } catch (err: any) {
      setQuickDirectiveFeedback({ success: false, text: err?.message || 'تعذر تجهيز الصورة' });
    } finally {
      setIsQuickCompressing(false);
      if (quickImageInputRef.current) quickImageInputRef.current.value = '';
    }
  };

  const handleQuickSendDirective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickDirectiveTitle.trim() || (!quickDirectiveContent.trim() && !quickDirectiveImage)) {
      setQuickDirectiveFeedback({ success: false, text: 'يرجى كتابة موضوع التوجيه مع النص أو إرفاق صورة' });
      return;
    }
    setIsQuickSending(true);
    setQuickDirectiveFeedback(null);
    const res = await sendDirective(
      activeSchoolId,
      quickDirectiveTitle,
      quickDirectiveContent,
      quickDirectiveRole,
      quickDirectiveImage?.dataUrl || null
    );
    setIsQuickSending(false);
    if (res.success) {
      setQuickDirectiveFeedback({ success: true, text: res.message });
      setQuickDirectiveTitle('');
      setQuickDirectiveContent('');
      setQuickDirectiveImage(null);
      setTimeout(() => setQuickDirectiveFeedback(null), 4000);
    } else {
      setQuickDirectiveFeedback({ success: false, text: res.message });
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const dayNames = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const todayRows = scheduleMap?.[dayNames[now.getDay()]] || [];
  const timeline = computeActiveTimelineState(config || {}, now);
  const currentLessonSlotIdx = timeline.activeSlot?.type === 'lesson' ? (timeline.activeSlot.index - 1) : -1;
  const scheduledGaps = todayRows.filter((row: any) => currentLessonSlotIdx >= 0 && currentLessonSlotIdx < 6 && row.lessons?.[`lesson${currentLessonSlotIdx + 1}`]?.isOff).length;

  const isInActiveSlot = timeline.status === 'in_lesson' || timeline.status === 'in_break';
  const currentLessonLabel = isInActiveSlot
    ? timeline.currentTitle
    : timeline.status === 'before_school'
      ? 'قبل بداية الدوام'
      : 'انتهى الدوام';

  // Exact countdown: MM:SS during lessons/breaks, and real HH:MM until NEXT school start when outside school hours
  const currentSecOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const secondsUntilNextSchoolStart = timeline.status === 'before_school'
    ? Math.max(0, timeline.dayStartSec - currentSecOfDay)
    : Math.max(0, (24 * 3600 - currentSecOfDay) + timeline.dayStartSec);

  const remainingCaption = isInActiveSlot
    ? 'الوقت المتبقي'
    : 'لبداية الدوام القادم';

  const formatMinutes = (seconds: number) => `${String(Math.max(0, Math.floor(seconds / 60))).padStart(2, '0')}:${String(Math.max(0, Math.floor(seconds % 60))).padStart(2, '0')}`;
  const formatHoursMinutes = (seconds: number) => {
    const totalMins = Math.max(0, Math.ceil(seconds / 60));
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return hrs > 0 ? `${hrs} س و ${String(mins).padStart(2, '0')} د` : `${mins} دقيقة`;
  };
  const remainingDisplay = isInActiveSlot
    ? formatMinutes(timeline.remainingSeconds)
    : formatHoursMinutes(secondsUntilNextSchoolStart);

  const hasValidCloudPairing = Boolean(
    isDesktopActivated() &&
    config?.pairingCode &&
    config.pairingCode !== '112233' &&
    activeSchoolId &&
    activeSchoolId !== 'school_01' &&
    !activeSchoolId.startsWith('SCH-LOCAL-')
  );

  const launcherItems = [
    // 1. الجدول والحصص
    {
      id: 'schedule' as ActiveView,
      title: 'جدول الحصص والتوقيتات',
      subtitle: 'الجدول الأسبوعي وتوزيع الحصص',
      icon: CalendarDays,
      gradient: 'from-blue-600 via-indigo-600 to-blue-800',
      badge: 'الجدول 📅',
      badgeBg: 'bg-blue-100 text-blue-900 font-black'
    },
    // 1.1. مولّد الجدول الذكي والعادل
    {
      id: 'smart_schedule' as ActiveView,
      title: 'مولّد الجدول الذكي والعادل',
      subtitle: 'توزيع الحصص آلياً ومنع تضارب المعلمين',
      icon: Sparkles,
      gradient: 'from-purple-700 via-indigo-700 to-purple-900',
      badge: 'توليد ذكي 🪄',
      badgeBg: 'bg-purple-100 text-purple-950 font-black'
    },
    // 2. الشعب والطلاب المستمرون
    {
      id: 'students' as ActiveView,
      title: 'الطلاب المستمرون والشعب',
      subtitle: `${studentsCount} طالب مستمر | بطاقات الشعب والدرجات`,
      icon: GraduationCap,
      gradient: 'from-emerald-500 via-teal-600 to-emerald-800',
      badge: `${studentsCount} طالب`,
      badgeBg: 'bg-emerald-100 text-emerald-950 font-black'
    },
    // 3. سجل الدرجات والتقييمات
    {
      id: 'student_grades' as ActiveView,
      title: 'سجل الدرجات والتقييمات',
      subtitle: 'مراجعة درجات وغيابات المواد المتزامنة',
      icon: ClipboardList,
      gradient: 'from-amber-500 via-orange-600 to-amber-700',
      badge: 'الدرجات 📝',
      badgeBg: 'bg-amber-100 text-amber-950 font-black'
    },
    // 4. سجل ومتابعة الغيابات
    {
      id: 'attendance' as ActiveView,
      title: 'سجل ومتابعة الغيابات',
      subtitle: 'متابعة الحضور اليومي، الإنذارات، وسحب غيابات المدرسين',
      icon: UserCheck,
      gradient: 'from-rose-600 via-rose-700 to-amber-800',
      badge: 'الغيابات والحضور 📋',
      badgeBg: 'bg-rose-100 text-rose-950 font-black'
    },
    // 5. سجل وتوزيع الكادر
    {
      id: 'staff' as ActiveView,
      title: 'سجل وتوزيع الكادر',
      subtitle: `${staffCount} منتسب ومدرس | إسناد المواد وحصص الجدول`,
      icon: Users,
      gradient: 'from-purple-600 via-violet-700 to-indigo-800',
      badge: `${staffCount} كادر`,
      badgeBg: 'bg-purple-100 text-purple-950 font-black'
    },
    // 5.1. أكواد المعلمين وتفويض الشعب والدرجات
    {
      id: 'teacher_authority' as ActiveView,
      title: 'أكواد المعلمين وتفويض الشعب',
      subtitle: 'رموز رفع الدرجات السرية وقفل الشعب والمواد',
      icon: KeyRound,
      gradient: 'from-amber-600 via-orange-600 to-amber-900',
      badge: 'أكواد الكادر 🔑',
      badgeBg: 'bg-amber-100 text-amber-950 font-black'
    },
    // 5.2. بوابة أكواد وباركود الطلبة (المرحلة الثانية)
    {
      id: 'student_codes' as ActiveView,
      title: 'أكواد وباركود الطلبة',
      subtitle: 'رمز فريد وباركود QR وبطاقات A4 لكل طالب وشعبة',
      icon: QrCode,
      gradient: 'from-sky-500 via-blue-600 to-indigo-700',
      badge: 'بطاقات QR 🎫',
      badgeBg: 'bg-sky-100 text-sky-950 font-black'
    },
    // 6. الإحصاء والملاك الرسمي
    {
      id: 'stats' as ActiveView,
      title: 'الإحصاء والملاك الرسمي',
      subtitle: 'السجل التفصيلي العريض، الشواغر، والفائض',
      icon: BarChart3,
      gradient: 'from-orange-500 via-amber-600 to-orange-700',
      badge: 'الملاك الشامل 📊',
      badgeBg: 'bg-orange-100 text-orange-950 font-black'
    },
    // 7. أرشيف الطلاب السابقين
    {
      id: 'former_students' as ActiveView,
      title: 'أرشيف الطلاب السابقين',
      subtitle: 'أرشيف المنقولين والمغادرين والممتنعين',
      icon: UserMinus,
      gradient: 'from-rose-500 via-pink-600 to-rose-700',
      badge: 'أرشيف 📂',
      badgeBg: 'bg-rose-100 text-rose-950 font-black'
    },
    // 8. مركز الطباعة والوثائق الرسمية
    {
      id: 'print' as ActiveView,
      title: 'مركز الطباعة والوثائق الرسمية',
      subtitle: 'الكتب، الإحصائيات، شعار الوزارة، وقوائم A4',
      icon: Printer,
      gradient: 'from-cyan-600 via-blue-600 to-cyan-800',
      badge: 'A4 رسمي 📄',
      badgeBg: 'bg-cyan-100 text-cyan-950 font-black'
    },
    // 9. المنبه والجرس الذكي
    {
      id: 'alarm' as ActiveView,
      title: 'المنبه والجرس الذكي',
      subtitle: 'التنبيه التلقائي للحصص والفرص',
      icon: BellRing,
      gradient: 'from-yellow-500 via-amber-500 to-yellow-600',
      badge: 'جرس 🔔',
      badgeBg: 'bg-yellow-100 text-yellow-950 font-black'
    },
    // 10. الثيمات والمظهر العام
    {
      id: 'themes' as ActiveView,
      title: 'الثيمات والمظهر العام',
      subtitle: 'تغيير ألوان البطاقات والخلفيات والخطوط الحية',
      icon: Palette,
      gradient: 'from-pink-600 via-purple-600 to-indigo-700',
      badge: 'مظهر 🎨',
      badgeBg: 'bg-pink-100 text-pink-950 font-black'
    },
    // 11. مركز الضبط وإعدادات المدرسة
    {
      id: 'settings' as ActiveView,
      title: 'مركز الضبط وإعدادات المدرسة',
      subtitle: 'بيانات الإدارة، تهيئة السنة الجديدة، والأمان',
      icon: Settings,
      gradient: 'from-slate-700 via-slate-800 to-slate-900',
      badge: 'إدارة ⚙️',
      badgeBg: 'bg-slate-200 text-slate-900 font-black'
    },
    // 12. مركز المزامنة والربط السحابي
    {
      id: 'sync_center' as ActiveView,
      title: 'مركز المزامنة والربط السحابي (QR)',
      subtitle: 'باركود وأكواد الربط الثلاثية: الأستاذ • الطالب • المدير',
      icon: Cloud,
      gradient: 'from-indigo-600 via-blue-700 to-indigo-950',
      badge: '3 باركود ⚡',
      badgeBg: 'bg-amber-400 text-slate-950 font-black ring-2 ring-amber-300'
    },
    // 13. توجيهات وتعليمات الإدارة
    {
      id: 'directives' as any,
      title: 'توجيهات وتعليمات الإدارة',
      subtitle: 'بث التوجيهات والإنذارات الفورية للكادر والطلاب',
      icon: Megaphone,
      gradient: 'from-amber-500 via-orange-600 to-amber-700',
      badge: 'بث عاجل 📢',
      badgeBg: 'bg-amber-100 text-amber-950 font-black'
    }
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 md:py-8">
      
      {/* Radiant Daylight Announcement Banner */}
      <div 
        className="relative overflow-hidden mb-6 rounded-3xl bg-gradient-to-l from-blue-600 via-indigo-600 to-sky-600 text-white p-5 md:p-6 border border-white/25 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl shadow-blue-900/15"
      >
        <div className="pointer-events-none absolute -top-16 -left-16 w-56 h-56 rounded-full bg-white/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 right-1/3 w-48 h-48 rounded-full bg-amber-300/20 blur-3xl" />

        <div className="flex items-center gap-3.5 relative z-10">
          <div className="p-3 rounded-2xl bg-white/15 backdrop-blur-md text-white shadow-lg border border-white/25 shrink-0">
            <LayoutGrid className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/15 backdrop-blur-xs text-amber-200 text-[11px] font-black border border-white/25 mb-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>منظومة The Principal الموحدة {APP_EDITION_LABEL}</span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-white tracking-wide drop-shadow-xs">
              لوحة التحكم والإدارة المدرسية الشاملة
            </h2>
            <p className="text-xs text-blue-100 font-bold mt-0.5">
              منصة القيادة المركزية وإدارة السجلات وتوزيع المناهج والمزامنة السحابية اللحظية
            </p>
          </div>
        </div>

        {/* Middle Compact Ribbon: Voice Assistant, Pairing Code, Counts */}
        <div className="flex flex-wrap items-center gap-2 bg-white/15 backdrop-blur-md p-2 rounded-2xl border border-white/25 relative z-10 shrink-0">
          {/* Voice Assistant Button */}
          {onOpenVoiceModal && (
            <button
              onClick={onOpenVoiceModal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-indigo-700 font-black text-xs hover:bg-blue-50 transition-all shadow-sm cursor-pointer whitespace-nowrap"
              title="تفعيل الأوامر الصوتية باللغة العربية"
            >
              <Mic className="w-3.5 h-3.5 text-indigo-600 animate-pulse" />
              <span>المساعد الصوتي AI</span>
            </button>
          )}

          {/* Generated School Pairing Codes Badge (ONLY shown when licensed & cloud-paired; NEVER shows fake 112233!) */}
          {hasValidCloudPairing ? (
            <button 
              type="button"
              onClick={() => setActiveView('sync_center')}
              title="عرض باركود وأكواد الربط الثلاثية (المدرس • الطالب • المدير)"
              className="flex items-center gap-1.5 bg-gradient-to-r from-amber-300 to-yellow-300 text-slate-950 px-3 py-1.5 rounded-xl border border-amber-200 shadow-sm cursor-pointer hover:brightness-105 transition-all font-black text-xs"
            >
              <QrCode className="w-4 h-4 text-indigo-950" />
              <span className="text-[11px] font-black text-slate-900">باركود الربط:</span>
              <span className="font-mono bg-indigo-950 text-amber-300 px-1.5 py-0.5 rounded text-[11px]">
                {config.pairingCode}
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 bg-sky-950/60 text-sky-100 px-3 py-1.5 rounded-xl border border-sky-300/40 font-black text-[11px]">
              <span>💻 عمل محلي أوفلاين</span>
            </div>
          )}

          {/* Quick Counts Pill */}
          <div className="flex items-center gap-2 text-xs font-black bg-white/95 px-2.5 py-1.5 rounded-xl text-slate-800 shadow-2xs">
            <span className="text-blue-700 font-mono">{studentsCount} طالب</span>
            <span className="text-slate-300">|</span>
            <span className="text-emerald-700 font-mono">{staffCount} كادر</span>
          </div>
        </div>
      </div>

      {/* Director's live pulse */}
      <section className="director-pulse mb-6 rounded-3xl border-2 border-[var(--theme-card-border)] p-4 md:p-5 shadow-xl">
        <div className="flex flex-col lg:flex-row items-stretch gap-4">
          <div className="director-pulse-main flex-1 rounded-2xl p-4 text-white">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-black"><Clock3 className="w-5 h-5 text-amber-300" /> ملخص اليوم الدراسي</div>
              <span className="text-xs text-white/70">{dayNames[now.getDay()]} • {now.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-3">
              <div><span className="block text-xs text-white/85 font-bold">الحالة الآن</span><strong className="text-2xl text-white font-black">{currentLessonLabel}</strong></div>
              <div><span className="block text-xs text-amber-200 font-bold">{remainingCaption}</span><strong className="text-2xl sm:text-3xl font-mono text-amber-300 font-black tracking-wide">{remainingDisplay}</strong></div>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:w-[48%] gap-3">
            <button onClick={() => setActiveView('students')} className="pulse-stat"><span>الطلاب</span><strong>{studentsCount}</strong><ArrowLeft /></button>
            <button onClick={() => setActiveView('staff')} className="pulse-stat"><span>الكادر</span><strong>{staffCount}</strong><ArrowLeft /></button>
            <button onClick={() => setActiveView('schedule')} className={`pulse-stat ${scheduledGaps ? 'pulse-stat-warning' : ''}`}><span>الشواغر الآن</span><strong>{scheduledGaps}</strong>{scheduledGaps ? <AlertTriangle /> : <CheckCircle2 />}</button>
            <button onClick={() => setIsDirectivesModalOpen(true)} className="pulse-stat hover:border-amber-400"><span>بث التوجيهات</span><strong className="text-amber-600">بث 📢</strong><Megaphone /></button>
          </div>
        </div>
      </section>

      {/* DIRECTIVES INSTANT BROADCAST BAR (شريط حوار وبث توجيهات الإدارة) */}
      <section className="mb-8 rounded-3xl border-2 border-amber-400/80 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/5 p-4 md:p-5 shadow-lg relative overflow-hidden backdrop-blur-xs">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 mb-3 border-b border-amber-200/60 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md">
              <Megaphone className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-slate-900">شريط بث التوجيهات والتعاميم الفورية 📢</h3>
                <span className="text-[10px] font-black bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full">سحابي مباشر</span>
              </div>
              <p className="text-xs text-slate-500 font-semibold">بث التعليمات والتنبيهات المباشرة لهواتف الكادر والطلاب مع رنين واهتزاز</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsDirectivesModalOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 text-xs font-black shadow-xs flex items-center gap-1.5 transition-all"
          >
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            <span>سجل التعاميم وإدارتها</span>
          </button>
        </div>

        {/* Quick broadcast form */}
        <form
          onSubmit={handleQuickSendDirective}
          onPaste={(e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (let i = 0; i < items.length; i++) {
              if (items[i].type.startsWith('image/')) {
                const blob = items[i].getAsFile();
                if (blob) {
                  e.preventDefault();
                  handleQuickImageSelect(blob, 'لقطة شاشة ملصوقة');
                  break;
                }
              }
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
            
            {/* Title */}
            <div className="md:col-span-3">
              <input
                type="text"
                value={quickDirectiveTitle}
                onChange={e => setQuickDirectiveTitle(e.target.value)}
                placeholder="موضوع التبليغ (مثال: جدول الامتحانات / تحضير)..."
                className="w-full px-3.5 py-2 rounded-xl bg-white border border-amber-300/80 text-xs font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-inner"
              />
            </div>

            {/* Target Role Selector */}
            <div className="md:col-span-3 flex items-center bg-white p-1 rounded-xl border border-amber-300/80 text-xs font-bold">
              <button
                type="button"
                onClick={() => setQuickDirectiveRole('all')}
                className={`flex-1 py-1 text-center rounded-lg transition-all text-[11px] font-black cursor-pointer ${
                  quickDirectiveRole === 'all' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                الكل 🌐
              </button>
              <button
                type="button"
                onClick={() => setQuickDirectiveRole('teachers')}
                className={`flex-1 py-1 text-center rounded-lg transition-all text-[11px] font-black cursor-pointer ${
                  quickDirectiveRole === 'teachers' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                الكادر 👨‍🏫
              </button>
              <button
                type="button"
                onClick={() => setQuickDirectiveRole('students')}
                className={`flex-1 py-1 text-center rounded-lg transition-all text-[11px] font-black cursor-pointer ${
                  quickDirectiveRole === 'students' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                الطلاب 🎓
              </button>
            </div>

            {/* Content, Image Attach & Submit */}
            <div className="md:col-span-6 flex items-center gap-2">
              <input
                type="text"
                value={quickDirectiveContent}
                onChange={e => setQuickDirectiveContent(e.target.value)}
                placeholder="نص التوجيه أو لصق صورة بـ Ctrl+V..."
                className="flex-1 px-3.5 py-2 rounded-xl bg-white border border-amber-300/80 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-inner"
              />
              <input
                ref={quickImageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => handleQuickImageSelect(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={isQuickCompressing}
                onClick={() => quickImageInputRef.current?.click()}
                title="إرفاق صورة جدول أو تحضير لإرسالها إلى نافذة الطلاب"
                className={`px-3 py-2 rounded-xl font-black text-xs shadow-xs transition-all flex items-center gap-1 shrink-0 cursor-pointer border ${
                  quickDirectiveImage
                    ? 'bg-emerald-100 text-emerald-900 border-emerald-400'
                    : 'bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-800'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{isQuickCompressing ? '...' : quickDirectiveImage ? 'صورة ✓' : 'صورة 📷'}</span>
              </button>
              <button
                type="submit"
                disabled={isQuickSending}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-black text-xs shadow-md transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
              >
                {isQuickSending ? (
                  <Sparkles className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{isQuickSending ? 'جاري البث...' : 'بث 🚀'}</span>
              </button>
            </div>

          </div>

          {quickDirectiveImage && (
            <div className="flex items-center justify-between gap-3 bg-emerald-50 border border-emerald-300 rounded-xl px-3 py-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={quickDirectiveImage.dataUrl}
                  alt="معاينة الصورة"
                  className="w-12 h-10 object-cover rounded-lg border border-emerald-400 bg-white shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-black text-emerald-950 truncate">{quickDirectiveImage.name || 'صورة مرفقة جاهزة للإرسال'}</div>
                  <div className="text-[10.5px] font-bold text-emerald-700">مضغوطة تلقائياً ({quickDirectiveImage.sizeKb} KB) • ستصل فوراً لهواتف الفئة المحددة</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickDirectiveImage(null)}
                className="p-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 cursor-pointer shrink-0"
                title="إزالة الصورة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {quickDirectiveFeedback && (
            <div className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in ${
              quickDirectiveFeedback.success ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' : 'bg-rose-100 text-rose-900 border border-rose-300'
            }`}>
              {quickDirectiveFeedback.success ? <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />}
              <span>{quickDirectiveFeedback.text}</span>
            </div>
          )}
        </form>
      </section>

      {/* Desktop App Icons Container */}
      <div 
        className="theme-launcher-panel relative overflow-hidden bg-white/95 backdrop-blur-md border border-blue-200/80 rounded-3xl p-6 md:p-8 shadow-xl shadow-blue-900/5 transition-colors duration-300"
      >
        <div className="flex items-center justify-between mb-6 pb-3.5 border-b border-blue-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
              <LayoutGrid className="w-4 h-4" />
            </div>
            <h2 className="text-base md:text-lg font-black text-slate-900">
              أقسام النظام الأساسية
            </h2>
          </div>
          <span className="text-xs font-black text-blue-700 bg-blue-50 border border-blue-200/70 px-3 py-1 rounded-xl shadow-2xs">
            اضغط على أي قسم للفتح الفوري ✨
          </span>
        </div>

        {/* Desktop Launcher Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5 md:gap-6 justify-items-center">
          {launcherItems.map((item) => {
            const IconComponent = item.icon;
            
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (item.id === ('directives' as any)) {
                    setIsDirectivesModalOpen(true);
                  } else {
                    setActiveView(item.id as ActiveView);
                  }
                }}
                className="group flex flex-col items-center text-center cursor-pointer transition-all duration-200 transform hover:-translate-y-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500/40 rounded-2xl p-3 w-full max-w-[150px] bg-white/75 hover:bg-white border border-transparent hover:border-blue-200/80 hover:shadow-lg hover:shadow-blue-900/10"
              >
                {/* Icon Box */}
                <div 
                  className={`launcher-icon relative w-20 h-20 md:w-22 md:h-22 bg-gradient-to-br ${item.gradient} text-white flex items-center justify-center transition-all duration-300 group-hover:scale-105 border-2 border-white shadow-lg ${
                    iconShape === 'squircle' 
                      ? 'rounded-[26%]' 
                      : 'rounded-full'
                  }`}
                >
                  {/* Inner gloss highlight */}
                  <div className="absolute inset-0 bg-gradient-to-t from-transparent via-white/10 to-white/20 rounded-[inherit] pointer-events-none" />

                  {/* Icon Symbol */}
                  <IconComponent className="launcher-icon-symbol w-9 h-9 md:w-10 md:h-10 text-white drop-shadow-sm group-hover:rotate-3 transition-transform duration-300 z-10" />

                  {/* Corner Badge */}
                  <span className={`absolute -top-2 -right-2 px-2 py-0.5 rounded-full text-[10px] font-black shadow-lg border-2 border-white ${item.badgeBg}`}>
                    {item.badge}
                  </span>
                </div>

                {/* App Label under icon */}
                <span className="mt-3 text-xs md:text-sm font-extrabold text-[var(--theme-text-main)] group-hover:text-indigo-600 transition-colors leading-tight">
                  {item.title}
                </span>

                {/* Subtitle / Description */}
                <span className="text-[11px] text-[var(--theme-text-muted)] mt-0.5 line-clamp-1 font-medium opacity-85">
                  {item.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Directives Full Management Modal */}
      <DirectivesModal
        isOpen={isDirectivesModalOpen}
        onClose={() => setIsDirectivesModalOpen(false)}
        schoolId={activeSchoolId}
      />

    </div>
  );
};
