import React, { useState } from 'react';
import { 
  Send, 
  X, 
  MessageSquare, 
  AlertCircle, 
  CheckCircle2, 
  Sparkles, 
  Building2, 
  UserCheck, 
  Clock, 
  ChevronRight,
  ShieldAlert
} from 'lucide-react';
import { AppConfig, SchoolSupervisorRequestType, SchoolSupervisorMessage } from '../types';
import { saveSupervisorMessage, getSchoolMessages } from '../utils/directorateMessaging';

interface PrincipalSupervisorModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: AppConfig;
}

export const PrincipalSupervisorModal: React.FC<PrincipalSupervisorModalProps> = ({
  isOpen,
  onClose,
  config
}) => {
  if (!isOpen) return null;

  const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';
  const schoolName = config.schoolName || 'مدرستنا';
  const stage = config.schoolStage || 'secondary';
  const tier = stage === 'primary' ? 'primary' : 'secondary';
  const managerName = config.managerName || 'مدير المدرسة';

  // Form State
  const [requestType, setRequestType] = useState<SchoolSupervisorRequestType>('staff_shortage');
  const [subjectName, setSubjectName] = useState('');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [urgency, setUrgency] = useState<'normal' | 'urgent' | 'critical'>('urgent');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [activeTab, setActiveTab] = useState<'compose' | 'history'>('compose');

  // Messages sent by this school
  const sentMessages = getSchoolMessages(schoolId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !details.trim()) {
      alert('يرجى كتابة عنوان وتفاصيل الطلب بوضوح.');
      return;
    }

    saveSupervisorMessage({
      schoolId,
      schoolName,
      tier,
      stage,
      managerName,
      requestType,
      subjectName: subjectName.trim() || undefined,
      title: title.trim(),
      details: details.trim(),
      urgency
    });

    setIsSubmitted(true);
    setTimeout(() => {
      setIsSubmitted(false);
      setTitle('');
      setDetails('');
      setSubjectName('');
      setActiveTab('history');
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-purple-300 dark:border-purple-800 shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden text-right">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-800 via-indigo-900 to-slate-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20">
              <MessageSquare className="w-6 h-6 text-purple-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-500/30 border border-purple-300/40 text-purple-200">
                  بوابة المخاطبات الإدارية المباشرة
                </span>
                <span className="text-[10px] font-mono text-purple-200">
                  {tier === 'primary' ? 'الإشراف التربوي (ابتدائي)' : 'الإشراف الاختصاصي (ثانوي)'}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black mt-0.5">
                إرسال طلب رسمي لتعديل الملاك وسد الشواغر
              </h3>
              <p className="text-xs text-purple-200/80">
                {schoolName} | المدير: {managerName}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="flex items-center border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-5 pt-3 gap-2">
          <button
            onClick={() => setActiveTab('compose')}
            className={`pb-3 px-4 text-xs font-black border-b-2 transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'compose'
                ? 'border-purple-600 text-purple-700 dark:text-purple-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>كتابة طلب جديد للمشرف</span>
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`pb-3 px-4 text-xs font-black border-b-2 transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'history'
                ? 'border-purple-600 text-purple-700 dark:text-purple-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>سجل الطلبات والردود ({sentMessages.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          
          {activeTab === 'compose' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              
              {isSubmitted && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-800 flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                  <div>
                    <h5 className="font-black text-sm">تم إرسال الطلب إلى بوابة الإشراف بنجاح!</h5>
                    <p className="text-xs text-emerald-700 mt-0.5">
                      سيظهر طلبك مباشرة في صندوق المشرف المتابع للحوض مع إشعار باللون والرمز.
                    </p>
                  </div>
                </div>
              )}

              {/* Request Type Selector */}
              <div>
                <label className="block text-xs font-black text-slate-800 dark:text-slate-200 mb-1.5">
                  نوع الطلب الوزاري:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { id: 'staff_shortage', label: 'طلب إضافة كادر لسد شاغر', icon: '🔴', desc: 'عند وجود مادة بدون مدرس أو نقص حصص' },
                    { id: 'staff_surplus', label: 'إشعار بوجود ملاك فائض', icon: '🔵', desc: 'للتسوية أو التدوير إلى مدرسة أخرى' },
                    { id: 'quota_completion', label: 'طلب إكمال نصاب تدريسي', icon: '⚖️', desc: 'تنسيب مدرس جزئياً لسد ساعات فراغ' },
                    { id: 'add_vice_principal', label: 'طلب تكليف معاون مدرسة', icon: '👔', desc: 'حسب معيار عدد الطلاب والشعب' },
                    { id: 'add_service_clerk', label: 'طلب كاتب أو موظف خدمة', icon: '📋', desc: 'وفق المعايير والملاك المعتمد' },
                    { id: 'urgent_inquiry', label: 'إشعار أو استفسار إداري عاجل', icon: '⚡', desc: 'مخاطبة خاصة ومتابعة ميدانية' }
                  ].map(opt => (
                    <label
                      key={opt.id}
                      onClick={() => setRequestType(opt.id as any)}
                      className={`p-3 rounded-xl border-2 cursor-pointer transition flex items-start gap-2.5 ${
                        requestType === opt.id
                          ? 'border-purple-600 bg-purple-50/70 dark:bg-purple-950/30'
                          : 'border-slate-200 hover:border-slate-300 bg-white dark:bg-slate-800'
                      }`}
                    >
                      <span className="text-lg">{opt.icon}</span>
                      <div className="text-right">
                        <div className="text-xs font-black text-slate-900 dark:text-slate-100">{opt.label}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{opt.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Subject Name if applicable */}
              {(requestType === 'staff_shortage' || requestType === 'staff_surplus' || requestType === 'quota_completion') && (
                <div>
                  <label className="block text-xs font-black text-slate-800 dark:text-slate-200 mb-1">
                    المادة الدراسية المعنية بالطلب:
                  </label>
                  <input
                    type="text"
                    value={subjectName}
                    onChange={e => setSubjectName(e.target.value)}
                    placeholder="مثال: الرياضيات، اللغة الإنجليزية، الكيمياء..."
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-purple-600"
                  />
                </div>
              )}

              {/* Urgency */}
              <div>
                <label className="block text-xs font-black text-slate-800 dark:text-slate-200 mb-1.5">
                  درجة الأسبقية والأهمية:
                </label>
                <div className="flex items-center gap-3">
                  {[
                    { id: 'normal', label: 'عادية', color: 'bg-slate-100 text-slate-700 border-slate-300' },
                    { id: 'urgent', label: 'عاجلة', color: 'bg-amber-100 text-amber-900 border-amber-300' },
                    { id: 'critical', label: 'حرجة وقصوى', color: 'bg-rose-100 text-rose-900 border-rose-400' }
                  ].map(u => (
                    <label
                      key={u.id}
                      onClick={() => setUrgency(u.id as any)}
                      className={`px-3 py-1.5 rounded-xl border-2 text-xs font-black cursor-pointer transition ${
                        urgency === u.id ? 'ring-2 ring-purple-600 ' + u.color : 'opacity-60 bg-white border-slate-200'
                      }`}
                    >
                      {u.label}
                    </label>
                  ))}
                </div>
              </div>

              {/* Subject Title */}
              <div>
                <label className="block text-xs font-black text-slate-800 dark:text-slate-200 mb-1">
                  موضوع الطلب / الخلاصة:
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="مثال: طلب عاجل لتنسيب مدرس كيمياء للشعب السادس العلمي"
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-purple-600"
                  required
                />
              </div>

              {/* Request Details */}
              <div>
                <label className="block text-xs font-black text-slate-800 dark:text-slate-200 mb-1">
                  شرح تفاصيل الطلب والمبررات الميدانية:
                </label>
                <textarea
                  value={details}
                  onChange={e => setDetails(e.target.value)}
                  rows={4}
                  placeholder="بيّن عدد الحصص الشاغرة أو الفائضة، أسباب الطلب، وأثر ذلك على انتظام الدوام وسير المنهج الدراسي..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-purple-600 leading-relaxed"
                  required
                />
              </div>

              {/* Submit Button */}
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black shadow-lg transition cursor-pointer flex items-center gap-2"
                >
                  <Send className="w-4 h-4 rotate-180" />
                  <span>إرسال الطلب لبوابة الإشراف الآن</span>
                </button>
              </div>

            </form>
          )}

          {activeTab === 'history' && (
            <div className="space-y-3">
              {sentMessages.length === 0 ? (
                <div className="py-12 text-center text-slate-400 font-bold">
                  لم يتم إرسال أي طلبات سابقة من هذه المدرسة حتى الآن.
                </div>
              ) : (
                sentMessages.map(msg => (
                  <div 
                    key={msg.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 space-y-2 shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          msg.urgency === 'critical' ? 'bg-rose-100 text-rose-800' :
                          msg.urgency === 'urgent' ? 'bg-amber-100 text-amber-800' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          {msg.urgency === 'critical' ? 'حرجة وقصوى' : msg.urgency === 'urgent' ? 'عاجلة' : 'عادية'}
                        </span>
                        <h4 className="font-black text-xs text-slate-900 dark:text-slate-100">
                          {msg.title}
                        </h4>
                      </div>

                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        msg.status === 'resolved' ? 'bg-emerald-100 text-emerald-800' :
                        msg.status === 'reviewed' ? 'bg-blue-100 text-blue-800' :
                        'bg-amber-100 text-amber-800'
                      }`}>
                        {msg.status === 'resolved' ? 'تمت التسوية والمعالجة ✅' :
                         msg.status === 'reviewed' ? 'قيد المتابعة من المشرف 👁️' :
                         'بانتظار المراجعة ⏳'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {msg.details}
                    </p>

                    {msg.supervisorReply && (
                      <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-xs">
                        <strong className="text-purple-800 dark:text-purple-300 block mb-0.5">رد وتوجيه الإشراف:</strong>
                        <span className="text-purple-900 dark:text-purple-200">{msg.supervisorReply}</span>
                      </div>
                    )}

                    <div className="text-[10px] text-slate-400 font-mono pt-1 border-t border-slate-100 dark:border-slate-700/50 flex items-center justify-between">
                      <span>تاريخ الإرسال: {new Date(msg.timestamp).toLocaleString('ar-IQ')}</span>
                      {msg.resolvedAt && <span>تاريخ المعالجة: {new Date(msg.resolvedAt).toLocaleDateString('ar-IQ')}</span>}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

        </div>

      </div>
    </div>
  );
};
