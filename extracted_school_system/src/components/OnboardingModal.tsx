import React, { useState } from 'react';
import { 
  Building2, 
  Mail, 
  User, 
  Sparkles, 
  Cloud, 
  ArrowLeft, 
  Search,
  Key,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  RefreshCw,
  School,
  Copy,
  Check,
  MessageCircle,
  ShieldCheck,
  ExternalLink
} from 'lucide-react';
import { refreshSupabaseClient, getSupabase } from '../utils/supabaseClient';
import { 
  restoreSchoolData, 
  searchSchoolsInSupabase, 
  checkDuplicateSchool,
  CloudSchoolSummary 
} from '../utils/syncService';
import { 
  getMachineFingerprint, 
  activateDesktopLicense, 
  isDesktopActivated,
  getLocalLicense,
  parseOrgStampFromKey
} from '../utils/licenseService';
import { fetchDynamicSubDirectorates } from '../data/iraqOrgHierarchy';
import { generateUniqueSchoolCodes, isDummyOrPlaceholderCode } from '../utils/pairingCodeGenerator';
import { defaultAppConfig } from '../data/initialData';

interface OnboardingModalProps {
  onComplete: (data: any) => void;
  isOfflineStandalone?: boolean;
  onSwitchRole?: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  onComplete,
  isOfflineStandalone = false,
  onSwitchRole
}) => {
  const [offlineModeActive, setOfflineModeActive] = useState<boolean>(isOfflineStandalone);
  const [onboardMode, setOnboardMode] = useState<'selection' | 'new' | 'existing'>(
    isOfflineStandalone ? 'new' : 'selection'
  );
  
  // License Activation State
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [isMachineActivated, setIsMachineActivated] = useState(() => !isOfflineStandalone && isDesktopActivated());
  const [copiedFp, setCopiedFp] = useState(false);
  const fingerprint = getMachineFingerprint();

  // New School Fields (Mandatory fields start empty so the user MUST enter real school data)
  const [schoolName, setSchoolName] = useState('');
  const [email, setEmail] = useState('');
  const [managerName, setManagerName] = useState('');
  const [directorateName, setDirectorateName] = useState('');
  const [sectionName, setSectionName] = useState('');
  const [schoolStage, setSchoolStage] = useState<'' | 'primary' | 'intermediate' | 'preparatory' | 'secondary'>('');
  const [schoolGender, setSchoolGender] = useState<'' | 'boys' | 'girls' | 'mixed'>('');
  const [schoolShift, setSchoolShift] = useState<'' | 'morning' | 'evening'>('');
  const [totalClassroomsInput, setTotalClassroomsInput] = useState('');
  const [usedClassroomsInput, setUsedClassroomsInput] = useState('');
  const [passcode, setPasscode] = useState('1234');
  const [acceptedDisclaimer, setAcceptedDisclaimer] = useState(false);
  
  // Existing School Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<CloudSchoolSummary[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  
  // States
  const [isLoading, setIsLoading] = useState(false);
  const [duplicateFound, setDuplicateFound] = useState<CloudSchoolSummary | null>(null);

  const copyFingerprint = () => {
    navigator.clipboard.writeText(fingerprint);
    setCopiedFp(true);
    setTimeout(() => setCopiedFp(false), 2500);
  };

  const openWhatsAppForLicense = () => {
    const school = schoolName.trim() || 'مدرستنا الكريمة';
    const text = `السلام عليكم، أرغب في تفعيل ترخيص الربط السحابي لمنظومة The Principal.\nاسم المدرسة: ${school}`;
    try {
      navigator.clipboard.writeText(text);
    } catch {}
    window.open('https://whatsapp.com/channel/0029Vb9C7bs0QeaggKCbuI0J', '_blank', 'noopener,noreferrer');
  };

  // Search Schools in Cloud by Name, Email, or Pairing Code
  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsLoading(true);
    setHasSearched(true);
    try {
      const results = await searchSchoolsInSupabase(searchQuery);
      setSearchResults(results);
    } catch (err) {
      console.error(err);
      alert('حدث خطأ أثناء البحث في السحابة.');
    } finally {
      setIsLoading(false);
    }
  };

  // Restore Existing School
  const handleRestoreSchool = async (school: CloudSchoolSummary) => {
    // 0. Enforce STRICT activation check before restoration - ALWAYS require valid key for this school
    let keyToVerify = licenseKeyInput.trim();
    if (!keyToVerify) {
      const inputKey = prompt(
        `🔒 يلزم إدخال كود التفعيل المعتمد للمدرسة (${school.name}) للمتابعة واستعادة البيانات:\n\nأدخل كود تفعيل المنظومة (BOSS-L1-...):`
      );
      if (!inputKey || !inputKey.trim()) {
        alert('تم إلغاء عملية الاستعادة: لا يمكن استعادة بيانات المدرسة بدون كود التفعيل والترخيص المعتمد.');
        return;
      }
      keyToVerify = inputKey.trim().toUpperCase();
    }

    setIsLoading(true);
    const licRes = await activateDesktopLicense(keyToVerify, school.name);
    if (!licRes.success) {
      setIsLoading(false);
      alert(`❌ فشل التحقق من الترخيص: ${licRes.message}\nلا يمكنك استرجاع بيانات هذه المدرسة إلا باستخدام كود التفعيل المعتمد والمخصص لها.`);
      return;
    }
    setIsMachineActivated(true);

    try {
      const restoreResult = await restoreSchoolData(school.id);
      if (restoreResult.success) {
        const rawTeacher = restoreResult.config?.pairingCode || restoreResult.schoolMeta?.pairing_code || '';
        const rawStudent = restoreResult.config?.studentPairingCode || (restoreResult.config as any)?.student_pairing_code || '';
        const rawPrincipal = restoreResult.config?.principalPairingCode || (restoreResult.config as any)?.principal_pairing_code || '';
        const teacherCode = isDummyOrPlaceholderCode(rawTeacher) ? '' : rawTeacher;
        const studentCode = isDummyOrPlaceholderCode(rawStudent) ? '' : rawStudent;
        const principalCode = isDummyOrPlaceholderCode(rawPrincipal) ? '' : rawPrincipal;

        localStorage.setItem('diyala_school_id', school.id);
        localStorage.setItem('diyala_school_pairing_code', teacherCode);
        localStorage.setItem('diyala_pairing_code', teacherCode);
        localStorage.setItem('diyala_student_pairing_code', studentCode);
        localStorage.setItem('diyala_principal_pairing_code', principalCode);
        localStorage.setItem('diyala_admin_email', school.admin_email);
        localStorage.setItem('diyala_school_name', school.name);

        refreshSupabaseClient(school.id);

        onComplete({
          ...defaultAppConfig,
          ...(restoreResult.config || {}),
          schoolName: school.name,
          schoolId: school.id,
          pairingCode: teacherCode,
          studentPairingCode: studentCode,
          principalPairingCode: principalCode,
          adminEmail: school.admin_email,
          restoredStudents: restoreResult.students,
          restoredTeachers: restoreResult.teachers,
          restoredSchedule: restoreResult.schedule
        });

        alert(`✅ تم استعادة وتثبيت مدرسة (${school.name}) بنجاح.`);
      } else {
        alert('⚠️ فشل في استعادة البيانات: ' + restoreResult.message);
      }
    } catch (err: any) {
      console.error(err);
      alert('خطأ في استعادة بيانات المدرسة: ' + (err.message || ''));
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Create New School (Supports 100% isolated offline local operation + optional cloud registration if licensed)
  const handleCreateNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSchoolName = schoolName.trim();
    const cleanManagerName = managerName.trim();
    const parsedTotalClassrooms = parseInt(totalClassroomsInput, 10);
    const parsedUsedClassrooms = parseInt(usedClassroomsInput, 10);

    if (!cleanSchoolName) {
      alert('يرجى إدخال اسم المدرسة الرسمي (حقل إلزامي).');
      return;
    }
    if (!cleanManagerName) {
      alert('يرجى إدخال اسم مدير المدرسة (حقل إلزامي).');
      return;
    }
    if (!schoolStage) {
      alert('يرجى تحديد نوع ومرحلة المدرسة (ابتدائية / متوسطة / إعدادية / ثانوية) — حقل إلزامي.');
      return;
    }
    if (!schoolGender) {
      alert('يرجى تحديد جنس المدرسة (بنين / بنات / مختلط) — حقل إلزامي.');
      return;
    }
    if (!schoolShift) {
      alert('يرجى تحديد نوع الدوام (صباحي / مسائي) — حقل إلزامي.');
      return;
    }
    if (Number.isNaN(parsedTotalClassrooms) || parsedTotalClassrooms < 1) {
      alert('يرجى إدخال عدد الصفوف الصالحة للتدريس (رقم صحيح لا يقل عن 1) — حقل إلزامي.');
      return;
    }
    if (Number.isNaN(parsedUsedClassrooms) || parsedUsedClassrooms < 0) {
      alert('يرجى إدخال عدد الصفوف المستخدمة حالياً (رقم صحيح 0 أو أكثر) — حقل إلزامي.');
      return;
    }
    if (parsedUsedClassrooms > parsedTotalClassrooms) {
      alert('لا يمكن أن يكون عدد الصفوف المستخدمة أكبر من عدد الصفوف الصالحة للتدريس!');
      return;
    }
    if (!acceptedDisclaimer) {
      alert('يرجى التأشير على مربع تأكيد صحة البيانات والموافقة للمتابعة.');
      return;
    }

    const computedVacantClassrooms = Math.max(0, parsedTotalClassrooms - parsedUsedClassrooms);
    const cleanDirectorate = directorateName.trim();
    const cleanSection = sectionName.trim();
    const cleanEmail = email.trim().toLowerCase();
    setIsLoading(true);

    try {
      // 0. Check if user provided a license key or is already activated (ALWAYS offline when offlineModeActive is true!)
      let isLicenseValid = offlineModeActive ? false : isMachineActivated;
      if (!offlineModeActive && !isLicenseValid && licenseKeyInput.trim()) {
        const licRes = await activateDesktopLicense(licenseKeyInput.trim().toUpperCase(), schoolName.trim());
        if (licRes.success) {
          isLicenseValid = true;
          setIsMachineActivated(true);
        } else {
          alert(`❌ تنبيه: كود الترخيص المدخل غير صحيح: ${licRes.message}\nسيتم إكمال التأسيس في وضع العمل المحلي.`);
        }
      }

      // 1. Check if a school already exists with this Name or Email (only if attempting cloud registration)
      if (isLicenseValid) {
        const dup = await checkDuplicateSchool(schoolName, email);
        if (dup) {
          setDuplicateFound(dup);
          setIsLoading(false);
          return;
        }
      }

      // 2. Generate clean IDs and pairing codes
      const emailPrefix = email.trim().split('@')[0].toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'SCH';
      const randNum = Math.floor(1000 + Math.random() * 9000);
      const generatedId = isLicenseValid ? `SCH-${emailPrefix}-${randNum}` : `SCH-LOCAL-${randNum}`;
      
      let generatedPrincipalCode = '';
      let generatedTeacherCode = '';
      let generatedStudentCode = '';

      const activeLicenseKey = licenseKeyInput.trim().toUpperCase() || getLocalLicense()?.license_key || '';
      const initialStamp = activeLicenseKey ? parseOrgStampFromKey(activeLicenseKey) : null;
      if (initialStamp && initialStamp.governorateCode !== 'ALL' && initialStamp.districtCode !== 'ALL') {
        await fetchDynamicSubDirectorates(initialStamp.governorateCode);
      }
      const orgStamp = activeLicenseKey ? parseOrgStampFromKey(activeLicenseKey) : null;
      const stampedGovCode = orgStamp && orgStamp.governorateCode !== 'ALL' ? orgStamp.governorateCode : '';
      const stampedDistCode = orgStamp && orgStamp.districtCode !== 'ALL' ? orgStamp.districtCode : '';
      const finalDirectorate = stampedGovCode ? orgStamp!.governorateNameAr : cleanDirectorate;
      const finalSection = stampedDistCode ? orgStamp!.districtNameAr : cleanSection;

      if (isLicenseValid) {
        // ONLY generate globally unique, collision-verified cloud codes if licensed!
        const client = getSupabase(generatedId);
        const freshCodes = await generateUniqueSchoolCodes(client, generatedId);
        generatedPrincipalCode = freshCodes.principalPairingCode;
        generatedTeacherCode = freshCodes.pairingCode;
        generatedStudentCode = freshCodes.studentPairingCode;

        // Register School directly in Supabase Cloud with canonical provider-stamped hierarchy
        const { error: regError } = await client.from('schools').insert([{
          id: generatedId,
          name: cleanSchoolName,
          pairing_code: generatedTeacherCode,
          admin_email: cleanEmail === 'لا يوجد' ? '' : cleanEmail,
          config: {
            managerName: cleanManagerName,
            directorateName: finalDirectorate,
            sectionName: finalSection,
            countryCode: 'IQ',
            governorateCode: stampedGovCode,
            districtCode: stampedDistCode,
            orgVerified: Boolean(stampedGovCode && stampedDistCode),
            schoolStage,
            schoolGender,
            schoolShift,
            totalClassrooms: parsedTotalClassrooms,
            usedClassrooms: parsedUsedClassrooms,
            vacantClassrooms: computedVacantClassrooms,
            vicePrincipalsCount: 0,
            clerksCount: 0,
            serviceWorkersCount: 0,
            passcode,
            schoolStartHour: '08:00',
            lessonDurationMinutes: 45,
            breakDurationMinutes: 10,
            pairingCode: generatedTeacherCode,
            pairing_code: generatedTeacherCode,
            studentPairingCode: generatedStudentCode,
            student_pairing_code: generatedStudentCode,
            principalPairingCode: generatedPrincipalCode,
            principal_pairing_code: generatedPrincipalCode
          }
        }]);

        if (regError) {
          console.warn('School register warning:', regError.message);
        } else if (activeLicenseKey && stampedGovCode && stampedDistCode) {
          // Stamp indexed organizational columns via secure RPC (silently ignored if migration not yet run)
          try {
            await client.rpc('stamp_school_org_hierarchy', {
              p_school_id: generatedId,
              p_license_key: activeLicenseKey
            });
          } catch {}
        }
      }

      // 3. Save to localStorage & explicitly clear any leftover stale data so a NEW school starts 100% spotless!
      const emptySchedule = { 'الأحد': [], 'الإثنين': [], 'الثلاثاء': [], 'الأربعاء': [], 'الخميس': [] };
      localStorage.setItem('diyala_school_id', generatedId);
      localStorage.setItem('diyala_school_pairing_code', generatedTeacherCode);
      localStorage.setItem('diyala_pairing_code', generatedTeacherCode);
      localStorage.setItem('diyala_student_pairing_code', generatedStudentCode);
      localStorage.setItem('diyala_principal_pairing_code', generatedPrincipalCode);
      localStorage.setItem('diyala_admin_email', cleanEmail);
      localStorage.setItem('diyala_school_name', cleanSchoolName);
      localStorage.setItem('diyala_school_students', JSON.stringify([]));
      localStorage.setItem('diyala_school_staff', JSON.stringify([]));
      localStorage.setItem('diyala_school_schedule', JSON.stringify(emptySchedule));
      localStorage.setItem('diyala_school_documents', JSON.stringify([]));

      if (isLicenseValid) {
        refreshSupabaseClient(generatedId);
      }

      onComplete({
        ...defaultAppConfig,
        schoolName: cleanSchoolName,
        managerName: cleanManagerName,
        directorateName: finalDirectorate,
        sectionName: finalSection,
        countryCode: 'IQ',
        governorateCode: stampedGovCode || undefined,
        districtCode: stampedDistCode || undefined,
        orgVerified: Boolean(stampedGovCode && stampedDistCode),
        schoolStage,
        schoolGender,
        schoolShift,
        totalClassrooms: parsedTotalClassrooms,
        usedClassrooms: parsedUsedClassrooms,
        vacantClassrooms: computedVacantClassrooms,
        passcode,
        schoolId: generatedId,
        pairingCode: generatedTeacherCode,
        studentPairingCode: generatedStudentCode,
        principalPairingCode: generatedPrincipalCode,
        adminEmail: cleanEmail,
        isOfflineStandalone: offlineModeActive || !isLicenseValid,
        restoredStudents: [],
        restoredTeachers: [],
        restoredSchedule: emptySchedule
      });

      if (isLicenseValid) {
        alert(`🎉 مبروك! تم تأسيس المدرسة بنجاح وتفعيل الربط السحابي.\nرمز المدرس: ${generatedTeacherCode}\nرمز الطالب: ${generatedStudentCode}\nرمز المدير: ${generatedPrincipalCode}`);
      } else {
        alert(`🎉 مرحباً بك! تم تأسيس المدرسة بنجاح.\nالنظام يعمل الآن محلياً بكامل طاقته ومميزاته (إدارة الطلاب، الكادر، الجدول المدرسي، سجلات الدرجات، الطباعة).\n\n💡 ملاحظة: الربط والمزامنة السحابية مع هواتف الأساتذة والطلبة تتطلب تفعيل ترخيص المنظومة بأي وقت.`);
      }
    } catch (err: any) {
      console.error(err);
      alert('خطأ أثناء إنشاء المدرسة: ' + (err.message || ''));
    } finally {
      setIsLoading(false);
    }
  };

  if (onboardMode === 'selection') {
    return (
      <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm overflow-y-auto p-4 dir-rtl text-right font-sans">
        <div className="min-h-full flex items-center justify-center py-6">
          <div className="bg-white rounded-[2.5rem] shadow-2xl max-w-2xl w-full p-6 sm:p-8 md:p-10 space-y-6 sm:space-y-8 border border-slate-200 my-auto">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-indigo-600 rounded-3xl mx-auto flex items-center justify-center shadow-xl shadow-indigo-200">
                 <Building2 className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
              </div>
              <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900">مرحباً بك في منصة The Principal</h2>
              <p className="text-slate-500 font-bold text-xs sm:text-sm">اختر طريقة البدء المناسبة لبيئة عملك:</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              <button
                onClick={() => { setOfflineModeActive(false); setDuplicateFound(null); setOnboardMode('new'); }}
                className="p-5 sm:p-6 md:p-7 bg-slate-50 border-2 border-indigo-500 hover:border-indigo-600 rounded-[2rem] hover:bg-indigo-50/50 transition-all group flex flex-col items-center text-center gap-3 cursor-pointer shadow-sm hover:shadow-md"
              >
                <div className="p-3 sm:p-4 bg-indigo-100 rounded-2xl group-hover:scale-110 transition-transform">
                  <Sparkles className="w-7 h-7 sm:w-8 sm:h-8 text-indigo-600" />
                </div>
                <div>
                  <span className="block font-black text-base sm:text-lg text-slate-900">تأسيس مدرسة جديدة</span>
                  <span className="text-xs text-slate-500 font-semibold mt-1">تسجيل مدرسة لأول مرة مع خيار التفعيل السحابي</span>
                </div>
              </button>

              <button
                onClick={() => { setOfflineModeActive(false); setDuplicateFound(null); setOnboardMode('existing'); }}
                className="p-5 sm:p-6 md:p-7 bg-slate-50 border-2 border-emerald-500 hover:border-emerald-600 rounded-[2rem] hover:bg-emerald-50/50 transition-all group flex flex-col items-center text-center gap-3 cursor-pointer shadow-sm hover:shadow-md"
              >
                <div className="p-3 sm:p-4 bg-emerald-100 rounded-2xl group-hover:scale-110 transition-transform">
                  <Cloud className="w-7 h-7 sm:w-8 sm:h-8 text-emerald-600" />
                </div>
                <div>
                  <span className="block font-black text-base sm:text-lg text-slate-900">استعادة مدرسة من السحابة</span>
                  <span className="text-xs text-slate-500 font-semibold mt-1">البحث بالاسم أو الإيميل أو رمز الاقتران</span>
                </div>
              </button>

              <button
                onClick={() => {
                  setOfflineModeActive(true);
                  setIsMachineActivated(false);
                  setDuplicateFound(null);
                  setOnboardMode('new');
                }}
                className="md:col-span-2 p-5 bg-gradient-to-l from-sky-50 via-white to-slate-50 border-2 border-dashed border-sky-400 hover:border-sky-600 rounded-[2rem] hover:bg-sky-50/70 transition-all group flex flex-col sm:flex-row items-center justify-between gap-4 cursor-pointer shadow-sm hover:shadow-md text-right"
              >
                <div className="flex items-center gap-3.5">
                  <div className="p-3.5 bg-sky-600 text-white rounded-2xl group-hover:scale-105 transition-transform shrink-0 shadow-sm">
                    <School className="w-7 h-7" />
                  </div>
                  <div>
                    <span className="block font-black text-base sm:text-lg text-slate-900">💻 الدخول والعمل كمستخدم مستقل (أوفلاين 100%)</span>
                    <span className="text-xs text-slate-600 font-bold mt-0.5 block">بدون كود ترخيص وبدون سحابة — جميع الصلاحيات المحلية (الطلاب، الكادر، الجدول، الطباعة) على هذا الحاسوب فقط</span>
                  </div>
                </div>
                <span className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-black shrink-0">
                  ابدأ أوفلاين ←
                </span>
              </button>
            </div>

            {onSwitchRole && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={onSwitchRole}
                  className="text-xs font-black text-slate-500 hover:text-indigo-600 underline underline-offset-4 cursor-pointer"
                >
                  ↩️ العودة إلى شاشة البوابات الرئيسية (الإدارة • الملاكات • المشرف • الأستاذ)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm overflow-y-auto p-4 dir-rtl text-right font-sans">
      <div className="min-h-full flex items-center justify-center py-6">
        <div className="bg-white rounded-[2.5rem] shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200 my-auto">

        {/* Modal Header */}
        <div className="bg-slate-50 px-6 py-5 text-slate-900 flex items-center justify-between border-b border-slate-200">
           <button 
             onClick={() => {
               setDuplicateFound(null);
               if (isOfflineStandalone && onSwitchRole) {
                 onSwitchRole();
               } else {
                 setOfflineModeActive(false);
                 setOnboardMode('selection');
               }
             }} 
             title={isOfflineStandalone ? 'العودة لبوابات الدخول' : 'رجوع'}
             className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-indigo-600 cursor-pointer transition-colors shadow-sm"
           >
              <ArrowLeft className="w-5 h-5 rotate-180" />
           </button>
           <div className="text-center flex-1">
              <h2 className="text-lg md:text-xl font-black text-slate-800">
                {offlineModeActive
                  ? 'تأسيس مدرستك المحلية — وضع المستخدم المستقل 💻'
                  : onboardMode === 'new'
                    ? 'تأسيس مدرسة جديدة (نظام منع التكرار)'
                    : 'استعادة مدرسة سابقة من السحابة'}
              </h2>
              <p className="text-xs text-slate-500 font-bold mt-0.5">
                {offlineModeActive
                  ? 'أدخل بيانات مدرستك الأساسية لفتح سطح المكتب فوراً — عمل محلي أوفلاين 100% بدون سحابة'
                  : onboardMode === 'new'
                    ? 'أدخل تفاصيل المدرسة للتحقق والتأسيس السحابي'
                    : 'ابحث بالاسم أو البريد أو رمز الاقتران لاستعادة بياناتك'}
              </p>
           </div>
           <div className="w-9" />
        </div>

        {/* Duplicate Warning Dialog Overlay */}
        {duplicateFound && (
          <div className="p-6 bg-amber-50 border-b border-amber-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-amber-200 rounded-xl text-amber-800 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-black text-amber-900 text-base">⚠️ تنبيه: تم العثور على مدرسة مسجلة مسبقاً!</h4>
                <p className="text-xs text-amber-800 font-bold mt-1">
                  توجد مدرسة بنفس هذا الاسم أو البريد مسجلة في السحابة. لمنع التكرار والحفاظ على تكامل البيانات، ننصح باستعادة هذه المدرسة مباشرة:
                </p>
                <div className="mt-3 p-3 bg-white rounded-xl border border-amber-300 text-xs font-bold text-slate-800 space-y-1">
                  <div>🏫 <span className="text-slate-500">اسم المدرسة:</span> {duplicateFound.name}</div>
                  <div>🆔 <span className="text-slate-500">المعرف السحابي:</span> {duplicateFound.id}</div>
                  <div>📧 <span className="text-slate-500">البريد:</span> {duplicateFound.admin_email}</div>
                  <div>👨‍🏫 <span className="text-slate-500">رمز المدرس:</span> <span className="font-mono text-indigo-600">{duplicateFound.pairing_code}</span></div>
                  {duplicateFound.student_pairing_code && (
                    <div>🎓 <span className="text-slate-500">رمز الطالب:</span> <span className="font-mono text-emerald-600">{duplicateFound.student_pairing_code}</span></div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => handleRestoreSchool(duplicateFound)}
                className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                <span>نعم، استعادة هذه المدرسة والربط بها فوراً ✅</span>
              </button>
              <button
                type="button"
                onClick={() => setDuplicateFound(null)}
                className="px-4 py-3 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-bold text-xs cursor-pointer transition-colors"
              >
                تعديل البيانات
              </button>
            </div>
          </div>
        )}

        {/* Form Content */}
        {onboardMode === 'new' && !duplicateFound ? (
          <form onSubmit={handleCreateNew} className="p-6 md:p-8 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-bold">
               <div className="space-y-1 md:col-span-2">
                  <label className="text-slate-600">اسم المدرسة الرسمي:</label>
                  <input 
                    required 
                    type="text" 
                    value={schoolName} 
                    onChange={e => setSchoolName(e.target.value)} 
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-indigo-600 outline-none text-slate-900 font-bold" 
                    placeholder="مثال: متوسطة كعب بن مالك المسائية للبنين" 
                  />
               </div>
               <div className="space-y-1">
                  <label className="text-slate-600">اسم المدير:</label>
                  <input 
                    required 
                    type="text" 
                    value={managerName} 
                    onChange={e => setManagerName(e.target.value)} 
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-indigo-600 outline-none text-slate-900" 
                    placeholder="الاسم الثلاثي واللقب" 
                  />
               </div>
               <div className="space-y-1">
                  <label className="text-slate-600">
                    {offlineModeActive ? 'البريد الإلكتروني (اختياري للعمل المحلي):' : 'البريد الإلكتروني الرسمي:'}
                  </label>
                  <input 
                    required={!offlineModeActive}
                    type="email" 
                    value={email} 
                    onChange={e => setEmail(e.target.value)} 
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-indigo-600 outline-none font-mono text-slate-900" 
                    placeholder={offlineModeActive ? 'اختياري — اتركه فارغاً إذا لا يوجد' : 'principal@school.edu.iq'} 
                  />
               </div>
               <div className="space-y-1">
                  <label className="text-slate-600">رمز دخول الإدارة (4 أرقام):</label>
                  <input 
                    required 
                    type="text" 
                    maxLength={4} 
                    value={passcode} 
                    onChange={e => setPasscode(e.target.value.replace(/\D/g,''))} 
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-indigo-600 outline-none text-center font-mono tracking-widest text-lg font-black" 
                    placeholder="1234" 
                  />
               </div>
               <div className="space-y-1">
                  <label className="text-slate-700 font-black">نوع ومرحلة المدرسة <span className="text-rose-600">*</span>:</label>
                  <select 
                    required
                    value={schoolStage} 
                    onChange={e => setSchoolStage(e.target.value as any)} 
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-900"
                  >
                    <option value="">-- اختر المرحلة (إلزامي) --</option>
                    <option value="primary">ابتدائية</option>
                    <option value="intermediate">متوسطة</option>
                    <option value="preparatory">إعدادية</option>
                    <option value="secondary">ثانوية</option>
                  </select>
               </div>
               <div className="space-y-1">
                  <label className="text-slate-700 font-black">جنس المدرسة <span className="text-rose-600">*</span>:</label>
                  <select 
                    required
                    value={schoolGender} 
                    onChange={e => setSchoolGender(e.target.value as any)} 
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-900"
                  >
                    <option value="">-- اختر الجنس (إلزامي) --</option>
                    <option value="boys">بنين</option>
                    <option value="girls">بنات</option>
                    <option value="mixed">مختلط</option>
                  </select>
               </div>
               <div className="space-y-1">
                  <label className="text-slate-700 font-black">نوع الدوام <span className="text-rose-600">*</span>:</label>
                  <select 
                    required
                    value={schoolShift} 
                    onChange={e => setSchoolShift(e.target.value as any)} 
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-900"
                  >
                    <option value="">-- اختر الدوام (إلزامي) --</option>
                    <option value="morning">صباحي</option>
                    <option value="evening">مسائي</option>
                  </select>
               </div>
               <div className="space-y-1">
                  <label className="text-slate-700 font-black">عدد الصفوف الصالحة للتدريس <span className="text-rose-600">*</span>:</label>
                  <input 
                    required
                    type="number"
                    min={1}
                    max={200}
                    value={totalClassroomsInput}
                    onChange={e => setTotalClassroomsInput(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-indigo-600 outline-none text-slate-900 font-black text-center"
                    placeholder="مثال: 12"
                  />
               </div>
               <div className="space-y-1">
                  <label className="text-slate-700 font-black">عدد الصفوف المستخدمة حالياً <span className="text-rose-600">*</span>:</label>
                  <input 
                    required
                    type="number"
                    min={0}
                    max={200}
                    value={usedClassroomsInput}
                    onChange={e => setUsedClassroomsInput(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-indigo-600 outline-none text-slate-900 font-black text-center"
                    placeholder="مثال: 10"
                  />
               </div>
               {totalClassroomsInput !== '' && usedClassroomsInput !== '' && (
                 <div className="md:col-span-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-black flex items-center justify-between">
                   <span>عدد الصفوف الخالية الصالحة للتدريس (محسوب تلقائياً):</span>
                   <span className="text-base font-mono px-2.5 py-0.5 rounded-lg bg-white border border-emerald-300">
                     {Math.max(0, (parseInt(totalClassroomsInput, 10) || 0) - (parseInt(usedClassroomsInput, 10) || 0))}
                   </span>
                 </div>
               )}
            </div>

            {/* License Activation Section (Hidden in Pure Offline Standalone Mode!) */}
            {offlineModeActive ? (
              <div className="p-3.5 bg-sky-50 border-2 border-sky-300 rounded-2xl flex items-center gap-2.5 text-xs font-black text-sky-950">
                <ShieldCheck className="w-5 h-5 text-sky-600 shrink-0" />
                <span>💻 وضع المستخدم المستقل: تعمل مدرستك محلياً على هذا الحاسوب فقط (أوفلاين 100% بدون سحابة وبدون كود ترخيص).</span>
              </div>
            ) : isMachineActivated ? (
              <div className="p-3.5 bg-emerald-50 border-2 border-emerald-400 rounded-2xl flex items-center gap-2 text-xs font-black text-emerald-900">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>✓ هذا الحاسوب مفعّل ومرخّص رسمياً بمنظومة The Principal</span>
              </div>
            ) : (
              <div className="p-4 bg-gradient-to-br from-slate-900 via-slate-950 to-indigo-950 border-2 border-amber-400/80 rounded-2xl text-white space-y-3 shadow-lg">
                <div className="flex items-center justify-between border-b border-amber-400/30 pb-2.5 gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-amber-400/20 text-amber-300 rounded-lg">
                      <Key className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-amber-300">ترخيص الربط السحابي (اختياري للعمل المحلي)</h4>
                      <p className="text-[10px] text-slate-300">يكفي إرسال اسم مدرستك عبر قناة الواتساب لاستلام الكود — يُربط بالحاسوب تلقائياً</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={openWhatsAppForLicense}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer transition-colors shadow-xs shrink-0"
                    title="طلب كود التفعيل عبر قناة الواتساب"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>قناة الواتساب 💬</span>
                  </button>
                </div>

                {/* License Key Input */}
                <div className="space-y-1">
                  <label className="text-[11px] font-black text-amber-200 block">
                    كود تفعيل الربط السحابي (اتركه فارغاً للبدء محلياً فوراً):
                  </label>
                  <input
                    type="text"
                    value={licenseKeyInput}
                    onChange={e => setLicenseKeyInput(e.target.value.toUpperCase())}
                    placeholder="BOSS-L1-XXXX-XXXX-XX (اختياري للعمل المحلي)"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border-2 border-amber-400/60 focus:border-amber-400 rounded-xl font-mono text-center text-sm font-black text-amber-300 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <p className="text-[10.5px] text-emerald-300 font-bold leading-relaxed">
                    🔒 عزل تام: بدون كود ترخيص يعمل البرنامج <strong>أوفلاين 100% على حاسوبك فقط</strong> دون أي اتصال بالسحابة. وعند إدخال كود الترخيص (BOSS-L1) يُربط بالحاسوب تلقائياً ويفعّل السحابة.
                  </p>
                </div>
              </div>
            )}

            {/* Calm Data Confirmation Checkbox */}
            <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-blue-50/80 border border-blue-200 text-slate-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acceptedDisclaimer}
                onChange={(e) => setAcceptedDisclaimer(e.target.checked)}
                required
                className="w-4 h-4 mt-0.5 rounded border-blue-400 text-blue-600 focus:ring-blue-500 shrink-0 cursor-pointer"
              />
              <span className="text-[11.5px] font-bold leading-relaxed">
                أؤكّد صحة بيانات المدرسة المدخلة وأوافق على استخدام المنظومة كأداة إدارية وتنظيمية مساعدة، مع العلم أن النسخة بدون ترخيص تعمل <strong>محلياً على هذا الحاسوب فقط (أوفلاين 100%)</strong>.
              </span>
            </label>

            <button 
              type="submit" 
              disabled={isLoading || !acceptedDisclaimer} 
              className="w-full mt-4 py-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-2xl font-black text-base shadow-xl transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              {isLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Sparkles className="w-5 h-5" />}
              <span>تأسيس المدرسة والبدء بالعمل 🚀</span>
            </button>
            <p className="text-center text-[11px] text-slate-400 font-bold">
              يعمل البرنامج محلياً بكامل طاقته ومميزاته، مع إمكانية تفعيل الربط السحابي لاحقاً
            </p>
          </form>
        ) : onboardMode === 'existing' ? (
          <div className="p-6 md:p-8 space-y-6">
            {/* If machine not activated, display activation helper (NO Hardware ID needed!) */}
            {!isMachineActivated && (
              <div className="p-3.5 bg-gradient-to-r from-slate-900 to-indigo-950 border-2 border-amber-400/80 rounded-2xl text-white space-y-2.5 text-xs shadow-md">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Key className="w-4 h-4 text-amber-300" />
                    <span className="font-black text-amber-300">ترخيص وتفعيل المنظومة (إلزامي للاستعادة):</span>
                  </div>
                  <button
                    type="button"
                    onClick={openWhatsAppForLicense}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[10px] font-black flex items-center gap-1 cursor-pointer shadow-xs shrink-0"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>طلب الكود 💬</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-300 font-bold leading-relaxed">
                  أدخل كود التفعيل المعتمد للمدرسة (BOSS-L1) لتثبيته تلقائياً عند الاستعادة:
                </p>
                <input
                  type="text"
                  value={licenseKeyInput}
                  onChange={e => setLicenseKeyInput(e.target.value.toUpperCase())}
                  placeholder="BOSS-L1-XXXX-XXXX-XX"
                  className="w-full px-3 py-2 bg-black/60 border border-amber-400 rounded-xl font-mono text-amber-300 text-xs placeholder:text-slate-500 focus:outline-none text-center"
                />
              </div>
            )}

            <form onSubmit={handleSearch} className="space-y-3">
              <label className="text-xs font-black text-slate-700">
                ابحث باسم المدرسة، البريد الإلكتروني، أو رمز الاقتران (المدرس/الطالب/المدير):
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="مثال: كعب بن مالك أو 922769 أو البريد..."
                    className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-emerald-600 outline-none font-bold text-sm text-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading || !searchQuery.trim()}
                  className="px-6 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-sm shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
                  <span>بحث</span>
                </button>
              </div>
            </form>

            {/* Results Section */}
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {searchResults.length > 0 ? (
                searchResults.map(school => (
                  <div 
                    key={school.id} 
                    className="p-4 bg-slate-50 hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-300 rounded-2xl transition-all space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="font-black text-slate-900 text-base">{school.name}</h4>
                        <div className="text-xs text-slate-500 font-semibold mt-0.5">
                          معرف المدرسة: <span className="font-mono text-slate-700 font-bold">{school.id}</span>
                          {school.admin_email && <span> • {school.admin_email}</span>}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => handleRestoreSchool(school)}
                        className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs shadow transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Cloud className="w-4 h-4" />
                        <span>استعادة هذه المدرسة ⚡</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs px-1 text-slate-500 font-bold">
                      <span className="flex items-center gap-1.5 text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                        <Lock className="w-3.5 h-3.5" />
                        <span>الرموز والبيانات مشفرة ومحمية بكود التفعيل 🔒</span>
                      </span>
                      <span className="text-[11px] text-slate-400">يلزم إدخال كود الترخيص للاستعادة</span>
                    </div>
                  </div>
                ))
              ) : hasSearched && !isLoading ? (
                <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200">
                  <p className="text-sm font-bold text-slate-500">لم يتم العثور على مدرسة مطابقة في السحابة.</p>
                  <p className="text-xs text-slate-400 mt-1">تأكد من كتابة الاسم أو البريد أو رمز الاقتران بشكل صحيح.</p>
                </div>
              ) : null}
            </div>

            <p className="text-center text-[10px] text-slate-400 font-bold">
              استعادة المدرسة تسحب تلقائياً الطلاب والأساتذة والجدول والدرجات من السحابة دون الحاجة لأي إدخال يدوي
            </p>
          </div>
        ) : null}

      </div>
      </div>
    </div>
  );
};
