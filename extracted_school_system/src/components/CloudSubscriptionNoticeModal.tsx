import React, { useState } from 'react';
import { CloudOff, BellRing, Mail, MessageCircle, RefreshCw, X, ExternalLink, CheckCircle2 } from 'lucide-react';
import { DEVELOPER_EMAIL, DEVELOPER_WHATSAPP_CHANNEL } from './DeveloperDisclaimerGate';
import { RemoteAccessStatus } from '../utils/remoteControlService';

interface CloudSubscriptionNoticeModalProps {
  status: RemoteAccessStatus;
  schoolId?: string;
  schoolName?: string;
  onClose: () => void;
  onRecheck: () => Promise<void>;
}

export const CloudSubscriptionNoticeModal: React.FC<CloudSubscriptionNoticeModalProps> = ({
  status,
  schoolId,
  schoolName,
  onClose,
  onRecheck
}) => {
  const [isRechecking, setIsRechecking] = useState(false);
  const isPaused = status.cloudPaused;

  const handleRecheck = async () => {
    setIsRechecking(true);
    try {
      await onRecheck();
    } finally {
      setIsRechecking(false);
    }
  };

  const renewalLinkWithSchool = status.renewalUrl
    ? `${status.renewalUrl}${status.renewalUrl.includes('?') ? '&' : '?'}school_id=${encodeURIComponent(schoolId || '')}`
    : '';

  const whatsappText = encodeURIComponent(
    `السلام عليكم، أرغب بتجديد/إعادة تفعيل الاشتراك السحابي لمدرسة (${schoolName || 'مدرستنا'}) — المعرّف: ${schoolId || ''}`
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 no-print"
      dir="rtl"
    >
      <div className="w-full max-w-lg bg-white rounded-3xl border-2 border-amber-300 shadow-2xl overflow-hidden">
        {/* Header */}
        <div
          className={`px-6 py-4 text-white flex items-center justify-between gap-3 ${
            isPaused
              ? 'bg-gradient-to-l from-amber-700 via-orange-700 to-slate-900'
              : 'bg-gradient-to-l from-blue-700 via-indigo-700 to-slate-900'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              {isPaused ? (
                <CloudOff className="w-6 h-6 text-amber-300" />
              ) : (
                <BellRing className="w-6 h-6 text-amber-300" />
              )}
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black">
                {isPaused ? 'توقف الربط السحابي — يعمل التطبيق محلياً بالكامل' : 'تنبيه من الإدارة الفنية بخصوص الاشتراك السحابي'}
              </h2>
              <p className="text-[11px] text-amber-100 font-bold">
                {schoolName || 'إدارة المدرسة'} {schoolId ? `• ${schoolId}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            title="إغلاق ومتابعة العمل محلياً"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 text-right">
          <div
            className={`p-4 rounded-2xl border-2 text-sm font-black leading-relaxed ${
              isPaused
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-blue-50 border-blue-200 text-slate-900'
            }`}
          >
            {status.cloudNotice ||
              'توقف الربط السحابي بسبب انتهاء الاشتراك. جميع بياناتك وأدوات سطح المكتب تعمل محلياً بشكل طبيعي، وبإمكانك إعادة تفعيل الاشتراك السحابي في أي وقت.'}
          </div>

          {isPaused && (
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 rounded-xl">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>جميع بياناتك، سجلات الطلاب، الكادر، الجداول، والطباعة تعمل محلياً على حاسوبك بدون أي توقف.</span>
            </div>
          )}

          {/* Optional Direct Online Renewal Button (activates automatically when renewal_url is set in Supabase) */}
          {renewalLinkWithSchool && (
            <a
              href={renewalLinkWithSchool}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md"
            >
              <span>💳 تجديد وتفعيل الاشتراك السحابي الآن</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          )}

          {/* Direct Support Contact Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={`https://api.whatsapp.com/send?text=${whatsappText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-xs"
            >
              <MessageCircle className="w-4 h-4" />
              <span>تواصل للتجديد عبر واتساب</span>
            </a>

            <a
              href={`mailto:${DEVELOPER_EMAIL}?subject=${encodeURIComponent(`تجديد الاشتراك السحابي — ${schoolName || schoolId || ''}`)}`}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-xs"
            >
              <Mail className="w-4 h-4" />
              <span>البريد ({DEVELOPER_EMAIL})</span>
            </a>
          </div>

          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-1">
            <span>قناة التحديثات الرسمية:</span>
            <a
              href={DEVELOPER_WHATSAPP_CHANNEL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-700 hover:underline font-black"
            >
              قناة المنظومة على واتساب
            </a>
          </div>

          {/* Bottom Action Row: Recheck + Dismiss & Continue Locally */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={isRechecking}
              onClick={handleRecheck}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isRechecking ? 'animate-spin' : ''}`} />
              <span>{isRechecking ? 'جاري الفحص...' : 'تم التجديد — إعادة الفحص'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black cursor-pointer shadow-sm"
            >
              إغلاق ومتابعة العمل محلياً ✓
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
