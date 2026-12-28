import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  GraduationCap,
  KeyRound,
  Lock,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Unlock,
  Users,
  X
} from 'lucide-react';
import { AppConfig, Student } from '../types';
import {
  sortGradesList,
  sortSectionsAlphabetically,
  standardizeGradeName,
  standardizeSectionName
} from '../utils/syncEngine';
import {
  buildStudentPersonalQrPayload,
  ensureStudentAccessCodes,
  getRequireStudentPersonalCode,
  regenerateSingleStudentCode,
  resolveStudentDisplayName,
  setRequireStudentPersonalCode,
  StudentAccessCodeRecord,
  syncStudentAccessCodesToCloud
} from '../utils/studentAccessCodes';
import { printElement } from '../utils/printHelper';
import { QrCodeSvg } from './QrCodeSvg';
import { isDesktopActivated } from '../utils/licenseService';
import { LicenseModal } from './LicenseModal';

interface StudentAccessCodesHubProps {
  students: Student[];
  config: AppConfig;
  onBackToMain: () => void;
}

export const StudentAccessCodesHub: React.FC<StudentAccessCodesHubProps> = ({
  students,
  config,
  onBackToMain
}) => {
  const activeSchoolId = (config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01').trim();
  const [isActivated, setIsActivated] = useState<boolean>(() => isDesktopActivated());
  const [showLicenseModal, setShowLicenseModal] = useState<boolean>(false);
  const isOfflineLocalSchool = !isActivated || !activeSchoolId || activeSchoolId === 'school_01' || activeSchoolId.startsWith('SCH-LOCAL-');

  const requireSubscriptionForCodes = () => {
    setStatusBanner({
      type: 'info',
      text: '🔒 فعّل الاشتراك (كود الربط السحابي) لرؤية ونسخ وطباعة أكواد وباركودات الطلبة وربطها بتطبيق الطالب.'
    });
    setShowLicenseModal(true);
  };

  const activeStudents = useMemo(
    () =>
      students.filter(
        s => !s.status || ['مستمر', 'active', 'نشط', 'muted'].includes(String(s.status).trim())
      ),
    [students]
  );

  const [vault, setVault] = useState<Record<string, StudentAccessCodeRecord>>({});
  const [requirePersonalCode, setRequirePersonalCodeState] = useState<boolean>(() =>
    getRequireStudentPersonalCode(activeSchoolId)
  );
  const [selectedGrade, setSelectedGrade] = useState<string>('الكل');
  const [selectedSection, setSelectedSection] = useState<string>('الكل');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Single student QR preview modal
  const [previewStudent, setPreviewStudent] = useState<Student | null>(null);

  // Printable A4 sheet modal
  const [printTargets, setPrintTargets] = useState<Student[] | null>(null);
  const [printQrDataMap, setPrintQrDataMap] = useState<Record<string, string>>({});
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);

  // Ensure every active student has a stable unique code automatically
  useEffect(() => {
    if (!activeSchoolId) return;
    const { vault: ensured } = ensureStudentAccessCodes(activeSchoolId, activeStudents);
    setVault(ensured);
    setRequirePersonalCodeState(getRequireStudentPersonalCode(activeSchoolId));
  }, [activeSchoolId, activeStudents]);

  const uniqueGrades = useMemo(() => {
    const set = new Set<string>();
    activeStudents.forEach(s => set.add(standardizeGradeName(s.currentGrade || 'الأول المتوسط')));
    return sortGradesList(Array.from(set));
  }, [activeStudents]);

  const uniqueSections = useMemo(() => {
    const set = new Set<string>();
    activeStudents
      .filter(s => selectedGrade === 'الكل' || standardizeGradeName(s.currentGrade || '') === selectedGrade)
      .forEach(s => set.add(standardizeSectionName(s.section || 'أ')));
    return sortSectionsAlphabetically(Array.from(set));
  }, [activeStudents, selectedGrade]);

  const sectionCount = useMemo(() => {
    const keys = new Set<string>();
    activeStudents.forEach(s =>
      keys.add(`${standardizeGradeName(s.currentGrade || '')}|${standardizeSectionName(s.section || 'أ')}`)
    );
    return keys.size;
  }, [activeStudents]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeStudents
      .filter(s => {
        const g = standardizeGradeName(s.currentGrade || 'الأول المتوسط');
        const sec = standardizeSectionName(s.section || 'أ');
        if (selectedGrade !== 'الكل' && g !== selectedGrade) return false;
        if (selectedSection !== 'الكل' && sec !== selectedSection) return false;
        if (q) {
          const name = resolveStudentDisplayName(s).toLowerCase();
          const code = (vault[s.id]?.code || '').toLowerCase();
          const rec = String(s.recordNumber || '').toLowerCase();
          if (!name.includes(q) && !code.includes(q) && !rec.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => resolveStudentDisplayName(a).localeCompare(resolveStudentDisplayName(b), 'ar'));
  }, [activeStudents, selectedGrade, selectedSection, searchQuery, vault]);

  const handleGenerateMissing = () => {
    const { vault: updated, newlyCreatedCount } = ensureStudentAccessCodes(activeSchoolId, activeStudents);
    setVault(updated);
    setStatusBanner({
      type: 'success',
      text:
        newlyCreatedCount > 0
          ? `✨ تم توليد ${newlyCreatedCount} كود فريد جديد للطلبة غير المرمّزين مع الحفاظ على جميع الأكواد السابقة.`
          : '✅ جميع الطلبة المستمرين لديهم أكواد فريدة ثابتة بالفعل.'
    });
  };

  const handleRegenerateOne = (student: Student) => {
    const name = resolveStudentDisplayName(student);
    if (!confirm(`هل تريد إصدار كود وباركود جديد للطالب «${name}»؟\nسيتم إلغاء الكود القديم بعد المزامنة مع السحابة.`)) {
      return;
    }
    const nextVault = regenerateSingleStudentCode(activeSchoolId, student);
    setVault(nextVault);
    setStatusBanner({
      type: 'info',
      text: `🔄 تم تجديد كود الطالب «${name}» إلى (${nextVault[student.id]?.code}). اضغط «حفظ ومزامنة للسحابة» لاعتماده على الهواتف.`
    });
  };

  const handleToggleLock = () => {
    const next = !requirePersonalCode;
    setRequirePersonalCodeState(next);
    setRequireStudentPersonalCode(activeSchoolId, next);
    setStatusBanner({
      type: 'info',
      text: next
        ? '🔒 تم تفعيل خيار قفل الدرجات والغيابات بالكود الشخصي فقط — اضغط «حفظ ومزامنة للسحابة» لتطبيقه على هواتف الطلبة.'
        : '🔓 تم فتح الوضع المرن (كود المدرسة الموحد مع دعم التفعيل الاختياري بالباركود الشخصي) — اضغط «حفظ ومزامنة للسحابة» لتطبيقه.'
    });
  };

  const handleSyncCloud = async () => {
    setIsSyncingCloud(true);
    setStatusBanner(null);
    const { vault: ensured } = ensureStudentAccessCodes(activeSchoolId, activeStudents);
    setVault(ensured);
    const res = await syncStudentAccessCodesToCloud(activeSchoolId, activeStudents, ensured, requirePersonalCode);
    setIsSyncingCloud(false);
    setStatusBanner({
      type: res.success ? 'success' : 'error',
      text: res.message
    });
  };

  const handleCopyCode = (studentId: string, code: string) => {
    try {
      navigator.clipboard.writeText(code);
      setCopiedId(studentId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {}
  };

  const openPrintCards = async (targets: Student[]) => {
    if (!targets.length) {
      alert('لا يوجد طلبة للطباعة ضمن الفلتر الحالي.');
      return;
    }
    setIsPreparingPrint(true);
    setPrintTargets(targets);
    const map: Record<string, string> = {};
    for (const std of targets) {
      const code = vault[std.id]?.code || '---';
      const payload = buildStudentPersonalQrPayload(config, std, code);
      try {
        map[std.id] = await QRCode.toDataURL(payload, {
          width: 170,
          margin: 1,
          color: { dark: '#0f172a', light: '#ffffff' }
        });
      } catch {
        map[std.id] = '';
      }
    }
    setPrintQrDataMap(map);
    setIsPreparingPrint(false);
  };

  const handleExecutePrint = () => {
    const titleLabel =
      selectedGrade !== 'الكل'
        ? `بطاقات أكواد الطلبة - ${selectedGrade} ${selectedSection !== 'الكل' ? `(${selectedSection})` : ''}`
        : `بطاقات أكواد وباركود الطلبة - ${config.schoolName || 'المدرسة'}`;
    printElement('student-codes-a4-sheet', {
      title: titleLabel,
      orientation: 'portrait'
    });
  };

  const codedCount = activeStudents.filter(s => Boolean(vault[s.id]?.code)).length;

  return (
    <div className="max-w-7xl mx-auto px-4 py-5 space-y-5 dir-rtl">
      {/* Radiant Clean Header Card */}
      <div className="bg-white border border-blue-200/80 rounded-3xl p-5 shadow-md space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
              <QrCode className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-black mb-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>المرحلة الثانية • نظام البطاقات الفريدة الآمن للطلبة وأولياء الأمور</span>
              </div>
              <h1 className="text-xl md:text-2xl font-black text-slate-900">
                بوابة أكواد وباركود الطلبة
              </h1>
              <p className="text-xs font-bold text-slate-500 mt-0.5">
                رمز وصول فريد وثابت لكل طالب + باركود QR للتفعيل بمسحة واحدة + طباعة بطاقات A4 لكل شعبة (بدون استخدام رقم البطاقة الوطنية)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleGenerateMissing}
              className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-blue-50 text-slate-800 border border-slate-200 text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <Sparkles className="w-4 h-4 text-blue-600" />
              <span>توليد الناقص</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isOfflineLocalSchool) {
                  requireSubscriptionForCodes();
                  return;
                }
                openPrintCards(filteredStudents);
              }}
              disabled={filteredStudents.length === 0}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة بطاقات A4 ({filteredStudents.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isOfflineLocalSchool) {
                  requireSubscriptionForCodes();
                  return;
                }
                handleSyncCloud();
              }}
              disabled={isSyncingCloud}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer transition-all"
            >
              {isSyncingCloud ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              <span>{isSyncingCloud ? 'جاري المزامنة...' : 'حفظ ومزامنة للسحابة ☁️'}</span>
            </button>

            <button
              type="button"
              onClick={onBackToMain}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black flex items-center gap-1 cursor-pointer transition-all"
            >
              <ArrowRight className="w-4 h-4" />
              <span>الرئيسية</span>
            </button>
          </div>
        </div>

        {/* 4 Balanced KPI & Policy Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-500">الطلبة المستمرون</div>
              <div className="text-xl font-mono font-black text-slate-900 mt-0.5">{activeStudents.length}</div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-500">أكواد مولّدة جاهزة</div>
              <div className="text-xl font-mono font-black text-emerald-700 mt-0.5">{codedCount}</div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-500">الشعب الدراسية</div>
              <div className="text-xl font-mono font-black text-indigo-700 mt-0.5">{sectionCount}</div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleLock}
            className={`p-3.5 rounded-2xl border-2 text-right flex items-center justify-between transition-all cursor-pointer ${
              requirePersonalCode
                ? 'bg-amber-50 border-amber-400 shadow-xs'
                : 'bg-slate-50/80 hover:bg-slate-100 border-slate-200'
            }`}
            title="تفعيل أو إيقاف قفل عرض الدرجات والغيابات الشخصية بالكود الفريد للطالب"
          >
            <div>
              <div className="text-[11px] font-bold text-slate-600">قفل الدرجات والغيابات</div>
              <div className={`text-xs font-black mt-1 ${requirePersonalCode ? 'text-amber-800' : 'text-slate-700'}`}>
                {requirePersonalCode ? 'مُفعّل بالكود الفريد 🔒' : 'مرن (اختياري) 🔓'}
              </div>
            </div>
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                requirePersonalCode ? 'bg-amber-200 text-amber-900' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {requirePersonalCode ? <Lock className="w-5 h-5" /> : <Unlock className="w-5 h-5" />}
            </div>
          </button>
        </div>

        {/* Status Banner */}
        {statusBanner && (
          <div
            className={`p-3 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 border ${
              statusBanner.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : statusBanner.type === 'error'
                  ? 'bg-rose-50 text-rose-900 border-rose-200'
                  : 'bg-blue-50 text-blue-900 border-blue-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="بحث باسم الطالب، الكود الفريد (مثل K7M-492)، أو رقم القيد..."
            className="w-full pr-10 pl-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-blue-500 outline-none text-xs font-bold text-slate-900"
          />
        </div>

        <div className="md:col-span-3">
          <select
            value={selectedGrade}
            onChange={e => {
              setSelectedGrade(e.target.value);
              setSelectedSection('الكل');
            }}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-black text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="الكل">جميع الصفوف</option>
            {uniqueGrades.map(g => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={selectedSection}
            onChange={e => setSelectedSection(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-black text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="الكل">جميع الشعب</option>
            {uniqueSections.map(sec => (
              <option key={sec} value={sec}>
                شعبة ({sec})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 text-left">
          <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 text-xs font-black">
            <span>النتائج:</span>
            <span className="font-mono">{filteredStudents.length}</span>
          </span>
        </div>
      </div>

      {/* Students Codes Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white font-black">
                <th className="py-3 px-3 text-center w-12">ت</th>
                <th className="py-3 px-3">اسم الطالب</th>
                <th className="py-3 px-3 text-center">الصف والشعبة</th>
                <th className="py-3 px-3 text-center">الكود الفريد الثابت</th>
                <th className="py-3 px-3 text-center">الباركود والتحكم</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-bold">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    لا يوجد طلاب مطابقون لخيارات البحث أو الفلترة الحالية.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((std, idx) => {
                  const fullName = resolveStudentDisplayName(std);
                  const entry = vault[std.id];
                  const code = entry?.code || '---';
                  const g = standardizeGradeName(std.currentGrade || 'الأول المتوسط');
                  const sec = standardizeSectionName(std.section || 'أ');

                  return (
                    <tr key={std.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-2.5 px-3 text-center font-mono text-slate-500">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-black text-slate-900">{fullName}</td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 text-[11px] font-black">
                          {g} ({sec})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {isOfflineLocalSchool ? (
                          <button
                            type="button"
                            onClick={requireSubscriptionForCodes}
                            className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 border border-amber-400/50 rounded-xl px-3 py-1.5 text-amber-300 text-[11px] font-black cursor-pointer"
                            title="فعّل الاشتراك لرؤية كود الطالب"
                          >
                            <Lock className="w-3.5 h-3.5 text-amber-400" />
                            <span>فعّل الاشتراك لرؤية الكود</span>
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 bg-blue-50 border border-blue-200 rounded-xl px-3 py-1">
                            <span className="font-mono font-black text-sm tracking-widest text-blue-900 dir-ltr">
                              {code}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyCode(std.id, code)}
                              title="نسخ الكود"
                              className="p-1 rounded-md hover:bg-blue-200/60 text-blue-700 cursor-pointer"
                            >
                              {copiedId === std.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (isOfflineLocalSchool) {
                                requireSubscriptionForCodes();
                                return;
                              }
                              setPreviewStudent(std);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>باركود QR</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isOfflineLocalSchool) {
                                requireSubscriptionForCodes();
                                return;
                              }
                              openPrintCards([std]);
                            }}
                            title="طباعة بطاقة هذا الطالب فقط"
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isOfflineLocalSchool) {
                                requireSubscriptionForCodes();
                                return;
                              }
                              handleRegenerateOne(std);
                            }}
                            title="إصدار كود جديد وإلغاء القديم"
                            className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Single Student Live QR Preview Modal (for direct scanning off laptop screen) */}
      {previewStudent && (
        <div
          onClick={() => setPreviewStudent(null)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border-2 border-blue-200 space-y-4 text-center"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="text-right">
                <h3 className="text-base font-black text-slate-900">بطاقة الدخول الشخصي للطالب</h3>
                <p className="text-[11px] font-bold text-slate-500">امسح الباركود من تطبيق الطالب للتفعيل الفوري</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewStudent(null)}
                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-3">
              <div className="text-base font-black text-slate-900">
                {resolveStudentDisplayName(previewStudent)}
              </div>
              <div className="text-xs font-bold text-blue-800 mt-0.5">
                {standardizeGradeName(previewStudent.currentGrade || '')} — شعبة ({standardizeSectionName(previewStudent.section || 'أ')})
              </div>
            </div>

            <div className="flex justify-center py-2">
              <QrCodeSvg
                value={buildStudentPersonalQrPayload(
                  config,
                  previewStudent,
                  vault[previewStudent.id]?.code || ''
                )}
                size={210}
              />
            </div>

            <div className="bg-slate-900 text-amber-300 rounded-2xl py-2.5 px-4 font-mono font-black text-2xl tracking-[0.2em] dir-ltr">
              {vault[previewStudent.id]?.code || '---'}
            </div>

            <p className="text-[11px] font-bold text-slate-500 leading-relaxed">
              هذا الرمز فريد وثابت خاص بالطالب فقط — تذكّر الضغط على «حفظ ومزامنة للسحابة» مرة واحدة بعد توليد الأكواد.
            </p>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const target = previewStudent;
                  setPreviewStudent(null);
                  openPrintCards([target]);
                }}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة هذه البطاقة</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewStudent(null)}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-black text-xs cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* A4 Printable Cut-out Cards Sheet Modal */}
      {printTargets && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-300 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black">معاينة وطباعة بطاقات أكواد الطلبة (ورق A4 للقص والتوزيع)</h3>
                <p className="text-[11px] text-slate-300 font-bold">
                  عدد البطاقات الجاهزة للطباعة: {printTargets.length} بطاقة
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isPreparingPrint}
                  onClick={handleExecutePrint}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-4 h-4" />
                  <span>{isPreparingPrint ? 'جاري تجهيز الباركود...' : 'طباعة الآن A4 🖨️'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintTargets(null)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 bg-slate-100">
              {isPreparingPrint ? (
                <div className="py-16 text-center text-slate-600 font-black text-sm flex flex-col items-center gap-3">
                  <RefreshCw className="w-8 h-8 text-blue-600 animate-spin" />
                  <span>جاري توليد رموز QR عالية الدقة للبطاقات...</span>
                </div>
              ) : (
                <div id="student-codes-a4-sheet" className="bg-white p-4 rounded-2xl shadow-sm" dir="rtl">
                  <div className="text-center border-b-2 border-slate-900 pb-2 mb-4">
                    <div className="text-sm font-black text-slate-900">
                      {config.schoolName || 'المدرسة الذكية'} — بطاقات الدخول والباركود الشخصي للطلبة
                    </div>
                    <div className="text-[11px] font-bold text-slate-600 mt-0.5">
                      {selectedGrade !== 'الكل'
                        ? `${selectedGrade} ${selectedSection !== 'الكل' ? `— شعبة (${selectedSection})` : ''}`
                        : 'جميع الشعب المحددة'}{' '}
                      • يُقص كل مربع ويُسلّم للطالب أو ولي الأمر
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {printTargets.map(std => {
                      const fullName = resolveStudentDisplayName(std);
                      const code = vault[std.id]?.code || '---';
                      const g = standardizeGradeName(std.currentGrade || 'الأول المتوسط');
                      const sec = standardizeSectionName(std.section || 'أ');
                      const qrImg = printQrDataMap[std.id];

                      return (
                        <div
                          key={std.id}
                          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                          className="border-2 border-dashed border-slate-400 rounded-xl p-3 flex items-center justify-between gap-3 bg-white"
                        >
                          <div className="flex-1 min-w-0 space-y-1.5 text-right">
                            <div className="text-[10px] font-black text-blue-800 truncate">
                              {config.schoolName || 'المدرسة الذكية'}
                            </div>
                            <div className="text-xs font-black text-slate-950 leading-snug">
                              {fullName}
                            </div>
                            <div className="text-[10.5px] font-bold text-slate-700">
                              {g} — شعبة ({sec})
                            </div>
                            <div className="inline-block bg-slate-900 text-white px-2.5 py-1 rounded-lg font-mono font-black text-sm tracking-widest dir-ltr">
                              {code}
                            </div>
                            <div className="text-[9px] font-bold text-slate-500 leading-tight">
                              امسح الباركود من تطبيق الطالب للتفعيل التلقائي وعرض الدرجات والغيابات
                            </div>
                          </div>

                          <div className="shrink-0 bg-white p-1 border border-slate-300 rounded-lg">
                            {qrImg ? (
                              <img src={qrImg} alt={code} className="w-24 h-24 block" />
                            ) : (
                              <div className="w-24 h-24 bg-slate-100" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showLicenseModal && (
        <LicenseModal
          isOpen={showLicenseModal}
          onClose={() => setShowLicenseModal(false)}
          onActivated={() => {
            setIsActivated(true);
            setShowLicenseModal(false);
          }}
        />
      )}
    </div>
  );
};
