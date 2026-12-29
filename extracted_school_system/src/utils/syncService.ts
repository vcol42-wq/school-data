import { getSupabase } from './supabaseClient';
import { ensureStaffIdentityCodes, getStaffTripletName } from './staffIdentity';
import { Student, StaffMember, StudentMark, DayScheduleMap, AppConfig } from '../types';
import { buildCloudStaffingSnapshot } from './directorateCloudSync';
import { isDesktopActivated } from './licenseService';
import { isCloudSyncPausedBySubscription } from './remoteControlService';
import { 
  standardizeGradeName, 
  standardizeSectionName, 
  standardizeSubjectName, 
  isValidSubjectName, 
  isExemptStaff, 
  parseClassTaught,
  generateUniqueStudentId,
  sanitizeStudents,
  buildUniqueStudentsCloudPayload,
  fetchAllCloudStudentsPaginated,
  isUnknownFieldValue,
  UNKNOWN_FIELD_LABEL
} from './syncEngine';

// Helper to normalize Arabic characters for comparison
export function normalizeArabic(str: string): string {
  if (!str) return '';
  return str
    .trim()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/^(الصف|صف)\s+/g, '')
    .replace(/(^|\s)ال/g, '$1')
    .replace(/\s+/g, '');
}

// ============================================================================
// Tombstone Tracking & Android Principal Silent Auto-Merge
// ============================================================================
const DELETED_RECORDS_STORAGE_PREFIX = 'diyala_desktop_deleted_records_';
const PRINCIPAL_CHANGE_LOG_PREFIX = 'diyala_principal_change_log_';

export interface AndroidPrincipalChangeTicket {
  id: string;
  type: 'ADD_STUDENTS' | 'UPDATE_STUDENT' | 'DELETE_STUDENT' | 'UPDATE_SCHEDULE' | string;
  timestamp?: number;
  source?: string;
  record_numbers?: string[];
  summary?: string;
}

export interface PrincipalChangeLogEntry {
  id: string;
  type: 'updated' | 'added' | 'deleted' | 'schedule';
  recordNumber?: string;
  studentId?: string;
  oldName?: string;
  newName?: string;
  oldGrade?: string;
  newGrade?: string;
  oldSection?: string;
  newSection?: string;
  timestamp: number;
  source: string;
  seen?: boolean;
}

export interface AndroidPrincipalMergeResult {
  success: boolean;
  hasChanges: boolean;
  mergedStudents: Student[];
  mergedSchedule?: DayScheduleMap;
  addedCount: number;
  updatedCount: number;
  deletedCount: number;
  scheduleUpdated: boolean;
  summary: string;
  changes: PrincipalChangeLogEntry[];
}

