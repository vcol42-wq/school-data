import React, { useState, useEffect, useMemo } from 'react';
import {
  Building2,
  Users,
  RefreshCw,
  Printer,
  ShieldCheck,
  Search,
  KeyRound,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  ArrowRight,
  Cloud,
  BookOpen,
  UserCheck,
  X,
  FlaskConical,
  Layers,
  Smartphone,
  Copy,
  QrCode,
  Power,
  BarChart3
} from 'lucide-react';
import QRCode from 'qrcode';
import { APP_EDITION_LABEL } from '../constants/version';
import { SchoolTier } from '../types';
import {
  IRAQ_ORG_HIERARCHY,
  OrgScopeLevel,
  fetchDynamicSubDirectorates,
  findDistrictByCode,
  findGovernorateByCode,
  resolveOrgStampFromCodes
} from '../data/iraqOrgHierarchy';
import { parseOrgStampFromKey } from '../utils/licenseService';
import {
  CloudStaffingSnapshot,
  AutoSettlementPlan,
  DirectorateExecutiveStatistics,
  aggregateDirectorateStatistics,
  buildSimulationStaffingPool,
  fetchCloudDirectorateStaffing,
  generateCloudAutoSettlementPlan,
  manageDirectorateMobileCode
} from '../utils/directorateCloudSync';
import { printElement } from '../utils/printHelper';

interface SimpleCloudDirectorateViewProps {
  initialPoolMode?: SchoolTier;
  initialPoolPin?: string;
  onBackToApp: () => void;
  onSwitchToAdvanced?: () => void;
  isStandaloneDirectorate?: boolean;
}

