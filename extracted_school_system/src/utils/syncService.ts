import { getSupabase } from './supabaseClient';
import { Student, StaffMember, StudentMark, DayScheduleMap } from '../types';
import { 
  standardizeGradeName, 
  standardizeSectionName, 
  standardizeSubjectName, 
  isValidSubjectName, 
  isExemptStaff, 
  parseClassTaught,
  generateUniqueStudentId,
  sanitizeStudents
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

    // 1. Upsert School configuration
    const schoolsPayload = [
      {
        id: schoolId,
        name: schoolName,
        pairing_code: pairingCode,
        admin_email: adminEmail,
        config: timingConfig
      }
    ];

    const { error: schoolError } = await client
      .from('schools')
      .upsert(schoolsPayload, { onConflict: 'id', ignoreDuplicates: false });

    if (schoolError) throw new Error(`School Sync Error: ${schoolError.message}`);

    // 1.5. Upsert School Schedule Map
    const finalScheduleMap = (scheduleMap && Object.keys(scheduleMap).length > 0)
      ? { ...scheduleMap, _timing: timingConfig }
      : { 'الأحد': [], 'الإثنين': [], 'الثلاثاء': [], 'الأربعاء': [], 'الخميس': [], _timing: timingConfig };

    const { error: scheduleError } = await client
      .from('schedules')
      .upsert({
        id: schoolId,
        schedule_map: finalScheduleMap
      }, { onConflict: 'id', ignoreDuplicates: false });

    if (scheduleError) {
      console.warn('Schedule Sync Warning:', scheduleError.message);
    }

    // 2. Export Teachers (Clean old duplicates and use stable IDs)
    const teachersPayload = staff.map((member, idx) => {
      const cleanPhone = (member.phoneNumber || '').replace(/\D/g, '');
      const cleanNat = (member.nationalCardNumber || '').replace(/\D/g, '');
      const stableId = member.id && !member.id.startsWith('stf-xls-')
        ? member.id
        : (cleanPhone.length >= 8 ? `stf-${cleanPhone}` : (cleanNat.length >= 8 ? `stf-${cleanNat}` : `stf-idx-${idx + 1}`));

      return {
        id: stableId,
        school_id: schoolId,
        name: `${member.firstName} ${member.secondName || ''} ${member.thirdName || ''}`.trim() || 'معلم',
        email: member.phoneNumber || '',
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
      const cleanPhone = (member.phoneNumber || '').replace(/\D/g, '');
      const cleanNat = (member.nationalCardNumber || '').replace(/\D/g, '');
      return member.id && !member.id.startsWith('stf-xls-')
        ? member.id
        : (cleanPhone.length >= 8 ? `stf-${cleanPhone}` : (cleanNat.length >= 8 ? `stf-${cleanNat}` : `stf-idx-${idx + 1}`));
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

    // 6. Export Students (Ensuring full_name is complete and Alphabetically Sorted)
    const sortedStudents = [...students].sort((a, b) => {
      const nameA = [a.firstName, a.secondName, a.thirdName, a.fourthName].filter(Boolean).join(' ').trim();
      const nameB = [b.firstName, b.secondName, b.thirdName, b.fourthName].filter(Boolean).join(' ').trim();
      return nameA.localeCompare(nameB, 'ar', { sensitivity: 'base' });
    });

    const studentsPayload = sortedStudents.map(std => {
      const rawFullName = [std.firstName, std.secondName, std.thirdName, std.fourthName]
        .filter(Boolean)
        .join(' ')
        .trim() || (std.fullName && std.fullName.trim()) || std.firstName;

      const computedFullName = rawFullName
        .replace(/^[0-9١-٩]+[\.\-\s\)\/]+\s*/, '')
        .replace(/\s+[0-9١-٩]+$/, '')
        .replace(/\s+/g, ' ')
        .trim();

      const cleanFirstName = (std.firstName || '')
        .replace(/^[0-9١-٩]+[\.\-\s\)\/]+\s*/, '')
        .replace(/\s+[0-9١-٩]+$/, '')
        .trim() || computedFullName.split(' ')[0] || 'طالب';

      return {
        school_id: schoolId,
        record_number: std.recordNumber || String(Math.floor(1000 + Math.random() * 9000)),
        first_name: cleanFirstName,
        second_name: std.secondName || '',
        third_name: std.thirdName || '',
        fourth_name: std.fourthName || '',
        title_name: '',
        full_name: computedFullName,
        current_grade: standardizeGradeName(std.currentGrade),
        section: standardizeSectionName(std.section),
        absences_count: std.absencesCount || 0,
        status: std.status || 'مستمر'
      };
    });

    if (studentsPayload.length > 0) {
      const { error: studentError } = await client
        .from('students')
        .upsert(studentsPayload, { onConflict: 'school_id,record_number', ignoreDuplicates: false });

      if (studentError) throw new Error(`Students Sync Error: ${studentError.message}`);
      
      // Sync deletions: remove cloud students that no longer exist locally
      const localRecordNumbers = new Set<string>();
      sortedStudents.forEach(s => {
        const recNum = (s.recordNumber || '').trim();
        if (recNum) localRecordNumbers.add(recNum);
      });
      
      const { data: cloudStudents } = await client
        .from('students')
        .select('record_number')
        .eq('school_id', schoolId);
      
      if (cloudStudents && cloudStudents.length > 0) {
        for (const cs of cloudStudents) {
          const recNum = String(cs.record_number || '').trim();
          if (recNum && !localRecordNumbers.has(recNum)) {
            await client.from('students').delete().eq('school_id', schoolId).eq('record_number', recNum);
            await client.from('grades').delete().eq('school_id', schoolId).eq('student_record_number', recNum);
            await client.from('attendance').delete().eq('school_id', schoolId).eq('student_record_number', recNum);
          }
        }
      }
    } else {
      // If local students are empty, purge cloud students, grades, and attendance
      try {
        await client.from('students').delete().eq('school_id', schoolId);
        await client.from('grades').delete().eq('school_id', schoolId);
        await client.from('attendance').delete().eq('school_id', schoolId);
      } catch (_) {}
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

    // 1. Fetch all cloud students matching school_id (with fallback to default school ID)
    const cleanSchoolId = (schoolId || '').trim();
    let cloudStudentsQuery = client.from('students').select('*');
    if (cleanSchoolId) {
      cloudStudentsQuery = cloudStudentsQuery.or(`school_id.eq.${cleanSchoolId},school_id.eq.SCH-KAB2-5055`);
    }
    const { data: dbCloudStudents, error: cloudStudentsError } = await cloudStudentsQuery;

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

        const latestRecorded = (marks.finalGrade && marks.finalGrade > 0) ? marks.finalGrade :
          (marks.annualAverage && marks.annualAverage > 0) ? marks.annualAverage :
          (marks.term2Avg && marks.term2Avg > 0) ? marks.term2Avg :
          (marks.m4MonthAvg && marks.m4MonthAvg > 0) ? marks.m4MonthAvg :
          (marks.m3MonthAvg && marks.m3MonthAvg > 0) ? marks.m3MonthAvg :
          (marks.midtermFinalGrade && marks.midtermFinalGrade > 0) ? marks.midtermFinalGrade :
          (marks.term1Avg && marks.term1Avg > 0) ? marks.term1Avg :
          (marks.m2MonthAvg && marks.m2MonthAvg > 0) ? marks.m2MonthAvg :
          (marks.m1MonthAvg && marks.m1MonthAvg > 0) ? marks.m1MonthAvg : 0;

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
          term1Avg: marks.term1Avg ?? (marks.m1MonthAvg && marks.m2MonthAvg ? Math.round((marks.m1MonthAvg + marks.m2MonthAvg) / 2) : (marks.m1MonthAvg || 0)),
          annualAverage: marks.annualAverage ?? (marks.term1Avg || marks.m1MonthAvg || 0),
          ...marks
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

      // Ensure all subjects from dbGrades are added to the school's subject list
      const savedSubsRaw = localStorage.getItem('diyala_school_grade_subjects');
      const savedSubs: string[] = savedSubsRaw ? JSON.parse(savedSubsRaw) : [];
      let subsChanged = false;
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

    // 2. Fetch students
    const { data: dbStudents, error: studentsError } = await client
      .from('students')
      .select('*')
      .eq('school_id', schoolId);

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
        return {
          year: academicYear,
          subject: subject,
          midterm: marks.midtermFinalGrade,
          finalExam: marks.finalExamTotal,
          finalGrade: marks.finalGrade,
          total: marks.finalGrade,
          ...marks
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
 * Sends an administrative directive (instruction) to all teachers/staff and students
 * via Supabase 'directives' table.
 */
export async function sendDirective(
  schoolId: string,
  title: string,
  content: string,
  targetRole: 'teachers' | 'students' | 'all' = 'all'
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

    const payload = {
      school_id: cleanSchoolId,
      title: title.trim(),
      content: content.trim(),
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
      message: 'تم إرسال وبث التوجيه الإداري بنجاح لجميع الأجهزة والسحابة! 🚀', 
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
    const seenRecordNumbers = new Set<string>();

    const payload = students.map((std, idx) => {
      const rawFullName = [std.firstName, std.secondName, std.thirdName, std.fourthName]
        .filter(Boolean)
        .join(' ')
        .trim() || (std.fullName && std.fullName.trim()) || std.firstName;

      const computedFullName = rawFullName
        .replace(/^[0-9١-٩]+[\.\-\s\)\/]+\s*/, '')
        .replace(/\s+[0-9١-٩]+$/, '')
        .replace(/\s+/g, ' ')
        .trim();

      const cleanFirstName = (std.firstName || '')
        .replace(/^[0-9١-٩]+[\.\-\s\)\/]+\s*/, '')
        .replace(/\s+[0-9١-٩]+$/, '')
        .trim() || computedFullName.split(' ')[0] || 'طالب';

      let recNum = (std.recordNumber || '').trim();
      if (!recNum || seenRecordNumbers.has(recNum)) {
        recNum = recNum ? `${recNum}-${std.section || idx + 1}` : `${1000 + idx + 1}`;
        if (seenRecordNumbers.has(recNum)) {
          recNum = `${1000 + idx + 1}`;
        }
      }
      seenRecordNumbers.add(recNum);

      return {
        school_id: schoolId,
        record_number: recNum,
        first_name: cleanFirstName,
        second_name: std.secondName || '',
        third_name: std.thirdName || '',
        fourth_name: std.fourthName || '',
        title_name: '',
        full_name: computedFullName,
        current_grade: standardizeGradeName(std.currentGrade),
        section: standardizeSectionName(std.section),
        absences_count: std.absencesCount || 0,
        status: std.status || 'مستمر'
      };
    });

    // Deduplicate payload strictly by record_number to guarantee no duplicate rows in batch
    const uniqueMap = new Map<string, typeof payload[0]>();
    for (const item of payload) {
      uniqueMap.set(item.record_number, item);
    }
    const safePayload = Array.from(uniqueMap.values());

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
    const syncResult = await syncStudentDeletions(schoolId, students);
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
  try {
    const client = getSupabase(schoolId);
    
    // 1. Delete by record_number first (the primary sync key)
    if (recordNumber && recordNumber.trim()) {
      const rec = recordNumber.trim();
      await client.from('students').delete().eq('school_id', schoolId).eq('record_number', rec);
      await client.from('grades').delete().eq('school_id', schoolId).eq('student_record_number', rec);
      await client.from('attendance').delete().eq('school_id', schoolId).eq('student_record_number', rec);
    }

    // 2. Also search and delete by matching student name
    if (studentName && studentName.trim()) {
      const normName = normalizeArabic(studentName.trim());
      const { data: cloudStudents } = await client
        .from('students')
        .select('record_number, full_name, first_name, second_name')
        .eq('school_id', schoolId);

      if (cloudStudents && cloudStudents.length > 0) {
        for (const cs of cloudStudents) {
          const csNorm = normalizeArabic(cs.full_name || `${cs.first_name || ''} ${cs.second_name || ''}`);
          if (csNorm === normName || (normName.length > 5 && (csNorm.includes(normName) || normName.includes(csNorm)))) {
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
  localStudents: Student[]
): Promise<{ success: boolean; message: string; deletedCount: number }> {
  try {
    const client = getSupabase(schoolId);
    
    // Fetch all cloud students for this school
    const { data: cloudStudents, error: fetchError } = await client
      .from('students')
      .select('record_number, id, full_name, first_name, second_name')
      .eq('school_id', schoolId);
    
    if (fetchError || !cloudStudents || cloudStudents.length === 0) {
      return { success: true, message: 'لا توجد طلاب في السحابة للمقارنة', deletedCount: 0 };
    }

    // If local roster is empty, purge all cloud students, grades, and attendance!
    if (!localStudents || localStudents.length === 0) {
      await client.from('students').delete().eq('school_id', schoolId);
      await client.from('grades').delete().eq('school_id', schoolId);
      await client.from('attendance').delete().eq('school_id', schoolId);
      return { 
        success: true, 
        message: `تم تفريغ كافة طلاب السحابة (${cloudStudents.length} طالب) بنجاح`, 
        deletedCount: cloudStudents.length 
      };
    }

    // Build a set of local record numbers and normalized names
    const localRecordNumbers = new Set<string>();
    const localNames = new Set<string>();
    localStudents.forEach(s => {
      if (s.recordNumber) {
        localRecordNumbers.add(String(s.recordNumber).trim());
      }
      const rawName = s.fullName || [s.firstName, s.secondName, s.thirdName, s.fourthName].filter(Boolean).join(' ');
      if (rawName) {
        localNames.add(normalizeArabic(rawName));
      }
    });

    // Find cloud students that are NOT in local roster (by record number and by name)
    const deletedCount = { count: 0 };
    const studentsToDelete = cloudStudents.filter(cs => {
      const recNum = String(cs.record_number || '').trim();
      const csName = normalizeArabic(cs.full_name || `${cs.first_name || ''} ${cs.second_name || ''}`);
      const matchesRec = recNum && localRecordNumbers.has(recNum);
      const matchesName = csName && localNames.has(csName);
      return !matchesRec && !matchesName;
    });

    // Delete them one by one
    for (const student of studentsToDelete) {
      const recNum = String(student.record_number || '').trim();
      if (recNum) {
        await client.from('students').delete().eq('school_id', schoolId).eq('record_number', recNum);
        await client.from('grades').delete().eq('school_id', schoolId).eq('student_record_number', recNum);
        await client.from('attendance').delete().eq('school_id', schoolId).eq('student_record_number', recNum);
        deletedCount.count++;
      }
    }

    return { 
      success: true, 
      message: `تم حذف ${deletedCount.count} طالب من السحابة (محذوف محلياً)`,
      deletedCount: deletedCount.count 
    };
  } catch (e: any) {
    console.error('Sync Student Deletions Error:', e);
    return { success: false, message: e.message || 'فشل مزامنة الحذف', deletedCount: 0 };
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
