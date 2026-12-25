import { AppConfig, DayScheduleMap, SchoolTier, StaffMember, Student } from '../types';
import { getSupabase } from './supabaseClient';
import { SUBJECT_LESSONS_PER_SECTION } from './directorateEngine';
import { isExemptStaff, standardizeSubjectName } from './syncEngine';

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
  name: string;
  job_title: string;
  specialization: string;
  actual_subject: string;
  assigned_lessons: number;
  legal_quota: number;
  diff_hours: number; // legal_quota - assigned_lessons (positive = remaining capacity)
  status: string;
  duty_category: StaffDutyCategory;
  duty_label: string;
  counts_in_subject: boolean;
  school_direct_year: string;
  birth_year: string;
}

export interface CloudSubjectBalanceSummary {
  subject: string;
  teachers_count: number;
  required_lessons: number;
  available_quota: number;
  assigned_lessons: number;
  diff_hours: number; // available_quota - required_lessons (+ = surplus, - = vacancy)
  status: 'balanced' | 'surplus' | 'vacancy';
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
}

export interface CloudDirectorateResponse {
  authorized: boolean;
  pool: SchoolTier | null;
  label: string;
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
  leaveType?: string
): { category: StaffDutyCategory; label: string; countsInSubject: boolean } {
  const stNorm = normalizeText(status || 'مستمر');
  const titleNorm = normalizeText(`${jobTitle || ''} ${functionalTitle || ''}`);
  const specNorm = normalizeText(`${specialization || ''} ${actualSubject || ''}`);
  const combined = `${titleNorm} ${specNorm}`;

  if (stNorm.includes('مجاز') || (leaveType && leaveType.trim().length > 1 && !normalizeText(leaveType).includes('لا يوجد'))) {
    return { category: 'on_leave', label: 'مجاز إجازة طويلة (بدون حصص)', countsInSubject: false };
  }
  if (stNorm.includes('منسب خارج')) {
    return { category: 'transferred_out', label: 'منسب خارج المدرسة (بدون حصص)', countsInSubject: false };
  }
  if (titleNorm.includes('معاون')) {
    return { category: 'vice_principal', label: 'معاون مدير (إدارة / نصاب مخفف)', countsInSubject: false };
  }
  if (titleNorm.includes('مدير')) {
    return { category: 'principal', label: 'مدير مدرسة (إدارة / إعفاء أو نصاب مخفف)', countsInSubject: false };
  }
  if (combined.includes('مرشد') || combined.includes('ارشاد')) {
    return { category: 'counselor', label: 'مرشد تربوي (مكلّف بالإرشاد — بدون حصص)', countsInSubject: false };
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
    const norm = normalizeText(item.name);
    if (!norm) continue;
    const tokens = norm.split(' ').filter(Boolean);

    const existing = kept.find((k) => {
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

  // Analyze actual scheduleMap for exact weekly lesson counts per teacher and per subject
  const scheduleTeacherCounts = new Map<string, number>();
  const scheduleSubjectCounts = new Map<string, number>();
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
          if (stdSub && !isNonTeachingSubject(stdSub)) {
            scheduleSubjectCounts.set(stdSub, (scheduleSubjectCounts.get(stdSub) || 0) + 1);
          }
          const teacherNorm = normalizeText(cell.teacherName || '');
          if (teacherNorm && !teacherNorm.includes('شاغر')) {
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
      member.leaveType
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
      name: fullName,
      job_title: (member.jobTitle || (tier === 'primary' ? 'معلم' : 'مدرس')).trim(),
      specialization: (member.specialization || stdSubject || 'عام').trim(),
      actual_subject: stdSubject || (member.specialization || 'عام').trim(),
      assigned_lessons: assignedLessons,
      legal_quota: legalQuota,
      diff_hours: Math.max(0, legalQuota) - assignedLessons,
      status: member.status || 'مستمر',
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

      const diffHours = availableQuota - requiredLessons;
      let status: 'balanced' | 'surplus' | 'vacancy' = 'balanced';
      if (diffHours <= -8) {
        status = 'vacancy';
      } else if (diffHours >= 12) {
        status = 'surplus';
      }

      subjectSummary.push({
        subject,
        teachers_count: combinedTeachers.length,
        required_lessons: requiredLessons,
        available_quota: availableQuota,
        assigned_lessons: assignedLessons,
        diff_hours: diffHours,
        status
      });
    });

  return {
    version: 1,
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
    subject_summary: subjectSummary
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
                if (stdSub && !isNonTeachingSubject(stdSub)) {
                  schedSubjectCounts.set(stdSub, (schedSubjectCounts.get(stdSub) || 0) + 1);
                }
                const tRaw = String(cell.teacherName || '').trim();
                const tNorm = normalizeText(tRaw);
                if (tNorm && !tNorm.includes('شاغر')) {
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

            return {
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
            const diffHours = availableQuota - requiredLessons;
            const status: 'balanced' | 'surplus' | 'vacancy' =
              diffHours <= -8 ? 'vacancy' : diffHours >= 12 ? 'surplus' : 'balanced';
            return {
              subject: sub,
              teachers_count: subTeachers.length,
              required_lessons: requiredLessons,
              available_quota: availableQuota,
              assigned_lessons: assignedLessons,
              diff_hours: diffHours,
              status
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

      return {
        version: Number(snap.version) || 1,
        updated_at: snap.updated_at || row?.updated_at || new Date().toISOString(),
        school_id: row?.school_id || snap.school_id || '',
        school_name: row?.school_name || snap.school_name || 'مدرسة مرتبطة',
        tier: (snap.tier === 'primary' || resolvedPool === 'primary') ? 'primary' : 'secondary',
        stage: snap.stage || (resolvedPool === 'primary' ? 'primary' : 'secondary'),
        shift: inferredShift,
        gender: inferredGender,
        directorate: snap.directorate || row?.directorate || '',
        district: snap.district || '',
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
        subject_summary: subjectArr
      };
    });

    return {
      authorized: true,
      pool: data.pool === 'primary' ? 'primary' : 'secondary',
      label: data.label || (data.pool === 'primary' ? 'ملاك التعليم الابتدائي' : 'ملاك التعليم الثانوي الموحد'),
      schools,
      fetchedAt: data.fetched_at || new Date().toISOString()
    };
  } catch (err: any) {
    return {
      authorized: false,
      pool: null,
      label: '',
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
