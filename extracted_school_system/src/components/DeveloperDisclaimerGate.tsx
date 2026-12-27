import React, { useState } from 'react';
import { ShieldCheck, Mail, MessageCircle, CheckCircle2, Copy, Check, ExternalLink } from 'lucide-react';
import { AppLogo } from './AppLogo';
import { APP_EDITION_LABEL } from '../constants/version';

export const DEV_DISCLAIMER_STORAGE_KEY = 'the_principal_dev_disclaimer_accepted_v1';
export const DEVELOPER_EMAIL = 'vcol42@gmail.com';
export const DEVELOPER_WHATSAPP_CHANNEL = 'https://whatsapp.com/channel/0029Vb9C7bs0QeaggKCbuI0J';

export function hasAcceptedDevDisclaimer(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(DEV_DISCLAIMER_STORAGE_KEY) === 'accepted';
  } catch {
    return false;
  }
}

export function markDevDisclaimerAccepted(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DEV_DISCLAIMER_STORAGE_KEY, 'accepted');
    localStorage.setItem(`${DEV_DISCLAIMER_STORAGE_KEY}_at`, new Date().toISOString());
  } catch {}
}

interface DeveloperDisclaimerGateProps {
  onAccepted: () => void;
}

export const DeveloperDisclaimerGate: React.FC<DeveloperDisclaimerGateProps> = ({ onAccepted }) => {
  const [isChecked, setIsChecked] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(DEVELOPER_EMAIL);
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2500);
  };

  const openEmail = () => {
    const subject = encodeURIComponent(`تواصل ودعم فني — منظومة The Principal (${APP_EDITION_LABEL})`);
    window.open(`mailto:${DEVELOPER_EMAIL}?subject=${subject}`, '_blank');
  };

  const openWhatsApp = () => {
    window.open(DEVELOPER_WHATSAPP_CHANNEL, '_blank', 'noopener,noreferrer');
  };

  const handleConfirm = () => {
    if (!isChecked) return;
    markDevDisclaimerAccepted();
    onAccepted();
  };

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br from-slate-950 via-[#0f172a] to-[#172554]"
      dir="rtl"
    >
      <div className="w-full max-w-2xl bg-white rounded-3xl border border-slate-200/90 shadow-[0_30px_90px_-20px_rgba(2,6,23,0.8)] overflow-hidden">
        {/* Top Executive Header */}
        <div className="px-6 py-5 bg-gradient-to-l from-[#0f172a] via-[#1e3a8a] to-[#1d4ed8] text-white flex items-center justify-between gap-4 border-b border-blue-400/25">
          <div className="flex items-center gap-3.5">
            <div className="bg-white/95 p-2 rounded-2xl shadow-md">
              <AppLogo size="sm" showText={false} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight">اتفاقية الاستخدام وسياسة الخصوصية</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-400 text-slate-950 font-mono">
                  {APP_EDITION_LABEL}
                </span>
              </div>
              <p className="text-xs text-blue-100 font-bold mt-0.5">
                منظومة الإدارة المدرسية الذكية — The Principal
              </p>
            </div>
          </div>
          <ShieldCheck className="w-8 h-8 text-emerald-300 shrink-0" />
        </div>

        {/* Body */}
        <div className="p-6 sm:p-7 space-y-5 text-right">
          {/* Calm, Reassuring Official Usage Agreement */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-50 to-blue-50/70 border border-blue-200 text-slate-900 space-y-3 shadow-xs">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 text-blue-900 text-xs font-black">
              <span>مرحباً بك في منظومة الإدارة المدرسية الذكية</span>
            </div>
            <p className="text-sm font-bold leading-relaxed text-slate-800">
              صُمّمت منظومة <strong>The Principal</strong> لتكون أداةً إداريةً وإشرافيةً مساعدة تسهّل عمل الإدارة المدرسية والكادر التدريسي، وتخضع للتطوير والتحسين المستمر لخدمتكم بأفضل صورة.
            </p>
            <ul className="space-y-2 text-xs sm:text-sm font-bold text-slate-700 leading-relaxed pr-1">
              <li>• <strong className="text-slate-900">حماية الخصوصية:</strong> نلتزم بحماية بيانات المستخدمين، ولا يتطلب التطبيق إدخال أي معلومات شخصية حساسة كأرقام الهواتف أو الوثائق الرسمية أو الحسابات المالية.</li>
              <li>• <strong className="text-slate-900">نطاق العمل الرسمي:</strong> يعمل التطبيق كنظام تنظيمي ومساعد، وتبقى السجلات الورقية الرسمية في المدرسة هي المرجع الأساسي للاعتماد والتدقيق، كما يتولى المستخدم مسؤولية حفظ رموز الدخول واستخدامها ضمن صلاحياته.</li>
              <li>• <strong className="text-slate-900">التطوير والدعم المستمر:</strong> نرحّب دائماً بملاحظاتكم ومقترحاتكم للارتقاء بالمنظومة وتلبيتها لاحتياجات العمل المدرسي.</li>
            </ul>
            <p className="text-xs sm:text-sm font-black text-blue-900 pt-2 border-t border-blue-200/80">
              مع خالص التقدير والاحترام — فريق تطوير المنظومة
            </p>
          </div>

          {/* Easy Developer Contact Card (Email & WhatsApp) */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black text-slate-800">التواصل المباشر مع المطوّر والدعم الفني:</span>
              <span className="text-[11px] font-mono font-black text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200">
                {DEVELOPER_EMAIL}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={openEmail}
                className="px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Mail className="w-4 h-4" />
                <span>مراسلة بالبريد</span>
              </button>

              <button
                type="button"
                onClick={handleCopyEmail}
                className="px-3 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedEmail ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-slate-500" />}
                <span>{copiedEmail ? 'تم نسخ الإيميل' : 'نسخ البريد الإلكتروني'}</span>
              </button>

              <button
                type="button"
                onClick={openWhatsApp}
                className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <MessageCircle className="w-4 h-4" />
                <span>قناة الواتساب الرسمية</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 pt-1">
              <span>قناة التحديثات والإرشادات الرسمية على واتساب:</span>
              <a
                href={DEVELOPER_WHATSAPP_CHANNEL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-700 hover:underline inline-flex items-center gap-1 font-black"
              >
                <span>متابعة القناة</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Mandatory Consent Checkbox */}
          <label className="flex items-start gap-3 p-4 rounded-2xl bg-blue-50/70 border-2 border-blue-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={(e) => setIsChecked(e.target.checked)}
              className="w-5 h-5 mt-0.5 rounded border-blue-400 text-blue-600 focus:ring-blue-500 shrink-0 cursor-pointer"
            />
            <span className="text-xs sm:text-sm font-black text-slate-900 leading-relaxed">
              قرأت شروط الاستخدام وسياسة الخصوصية أعلاه وأوافق عليها للمتابعة.
            </span>
          </label>

          {/* Mandatory Accept Button */}
          <button
            type="button"
            disabled={!isChecked}
            onClick={handleConfirm}
            className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-black text-base shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>أوافق — متابعة وفتح التطبيق</span>
          </button>
        </div>
      </div>
    </div>
  );
};