export const SimpleCloudDirectorateView: React.FC<SimpleCloudDirectorateViewProps> = ({
  initialPoolMode = 'secondary',
  initialPoolPin,
  onBackToApp,
  isStandaloneDirectorate = true
}) => {
  const defaultPin = (initialPoolPin || '').trim().toUpperCase();
  const [poolPin, setPoolPin] = useState<string>(defaultPin);
  const [pinInput, setPinInput] = useState<string>(defaultPin);
  const [showPinSwitch, setShowPinSwitch] = useState<boolean>(!defaultPin);

  const [activePool, setActivePool] = useState<SchoolTier>(initialPoolMode);
  const [scopeLevel, setScopeLevel] = useState<OrgScopeLevel>(() => {
    const stamp = defaultPin ? parseOrgStampFromKey(defaultPin) : null;
    return stamp?.scopeLevel || 'national';
  });
  const [scopeGovCode, setScopeGovCode] = useState<string>(() => {
    const stamp = defaultPin ? parseOrgStampFromKey(defaultPin) : null;
    return stamp?.governorateCode || 'ALL';
  });
  const [scopeDistCode, setScopeDistCode] = useState<string>(() => {
    const stamp = defaultPin ? parseOrgStampFromKey(defaultPin) : null;
    return stamp?.districtCode || 'ALL';
  });
  const [poolLabel, setPoolLabel] = useState<string>(() => {
    const stamp = defaultPin ? parseOrgStampFromKey(defaultPin) : null;
    const base = initialPoolMode === 'primary' ? 'الملاك الابتدائي المعزول' : 'الملاك الثانوي الموحد';
    return stamp ? `${base} — ${stamp.scopeLabelAr}` : base;
  });
  const [cloudSchools, setCloudSchools] = useState<CloudStaffingSnapshot[]>([]);
  const [dynamicOrgVersion, setDynamicOrgVersion] = useState<number>(0);
  const [dataSourceMode, setDataSourceMode] = useState<'cloud' | 'simulation'>('cloud');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<string>('');

  // 6 Clean Tabs (including Urgent Need Matrix + Automated Ministerial Settlement + Comprehensive Statistics!)
  const [activeTab, setActiveTab] = useState<'schools' | 'subjects' | 'teachers' | 'urgent_matrix' | 'auto_settlement' | 'analytics'>('schools');

  // Automated Settlement State (Approved/Deferred status per proposal)
  const [settlementDecisions, setSettlementDecisions] = useState<Record<string, 'approved' | 'deferred'>>({});
  const [autoSettlementActive, setAutoSettlementActive] = useState<boolean>(true);

  // Click-through Selected School Detail Modal
  const [selectedSchoolDetail, setSelectedSchoolDetail] = useState<CloudStaffingSnapshot | null>(null);

  // Mobile Team Multi-Device Code & QR Modal State
  const [showMobileCodeModal, setShowMobileCodeModal] = useState<boolean>(false);
  const [mobileCodeLoading, setMobileCodeLoading] = useState<boolean>(false);
  const [mobileAccessCode, setMobileAccessCode] = useState<string>('');
  const [mobileCodeEnabled, setMobileCodeEnabled] = useState<boolean>(true);
  const [mobileCodeUpdatedAt, setMobileCodeUpdatedAt] = useState<string>('');
  const [mobileCodeError, setMobileCodeError] = useState<string | null>(null);
  const [mobileQrDataUrl, setMobileQrDataUrl] = useState<string>('');
  const [mobileCodeCopied, setMobileCodeCopied] = useState<boolean>(false);

  const loadOrManageMobileCode = async (action: 'get' | 'rotate' | 'disable' | 'enable' = 'get') => {
    if (!poolPin) {
      setMobileCodeError('يرجى الدخول بمفتاح الملاك الرئيسي أولاً.');
      return;
    }
    setMobileCodeLoading(true);
    setMobileCodeError(null);
    try {
      const res = await manageDirectorateMobileCode(poolPin, action);
      if (!res.authorized) {
        setMobileCodeError(res.error || 'تعذر جلب كود ربط الهواتف.');
        return;
      }
      setMobileAccessCode(res.mobileAccessCode);
      setMobileCodeEnabled(res.mobileCodeEnabled);
      setMobileCodeUpdatedAt(res.updatedAt);
      if (res.mobileAccessCode) {
        const qrPayload = JSON.stringify({
          type: 'directorate_staffing',
          pool: res.pool || activePool,
          code: res.mobileAccessCode
        });
        const dataUrl = await QRCode.toDataURL(qrPayload, {
          width: 240,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' }
        });
        setMobileQrDataUrl(dataUrl);
      }
    } finally {
      setMobileCodeLoading(false);
    }
  };

  // Filters (including cascading Governorate & Sub-Directorate filters for Governorate/National scopes!)
  const [selectedGovFilter, setSelectedGovFilter] = useState<string>('all');
  const [selectedDistrictFilter, setSelectedDistrictFilter] = useState<string>('all');
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('all');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'urgent' | 'vacancy' | 'surplus' | 'balanced'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const rawPoolSchools = useMemo<CloudStaffingSnapshot[]>(() => {
    if (dataSourceMode === 'simulation') {
      return buildSimulationStaffingPool(activePool);
    }
    return cloudSchools;
  }, [dataSourceMode, cloudSchools, activePool]);

  // Sub-Directorate / Governorate organizational breakdown computed directly from loaded schools
  const orgBreakdownCards = useMemo(() => {
    if (scopeLevel === 'district' || rawPoolSchools.length === 0) return [];
    const map = new Map<
      string,
      {
        code: string;
        label: string;
        schoolsCount: number;
        teachersTotal: number;
        surplusCount: number;
        vacancyCount: number;
        urgentCount: number;
      }
    >();

    rawPoolSchools.forEach((s) => {
      const govCode = (s.governorate_code || '').trim().toUpperCase();
      const distCode = (s.district_code || '').trim().toUpperCase();
      const isGovBreakdown = scopeLevel === 'national' && selectedGovFilter === 'all';
      const key = isGovBreakdown
        ? (govCode || s.directorate || 'UNASSIGNED')
        : (distCode || s.district || 'UNASSIGNED');

      const label = isGovBreakdown
        ? (findGovernorateByCode(govCode)?.shortNameAr || s.directorate || 'غير محددة المحافظة')
        : (findDistrictByCode(govCode || scopeGovCode, distCode)?.nameAr || s.district || 'غير محدد القسم');

      const cur = map.get(key) || {
        code: key,
        label,
        schoolsCount: 0,
        teachersTotal: 0,
        surplusCount: 0,
        vacancyCount: 0,
        urgentCount: 0
      };
      cur.schoolsCount += 1;
      cur.teachersTotal += Number(s.teachers_total || 0);
      cur.surplusCount += Number(s.surplus_subjects_count || 0);
      cur.vacancyCount += Number(s.vacancy_subjects_count || 0);
      const schoolUrgents = (s.subject_summary || []).filter(
        (sub) => Boolean(sub.urgent_need || Number(sub.unassigned_lessons || 0) > 0)
      ).length;
      cur.urgentCount += schoolUrgents;
      map.set(key, cur);
    });

    return Array.from(map.values()).sort((a, b) => b.urgentCount - a.urgentCount || b.schoolsCount - a.schoolsCount);
  }, [rawPoolSchools, scopeLevel, selectedGovFilter, scopeGovCode, dynamicOrgVersion]);

  // Dynamic Sub-Directorate dropdown options: merge live Supabase `org_units` + any sub-directorates present on loaded schools
  const availableSubDirectorateOptions = useMemo(() => {
    const activeGd = selectedGovFilter !== 'all' ? selectedGovFilter : scopeGovCode;
    const map = new Map<string, string>();
    const fromCache = findGovernorateByCode(activeGd)?.districts || [];
    fromCache.forEach((d) => map.set(d.code, d.nameAr));
    rawPoolSchools.forEach((s) => {
      const sGov = (s.governorate_code || '').trim().toUpperCase();
      if (activeGd && activeGd !== 'ALL' && sGov && sGov !== activeGd) return;
      const dCode = (s.district_code || '').trim().toUpperCase();
      if (dCode && !map.has(dCode)) {
        map.set(dCode, s.district || dCode);
      }
    });
    return Array.from(map.entries()).map(([code, nameAr]) => ({ code, nameAr }));
  }, [selectedGovFilter, scopeGovCode, rawPoolSchools, dynamicOrgVersion]);

  // Scoped schools after cascading Governorate / Sub-Directorate filter
  const schools = useMemo<CloudStaffingSnapshot[]>(() => {
    return rawPoolSchools.filter((s) => {
      if (scopeLevel === 'national' && selectedGovFilter !== 'all') {
        const gCode = (s.governorate_code || '').trim().toUpperCase();
        if (gCode !== selectedGovFilter && (s.directorate || 'UNASSIGNED') !== selectedGovFilter) return false;
      }
      if ((scopeLevel === 'governorate' || scopeLevel === 'national') && selectedDistrictFilter !== 'all') {
        const dCode = (s.district_code || '').trim().toUpperCase();
        if (dCode !== selectedDistrictFilter && (s.district || 'UNASSIGNED') !== selectedDistrictFilter) return false;
      }
      return true;
    });
  }, [rawPoolSchools, scopeLevel, selectedGovFilter, selectedDistrictFilter]);

  const loadFromCloud = async (pinToUse: string) => {
    const clean = (pinToUse || '').trim().toUpperCase();
    if (!clean) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchCloudDirectorateStaffing(clean);
      if (!res.authorized) {
        setErrorMsg(res.error || 'تعذر التحقق من مفتاح الملاك.');
        setCloudSchools([]);
        return;
      }
      setPoolPin(clean);
      const keyStamp = parseOrgStampFromKey(clean);
      const resolvedScope: OrgScopeLevel = res.scopeLevel || keyStamp?.scopeLevel || 'national';
      const resolvedGov = (res.governorateCode || keyStamp?.governorateCode || 'ALL').toUpperCase();
      const resolvedDist = (res.districtCode || keyStamp?.districtCode || 'ALL').toUpperCase();
      setScopeLevel(resolvedScope);
      setScopeGovCode(resolvedGov);
      setScopeDistCode(resolvedDist);
      setSelectedGovFilter('all');
      setSelectedDistrictFilter('all');

      if (res.pool) {
        setActivePool(res.pool);
        const fallbackStamp = resolveOrgStampFromCodes(resolvedGov, resolvedDist, true);
        const baseTitle = res.pool === 'primary' ? 'الملاك الابتدائي المعزول' : 'الملاك الثانوي الموحد';
        setPoolLabel(res.label || `${baseTitle} — ${fallbackStamp.scopeLabelAr}`);
      }
      setCloudSchools(res.schools);
      setDataSourceMode('cloud');
      setLastFetchedAt(res.fetchedAt || new Date().toISOString());
      setShowPinSwitch(false);

      // Refresh live dynamic sub-directorates from Supabase `org_units`
      fetchDynamicSubDirectorates(resolvedGov !== 'ALL' ? resolvedGov : undefined).then(() => {
        setDynamicOrgVersion((v) => v + 1);
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDynamicSubDirectorates().then(() => {
      setDynamicOrgVersion((v) => v + 1);
    });
    if (defaultPin) {
      loadFromCloud(defaultPin);
    }
  }, [defaultPin]);

  // All flattened subject rows across schools (including Urgent Need & Cross-Specialization Coverage from School Schedule!)
  const allSubjectRows = useMemo(() => {
    const rows: {
      schoolId: string;
      schoolName: string;
      shift: string;
      gender: string;
      subject: string;
      teachersCount: number;
      requiredLessons: number;
      availableQuota: number;
      assignedLessons: number;
      diffHours: number;
      status: 'balanced' | 'surplus' | 'vacancy';
      unassignedLessons: number;
      coveredByOtherSpecLessons: number;
      urgentNeed: boolean;
      urgentNeedLabel: string;
    }[] = [];

    schools.forEach((s) => {
      (s.subject_summary || []).forEach((sub) => {
        const unassigned = Number(sub.unassigned_lessons || 0);
        const coveredOther = Number(sub.covered_by_other_spec_lessons || 0);
        const isUrgent = Boolean(sub.urgent_need || unassigned > 0);
        rows.push({
          schoolId: s.school_id,
          schoolName: s.school_name,
          shift: s.shift === 'evening' ? 'مسائي' : 'صباحي',
          gender: s.gender === 'girls' ? 'بنات' : s.gender === 'mixed' ? 'مختلط' : 'بنين',
          subject: sub.subject,
          teachersCount: sub.teachers_count,
          requiredLessons: sub.required_lessons,
          availableQuota: sub.available_quota,
          assignedLessons: sub.assigned_lessons,
          diffHours: sub.diff_hours,
          status: sub.status,
          unassignedLessons: unassigned,
          coveredByOtherSpecLessons: coveredOther,
          urgentNeed: isUrgent,
          urgentNeedLabel:
            sub.urgent_need_label ||
            (isUrgent
              ? `🚨 حاجة ماسة (${unassigned} حصة بلا أستاذ)`
              : coveredOther > 0
                ? `⚠️ مسدود مؤقتاً من اختصاص آخر (${coveredOther} حصة)`
                : 'لا توجد حاجة ماسة')
        });
      });
    });

    return rows;
  }, [schools]);

  // All flattened teacher rows across schools
  const allTeacherRows = useMemo(() => {
    const rows: {
      schoolId: string;
      schoolName: string;
      staffCode: string;
      name: string;
      jobTitle: string;
      subject: string;
      assignedLessons: number;
      legalQuota: number;
      diffHours: number;
      directYear: string;
      status: string;
      dutyCategory: string;
      dutyLabel: string;
      countsInSubject: boolean;
    }[] = [];

    schools.forEach((s) => {
      (s.staff || []).forEach((st) => {
        rows.push({
          schoolId: s.school_id,
          schoolName: s.school_name,
          staffCode: st.staff_code || '',
          name: st.name,
          jobTitle: st.job_title,
          subject: st.actual_subject || st.specialization || 'عام',
          assignedLessons: st.assigned_lessons,
          legalQuota: st.legal_quota,
          diffHours: st.diff_hours,
          directYear: st.school_direct_year || '—',
          status: st.status || 'مستمر',
          dutyCategory: st.duty_category || 'teaching',
          dutyLabel: st.duty_label || 'مستمر بالتدريس',
          countsInSubject: st.counts_in_subject !== false
        });
      });
    });

    return rows;
  }, [schools]);

  const getDutyBadgeStyle = (category: string) => {
    switch (category) {
      case 'principal':
        return 'bg-indigo-100 text-indigo-900 border border-indigo-200';
      case 'vice_principal':
        return 'bg-blue-100 text-blue-900 border border-blue-200';
      case 'counselor':
        return 'bg-purple-100 text-purple-900 border border-purple-200';
      case 'admin_staff':
        return 'bg-slate-200 text-slate-800 border border-slate-300';
      case 'special_duty':
        return 'bg-cyan-100 text-cyan-900 border border-cyan-200';
      case 'on_leave':
        return 'bg-rose-100 text-rose-900 border border-rose-200';
      case 'transferred_out':
        return 'bg-orange-100 text-orange-900 border border-orange-200';
      case 'transferred_in':
        return 'bg-teal-100 text-teal-900 border border-teal-200';
      default:
        return 'bg-emerald-100 text-emerald-900 border border-emerald-200';
    }
  };

  // Overall Specialization Summary across the ENTIRE pool (Strictly counts active teaching staff per specialization)
  const specializationTotals = useMemo(() => {
    const map = new Map<
      string,
      { subject: string; teachersCount: number; surplusSchools: number; vacancySchools: number; totalAssigned: number }
    >();

    allTeacherRows.forEach((t) => {
      if (!t.countsInSubject) return;
      const key = (t.subject || 'عام').trim();
      const cur = map.get(key) || {
        subject: key,
        teachersCount: 0,
        surplusSchools: 0,
        vacancySchools: 0,
        totalAssigned: 0
      };
      cur.teachersCount += 1;
      cur.totalAssigned += t.assignedLessons;
      map.set(key, cur);
    });

    allSubjectRows.forEach((r) => {
      const key = (r.subject || 'عام').trim();
      const cur = map.get(key) || {
        subject: key,
        teachersCount: 0,
        surplusSchools: 0,
        vacancySchools: 0,
        totalAssigned: 0
      };
      if (r.status === 'surplus') cur.surplusSchools += 1;
      if (r.status === 'vacancy') cur.vacancySchools += 1;
      map.set(key, cur);
    });

    return Array.from(map.values()).sort((a, b) => b.teachersCount - a.teachersCount || a.subject.localeCompare(b.subject, 'ar'));
  }, [allTeacherRows, allSubjectRows]);

  const distinctSubjects = useMemo(() => {
    const set = new Set<string>();
    allSubjectRows.forEach((r) => set.add(r.subject));
    allTeacherRows.forEach((r) => {
      if (r.subject) set.add(r.subject);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [allSubjectRows, allTeacherRows]);

  const filteredSchools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = !q
      ? [...schools]
      : schools.filter(
          (s) =>
            s.school_name.toLowerCase().includes(q) ||
            s.manager_name.toLowerCase().includes(q) ||
            s.school_id.toLowerCase().includes(q)
        );
    // Automatically bring schools with Urgent Need (unassigned lessons in schedule) to the very top
    return list.sort((a, b) => {
      const aUrgent = (a.subject_summary || []).filter((sub) => sub.urgent_need || (sub.unassigned_lessons || 0) > 0).length;
      const bUrgent = (b.subject_summary || []).filter((sub) => sub.urgent_need || (sub.unassigned_lessons || 0) > 0).length;
      if (bUrgent !== aUrgent) return bUrgent - aUrgent;
      return (b.vacancy_subjects_count || 0) - (a.vacancy_subjects_count || 0);
    });
  }, [schools, searchQuery]);

  const filteredSubjectRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allSubjectRows
      .filter((r) => {
        if (selectedSchoolId !== 'all' && r.schoolId !== selectedSchoolId) return false;
        if (selectedSubject !== 'all' && r.subject !== selectedSubject) return false;
        if (balanceFilter === 'urgent') {
          if (!r.urgentNeed) return false;
        } else if (balanceFilter !== 'all' && r.status !== balanceFilter) {
          return false;
        }
        if (q && !r.schoolName.toLowerCase().includes(q) && !r.subject.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => Number(b.urgentNeed) - Number(a.urgentNeed) || b.unassignedLessons - a.unassignedLessons || a.diffHours - b.diffHours);
  }, [allSubjectRows, selectedSchoolId, selectedSubject, balanceFilter, searchQuery]);

  const filteredTeacherRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTeacherRows.filter((r) => {
      if (selectedSchoolId !== 'all' && r.schoolId !== selectedSchoolId) return false;
      if (selectedSubject !== 'all' && r.subject !== selectedSubject) return false;
      if (
        q &&
        !r.name.toLowerCase().includes(q) &&
        !r.schoolName.toLowerCase().includes(q) &&
        !r.subject.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allTeacherRows, selectedSchoolId, selectedSubject, searchQuery]);

  const settlementPlan = useMemo<AutoSettlementPlan>(() => {
    if (!autoSettlementActive || schools.length === 0) {
      return {
        proposals: [],
        unresolvedVacancies: [],
        coveredUrgentCount: 0,
        totalHoursCovered: 0,
        generatedAt: ''
      };
    }
    return generateCloudAutoSettlementPlan(schools);
  }, [schools, autoSettlementActive]);

  const executiveStats = useMemo<DirectorateExecutiveStatistics>(
    () => aggregateDirectorateStatistics(schools),
    [schools]
  );

  const kpis = useMemo(() => {
    // Strictly exclude Principal from total teachers count
    const totalTeachers = schools.reduce((sum, s) => {
      if (Array.isArray(s.staff) && s.staff.length > 0) {
        return sum + s.staff.filter((st) => st.duty_category !== 'principal').length;
      }
      return sum + (s.teachers_total || 0);
    }, 0);
    const totalSurplus = allSubjectRows.filter((r) => r.status === 'surplus').length;
    const totalVacancy = allSubjectRows.filter((r) => r.status === 'vacancy').length;
    const totalUrgent = allSubjectRows.filter((r) => r.urgentNeed).length;
    return {
      schoolsCount: schools.length,
      totalTeachers,
      totalSurplus,
      totalVacancy,
      totalUrgent
    };
  }, [schools, allSubjectRows]);

  const isPrimary = activePool === 'primary';

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto" dir="rtl">
      {/* Directorate Title & Controls Card (NEVER displays any single school name!) */}
      <div
        className={`rounded-3xl p-5 sm:p-6 border-2 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          isPrimary
            ? 'bg-gradient-to-l from-amber-50 via-white to-orange-50/60 border-amber-200'
            : 'bg-gradient-to-l from-blue-50 via-white to-indigo-50/60 border-blue-200'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`w-13 h-13 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0 ${
              isPrimary ? 'bg-amber-600' : 'bg-blue-700'
            }`}
          >
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900">{poolLabel}</h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-slate-900 text-amber-300 font-mono">
                {APP_EDITION_LABEL}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                  dataSourceMode === 'cloud'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-purple-50 text-purple-800 border-purple-200'
                }`}
              >
                {dataSourceMode === 'cloud' ? '☁️ مدارس مرخصة فقط • قراءة فقط' : '🧪 وضع المحاكاة التجريبية'}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-bold text-slate-600 mt-1">
              اضغط على أي مدرسة لاستعراض قوائم مدرسيها واختصاصاتهم ونصابهم حسب جدول المدرسة • بدون أي وصول لبيانات الطلاب.
            </p>
            {lastFetchedAt && dataSourceMode === 'cloud' && (
              <p className="text-[11px] font-bold text-slate-400 mt-1">
                آخر سحب من السحابة: {new Date(lastFetchedAt).toLocaleString('ar-IQ')}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => {
              setDataSourceMode('cloud');
              if (poolPin) loadFromCloud(poolPin);
            }}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>تحديث السحابة</span>
          </button>

          <button
            type="button"
            onClick={() => setDataSourceMode((m) => (m === 'cloud' ? 'simulation' : 'cloud'))}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border cursor-pointer ${
              dataSourceMode === 'simulation'
                ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                : 'bg-purple-50 hover:bg-purple-100 text-purple-900 border-purple-200'
            }`}
          >
            <FlaskConical className="w-4 h-4" />
            <span>{dataSourceMode === 'simulation' ? 'العودة للبيانات الحقيقية' : 'محاكاة تجريبية واضحة'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowMobileCodeModal(true);
              loadOrManageMobileCode('get');
            }}
            disabled={!poolPin}
            className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Smartphone className="w-4 h-4" />
            <span>كود ربط الهواتف (للموظفين والمشرفين)</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPinSwitch((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-amber-600" />
            <span>تبديل مفتاح الملاك</span>
          </button>

          <button
            type="button"
            onClick={() => printElement('simple-directorate-print-area', poolLabel)}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة الكشف</span>
          </button>

          {!isStandaloneDirectorate && (
            <button
              type="button"
              onClick={onBackToApp}
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>رجوع</span>
            </button>
          )}
        </div>
      </div>

      {/* KeyGen Pool Switcher */}
      {showPinSwitch && (
        <div className="bg-white border-2 border-blue-200 rounded-2xl p-4 shadow-sm space-y-3 no-print">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-blue-600" />
            <span>أدخل مفتاح الملاك المولّد من تطبيق المفاتيح (MLK-PRI للابتدائي أو MLK-SEC للثانوي)</span>
          </h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadFromCloud(pinInput);
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              dir="ltr"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.toUpperCase())}
              placeholder="MLK-PRI-XXXX-XXXX-XX  أو  MLK-SEC-XXXX-XXXX-XX"
              className="flex-1 min-w-[240px] px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-blue-600 focus:outline-none text-sm font-mono font-black tracking-widest text-center bg-slate-50"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black cursor-pointer disabled:opacity-60"
            >
              فتح الملاك وجلب المدارس
            </button>
          </form>
        </div>
      )}

      {errorMsg && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 flex items-start gap-2.5 text-amber-950 text-xs font-bold">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>{errorMsg}</p>
        </div>
      )}

      {/* Hierarchical Scope Ribbon & Multi-District / Governorate Breakdown (For Governorate & National Portals!) */}
      <div className="bg-white rounded-2xl border-2 border-sky-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-3 py-1 rounded-xl text-xs font-black border ${
              scopeLevel === 'district'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                : scopeLevel === 'governorate'
                  ? 'bg-sky-50 text-sky-900 border-sky-300'
                  : 'bg-indigo-50 text-indigo-900 border-indigo-300'
            }`}>
              {scopeLevel === 'district'
                ? `🎯 نطاق قسم تربية معزول حصراً (${findDistrictByCode(scopeGovCode, scopeDistCode)?.nameAr || scopeDistCode})`
                : scopeLevel === 'governorate'
                  ? `🏛️ نطاق مديرية عامة (${findGovernorateByCode(scopeGovCode)?.nameAr || scopeGovCode} — كافة الأقسام)`
                  : '🇮🇶 النطاق الوطني الشامل (وزارة التربية — جميع المحافظات والأقسام)'}
            </span>
            {(selectedGovFilter !== 'all' || selectedDistrictFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSelectedGovFilter('all');
                  setSelectedDistrictFilter('all');
                  setSelectedSchoolId('all');
                }}
                className="px-2.5 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-black cursor-pointer"
              >
                ✕ عرض الكل ({rawPoolSchools.length} مدرسة)
              </button>
            )}
          </div>

          {scopeLevel !== 'district' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {scopeLevel === 'national' && (
                <select
                  value={selectedGovFilter}
                  onChange={(e) => {
                    setSelectedGovFilter(e.target.value);
                    setSelectedDistrictFilter('all');
                    setSelectedSchoolId('all');
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 font-black text-slate-900 text-xs"
                >
                  <option value="all">جميع المحافظات والمديريات العامة</option>
                  {IRAQ_ORG_HIERARCHY.map((g) => (
                    <option key={g.code} value={g.code}>{g.nameAr} ({g.code})</option>
                  ))}
                </select>
              )}

              <select
                value={selectedDistrictFilter}
                onChange={(e) => {
                  setSelectedDistrictFilter(e.target.value);
                  setSelectedSchoolId('all');
                }}
                className="px-3 py-1.5 rounded-xl border border-sky-300 bg-sky-50/70 font-black text-sky-950 text-xs"
              >
                <option value="all">
                  {scopeLevel === 'governorate' ? 'كافة المديريات الفرعية التابعة' : 'كافة المديريات الفرعية'}
                </option>
                {availableSubDirectorateOptions.map((d) => (
                  <option key={d.code} value={d.code}>{d.nameAr} ({d.code})</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Visual Sub-Directorate / Governorate Cards for 1-Click Drill-Down */}
        {orgBreakdownCards.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 pt-1">
            {orgBreakdownCards.map((unit) => {
              const isGovMode = scopeLevel === 'national' && selectedGovFilter === 'all';
              const isActive = isGovMode
                ? selectedGovFilter === unit.code
                : selectedDistrictFilter === unit.code;
              return (
                <button
                  key={unit.code}
                  type="button"
                  onClick={() => {
                    if (isGovMode) {
                      setSelectedGovFilter(unit.code);
                      setSelectedDistrictFilter('all');
                    } else {
                      setSelectedDistrictFilter(isActive ? 'all' : unit.code);
                    }
                    setSelectedSchoolId('all');
                  }}
                  className={`text-right p-3 rounded-xl border-2 transition-all cursor-pointer space-y-1.5 ${
                    isActive
                      ? 'bg-sky-600 text-white border-sky-700 shadow-md'
                      : unit.urgentCount > 0
                        ? 'bg-rose-50/80 hover:bg-rose-100/80 border-rose-300 text-slate-900'
                        : 'bg-slate-50 hover:bg-sky-50 border-slate-200 hover:border-sky-300 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black truncate">{unit.label}</span>
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black shrink-0 ${
                      isActive ? 'bg-white/20 text-white' : 'bg-sky-100 text-sky-900'
                    }`}>
                      {unit.schoolsCount} مدرسة
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                    <span className={isActive ? 'text-sky-100' : 'text-slate-600'}>كادر: {unit.teachersTotal}</span>
                    {unit.surplusCount > 0 && (
                      <span className={`px-1.5 py-0.5 rounded ${isActive ? 'bg-emerald-400/30 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                        فائض: {unit.surplusCount}
                      </span>
                    )}
                    {unit.vacancyCount > 0 && (
                      <span className={`px-1.5 py-0.5 rounded ${isActive ? 'bg-amber-400/30 text-white' : 'bg-amber-100 text-amber-900'}`}>
                        شاغر: {unit.vacancyCount}
                      </span>
                    )}
                    {unit.urgentCount > 0 && (
                      <span className={`px-1.5 py-0.5 rounded font-black ${isActive ? 'bg-rose-500 text-white' : 'bg-rose-600 text-white'}`}>
                        🚨 {unit.urgentCount}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 5 Overall KPI Cards (including Urgent Need from School Schedules!) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">المدارس المرتبطة</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{kpis.schoolsCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Building2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500">العدد الكلي للمدرسين (عدا المدير)</p>
            <p className="text-2xl font-black text-indigo-700 mt-1">{kpis.totalTeachers}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-emerald-700">مواد فيها فائض</p>
            <p className="text-2xl font-black text-emerald-700 mt-1">{kpis.totalSurplus}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-amber-800">مواد فيها شاغر</p>
            <p className="text-2xl font-black text-amber-700 mt-1">{kpis.totalVacancy}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveTab('urgent_matrix');
            setBalanceFilter(kpis.totalUrgent > 0 ? 'urgent' : 'all');
          }}
          className={`text-right rounded-2xl border-2 p-4 shadow-xs flex items-center justify-between cursor-pointer transition-all ${
            kpis.totalUrgent > 0
              ? 'bg-rose-100/90 hover:bg-rose-200/80 border-rose-500 ring-2 ring-rose-400/50 animate-pulse'
              : 'bg-rose-50 hover:bg-rose-100/80 border-rose-300'
          }`}
        >
          <div>
            <p className="text-xs font-black text-rose-800">🚨 حاجة ماسة (بلا أستاذ)</p>
            <p className="text-2xl font-black text-rose-700 mt-1">{kpis.totalUrgent}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-rose-600 text-white flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </button>
      </div>

      {/* General Specialization Summary Card (Total Teachers Per Specialization Across All Schools!) */}
      {specializationTotals.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600" />
              <span>الملخص العام: العدد الكلي للمدرسين حسب كل اختصاص ({kpis.totalTeachers} مدرساً في {specializationTotals.length} اختصاصاً)</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-500">
              اضغط على أي اختصاص لاستعراض مدرسيه وموازنة شواغره
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {specializationTotals.map((spec) => (
              <button
                key={spec.subject}
                type="button"
                onClick={() => {
                  setSelectedSubject(spec.subject);
                  setSelectedSchoolId('all');
                  setActiveTab('teachers');
                }}
                className="text-right p-3 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-all cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-black text-slate-900 truncate">{spec.subject}</span>
                  <span className="px-2 py-0.5 rounded-lg bg-blue-600 text-white text-xs font-black shrink-0">
                    {spec.teachersCount}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] font-bold">
                  {spec.surplusSchools > 0 && (
                    <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">فائض: {spec.surplusSchools}</span>
                  )}
                  {spec.vacancySchools > 0 && (
                    <span className="text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">شاغر: {spec.vacancySchools}</span>
                  )}
                  {spec.surplusSchools === 0 && spec.vacancySchools === 0 && (
                    <span className="text-slate-400">مكتفٍ / متوازن</span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3 Simple Tabs + Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs space-y-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('schools')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'schools'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>1. قائمة المدارس ({schools.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('subjects')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'subjects'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>2. الفائض والشاغر حسب المادة ({filteredSubjectRows.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('teachers')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'teachers'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>3. كشف أنصبة المدرسين ({filteredTeacherRows.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('urgent_matrix')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'urgent_matrix'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span>4. ميزان المواد والحاجة الماسة ({kpis.totalUrgent > 0 ? `🚨 ${kpis.totalUrgent}` : filteredSubjectRows.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAutoSettlementActive(true);
              setActiveTab('auto_settlement');
            }}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'auto_settlement'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-emerald-50 text-emerald-900 border border-emerald-300 hover:bg-emerald-100'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>5. ⚡ سدّ الشواغر والتسوية الآلية ({settlementPlan.proposals.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'analytics'
                ? 'bg-indigo-700 text-white shadow-sm'
                : 'bg-indigo-50 text-indigo-900 border border-indigo-300 hover:bg-indigo-100'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>6. 📊 الإحصاءات الشاملة والنتائج والغياب</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم المدرسة أو المدرس أو المادة..."
              className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50 focus:bg-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          {activeTab !== 'schools' && (
            <>
              <select
                value={selectedSchoolId}
                onChange={(e) => setSelectedSchoolId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50 focus:bg-white focus:border-blue-500"
              >
                <option value="all">كل المدارس ({schools.length})</option>
                {schools.map((s) => (
                  <option key={s.school_id} value={s.school_id}>
                    {s.school_name}
                  </option>
                ))}
              </select>

              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50 focus:bg-white focus:border-blue-500"
              >
                <option value="all">كل الاختصاصات ({distinctSubjects.length})</option>
                {distinctSubjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </>
          )}

          {activeTab === 'subjects' && (
            <select
              value={balanceFilter}
              onChange={(e) => setBalanceFilter(e.target.value as any)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50 focus:bg-white focus:border-blue-500"
            >
              <option value="all">كل الحالات (شاغر + فائض + مكتفٍ)</option>
              <option value="vacancy">الشواغر فقط 🔴</option>
              <option value="surplus">الفائض فقط 🟢</option>
              <option value="balanced">المكتفية فقط ⚪</option>
            </select>
          )}
        </div>
      </div>

      {/* Main Scrollable Table Container with STICKY Column Headers */}
      <div id="simple-directorate-print-area" className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center space-y-3">
            <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
            <p className="text-sm font-black text-slate-700">جاري سحب بيانات الملاك والمدارس الحية من السحابة...</p>
          </div>
        ) : schools.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Cloud className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-base font-black text-slate-800">لا توجد مدارس مرتبطة بهذا الملاك في السحابة بعد</p>
            <button
              type="button"
              onClick={() => setDataSourceMode('simulation')}
              className="mt-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black cursor-pointer inline-flex items-center gap-2"
            >
              <FlaskConical className="w-4 h-4" />
              <span>تفعيل محاكاة تجريبية بالمدرسين والاختصاصات</span>
            </button>
          </div>
        ) : activeTab === 'analytics' ? (
          /* TAB 6: Comprehensive National/Directorate Statistics (Students, Staff, Specializations, Out-of-Spec Teaching, Pass/Fail, Absences) */
          <div className="p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-indigo-600" />
                  <span>التقرير الإحصائي الهرمي الشامل ({poolLabel})</span>
                </h3>
                <p className="text-xs font-bold text-slate-500 mt-0.5">
                  أرقام قيادية مُجمّعة ومختصرة دون سحب بيانات الطلاب التفصيلية — تشمل {executiveStats.schoolsCount} مدرسة ضمن النطاق المحدد
                </p>
              </div>
              <button
                type="button"
                onClick={() => printElement('simple-directorate-print-area', `التقرير الإحصائي — ${poolLabel}`)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer no-print"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة التقرير الإحصائي (A4)</span>
              </button>
            </div>

            {/* 1. Executive Top Counters */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-3.5">
                <p className="text-[11px] font-black text-blue-800">إجمالي الطلبة</p>
                <p className="text-2xl font-black text-blue-950 mt-1 font-mono">{executiveStats.totalStudents.toLocaleString('en-US')}</p>
                <p className="text-[10.5px] font-bold text-blue-700 mt-0.5">في {executiveStats.totalSections} شعبة (كثافة {executiveStats.avgStudentsPerSection})</p>
              </div>
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5">
                <p className="text-[11px] font-black text-indigo-800">الكادر التدريسي الفعلي</p>
                <p className="text-2xl font-black text-indigo-950 mt-1 font-mono">{executiveStats.teachingStaffCount.toLocaleString('en-US')}</p>
                <p className="text-[10.5px] font-bold text-indigo-700 mt-0.5">متوسط النصاب: {executiveStats.avgTeacherQuota} حصة</p>
              </div>
              <div className="rounded-2xl border border-amber-300 bg-amber-50/80 p-3.5">
                <p className="text-[11px] font-black text-amber-900">يدرّسون غير اختصاصهم</p>
                <p className="text-2xl font-black text-amber-800 mt-1 font-mono">{executiveStats.outOfSpecTeachersCount}</p>
                <p className="text-[10.5px] font-bold text-amber-800 mt-0.5">يغطّون {executiveStats.outOfSpecLessonsTotal} حصة أسبوعياً</p>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <p className="text-[11px] font-black text-emerald-800">نسبة النجاح العامة</p>
                <p className="text-2xl font-black text-emerald-800 mt-1 font-mono">
                  {executiveStats.evaluatedStudentsCount > 0 ? `${executiveStats.passRatePct}%` : '—'}
                </p>
                <p className="text-[10.5px] font-bold text-emerald-700 mt-0.5">
                  ناجح: {executiveStats.passedStudentsCount} من {executiveStats.evaluatedStudentsCount}
                </p>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
                <p className="text-[11px] font-black text-rose-800">الرسوب والإكمال</p>
                <p className="text-2xl font-black text-rose-800 mt-1 font-mono">
                  {executiveStats.failedStudentsCount + executiveStats.makeupStudentsCount}
                </p>
                <p className="text-[10.5px] font-bold text-rose-700 mt-0.5">
                  راسب: {executiveStats.failedStudentsCount} • مكمل: {executiveStats.makeupStudentsCount}
                </p>
              </div>
              <div className="rounded-2xl border border-purple-200 bg-purple-50/70 p-3.5">
                <p className="text-[11px] font-black text-purple-800">إجمالي الغيابات</p>
                <p className="text-2xl font-black text-purple-900 mt-1 font-mono">{executiveStats.totalAbsencesRecorded.toLocaleString('en-US')}</p>
                <p className="text-[10.5px] font-bold text-purple-700 mt-0.5">
                  كثيرو الغياب (≥7 أيام): {executiveStats.highAbsenceStudentsCount}
                </p>
              </div>
            </div>

            {/* 2. Staff Functional Breakdown + Schedule Coverage & Infrastructure */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
                <h4 className="text-sm font-black text-slate-900">👥 تفصيل الملاك الوظيفي العام ({executiveStats.totalStaffAll} منتسب)</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">مستمرون بالتدريس</span>
                    <span className="font-black text-emerald-700 text-base font-mono">{executiveStats.teachingStaffCount}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">المديرون</span>
                    <span className="font-black text-indigo-700 text-base font-mono">{executiveStats.principalCount}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">المعاونون</span>
                    <span className="font-black text-blue-700 text-base font-mono">{executiveStats.vicePrincipalCount}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">المرشدون التربويون</span>
                    <span className="font-black text-purple-700 text-base font-mono">{executiveStats.counselorCount}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">الإداريون والخدمة</span>
                    <span className="font-black text-slate-800 text-base font-mono">{executiveStats.adminStaffCount}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">المجازون</span>
                    <span className="font-black text-rose-700 text-base font-mono">{executiveStats.onLeaveCount}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">منسبون خارجياً</span>
                    <span className="font-black text-orange-700 text-base font-mono">{executiveStats.transferredOutCount}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">تفرغ / مهام أخرى</span>
                    <span className="font-black text-cyan-700 text-base font-mono">{executiveStats.specialDutyCount}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
                <h4 className="text-sm font-black text-slate-900">🏫 مؤشرات الأبنية وتغطية الجدول والانضباط</h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">نسبة تغطية الجدول</span>
                    <span className="font-black text-emerald-700 text-base font-mono">{executiveStats.scheduleCoveragePct}%</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">حصص بلا أستاذ</span>
                    <span className="font-black text-rose-700 text-base font-mono">{executiveStats.totalUnassignedLessons} حصة</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">صفوف خالية صالحة</span>
                    <span className="font-black text-sky-700 text-base font-mono">{executiveStats.totalVacantClassrooms} / {executiveStats.totalClassrooms}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">متوسط الكثافة الصفية</span>
                    <span className="font-black text-slate-900 text-base font-mono">{executiveStats.avgStudentsPerSection} طالب/شعبة</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">طلاب لديهم غياب</span>
                    <span className="font-black text-amber-800 text-base font-mono">{executiveStats.studentsWithAbsencesCount}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 font-bold block text-[10.5px]">معدل الغياب للطالب</span>
                    <span className="font-black text-purple-800 text-base font-mono">{executiveStats.avgAbsencesPerStudent} يوم</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Out-of-Specialization Teaching Register */}
            <div className="rounded-2xl border-2 border-amber-200 overflow-hidden">
              <div className="px-4 py-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
                <h4 className="text-sm font-black text-amber-950">
                  ⚠️ كشف المدرسين الذين يدرّسون غير اختصاصهم الأصلي ({executiveStats.outOfSpecTeachersCount} مدرساً — {executiveStats.outOfSpecLessonsTotal} حصة)
                </h4>
              </div>
              {executiveStats.outOfSpecTeachers.length === 0 ? (
                <div className="p-5 text-center text-xs font-bold text-emerald-700 bg-emerald-50/30">
                  ✓ لا توجد حالات تدريس خارج الاختصاص مسجلة حالياً ضمن هذا النطاق.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead className="bg-amber-50/60 border-b border-amber-200 font-black text-amber-950">
                      <tr>
                        <th className="p-3">#</th>
                        <th className="p-3">المدرسة</th>
                        <th className="p-3">اسم المدرس</th>
                        <th className="p-3">الاختصاص الأصلي</th>
                        <th className="p-3">المواد التي يدرّسها من غير اختصاصه</th>
                        <th className="p-3 text-center">حصص غير الاختصاص</th>
                        <th className="p-3 text-center">إجمالي نصابه</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100 font-bold text-slate-800">
                      {executiveStats.outOfSpecTeachers.map((t, i) => (
                        <tr key={`${t.schoolId}_${t.name}_${i}`} className="hover:bg-amber-50/40">
                          <td className="p-3 font-mono text-slate-400">{i + 1}</td>
                          <td className="p-3 font-black text-slate-700">{t.schoolName}</td>
                          <td className="p-3 font-black text-slate-900">{t.name}</td>
                          <td className="p-3 text-blue-800 font-black">{t.original_specialization}</td>
                          <td className="p-3 text-amber-900 font-black">{t.taught_subjects.join(' ، ')}</td>
                          <td className="p-3 text-center font-mono font-black text-rose-700">{t.out_of_spec_lessons} حصة</td>
                          <td className="p-3 text-center font-mono text-slate-600">{t.total_assigned_lessons} حصة</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 4. Subject Pass/Fail Rates + Grade Distribution Side-by-Side */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                  <h4 className="text-sm font-black text-slate-900">📈 نسب النجاح والرسوب حسب المادة الدراسية</h4>
                </div>
                {executiveStats.subjectResults.length === 0 ? (
                  <div className="p-5 text-center text-xs font-bold text-slate-500">
                    ستظهر نسب النجاح والرسوب تلقائياً فور مزامنة المدارس بعد رصد الدرجات (بدون سحب أسماء الطلاب).
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right border-collapse text-xs">
                      <thead className="bg-slate-100 border-b border-slate-200 font-black text-slate-700">
                        <tr>
                          <th className="p-2.5">المادة</th>
                          <th className="p-2.5 text-center">الممتحنون</th>
                          <th className="p-2.5 text-center">الناجحون</th>
                          <th className="p-2.5 text-center">الراسبون</th>
                          <th className="p-2.5 text-center">نسبة النجاح</th>
                          <th className="p-2.5 text-center">المعدل</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-bold">
                        {executiveStats.subjectResults.map((sr) => (
                          <tr key={sr.subject}>
                            <td className="p-2.5 font-black text-slate-900">{sr.subject}</td>
                            <td className="p-2.5 text-center font-mono">{sr.evaluated_count}</td>
                            <td className="p-2.5 text-center font-mono text-emerald-700">{sr.passed_count}</td>
                            <td className="p-2.5 text-center font-mono text-rose-700">{sr.failed_count}</td>
                            <td className="p-2.5 text-center">
                              <span className={`px-2 py-0.5 rounded-full font-mono font-black ${
                                sr.pass_rate_pct >= 75 ? 'bg-emerald-100 text-emerald-800' : sr.pass_rate_pct >= 50 ? 'bg-amber-100 text-amber-900' : 'bg-rose-100 text-rose-800'
                              }`}>
                                {sr.pass_rate_pct}%
                              </span>
                            </td>
                            <td className="p-2.5 text-center font-mono text-indigo-700">{sr.average_score}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                  <h4 className="text-sm font-black text-slate-900">🎓 توزيع أعداد الطلبة والشعب حسب الصفوف</h4>
                </div>
                {executiveStats.gradeDistribution.length === 0 ? (
                  <div className="p-5 text-center text-xs font-bold text-slate-500">
                    إجمالي الطلبة المسجلين حالياً: {executiveStats.totalStudents} طالباً في {executiveStats.totalSections} شعبة.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right border-collapse text-xs">
                      <thead className="bg-slate-100 border-b border-slate-200 font-black text-slate-700">
                        <tr>
                          <th className="p-2.5">الصف الدراسي</th>
                          <th className="p-2.5 text-center">عدد الشعب</th>
                          <th className="p-2.5 text-center">عدد الطلبة</th>
                          <th className="p-2.5 text-center">معدل الكثافة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-bold">
                        {executiveStats.gradeDistribution.map((g) => (
                          <tr key={g.grade}>
                            <td className="p-2.5 font-black text-slate-900">{g.grade}</td>
                            <td className="p-2.5 text-center font-mono">{g.sectionsCount}</td>
                            <td className="p-2.5 text-center font-mono text-blue-800 font-black">{g.studentsCount}</td>
                            <td className="p-2.5 text-center font-mono text-slate-600">
                              {g.sectionsCount > 0 ? Math.round((g.studentsCount / g.sectionsCount) * 10) / 10 : 0}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : activeTab === 'schools' ? (
          /* TAB 1: Schools List — Click Any School Row to View its Teachers & Schedule Quotas */
          <div className="max-h-[62vh] overflow-y-auto overflow-x-auto relative">
            <table className="w-full text-right border-collapse">
              <thead className="sticky top-0 z-20 bg-slate-100 shadow-xs">
                <tr className="border-b-2 border-slate-200 text-xs font-black text-slate-800">
                  <th className="p-3.5 bg-slate-100">#</th>
                  <th className="p-3.5 bg-slate-100">اسم المدرسة (اضغط للاستعراض)</th>
                  <th className="p-3.5 bg-slate-100">المدير</th>
                  <th className="p-3.5 bg-slate-100 text-center">الدوام / جنس المدرسة</th>
                  <th className="p-3.5 bg-slate-100 text-center">الشعب</th>
                  <th className="p-3.5 bg-slate-100 text-center">عدد المدرسين (عدا المدير)</th>
                  <th className="p-3.5 bg-slate-100 text-center">مواد فيها فائض</th>
                  <th className="p-3.5 bg-slate-100 text-center">مواد فيها شاغر</th>
                  <th className="p-3.5 bg-slate-100 text-center no-print">تفاصيل المدرسة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm font-bold text-slate-800">
                {filteredSchools.map((s, idx) => {
                  const urgentSubs = (s.subject_summary || []).filter(
                    (sub) => sub.urgent_need || (sub.unassigned_lessons || 0) > 0
                  );
                  const urgentLessonsCount = urgentSubs.reduce(
                    (sum, sub) => sum + Number(sub.unassigned_lessons || 0),
                    0
                  );
                  const hasUrgentNeed = urgentSubs.length > 0;

                  return (
                  <tr
                    key={s.school_id || idx}
                    onClick={() => setSelectedSchoolDetail(s)}
                    className={`transition-colors cursor-pointer ${
                      hasUrgentNeed
                        ? 'urgent-school-pulse-row border-r-4 border-rose-600'
                        : 'hover:bg-blue-50/70'
                    }`}
                  >
                    <td className="p-3.5 text-slate-400 font-mono">{idx + 1}</td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {hasUrgentNeed && (
                          <span className="relative flex h-3 w-3 shrink-0" title="مدرسة ذات حاجة ماسة (حصص بلا أستاذ)">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-600"></span>
                          </span>
                        )}
                        <p className={`font-black hover:underline ${hasUrgentNeed ? 'text-rose-900' : 'text-blue-900'}`}>
                          {s.school_name}
                        </p>
                        {hasUrgentNeed && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black shadow-xs animate-pulse">
                            🚨 حاجة ماسة ({urgentSubs.length} مادة • {urgentLessonsCount} حصة)
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono mt-0.5">{s.school_id}</p>
                    </td>
                    <td className="p-3.5 text-slate-700">{s.manager_name || '—'}</td>
                    <td className="p-3.5 text-center">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-black">
                        {s.shift === 'evening' ? 'مسائي' : 'صباحي'} •{' '}
                        {s.gender === 'girls' ? 'بنات' : s.gender === 'mixed' ? 'مختلط' : 'بنين'}
                      </span>
                    </td>
                    <td className="p-3.5 text-center font-black">{s.sections_count}</td>
                    <td className="p-3.5 text-center font-black text-blue-700">{s.teachers_total}</td>
                    <td className="p-3.5 text-center">
                      {s.surplus_subjects_count > 0 ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">
                          +{s.surplus_subjects_count} فائض
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">لا يوجد</span>
                      )}
                    </td>
                    <td className="p-3.5 text-center">
                      {hasUrgentNeed ? (
                        <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-xs font-black shadow-xs">
                          🚨 {s.vacancy_subjects_count} شاغر (حاجة ماسة)
                        </span>
                      ) : s.vacancy_subjects_count > 0 ? (
                        <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-black">
                          {s.vacancy_subjects_count} شاغر
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-bold">
                          مكتفية ✓
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-center no-print" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setSelectedSchoolDetail(s)}
                        className={`px-3 py-1.5 rounded-lg text-white text-[11px] font-black cursor-pointer shadow-xs ${
                          hasUrgentNeed ? 'bg-rose-600 hover:bg-rose-700' : 'bg-blue-600 hover:bg-blue-700'
                        }`}
                      >
                        عرض المدرسين والنصاب
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : activeTab === 'subjects' ? (
          /* TAB 2: Subject Balance with STICKY Headers */
          <div className="max-h-[62vh] overflow-y-auto overflow-x-auto relative">
            <table className="w-full text-right border-collapse">
              <thead className="sticky top-0 z-20 bg-slate-100 shadow-xs">
                <tr className="border-b-2 border-slate-200 text-xs font-black text-slate-800">
                  <th className="p-3.5 bg-slate-100">المدرسة</th>
                  <th className="p-3.5 bg-slate-100">المادة / الاختصاص</th>
                  <th className="p-3.5 bg-slate-100 text-center">عدد مدرسي المادة</th>
                  <th className="p-3.5 bg-slate-100 text-center">الحصص المطلوبة</th>
                  <th className="p-3.5 bg-slate-100 text-center">النصاب المتاح</th>
                  <th className="p-3.5 bg-slate-100 text-center">الفرق (الفائض / الشاغر)</th>
                  <th className="p-3.5 bg-slate-100 text-center">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm font-bold text-slate-800">
                {filteredSubjectRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-slate-500">
                      لا توجد نتائج مطابقة للفلتر المحدد.
                    </td>
                  </tr>
                ) : (
                  filteredSubjectRows.map((row, idx) => {
                    const estTeachers = Math.max(1, Math.round(Math.abs(row.diffHours) / 20));
                    return (
                      <tr key={`${row.schoolId}_${row.subject}_${idx}`} className="hover:bg-slate-50/80">
                        <td className="p-3.5">
                          <p className="font-black text-slate-900">{row.schoolName}</p>
                          <p className="text-[11px] text-slate-400">
                            {row.shift} • {row.gender}
                          </p>
                        </td>
                        <td className="p-3.5 font-black text-blue-800">{row.subject}</td>
                        <td className="p-3.5 text-center">
                          <span className="inline-flex items-center justify-center min-w-[2.2rem] px-2.5 py-1 rounded-lg bg-slate-100 text-slate-900 font-black">
                            {row.teachersCount}
                          </span>
                        </td>
                        <td className="p-3.5 text-center font-mono font-black text-slate-700">
                          {row.requiredLessons} حصة
                        </td>
                        <td className="p-3.5 text-center font-mono font-black text-indigo-700">
                          {row.availableQuota} حصة
                        </td>
                        <td className="p-3.5 text-center font-mono font-black">
                          <span
                            className={
                              row.diffHours < 0
                                ? 'text-rose-700'
                                : row.diffHours > 0
                                  ? 'text-emerald-700'
                                  : 'text-slate-600'
                            }
                          >
                            {row.diffHours > 0 ? `+${row.diffHours}` : row.diffHours} حصة
                          </span>
                        </td>
                        <td className="p-3.5 text-center">
                          {row.status === 'vacancy' ? (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-black">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>شاغر (~{estTeachers} مدرس)</span>
                            </span>
                          ) : row.status === 'surplus' ? (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">
                              <TrendingUp className="w-3.5 h-3.5" />
                              <span>فائض (~{estTeachers} مدرس)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-black">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>مكتفٍ ومتوازن</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : activeTab === 'urgent_matrix' ? (
          /* TAB 4 (NEW WINDOW): Subject Balance & Urgent Need Matrix (Directly from School Schedules!) */
          <div className="space-y-3 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-rose-50/70 border border-rose-200 rounded-xl p-3 text-xs font-bold text-rose-950">
              <div>
                <p className="font-black text-sm text-rose-900">
                  🚨 نافذة ميزان المواد والحاجة الماسة (مستخلصة مباشرة من جداول المدارس)
                </p>
                <p className="text-[11px] text-rose-800 mt-0.5">
                  تظهر «حاجة ماسة» أمام أي مادة تحتوي على حصص في جدول المدرسة كُتب تحتها «شاغر (بلا أستاذ)» ولم تُشغل حتى من اختصاص آخر.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: `الكل (${allSubjectRows.length})` },
                  { id: 'urgent', label: `🚨 حاجة ماسة (${kpis.totalUrgent})` },
                  { id: 'vacancy', label: `📉 شاغر (${kpis.totalVacancy})` },
                  { id: 'surplus', label: `📈 فائض (${kpis.totalSurplus})` },
                  { id: 'balanced', label: '✅ مكتفية' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setBalanceFilter(f.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                      balanceFilter === f.id
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[58vh] overflow-y-auto overflow-x-auto relative rounded-xl border border-slate-200">
              <table className="w-full text-right border-collapse">
                <thead className="sticky top-0 z-20 bg-slate-900 text-white shadow-xs">
                  <tr className="text-xs font-black">
                    <th className="p-3 bg-slate-900">المادة الدراسية</th>
                    <th className="p-3 bg-slate-900">المدرسة</th>
                    <th className="p-3 bg-slate-900 text-center">حالة الملاك (فائض / مكتفية / شاغر)</th>
                    <th className="p-3 bg-slate-900 text-center">حقل الحاجة الماسة (من جدول المدرسة)</th>
                    <th className="p-3 bg-slate-900 text-center">مدرّسو الاختصاص</th>
                    <th className="p-3 bg-slate-900 text-center">الحصص المطلوبة</th>
                    <th className="p-3 bg-slate-900 text-center">الفرق (ساعات)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm font-bold text-slate-800 bg-white">
                  {filteredSubjectRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-10 text-center text-slate-500">
                        لا توجد مواد مطابقة للفلتر المحدد حالياً.
                      </td>
                    </tr>
                  ) : (
                    filteredSubjectRows.map((row, idx) => (
                      <tr
                        key={`urgent_${row.schoolId}_${row.subject}_${idx}`}
                        className={
                          row.urgentNeed
                            ? 'urgent-school-pulse-row border-r-4 border-rose-600'
                            : 'hover:bg-slate-50/80'
                        }
                      >
                        <td className="p-3 font-black text-blue-900">{row.subject}</td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            {row.urgentNeed && (
                              <span className="relative flex h-2.5 w-2.5 shrink-0">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-600"></span>
                              </span>
                            )}
                            <p className={`font-black ${row.urgentNeed ? 'text-rose-900' : 'text-slate-900'}`}>{row.schoolName}</p>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {row.shift} • {row.gender}
                          </p>
                        </td>
                        <td className="p-3 text-center">
                          {row.status === 'surplus' ? (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">
                              <TrendingUp className="w-3.5 h-3.5" />
                              <span>فائض</span>
                            </span>
                          ) : row.status === 'vacancy' ? (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-black">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>شاغر</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-black">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>مكتفية</span>
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          {row.urgentNeed ? (
                            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-black shadow-xs">
                              <span>🚨 حاجة ماسة — {row.unassignedLessons} حصة بلا أستاذ</span>
                            </span>
                          ) : row.coveredByOtherSpecLessons > 0 ? (
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-amber-100 text-amber-950 border border-amber-300 text-xs font-black">
                              <span>⚠️ مسدود من اختصاص آخر ({row.coveredByOtherSpecLessons} حصة)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold">
                              <span>— مغطاة (لا حاجة ماسة)</span>
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center font-mono font-black text-slate-900">{row.teachersCount}</td>
                        <td className="p-3 text-center font-mono font-black text-slate-700">{row.requiredLessons} حصة</td>
                        <td className="p-3 text-center font-mono font-black">
                          <span
                            className={
                              row.diffHours < 0
                                ? 'text-rose-700'
                                : row.diffHours > 0
                                  ? 'text-emerald-700'
                                  : 'text-slate-600'
                            }
                          >
                            {row.diffHours > 0 ? `+${row.diffHours}` : row.diffHours}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : activeTab === 'auto_settlement' ? (
          /* TAB 5: Automated Ministerial Staffing Settlement & Priority Vacancy Coverage Engine */
          <div className="space-y-4 p-4">
            {/* Executive Charter + Run / Approve All / Print Bar */}
            <div className="bg-gradient-to-l from-emerald-900 via-teal-900 to-slate-900 text-white rounded-2xl p-4 sm:p-5 space-y-3 shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-black flex items-center gap-2">
                    <span>⚡ محرك التسوية الآلية وسدّ الشواغر (وفق الضوابط الوزارية المعتمدة)</span>
                  </h3>
                  <p className="text-xs text-emerald-100 font-bold mt-1">
                    يرتّب الأولوية تلقائياً: (1) الحاجة الماسة بلا أستاذ ← (2) المسدود مؤقتاً من اختصاص آخر ← (3) عجز النصاب؛ ويُرشّح الأحدث مباشرة في المدرسة من مدارس الفائض مع حظر الإناث في المسائي وتطابق الجنس.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={() => {
                      const allApproved: Record<string, 'approved' | 'deferred'> = {};
                      settlementPlan.proposals.forEach((p) => {
                        allApproved[p.id] = 'approved';
                      });
                      setSettlementDecisions(allApproved);
                    }}
                    disabled={settlementPlan.proposals.length === 0}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50 shadow-sm"
                  >
                    ✓ اعتماد خطة سدّ الشواغر بالكامل ({settlementPlan.proposals.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => printElement('simple-directorate-print-area', { title: `خطة التسوية الآلية وسد الشواغر — ${poolLabel}` })}
                    className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-black cursor-pointer flex items-center gap-1.5"
                  >
                    <Printer className="w-4 h-4" />
                    <span>طباعة أوامر التسوية</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-white/15 text-xs">
                <div className="bg-white/10 rounded-xl p-2.5">
                  <span className="text-emerald-200 font-bold block">حركات التسوية المقترحة</span>
                  <span className="text-lg font-black">{settlementPlan.proposals.length} حركة</span>
                </div>
                <div className="bg-white/10 rounded-xl p-2.5">
                  <span className="text-emerald-200 font-bold block">إجمالي الحصص المسدودة آلياً</span>
                  <span className="text-lg font-black">{settlementPlan.totalHoursCovered} حصة</span>
                </div>
                <div className="bg-white/10 rounded-xl p-2.5">
                  <span className="text-emerald-200 font-bold block">حاجات ماسة تم سدّها</span>
                  <span className="text-lg font-black text-amber-300">{settlementPlan.coveredUrgentCount} مادة</span>
                </div>
                <div className="bg-white/10 rounded-xl p-2.5">
                  <span className="text-rose-200 font-bold block">شواغر بلا فائض متاح</span>
                  <span className="text-lg font-black text-rose-300">{settlementPlan.unresolvedVacancies.length} حالة</span>
                </div>
              </div>
            </div>

            {/* Proposed Movements List */}
            {settlementPlan.proposals.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <p className="text-sm font-black text-slate-800">
                  لا توجد حركات تسوية متاحة حالياً بين مدارس هذا الحوض (إما المدارس متوازنة أو لا يوجد فائض مطابق للضوابط).
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {settlementPlan.proposals.map((prop, idx) => {
                  const decision = settlementDecisions[prop.id];
                  const isPriority1 = prop.priorityRank === 1;
                  return (
                    <div
                      key={prop.id}
                      className={`rounded-2xl border-2 p-4 transition-all space-y-3 ${
                        decision === 'approved'
                          ? 'bg-emerald-50/80 border-emerald-500'
                          : isPriority1
                            ? 'bg-rose-50/70 border-rose-400'
                            : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-black flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
                              isPriority1
                                ? 'bg-rose-600 text-white animate-pulse'
                                : prop.priorityRank === 2
                                  ? 'bg-amber-100 text-amber-950 border border-amber-300'
                                  : 'bg-blue-100 text-blue-900'
                            }`}
                          >
                            {prop.priorityLabel}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-900 text-[11px] font-black">
                            المادة: {prop.subject}
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
                              prop.movementType === 'reallocation'
                                ? 'bg-purple-100 text-purple-900'
                                : 'bg-teal-100 text-teal-900'
                            }`}
                          >
                            {prop.movementLabel}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 no-print">
                          <button
                            type="button"
                            onClick={() => setSettlementDecisions((prev) => ({ ...prev, [prop.id]: 'approved' }))}
                            className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer transition-all ${
                              decision === 'approved'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                            }`}
                          >
                            {decision === 'approved' ? 'معتمد ✓' : 'اعتماد الأمر'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSettlementDecisions((prev) => ({ ...prev, [prop.id]: 'deferred' }))}
                            className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer transition-all ${
                              decision === 'deferred'
                                ? 'bg-slate-700 text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                          >
                            {decision === 'deferred' ? 'مؤجل' : 'تأجيل'}
                          </button>
                        </div>
                      </div>

                      {/* Source -> Candidate -> Target Flow */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                          <span className="text-[10.5px] font-black text-emerald-800 block">من مدرسة الفائض (المصدر):</span>
                          <p className="font-black text-slate-900 mt-0.5">{prop.sourceSchoolName}</p>
                          <span className="text-[10.5px] text-slate-500">
                            {prop.sourceSchoolShift === 'evening' ? 'مسائي' : 'صباحي'} •{' '}
                            {prop.sourceSchoolGender === 'girls' ? 'بنات' : prop.sourceSchoolGender === 'mixed' ? 'مختلط' : 'بنين'}
                          </span>
                        </div>

                        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                          <span className="text-[10.5px] font-black text-blue-800 block">المرشّح وفق الضوابط (الأحدث مباشرة):</span>
                          <p className="font-black text-blue-950 mt-0.5 text-sm">{prop.teacherName}</p>
                          <span className="text-[10.5px] text-blue-800 font-bold">
                            المباشرة: {prop.teacherDirectYear} • نصابه الحالي: {prop.teacherAssignedLessons}/{prop.teacherLegalQuota} • يسدّ: {prop.lessonsToCover} حصة
                          </span>
                        </div>

                        <div className={`p-3 rounded-xl border ${isPriority1 ? 'bg-rose-100/80 border-rose-300' : 'bg-amber-50 border-amber-200'}`}>
                          <span className={`text-[10.5px] font-black block ${isPriority1 ? 'text-rose-800' : 'text-amber-800'}`}>
                            إلى المدرسة المحتاجة (المستهدف):
                          </span>
                          <p className="font-black text-slate-900 mt-0.5">{prop.targetSchoolName}</p>
                          <span className="text-[10.5px] text-slate-600">
                            {prop.targetSchoolShift === 'evening' ? 'مسائي' : 'صباحي'} •{' '}
                            {prop.targetSchoolGender === 'girls' ? 'بنات' : prop.targetSchoolGender === 'mixed' ? 'مختلط' : 'بنين'}
                          </span>
                        </div>
                      </div>

                      {/* Ministerial Justifications */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {prop.justifications.map((j, jIdx) => (
                          <span
                            key={jIdx}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold"
                          >
                            ✓ {j}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Unresolved Vacancies Requiring External Appointment/Transfer */}
            {settlementPlan.unresolvedVacancies.length > 0 && (
              <div className="rounded-2xl border-2 border-rose-300 bg-rose-50/70 p-4 space-y-2.5">
                <h4 className="text-sm font-black text-rose-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>شواغر متبقية لم يتوفر لها فائض داخل الحوض ({settlementPlan.unresolvedVacancies.length}) — تحتاج تنسيباً أو تعييناً:</span>
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  {settlementPlan.unresolvedVacancies.map((u, uIdx) => (
                    <div key={`${u.schoolId}_${u.subject}_${uIdx}`} className="p-3 rounded-xl bg-white border border-rose-200 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-rose-900">{u.schoolName} — {u.subject}</span>
                        <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                          عجز {u.shortageHours} حصة
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 font-bold">{u.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* TAB 3: Individual Teacher Quotas with STICKY Headers */
          <div className="max-h-[62vh] overflow-y-auto overflow-x-auto relative">
            <table className="w-full text-right border-collapse">
              <thead className="sticky top-0 z-20 bg-slate-100 shadow-xs">
                <tr className="border-b-2 border-slate-200 text-xs font-black text-slate-800">
                  <th className="p-3.5 bg-slate-100">#</th>
                  <th className="p-3.5 bg-slate-100">المدرسة</th>
                  <th className="p-3.5 bg-slate-100">اسم المدرس / المنتسب</th>
                  <th className="p-3.5 bg-slate-100">الصفة والحالة الوظيفية</th>
                  <th className="p-3.5 bg-slate-100">الاختصاص / المادة</th>
                  <th className="p-3.5 bg-slate-100 text-center">النصاب حسب الجدول</th>
                  <th className="p-3.5 bg-slate-100 text-center">النصاب القانوني</th>
                  <th className="p-3.5 bg-slate-100 text-center">حالة النصاب</th>
                  <th className="p-3.5 bg-slate-100 text-center">المباشرة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm font-bold text-slate-800">
                {filteredTeacherRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-10 text-center text-slate-500">
                      لا توجد أسماء كادر مطابقة للبحث.
                    </td>
                  </tr>
                ) : (
                  filteredTeacherRows.map((t, idx) => (
                    <tr key={`${t.schoolId}_${t.name}_${idx}`} className="hover:bg-slate-50/80">
                      <td className="p-3.5 text-slate-400 font-mono">{idx + 1}</td>
                      <td className="p-3.5 text-slate-600 text-xs font-black">{t.schoolName}</td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {t.staffCode && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 font-mono text-[10px] font-black">
                              {t.staffCode}
                            </span>
                          )}
                          <p className="font-black text-slate-900">{t.name}</p>
                        </div>
                        <p className="text-[11px] text-slate-400">{t.jobTitle}</p>
                      </td>
                      <td className="p-3.5">
                        <span className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-black ${getDutyBadgeStyle(t.dutyCategory)}`}>
                          {t.dutyLabel}
                        </span>
                      </td>
                      <td className="p-3.5 font-black text-blue-800">{t.subject}</td>
                      <td className="p-3.5 text-center font-mono font-black text-slate-900">
                        {t.assignedLessons} حصة
                      </td>
                      <td className="p-3.5 text-center font-mono font-bold text-slate-600">
                        {t.legalQuota} حصة
                      </td>
                      <td className="p-3.5 text-center">
                        {!t.countsInSubject && t.assignedLessons === 0 ? (
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-black">
                            معفى / عمل غير صفي
                          </span>
                        ) : t.diffHours >= 6 ? (
                          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-black">
                            متبقي: {t.diffHours} حصة
                          </span>
                        ) : t.diffHours < 0 ? (
                          <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-black">
                            إضافي: +{Math.abs(t.diffHours)}
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">
                            مكتمل النصاب ✓
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-center font-mono text-slate-600">{t.directYear}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* School Click-Through Detail Modal (Teachers, Specializations & Schedule-Based Quotas) */}
      {selectedSchoolDetail && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          onClick={() => setSelectedSchoolDetail(null)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-5xl max-h-[88vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gradient-to-l from-blue-700 to-indigo-700 text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-lg font-black">{selectedSchoolDetail.school_name}</h3>
                <p className="text-xs text-blue-100 font-bold mt-0.5">
                  المدير: {selectedSchoolDetail.manager_name || 'غير مسجل'} •{' '}
                  {selectedSchoolDetail.shift === 'evening' ? 'دوام مسائي' : 'دوام صباحي'} •{' '}
                  {selectedSchoolDetail.gender === 'girls'
                    ? 'بنات'
                    : selectedSchoolDetail.gender === 'mixed'
                      ? 'مختلط'
                      : 'بنين'}{' '}
                  • الشعب: {selectedSchoolDetail.sections_count} • الكادر: {selectedSchoolDetail.teachers_total}
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() =>
                    printElement('school-detail-print-area', `كشف ملاك ونصاب — ${selectedSchoolDetail.school_name}`)
                  }
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة كشف المدرسة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSchoolDetail(null)}
                  className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Scrollable Body */}
            <div id="school-detail-print-area" className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* School Teachers & Schedule-Based Quotas */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-blue-600" />
                  <span>قائمة مدرسي المدرسة واختصاصاتهم ونصابهم حسب جدول المدرسة ({selectedSchoolDetail.staff.length})</span>
                </h4>
                {selectedSchoolDetail.staff.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs font-bold text-slate-500">
                    لا توجد أسماء كادر مسجلة لهذه المدرسة في السحابة بعد (اضغط مزامنة من حاسوب المدرسة لتظهر قوائم مدرسيها ونصابهم هنا).
                  </div>
                ) : (
                  <div className="max-h-[42vh] overflow-y-auto overflow-x-auto border border-slate-200 rounded-2xl">
                    <table className="w-full min-w-[780px] text-right border-collapse">
                      <thead className="sticky top-0 z-10 bg-slate-100">
                        <tr className="border-b border-slate-200 text-xs font-black text-slate-800">
                          <th className="p-3 bg-slate-100">#</th>
                          <th className="p-3 bg-slate-100">اسم المدرس / المنتسب</th>
                          <th className="p-3 bg-slate-100">الصفة والحالة الوظيفية</th>
                          <th className="p-3 bg-slate-100">الاختصاص / المادة</th>
                          <th className="p-3 bg-slate-100 text-center">النصاب حسب الجدول</th>
                          <th className="p-3 bg-slate-100 text-center">النصاب القانوني</th>
                          <th className="p-3 bg-slate-100 text-center">حالة النصاب</th>
                          <th className="p-3 bg-slate-100 text-center">المباشرة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs font-bold text-slate-800">
                        {selectedSchoolDetail.staff.map((st, i) => (
                          <tr key={`${st.name}_${i}`} className="hover:bg-slate-50">
                            <td className="p-3 text-slate-400 font-mono">{i + 1}</td>
                            <td className="p-3 font-black text-slate-900">{st.name}</td>
                            <td className="p-3">
                              <span className={`inline-block px-2 py-0.5 rounded-lg text-[10.5px] font-black ${getDutyBadgeStyle(st.duty_category || 'teaching')}`}>
                                {st.duty_label || 'مستمر بالتدريس'}
                              </span>
                            </td>
                            <td className="p-3 font-black text-blue-800">{st.actual_subject || st.specialization}</td>
                            <td className="p-3 text-center font-mono font-black">{st.assigned_lessons} حصة</td>
                            <td className="p-3 text-center font-mono text-slate-600">{st.legal_quota} حصة</td>
                            <td className="p-3 text-center">
                              {st.counts_in_subject === false && st.assigned_lessons === 0 ? (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-black">
                                  معفى / عمل غير صفي
                                </span>
                              ) : st.diff_hours >= 6 ? (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-black">
                                  متبقي {st.diff_hours} حصة
                                </span>
                              ) : st.diff_hours < 0 ? (
                                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[11px] font-black">
                                  إضافي +{Math.abs(st.diff_hours)}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-black">
                                  مكتمل ✓
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-center font-mono text-slate-500">{st.school_direct_year || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* School Subjects Surplus / Vacancy Breakdown */}
              {selectedSchoolDetail.subject_summary.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-emerald-600" />
                    <span>ميزان المواد والفائض والشاغر لهذه المدرسة</span>
                  </h4>
                  <div className="border border-slate-200 rounded-2xl overflow-hidden">
                    <table className="w-full text-right border-collapse">
                      <thead className="bg-slate-100">
                        <tr className="border-b border-slate-200 text-xs font-black text-slate-800">
                          <th className="p-3">المادة</th>
                          <th className="p-3 text-center">عدد المدرسين</th>
                          <th className="p-3 text-center">الحصص المطلوبة</th>
                          <th className="p-3 text-center">النصاب المتاح</th>
                          <th className="p-3 text-center">الفرق</th>
                          <th className="p-3 text-center">الحالة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs font-bold text-slate-800">
                        {selectedSchoolDetail.subject_summary.map((sub, i) => (
                          <tr key={`${sub.subject}_${i}`}>
                            <td className="p-3 font-black text-blue-800">{sub.subject}</td>
                            <td className="p-3 text-center font-black">{sub.teachers_count}</td>
                            <td className="p-3 text-center font-mono">{sub.required_lessons}</td>
                            <td className="p-3 text-center font-mono">{sub.available_quota}</td>
                            <td className="p-3 text-center font-mono font-black">
                              <span className={sub.diff_hours < 0 ? 'text-rose-700' : sub.diff_hours > 0 ? 'text-emerald-700' : 'text-slate-600'}>
                                {sub.diff_hours > 0 ? `+${sub.diff_hours}` : sub.diff_hours}
                              </span>
                            </td>
                            <td className="p-3 text-center">
                              {sub.status === 'vacancy' ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-black">شاغر</span>
                              ) : sub.status === 'surplus' ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black">فائض</span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-black">مكتفٍ ✓</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Mobile Team Multi-Device Code & QR Modal (for Staffing Clerks & Supervisors on Android) */}
      {showMobileCodeModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4 no-print" dir="rtl">
          <div className="bg-white rounded-3xl border-2 border-cyan-200 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="bg-gradient-to-l from-cyan-700 to-teal-700 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <QrCode className="w-6 h-6 text-cyan-200" />
                <div>
                  <h3 className="text-base font-black">كود وباركود ربط هواتف فريق الملاك</h3>
                  <p className="text-[11px] font-bold text-cyan-100">{poolLabel} • يفتح على عدة هواتف معاً</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileCodeModal(false)}
                className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {mobileCodeError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold leading-relaxed">
                  {mobileCodeError}
                </div>
              )}

              {mobileCodeLoading && !mobileAccessCode ? (
                <div className="py-10 text-center text-slate-500 font-bold text-sm">
                  جاري جلب كود ربط الهواتف من السحابة...
                </div>
              ) : mobileAccessCode ? (
                <>
                  <div className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-black ${
                          mobileCodeEnabled
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-100 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {mobileCodeEnabled ? '✓ مفعّل لعدة هواتف (موظفو الملاك والمشرفون)' : '⏸️ متوقف مؤقتاً على الهواتف'}
                      </span>
                    </div>

                    {mobileQrDataUrl && (
                      <div className="p-3 bg-white rounded-2xl border-2 border-cyan-100 shadow-sm">
                        <img src={mobileQrDataUrl} alt="Directorate Team QR" className="w-48 h-48" />
                      </div>
                    )}

                    <div className="w-full text-center">
                      <p className="text-[11px] font-bold text-slate-500 mb-1">كود الربط المتعدد (يُدخل أو يُمسح بالباركود من بوابة الملاك في الأندرويد)</p>
                      <div className="px-4 py-2.5 rounded-xl bg-slate-900 text-cyan-300 font-mono text-lg font-black tracking-wider select-all">
                        {mobileAccessCode}
                      </div>
                    </div>

                    {mobileCodeUpdatedAt && (
                      <p className="text-[10.5px] font-bold text-slate-400">
                        آخر تحديث للكود: {new Date(mobileCodeUpdatedAt).toLocaleString('ar-IQ')}
                      </p>
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-cyan-50 border border-cyan-200 text-[11.5px] font-bold text-cyan-950 space-y-1">
                    <p>• يُستخدم هذا الكود من قِبل <strong>موظفي الملاك والمشرفين</strong> على أكثر من هاتف في وقت واحد دون الحاجة لمشاركة مفتاح الملاك الرئيسي (<span className="font-mono">MLK-...</span>).</p>
                    <p>• صلاحية الهواتف هي <strong>قراءة وتحليل ومقترحات تسوية فقط 🔒</strong> بدون أي تعديل على المدارس.</p>
                    <p>• عند الضغط على <strong>«توليد كود جديد»</strong> يُلغى الكود القديم فوراً من جميع الهواتف.</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(mobileAccessCode);
                        setMobileCodeCopied(true);
                        setTimeout(() => setMobileCodeCopied(false), 2000);
                      }}
                      className="px-3 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                      <span>{mobileCodeCopied ? 'تم النسخ ✓' : 'نسخ الكود'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={mobileCodeLoading}
                      onClick={() => {
                        if (window.confirm('هل تريد توليد كود جديد وإلغاء الكود الحالي فوراً من جميع الهواتف المرتبطة؟')) {
                          loadOrManageMobileCode('rotate');
                        }
                      }}
                      className="px-3 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-4 h-4 ${mobileCodeLoading ? 'animate-spin' : ''}`} />
                      <span>توليد كود جديد</span>
                    </button>

                    <button
                      type="button"
                      disabled={mobileCodeLoading}
                      onClick={() => loadOrManageMobileCode(mobileCodeEnabled ? 'disable' : 'enable')}
                      className={`px-3 py-2.5 rounded-xl text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                        mobileCodeEnabled ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      <Power className="w-4 h-4" />
                      <span>{mobileCodeEnabled ? 'إيقاف الهواتف' : 'تفعيل الهواتف'}</span>
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
