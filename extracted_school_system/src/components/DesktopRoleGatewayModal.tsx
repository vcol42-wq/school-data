import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Mail,
  MessageCircle,
  Laptop,
  Sparkles
} from 'lucide-react';
import { DEVELOPER_EMAIL, DEVELOPER_WHATSAPP_CHANNEL } from './DeveloperDisclaimerGate';
import { AppConfig } from '../types';
import { APP_EDITION_LABEL } from '../constants/version';
import { AppLogo } from './AppLogo';
import {
  DesktopRoleSession,
  authenticateBySmartCode,
  detectSmartCodePreview
} from '../utils/desktopRoleSession';

interface DesktopRoleGatewayModalProps {
  config: AppConfig;
  onAuthenticated: (session: DesktopRoleSession) => void;
  onCancel?: () => void;
}

/**
 * Unified Smart-Code Gateway (Single Clean Entrance)
 * Automatically hides all multi-door clutter:
 *  - Entering ANY valid code automatically opens its exact portal & hierarchy level:
 *    School Admin (BOSS-L1-...) | Sub-Directorate / General Directorate / Ministry (MLK-PRI/SEC-...)
 *    | School Supervisor (SUP-...) | Subject Teacher (Teacher PIN)
 *  - Continuing WITHOUT a code enters 100% Standalone Offline Local Mode immediately.
 */