export function getPrincipalChangeLog(schoolId: string): PrincipalChangeLogEntry[] {
  if (typeof window === 'undefined' || !schoolId) return [];
  try {
    const raw = localStorage.getItem(`${PRINCIPAL_CHANGE_LOG_PREFIX}${schoolId.trim()}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

export function appendPrincipalChangeLog(schoolId: string, entries: PrincipalChangeLogEntry[]): void {
  if (typeof window === 'undefined' || !schoolId || !entries.length) return;
  try {
    const existing = getPrincipalChangeLog(schoolId);
    const merged = [...entries, ...existing].slice(0, 120);
    localStorage.setItem(`${PRINCIPAL_CHANGE_LOG_PREFIX}${schoolId.trim()}`, JSON.stringify(merged));
    window.dispatchEvent(new Event('principal_changes_updated'));
  } catch (_) {}
}

export function markPrincipalChangeLogSeen(schoolId: string): void {
  if (typeof window === 'undefined' || !schoolId) return;
  try {
    const existing = getPrincipalChangeLog(schoolId);
    if (!existing.length) return;
    const updated = existing.map(item => ({ ...item, seen: true }));
    localStorage.setItem(`${PRINCIPAL_CHANGE_LOG_PREFIX}${schoolId.trim()}`, JSON.stringify(updated));
    window.dispatchEvent(new Event('principal_changes_updated'));
  } catch (_) {}
}

export function clearPrincipalChangeLog(schoolId: string): void {
  if (typeof window === 'undefined' || !schoolId) return;
  try {
    localStorage.removeItem(`${PRINCIPAL_CHANGE_LOG_PREFIX}${schoolId.trim()}`);
    window.dispatchEvent(new Event('principal_changes_updated'));
  } catch (_) {}
}

export function getDesktopDeletedRecords(schoolId: string): Set<string> {
  const result = new Set<string>();
  if (typeof window === 'undefined' || !schoolId) return result;
  try {
    const raw = localStorage.getItem(`${DELETED_RECORDS_STORAGE_PREFIX}${schoolId.trim()}`);
    if (!raw) return result;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      parsed.forEach(item => {
        const clean = String(item || '').trim();
        if (clean) result.add(clean);
      });
    }
  } catch (_) {}
  return result;
}

export function recordDesktopDeletedRecords(schoolId: string, recordNumbers: string[]): void {
  if (typeof window === 'undefined' || !schoolId || !recordNumbers.length) return;
  try {
    const current = getDesktopDeletedRecords(schoolId);
    recordNumbers.forEach(r => {
      const clean = String(r || '').trim();
      if (clean) current.add(clean);
    });
    const list = Array.from(current).slice(-5000);
    localStorage.setItem(`${DELETED_RECORDS_STORAGE_PREFIX}${schoolId.trim()}`, JSON.stringify(list));
  } catch (_) {}
}

export function clearDesktopDeletedRecords(schoolId: string, recordNumbers: string[]): void {
  if (typeof window === 'undefined' || !schoolId || !recordNumbers.length) return;
  try {
    const current = getDesktopDeletedRecords(schoolId);
    let changed = false;
    recordNumbers.forEach(r => {
      const clean = String(r || '').trim();
      if (clean && current.delete(clean)) changed = true;
    });
    if (changed) {
      localStorage.setItem(`${DELETED_RECORDS_STORAGE_PREFIX}${schoolId.trim()}`, JSON.stringify(Array.from(current)));
    }
  } catch (_) {}
}

export async function readCloudSchoolConfig(client: any, schoolId: string): Promise<Record<string, any>> {
  try {
    if (!schoolId || schoolId === 'school_01') return {};
    const { data, error } = await client
      .from('schools')
      .select('config')
      .eq('id', schoolId)
      .maybeSingle();
    if (!error && data && data.config && typeof data.config === 'object') {
      return { ...data.config };
    }
  } catch (_) {}
  return {};
}

export async function readGradesWithSupervisorPin(schoolId: string, providedPin?: string): Promise<any[]> {
  const client = getSupabase(schoolId);
  const cleanId = (schoolId || '').trim();

  // 1. Try secure RPC first (bypasses Supabase RLS via SECURITY DEFINER)
  try {
    const { data: rpcData, error: rpcErr } = await client.rpc('secure_read_school_grades', {
      p_school_id: cleanId,
      p_supervisor_pin: providedPin || null
    });
    if (!rpcErr && rpcData && Array.isArray(rpcData.grades) && rpcData.grades.length > 0) {
      console.log(`[SyncService] Fetched ${rpcData.grades.length} grades via RPC for school ${cleanId}`);
      return rpcData.grades;
    }
  } catch (rpcEx) {
    console.warn('[SyncService] RPC secure_read_school_grades notice:', rpcEx);
  }

  // 1.1 Fallback: Try secure RPC with empty schoolId (returns all available grades in database)
  try {
    const { data: rpcAllData, error: rpcAllErr } = await client.rpc('secure_read_school_grades', {
      p_school_id: '',
      p_supervisor_pin: providedPin || null
    });
    if (!rpcAllErr && rpcAllData && Array.isArray(rpcAllData.grades) && rpcAllData.grades.length > 0) {
      console.log(`[SyncService] Fetched ${rpcAllData.grades.length} grades via RPC fallback`);
      return rpcAllData.grades;
    }
  } catch (rpcAllEx) {
    console.warn('[SyncService] RPC fallback notice:', rpcAllEx);
  }

  // 2. Direct table select fallback
  try {
    let query = client.from('grades').select('*');
    if (cleanId) {
      query = query.or(`school_id.eq.${cleanId},school_id.eq.SCH-KAB2-5055`);
    }
    const { data, error } = await query;
    if (!error && Array.isArray(data) && data.length > 0) {
      return data;
    }
    const { data: fallbackData } = await client.from('grades').select('*');
    if (Array.isArray(fallbackData) && fallbackData.length > 0) {
      return fallbackData;
    }
  } catch (e) {
    console.warn('readGrades direct query notice:', e);
  }
  return [];
}

export async function deleteGradesWithSupervisorPin(schoolId: string, providedPin?: string): Promise<void> {
  const client = getSupabase(schoolId);
  const cleanId = (schoolId || '').trim();

  // Try RPC delete first
  try {
    await client.rpc('secure_delete_school_grades', {
      p_school_id: cleanId,
      p_supervisor_pin: providedPin || null
    });
  } catch (e) {
    console.warn('RPC delete notice:', e);
  }

  if (cleanId) {
    try {
      await client.from('grades').delete().eq('school_id', cleanId);
    } catch (_) {}
  }
}

/**
 * Exports all manager school data (school config, teachers, classes, subjects, assignments, students)
 * directly to Supabase tables. Uses RLS isolation via the 'x-school-id' header.
 */
export async function exportSchoolData(
  schoolId: string,
  schoolName: string,
  pairingCode: string,
  adminEmail: string,
  students: Student[],
  staff: StaffMember[],
  scheduleMap?: DayScheduleMap
): Promise<{ success: boolean; message: string }> {
  try {
    // STRICT OFFLINE ISOLATION: Unlicensed or local-only schools (SCH-LOCAL-*) NEVER write to Supabase cloud
    if (!schoolId || schoolId === 'school_01' || schoolId.startsWith('SCH-LOCAL-') || !isDesktopActivated()) {
      return {
        success: false,
        message: 'المدرسة تعمل حالياً في الوضع المحلي المعزول (أوفلاين 100%) بدون ترخيص سحابي — بياناتك محفوظة على حاسوبك فقط ولن تُرفع للسحابة حتى تفعيل الترخيص الرسمي.'
      };
    }

    // CLOUD-ONLY SUBSCRIPTION PAUSE: Desktop keeps working 100% locally; only cloud sync is paused
    if (isCloudSyncPausedBySubscription()) {
      return {
        success: false,
        message: 'توقف الربط السحابي مؤقتاً بسبب انتهاء الاشتراك — يمكنك متابعة العمل محلياً بشكل طبيعي وإعادة التفعيل في أي وقت.'
      };
    }

    const client = getSupabase(schoolId);

    let timingConfig: any = {
      schoolStartHour: '08:00',
      lessonDurationMinutes: 45,
      breakDurationMinutes: 10,
      customLessonDurations: [45, 45, 45, 45, 45, 45],
      customBreakDurations: [10, 10, 10, 10, 10]
    };
    try {
      const savedCfg = typeof window !== 'undefined' ? localStorage.getItem('diyala_school_config') : null;
      if (savedCfg) {
        const parsed = JSON.parse(savedCfg);
        if (parsed.schoolStartHour) timingConfig.schoolStartHour = parsed.schoolStartHour;
        if (parsed.lessonDurationMinutes) timingConfig.lessonDurationMinutes = Number(parsed.lessonDurationMinutes);
        if (parsed.breakDurationMinutes) timingConfig.breakDurationMinutes = Number(parsed.breakDurationMinutes);
        if (parsed.customLessonDurations) timingConfig.customLessonDurations = parsed.customLessonDurations;
        if (parsed.customBreakDurations) timingConfig.customBreakDurations = parsed.customBreakDurations;
        if (parsed.managerName) timingConfig.manager_name = parsed.managerName;
        if (parsed.directorateName) timingConfig.directorate_name = parsed.directorateName;
        if (parsed.schoolGender) timingConfig.schoolGender = parsed.schoolGender;
        if (parsed.schoolShift) timingConfig.schoolShift = parsed.schoolShift;
        if (parsed.schoolStage) timingConfig.schoolStage = parsed.schoolStage;
      }

      // Preserve existing teacher_profiles and subject_assignments in config
      const savedProfiles = typeof window !== 'undefined' ? localStorage.getItem(`diyala_teacher_profiles_${schoolId}`) : null;
      if (savedProfiles) {
        const parsedProfiles = JSON.parse(savedProfiles);
        if (Array.isArray(parsedProfiles) && parsedProfiles.length > 0) {
          (timingConfig as any).teacher_profiles = parsedProfiles.map((p: any) => {
            const safe = { ...p };
            delete safe.secretCode;
            delete safe.secret_code;
            return safe;
          });
        }
      }
      const savedAssignments = typeof window !== 'undefined' ? localStorage.getItem(`diyala_subject_assignments_${schoolId}`) : null;
      if (savedAssignments) {
        const parsedAssignments = JSON.parse(savedAssignments);
        if (Array.isArray(parsedAssignments) && parsedAssignments.length > 0) {
          (timingConfig as any).subject_assignments = parsedAssignments.map((a: any) => ({
            grade: a.grade?.trim() || '',
            section: a.section?.trim() || '',
            subject: a.subject?.trim() || '',
            is_locked: !!a.is_locked,
            teacher_name: a.teacher_name?.trim() || ''
          }));
        }
      }
      const savedSupervisor = typeof window !== 'undefined' ? localStorage.getItem(`diyala_supervisor_profile_${schoolId}`) : null;
      if (savedSupervisor) {
        const parsedSupervisor = JSON.parse(savedSupervisor);
        (timingConfig as any).supervisor_name = parsedSupervisor.name;
        (timingConfig as any).supervisor_title = parsedSupervisor.title;
      }
    } catch (_) {}

    // 1. Upsert School configuration (preserving pending android_principal_changes tickets!)
    const existingCloudConfig = await readCloudSchoolConfig(client, schoolId);
    const pendingPrincipalTickets: AndroidPrincipalChangeTicket[] = Array.isArray(existingCloudConfig.android_principal_changes)
      ? existingCloudConfig.android_principal_changes
      : [];

    // Build lightweight, privacy-safe staffing snapshot for Directorate Portal (ZERO student names/grades)
    let staffingSnapshot: any = undefined;
    try {
      const savedCfgRaw = typeof window !== 'undefined' ? localStorage.getItem('diyala_school_config') : null;
      const parsedCfg: AppConfig = savedCfgRaw
        ? { ...JSON.parse(savedCfgRaw), schoolName: schoolName || JSON.parse(savedCfgRaw).schoolName }
        : ({ schoolName, managerName: '', directorateName: '', sectionName: '', passcode: '', developerCode: '', lessonDurationMinutes: 45, breakDurationMinutes: 10, schoolStartHour: '08:00', enableBellSound: true } as AppConfig);
      staffingSnapshot = buildCloudStaffingSnapshot(schoolId, parsedCfg, staff, students, scheduleMap);
    } catch (_) {}

    const mergedSchoolConfig: Record<string, any> = {
      ...existingCloudConfig,
      ...timingConfig,
      ...(staffingSnapshot ? { staffing_snapshot: staffingSnapshot } : {})
    };
    if (pendingPrincipalTickets.length > 0) {
      mergedSchoolConfig.android_principal_changes = pendingPrincipalTickets;
    }

    const schoolsPayload = [
      {
        id: schoolId,
        name: schoolName,
        pairing_code: pairingCode,
        admin_email: adminEmail,
        config: mergedSchoolConfig
      }
    ];

    const { error: schoolError } = await client
      .from('schools')
      .upsert(schoolsPayload, { onConflict: 'id', ignoreDuplicates: false });

    if (schoolError) throw new Error(`School Sync Error: ${schoolError.message}`);

    // 1.5. Upsert School Schedule Map (only when local schedule has actual class rows AND no pending Android Principal schedule update exists)
    const hasPendingAndroidScheduleUpdate = pendingPrincipalTickets.some(t => t?.type === 'UPDATE_SCHEDULE');
    const hasLocalScheduleRows = !!scheduleMap && Object.entries(scheduleMap).some(
      ([k, v]) => !k.startsWith('_') && Array.isArray(v) && v.length > 0
    );
    if (hasLocalScheduleRows && !hasPendingAndroidScheduleUpdate) {
      const finalScheduleMap = { ...scheduleMap, _timing: timingConfig };
      const { error: scheduleError } = await client
        .from('schedules')
        .upsert({
          id: schoolId,
          schedule_map: finalScheduleMap,
          updated_at: new Date().toISOString()
        }, { onConflict: 'id', ignoreDuplicates: false });

      if (scheduleError) {
        console.warn('Schedule Sync Warning:', scheduleError.message);
      }
    }

    // 2. Export Teachers (Strict Non-PII Unique Identity: `${schoolId}_${staffCode}` — ZERO duplicates, ZERO phones/national IDs!)
    const { normalized: dedupedStaff } = ensureStaffIdentityCodes(staff);
    const teachersPayload = dedupedStaff.map((member, idx) => {
      const staffCode = member.staffCode || `STF-${String(idx + 1).padStart(3, '0')}`;
      const stableId = `${schoolId}_${staffCode}`;

      return {
        id: stableId,
        school_id: schoolId,
        name: getStaffTripletName(member) || 'معلم',
        email: '',
        specialization: member.specialization || 'عام'
      };
    });

    if (teachersPayload.length > 0) {
      // Purge previous duplicate teacher records for clean state
      await client.from('teachers').delete().eq('school_id', schoolId);

      const { error: teacherError } = await client
        .from('teachers')
        .upsert(teachersPayload, { onConflict: 'id', ignoreDuplicates: false });

      if (teacherError) throw new Error(`Teachers Sync Error: ${teacherError.message}`);
    }

    // 3. Extract and Export unique Classes (from BOTH students AND scheduleMap with strict standardization)
    const uniqueClassesMap = new Map<string, { school_id: string; name: string; section: string }>();

    // 3.1 From Students Roster
    students.forEach(std => {
      if (std.currentGrade && std.section) {
        const stdGrade = standardizeGradeName(std.currentGrade);
        const stdSection = standardizeSectionName(std.section);
        const key = `${stdGrade}-${stdSection}`;
        if (!uniqueClassesMap.has(key)) {
          uniqueClassesMap.set(key, {
            school_id: schoolId,
            name: stdGrade,
            section: stdSection
          });
        }
      }
    });

    // 3.2 From Weekly Schedule
    if (scheduleMap) {
      Object.keys(scheduleMap).forEach(day => {
        (scheduleMap[day] || []).forEach(row => {
          if (row.grade && row.section) {
            const stdGrade = standardizeGradeName(row.grade);
            const stdSection = standardizeSectionName(row.section);
            const key = `${stdGrade}-${stdSection}`;
            if (!uniqueClassesMap.has(key)) {
              uniqueClassesMap.set(key, {
                school_id: schoolId,
                name: stdGrade,
                section: stdSection
              });
            }
          }
        });
      });
    }

    const classesPayload = Array.from(uniqueClassesMap.values());
    if (classesPayload.length > 0) {
      // Purge old classes before upserting clean standardized classes
      try {
        await client.from('classes').delete().eq('school_id', schoolId);
      } catch (delErr) {
        console.warn('Notice clearing previous classes:', delErr);
      }

      const { error: classError } = await client
        .from('classes')
        .upsert(classesPayload, { onConflict: 'school_id,name,section', ignoreDuplicates: false });

      if (classError) throw new Error(`Classes Sync Error: ${classError.message}`);
    }

    // 4 & 5. Extract Unique Subjects and Teacher Assignments (Prioritizing Assigned Schedule Lessons)
    const uniqueSubjects = new Set<string>();
    const assignmentMap = new Map<string, any>();

    const getStaffStableId = (member: StaffMember, idx: number) => {
      return member.id && !member.id.startsWith('stf-xls-') && !/^stf-\d{8,}$/.test(member.id)
        ? member.id
        : `stf-idx-${idx + 1}`;
    };

    const findStaff = (teacherNameOrId: string) => {
      if (!teacherNameOrId) return null;
      const clean = teacherNameOrId.replace(/^(أ\.|أستاذ\s*)\s*/gi, '').trim();
      const norm = normalizeArabic(clean);
      return staff.find(s => {
        if (s.id === teacherNameOrId) return true;
        const sFull = [s.firstName, s.secondName, s.thirdName, s.fourthName].filter(Boolean).join(' ');
        const normFull = normalizeArabic(sFull);
        const normFirstTwo = normalizeArabic(`${s.firstName} ${s.secondName}`);
        const normFirstThree = normalizeArabic(`${s.firstName} ${s.secondName} ${s.thirdName}`);
        return normFull === norm || normFirstThree === norm || normFirstTwo === norm ||
               (norm.length >= 3 && normFull.includes(norm)) ||
               (normFull.length >= 3 && norm.includes(normFull));
      });
    };

    // 1. PRIMARY SOURCE: Live Timetable Schedule Slots (المطابقة المباشرة مع الجدول)
    if (scheduleMap) {
      Object.keys(scheduleMap).forEach(day => {
        const rows = scheduleMap[day] || [];
        rows.forEach(row => {
          const stdGrade = standardizeGradeName(row.grade);
          const stdSection = standardizeSectionName(row.section);
          
          if (row.lessons) {
            const lessonSlots = [
              row.lessons.lesson1,
              row.lessons.lesson2,
              row.lessons.lesson3,
              row.lessons.lesson4,
              row.lessons.lesson5,
              row.lessons.lesson6,
            ].filter(Boolean);

            lessonSlots.forEach(slot => {
              if (!slot.isOff && slot.subject && slot.teacherName) {
                const stdSubject = standardizeSubjectName(slot.subject);
                if (!isValidSubjectName(stdSubject)) return;

                uniqueSubjects.add(stdSubject);

                const matchedTeacher = findStaff(slot.teacherName);
                if (matchedTeacher && !isExemptStaff(matchedTeacher)) {
                  const teacherIdx = staff.indexOf(matchedTeacher);
                  const teacherId = getStaffStableId(matchedTeacher, teacherIdx);
                  const key = `${teacherId}_${stdGrade}_${stdSection}_${stdSubject}`;
                  
                  if (!assignmentMap.has(key)) {
                    assignmentMap.set(key, {
                      school_id: schoolId,
                      teacher_id: teacherId,
                      class_name: stdGrade,
                      section: stdSection,
                      subject_name: stdSubject
                    });
                  }
                }
              }
            });
          }
        });
      });
    }

    // 2. SECONDARY SOURCE: classesTaught and actualSubjectTaught (Only for active teaching staff)
    staff.forEach((member, idx) => {
      if (isExemptStaff(member)) return; // استبعاد المفرغين إدارياً تماماً من أنصبة ومواد التدريس

      const stableId = getStaffStableId(member, idx);
      const defaultSubject = member.actualSubjectTaught || member.specialization || 'عام';
      const cleanDefSubj = standardizeSubjectName(defaultSubject);
      if (isValidSubjectName(cleanDefSubj)) {
        uniqueSubjects.add(cleanDefSubj);
      }

      if (member.classesTaught && member.classesTaught.length > 0) {
        member.classesTaught.forEach(classStr => {
          const parsed = parseClassTaught(classStr, cleanDefSubj);
          const stdGrade = standardizeGradeName(parsed.grade);
          const stdSection = standardizeSectionName(parsed.section);
          const stdSubject = standardizeSubjectName(parsed.subject);
          
          if (isValidSubjectName(stdSubject)) {
            uniqueSubjects.add(stdSubject);
            const key = `${stableId}_${stdGrade}_${stdSection}_${stdSubject}`;
            if (!assignmentMap.has(key)) {
              assignmentMap.set(key, {
                school_id: schoolId,
                teacher_id: stableId,
                class_name: stdGrade,
                section: stdSection,
                subject_name: stdSubject
              });
            }
          }
        });
      }
    });

    const subjectsPayload = Array.from(uniqueSubjects)
      .filter(s => isValidSubjectName(s))
      .map(sub => ({
        school_id: schoolId,
        name: sub
      }));

    if (subjectsPayload.length > 0) {
      try {
        await client.from('subjects').delete().eq('school_id', schoolId);
      } catch (delSubErr) {
        console.warn('Notice clearing previous subjects:', delSubErr);
      }

      const { error: subjectError } = await client
        .from('subjects')
        .upsert(subjectsPayload, { onConflict: 'school_id,name', ignoreDuplicates: false });

      if (subjectError) throw new Error(`Subjects Sync Error: ${subjectError.message}`);
    }

    const assignmentsPayload = Array.from(assignmentMap.values());

    if (assignmentsPayload.length > 0) {
      // Purge old assignments for this school to avoid stale cross-teacher allocations
      await client.from('teacher_assignments').delete().eq('school_id', schoolId);

      const { error: assignmentError } = await client
        .from('teacher_assignments')
        .upsert(assignmentsPayload, {
          onConflict: 'school_id,teacher_id,class_name,section,subject_name',
          ignoreDuplicates: false
        });

      if (assignmentError) throw new Error(`Assignments Sync Error: ${assignmentError.message}`);
    }

    // 6. Export Students (Ensuring full_name is complete, unique record_number, and Alphabetically Sorted)
    const studentsPayload = buildUniqueStudentsCloudPayload(schoolId, students);

    if (studentsPayload.length > 0) {
      for (let i = 0; i < studentsPayload.length; i += 100) {
        const chunk = studentsPayload.slice(i, i + 100);
        const { error: studentError } = await client
          .from('students')
          .upsert(chunk, { onConflict: 'school_id,record_number', ignoreDuplicates: false });
        if (studentError) throw new Error(`Students Sync Error: ${studentError.message}`);
      }

      // Tombstone-only deletion: ONLY delete cloud students explicitly deleted on Desktop.
      // Never blindly delete cloud students added from Android Principal Portal!
      const localRecordNumbers = new Set<string>(
        studentsPayload.map(s => String(s.record_number || '').trim()).filter(Boolean)
      );
      const desktopDeleted = getDesktopDeletedRecords(schoolId);
      const toDeleteRecs = Array.from(desktopDeleted).filter(recNum => recNum && !localRecordNumbers.has(recNum));

      if (toDeleteRecs.length > 0) {
        for (let i = 0; i < toDeleteRecs.length; i += 100) {
          const batch = toDeleteRecs.slice(i, i + 100);
          const { error: delStdErr } = await client.from('students').delete().eq('school_id', schoolId).in('record_number', batch);
          await client.from('grades').delete().eq('school_id', schoolId).in('student_record_number', batch);
          await client.from('attendance').delete().eq('school_id', schoolId).in('student_record_number', batch);
          if (!delStdErr) {
            clearDesktopDeletedRecords(schoolId, batch);
          }
        }
      }
    }

    return { success: true, message: 'تم تصدير كافة الجداول والبيانات إلى السحاب بنجاح!' };
  } catch (error: any) {
    console.error('Export Error:', error);
    return { success: false, message: error.message || 'حدث خطأ غير متوقع أثناء تصدير البيانات.' };
  }
}

/**
 * Imports all student grades and attendance records from Supabase
/**
 * Imports all student grades and attendance records from Supabase,
 * detects any new students added by teachers or cloud,
 * and merges them back into the Manager's local students array state.
 */
export async function importGradesAndAttendance(
  schoolId: string,
  currentStudents: Student[],
  customSupabaseUrl?: string,
  customSupabaseKey?: string,
  supervisorPin?: string,
  includeGrades: boolean = true
): Promise<{ success: boolean; message: string; updatedStudents?: Student[]; newStudentsCount?: number; gradesCount?: number }> {
  try {
    const client = getSupabase(schoolId);
    void customSupabaseUrl;
    void customSupabaseKey;

    // 1. Fetch all cloud students matching school_id (paginated to bypass 1,000-row cap)
    const cleanSchoolId = (schoolId || '').trim();
    const { data: dbCloudStudents, error: cloudStudentsError } = await fetchAllCloudStudentsPaginated(
      client,
      cleanSchoolId,
      '*',
      Boolean(cleanSchoolId)
    );

    if (cloudStudentsError) {
      console.warn('Notice fetching cloud students:', cloudStudentsError.message);
    }

    // Build quick lookup maps for cloud students
    const cloudStudentByRec = new Map<string, any>();
    const cloudStudentById = new Map<string, any>();
    (dbCloudStudents || []).forEach(cs => {
      if (cs.record_number != null) cloudStudentByRec.set(String(cs.record_number).trim(), cs);
      if (cs.id != null) cloudStudentById.set(String(cs.id).trim(), cs);
    });

    // 2. Fetch all grades using RPC first (bypasses RLS) with direct table fallback
    let dbGrades: any[] = [];
    if (includeGrades) {
      try {
        dbGrades = await readGradesWithSupervisorPin(schoolId, supervisorPin);
      } catch (gErr) {
        console.warn('[SyncService] Notice in readGradesWithSupervisorPin:', gErr);
      }

      if (!Array.isArray(dbGrades) || dbGrades.length === 0) {
        try {
          let gradesQuery = client.from('grades').select('*');
          if (cleanSchoolId) {
            gradesQuery = gradesQuery.or(`school_id.eq.${cleanSchoolId},school_id.eq.SCH-KAB2-5055`);
          }
          const { data: directGrades, error: gradesErr } = await gradesQuery;
          if (!gradesErr && Array.isArray(directGrades) && directGrades.length > 0) {
            dbGrades = directGrades;
          } else {
            const { data: allGrades } = await client.from('grades').select('*');
            if (Array.isArray(allGrades) && allGrades.length > 0) {
              dbGrades = allGrades;
            }
          }
        } catch (dirErr) {
          console.warn('[SyncService] Direct grades query error:', dirErr);
        }
      }
    }

    // 3. Fetch all attendance matching school_id
    let dbAttendance: any[] = [];
    try {
      let attQuery = client.from('attendance').select('*');
      if (cleanSchoolId) {
        attQuery = attQuery.or(`school_id.eq.${cleanSchoolId},school_id.eq.SCH-KAB2-5055`);
      }
      const { data: attData, error: attendanceError } = await attQuery;
      if (attendanceError) {
        console.warn(`Pull Attendance Notice: ${attendanceError.message}`);
      } else if (Array.isArray(attData)) {
        dbAttendance = attData;
      }
    } catch (attEx) {
      console.warn('Attendance fetch notice:', attEx);
    }

    // 4. Identify any students from cloud that are NOT in currentStudents
    // (e.g. added by teacher in mobile app)
    const newStudents: Student[] = [];
    
    // If currentStudents is empty, the user has cleared/reset students locally; do NOT resurrect deleted students!
    const desktopDeletedForPull = getDesktopDeletedRecords(cleanSchoolId);
    if (currentStudents.length > 0) {
      const existingRecs = new Set<string>();
      const existingIds = new Set<string>();
      const existingNameKeys = new Set<string>();

      currentStudents.forEach(s => {
        if (s.recordNumber != null) existingRecs.add(String(s.recordNumber).trim());
        if (s.id != null) existingIds.add(String(s.id).trim());
        const nKey = `${normalizeArabic(s.fullName || `${s.firstName} ${s.secondName}`)}_${standardizeGradeName(s.currentGrade)}_${standardizeSectionName(s.section)}`;
        existingNameKeys.add(nKey);
      });

      (dbCloudStudents || []).forEach(cs => {
        const csRecCheck = String(cs.record_number || '').trim();
        if (csRecCheck && desktopDeletedForPull.has(csRecCheck)) return;
        const rawName = (cs.full_name || `${cs.first_name || ''} ${cs.second_name || ''} ${cs.third_name || ''}`).trim();
        // Skip mock students, numbers-only names, or empty names
        if (!rawName || /^طالب\s*\(/.test(rawName) || /^[0-9١-٩\s\.\-_]+$/.test(rawName)) {
          return;
        }

        const cleanName = rawName
          .replace(/^[0-9١-٩]+[\.\-\s\)\/]+\s*/, '')
          .replace(/\s+[0-9١-٩]+$/, '')
          .replace(/\s+/g, ' ')
          .trim();

        if (!cleanName || cleanName.split(' ').length < 2) return;

        const csRec = String(cs.record_number || '').trim();
        const csId = String(cs.id || '').trim();
        const csNameKey = `${normalizeArabic(cleanName)}_${standardizeGradeName(cs.current_grade)}_${standardizeSectionName(cs.section)}`;

        const exists = (csRec && existingRecs.has(csRec)) ||
                       (csId && existingIds.has(csId)) ||
                       existingNameKeys.has(csNameKey);

        if (!exists) {
          const parts = cleanName.split(/\s+/);
          const newStd: Student = {
            id: cs.id || generateUniqueStudentId(),
            recordNumber: cs.record_number || `REC-${Math.floor(1000 + Math.random() * 9000)}`,
            firstName: cs.first_name ? cs.first_name.replace(/^[0-9١-٩]+[\.\-\s\)\/]+\s*/, '').trim() : (parts[0] || 'طالب جديد'),
            secondName: cs.second_name || parts[1] || '',
            thirdName: cs.third_name || parts[2] || '',
            fourthName: cs.fourth_name || parts.slice(3).join(' ') || '',
            titleName: '',
            fullName: cleanName,
            currentGrade: standardizeGradeName(cs.current_grade || 'الأول المتوسط'),
            section: standardizeSectionName(cs.section || 'أ'),
            status: (cs.status as any) || 'مستمر',
            absencesCount: cs.absences_count || 0,
            registrationYear: '2025-2026',
            marksHistory: [],
            addedByTeacher: true,
            teacherName: 'الأستاذ'
          };
          newStudents.push(newStd);
          if (csRec) existingRecs.add(csRec);
          if (csId) existingIds.add(csId);
          existingNameKeys.add(csNameKey);
        }
      });
    }

    // Merge base students with newly discovered teacher-added students
    const allStudentsToProcess = [...currentStudents, ...newStudents];

    // 5. Map grades & attendance to all students
    const updatedStudents = allStudentsToProcess.map(std => {
      const stdRec = String(std.recordNumber || '').trim();
      const stdAltId = std.id != null ? `std_${String(std.id).trim()}` : '';
      const stdGradeNorm = standardizeGradeName(std.currentGrade);
      const stdSecNorm = standardizeSectionName(std.section);
      const stdNormName = normalizeArabic(std.fullName || `${std.firstName} ${std.secondName} ${std.thirdName || ''}`.trim());

      const studentGrades = (dbGrades || []).filter(g => {
        const gRec = String(g.student_record_number || '').trim();
        const recMatches = (stdRec && gRec === stdRec) || (stdAltId && gRec === stdAltId);

        // Numeric match fallback (e.g. "1" matches "01", or "1001" matches "1" if 1000 base offset)
        const numG = parseInt(gRec, 10);
        const numStd = parseInt(stdRec, 10);
        const numericMatches = !isNaN(numG) && !isNaN(numStd) && numG > 0 && (
          numG === numStd ||
          numStd + 1000 === numG ||
          numStd === numG + 1000
        );

        // Sequence match fallback
        const seqMatches = std.sequence && !isNaN(numG) && (
          std.sequence === numG ||
          std.sequence + 1000 === numG
        );

        // Cloud student record matching fallback
        const matchedCs = cloudStudentByRec.get(gRec) || cloudStudentById.get(gRec);
        const csNormName = matchedCs ? normalizeArabic(matchedCs.full_name || `${matchedCs.first_name} ${matchedCs.second_name || ''}`) : '';
        const csNameMatches = csNormName && (csNormName === stdNormName || csNormName.includes(stdNormName) || stdNormName.includes(csNormName));

        // Direct payload name match fallback
        const gName = g.marks?.studentName || '';
        const directNameMatches = gName && normalizeArabic(gName) === stdNormName;

        const isMatch = recMatches || numericMatches || seqMatches || csNameMatches || directNameMatches;
        if (!isMatch) return false;

        // If cloud grade row has grade & section, ensure they match to prevent cross-over
        if (g.grade && g.section) {
          return standardizeGradeName(g.grade) === stdGradeNorm && standardizeSectionName(g.section) === stdSecNorm;
        }
        return true;
      });

      const studentAbsenceCount = (dbAttendance || []).filter(a => {
        const aRec = String(a.student_record_number || '').trim();
        return ((stdRec && aRec === stdRec) || (stdAltId && aRec === stdAltId)) && a.status === 'absent';
      }).length;

      let updatedMarksHistory = [...(std.marksHistory || [])];

      studentGrades.forEach(gradeRow => {
        const { subject, marks } = gradeRow;
        if (!marks) return;
        const academicYear = std.registrationYear || '2025-2026';
        const stdSubj = normalizeArabic(subject);

        const existingMarkIdx = updatedMarksHistory.findIndex(
          m => normalizeArabic(m.subject) === stdSubj
        );

        const m1Month3Val = Number(marks.m1Month3Avg ?? marks.m1Month3 ?? 0);
        const m2Month3Val = Number(marks.m2Month3Avg ?? marks.m2Month3 ?? 0);

        const latestRecorded = (marks.finalGrade && marks.finalGrade > 0) ? marks.finalGrade :
          (marks.annualAverage && marks.annualAverage > 0) ? marks.annualAverage :
          (marks.term2Avg && marks.term2Avg > 0) ? marks.term2Avg :
          (m2Month3Val > 0) ? m2Month3Val :
          (marks.m4MonthAvg && marks.m4MonthAvg > 0) ? marks.m4MonthAvg :
          (marks.m3MonthAvg && marks.m3MonthAvg > 0) ? marks.m3MonthAvg :
          (marks.midtermFinalGrade && marks.midtermFinalGrade > 0) ? marks.midtermFinalGrade :
          (marks.term1Avg && marks.term1Avg > 0) ? marks.term1Avg :
          (m1Month3Val > 0) ? m1Month3Val :
          (marks.m2MonthAvg && marks.m2MonthAvg > 0) ? marks.m2MonthAvg :
          (marks.m1MonthAvg && marks.m1MonthAvg > 0) ? marks.m1MonthAvg : 0;

        const computedTerm1Fallback = (() => {
          const t1Parts = [marks.m1MonthAvg, marks.m2MonthAvg, m1Month3Val > 0 ? m1Month3Val : 0].filter((v: any) => Number(v) > 0);
          return t1Parts.length >= 2 ? Math.round(t1Parts.reduce((a: number, b: number) => a + Number(b), 0) / t1Parts.length) : (marks.m1MonthAvg || 0);
        })();
        const computedTerm2Fallback = (() => {
          const t2Parts = [marks.m3MonthAvg, marks.m4MonthAvg, m2Month3Val > 0 ? m2Month3Val : 0].filter((v: any) => Number(v) > 0);
          return t2Parts.length >= 2 ? Math.round(t2Parts.reduce((a: number, b: number) => a + Number(b), 0) / t2Parts.length) : (marks.m3MonthAvg || 0);
        })();

        const newMarkEntry: StudentMark = {
          year: academicYear,
          subject: subject,
          midterm: marks.midtermFinalGrade ?? marks.midtermTotal ?? marks.midtermScore ?? 0,
          finalExam: marks.finalExamTotal ?? marks.finalWrittenD1 ?? 0,
          finalGrade: marks.finalGrade ?? 0,
          total: latestRecorded,
          // Compatibility for legacy and simple register views:
          month1Daily: Array.isArray(marks.m1Daily) && marks.m1Daily.length > 0 ? marks.m1Daily[0] : (marks.month1Daily ?? 0),
          month1Written: marks.m1Written ?? marks.month1Written ?? 0,
          month1: marks.m1MonthAvg ?? marks.month1 ?? 0,
          month2Daily: Array.isArray(marks.m2Daily) && marks.m2Daily.length > 0 ? marks.m2Daily[0] : (marks.month2Daily ?? 0),
          month2Written: marks.m2Written ?? marks.month2Written ?? 0,
          month2: marks.m2MonthAvg ?? marks.month2 ?? 0,
          m1Month3Daily: Array.isArray(marks.m1Month3Daily) ? marks.m1Month3Daily : [0, 0, 0, 0, 0],
          m1Month3Written: marks.m1Month3Written ?? 0,
          m2Month3Daily: Array.isArray(marks.m2Month3Daily) ? marks.m2Month3Daily : [0, 0, 0, 0, 0],
          m2Month3Written: marks.m2Month3Written ?? 0,
          term1Avg: marks.term1Avg ?? computedTerm1Fallback,
          term2Avg: marks.term2Avg ?? computedTerm2Fallback,
          annualAverage: marks.annualAverage ?? (marks.term1Avg || marks.m1MonthAvg || 0),
          ...marks,
          m1Month3: m1Month3Val,
          m1Month3Avg: m1Month3Val,
          m2Month3: m2Month3Val,
          m2Month3Avg: m2Month3Val
        };

        if (existingMarkIdx > -1) {
          updatedMarksHistory[existingMarkIdx] = {
            ...updatedMarksHistory[existingMarkIdx],
            ...newMarkEntry,
            year: updatedMarksHistory[existingMarkIdx].year || academicYear
          };
        } else {
          updatedMarksHistory.push(newMarkEntry);
        }
      });

      return {
        ...std,
        marksHistory: updatedMarksHistory,
        absencesCount: (std.absencesCount || 0) + studentAbsenceCount
      };
    });

    // 6. Automatically sanitize and persist back into localStorage and notify all views
    const { sanitized } = sanitizeStudents(updatedStudents);
    try {
      localStorage.setItem('diyala_school_students', JSON.stringify(sanitized));

      // Ensure all subjects from dbGrades are merged into the school's full official subject list (NEVER wipe defaults!)
      const DEFAULT_OFFICIAL_SUBJECTS = [
        'التربية الإسلامية',
        'اللغة العربية',
        'اللغة الإنكليزية',
        'الرياضيات',
        'الاجتماعيات',
        'الفيزياء',
        'الكيمياء',
        'الأحياء',
        'الحاسوب',
        'التربية الأخلاقية',
        'التربية الفنية',
        'النشاط البدني'
      ];
      const savedSubsRaw = localStorage.getItem('diyala_school_grade_subjects');
      const parsedSaved: string[] = savedSubsRaw ? JSON.parse(savedSubsRaw) : [];
      const savedSubs: string[] = parsedSaved.length >= 4
        ? [...parsedSaved]
        : Array.from(new Set([...DEFAULT_OFFICIAL_SUBJECTS, ...parsedSaved]));
      let subsChanged = parsedSaved.length < 4;
      (dbGrades || []).forEach(g => {
        if (g.subject && typeof g.subject === 'string') {
          const subTrimmed = g.subject.trim();
          if (subTrimmed && !savedSubs.some(s => normalizeArabic(s) === normalizeArabic(subTrimmed))) {
            savedSubs.push(subTrimmed);
            subsChanged = true;
          }
        }
      });
      if (subsChanged) {
        localStorage.setItem('diyala_school_grade_subjects', JSON.stringify(savedSubs));
      }

      window.dispatchEvent(new Event('school_data_updated'));
    } catch (storageErr) {
      console.warn('LocalStorage save warning:', storageErr);
    }

    const newCount = newStudents.length;
    const msg = newCount > 0
      ? `تم سحب وتحديث درجات وغيابات الطلاب بنجاح (${dbGrades?.length || 0} سجل درجات). تم اكتشاف وإدراج ${newCount} طالب جديد مضاف من الأستاذ 👨‍🏫!`
      : `تم سحب وتحديث درجات وغيابات الطلاب بنجاح (${dbGrades?.length || 0} سجل سحابي)!`;

    return {
      success: true,
      message: msg,
      updatedStudents: sanitized,
      newStudentsCount: newCount,
      gradesCount: dbGrades.length
    };
  } catch (error: any) {
    console.error('Import Error:', error);
    return { success: false, message: error.message || 'حدث خطأ أثناء استيراد البيانات من السحاب.' };
  }
}

export interface CloudSchoolSummary {
  id: string;
  name: string;
  admin_email: string;
  pairing_code: string;
  student_pairing_code?: string;
  principal_pairing_code?: string;
  config?: any;
  created_at?: string;
}

/**
 * Searches schools in Supabase by name, admin email, or pairing code.
 */
export async function searchSchoolsInSupabase(query: string): Promise<CloudSchoolSummary[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  try {
    const client = getSupabase('anonymous');
    
    // Search by name, admin_email, pairing_code, or id
    const { data: schools, error } = await client
      .from('schools')
      .select('id, name, admin_email, pairing_code, config, created_at')
      .or(`name.ilike.%${trimmed}%,admin_email.ilike.%${trimmed}%,pairing_code.eq.${trimmed},id.eq.${trimmed}`);

    if (error) {
      console.warn('Notice searching schools:', error.message);
      // Fallback: fetch schools and filter locally if complex or syntax mismatch
      const { data: allSchools } = await client
        .from('schools')
        .select('id, name, admin_email, pairing_code, config, created_at')
        .limit(50);
      
      const filtered = (allSchools || []).filter(s => {
        const nameMatch = (s.name || '').toLowerCase().includes(trimmed.toLowerCase());
        const emailMatch = (s.admin_email || '').toLowerCase().includes(trimmed.toLowerCase());
        const codeMatch = s.pairing_code === trimmed || s.id === trimmed;
        const cfg = s.config || {};
        const studentMatch = (cfg.studentPairingCode || cfg.student_pairing_code) === trimmed;
        const principalMatch = (cfg.principalPairingCode || cfg.principal_pairing_code) === trimmed;
        return nameMatch || emailMatch || codeMatch || studentMatch || principalMatch;
      });

      return filtered.map(s => {
        const cfg = s.config || {};
        return {
          id: s.id,
          name: s.name,
          admin_email: s.admin_email ? `${s.admin_email.substring(0, 3)}***@***` : '',
          pairing_code: '',
          student_pairing_code: '',
          principal_pairing_code: '',
          config: {},
          created_at: s.created_at
        };
      });
    }

    return (schools || []).map(s => {
      const cfg = s.config || {};
      return {
        id: s.id,
        name: s.name,
        admin_email: s.admin_email ? `${s.admin_email.substring(0, 3)}***@***` : '',
        pairing_code: '',
        student_pairing_code: '',
        principal_pairing_code: '',
        config: {},
        created_at: s.created_at
      };
    });
  } catch (err) {
    console.error('Failed to search schools in Supabase:', err);
    return [];
  }
}

/**
 * Checks if a school with the given name or admin email already exists in Supabase.
 * Returns the matching school summary if found, or null.
 */
export async function checkDuplicateSchool(name: string, email: string): Promise<CloudSchoolSummary | null> {
  const cleanName = (name || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  
  if (!cleanName && !cleanEmail) return null;

  try {
    const client = getSupabase('anonymous');

    // 1. Check by email if provided
    if (cleanEmail) {
      const { data: byEmail } = await client
        .from('schools')
        .select('id, name, admin_email, pairing_code, config, created_at')
        .ilike('admin_email', cleanEmail)
        .limit(1);

      if (byEmail && byEmail.length > 0) {
        const s = byEmail[0];
        const cfg = s.config || {};
        return {
          id: s.id,
          name: s.name,
          admin_email: s.admin_email || '',
          pairing_code: s.pairing_code,
          student_pairing_code: cfg.studentPairingCode || cfg.student_pairing_code || '',
          principal_pairing_code: cfg.principalPairingCode || cfg.principal_pairing_code || '',
          config: cfg,
          created_at: s.created_at
        };
      }
    }

    // 2. Check by exact name or normalized name
    if (cleanName) {
      const { data: byName } = await client
        .from('schools')
        .select('id, name, admin_email, pairing_code, config, created_at')
        .ilike('name', cleanName)
        .limit(1);

      if (byName && byName.length > 0) {
        const s = byName[0];
        const cfg = s.config || {};
        return {
          id: s.id,
          name: s.name,
          admin_email: s.admin_email || '',
          pairing_code: s.pairing_code,
          student_pairing_code: cfg.studentPairingCode || cfg.student_pairing_code || '',
          principal_pairing_code: cfg.principalPairingCode || cfg.principal_pairing_code || '',
          config: cfg,
          created_at: s.created_at
        };
      }
    }
  } catch (err) {
    console.warn('Duplicate check warning:', err);
  }

  return null;
}

/**
 * Restores all school data (metadata, teachers, students, grades, attendance, schedule) from Supabase
 * when a school re-onboards using an existing email or ID.
 */
export async function restoreSchoolData(schoolId: string, supervisorPin?: string): Promise<{
  success: boolean;
  message: string;
  config?: any;
  schoolMeta?: any;
  students?: Student[];
  teachers?: StaffMember[];
  schedule?: DayScheduleMap;
}> {
  try {
    const client = getSupabase(schoolId);

    // 0. Fetch school metadata
    const { data: schoolMeta, error: metaError } = await client
      .from('schools')
      .select('*')
      .eq('id', schoolId)
      .single();

    if (metaError) throw new Error(`School Metadata Error: ${metaError.message}`);

    // 0.5 Fetch schedule if available
    const { data: scheduleData } = await client
      .from('schedules')
      .select('schedule_map')
      .eq('id', schoolId)
      .maybeSingle();

    // 1. Fetch teachers/staff
    const { data: dbTeachers, error: teachersError } = await client
      .from('teachers')
      .select('*')
      .eq('school_id', schoolId);

    if (teachersError) throw new Error(`Restore Teachers Error: ${teachersError.message}`);

    // 2. Fetch all students (paginated to bypass Supabase 1,000-row cap)
    const { data: dbStudents, error: studentsError } = await fetchAllCloudStudentsPaginated(
      client,
      schoolId,
      '*'
    );

    if (studentsError) throw new Error(`Restore Students Error: ${studentsError.message}`);

    const dbGrades = await readGradesWithSupervisorPin(schoolId, supervisorPin);

    // 4. Fetch attendance
    const { data: dbAttendance, error: attendanceError } = await client
      .from('attendance')
      .select('*')
      .eq('school_id', schoolId);

    if (attendanceError) throw new Error(`Restore Attendance Error: ${attendanceError.message}`);

    // Map teachers to StaffMember
    const teachersList: StaffMember[] = (dbTeachers || []).map((t) => ({
      id: t.id,
      firstName: t.name.split(' ')[0] || t.name,
      secondName: t.name.split(' ')[1] || '',
      thirdName: t.name.split(' ')[2] || '',
      fourthName: '',
      titleName: '',
      motherName: '',
      phoneNumber: t.email || '',
      specialization: t.specialization || 'عام',
      classesTaught: [],
      teachingQuota: 24,
      status: 'مستمر',
      jobTitle: 'مدرس',
      yearsOfService: 10,
      appointmentOrderNo: '',
      firstDirectOrderNo: '',
      residenceDistrict: '',
      nearestLandmark: '',
      residenceCardNumber: '',
      salaryAccountNumber: '',
      sectionsTaughtCount: 0
    }));

    // Map students to Student
    const studentsList: Student[] = (dbStudents || []).map((s, idx) => {
      const studentGrades = (dbGrades || []).filter(g => g.student_record_number === s.record_number);
      const studentAbsenceCount = (dbAttendance || []).filter(
        a => a.student_record_number === s.record_number && a.status === 'absent'
      ).length;

      const marksHistory: StudentMark[] = studentGrades.map(gradeRow => {
        const { subject, marks } = gradeRow;
        const academicYear = '2024-2025';
        const m1M3 = Number(marks?.m1Month3Avg ?? marks?.m1Month3 ?? 0);
        const m2M3 = Number(marks?.m2Month3Avg ?? marks?.m2Month3 ?? 0);
        return {
          year: academicYear,
          subject: subject,
          midterm: marks.midtermFinalGrade,
          finalExam: marks.finalExamTotal,
          finalGrade: marks.finalGrade,
          total: marks.finalGrade,
          ...marks,
          m1Month3: m1M3,
          m1Month3Avg: m1M3,
          m2Month3: m2M3,
          m2Month3Avg: m2M3
        };
      });

      return {
        id: s.id || generateUniqueStudentId(),
        sequence: idx + 1,
        recordNumber: s.record_number,
        registerPageNumber: '',
        wasatiPageNumber: '',
        registrationYear: '2024-2025',
        previousYearResult: '',
        currentGrade: s.current_grade,
        section: s.section,
        absencesCount: s.absences_count || studentAbsenceCount,
        status: 'مستمر',
        healthStatus: 'سليم',
        firstName: s.first_name,
        secondName: s.second_name || '',
        thirdName: s.third_name || '',
        fourthName: s.fourth_name || '',
        titleName: s.title_name || '',
        motherName: '',
        nationalCardNumber: '',
        conductScore: 'ممتاز',
        marksHistory
      };
    });

    const { sanitized: cleanStudentsList } = sanitizeStudents(studentsList);

    return {
      success: true,
      message: 'تم استعادة بيانات المدرسة من السحاب بنجاح!',
      config: schoolMeta.config,
      schoolMeta: schoolMeta,
      students: cleanStudentsList,
      teachers: teachersList,
      schedule: scheduleData?.schedule_map
    };
  } catch (error: any) {
    console.error('Restore Error:', error);
    return {
      success: false,
      message: error.message || 'فشل استعادة البيانات من السحاب.'
    };
  }
}

/**
 * Sends a pairing request from a Teacher or Student app to Supabase.
 */
export async function sendPairingRequest(payload: {
  schoolId: string;
  fullName: string;
  role: 'teacher' | 'student';
  grade: string;
  section: string;
  subject?: string;
  pairingCode: string;
}): Promise<{ success: boolean; message: string }> {
  try {
    const client = getSupabase(payload.schoolId);
    const { error } = await client
      .from('join_requests')
      .insert([{
        school_id: payload.schoolId,
        full_name: payload.fullName,
        role: payload.role,
        class_name: payload.grade,
        section: payload.section,
        subject_name: payload.subject || 'عام',
        status: 'pending',
        pairing_code_attempt: payload.pairingCode
      }]);

    if (error) throw error;

    return { success: true, message: 'تم إرسال طلب الانضمام بنجاح! بانتظار موافقة المدير.' };
  } catch (error: any) {
    console.error('Pairing Request Error:', error);
    return { success: false, message: error.message || 'فشل إرسال طلب الربط.' };
  }
}

/**
 * Embedded image marker tokens for administrative directives & homework.
 */
export const DIRECTIVE_IMG_START = '[IMG_DATA]';
export const DIRECTIVE_IMG_END = '[/IMG_DATA]';

/**
 * Splits a directive's raw content into clean readable text and optional embedded image data URL.
 */
export function parseDirectiveContent(raw: string): { text: string; imageDataUrl: string | null } {
  if (!raw || typeof raw !== 'string') return { text: '', imageDataUrl: null };
  const startIdx = raw.indexOf(DIRECTIVE_IMG_START);
  const endIdx = raw.indexOf(DIRECTIVE_IMG_END);
  if (startIdx !== -1 && endIdx > startIdx) {
    const imageDataUrl = raw.slice(startIdx + DIRECTIVE_IMG_START.length, endIdx).trim();
    const before = raw.slice(0, startIdx).trim();
    const after = raw.slice(endIdx + DIRECTIVE_IMG_END.length).trim();
    const text = [before, after].filter(Boolean).join('\n').trim();
    return { text, imageDataUrl: imageDataUrl || null };
  }
  return { text: raw.trim(), imageDataUrl: null };
}

/**
 * Compresses an image File/Blob cleanly on the client so timetable/homework photos stay crisp
 * and legible while keeping payload size lightweight (~80-200 KB) for Supabase Free Tier & mobile apps.
 */
export async function compressImageForDirective(file: Blob): Promise<{ dataUrl: string; sizeKb: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('الملف المحدد ليس صورة صالحة'));
      img.onload = () => {
        try {
          const maxDim = 1150;
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;
          if (width > maxDim || height > maxDim) {
            const scale = maxDim / Math.max(width, height);
            width = Math.max(1, Math.round(width * scale));
            height = Math.max(1, Math.round(height * scale));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('تعذر تهيئة معالج ضغط الصور'));
            return;
          }
          // Fill white background so transparent PNG timetables stay clean and readable
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          let quality = 0.80;
          let dataUrl = canvas.toDataURL('image/jpeg', quality);
          while (dataUrl.length > 320_000 && quality > 0.45) {
            quality -= 0.1;
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }
          const sizeKb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
          resolve({ dataUrl, sizeKb });
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Sends an administrative directive (instruction + optional timetable/homework image)
 * to all teachers/staff and students via Supabase 'directives' table.
 */
export async function sendDirective(
  schoolId: string,
  title: string,
  content: string,
  targetRole: 'teachers' | 'students' | 'all' = 'all',
  imageDataUrl?: string | null
): Promise<{ success: boolean; message: string; directive?: any }> {
  try {
    let cleanSchoolId = schoolId?.trim();
    let schoolName = 'مدرستي النموذجية';
    let pairingCode = '112233';

    try {
      const savedConfig = localStorage.getItem('diyala_school_config');
      if (savedConfig) {
        const parsed = JSON.parse(savedConfig);
        if (!cleanSchoolId && parsed.schoolId) cleanSchoolId = parsed.schoolId;
        if (parsed.schoolName) schoolName = parsed.schoolName;
        if (parsed.pairingCode) pairingCode = parsed.pairingCode;
      }
    } catch (e) {}

    if (!cleanSchoolId) {
      cleanSchoolId = localStorage.getItem('diyala_school_id') || 'school_01';
    }

    const client = getSupabase(cleanSchoolId);

    // Auto-upsert school first to prevent Foreign Key (23503) errors
    try {
      await client.from('schools').upsert([{
        id: cleanSchoolId,
        name: schoolName,
        pairing_code: pairingCode
      }], { onConflict: 'id' });
    } catch (upsertErr) {
      console.warn('Pre-upsert school note:', upsertErr);
    }

    const cleanText = (content || '').trim() || (imageDataUrl ? 'مرفق صورة رسمية (جدول / تحضير)' : '');
    const packedContent = imageDataUrl
      ? `${cleanText}\n${DIRECTIVE_IMG_START}${imageDataUrl}${DIRECTIVE_IMG_END}`
      : cleanText;

    const payload = {
      school_id: cleanSchoolId,
      title: title.trim(),
      content: packedContent,
      target_role: targetRole,
      created_at: new Date().toISOString(),
      is_active: true
    };

    const { data, error } = await client
      .from('directives')
      .insert([payload])
      .select();

    if (error) throw error;
    return { 
      success: true, 
      message: imageDataUrl
        ? 'تم إرسال التبليغ والصورة بنجاح إلى هواتف الطلاب والسحابة! 📷🚀'
        : 'تم إرسال وبث التوجيه الإداري بنجاح لجميع الأجهزة والسحابة! 🚀', 
      directive: data?.[0] 
    };
  } catch (error: any) {
    console.error('Send Directive Error:', error);
    return { success: false, message: 'فشل إرسال التوجيه: ' + (error.message || error.details || 'خطأ غير معروف') };
  }
}

/**
 * Fetch all directives for a school
 */
export async function getDirectivesList(schoolId?: string): Promise<any[]> {
  try {
    let cleanSchoolId = schoolId?.trim();
    if (!cleanSchoolId) {
      try {
        const savedConfig = localStorage.getItem('diyala_school_config');
        if (savedConfig) cleanSchoolId = JSON.parse(savedConfig).schoolId;
      } catch (e) {}
    }
    if (!cleanSchoolId) {
      cleanSchoolId = localStorage.getItem('diyala_school_id') || 'school_01';
    }

    const client = getSupabase(cleanSchoolId);
    const { data, error } = await client
      .from('directives')
      .select('*')
      .eq('school_id', cleanSchoolId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (e) {
    console.error('Failed to fetch directives:', e);
    return [];
  }
}

/**
 * Delete a directive from Supabase
 */
export async function deleteDirective(schoolId: string, directiveId: string): Promise<boolean> {
  try {
    let cleanSchoolId = schoolId?.trim() || localStorage.getItem('diyala_school_id') || 'school_01';
    const client = getSupabase(cleanSchoolId);
    const { error } = await client
      .from('directives')
      .delete()
      .eq('id', directiveId);
    return !error;
  } catch (e) {
    console.error('Failed to delete directive:', e);
    return false;
  }
}

/**
 * Direct Instant Sync for Student roster to Supabase (Used on Excel import)
 * Now includes automatic deletion of students removed from local roster.
 */
export async function quickSyncStudentsToSupabase(schoolId: string, students: Student[]): Promise<{ success: boolean; message: string }> {
  if (!students || students.length === 0) {
    // Local roster is empty; ensure cloud is wiped so empty state is reflected in cloud
    await syncStudentDeletions(schoolId, []);
    return { success: true, message: 'تم تفريغ سجل الطلاب في السحابة بنجاح' };
  }
  try {
    const client = getSupabase(schoolId);
    const safePayload = buildUniqueStudentsCloudPayload(schoolId, students);

    // Batch upsert in chunks of 100
    for (let i = 0; i < safePayload.length; i += 100) {
      const chunk = safePayload.slice(i, i + 100);
      const { error } = await client.from('students').upsert(chunk, {
        onConflict: 'school_id,record_number',
        ignoreDuplicates: false
      });
      if (error) throw error;
    }

    // Sync deletions: remove cloud students that no longer exist locally
    const uploadedRecNums = new Set<string>(safePayload.map(s => String(s.record_number || '').trim()).filter(Boolean));
    const syncResult = await syncStudentDeletions(schoolId, students, uploadedRecNums);
    if (syncResult.deletedCount > 0) {
      return { success: true, message: `تمت المزامنة بنجاح! تم حذف ${syncResult.deletedCount} طالب محذوف محلياً من السحابة.` };
    }

    return { success: true, message: 'تمت مزامنة بيانات الطلاب مع السحابة بنجاح!' };
  } catch (e: any) {
    console.error('Quick sync error:', e);
    return { success: false, message: e.message };
  }
}

/**
 * Deletes a specific student from the cloud by their local ID, record number, or name.
 * This ensures that when a student is deleted locally, they are also removed from
 * the cloud immediately so Android apps and polling do not revive them.
 */
export async function deleteStudentFromCloud(
  schoolId: string,
  studentId: string,
  recordNumber?: string,
  studentName?: string
): Promise<{ success: boolean; message: string }> {
  const cleanRec = (recordNumber || '').trim();
  if (cleanRec) {
    // Record tombstone immediately so offline deletions still sync later without blind-deleting Android additions
    recordDesktopDeletedRecords(schoolId, [cleanRec]);
  }
  try {
    const client = getSupabase(schoolId);
    
    // 1. Delete by record_number first (the primary sync key)
    if (cleanRec) {
      const { error: delErr } = await client.from('students').delete().eq('school_id', schoolId).eq('record_number', cleanRec);
      await client.from('grades').delete().eq('school_id', schoolId).eq('student_record_number', cleanRec);
      await client.from('attendance').delete().eq('school_id', schoolId).eq('student_record_number', cleanRec);
      if (!delErr) {
        clearDesktopDeletedRecords(schoolId, [cleanRec]);
      }
    }

    // 2. Only fall back to EXACT full-name deletion if no record_number was provided
    // (Never use substring matching, which could accidentally delete other students sharing a prefix!)
    if ((!recordNumber || !recordNumber.trim()) && studentName && studentName.trim()) {
      const normName = normalizeArabic(studentName.trim());
      const { data: cloudStudents } = await fetchAllCloudStudentsPaginated(
        client,
        schoolId,
        'record_number, full_name, first_name, second_name, third_name, fourth_name'
      );

      if (cloudStudents && cloudStudents.length > 0) {
        for (const cs of cloudStudents) {
          const csRawName = cs.full_name || [cs.first_name, cs.second_name, cs.third_name, cs.fourth_name].filter(Boolean).join(' ');
          const csNorm = normalizeArabic(csRawName);
          if (csNorm && csNorm === normName) {
            const csRec = String(cs.record_number || '').trim();
            if (csRec) {
              await client.from('students').delete().eq('school_id', schoolId).eq('record_number', csRec);
              await client.from('grades').delete().eq('school_id', schoolId).eq('student_record_number', csRec);
              await client.from('attendance').delete().eq('school_id', schoolId).eq('student_record_number', csRec);
            }
          }
        }
      }
    }

    // 3. Delete by ID if matching record
    if (studentId) {
      await client.from('students').delete().eq('school_id', schoolId).eq('id', studentId);
    }

    return { success: true, message: 'تم حذف الطالب وسجلاته من السحابة بنجاح!' };
  } catch (e: any) {
    console.error('Delete Student from Cloud Error:', e);
    return { success: false, message: e.message || 'فشل حذف الطالب من السحابة' };
  }
}

/**
 * Syncs deletions: compares local students with cloud students and deletes
 * any cloud students that no longer exist in the local roster.
 * This is the key function to solve the "stale student on Android" issue.
 */
export async function syncStudentDeletions(
  schoolId: string,
  localStudents: Student[],
  uploadedRecordNumbers?: Set<string>
): Promise<{ success: boolean; message: string; deletedCount: number }> {
  try {
    const client = getSupabase(schoolId);

    // Tombstone-only deletion: NEVER wipe cloud students that were added from Android Principal Portal!
    const localRecordNumbers = new Set<string>(uploadedRecordNumbers ? Array.from(uploadedRecordNumbers) : []);
    (localStudents || []).forEach(s => {
      if (s.recordNumber) localRecordNumbers.add(String(s.recordNumber).trim());
    });

    const desktopDeleted = getDesktopDeletedRecords(schoolId);
    const toDeleteRecs = Array.from(desktopDeleted).filter(recNum => recNum && !localRecordNumbers.has(recNum));

    if (toDeleteRecs.length === 0) {
      return { success: true, message: 'لا توجد سجلات محذوفة محلياً لمزامنتها', deletedCount: 0 };
    }

    let deletedCountVal = 0;
    for (let i = 0; i < toDeleteRecs.length; i += 100) {
      const batch = toDeleteRecs.slice(i, i + 100);
      const { error: delStdErr } = await client.from('students').delete().eq('school_id', schoolId).in('record_number', batch);
      await client.from('grades').delete().eq('school_id', schoolId).in('student_record_number', batch);
      await client.from('attendance').delete().eq('school_id', schoolId).in('student_record_number', batch);
      if (!delStdErr) {
        clearDesktopDeletedRecords(schoolId, batch);
        deletedCountVal += batch.length;
      }
    }

    return {
      success: true,
      message: `تم حذف ${deletedCountVal} طالب من السحابة (محذوف محلياً)`,
      deletedCount: deletedCountVal
    };
  } catch (e: any) {
    console.error('Sync Student Deletions Error:', e);
    return { success: false, message: e.message || 'فشل مزامنة الحذف', deletedCount: 0 };
  }
}

/**
 * الدمج التلقائي الصامت لتعديلات بوابة المدير (تطبيق الأندرويد):
 * يقرأ تذاكر التعديل من schools.config.android_principal_changes + جدول الطلاب والجدول الأسبوعي،
 * ويدمج الإضافات والتعديلات والحذف وتحديث الجدول في تطبيق سطح المكتب تلقائياً دون أي تعارض،
 * مع الحفاظ الكامل على درجات الطلاب المحلية المرصودة من تطبيق الأستاذ.
 */
export async function syncAndMergeAndroidPrincipalChanges(
  schoolId: string,
  currentStudents: Student[],
  currentScheduleMap?: DayScheduleMap,
  options?: { forceCloudOverrides?: boolean }
): Promise<AndroidPrincipalMergeResult> {
  const emptyResult: AndroidPrincipalMergeResult = {
    success: true,
    hasChanges: false,
    mergedStudents: currentStudents,
    addedCount: 0,
    updatedCount: 0,
    deletedCount: 0,
    scheduleUpdated: false,
    summary: '',
    changes: []
  };

  try {
    const cleanSchoolId = (schoolId || '').trim();
    if (!cleanSchoolId || cleanSchoolId === 'school_01') return emptyResult;

    const forceCloudOverrides = Boolean(options?.forceCloudOverrides);
    const client = getSupabase(cleanSchoolId);
    const existingConfig = await readCloudSchoolConfig(client, cleanSchoolId);
    const tickets: AndroidPrincipalChangeTicket[] = Array.isArray(existingConfig.android_principal_changes)
      ? existingConfig.android_principal_changes
      : [];

    const sortedTickets = [...tickets].sort((a, b) => (Number(a?.timestamp || 0) - Number(b?.timestamp || 0)));
    const latestActionByRec = new Map<string, string>();
    const updateRecs = new Set<string>();
    const addRecs = new Set<string>();
    let hasScheduleTicket = false;

    sortedTickets.forEach(ticket => {
      if (!ticket || !ticket.type) return;
      if (ticket.type === 'UPDATE_SCHEDULE') {
        hasScheduleTicket = true;
      }
      const recs = Array.isArray(ticket.record_numbers) ? ticket.record_numbers : [];
      recs.forEach(r => {
        const cleanRec = String(r || '').trim();
        if (!cleanRec) return;
        latestActionByRec.set(cleanRec, ticket.type);
        if (ticket.type === 'UPDATE_STUDENT') updateRecs.add(cleanRec);
        if (ticket.type === 'ADD_STUDENTS') addRecs.add(cleanRec);
      });
    });

    const deleteRecs = new Set<string>();
    latestActionByRec.forEach((action, rec) => {
      if (action === 'DELETE_STUDENT') deleteRecs.add(rec);
    });

    const desktopDeleted = getDesktopDeletedRecords(cleanSchoolId);

    // Fetch cloud students to merge Android Principal additions/edits cleanly
    const { data: cloudStudents } = await fetchAllCloudStudentsPaginated(
      client,
      cleanSchoolId,
      '*',
      true
    );

    let addedCount = 0;
    let updatedCount = 0;
    let deletedCount = 0;
    const changeEntries: PrincipalChangeLogEntry[] = [];
    const nowTs = Date.now();

    // Helper: derive all possible cloud record keys for a local Desktop student
    const getLocalStudentCloudKeys = (s: Student): string[] => {
      const keys: string[] = [];
      const rec = String(s.recordNumber || '').trim();
      if (rec && !isUnknownFieldValue(rec)) keys.push(rec);
      const cleanId = String(s.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(-12);
      if (cleanId) keys.push(`AUTO-${cleanId}`);
      if (s.id) keys.push(String(s.id).trim());
      return keys;
    };

    // 1. Apply DELETE_STUDENT tickets first
    let workingStudents: Student[] = [];
    currentStudents.forEach(std => {
      const keys = getLocalStudentCloudKeys(std);
      if (keys.some(k => deleteRecs.has(k))) {
        deletedCount++;
        const prevFullName = (std.fullName || [std.firstName, std.secondName, std.thirdName, std.fourthName, std.titleName].filter(Boolean).join(' ')).trim();
        changeEntries.push({
          id: `del_${nowTs}_${Math.random().toString(36).slice(2, 7)}`,
          type: 'deleted',
          recordNumber: std.recordNumber,
          studentId: std.id,
          oldName: prevFullName,
          oldGrade: std.currentGrade,
          oldSection: std.section,
          timestamp: nowTs,
          source: 'تطبيق المدير (الهاتف)',
          seen: false
        });
        return;
      }
      workingStudents.push(std);
    });

    // 2. Build lookup indexes on workingStudents (supports real recordNumber, AUTO-<id>, and id)
    const indexByRec = new Map<string, number>();
    const existingNameKeys = new Set<string>();
    workingStudents.forEach((s, idx) => {
      getLocalStudentCloudKeys(s).forEach(k => {
        if (!indexByRec.has(k)) indexByRec.set(k, idx);
      });
      const nKey = `${normalizeArabic(s.fullName || [s.firstName, s.secondName, s.thirdName, s.fourthName].filter(Boolean).join(' '))}_${standardizeGradeName(s.currentGrade)}_${standardizeSectionName(s.section)}`;
      existingNameKeys.add(nKey);
    });

    // 3. Apply UPDATE_STUDENT and ADD_STUDENTS (plus forceCloudOverrides diff-sync when requested by user)
    (cloudStudents || []).forEach(cs => {
      const csRec = String(cs.record_number || '').trim();
      if (!csRec || desktopDeleted.has(csRec) || deleteRecs.has(csRec)) return;

      const rawName = (cs.full_name || [cs.first_name, cs.second_name, cs.third_name, cs.fourth_name, cs.title_name].filter(Boolean).join(' ')).trim();
      if (!rawName || /^طالب\s*\(/.test(rawName) || /^[0-9١-٩\s\.\-_]+$/.test(rawName)) return;

      const cleanName = rawName
        .replace(/^[0-9١-٩]+[\.\-\s\)\/]+\s*/, '')
        .replace(/\s+[0-9١-٩]+$/, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!cleanName || cleanName.split(/\s+/).length < 2) return;

      const stdGrade = standardizeGradeName(cs.current_grade || 'الأول المتوسط');
      const stdSection = standardizeSectionName(cs.section || 'أ');
      const parts = cleanName.split(/\s+/);

      let existingIdx = indexByRec.get(csRec);
      if (existingIdx === undefined && cs.id) {
        existingIdx = indexByRec.get(String(cs.id).trim());
      }

      if (existingIdx !== undefined) {
        if (updateRecs.has(csRec) || forceCloudOverrides) {
          const prev = workingStudents[existingIdx];
          const prevName = (prev.fullName || [prev.firstName, prev.secondName, prev.thirdName, prev.fourthName, prev.titleName].filter(Boolean).join(' ')).trim();
          const prevGrade = standardizeGradeName(prev.currentGrade);
          const prevSection = standardizeSectionName(prev.section);
          if (normalizeArabic(prevName) !== normalizeArabic(cleanName) || prevGrade !== stdGrade || prevSection !== stdSection) {
            // Preserve marksHistory, id, absencesCount, motherName, and all local fields!
            const resolvedFirstName = cs.first_name?.trim() || parts[0] || prev.firstName;
            const resolvedSecondName = cs.second_name?.trim() || parts[1] || '';
            const resolvedThirdName = cs.third_name?.trim() || parts[2] || '';
            const resolvedFourthName = cs.fourth_name?.trim() || (parts.length > 3 ? parts[3] : '');
            const resolvedTitleName = cs.title_name?.trim() || (parts.length > 4 ? parts.slice(4).join(' ') : '');
            workingStudents[existingIdx] = {
              ...prev,
              firstName: resolvedFirstName,
              secondName: resolvedSecondName,
              thirdName: resolvedThirdName,
              fourthName: resolvedFourthName,
              titleName: resolvedTitleName,
              fullName: cleanName,
              currentGrade: stdGrade,
              section: stdSection
            };
            updatedCount++;
            changeEntries.push({
              id: `upd_${nowTs}_${Math.random().toString(36).slice(2, 7)}`,
              type: 'updated',
              recordNumber: isUnknownFieldValue(prev.recordNumber) ? UNKNOWN_FIELD_LABEL : prev.recordNumber,
              studentId: prev.id,
              oldName: prevName,
              newName: cleanName,
              oldGrade: prevGrade,
              newGrade: stdGrade,
              oldSection: prevSection,
              newSection: stdSection,
              timestamp: nowTs,
              source: forceCloudOverrides && !updateRecs.has(csRec) ? 'مقارنة السحابة (الهاتف)' : 'تطبيق المدير (الهاتف)',
              seen: false
            });
          }
        }
      } else if (addRecs.has(csRec) || forceCloudOverrides || currentStudents.length > 0) {
        const csNameKey = `${normalizeArabic(cleanName)}_${stdGrade}_${stdSection}`;
        if (!existingNameKeys.has(csNameKey)) {
          const displayRec = csRec.startsWith('AUTO-') ? UNKNOWN_FIELD_LABEL : csRec;
          const newId = cs.id || generateUniqueStudentId();
          const newStd: Student = {
            id: newId,
            recordNumber: displayRec,
            firstName: cs.first_name ? String(cs.first_name).replace(/^[0-9١-٩]+[\.\-\s\)\/]+\s*/, '').trim() : (parts[0] || 'طالب'),
            secondName: cs.second_name || parts[1] || '',
            thirdName: cs.third_name || parts[2] || '',
            fourthName: cs.fourth_name || (parts.length > 3 ? parts[3] : ''),
            titleName: cs.title_name || (parts.length > 4 ? parts.slice(4).join(' ') : ''),
            fullName: cleanName,
            motherName: UNKNOWN_FIELD_LABEL,
            nationalCardNumber: UNKNOWN_FIELD_LABEL,
            registerPageNumber: UNKNOWN_FIELD_LABEL,
            guardianPhone: UNKNOWN_FIELD_LABEL,
            address: UNKNOWN_FIELD_LABEL,
            currentGrade: stdGrade,
            section: stdSection,
            status: (cs.status as any) || 'مستمر',
            absencesCount: cs.absences_count || 0,
            registrationYear: '2025-2026',
            marksHistory: [],
            addedByTeacher: false,
            teacherName: 'بوابة المدير (أندرويد)'
          };
          indexByRec.set(csRec, workingStudents.length);
          existingNameKeys.add(csNameKey);
          workingStudents.push(newStd);
          addedCount++;
          changeEntries.push({
            id: `add_${nowTs}_${Math.random().toString(36).slice(2, 7)}`,
            type: 'added',
            recordNumber: displayRec,
            studentId: newId,
            newName: cleanName,
            newGrade: stdGrade,
            newSection: stdSection,
            timestamp: nowTs,
            source: 'تطبيق المدير (الهاتف)',
            seen: false
          });
        }
      }
    });

    // 4. Merge Schedule if Android Principal updated the weekly schedule
    let mergedSchedule: DayScheduleMap | undefined = undefined;
    let scheduleUpdated = false;
    if (hasScheduleTicket) {
      try {
        const { data: schedRows } = await client
          .from('schedules')
          .select('schedule_map')
          .eq('id', cleanSchoolId)
          .limit(1);
        const rawSched = Array.isArray(schedRows) && schedRows.length > 0 ? schedRows[0]?.schedule_map : null;
        const unwrapped = rawSched && typeof rawSched === 'object' && (rawSched as any).schedule_map && typeof (rawSched as any).schedule_map === 'object'
          ? (rawSched as any).schedule_map
          : rawSched;

        if (unwrapped && typeof unwrapped === 'object') {
          const hasDayRows = Object.entries(unwrapped).some(
            ([k, v]) => !k.startsWith('_') && Array.isArray(v) && v.length > 0
          );
          if (hasDayRows) {
            const cleanNextSchedule: DayScheduleMap = {};
            Object.entries(unwrapped).forEach(([dayKey, rows]) => {
              if (!dayKey.startsWith('_') && Array.isArray(rows)) {
                cleanNextSchedule[dayKey] = rows as any;
              }
            });
            // Preserve existing day keys if any weren't included in cloud object
            if (currentScheduleMap) {
              Object.keys(currentScheduleMap).forEach(k => {
                if (!k.startsWith('_') && !cleanNextSchedule[k]) {
                  cleanNextSchedule[k] = [];
                }
              });
            }
            mergedSchedule = cleanNextSchedule;
            scheduleUpdated = true;
            changeEntries.push({
              id: `sch_${nowTs}_${Math.random().toString(36).slice(2, 7)}`,
              type: 'schedule',
              newName: 'تم تحديث الجدول الأسبوعي من تطبيق المدير (الهاتف)',
              timestamp: nowTs,
              source: 'تطبيق المدير (الهاتف)',
              seen: false
            });
          }
        }
      } catch (schedErr) {
        console.warn('Android Principal schedule merge notice:', schedErr);
      }
    }

    // 5. Acknowledge ONLY the consumed tickets from schools.config.android_principal_changes
    if (tickets.length > 0) {
      try {
        const consumedIds = new Set(tickets.map(t => t?.id).filter(Boolean));
        const freshConfig = await readCloudSchoolConfig(client, cleanSchoolId);
        const freshTickets: AndroidPrincipalChangeTicket[] = Array.isArray(freshConfig.android_principal_changes)
          ? freshConfig.android_principal_changes
          : [];
        const remainingTickets = freshTickets.filter(t => t?.id && !consumedIds.has(t.id));
        const nextConfig = {
          ...freshConfig,
          android_principal_changes: remainingTickets
        };
        await client.from('schools').update({ config: nextConfig }).eq('id', cleanSchoolId);
      } catch (ackErr) {
        console.warn('Acknowledge principal tickets notice:', ackErr);
      }
    }

    const hasChanges = addedCount > 0 || updatedCount > 0 || deletedCount > 0 || scheduleUpdated;
    const summaryParts: string[] = [];
    if (addedCount > 0) summaryParts.push(`إضافة ${addedCount} طالب`);
    if (updatedCount > 0) summaryParts.push(`تعديل ${updatedCount} طالب`);
    if (deletedCount > 0) summaryParts.push(`حذف ${deletedCount} طالب`);
    if (scheduleUpdated) summaryParts.push('تحديث الجدول الأسبوعي');

    if (changeEntries.length > 0) {
      appendPrincipalChangeLog(cleanSchoolId, changeEntries);
    }

    // CRITICAL FIX: sanitizeStudents returns { sanitized, hasRepairs }, NEVER return the wrapper object!
    const finalMergedStudents = hasChanges ? sanitizeStudents(workingStudents).sanitized : currentStudents;

    return {
      success: true,
      hasChanges,
      mergedStudents: finalMergedStudents,
      mergedSchedule,
      addedCount,
      updatedCount,
      deletedCount,
      scheduleUpdated,
      summary: summaryParts.length > 0
        ? `📱 تم دمج تعديلات الهاتف تلقائياً: ${summaryParts.join(' • ')}`
        : '',
      changes: changeEntries
    };
  } catch (e: any) {
    console.warn('syncAndMergeAndroidPrincipalChanges notice:', e?.message || e);
    return emptyResult;
  }
}

/**
 * Purges or resets school data from Supabase for a new academic year or fresh start.
 */
export async function purgeSchoolDataFromCloud(
  schoolId: string,
  scope: 'all' | 'grades_and_attendance' | 'students'
): Promise<{ success: boolean; message: string }> {
  try {
    const client = getSupabase(schoolId);

    if (scope === 'grades_and_attendance' || scope === 'all') {
      await deleteGradesWithSupervisorPin(schoolId);
      await client.from('attendance').delete().eq('school_id', schoolId);
      await client.from('daily_assignments').delete().eq('school_id', schoolId);
    }

    if (scope === 'students' || scope === 'all') {
      await client.from('students').delete().eq('school_id', schoolId);
      await client.from('classes').delete().eq('school_id', schoolId);
    }

    if (scope === 'all') {
      await client.from('teacher_assignments').delete().eq('school_id', schoolId);
      await client.from('teachers').delete().eq('school_id', schoolId);
      await client.from('subjects').delete().eq('school_id', schoolId);
      await client.from('directives').delete().eq('school_id', schoolId);
      await client.from('join_requests').delete().eq('school_id', schoolId);
    }

    return { success: true, message: 'تم تصفير البيانات السحابية المحددة بنجاح!' };
  } catch (e: any) {
    console.error('Cloud Purge Error:', e);
    return { success: false, message: e.message || 'فشل تصفير السحابة.' };
  }
}
