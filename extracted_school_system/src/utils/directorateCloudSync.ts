import { AppConfig, DayScheduleMap, SchoolTier, StaffMember, Student } from '../types';
import { getSupabase } from './supabaseClient';
import { SUBJECT_LESSONS_PER_SECTION } from './directorateEngine';
import { isExemptStaff, standardizeSubjectName } from './syncEngine';

export interface CloudStaffMemberSummary {
  name: string;
  job_title: string;
  specialization: string;
  actual_subject: string;
  assigned_lessons: number;
  legal_quota: number;
  diff_hours: number; // legal_quota - assigned_lessons (positive = remaining capacity)
  status: string;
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
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .toLowerCase();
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

  // Build simplified staff summaries (active teaching/admin staff only, zero personal phone/ID info)
  const staffSummaries: CloudStaffMemberSummary[] = [];
  const activeStaff = staff.filter((m) => {
    const st = normalizeText(m.status || 'مستمر');
    return !st.includes('مجاز') && !st.includes('منسب خارج');
  });

  activeStaff.forEach((member) => {
    const fullName = (
      member.fullName ||
      `${member.firstName || ''} ${member.secondName || ''} ${member.thirdName || ''} ${member.titleName || ''}`
    )
      .replace(/\s+/g, ' ')
      .trim();
    if (!fullName) return;

    const rawSubject = (member.actualSubjectTaught || member.specialization || '').trim();
    const stdSubject = isNonTeachingSubject(rawSubject) ? rawSubject : standardizeSubjectName(rawSubject);

    // Match teacher's actual lessons from scheduleMap (exact or partial name match), else fallback to teachingQuota
    const fullNorm = normalizeText(fullName);
    const shortNorm = normalizeText(`${member.firstName || ''} ${member.secondName || ''}`);
    let assignedLessons = scheduleTeacherCounts.get(fullNorm) || scheduleTeacherCounts.get(shortNorm) || 0;
    if (assignedLessons === 0 && shortNorm.length >= 4) {
      for (const [k, cnt] of scheduleTeacherCounts.entries()) {
        if (k.includes(shortNorm) || fullNorm.includes(k)) {
          assignedLessons = cnt;
          break;
        }
      }
    }
    if (assignedLessons === 0) {
      assignedLessons = Math.max(0, Number(member.teachingQuota) || 0);
    }

    const legalQuota = computeLegalQuotaForStaff(member, sectionsCount);

    staffSummaries.push({
      name: fullName,
      job_title: (member.jobTitle || (tier === 'primary' ? 'معلم' : 'مدرس')).trim(),
      specialization: (member.specialization || stdSubject || 'عام').trim(),
      actual_subject: stdSubject || (member.specialization || 'عام').trim(),
      assigned_lessons: assignedLessons,
      legal_quota: legalQuota,
      diff_hours: legalQuota - assignedLessons,
      status: member.status || 'مستمر',
      school_direct_year: String(member.schoolDirectYear || '').trim(),
      birth_year: String(member.birthYear || '').trim()
    });
  });

  // Build per-subject staffing balance summary
  const subjectSet = new Set<string>();
  scheduleSubjectCounts.forEach((_, sub) => subjectSet.add(sub));
  staffSummaries.forEach((st) => {
    if (st.actual_subject && !isNonTeachingSubject(st.actual_subject)) {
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
          !isExemptStaff({ jobTitle: st.job_title, specialization: st.specialization } as StaffMember)
      );

      // Include vice principal / principal only if they actually teach this subject
      const adminTeachingSubject = staffSummaries.filter(
        (st) =>
          normalizeText(st.actual_subject) === normalizeText(subject) &&
          isExemptStaff({ jobTitle: st.job_title, specialization: st.specialization } as StaffMember) &&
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
    teachers_total: staffSummaries.length,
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
    const schools: CloudStaffingSnapshot[] = rawSchools.map((row: any) => {
      const snap = row?.snapshot && typeof row.snapshot === 'object' ? row.snapshot : {};
      const staffArr: CloudStaffMemberSummary[] = Array.isArray(snap.staff) ? snap.staff : [];
      const subjectArr: CloudSubjectBalanceSummary[] = Array.isArray(snap.subject_summary) ? snap.subject_summary : [];
      return {
        version: Number(snap.version) || 1,
        updated_at: snap.updated_at || row?.updated_at || new Date().toISOString(),
        school_id: row?.school_id || snap.school_id || '',
        school_name: row?.school_name || snap.school_name || 'مدرسة مرتبطة',
        tier: (snap.tier === 'primary' || data.pool === 'primary') ? 'primary' : 'secondary',
        stage: snap.stage || (data.pool === 'primary' ? 'primary' : 'secondary'),
        shift: snap.shift === 'evening' ? 'evening' : 'morning',
        gender: snap.gender === 'girls' ? 'girls' : (snap.gender === 'mixed' ? 'mixed' : 'boys'),
        directorate: snap.directorate || row?.directorate || '',
        district: snap.district || '',
        manager_name: snap.manager_name || row?.manager_name || '',
        sections_count: Number(snap.sections_count) || Number(row?.classes_count) || 0,
        students_count: Number(snap.students_count) || 0,
        vacant_classrooms: Number(snap.vacant_classrooms) || 0,
        total_classrooms: Number(snap.total_classrooms) || Number(snap.sections_count) || 0,
        teachers_total: Number(snap.teachers_total) || staffArr.length || Number(row?.teachers_count) || 0,
        surplus_subjects_count:
          typeof snap.surplus_subjects_count === 'number'
            ? snap.surplus_subjects_count
            : subjectArr.filter((s) => s.status === 'surplus').length,
        vacancy_subjects_count:
          typeof snap.vacancy_subjects_count === 'number'
            ? snap.vacancy_subjects_count
            : subjectArr.filter((s) => s.status === 'vacancy').length,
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
