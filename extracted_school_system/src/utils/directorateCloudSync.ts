import { AppConfig, DayScheduleMap, SchoolTier, StaffMember, Student } from '../types';
import { getSupabase } from './supabaseClient';
import { SUBJECT_LESSONS_PER_SECTION } from './directorateEngine';
import { isExemptStaff, standardizeSubjectName } from './syncEngine';
import { OrgScopeLevel, resolveOrgStampFromCodes } from '../data/iraqOrgHierarchy';

export type StaffDutyCategory =
  | 'teaching'
  | 'transferred_in'
  | 'principal'
  | 'vice_principal'
  | 'counselor'
  | 'admin_staff'
  | 'special_duty'
  | 'on_leave'
  | 'transferred_out';

export interface CloudStaffMemberSummary {
  staff_code?: string; // الرمز التعريفي الفريد الثابت في سجل الملاك (STF-001...)
  name: string;
  job_title: string;
  specialization: string;
  actual_subject: string;
  assigned_lessons: number;
  legal_quota: number;
  diff_hours: number; // legal_quota - assigned_lessons (positive = remaining capacity)
  status: string;
  gender?: 'male' | 'female';
  duty_category: StaffDutyCategory;
  duty_label: string;
  counts_in_subject: boolean;
  school_direct_year: string;
  birth_year: string;
}

export interface AutoSettlementProposal {
  id: string;
  priorityRank: 1 | 2 | 3; // 1 = حاجة ماسة (بلا أستاذ) | 2 = مسدود مؤقتاً من اختصاص آخر | 3 = عجز نصاب
  priorityLabel: string;
  movementType: 'quota_completion' | 'reallocation';
  movementLabel: string;
  subject: string;
  sourceSchoolId: string;
  sourceSchoolName: string;
  sourceSchoolShift: 'morning' | 'evening';
  sourceSchoolGender: 'boys' | 'girls' | 'mixed';
  targetSchoolId: string;
  targetSchoolName: string;
  targetSchoolShift: 'morning' | 'evening';
  targetSchoolGender: 'boys' | 'girls' | 'mixed';
  teacherName: string;
  teacherGender: 'male' | 'female';
  teacherDirectYear: string;
  teacherAssignedLessons: number;
  teacherLegalQuota: number;
  lessonsToCover: number;
  targetUnassignedLessons: number;
  justifications: string[];
}

export interface UnresolvedVacancyAlert {
  schoolId: string;
  schoolName: string;
  subject: string;
  priorityRank: 1 | 2 | 3;
  priorityLabel: string;
  unassignedLessons: number;
  shortageHours: number;
  reason: string;
}

export interface AutoSettlementPlan {
  proposals: AutoSettlementProposal[];
  unresolvedVacancies: UnresolvedVacancyAlert[];
  coveredUrgentCount: number;
  totalHoursCovered: number;
  generatedAt: string;
}

export interface CloudSubjectBalanceSummary {
  subject: string;
  teachers_count: number;
  required_lessons: number;
  available_quota: number;
  assigned_lessons: number;
  diff_hours: number; // available_quota - required_lessons (+ = surplus, - = vacancy)
  status: 'balanced' | 'surplus' | 'vacancy';
  unassigned_lessons?: number;            // عدد حصص المادة في الجدول بلا أستاذ (حاجة ماسة!)
  covered_by_other_spec_lessons?: number; // عدد حصص المادة المشغولة مؤقتاً من اختصاص آخر لسد الشاغر
  urgent_need?: boolean;                  // true إذا لم يُشغل الدرس من أي أستاذ (ولا حتى من اختصاص آخر)
  urgent_need_label?: string;
}

export interface CloudOutOfSpecTeacher {
  staff_code?: string;
  name: string;
  original_specialization: string;
  taught_subjects: string[];
  out_of_spec_lessons: number;
  total_assigned_lessons: number;
}

export interface CloudSubjectResultStat {
  subject: string;
  evaluated_count: number;
  passed_count: number;
  failed_count: number;
  pass_rate_pct: number;
  average_score: number;
}

export interface CloudSchoolAcademicStats {
  total_students: number;
  sections_count: number;
  avg_students_per_section: number;
  vacant_classrooms: number;
  grade_distribution: { grade: string; students_count: number; sections_count: number }[];
  teaching_staff_count: number;
  principal_count: number;
  vice_principal_count: number;
  counselor_count: number;
  admin_staff_count: number;
  on_leave_count: number;
  transferred_out_count: number;
  special_duty_count: number;
  avg_teacher_quota: number;
  out_of_spec_teachers_count: number;
  out_of_spec_lessons_total: number;
  out_of_spec_teachers: CloudOutOfSpecTeacher[];
  total_required_lessons: number;
  total_assigned_lessons: number;
  total_unassigned_lessons: number;
  schedule_coverage_pct: number;
  evaluated_students_count: number;
  passed_students_count: number;
  makeup_students_count: number;
  failed_students_count: number;
  pass_rate_pct: number;
  fail_rate_pct: number;
  subject_results: CloudSubjectResultStat[];
  total_absences_recorded: number;
  students_with_absences_count: number;
  high_absence_students_count: number;
  avg_absences_per_student: number;
}

export interface DirectorateExecutiveStatistics {
  schoolsCount: number;
  totalStudents: number;
  totalSections: number;
  avgStudentsPerSection: number;
  totalVacantClassrooms: number;
  totalClassrooms: number;
  totalStaffAll: number;
  teachingStaffCount: number;
  principalCount: number;
  vicePrincipalCount: number;
  counselorCount: number;
  adminStaffCount: number;
  onLeaveCount: number;
  transferredOutCount: number;
  specialDutyCount: number;
  avgTeacherQuota: number;
  outOfSpecTeachersCount: number;
  outOfSpecLessonsTotal: number;
  outOfSpecTeachers: (CloudOutOfSpecTeacher & { schoolId: string; schoolName: string })[];
  totalRequiredLessons: number;
  totalAssignedLessons: number;
  totalUnassignedLessons: number;
  scheduleCoveragePct: number;
  evaluatedStudentsCount: number;
  passedStudentsCount: number;
  makeupStudentsCount: number;
  failedStudentsCount: number;
  passRatePct: number;
  makeupRatePct: number;
  failRatePct: number;
  subjectResults: CloudSubjectResultStat[];
  totalAbsencesRecorded: number;
  studentsWithAbsencesCount: number;
  highAbsenceStudentsCount: number;
  avgAbsencesPerStudent: number;
  gradeDistribution: { grade: string; studentsCount: number; sectionsCount: number }[];
  specializationCounts: { subject: string; teachersCount: number; surplusCount: number; vacancyCount: number; urgentCount: number }[];
}

export interface CloudStaffingSnapshot {
  version: number;
  updated_at: string;
  school_id: string;
  school_name: string;
  tier: SchoolTier;
  stage: 'primary' | 'intermediate' | 'preparatory' | 'secondary';
  shift: 'morning' | 'evening';
  gender: 'boys' | 'girls' | 'mixed';
  directorate: string;
  district: string;
  country_code?: string;
  governorate_code?: string;
  district_code?: string;
  org_verified?: boolean;
  manager_name: string;
  sections_count: number;
  students_count: number;
  vacant_classrooms: number;
  total_classrooms: number;
  teachers_total: number;
  surplus_subjects_count: number;
  vacancy_subjects_count: number;
  staff: CloudStaffMemberSummary[];
  subject_summary: CloudSubjectBalanceSummary[];
  academic_stats?: CloudSchoolAcademicStats;
}

export interface DirectorateMobileCodeResponse {
  authorized: boolean;
  pool: SchoolTier | null;
  label: string;
  mobileAccessCode: string;
  mobileCodeEnabled: boolean;
  updatedAt: string;
  error?: string;
}

/**
 * Manages the multi-device mobile team access code (DIR-PRI-... / DIR-SEC-...)
 * from the Desktop Directorate Portal using the authenticated Master Pool Key (MLK-PRI / MLK-SEC).
 * Allows staffing clerks and supervisors to connect simultaneously on multiple Android phones
 * while keeping the Master KeyGen key private and revocable with 1 click.
 */
export async function manageDirectorateMobileCode(
  masterPin: string,
  action: 'get' | 'rotate' | 'disable' | 'enable' = 'get'
): Promise<DirectorateMobileCodeResponse> {
  const cleanPin = (masterPin || '').trim().toUpperCase();
  if (!cleanPin) {
    return {
      authorized: false,
      pool: null,
      label: '',
      mobileAccessCode: '',
      mobileCodeEnabled: false,
      updatedAt: '',
      error: 'يرجى الدخول بمفتاح الملاك الرئيسي أولاً.'
    };
  }

  try {
    const client = getSupabase();
    const { data, error } = await client.rpc('manage_directorate_mobile_code', {
      p_master_pin: cleanPin,
      p_action: action
    });

    if (error) {
      return {
        authorized: false,
        pool: null,
        label: '',
        mobileAccessCode: '',
        mobileCodeEnabled: false,
        updatedAt: '',
        error: error.message.includes('manage_directorate_mobile_code')
          ? 'دالة كود الهواتف (manage_directorate_mobile_code) غير مفعّلة في Supabase بعد. شغّل ملف supabase_directorate_staffing_addon.sql المحدّث في SQL Editor.'
          : `تعذر الاتصال بالسحابة: ${error.message}`
      };
    }

    if (!data || data.authorized !== true) {
      return {
        authorized: false,
        pool: null,
        label: '',
        mobileAccessCode: '',
        mobileCodeEnabled: false,
        updatedAt: '',
        error: data?.message || 'غير مصرح بإدارة كود الهواتف بهذا المفتاح.'
      };
    }

    return {
      authorized: true,
      pool: data.pool === 'primary' ? 'primary' : 'secondary',
      label: data.label || '',
      mobileAccessCode: String(data.mobile_access_code || '').trim().toUpperCase(),
      mobileCodeEnabled: data.mobile_code_enabled !== false,
      updatedAt: data.mobile_code_updated_at || new Date().toISOString()
    };
  } catch (err: any) {
    return {
      authorized: false,
      pool: null,
      label: '',
      mobileAccessCode: '',
      mobileCodeEnabled: false,
      updatedAt: '',
      error: err?.message || 'حدث خطأ أثناء الاتصال بالسحابة.'
    };
  }
}

export interface CloudDirectorateResponse {
  authorized: boolean;
  pool: SchoolTier | null;
  label: string;
  scopeLevel?: OrgScopeLevel;
  countryCode?: string;
  governorateCode?: string;
  districtCode?: string;
  schools: CloudStaffingSnapshot[];
  fetchedAt: string;
  error?: string;
}

const WEEK_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];

