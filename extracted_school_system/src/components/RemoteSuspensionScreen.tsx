import React, { useState } from 'react';
import { ShieldAlert, Mail, MessageCircle, RefreshCw, Copy, Check } from 'lucide-react';
import { DEVELOPER_EMAIL, DEVELOPER_WHATSAPP_CHANNEL } from './DeveloperDisclaimerGate';
import { RemoteAccessStatus } from '../utils/remoteControlService';

interface RemoteSuspensionScreenProps {
  status: RemoteAccessStatus;
  onRecheck: () => Promise<void>;
}

export const RemoteSuspensionScreen: React.FC<RemoteSuspensionScreenProps> = ({ status, onRecheck }) => {
  const [isRechecking, setIsRechecking] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const titleByScope: Record<RemoteAccessStatus['scope'], string> = {
    global_emergency: 'إيقاف طارئ للخدمة (صيانة / أمان)',
    license_revoked: 'تم إيقاف ترخيص هذه النسخة',
    school_suspended: 'تم تعليق اشتراك المدرسة مؤقتاً',
    cloud_paused: 'توقف الربط السحابي مؤقتاً',
    active: ''
  };

  const handleRecheck = async () => {
    setIsRechecking(true);
    try {
      await onRecheck();
    } finally {
      setIsRechecking(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br from-slate-950 via-rose-950/80 to-slate-950"
      dir="rtl"
    >
      <div className="w-full max-w-xl bg-white rounded-3xl border-2 border-rose-300 shadow-2xl overflow-hidden">
        <div className="px-6 py-5 bg-gradient-to-l from-rose-700 via-rose-800 to-slate-900 text-white flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-7 h-7 text-amber-300" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black">{titleByScope[status.scope] || 'تم إيقاف الخدمة مؤقتاً'}</h1>
            <p className="text-xs text-rose-100 font-bold mt-0.5">
              بياناتك المحلية محفوظة بأمان ولم تُحذف — يرجى مراجعة الإدارة الفنية لإعادة التفعيل
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5 text-right">
          <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-200 text-rose-950 text-sm font-black leading-relaxed">
            {status.reason || 'تم تعليق الوصول إلى التطبيق مؤقتاً من قبل الإدارة الفنية. يرجى التواصل مع المطوّر لتسوية الوضع وإعادة التشغيل فوراً.'}
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs font-black text-slate-800">
              <span>التواصل المباشر مع المطوّر للتسوية أو الاستفسار:</span>
              <span className="font-mono text-blue-700">{DEVELOPER_EMAIL}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <a
                href={`mailto:${DEVELOPER_EMAIL}?subject=${encodeURIComponent('طلب إعادة تفعيل خدمة — The Principal')}`}
                className="px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-1.5"
              >
                <Mail className="w-4 h-4" />
                <span>البريد الإلكتروني</span>
              </a>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(DEVELOPER_EMAIL);
                  setCopiedEmail(true);
                  setTimeout(() => setCopiedEmail(false), 2500);
                }}
                className="px-3 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedEmail ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-slate-500" />}
                <span>{copiedEmail ? 'تم النسخ' : 'نسخ البريد'}</span>
              </button>

              <a
                href={DEVELOPER_WHATSAPP_CHANNEL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>واتساب الدعم</span>
              </a>
            </div>
          </div>

          <button
            type="button"
            disabled={isRechecking}
            onClick={handleRecheck}
            className="w-full py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isRechecking ? 'animate-spin' : ''}`} />
            <span>{isRechecking ? 'جاري التحقق من حالة التفعيل...' : 'إعادة الفحص والتشغيل بعد التسوية'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