export const DesktopRoleGatewayModal: React.FC<DesktopRoleGatewayModalProps> = ({
  config,
  onAuthenticated,
  onCancel
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [rememberOnDevice, setRememberOnDevice] = useState(true);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const codePreview = useMemo(() => detectSmartCodePreview(codeInput), [codeInput]);

  const previewStyles: Record<typeof codePreview.accent, string> = {
    slate: 'bg-slate-100 border-slate-200 text-slate-700',
    blue: 'bg-blue-50 border-blue-300 text-blue-900',
    amber: 'bg-amber-50 border-amber-300 text-amber-950',
    indigo: 'bg-indigo-50 border-indigo-300 text-indigo-950',
    emerald: 'bg-emerald-50 border-emerald-300 text-emerald-950'
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsVerifying(true);
    try {
      const res = await authenticateBySmartCode(codeInput, config, rememberOnDevice);
      if (!res.ok || !res.session) {
        setErrorMsg(res.error || 'تعذر التحقق من الرمز المدخل.');
        return;
      }
      onAuthenticated(res.session);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleEnterStandalone = () => {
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
  };

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br from-slate-950 via-[#0f172a] to-[#172554]"
      dir="rtl"
    >
      <div className="w-full max-w-xl bg-white rounded-3xl border border-slate-200/80 shadow-[0_30px_90px_-20px_rgba(2,6,23,0.75)] overflow-hidden">
        {/* Clean Royal Header */}
        <div className="px-6 py-6 bg-gradient-to-l from-[#0f172a] via-[#1e3a8a] to-[#1d4ed8] text-white text-center space-y-3 border-b border-blue-400/25">
          <div className="inline-flex items-center justify-center bg-white/95 p-2.5 rounded-2xl shadow-lg">
            <AppLogo size="sm" showText={false} />
          </div>
          <div>
            <div className="inline-flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-black bg-white/20 border border-white/30">
                {APP_EDITION_LABEL}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-black bg-emerald-400/20 border border-emerald-300/40 text-emerald-100">
                توجيه ذكي تلقائي بالرمز
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              منظومة The Principal الموحّدة
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 font-bold mt-1">
              {config.schoolName
                ? `المدرسة الحالية على الجهاز: ${config.schoolName}`
                : 'أدخل رمزك الرسمي ليفتح التطبيق بوابتك تلقائياً دون الحاجة لاختيار الأبواب'}
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-7 space-y-5">
          {/* Smart Unified Code Input Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-600" />
                <span>رمز الدخول أو التفعيل الرسمي (يميز البوابة والمستوى تلقائياً):</span>
              </label>

              <input
                type="text"
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="أدخل الرمز هنا (مثل: BOSS-L1-... أو MLK-... أو كود الأستاذ/المشرف)"
                autoFocus
                dir="ltr"
                className="w-full px-4 py-3.5 rounded-2xl border-2 border-slate-300 focus:border-blue-600 bg-slate-50 focus:bg-white text-slate-900 font-black text-center tracking-wider font-mono text-sm sm:text-base outline-none transition-all shadow-xs"
              />

              {/* Live Smart Detection Pill */}
              <div className={`rounded-xl border px-3.5 py-2.5 text-xs transition-all ${previewStyles[codePreview.accent]}`}>
                <div className="font-black flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{codePreview.badge}</span>
                </div>
                <p className="text-[11px] font-bold opacity-85 mt-0.5 leading-relaxed">
                  {codePreview.detail}
                </p>
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-black">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberOnDevice}
                onChange={(e) => setRememberOnDevice(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span className="text-xs font-black text-slate-700">
                تذكر دخولي على هذا الحاسوب (يفتح بوابتك مباشرة في المرات القادمة)
              </span>
            </label>

            <div className="flex items-center gap-2">
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-4 py-3 rounded-xl text-xs font-black text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
                >
                  إلغاء
                </button>
              )}
              <button
                type="submit"
                disabled={isVerifying || !codeInput.trim()}
                className="flex-1 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-black text-sm shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري التحقق وتوجيه البوابة...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>فتح البوابة بالرمز الذكي</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Clean Divider */}
          <div className="relative flex items-center justify-center py-1">
            <div className="border-t border-slate-200 w-full" />
            <span className="bg-white px-3 text-xs font-black text-slate-400 shrink-0">أو الدخول بدون رمز</span>
            <div className="border-t border-slate-200 w-full" />
          </div>

          {/* Standalone Offline Options (School / Independent Teacher / Independent Student — 1 Clean Row!) */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={handleEnterStandalone}
                className="p-3.5 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/70 hover:bg-sky-100/80 text-center transition-all cursor-pointer space-y-1"
              >
                <div className="text-lg">🏫</div>
                <div className="text-xs font-black text-slate-900">مدرسة مستقلة</div>
                <div className="text-[10.5px] font-bold text-slate-600">إدارة محلية كاملة</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onAuthenticated({
                    role: 'teacher_independent',
                    displayName: 'أستاذ مستقل — عمل محلي',
                    isOfflineStandalone: true,
                    schoolIdBound: config.schoolId,
                    remembered: rememberOnDevice,
                    authenticatedAt: Date.now()
                  });
                }}
                className="p-3.5 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/70 hover:bg-emerald-100/80 text-center transition-all cursor-pointer space-y-1"
              >
                <div className="text-lg">👨‍🏫</div>
                <div className="text-xs font-black text-slate-900">أستاذ مستقل</div>
                <div className="text-[10.5px] font-bold text-slate-600">درجات وشعب وجدول</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onAuthenticated({
                    role: 'student_independent',
                    displayName: 'طالب مستقل',
                    isOfflineStandalone: true,
                    remembered: rememberOnDevice,
                    authenticatedAt: Date.now()
                  });
                }}
                className="p-3.5 rounded-2xl border-2 border-dashed border-pink-300 bg-pink-50/70 hover:bg-pink-100/80 text-center transition-all cursor-pointer space-y-1"
              >
                <div className="text-lg">🎓</div>
                <div className="text-xs font-black text-slate-900">طالب مستقل</div>
                <div className="text-[10.5px] font-bold text-slate-600">جدول • شيتات • تذكير</div>
              </button>
            </div>
            <p className="text-center text-[11px] font-bold text-slate-500">
              يمكنك لاحقاً إدخال كود السحابة (<span className="font-mono">BOSS-IND / TCH-IND / STD-IND</span>) في أي وقت للربط السحابي!
            </p>
          </div>

          {/* Compact Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-500 pt-2 border-t border-slate-100">
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-blue-600" />
              <span>البوابات مخفية ومعزولة تلقائياً حسب نوع الرمز</span>
            </span>
            <div className="flex items-center gap-1.5">
              <a
                href={`mailto:${DEVELOPER_EMAIL}?subject=${encodeURIComponent('تواصل ودعم فني — The Principal')}`}
                className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 inline-flex items-center gap-1 font-black"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>البريد</span>
              </a>
              <a
                href={DEVELOPER_WHATSAPP_CHANNEL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1 font-black"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>قناة الواتساب</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