function normalizeText(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/^(أ\.|ا\.|الاستاذ|الأستاذ|استاذ|أستاذ|الست|ست|د\.|دكتور)\s+/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function classifyStaffDuty(
  jobTitle: string,
  functionalTitle: string,
  specialization: string,
  actualSubject: string,
  status: string,
  leaveType?: string,
  excuseReason?: string
): { category: StaffDutyCategory; label: string; countsInSubject: boolean } {
  const stNorm = normalizeText(status || 'مستمر');
  const titleNorm = normalizeText(`${jobTitle || ''} ${functionalTitle || ''}`);
  const specNorm = normalizeText(`${specialization || ''} ${actualSubject || ''}`);
  const combined = `${titleNorm} ${specNorm}`;
  const cleanExcuse = (excuseReason || leaveType || '').trim();
  const hasRealExcuse = cleanExcuse.length > 1 && !normalizeText(cleanExcuse).includes('لا يوجد');
  const excuseSuffix = hasRealExcuse ? ` — ${cleanExcuse}` : '';

  if (stNorm.includes('مجاز') || (leaveType && leaveType.trim().length > 1 && !normalizeText(leaveType).includes('لا يوجد'))) {
    return { category: 'on_leave', label: `مجاز إجازة طويلة${excuseSuffix}`, countsInSubject: false };
  }
  if (stNorm.includes('منسب خارج')) {
    return { category: 'transferred_out', label: `منسب خارج المدرسة${excuseSuffix}`, countsInSubject: false };
  }
  if (titleNorm.includes('معاون')) {
    return { category: 'vice_principal', label: `معاون مدير${excuseSuffix || ' (إدارة / نصاب مخفف)'}`, countsInSubject: false };
  }
  if (titleNorm.includes('مدير')) {
    return { category: 'principal', label: `مدير مدرسة${excuseSuffix || ' (إدارة — مستثنى من العد)'}`, countsInSubject: false };
  }
  if (combined.includes('مرشد') || combined.includes('ارشاد')) {
    return { category: 'counselor', label: `مرشد تربوي${excuseSuffix || ' (مكلّف بالإرشاد)'}`, countsInSubject: false };
  }
  if (stNorm.includes('عذر') || stNorm.includes('مكلف')) {
    return { category: 'special_duty', label: `مكلّف / لديه عذر رسمي${excuseSuffix}`, countsInSubject: false };
  }
  if (
    combined.includes('كاتب') ||
    combined.includes('موظف') ||
    combined.includes('ادار') ||
    combined.includes('خدم') ||
    combined.includes('حارس') ||
    combined.includes('حرف') ||
    combined.includes('سائق') ||
    combined.includes('امين مخزن')
  ) {
    return { category: 'admin_staff', label: 'موظف إداري / خدمة (بدون حصص)', countsInSubject: false };
  }
  if (
    combined.includes('مفرغ') ||
    combined.includes('تفرغ') ||
    combined.includes('مكلف') ||
    combined.includes('مكتبه') ||
    combined.includes('مختبر') ||
    combined.includes('لجنه')
  ) {
    return { category: 'special_duty', label: 'مكلّف بعمل آخر / مفرّغ (بدون حصص)', countsInSubject: false };
  }
  if (stNorm.includes('منسب الى') || stNorm.includes('منسب لل')) {
    return { category: 'transferred_in', label: 'منسب إلى المدرسة (تدريسي)', countsInSubject: true };
  }
  return { category: 'teaching', label: 'مستمر بالتدريس', countsInSubject: true };
}

/**
 * Matches all schedule entries belonging to a specific authoritative staff member
 * without ever duplicating short names (e.g., "سجاد علي" matches "سجاد علي حسين" cleanly).
 */
function resolveScheduleMatchForStaff(
  fullName: string,
  scheduleTeacherCounts: Map<string, number>,
  scheduleTeacherSubjects?: Map<string, Map<string, number>>
): { assignedLessons: number; topScheduleSubject: string } {
  const fullNorm = normalizeText(fullName);
  if (!fullNorm) return { assignedLessons: 0, topScheduleSubject: '' };

  const tokens = fullNorm.split(' ').filter(Boolean);
  const firstTwo = tokens.slice(0, 2).join(' ');
  const firstThree = tokens.slice(0, 3).join(' ');

  let totalLessons = 0;
  const combinedSubMap = new Map<string, number>();

  for (const [schedKey, cnt] of scheduleTeacherCounts.entries()) {
    const schedTokens = schedKey.split(' ').filter(Boolean);
    const schedFirstTwo = schedTokens.slice(0, 2).join(' ');

    const isExact = schedKey === fullNorm;
    const isPrefixOfFull = schedTokens.length >= 2 && (fullNorm.startsWith(schedKey + ' ') || fullNorm === schedKey);
    const isFullPrefixOfSched = tokens.length >= 2 && schedKey.startsWith(fullNorm + ' ');
    const isSameFirstTwo = tokens.length >= 2 && schedTokens.length >= 2 && firstTwo === schedFirstTwo &&
      (tokens.length === 2 || schedTokens.length === 2 || (tokens[2] && schedTokens[2] && tokens[2] === schedTokens[2]));
    const isSameFirstThree = tokens.length >= 3 && schedTokens.length >= 3 && firstThree === schedTokens.slice(0, 3).join(' ');

    if (isExact || isPrefixOfFull || isFullPrefixOfSched || isSameFirstThree || isSameFirstTwo) {
      totalLessons += cnt;
      const subMap = scheduleTeacherSubjects?.get(schedKey);
      if (subMap) {
        subMap.forEach((sc, subName) => {
          combinedSubMap.set(subName, (combinedSubMap.get(subName) || 0) + sc);
        });
      }
    }
  }

  let topScheduleSubject = '';
  if (combinedSubMap.size > 0) {
    topScheduleSubject = Array.from(combinedSubMap.entries()).sort((a, b) => b[1] - a[1])[0][0];
  }
  return { assignedLessons: totalLessons, topScheduleSubject };
}

/**
 * Deduplicates authoritative staff names cleanly (merges "سجاد علي" into "سجاد علي حسين").
 */
function deduplicateStaffSummaries(list: CloudStaffMemberSummary[]): CloudStaffMemberSummary[] {
  // Sort longest full name first so short duplicates merge into the full name!
  const sorted = [...list].sort((a, b) => normalizeText(b.name).length - normalizeText(a.name).length);
  const kept: CloudStaffMemberSummary[] = [];

  for (const item of sorted) {
    const itemCode = String(item.staff_code || '').trim().toUpperCase();
    const norm = normalizeText(item.name);
    if (!norm) continue;
    const tokens = norm.split(' ').filter(Boolean);

    const existing = kept.find((k) => {
      const kCode = String(k.staff_code || '').trim().toUpperCase();
      if (itemCode && kCode && itemCode === kCode) return true;
      const kNorm = normalizeText(k.name);
      if (kNorm === norm) return true;
      const kTokens = kNorm.split(' ').filter(Boolean);
      // If shorter name has >= 2 tokens and is an exact prefix of an already kept fuller name (e.g. "سجاد علي" vs "سجاد علي حسين")
      if (tokens.length >= 2 && kTokens.length > tokens.length && kNorm.startsWith(norm + ' ')) {
        return true;
      }
      return false;
    });

    if (existing) {
      // Merge lessons if existing had 0 and duplicate had > 0
      if (existing.assigned_lessons === 0 && item.assigned_lessons > 0) {
        existing.assigned_lessons = item.assigned_lessons;
        existing.diff_hours = existing.legal_quota - existing.assigned_lessons;
      }
      if ((!existing.actual_subject || existing.actual_subject === 'عام') && item.actual_subject && item.actual_subject !== 'عام') {
        existing.actual_subject = item.actual_subject;
      }
    } else {
      kept.push({ ...item });
    }
  }

  return kept.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
}

function inferSchoolTier(config: AppConfig, students: Student[]): { tier: SchoolTier; stage: 'primary' | 'intermediate' | 'preparatory' | 'secondary' } {
  if (config.schoolStage === 'primary') {
    return { tier: 'primary', stage: 'primary' };
  }
  if (config.schoolStage === 'intermediate' || config.schoolStage === 'preparatory' || config.schoolStage === 'secondary') {
    return { tier: 'secondary', stage: config.schoolStage };
  }
  const schoolNameNorm = normalizeText(config.schoolName || '');
  if (schoolNameNorm.includes('ابتدائ')) {
    return { tier: 'primary', stage: 'primary' };
  }
  if (schoolNameNorm.includes('متوسط')) {
    return { tier: 'secondary', stage: 'intermediate' };
  }
  if (schoolNameNorm.includes('اعداد')) {
    return { tier: 'secondary', stage: 'preparatory' };
  }
  const hasPrimaryGrade = students.some((s) => normalizeText(s.currentGrade || '').includes('ابتدائ'));
  if (hasPrimaryGrade) {
    return { tier: 'primary', stage: 'primary' };
  }
  return { tier: 'secondary', stage: 'secondary' };
}

function inferSchoolGender(config: AppConfig): 'boys' | 'girls' | 'mixed' {
  if (config.schoolGender) return config.schoolGender;
  const n = normalizeText(config.schoolName || '');
  if (n.includes('بنات') || n.includes('للبنات')) return 'girls';
  if (n.includes('مختلط')) return 'mixed';
  return 'boys';
}

function inferSchoolShift(config: AppConfig): 'morning' | 'evening' {
  if (config.schoolShift) return config.schoolShift;
  const n = normalizeText(config.schoolName || '');
  if (n.includes('مسائ')) return 'evening';
  return 'morning';
}

function computeLegalQuotaForStaff(member: StaffMember, sectionsCount: number): number {
  if (typeof member.legalQuota === 'number' && !Number.isNaN(member.legalQuota) && member.legalQuota >= 0) {
    return member.legalQuota;
  }
  const titleNorm = normalizeText(`${member.jobTitle || ''} ${member.functionalTitle || ''}`);
  if (titleNorm.includes('مدير')) {
    return sectionsCount >= 10 ? 0 : 4;
  }
  if (titleNorm.includes('معاون')) {
    return sectionsCount >= 14 ? 4 : 6;
  }
  const birthYearNum = parseInt(String(member.birthYear || '').replace(/\D/g, ''), 10);
  if (!isNaN(birthYearNum) && birthYearNum > 1940 && birthYearNum < 2015) {
    const age = new Date().getFullYear() - birthYearNum;
    if (age >= 58) return 16;
    if (age >= 55) return 18;
    if (age >= 50) return 20;
  }
  return 24;
}

function isNonTeachingSubject(subject: string): boolean {
  const n = normalizeText(subject);
  if (!n || n.length <= 1) return true;
  return (
    n.includes('ادار') ||
    n.includes('مفرغ') ||
    n.includes('تفرغ') ||
    n.includes('شاغر') ||
    n.includes('خدم') ||
    n.includes('حارس') ||
    n.includes('كاتب') ||
    n.includes('مرشد') ||
    n.includes('لا يوجد')
  );
}

/**
 * Builds a lightweight, privacy-safe staffing snapshot (ZERO student names or grades)
 * to attach automatically inside schools.config.staffing_snapshot during regular cloud sync.
 */
export function buildCloudStaffingSnapshot(
  schoolId: string,
  config: AppConfig,
  staff: StaffMember[],
  students: Student[],
  scheduleMap?: DayScheduleMap
): CloudStaffingSnapshot {
  const { tier, stage } = inferSchoolTier(config, students);
  const shift = inferSchoolShift(config);
  const gender = inferSchoolGender(config);

  // Active students & unique sections count
  const activeStudents = students.filter((s) => {
    const st = normalizeText(s.status || 'مستمر');
    return !st.includes('غادر') && !st.includes('متخرج') && !st.includes('مفصول') && st !== 'transferred' && st !== 'graduated';
  });
  const studentSections = new Set<string>();
  activeStudents.forEach((s) => {
    const g = (s.currentGrade || '').trim();
    const sec = (s.section || 'أ').trim();
    if (g) studentSections.add(`${g}|${sec}`);
  });

  // Analyze actual scheduleMap for exact weekly lesson counts per teacher, per subject, unassigned (teacher-less) lessons, and cross-specialization coverage
  const scheduleTeacherCounts = new Map<string, number>();
  const scheduleSubjectCounts = new Map<string, number>();
  const scheduleUnassignedBySubject = new Map<string, number>();
  const scheduleSubjectTeacherLessons = new Map<string, Map<string, number>>();
  let maxScheduleRows = 0;

  if (scheduleMap) {
    WEEK_DAYS.forEach((day) => {
      const rows = scheduleMap[day];
      if (!Array.isArray(rows)) return;
      if (rows.length > maxScheduleRows) maxScheduleRows = rows.length;
      rows.forEach((row) => {
        if (!row?.lessons) return;
        const cells = [
          row.lessons.lesson1,
          row.lessons.lesson2,
          row.lessons.lesson3,
          row.lessons.lesson4,
          row.lessons.lesson5,
          row.lessons.lesson6
        ];
        cells.forEach((cell) => {
          if (!cell || cell.isOff) return;
          const rawSub = (cell.subject || '').trim();
          const stdSub = standardizeSubjectName(rawSub);
          const teacherNorm = normalizeText(cell.teacherName || '');
          const isTeacherVacant = !teacherNorm || teacherNorm.includes('شاغر') || teacherNorm.includes('بلا استاذ') || teacherNorm.includes('غير مخصص');

          if (stdSub && !isNonTeachingSubject(stdSub)) {
            scheduleSubjectCounts.set(stdSub, (scheduleSubjectCounts.get(stdSub) || 0) + 1);
            if (isTeacherVacant) {
              scheduleUnassignedBySubject.set(stdSub, (scheduleUnassignedBySubject.get(stdSub) || 0) + 1);
            } else {
              if (!scheduleSubjectTeacherLessons.has(stdSub)) {
                scheduleSubjectTeacherLessons.set(stdSub, new Map());
              }
              const subTeacherMap = scheduleSubjectTeacherLessons.get(stdSub)!;
              subTeacherMap.set(teacherNorm, (subTeacherMap.get(teacherNorm) || 0) + 1);
            }
          }
          if (!isTeacherVacant) {
            scheduleTeacherCounts.set(teacherNorm, (scheduleTeacherCounts.get(teacherNorm) || 0) + 1);
          }
        });
      });
    });
  }

  const sectionsCount = Math.max(studentSections.size, maxScheduleRows, 1);

  // Build authoritative staff summaries for ALL staff in the school register (including admin, counselors, leaves, transfers so 0-lesson reasons are 100% clear!)
  const rawStaffSummaries: CloudStaffMemberSummary[] = [];

  staff.forEach((member) => {
    const fullName = (
      member.fullName ||
      `${member.firstName || ''} ${member.secondName || ''} ${member.thirdName || ''} ${member.titleName || ''}`
    )
      .replace(/\s+/g, ' ')
      .trim();
    if (!fullName) return;

    const rawSubject = (member.actualSubjectTaught || member.specialization || '').trim();
    const stdSubject = isNonTeachingSubject(rawSubject) ? rawSubject : standardizeSubjectName(rawSubject);

    const duty = classifyStaffDuty(
      member.jobTitle || '',
      member.functionalTitle || '',
      member.specialization || '',
      member.actualSubjectTaught || '',
      member.status || 'مستمر',
      member.leaveType,
      member.excuseReason
    );

    // Match teacher's actual lessons strictly from scheduleMap first, else fallback to teachingQuota
    const schedMatch = resolveScheduleMatchForStaff(fullName, scheduleTeacherCounts);
    let assignedLessons = schedMatch.assignedLessons;
    if (assignedLessons === 0 && (duty.countsInSubject || duty.category === 'principal' || duty.category === 'vice_principal')) {
      assignedLessons = Math.max(0, Number(member.teachingQuota) || 0);
    }

    const legalQuota =
      duty.category === 'on_leave' ||
      duty.category === 'transferred_out' ||
      duty.category === 'counselor' ||
      duty.category === 'admin_staff' ||
      duty.category === 'special_duty'
        ? 0
        : computeLegalQuotaForStaff(member, sectionsCount);

    rawStaffSummaries.push({
      staff_code: member.staffCode || '',
      name: fullName,
      job_title: (member.jobTitle || (tier === 'primary' ? 'معلم' : 'مدرس')).trim(),
      specialization: (member.specialization || stdSubject || 'عام').trim(),
      actual_subject: stdSubject || (member.specialization || 'عام').trim(),
      assigned_lessons: assignedLessons,
      legal_quota: legalQuota,
      diff_hours: Math.max(0, legalQuota) - assignedLessons,
      status: member.status || 'مستمر',
      gender: member.gender,
      duty_category: duty.category,
      duty_label: duty.label,
      counts_in_subject: duty.countsInSubject,
      school_direct_year: String(member.schoolDirectYear || '').trim(),
      birth_year: String(member.birthYear || '').trim()
    });
  });

  const staffSummaries = deduplicateStaffSummaries(rawStaffSummaries);

  // Build per-subject staffing balance summary
  const subjectSet = new Set<string>();
  scheduleSubjectCounts.forEach((_, sub) => subjectSet.add(sub));
  staffSummaries.forEach((st) => {
    if (st.counts_in_subject && st.actual_subject && !isNonTeachingSubject(st.actual_subject)) {
      subjectSet.add(st.actual_subject);
    }
  });
  // If neither schedule nor staff had subjects yet, include default core subjects for the tier
  if (subjectSet.size === 0) {
    Object.keys(SUBJECT_LESSONS_PER_SECTION[tier] || {}).forEach((sub) => subjectSet.add(sub));
  }

  const defaultLessonsMap = SUBJECT_LESSONS_PER_SECTION[tier] || {};
  const subjectSummary: CloudSubjectBalanceSummary[] = [];

  Array.from(subjectSet)
    .sort((a, b) => a.localeCompare(b, 'ar'))
    .forEach((subject) => {
      const subjectTeachers = staffSummaries.filter(
        (st) =>
          normalizeText(st.actual_subject) === normalizeText(subject) &&
          st.counts_in_subject &&
          !isExemptStaff({ jobTitle: st.job_title, specialization: st.specialization } as StaffMember)
      );

      // Include vice principal ONLY if they actually teach lessons; strictly exclude Principal from subject teacher count!
      const adminTeachingSubject = staffSummaries.filter(
        (st) =>
          normalizeText(st.actual_subject) === normalizeText(subject) &&
          st.duty_category === 'vice_principal' &&
          st.assigned_lessons > 0
      );

      const combinedTeachers = [...subjectTeachers, ...adminTeachingSubject];
      const availableQuota = combinedTeachers.reduce((sum, t) => sum + t.legal_quota, 0);
      const assignedLessons = combinedTeachers.reduce((sum, t) => sum + t.assigned_lessons, 0);

      const fromSchedule = scheduleSubjectCounts.get(subject) || 0;
      const defaultPerSection = defaultLessonsMap[subject] || 3;
      const requiredLessons = fromSchedule > 0 ? fromSchedule : Math.max(assignedLessons, sectionsCount * defaultPerSection);

      const unassignedLessons = scheduleUnassignedBySubject.get(subject) || 0;
      let coveredByOtherSpecLessons = 0;
      const subTeachersMap = scheduleSubjectTeacherLessons.get(subject);
      if (subTeachersMap) {
        subTeachersMap.forEach((lessonCnt, teacherNorm) => {
          const matchedStaff = staffSummaries.find((st) => {
            const sn = normalizeText(st.name);
            return sn === teacherNorm || sn.startsWith(teacherNorm + ' ') || teacherNorm.startsWith(sn + ' ');
          });
          if (matchedStaff) {
            const specStd = standardizeSubjectName(matchedStaff.specialization || '');
            if (specStd && normalizeText(specStd) !== normalizeText(subject)) {
              coveredByOtherSpecLessons += lessonCnt;
            }
          }
        });
      }

      const diffHours = availableQuota - requiredLessons;
      let status: 'balanced' | 'surplus' | 'vacancy' = 'balanced';
      if (unassignedLessons > 0 || diffHours <= -8) {
        status = 'vacancy';
      } else if (diffHours >= 12) {
        status = 'surplus';
      }

      const urgentNeed = unassignedLessons > 0;
      const urgentNeedLabel = urgentNeed
        ? `🚨 حاجة ماسة (${unassignedLessons} حصة بلا أستاذ)`
        : coveredByOtherSpecLessons > 0
          ? `⚠️ مسدود مؤقتاً من اختصاص آخر (${coveredByOtherSpecLessons} حصة)`
          : 'لا توجد حاجة ماسة';

      subjectSummary.push({
        subject,
        teachers_count: combinedTeachers.length,
        required_lessons: requiredLessons,
        available_quota: availableQuota,
        assigned_lessons: assignedLessons,
        diff_hours: diffHours,
        status,
        unassigned_lessons: unassignedLessons,
        covered_by_other_spec_lessons: coveredByOtherSpecLessons,
        urgent_need: urgentNeed,
        urgent_need_label: urgentNeedLabel
      });
    });

  // Compute ultra-lean Academic, Absence & Out-of-Specialization Statistics (ZERO student names or individual grades!)
  const outOfSpecMap = new Map<string, CloudOutOfSpecTeacher>();
  scheduleSubjectTeacherLessons.forEach((teacherMap, taughtSub) => {
    teacherMap.forEach((lessonCnt, teacherNorm) => {
      const matchedStaff = staffSummaries.find((st) => {
        const sn = normalizeText(st.name);
        return sn === teacherNorm || sn.startsWith(teacherNorm + ' ') || teacherNorm.startsWith(sn + ' ');
      });
      if (!matchedStaff) return;
      const specStd = standardizeSubjectName(matchedStaff.specialization || '');
      if (!specStd || isNonTeachingSubject(specStd) || normalizeText(specStd) === 'عام') return;
      if (normalizeText(specStd) !== normalizeText(taughtSub)) {
        const key = matchedStaff.staff_code || normalizeText(matchedStaff.name);
        const cur = outOfSpecMap.get(key) || {
          staff_code: matchedStaff.staff_code || '',
          name: matchedStaff.name,
          original_specialization: specStd,
          taught_subjects: [],
          out_of_spec_lessons: 0,
          total_assigned_lessons: matchedStaff.assigned_lessons
        };
        if (!cur.taught_subjects.includes(taughtSub)) {
          cur.taught_subjects.push(taughtSub);
        }
        cur.out_of_spec_lessons += lessonCnt;
        outOfSpecMap.set(key, cur);
      }
    });
  });
  // Also catch staff whose explicit `actual_subject` differs from `specialization` when no schedule cell caught them
  staffSummaries.forEach((st) => {
    if (!st.counts_in_subject || st.assigned_lessons <= 0) return;
    const specStd = standardizeSubjectName(st.specialization || '');
    const actStd = standardizeSubjectName(st.actual_subject || '');
    if (!specStd || !actStd || isNonTeachingSubject(specStd) || isNonTeachingSubject(actStd) || normalizeText(specStd) === 'عام') return;
    if (normalizeText(specStd) !== normalizeText(actStd)) {
      const key = st.staff_code || normalizeText(st.name);
      if (!outOfSpecMap.has(key)) {
        outOfSpecMap.set(key, {
          staff_code: st.staff_code || '',
          name: st.name,
          original_specialization: specStd,
          taught_subjects: [actStd],
          out_of_spec_lessons: st.assigned_lessons,
          total_assigned_lessons: st.assigned_lessons
        });
      }
    }
  });
  const outOfSpecTeachers = Array.from(outOfSpecMap.values()).sort((a, b) => b.out_of_spec_lessons - a.out_of_spec_lessons);

  // Grade distribution & Absences + Pass / Makeup / Fail aggregates
  const gradeMap = new Map<string, { studentsCount: number; sections: Set<string> }>();
  const subjectScoreAgg = new Map<string, { evaluated: number; passed: number; failed: number; scoreSum: number }>();
  let evaluatedStudentsCount = 0;
  let passedStudentsCount = 0;
  let makeupStudentsCount = 0;
  let failedStudentsCount = 0;
  let totalAbsencesRecorded = 0;
  let studentsWithAbsencesCount = 0;
  let highAbsenceStudentsCount = 0;

  activeStudents.forEach((std) => {
    const gradeName = (std.currentGrade || 'غير محدد').trim();
    const secName = (std.section || 'أ').trim();
    const gRec = gradeMap.get(gradeName) || { studentsCount: 0, sections: new Set<string>() };
    gRec.studentsCount += 1;
    gRec.sections.add(secName);
    gradeMap.set(gradeName, gRec);

    const abs = Math.max(0, Number(std.absencesCount) || 0);
    totalAbsencesRecorded += abs;
    if (abs > 0) studentsWithAbsencesCount += 1;
    if (abs >= 7) highAbsenceStudentsCount += 1;

    const marks = Array.isArray(std.marksHistory) ? std.marksHistory : [];
    const targetYear = std.registrationYear || (marks[marks.length - 1]?.year ?? '');
    const yearMarks = targetYear ? marks.filter((m) => !m.year || m.year === targetYear) : marks;

    let studentEvaluatedSubjects = 0;
    let studentFailedSubjects = 0;

    yearMarks.forEach((m) => {
      const candidates = [
        m.finalGrade,
        m.secondRound,
        m.final,
        m.total,
        m.yearlyEffort,
        m.annualAverage,
        m.midtermFinalGrade,
        m.midtermTotal,
        m.midterm,
        m.term2Avg,
        m.secondSemester,
        m.term1Avg,
        m.firstSemester
      ];
      const numericScore = candidates.find((v) => typeof v === 'number' && !Number.isNaN(v) && v > 0);
      if (typeof numericScore !== 'number') return;

      const subName = standardizeSubjectName(m.subject || 'عام');
      studentEvaluatedSubjects += 1;
      const isPass = numericScore >= 50;
      if (!isPass) studentFailedSubjects += 1;

      const agg = subjectScoreAgg.get(subName) || { evaluated: 0, passed: 0, failed: 0, scoreSum: 0 };
      agg.evaluated += 1;
      if (isPass) agg.passed += 1;
      else agg.failed += 1;
      agg.scoreSum += numericScore;
      subjectScoreAgg.set(subName, agg);
    });

    if (studentEvaluatedSubjects > 0) {
      evaluatedStudentsCount += 1;
      if (studentFailedSubjects === 0) passedStudentsCount += 1;
      else if (studentFailedSubjects <= 2) makeupStudentsCount += 1;
      else failedStudentsCount += 1;
    }
  });

  const subjectResults: CloudSubjectResultStat[] = Array.from(subjectScoreAgg.entries())
    .map(([subject, v]) => ({
      subject,
      evaluated_count: v.evaluated,
      passed_count: v.passed,
      failed_count: v.failed,
      pass_rate_pct: v.evaluated > 0 ? Math.round((v.passed / v.evaluated) * 1000) / 10 : 0,
      average_score: v.evaluated > 0 ? Math.round((v.scoreSum / v.evaluated) * 10) / 10 : 0
    }))
    .sort((a, b) => a.pass_rate_pct - b.pass_rate_pct);

  const teachingStaff = staffSummaries.filter((s) => s.counts_in_subject);
  const totalReqLessons = subjectSummary.reduce((acc, s) => acc + s.required_lessons, 0);
  const totalUnassignedLessons = subjectSummary.reduce((acc, s) => acc + (s.unassigned_lessons || 0), 0);
  const totalAssignedLessons = Math.max(0, totalReqLessons - totalUnassignedLessons);

  const academicStats: CloudSchoolAcademicStats = {
    total_students: activeStudents.length,
    sections_count: sectionsCount,
    avg_students_per_section: sectionsCount > 0 ? Math.round((activeStudents.length / sectionsCount) * 10) / 10 : 0,
    vacant_classrooms: Number(config.vacantClassrooms) || 0,
    grade_distribution: Array.from(gradeMap.entries())
      .map(([grade, v]) => ({ grade, students_count: v.studentsCount, sections_count: v.sections.size }))
      .sort((a, b) => a.grade.localeCompare(b.grade, 'ar')),
    teaching_staff_count: teachingStaff.length,
    principal_count: staffSummaries.filter((s) => s.duty_category === 'principal').length,
    vice_principal_count: staffSummaries.filter((s) => s.duty_category === 'vice_principal').length,
    counselor_count: staffSummaries.filter((s) => s.duty_category === 'counselor').length,
    admin_staff_count: staffSummaries.filter((s) => s.duty_category === 'admin_staff').length,
    on_leave_count: staffSummaries.filter((s) => s.duty_category === 'on_leave').length,
    transferred_out_count: staffSummaries.filter((s) => s.duty_category === 'transferred_out').length,
    special_duty_count: staffSummaries.filter((s) => s.duty_category === 'special_duty').length,
    avg_teacher_quota:
      teachingStaff.length > 0
        ? Math.round((teachingStaff.reduce((acc, t) => acc + t.assigned_lessons, 0) / teachingStaff.length) * 10) / 10
        : 0,
    out_of_spec_teachers_count: outOfSpecTeachers.length,
    out_of_spec_lessons_total: outOfSpecTeachers.reduce((acc, t) => acc + t.out_of_spec_lessons, 0),
    out_of_spec_teachers: outOfSpecTeachers,
    total_required_lessons: totalReqLessons,
    total_assigned_lessons: totalAssignedLessons,
    total_unassigned_lessons: totalUnassignedLessons,
    schedule_coverage_pct: totalReqLessons > 0 ? Math.round((totalAssignedLessons / totalReqLessons) * 1000) / 10 : 100,
    evaluated_students_count: evaluatedStudentsCount,
    passed_students_count: passedStudentsCount,
    makeup_students_count: makeupStudentsCount,
    failed_students_count: failedStudentsCount,
    pass_rate_pct: evaluatedStudentsCount > 0 ? Math.round((passedStudentsCount / evaluatedStudentsCount) * 1000) / 10 : 0,
    fail_rate_pct: evaluatedStudentsCount > 0 ? Math.round(((failedStudentsCount + makeupStudentsCount) / evaluatedStudentsCount) * 1000) / 10 : 0,
    subject_results: subjectResults,
    total_absences_recorded: totalAbsencesRecorded,
    students_with_absences_count: studentsWithAbsencesCount,
    high_absence_students_count: highAbsenceStudentsCount,
    avg_absences_per_student:
      activeStudents.length > 0 ? Math.round((totalAbsencesRecorded / activeStudents.length) * 10) / 10 : 0
  };

  return {
    version: 2,
    updated_at: new Date().toISOString(),
    school_id: schoolId,
    school_name: (config.schoolName || 'مدرسة غير مسماة').trim(),
    tier,
    stage,
    shift,
    gender,
    directorate: (config.directorateName || 'المديرية العامة للتربية').trim(),
    district: (config.sectionName || '').trim(),
    manager_name: (config.managerName || '').trim(),
    sections_count: sectionsCount,
    students_count: activeStudents.length,
    vacant_classrooms: Number(config.vacantClassrooms) || 0,
    total_classrooms: Number(config.totalClassrooms) || sectionsCount,
    // Strictly exclude Principal from teacher count
    teachers_total: staffSummaries.filter((s) => s.duty_category !== 'principal').length,
    surplus_subjects_count: subjectSummary.filter((s) => s.status === 'surplus').length,
    vacancy_subjects_count: subjectSummary.filter((s) => s.status === 'vacancy').length,
    staff: staffSummaries,
    subject_summary: subjectSummary,
    academic_stats: academicStats
  };
}

/**
 * Fetches live multi-school staffing summaries for either Primary or Secondary pool
 * via the read-only Supabase RPC `get_directorate_staffing(p_pool_pin)`.
 */
export async function fetchCloudDirectorateStaffing(poolPin: string): Promise<CloudDirectorateResponse> {
  const cleanPin = (poolPin || '').trim();
  if (!cleanPin) {
    return {
      authorized: false,
      pool: null,
      label: '',
      schools: [],
      fetchedAt: new Date().toISOString(),
      error: 'يرجى إدخال رمز الملاك (الابتدائي أو الثانوي).'
    };
  }

  try {
    const client = getSupabase();
    const { data, error } = await client.rpc('get_directorate_staffing', {
      p_pool_pin: cleanPin
    });

    if (error) {
      return {
        authorized: false,
        pool: null,
        label: '',
        schools: [],
        fetchedAt: new Date().toISOString(),
        error: error.message.includes('get_directorate_staffing')
          ? 'دالة الملاكين السحابية (get_directorate_staffing) غير مفعّلة في Supabase بعد. شغّل سكريبت الملحق في SQL Editor.'
          : `تعذر الاتصال بالسحابة: ${error.message}`
      };
    }

    if (!data || data.authorized !== true) {
      return {
        authorized: false,
        pool: null,
        label: '',
        schools: [],
        fetchedAt: new Date().toISOString(),
        error: data?.message || 'رمز الملاك غير صحيح.'
      };
    }

    const rawSchools = Array.isArray(data.schools) ? data.schools : [];
    const resolvedPool: SchoolTier = data.pool === 'primary' ? 'primary' : 'secondary';
    const schools: CloudStaffingSnapshot[] = rawSchools.map((row: any) => {
      const snap = row?.snapshot && typeof row.snapshot === 'object' ? row.snapshot : {};
      let staffArr: CloudStaffMemberSummary[] = Array.isArray(snap.staff) ? snap.staff : [];
      let subjectArr: CloudSubjectBalanceSummary[] = Array.isArray(snap.subject_summary) ? snap.subject_summary : [];
      let sectionsCount = Number(snap.sections_count) || Number(row?.classes_count) || 0;

      // Live fallback for schools synced before v8.0.5: derive teachers & schedule quotas directly from live_teachers + live_schedule!
      const liveTeachers: any[] = Array.isArray(row?.live_teachers) ? row.live_teachers : [];
      const liveSchedule: DayScheduleMap | null =
        row?.live_schedule && typeof row.live_schedule === 'object' ? (row.live_schedule as DayScheduleMap) : null;

      if (staffArr.length === 0 && (liveTeachers.length > 0 || liveSchedule)) {
        const schedTeacherCounts = new Map<string, number>();
        const schedTeacherSubjects = new Map<string, Map<string, number>>();
        const schedSubjectCounts = new Map<string, number>();
        const schedUnassignedBySubject = new Map<string, number>();
        const schedSubjectTeacherLessons = new Map<string, Map<string, number>>();
        let maxSchedRows = 0;

        if (liveSchedule) {
          WEEK_DAYS.forEach((day) => {
            const rows = (liveSchedule as any)[day];
            if (!Array.isArray(rows)) return;
            if (rows.length > maxSchedRows) maxSchedRows = rows.length;
            rows.forEach((r: any) => {
              if (!r?.lessons) return;
              const cells = [
                r.lessons.lesson1,
                r.lessons.lesson2,
                r.lessons.lesson3,
                r.lessons.lesson4,
                r.lessons.lesson5,
                r.lessons.lesson6
              ];
              cells.forEach((cell: any) => {
                if (!cell || cell.isOff) return;
                const stdSub = standardizeSubjectName(String(cell.subject || '').trim());
                const tRaw = String(cell.teacherName || '').trim();
                const tNorm = normalizeText(tRaw);
                const isTeacherVacant = !tNorm || tNorm.includes('شاغر') || tNorm.includes('بلا استاذ') || tNorm.includes('غير مخصص');

                if (stdSub && !isNonTeachingSubject(stdSub)) {
                  schedSubjectCounts.set(stdSub, (schedSubjectCounts.get(stdSub) || 0) + 1);
                  if (isTeacherVacant) {
                    schedUnassignedBySubject.set(stdSub, (schedUnassignedBySubject.get(stdSub) || 0) + 1);
                  } else {
                    if (!schedSubjectTeacherLessons.has(stdSub)) schedSubjectTeacherLessons.set(stdSub, new Map());
                    const sm = schedSubjectTeacherLessons.get(stdSub)!;
                    sm.set(tNorm, (sm.get(tNorm) || 0) + 1);
                  }
                }
                if (!isTeacherVacant) {
                  schedTeacherCounts.set(tNorm, (schedTeacherCounts.get(tNorm) || 0) + 1);
                  if (stdSub && !isNonTeachingSubject(stdSub)) {
                    if (!schedTeacherSubjects.has(tNorm)) schedTeacherSubjects.set(tNorm, new Map());
                    const m = schedTeacherSubjects.get(tNorm)!;
                    m.set(stdSub, (m.get(stdSub) || 0) + 1);
                  }
                }
              });
            });
          });
        }

        sectionsCount = Math.max(sectionsCount, maxSchedRows);

        // Authoritative source = school's Staff Register (`live_teachers`). NEVER push duplicate short names from schedule!
        const managerNorm = normalizeText(String(row?.manager_name || snap?.manager_name || ''));
        const managerFirstTwo = managerNorm.split(' ').filter(Boolean).slice(0, 2).join(' ');

        const rawLiveStaff = liveTeachers
          .map((lt: any) => {
            const tName = String(lt?.name || '').trim();
            if (!tName) return null;

            const tNorm = normalizeText(tName);
            const tFirstTwo = tNorm.split(' ').filter(Boolean).slice(0, 2).join(' ');
            const isMatchedPrincipal =
              managerNorm.length >= 4 &&
              (tNorm === managerNorm ||
                (tFirstTwo.length >= 4 && tFirstTwo === managerFirstTwo) ||
                tNorm.startsWith(managerNorm + ' ') ||
                managerNorm.startsWith(tNorm + ' '));

            const rawSpec = String(lt?.specialization || '').trim();
            const schedMatch = resolveScheduleMatchForStaff(tName, schedTeacherCounts, schedTeacherSubjects);
            const stdSpec =
              rawSpec && rawSpec !== 'عام' && !isNonTeachingSubject(rawSpec)
                ? standardizeSubjectName(rawSpec)
                : (schedMatch.topScheduleSubject || rawSpec || 'عام');
            const actualSub = schedMatch.topScheduleSubject || stdSpec;

            const duty = isMatchedPrincipal
              ? { category: 'principal' as StaffDutyCategory, label: 'مدير مدرسة (مستثنى من العد)', countsInSubject: false }
              : classifyStaffDuty(
                  resolvedPool === 'primary' ? 'معلم' : 'مدرس',
                  '',
                  rawSpec,
                  actualSub,
                  'مستمر'
                );
            const legalQuota =
              duty.category === 'counselor' ||
              duty.category === 'admin_staff' ||
              duty.category === 'special_duty' ||
              duty.category === 'on_leave' ||
              duty.category === 'transferred_out'
                ? 0
                : duty.category === 'principal'
                  ? (sectionsCount >= 10 ? 0 : 4)
                  : duty.category === 'vice_principal'
                    ? (sectionsCount >= 14 ? 4 : 6)
                    : 24;

            const rawIdStr = String(lt?.id || '');
            const extractedCodeMatch = rawIdStr.toUpperCase().match(/STF-\d{3,}/);
            return {
              staff_code: extractedCodeMatch ? extractedCodeMatch[0] : '',
              name: tName,
              job_title:
                duty.category === 'principal'
                  ? 'مدير مدرسة'
                  : duty.category === 'vice_principal'
                    ? 'معاون مدير'
                    : duty.category === 'counselor'
                      ? 'مرشد تربوي'
                      : duty.category === 'admin_staff'
                        ? 'موظف إداري'
                        : resolvedPool === 'primary'
                          ? 'معلم'
                          : 'مدرس',
              specialization: stdSpec,
              actual_subject: actualSub,
              assigned_lessons: schedMatch.assignedLessons,
              legal_quota: legalQuota,
              diff_hours: Math.max(0, legalQuota) - schedMatch.assignedLessons,
              status: 'مستمر',
              duty_category: duty.category,
              duty_label: duty.label,
              counts_in_subject: duty.countsInSubject,
              school_direct_year: '',
              birth_year: ''
            } as CloudStaffMemberSummary;
          })
          .filter(Boolean) as CloudStaffMemberSummary[];

        staffArr = deduplicateStaffSummaries(rawLiveStaff);

        // Compute per-subject balance strictly from authoritative deduplicated teaching staff + schedule
        const subSet = new Set<string>();
        schedSubjectCounts.forEach((_, s) => subSet.add(s));
        staffArr.forEach((st) => {
          if (st.counts_in_subject && st.actual_subject && !isNonTeachingSubject(st.actual_subject) && st.actual_subject !== 'عام') {
            subSet.add(st.actual_subject);
          }
        });
        const defMap = SUBJECT_LESSONS_PER_SECTION[resolvedPool] || {};
        subjectArr = Array.from(subSet)
          .sort((a, b) => a.localeCompare(b, 'ar'))
          .map((sub) => {
            const subTeachers = staffArr.filter(
              (st) =>
                normalizeText(st.actual_subject) === normalizeText(sub) &&
                (st.counts_in_subject || (st.duty_category === 'vice_principal' && st.assigned_lessons > 0))
            );
            const availableQuota = subTeachers.reduce((s, t) => s + t.legal_quota, 0);
            const assignedLessons = subTeachers.reduce((s, t) => s + t.assigned_lessons, 0);
            const fromSched = schedSubjectCounts.get(sub) || 0;
            const requiredLessons =
              fromSched > 0
                ? fromSched
                : sectionsCount > 0
                  ? Math.max(assignedLessons, sectionsCount * (defMap[sub] || 3))
                  : assignedLessons;
            const unassignedLessons = schedUnassignedBySubject.get(sub) || 0;

            let coveredByOtherSpecLessons = 0;
            const sm = schedSubjectTeacherLessons.get(sub);
            if (sm) {
              sm.forEach((lessonCnt, teacherNorm) => {
                const matchedStaff = staffArr.find((st) => {
                  const sn = normalizeText(st.name);
                  return sn === teacherNorm || sn.startsWith(teacherNorm + ' ') || teacherNorm.startsWith(sn + ' ');
                });
                if (matchedStaff) {
                  const specStd = standardizeSubjectName(matchedStaff.specialization || '');
                  if (specStd && normalizeText(specStd) !== normalizeText(sub)) {
                    coveredByOtherSpecLessons += lessonCnt;
                  }
                }
              });
            }

            const diffHours = availableQuota - requiredLessons;
            const status: 'balanced' | 'surplus' | 'vacancy' =
              unassignedLessons > 0 || diffHours <= -8 ? 'vacancy' : diffHours >= 12 ? 'surplus' : 'balanced';
            const urgentNeed = unassignedLessons > 0;
            const urgentNeedLabel = urgentNeed
              ? `🚨 حاجة ماسة (${unassignedLessons} حصة بلا أستاذ)`
              : coveredByOtherSpecLessons > 0
                ? `⚠️ مسدود مؤقتاً من اختصاص آخر (${coveredByOtherSpecLessons} حصة)`
                : 'لا توجد حاجة ماسة';
            return {
              subject: sub,
              teachers_count: subTeachers.length,
              required_lessons: requiredLessons,
              available_quota: availableQuota,
              assigned_lessons: assignedLessons,
              diff_hours: diffHours,
              status,
              unassigned_lessons: unassignedLessons,
              covered_by_other_spec_lessons: coveredByOtherSpecLessons,
              urgent_need: urgentNeed,
              urgent_need_label: urgentNeedLabel
            };
          });
      } else if (staffArr.length > 0) {
        // Ensure older v8.0.5 snapshots also get deduplicated and enriched with duty_category/duty_label!
        staffArr = deduplicateStaffSummaries(
          staffArr.map((st) => {
            if (st.duty_category && st.duty_label) return st;
            const duty = classifyStaffDuty(st.job_title, '', st.specialization, st.actual_subject, st.status);
            return {
              ...st,
              duty_category: duty.category,
              duty_label: duty.label,
              counts_in_subject: duty.countsInSubject
            };
          })
        );
      }

      const rawGender = String(snap.gender || row?.school_gender || '').toLowerCase();
      const nameNorm = normalizeText(row?.school_name || snap.school_name || '');
      const inferredGender: 'boys' | 'girls' | 'mixed' =
        rawGender === 'girls'
          ? 'girls'
          : rawGender === 'mixed'
            ? 'mixed'
            : rawGender === 'boys'
              ? 'boys'
              : nameNorm.includes('بنات') || nameNorm.includes('للبنات')
                ? 'girls'
                : nameNorm.includes('مختلط')
                  ? 'mixed'
                  : 'boys';
      const rawShift = String(snap.shift || row?.school_shift || '').toLowerCase();
      const inferredShift: 'morning' | 'evening' =
        rawShift === 'evening' || nameNorm.includes('مسائ') ? 'evening' : 'morning';

      const resolvedGovCode = String(row?.governorate_code || snap.governorate_code || '').trim().toUpperCase();
      const resolvedDistCode = String(row?.district_code || snap.district_code || '').trim().toUpperCase();
      const stampedMeta = resolvedGovCode
        ? resolveOrgStampFromCodes(resolvedGovCode, resolvedDistCode || 'ALL', Boolean(row?.org_verified))
        : null;

      return {
        version: Number(snap.version) || 1,
        updated_at: snap.updated_at || row?.updated_at || new Date().toISOString(),
        school_id: row?.school_id || snap.school_id || '',
        school_name: row?.school_name || snap.school_name || 'مدرسة مرتبطة',
        tier: (snap.tier === 'primary' || resolvedPool === 'primary') ? 'primary' : 'secondary',
        stage: snap.stage || (resolvedPool === 'primary' ? 'primary' : 'secondary'),
        shift: inferredShift,
        gender: inferredGender,
        country_code: String(row?.country_code || 'IQ'),
        governorate_code: resolvedGovCode,
        district_code: resolvedDistCode,
        org_verified: Boolean(row?.org_verified),
        directorate: stampedMeta?.governorateNameAr || snap.directorate || row?.directorate || '',
        district: (resolvedDistCode && resolvedDistCode !== 'ALL' ? stampedMeta?.districtNameAr : '') || snap.district || row?.district || '',
        manager_name: snap.manager_name || row?.manager_name || '',
        sections_count: sectionsCount,
        students_count: Number(snap.students_count) || 0,
        vacant_classrooms: Number(snap.vacant_classrooms) || 0,
        total_classrooms: Number(snap.total_classrooms) || sectionsCount,
        // Strictly exclude Principal from teacher count
        teachers_total:
          staffArr.length > 0
            ? staffArr.filter((st) => st.duty_category !== 'principal').length
            : Number(snap.teachers_total) || Number(row?.teachers_count) || 0,
        surplus_subjects_count: subjectArr.filter((s) => s.status === 'surplus').length,
        vacancy_subjects_count: subjectArr.filter((s) => s.status === 'vacancy').length,
        staff: staffArr,
        subject_summary: subjectArr,
        academic_stats: snap.academic_stats && typeof snap.academic_stats === 'object' ? snap.academic_stats : undefined
      };
    });

    const rawScope = String(data.scope_level || 'national').toLowerCase();
    const resolvedScopeLevel: OrgScopeLevel =
      rawScope === 'district' ? 'district' : rawScope === 'governorate' ? 'governorate' : 'national';

    return {
      authorized: true,
      pool: data.pool === 'primary' ? 'primary' : 'secondary',
      label: data.label || (data.pool === 'primary' ? 'ملاك التعليم الابتدائي' : 'ملاك التعليم الثانوي الموحد'),
      scopeLevel: resolvedScopeLevel,
      countryCode: String(data.country_code || 'IQ').toUpperCase(),
      governorateCode: String(data.governorate_code || 'ALL').toUpperCase(),
      districtCode: String(data.district_code || 'ALL').toUpperCase(),
      schools,
      fetchedAt: data.fetched_at || new Date().toISOString()
    };
  } catch (err: any) {
    return {
      authorized: false,
      pool: null,
      label: '',
      scopeLevel: 'national',
      countryCode: 'IQ',
      governorateCode: 'ALL',
      districtCode: 'ALL',
      schools: [],
      fetchedAt: new Date().toISOString(),
      error: err?.message || 'حدث خطأ أثناء الاتصال بسحابة الملاكين.'
    };
  }
}

/**
 * Rich, read-only in-memory simulation dataset (never written to Supabase)
 * so the supervisor can inspect and test full teachers, specializations, and schedule quotas clearly.
 */
export function buildSimulationStaffingPool(pool: SchoolTier): CloudStaffingSnapshot[] {
  const nowIso = new Date().toISOString();
  const makeSchool = (
    id: string,
    name: string,
    stage: 'primary' | 'intermediate' | 'preparatory' | 'secondary',
    shift: 'morning' | 'evening',
    gender: 'boys' | 'girls' | 'mixed',
    manager: string,
    sections: number,
    rawStaff: { name: string; spec: string; assigned: number; legal: number; year: string }[],
    reqMap: Record<string, number>
  ): CloudStaffingSnapshot => {
    const staff: CloudStaffMemberSummary[] = rawStaff.map((s) => ({
      name: s.name,
      job_title: pool === 'primary' ? 'معلم' : 'مدرس',
      specialization: s.spec,
      actual_subject: s.spec,
      assigned_lessons: s.assigned,
      legal_quota: s.legal,
      diff_hours: s.legal - s.assigned,
      status: 'مستمر',
      duty_category: 'teaching',
      duty_label: 'مستمر بالتدريس',
      counts_in_subject: true,
      school_direct_year: s.year,
      birth_year: ''
    }));
    const subjects = Array.from(new Set([...Object.keys(reqMap), ...staff.map((x) => x.actual_subject)])).sort((a, b) =>
      a.localeCompare(b, 'ar')
    );
    const subject_summary: CloudSubjectBalanceSummary[] = subjects.map((sub) => {
      const ts = staff.filter((t) => t.actual_subject === sub);
      const available = ts.reduce((a, b) => a + b.legal_quota, 0);
      const assigned = ts.reduce((a, b) => a + b.assigned_lessons, 0);
      const required = reqMap[sub] ?? assigned;
      const diff = available - required;
      const status: 'balanced' | 'surplus' | 'vacancy' = diff <= -8 ? 'vacancy' : diff >= 12 ? 'surplus' : 'balanced';
      return {
        subject: sub,
        teachers_count: ts.length,
        required_lessons: required,
        available_quota: available,
        assigned_lessons: assigned,
        diff_hours: diff,
        status
      };
    });
    return {
      version: 1,
      updated_at: nowIso,
      school_id: id,
      school_name: name,
      tier: pool,
      stage,
      shift,
      gender,
      directorate: 'مديرية تربية ديالى (محاكاة تجريبية)',
      district: 'بعقوبة المركز',
      manager_name: manager,
      sections_count: sections,
      students_count: sections * 34,
      vacant_classrooms: 2,
      total_classrooms: sections + 2,
      teachers_total: staff.length,
      surplus_subjects_count: subject_summary.filter((s) => s.status === 'surplus').length,
      vacancy_subjects_count: subject_summary.filter((s) => s.status === 'vacancy').length,
      staff,
      subject_summary
    };
  };

  if (pool === 'primary') {
    return [
      makeSchool(
        'SIM-PRI-01',
        'مدرسة النور الابتدائية للبنين (تجريبية)',
        'primary',
        'morning',
        'boys',
        'أ. جاسم محمد البياتي',
        12,
        [
          { name: 'خالد وليد العاني', spec: 'اللغة العربية', assigned: 14, legal: 24, year: '2024' },
          { name: 'طه ياسين القيسي', spec: 'اللغة العربية', assigned: 24, legal: 24, year: '2018' },
          { name: 'سامر عدنان العبيدي', spec: 'اللغة العربية', assigned: 20, legal: 20, year: '2015' },
          { name: 'عمر طارق النعيمي', spec: 'الرياضيات', assigned: 24, legal: 24, year: '2022' },
          { name: 'علي حسين التميمي', spec: 'الرياضيات', assigned: 22, legal: 24, year: '2020' },
          { name: 'حيدر كاظم الدليمي', spec: 'اللغة الإنكليزية', assigned: 24, legal: 24, year: '2021' },
          { name: 'زيد ماجد الزبيدي', spec: 'العلوم', assigned: 24, legal: 24, year: '2019' }
        ],
        { 'اللغة العربية': 54, 'الرياضيات': 48, 'اللغة الإنكليزية': 36, 'العلوم': 36 }
      ),
      makeSchool(
        'SIM-PRI-02',
        'مدرسة الأمل الابتدائية للبنات (تجريبية)',
        'primary',
        'morning',
        'girls',
        'أ. هدى كريم العبيدي',
        10,
        [
          { name: 'نور الهدى صالح الشكرجي', spec: 'اللغة العربية', assigned: 24, legal: 24, year: '2019' },
          { name: 'مروة عبد الكريم الحديثي', spec: 'الرياضيات', assigned: 24, legal: 24, year: '2021' },
          { name: 'زينب علي الربيعي', spec: 'اللغة الإنكليزية', assigned: 16, legal: 24, year: '2023' },
          { name: 'سارة سعدون الجنابي', spec: 'العلوم', assigned: 20, legal: 24, year: '2022' }
        ],
        { 'اللغة العربية': 42, 'الرياضيات': 40, 'اللغة الإنكليزية': 24, 'العلوم': 28 }
      )
    ];
  }

  return [
    makeSchool(
      'SIM-SEC-01',
      'إعدادية ابن رشد للبنين (تجريبية)',
      'preparatory',
      'morning',
      'boys',
      'أ. نصير مزهر الشمري',
      14,
      [
        { name: 'أحمد كريم الجبوري', spec: 'الرياضيات', assigned: 16, legal: 24, year: '2024' },
        { name: 'محمود جبار العزاوي', spec: 'الرياضيات', assigned: 24, legal: 24, year: '2017' },
        { name: 'مصطفى عبد الله السامرائي', spec: 'الرياضيات', assigned: 18, legal: 20, year: '2014' },
        { name: 'حيدر صباح التميمي', spec: 'الفيزياء', assigned: 24, legal: 24, year: '2021' },
        { name: 'كرار فالح الخفاجي', spec: 'الكيمياء', assigned: 22, legal: 24, year: '2020' },
        { name: 'وسام نوري الدليمي', spec: 'اللغة العربية', assigned: 24, legal: 24, year: '2018' },
        { name: 'عمار قاسم البياتي', spec: 'اللغة الإنكليزية', assigned: 24, legal: 24, year: '2019' }
      ],
      { 'الرياضيات': 56, 'الفيزياء': 36, 'الكيمياء': 30, 'اللغة العربية': 48, 'اللغة الإنكليزية': 42 }
    ),
    makeSchool(
      'SIM-SEC-02',
      'ثانوية بلقيس للبنات (تجريبية)',
      'secondary',
      'morning',
      'girls',
      'أ. سهاد طارق المعموري',
      12,
      [
        { name: 'ميساء إبراهيم الحيالي', spec: 'الرياضيات', assigned: 24, legal: 24, year: '2017' },
        { name: 'سحر عبد الله الزيدي', spec: 'الفيزياء', assigned: 12, legal: 24, year: '2024' },
        { name: 'فاطمة جواد الموسوي', spec: 'الفيزياء', assigned: 20, legal: 20, year: '2016' },
        { name: 'رغد حميد الكعبي', spec: 'الأحياء', assigned: 22, legal: 24, year: '2021' },
        { name: 'إيمان رحيم العبودي', spec: 'اللغة العربية', assigned: 24, legal: 24, year: '2019' }
      ],
      { 'الرياضيات': 48, 'الفيزياء': 30, 'الأحياء': 24, 'اللغة العربية': 45 }
    ),
    makeSchool(
      'SIM-SEC-03',
      'متوسطة كعب بن مالك المسائية للبنين (تجريبية)',
      'intermediate',
      'evening',
      'boys',
      'أ. طارق جهاد كاظم',
      9,
      [
        { name: 'سلمان داود الشمري', spec: 'اللغة العربية', assigned: 24, legal: 24, year: '2022' },
        { name: 'ضرغام علي الدليمي', spec: 'الفيزياء', assigned: 20, legal: 24, year: '2023' },
        { name: 'حسن شاكر الزبيدي', spec: 'اللغة الإنكليزية', assigned: 24, legal: 24, year: '2021' },
        { name: 'مرتضى عباس الفتلاوي', spec: 'الأحياء', assigned: 18, legal: 24, year: '2022' }
      ],
      { 'الرياضيات': 36, 'اللغة العربية': 36, 'الفيزياء': 21, 'اللغة الإنكليزية': 30, 'الأحياء': 18 }
    )
  ];
}

function inferTeacherGenderFromSummary(
  teacher: CloudStaffMemberSummary,
  schoolGender: 'boys' | 'girls' | 'mixed'
): 'male' | 'female' {
  if (teacher.gender === 'male' || teacher.gender === 'female') return teacher.gender;
  const firstToken = normalizeText(teacher.name).split(' ')[0] || '';
  const commonFemaleHints = [
    'فاطمه', 'زينب', 'مريم', 'زهراء', 'نور', 'هدى', 'سحر', 'رغد', 'ايمان', 'ميساء',
    'سهاد', 'اسراء', 'دعاء', 'مروه', 'امنه', 'ساره', 'ضحى', 'ندى', 'منى', 'نهى',
    'رنا', 'هبه', 'شيماء', 'علا', 'سجى', 'صفا', 'لمى', 'حنين', 'تبارك', 'بتول',
    'بنين', 'غدير', 'ايه', 'الاء', 'وداد', 'انتصار', 'ابتسام', 'خوله', 'نادية', 'ناديه',
    'سلوى', 'ليلى', 'عبير', 'اميره', 'حنان', 'اشواق', 'افراح', 'انوار', 'بشرى', 'امل'
  ];
  if (commonFemaleHints.includes(firstToken) || firstToken.endsWith('ه')) {
    if (!['حمزه', 'اسامه', 'معاويه', 'طلحه', 'عكرمه', 'قتيبه', 'حذيفه', 'طه', 'عباده'].includes(firstToken)) {
      return 'female';
    }
  }
  if (schoolGender === 'girls') return 'female';
  return 'male';
}

function parseDirectYearScore(yearStr?: string): number {
  const digits = String(yearStr || '').replace(/\D/g, '');
  const y = parseInt(digits.slice(0, 4), 10);
  if (!Number.isNaN(y) && y >= 1970 && y <= 2035) return y;
  return 0; // Unknown year sorted after known recent years
}

/**
 * Automated Ministerial Staffing Settlement & Vacancy Coverage Engine
 * Strict rules enforced:
 * 1. Priority Order:
 *    - Priority 1 (🚨 حاجة ماسة): Subject has teacher-less lessons in school schedule (`unassigned_lessons > 0`).
 *    - Priority 2 (⚠️ مسدود مؤقتاً من اختصاص آخر): Subject has vacancy covered temporarily by another specialization.
 *    - Priority 3 (📉 شاغر نصاب): Subject has quota deficit (`diff_hours <= -8`).
 * 2. Strict Ministerial Movement Constraints:
 *    - Same pool only (Primary inside Primary; Secondary unified together).
 *    - Exclude Principal, Vice Principal, Counselor, Admin, On-Leave, Transferred-Out, and Special-Duty staff.
 *    - Strictly PROHIBIT female teachers for Evening shift schools.
 *    - Strongly prefer Male -> Boys schools & Female -> Girls schools.
 *    - Priority of movement goes to MOST RECENTLY JOINED teacher (`school_direct_year` descending), then most spare quota.
 *    - Automatically decides between Quota Completion (إكمال نصاب) vs Full Reallocation (نقل وتسوية ملاك).
 */
export function generateCloudAutoSettlementPlan(schools: CloudStaffingSnapshot[]): AutoSettlementPlan {
  const proposals: AutoSettlementProposal[] = [];
  const unresolvedVacancies: UnresolvedVacancyAlert[] = [];

  // Track remaining spare hours per teacher across proposals so the same teacher isn't over-allocated
  interface CandidatePoolEntry {
    key: string;
    school: CloudStaffingSnapshot;
    teacher: CloudStaffMemberSummary;
    gender: 'male' | 'female';
    subjectNorm: string;
    remainingSpareHours: number;
    schoolHasFullSurplus: boolean;
    directYearScore: number;
  }

  const candidatePool: CandidatePoolEntry[] = [];

  schools.forEach((school) => {
    const surplusSubjects = new Set(
      (school.subject_summary || [])
        .filter((s) => s.status === 'surplus' || s.diff_hours >= 4)
        .map((s) => normalizeText(s.subject))
    );

    (school.staff || []).forEach((st, idx) => {
      // Strictly exclude non-teaching, principals, vice principals, on-leave, transferred-out, and excused staff
      if (!st.counts_in_subject) return;
      if (
        st.duty_category === 'principal' ||
        st.duty_category === 'vice_principal' ||
        st.duty_category === 'counselor' ||
        st.duty_category === 'admin_staff' ||
        st.duty_category === 'on_leave' ||
        st.duty_category === 'transferred_out' ||
        st.duty_category === 'special_duty'
      ) {
        return;
      }

      const spare = Math.max(0, (st.legal_quota || 0) - (st.assigned_lessons || 0));
      const subNorm = normalizeText(st.actual_subject || st.specialization || '');
      if (!subNorm || subNorm === 'عام') return;

      const schoolSub = (school.subject_summary || []).find((s) => normalizeText(s.subject) === subNorm);
      const schoolHasFullSurplus = Boolean(schoolSub && schoolSub.status === 'surplus');

      // Eligible if teacher has >= 4 spare hours OR belongs to a school with full subject surplus
      if (spare >= 4 || (schoolHasFullSurplus && surplusSubjects.has(subNorm))) {
        candidatePool.push({
          key: `${school.school_id}__${st.name}__${idx}`,
          school,
          teacher: st,
          gender: inferTeacherGenderFromSummary(st, school.gender),
          subjectNorm: subNorm,
          remainingSpareHours: Math.max(spare, schoolHasFullSurplus ? 12 : spare),
          schoolHasFullSurplus,
          directYearScore: parseDirectYearScore(st.school_direct_year)
        });
      }
    });
  });

  // Collect all target vacancies across schools & sort by strict Priority 1 -> 2 -> 3
  interface TargetNeed {
    school: CloudStaffingSnapshot;
    sub: CloudSubjectBalanceSummary;
    subjectNorm: string;
    priorityRank: 1 | 2 | 3;
    priorityLabel: string;
    neededHours: number;
    unassignedLessons: number;
  }

  const targetNeeds: TargetNeed[] = [];

  schools.forEach((school) => {
    (school.subject_summary || []).forEach((sub) => {
      const unassigned = Number(sub.unassigned_lessons || 0);
      const coveredOther = Number(sub.covered_by_other_spec_lessons || 0);
      const deficit = Math.max(0, -sub.diff_hours);

      if (unassigned > 0) {
        targetNeeds.push({
          school,
          sub,
          subjectNorm: normalizeText(sub.subject),
          priorityRank: 1,
          priorityLabel: 'الأولوية 1 — 🚨 حاجة ماسة (حصص بلا أستاذ)',
          neededHours: Math.max(unassigned, deficit),
          unassignedLessons: unassigned
        });
      } else if (sub.status === 'vacancy' && coveredOther > 0) {
        targetNeeds.push({
          school,
          sub,
          subjectNorm: normalizeText(sub.subject),
          priorityRank: 2,
          priorityLabel: 'الأولوية 2 — ⚠️ شاغر مسدود مؤقتاً من اختصاص آخر',
          neededHours: Math.max(coveredOther, deficit),
          unassignedLessons: 0
        });
      } else if (sub.status === 'vacancy') {
        targetNeeds.push({
          school,
          sub,
          subjectNorm: normalizeText(sub.subject),
          priorityRank: 3,
          priorityLabel: 'الأولوية 3 — 📉 عجز نصاب وشاغر ملاك',
          neededHours: deficit,
          unassignedLessons: 0
        });
      }
    });
  });

  // Strict priority sorting: Priority 1 first, then highest unassigned lessons, then largest deficit
  targetNeeds.sort(
    (a, b) =>
      a.priorityRank - b.priorityRank ||
      b.unassignedLessons - a.unassignedLessons ||
      b.neededHours - a.neededHours
  );

  let proposalSeq = 1;
  let totalHoursCovered = 0;
  const coveredUrgentKeys = new Set<string>();

  for (const need of targetNeeds) {
    let remainingNeed = need.neededHours;
    let coveredAnyForThisNeed = false;

    while (remainingNeed >= 4) {
      // Find eligible candidates in same subject from OTHER schools inside the same pool
      const eligible = candidatePool
        .filter((c) => {
          if (c.school.school_id === need.school.school_id) return false;
          if (c.school.tier !== need.school.tier) return false;
          if (c.subjectNorm !== need.subjectNorm) return false;
          if (c.remainingSpareHours < 4) return false;

          // HARD MINISTERIAL RULE: Strictly prohibit female teachers in Evening shift schools!
          if (need.school.shift === 'evening' && c.gender === 'female') {
            return false;
          }
          return true;
        })
        .sort((a, b) => {
          // 1. Gender match preference (Male -> Boys, Female -> Girls)
          const genderScore = (cand: CandidatePoolEntry) => {
            if (need.school.gender === 'boys') return cand.gender === 'male' ? 2 : 0;
            if (need.school.gender === 'girls') return cand.gender === 'female' ? 2 : 0;
            return 1; // mixed
          };
          const gDiff = genderScore(b) - genderScore(a);
          if (gDiff !== 0) return gDiff;

          // 2. Full school surplus preferred over partial spare hours
          if (a.schoolHasFullSurplus !== b.schoolHasFullSurplus) {
            return a.schoolHasFullSurplus ? -1 : 1;
          }

          // 3. Ministerial Rule: Most recently joined teacher in school moves first!
          if (b.directYearScore !== a.directYearScore) {
            return b.directYearScore - a.directYearScore;
          }

          // 4. Highest spare hours available
          return b.remainingSpareHours - a.remainingSpareHours;
        });

      if (eligible.length === 0) break;

      const best = eligible[0];
      const lessonsToCover = Math.min(remainingNeed, best.remainingSpareHours);
      const isFullReallocation =
        best.schoolHasFullSurplus &&
        remainingNeed >= 12 &&
        best.remainingSpareHours >= 12;

      const movementType: 'quota_completion' | 'reallocation' = isFullReallocation
        ? 'reallocation'
        : 'quota_completion';
      const movementLabel = isFullReallocation
        ? '🚚 نقل وتسوية ملاك (فائض كامل)'
        : '🔄 إكمال نصاب (مع بقائه بملاكه الأصلي)';

      const justifications: string[] = [];
      if (need.priorityRank === 1) {
        justifications.push(`أولوية قصوى: وجود (${need.unassignedLessons}) حصة في جدول المدرسة بلا أستاذ إطلاقاً.`);
      } else if (need.priorityRank === 2) {
        justifications.push(`أولوية ثانية: الشاغر مسدود مؤقتاً بأستاذ من اختصاص آخر ويحتاج لأستاذ الاختصاص.`);
      } else {
        justifications.push(`معالجة عجز نصاب في مادة (${need.sub.subject}) بمقدار (${need.neededHours}) حصة.`);
      }

      if (best.directYearScore > 0) {
        justifications.push(`ضابط الأقدمية: المرشّح هو الأحدث مباشرة في مدرسته (سنة ${best.teacher.school_direct_year}).`);
      } else {
        justifications.push(`متاح للتكليف: لديه (${best.remainingSpareHours}) حصة متبقية من نصابه القانوني.`);
      }

      if (need.school.shift === 'evening') {
        justifications.push(`ضابط المسائي: مرشّح ذكر مطابق لحظر الكادر النسوي في الدوام المسائي.`);
      } else if (
        (need.school.gender === 'boys' && best.gender === 'male') ||
        (need.school.gender === 'girls' && best.gender === 'female')
      ) {
        justifications.push(`تطابق الجنس: مطابق لجنس المدرسة (${need.school.gender === 'girls' ? 'بنات' : 'بنين'}).`);
      }

      proposals.push({
        id: `settle-${proposalSeq++}`,
        priorityRank: need.priorityRank,
        priorityLabel: need.priorityLabel,
        movementType,
        movementLabel,
        subject: need.sub.subject,
        sourceSchoolId: best.school.school_id,
        sourceSchoolName: best.school.school_name,
        sourceSchoolShift: best.school.shift,
        sourceSchoolGender: best.school.gender,
        targetSchoolId: need.school.school_id,
        targetSchoolName: need.school.school_name,
        targetSchoolShift: need.school.shift,
        targetSchoolGender: need.school.gender,
        teacherName: best.teacher.name,
        teacherGender: best.gender,
        teacherDirectYear: best.teacher.school_direct_year || 'لا يوجد',
        teacherAssignedLessons: best.teacher.assigned_lessons,
        teacherLegalQuota: best.teacher.legal_quota,
        lessonsToCover,
        targetUnassignedLessons: need.unassignedLessons,
        justifications
      });

      best.remainingSpareHours = Math.max(0, best.remainingSpareHours - lessonsToCover);
      remainingNeed = Math.max(0, remainingNeed - lessonsToCover);
      totalHoursCovered += lessonsToCover;
      coveredAnyForThisNeed = true;

      if (need.priorityRank === 1) {
        coveredUrgentKeys.add(`${need.school.school_id}__${need.subjectNorm}`);
      }
    }

    if (!coveredAnyForThisNeed || remainingNeed >= 8) {
      unresolvedVacancies.push({
        schoolId: need.school.school_id,
        schoolName: need.school.school_name,
        subject: need.sub.subject,
        priorityRank: need.priorityRank,
        priorityLabel: need.priorityLabel,
        unassignedLessons: need.unassignedLessons,
        shortageHours: remainingNeed,
        reason:
          need.school.shift === 'evening'
            ? 'لا يوجد فائض كافٍ من الكادر الذكوري في نفس الاختصاص داخل الحوض لتغطية الدوام المسائي — يتطلب تنسيباً أو تعييناً جديداً.'
            : 'لا يوجد فائض كافٍ في نفس الاختصاص داخل المدارس المرتبطة بهذا الحوض — يتطلب تعييناً أو تنسيباً من المديرية.'
      });
    }
  }

  return {
    proposals,
    unresolvedVacancies,
    coveredUrgentCount: coveredUrgentKeys.size,
    totalHoursCovered,
    generatedAt: new Date().toISOString()
  };
}

/**
 * Rolls up ANY list of schools (Single School -> Sub-Directorate -> General Directorate -> National Ministry)
 * into one unified, ultra-lean executive statistics report (ZERO student names or individual grades needed!).
 */
export function aggregateDirectorateStatistics(
  schools: CloudStaffingSnapshot[]
): DirectorateExecutiveStatistics {
  let totalStudents = 0;
  let totalSections = 0;
  let totalVacantClassrooms = 0;
  let totalClassrooms = 0;

  let totalStaffAll = 0;
  let teachingStaffCount = 0;
  let principalCount = 0;
  let vicePrincipalCount = 0;
  let counselorCount = 0;
  let adminStaffCount = 0;
  let onLeaveCount = 0;
  let transferredOutCount = 0;
  let specialDutyCount = 0;
  let totalTeacherAssignedForAvg = 0;

  let totalRequiredLessons = 0;
  let totalAssignedLessons = 0;
  let totalUnassignedLessons = 0;

  let evaluatedStudentsCount = 0;
  let passedStudentsCount = 0;
  let makeupStudentsCount = 0;
  let failedStudentsCount = 0;

  let totalAbsencesRecorded = 0;
  let studentsWithAbsencesCount = 0;
  let highAbsenceStudentsCount = 0;

  const outOfSpecTeachers: (CloudOutOfSpecTeacher & { schoolId: string; schoolName: string })[] = [];
  const gradeMap = new Map<string, { studentsCount: number; sectionsCount: number }>();
  const subjectResultMap = new Map<string, { evaluated: number; passed: number; failed: number; weightedScore: number }>();
  const specMap = new Map<string, { teachersCount: number; surplusCount: number; vacancyCount: number; urgentCount: number }>();

  schools.forEach((s) => {
    const st = s.academic_stats;
    totalStudents += st?.total_students ?? Number(s.students_count || 0);
    totalSections += st?.sections_count ?? Number(s.sections_count || 0);
    totalVacantClassrooms += st?.vacant_classrooms ?? Number(s.vacant_classrooms || 0);
    totalClassrooms += Number(s.total_classrooms || s.sections_count || 0);

    const staffList = Array.isArray(s.staff) ? s.staff : [];
    totalStaffAll += staffList.length;

    const schoolTeaching = staffList.filter((m) => m.counts_in_subject);
    teachingStaffCount += st?.teaching_staff_count ?? schoolTeaching.length;
    principalCount += st?.principal_count ?? staffList.filter((m) => m.duty_category === 'principal').length;
    vicePrincipalCount += st?.vice_principal_count ?? staffList.filter((m) => m.duty_category === 'vice_principal').length;
    counselorCount += st?.counselor_count ?? staffList.filter((m) => m.duty_category === 'counselor').length;
    adminStaffCount += st?.admin_staff_count ?? staffList.filter((m) => m.duty_category === 'admin_staff').length;
    onLeaveCount += st?.on_leave_count ?? staffList.filter((m) => m.duty_category === 'on_leave').length;
    transferredOutCount += st?.transferred_out_count ?? staffList.filter((m) => m.duty_category === 'transferred_out').length;
    specialDutyCount += st?.special_duty_count ?? staffList.filter((m) => m.duty_category === 'special_duty').length;
    totalTeacherAssignedForAvg += schoolTeaching.reduce((acc, m) => acc + Number(m.assigned_lessons || 0), 0);

    // Out-of-specialization teachers (use precomputed snapshot or derive from staff specialization vs actual_subject)
    if (st && Array.isArray(st.out_of_spec_teachers) && st.out_of_spec_teachers.length > 0) {
      st.out_of_spec_teachers.forEach((o) => {
        outOfSpecTeachers.push({ ...o, schoolId: s.school_id, schoolName: s.school_name });
      });
    } else {
      staffList.forEach((m) => {
        if (!m.counts_in_subject || Number(m.assigned_lessons || 0) <= 0) return;
        const specStd = standardizeSubjectName(m.specialization || '');
        const actStd = standardizeSubjectName(m.actual_subject || '');
        if (!specStd || !actStd || isNonTeachingSubject(specStd) || isNonTeachingSubject(actStd) || normalizeText(specStd) === 'عام') return;
        if (normalizeText(specStd) !== normalizeText(actStd)) {
          outOfSpecTeachers.push({
            staff_code: m.staff_code || '',
            name: m.name,
            original_specialization: specStd,
            taught_subjects: [actStd],
            out_of_spec_lessons: Number(m.assigned_lessons || 0),
            total_assigned_lessons: Number(m.assigned_lessons || 0),
            schoolId: s.school_id,
            schoolName: s.school_name
          });
        }
      });
    }

    // Subject & specialization totals
    const subs = Array.isArray(s.subject_summary) ? s.subject_summary : [];
    const schoolReq = st?.total_required_lessons ?? subs.reduce((acc, b) => acc + Number(b.required_lessons || 0), 0);
    const schoolUnass = st?.total_unassigned_lessons ?? subs.reduce((acc, b) => acc + Number(b.unassigned_lessons || 0), 0);
    totalRequiredLessons += schoolReq;
    totalUnassignedLessons += schoolUnass;
    totalAssignedLessons += st?.total_assigned_lessons ?? Math.max(0, schoolReq - schoolUnass);

    schoolTeaching.forEach((m) => {
      const subName = standardizeSubjectName(m.actual_subject || m.specialization || 'عام');
      if (!subName || isNonTeachingSubject(subName)) return;
      const cur = specMap.get(subName) || { teachersCount: 0, surplusCount: 0, vacancyCount: 0, urgentCount: 0 };
      cur.teachersCount += 1;
      specMap.set(subName, cur);
    });
    subs.forEach((b) => {
      const subName = standardizeSubjectName(b.subject || 'عام');
      if (!subName || isNonTeachingSubject(subName)) return;
      const cur = specMap.get(subName) || { teachersCount: 0, surplusCount: 0, vacancyCount: 0, urgentCount: 0 };
      if (b.status === 'surplus') cur.surplusCount += 1;
      if (b.status === 'vacancy') cur.vacancyCount += 1;
      if (b.urgent_need || Number(b.unassigned_lessons || 0) > 0) cur.urgentCount += 1;
      specMap.set(subName, cur);
    });

    if (st) {
      evaluatedStudentsCount += Number(st.evaluated_students_count || 0);
      passedStudentsCount += Number(st.passed_students_count || 0);
      makeupStudentsCount += Number(st.makeup_students_count || 0);
      failedStudentsCount += Number(st.failed_students_count || 0);

      totalAbsencesRecorded += Number(st.total_absences_recorded || 0);
      studentsWithAbsencesCount += Number(st.students_with_absences_count || 0);
      highAbsenceStudentsCount += Number(st.high_absence_students_count || 0);

      (st.grade_distribution || []).forEach((g) => {
        const cur = gradeMap.get(g.grade) || { studentsCount: 0, sectionsCount: 0 };
        cur.studentsCount += Number(g.students_count || 0);
        cur.sectionsCount += Number(g.sections_count || 0);
        gradeMap.set(g.grade, cur);
      });

      (st.subject_results || []).forEach((sr) => {
        const cur = subjectResultMap.get(sr.subject) || { evaluated: 0, passed: 0, failed: 0, weightedScore: 0 };
        cur.evaluated += Number(sr.evaluated_count || 0);
        cur.passed += Number(sr.passed_count || 0);
        cur.failed += Number(sr.failed_count || 0);
        cur.weightedScore += Number(sr.average_score || 0) * Number(sr.evaluated_count || 0);
        subjectResultMap.set(sr.subject, cur);
      });
    }
  });

  const subjectResults: CloudSubjectResultStat[] = Array.from(subjectResultMap.entries())
    .map(([subject, v]) => ({
      subject,
      evaluated_count: v.evaluated,
      passed_count: v.passed,
      failed_count: v.failed,
      pass_rate_pct: v.evaluated > 0 ? Math.round((v.passed / v.evaluated) * 1000) / 10 : 0,
      average_score: v.evaluated > 0 ? Math.round((v.weightedScore / v.evaluated) * 10) / 10 : 0
    }))
    .sort((a, b) => a.pass_rate_pct - b.pass_rate_pct);

  const specializationCounts = Array.from(specMap.entries())
    .map(([subject, v]) => ({ subject, ...v }))
    .sort((a, b) => b.teachersCount - a.teachersCount || a.subject.localeCompare(b.subject, 'ar'));

  const gradeDistribution = Array.from(gradeMap.entries())
    .map(([grade, v]) => ({ grade, studentsCount: v.studentsCount, sectionsCount: v.sectionsCount }))
    .sort((a, b) => a.grade.localeCompare(b.grade, 'ar'));

  return {
    schoolsCount: schools.length,
    totalStudents,
    totalSections,
    avgStudentsPerSection: totalSections > 0 ? Math.round((totalStudents / totalSections) * 10) / 10 : 0,
    totalVacantClassrooms,
    totalClassrooms,
    totalStaffAll,
    teachingStaffCount,
    principalCount,
    vicePrincipalCount,
    counselorCount,
    adminStaffCount,
    onLeaveCount,
    transferredOutCount,
    specialDutyCount,
    avgTeacherQuota: teachingStaffCount > 0 ? Math.round((totalTeacherAssignedForAvg / teachingStaffCount) * 10) / 10 : 0,
    outOfSpecTeachersCount: outOfSpecTeachers.length,
    outOfSpecLessonsTotal: outOfSpecTeachers.reduce((acc, t) => acc + Number(t.out_of_spec_lessons || 0), 0),
    outOfSpecTeachers: outOfSpecTeachers.sort((a, b) => b.out_of_spec_lessons - a.out_of_spec_lessons),
    totalRequiredLessons,
    totalAssignedLessons,
    totalUnassignedLessons,
    scheduleCoveragePct: totalRequiredLessons > 0 ? Math.round((totalAssignedLessons / totalRequiredLessons) * 1000) / 10 : 100,
    evaluatedStudentsCount,
    passedStudentsCount,
    makeupStudentsCount,
    failedStudentsCount,
    passRatePct: evaluatedStudentsCount > 0 ? Math.round((passedStudentsCount / evaluatedStudentsCount) * 1000) / 10 : 0,
    makeupRatePct: evaluatedStudentsCount > 0 ? Math.round((makeupStudentsCount / evaluatedStudentsCount) * 1000) / 10 : 0,
    failRatePct: evaluatedStudentsCount > 0 ? Math.round((failedStudentsCount / evaluatedStudentsCount) * 1000) / 10 : 0,
    subjectResults,
    totalAbsencesRecorded,
    studentsWithAbsencesCount,
    highAbsenceStudentsCount,
    avgAbsencesPerStudent: totalStudents > 0 ? Math.round((totalAbsencesRecorded / totalStudents) * 10) / 10 : 0,
    gradeDistribution,
    specializationCounts
  };
}
