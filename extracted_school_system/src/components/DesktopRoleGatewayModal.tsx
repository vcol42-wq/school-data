import React, { useState } from 'react';
import {
  Building2,
  Eye,
  GraduationCap,
  ShieldCheck,
  KeyRound,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  BarChart3,
  Mail,
  MessageCircle,
  Laptop
} from 'lucide-react';
import { DEVELOPER_EMAIL } from './DeveloperDisclaimerGate';
import { AppConfig } from '../types';
import { APP_EDITION_LABEL } from '../constants/version';
import { AppLogo } from './AppLogo';
import {
  DesktopRole,
  DesktopRoleSession,
  verifyAdminPasscode,
  verifyDirectorateStaffingKey,
  verifySupervisorCode,
  verifyTeacherCode
} from '../utils/desktopRoleSession';
import { isDesktopActivated } from '../utils/licenseService';

interface DesktopRoleGatewayModalProps {
  config: AppConfig;
  onAuthenticated: (session: DesktopRoleSession) => void;
  onCancel?: () => void;
}

export const DesktopRoleGatewayModal: React.FC<DesktopRoleGatewayModalProps> = ({
  config,
  onAuthenticated,
  onCancel
}) => {
  const hasSchool = Boolean(config.schoolId && config.schoolId !== 'school_01');
  const isActivated = isDesktopActivated();

  const [selectedRole, setSelectedRole] = useState<DesktopRole>(hasSchool ? 'admin' : 'admin');
  const [codeInput, setCodeInput] = useState('');
  const [rememberOnDevice, setRememberOnDevice] = useState(true);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsVerifying(true);
    try {
      if (selectedRole === 'admin') {
        const res = await verifyAdminPasscode(codeInput, config);
        if (!res.ok) {
          setErrorMsg(res.error || 'مفتاح إدارة المدرسة غير صحيح');
          return;
        }
        onAuthenticated({
          role: 'admin',
          displayName: res.displayName,
          schoolIdBound: config.schoolId,
          remembered: rememberOnDevice,
          authenticatedAt: Date.now()
        });
      } else if (selectedRole === 'directorate') {
        const res = await verifyDirectorateStaffingKey(codeInput);
        if (!res.ok || !res.pool || !res.cleanKey) {
          setErrorMsg(res.error || 'مفتاح إدارة الملاك غير صالح');
          return;
        }
        onAuthenticated({
          role: 'directorate',
          displayName: res.displayName,
          directoratePool: res.pool,
          directoratePoolKey: res.cleanKey,
          remembered: rememberOnDevice,
          authenticatedAt: Date.now()
        });
      } else if (selectedRole === 'supervisor') {
        const res = await verifySupervisorCode(codeInput, config);
        if (!res.ok) {
          setErrorMsg(res.error || 'كود مشرف المدرسة غير صحيح');
          return;
        }
        onAuthenticated({
          role: 'supervisor',
          displayName: res.displayName,
          supervisorMode: 'school',
          schoolIdBound: res.schoolIdBound || config.schoolId,
          remembered: rememberOnDevice,
          authenticatedAt: Date.now()
        });
      } else {
        const res = await verifyTeacherCode(codeInput, config);
        if (!res.ok || !res.assignments) {
          setErrorMsg(res.error || 'كود الأستاذ غير صحيح');
          return;
        }
        onAuthenticated({
          role: 'teacher',
          displayName: res.teacherName || 'أستاذ المادة',
          schoolIdBound: config.schoolId,
          teacherId: res.teacherId,
          teacherCode: codeInput.trim().toUpperCase(),
          teacherAssignments: res.assignments,
          remembered: rememberOnDevice,
          authenticatedAt: Date.now()
        });
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const roleCards: {
    id: DesktopRole;
    title: string;
    subtitle: string;
    badge: string;
    keySource: string;
    icon: React.ElementType;
    accent: string;
    activeRing: string;
  }[] = [
    {
      id: 'admin',
      title: '1. إدارة المدرسة',
      subtitle: 'المدير • المعاون • الموظف المخوّل (صلاحيات الإدارة • الدرجات مقفلة)',
      badge: 'مدرسة خاصة',
      keySource: 'مفتاح تطبيق المفاتيح (BOSS-L1-...)',
      icon: Building2,
      accent: 'bg-blue-600 text-white',
      activeRing: 'border-blue-600 bg-blue-50/75 ring-4 ring-blue-500/15'
    },
    {
      id: 'directorate',
      title: '2. بوابة إدارة الملاك',
      subtitle: 'ملاك الابتدائي أو الثانوي الموحد — الشواغر والنصاب فقط ومعزولة عن المدارس',
      badge: 'مفتاح ملاك ثابت',
      keySource: 'مفتاح تطبيق المفاتيح (MLK-PRI / MLK-SEC)',
      icon: BarChart3,
      accent: 'bg-amber-600 text-white',
      activeRing: 'border-amber-600 bg-amber-50/80 ring-4 ring-amber-500/15'
    },
    {
      id: 'supervisor',
      title: '3. مشرف المدرسة',
      subtitle: 'تصفح ومشاهدة وطباعة سجلات هذه المدرسة فقط — بدون أي تعديل',
      badge: 'قراءة فقط 👁️',
      keySource: 'كود المشرف المولّد من إدارة المدرسة',
      icon: Eye,
      accent: 'bg-emerald-600 text-white',
      activeRing: 'border-emerald-600 bg-emerald-50/75 ring-4 ring-emerald-500/15'
    },
    {
      id: 'teacher',
      title: '4. أستاذ المادة',
      subtitle: 'معزولة على هذه المدرسة ولشعبه ومواده فقط — الدرجات تُعدّل من الأندرويد',
      badge: 'شعب الأستاذ فقط',
      keySource: 'كود الأستاذ المولّد من إدارة المدرسة',
      icon: GraduationCap,
      accent: 'bg-indigo-600 text-white',
      activeRing: 'border-indigo-600 bg-indigo-50/75 ring-4 ring-indigo-500/15'
    }
  ];

  const inputMeta: Record<DesktopRole, { label: string; placeholder: string; hint: string }> = {
    admin: {
      label: isActivated ? 'مفتاح المدرسة (BOSS-L1-...) أو رمز المدير' : 'مفتاح تفعيل المدرسة المولّد من تطبيق المفاتيح',
      placeholder: isActivated ? 'BOSS-L1-XXXX-XXXX-XX أو رمز المدير' : 'BOSS-L1-XXXX-XXXX-XX',
      hint: 'يُصدر مفتاح المدرسة (BOSS-L1) حصراً من تطبيق توليد المفاتيح لفتح وإدارة هذه المدرسة وتوليد أكواد كادرها.'
    },
    directorate: {
      label: 'مفتاح بوابة الملاك المولّد من تطبيق المفاتيح (ابتدائي أو ثانوي)',
      placeholder: 'MLK-PRI-XXXX-XXXX-XX  أو  MLK-SEC-XXXX-XXXX-XX',
      hint: 'نوع المفتاح يفتح تلقائياً «ملاك الابتدائي» أو «ملاك الثانوي» بشكل معزول تماماً دون الاطلاع على شؤون أي مدرسة.'
    },
    supervisor: {
      label: 'كود مشرف المدرسة (صادر من إدارة هذه المدرسة)',
      placeholder: 'أدخل كود المشرف الصادر من إدارة المدرسة...',
      hint: 'يُمنح هذا الكود من إدارة المدرسة داخل «بوابة تفويض الشعب والأكواد»، ويقتصر على مشاهدة وطباعة هذه المدرسة فقط.'
    },
    teacher: {
      label: 'كود الأستاذ السري (صادر من إدارة هذه المدرسة)',
      placeholder: 'أدخل كود الأستاذ الخاص بك في هذه المدرسة...',
      hint: 'مربوط بهذه المدرسة حصراً ولا يمكن الدخول به لمدرسة أخرى؛ يعرض شعبك وموادك للطباعة والمتابعة.'
    }
  };

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br from-slate-950 via-[#0f172a] to-[#172554]"
      dir="rtl"
    >
      <div className="w-full max-w-4xl bg-white rounded-3xl border border-slate-200/80 shadow-[0_30px_90px_-20px_rgba(2,6,23,0.75)] overflow-hidden">
        {/* Top Executive Royal Header */}
        <div className="px-6 py-5 bg-gradient-to-l from-[#0f172a] via-[#1e3a8a] to-[#1d4ed8] text-white flex flex-wrap items-center justify-between gap-4 border-b border-blue-400/25">
          <div className="flex items-center gap-3.5">
            <div className="bg-white/95 p-2 rounded-2xl shadow-md">
              <AppLogo size="sm" showText={false} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight">بوابة الدخول الرباعية الآمنة</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-white/20 border border-white/30">
                  {APP_EDITION_LABEL}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-blue-100 font-bold mt-0.5">
                {config.schoolName ? `المدرسة المربوطة: ${config.schoolName}` : 'بوابة التفعيل وإدارة المدارس والملاكات المعزولة'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold bg-white/15 border border-white/25 px-3 py-1.5 rounded-xl">
            <ShieldCheck className="w-4 h-4 text-amber-300" />
            <span>عزل كامل ومفاتيح موثّقة بدون أكواد تجريبية</span>
          </div>
        </div>

        <div className="p-6 sm:p-7 space-y-5">
          {/* 4 Distinct Gate Cards (2x2 Grid) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {roleCards.map((card) => {
              const Icon = card.icon;
              const isSelected = selectedRole === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    setSelectedRole(card.id);
                    setCodeInput('');
                    setErrorMsg(null);
                  }}
                  className={`text-right p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                    isSelected
                      ? card.activeRing
                      : 'border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm shrink-0 ${card.accent}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <h2 className="text-sm sm:text-base font-black text-slate-900">{card.title}</h2>
                    </div>
                    <span className="text-[10.5px] font-black px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 shrink-0">
                      {card.badge}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-600 leading-relaxed">{card.subtitle}</p>
                  <div className="text-[11px] font-black text-slate-500 bg-white/80 border border-slate-200/80 rounded-lg px-2.5 py-1 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>{card.keySource}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Prominent 5th Option: Standalone Offline Local User (NO License Key, NO Cloud Sync, NO Android Link) */}
          <div className="rounded-2xl border-2 border-dashed border-sky-300 bg-gradient-to-l from-sky-50 via-white to-slate-50 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Laptop className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-black text-slate-900">مستخدم مستقل — عمل محلي أوفلاين (بدون كود ترخيص)</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-100 text-sky-900 border border-sky-200">
                    أوفلاين 100% • معزول عن السحابة
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-600 mt-0.5 leading-relaxed">
                  يمنحك كافة الصلاحيات الإدارية المعلومة على هذا الحاسوب فقط (الطلاب، الكادر، الجدول، الدرجات المحلية، والطباعة) دون أي ربط بالسحابة أو تطبيق الأندرويد.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onAuthenticated({
                  role: 'admin',
                  displayName: config.managerName
                    ? `مستخدم مستقل (أوفلاين) — ${config.managerName}`
                    : 'مستخدم مستقل — عمل محلي أوفلاين',
                  isOfflineStandalone: true,
                  schoolIdBound: config.schoolId,
                  remembered: rememberOnDevice,
                  authenticatedAt: Date.now()
                });
              }}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black shadow-sm shrink-0 cursor-pointer transition-all"
            >
              دخول كمستخدم مستقل 💻
            </button>
          </div>

          {/* Key / Code Verification Form */}
          <form
            onSubmit={handleSubmit}
            className="bg-slate-50/90 border border-slate-200 rounded-2xl p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-600" />
                <span>{inputMeta[selectedRole].label}</span>
              </label>
              <input
                type={selectedRole === 'directorate' || selectedRole === 'admin' ? 'text' : 'password'}
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder={inputMeta[selectedRole].placeholder}
                autoFocus
                dir="ltr"
                className="w-full px-4 py-3 rounded-xl border-2 border-slate-300 focus:border-blue-600 focus:bg-white bg-white text-slate-900 font-black text-center tracking-widest font-mono text-sm sm:text-base outline-none transition-all"
              />
              <p className="text-[11.5px] font-bold text-slate-500 leading-relaxed">
                {inputMeta[selectedRole].hint}
              </p>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-black">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberOnDevice}
                  onChange={(e) => setRememberOnDevice(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <span className="text-xs font-black text-slate-700">
                  تذكر دخولي على هذا الحاسوب (يفتح دورك مباشرة دون إعادة السؤال)
                </span>
              </label>

              <div className="flex items-center gap-2">
                {onCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    className="px-4 py-2.5 rounded-xl text-xs font-black text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
                  >
                    إلغاء
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isVerifying}
                  className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-black text-sm shadow-md shadow-blue-600/20 flex items-center gap-2 transition cursor-pointer"
                >
                  {isVerifying ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري التحقق الآمن...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>دخول آمن إلى البوابة</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* Footer Isolation Charter + Easy Developer Contact (Email & WhatsApp) */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-500 pt-2 border-t border-slate-100">
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-blue-600" />
              <span>تعديل الدرجات حصري في تطبيق الأستاذ أندرويد • بوابة الملاك معزولة كلياً عن إدارة المدارس</span>
            </span>
            <div className="flex items-center gap-2">
              <a
                href={`mailto:${DEVELOPER_EMAIL}?subject=${encodeURIComponent('تواصل ودعم فني — The Principal')}`}
                className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 inline-flex items-center gap-1 font-black"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>البريد ({DEVELOPER_EMAIL})</span>
              </a>
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent('السلام عليكم، أرغب بالتواصل بخصوص منظومة The Principal')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1 font-black"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>واتساب المطوّر</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
