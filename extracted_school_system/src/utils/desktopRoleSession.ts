import { AppConfig } from '../types';
import { getSupabase } from './supabaseClient';
import { readCloudSchoolConfig } from './syncService';
import { standardizeGradeName, standardizeSectionName, standardizeSubjectName } from './syncEngine';
import { fetchCloudDirectorateStaffing } from './directorateCloudSync';
import {
  activateDesktopLicense,
  getLocalLicense,
  isDesktopActivated,
  isValidSchoolAdminKey,
  parseDirectoratePoolFromKey,
  saveVerifiedSchoolLicenseLocally
} from './licenseService';

export type DesktopRole = 'admin' | 'directorate' | 'supervisor' | 'teacher';

export interface TeacherAssignedSlot {
  grade: string;
  section: string;
  subject: string;
}

export interface DesktopRoleSession {
  role: DesktopRole;
  displayName: string;
  remembered: boolean;
  isOfflineStandalone?: boolean;
  schoolIdBound?: string;
  directoratePool?: 'primary' | 'secondary';
  directoratePoolKey?: string;
  supervisorMode?: 'school';
  teacherId?: string;
  teacherCode?: string;
  teacherAssignments?: TeacherAssignedSlot[];
  authenticatedAt: number;
}

const SESSION_PREFIX = 'diyala_desktop_role_session_';

export function loadDesktopRoleSession(schoolId: string): DesktopRoleSession | null {
  if (typeof window === 'undefined' || !schoolId) return null;
  const key = `${SESSION_PREFIX}${schoolId.trim()}`;
  try {
    const fromSession = sessionStorage.getItem(key);
    if (fromSession) {
      const parsed = JSON.parse(fromSession);
      if (parsed && parsed.role) return parsed as DesktopRoleSession;
    }
    const fromLocal = localStorage.getItem(key);
    if (fromLocal) {
      const parsed = JSON.parse(fromLocal);
      if (parsed && parsed.role) return parsed as DesktopRoleSession;
    }
  } catch {}
  return null;
}

export function saveDesktopRoleSession(schoolId: string, session: DesktopRoleSession): void {
  if (typeof window === 'undefined' || !schoolId) return;
  const key = `${SESSION_PREFIX}${schoolId.trim()}`;
  try {
    sessionStorage.setItem(key, JSON.stringify(session));
    if (session.remembered) {
      localStorage.setItem(key, JSON.stringify(session));
    } else {
      localStorage.removeItem(key);
    }
  } catch {}
}

export function clearDesktopRoleSession(schoolId: string): void {
  if (typeof window === 'undefined' || !schoolId) return;
  const key = `${SESSION_PREFIX}${schoolId.trim()}`;
  try {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  } catch {}
}

export async function verifyAdminPasscode(
  inputCode: string,
  config: AppConfig
): Promise<{ ok: boolean; displayName: string; activatedLicenseKey?: string; error?: string }> {
  const cleanRaw = (inputCode || '').trim();
  const cleanUpper = cleanRaw.toUpperCase();
  const displayName = config.managerName
    ? `الإدارة — ${config.managerName}`
    : 'إدارة المدرسة (المدير / المخوّل)';

  if (!cleanRaw) {
    return {
      ok: false,
      displayName: '',
      error: 'يرجى إدخال مفتاح المدرسة الصادر من تطبيق توليد المفاتيح (BOSS-L1-...) أو رمز المدير المعتمد.'
    };
  }

  // 1. KeyGen Official School License Key (BOSS-L1-XXXX-XXXX-CC)
  if (cleanUpper.startsWith('BOSS-')) {
    if (!isValidSchoolAdminKey(cleanUpper)) {
      return {
        ok: false,
        displayName: '',
        error: 'مفتاح المدرسة غير صالح أو غير مكتمل. تأكد من نسخه بدقة من تطبيق توليد المفاتيح.'
      };
    }

    // Try cloud license binding first; if offline or not pre-inserted in table, accept verified cryptographic checksum locally
    try {
      const cloudRes = await activateDesktopLicense(cleanUpper, config.schoolName);
      if (cloudRes.success) {
        return { ok: true, displayName, activatedLicenseKey: cleanUpper };
      }
      // If explicitly bound to ANOTHER PC in Supabase, block it!
      if (cloudRes.message && cloudRes.message.includes('مربوط بحاسوب آخر')) {
        return { ok: false, displayName: '', error: cloudRes.message };
      }
    } catch {}

    // Valid cryptographic KeyGen key (verified via 0x55AA checksum)
    saveVerifiedSchoolLicenseLocally(cleanUpper, config.schoolName);
    return { ok: true, displayName, activatedLicenseKey: cleanUpper };
  }

  // Reject Directorate Keys in Gate 1
  if (cleanUpper.startsWith('MLK-')) {
    return {
      ok: false,
      displayName: '',
      error: 'هذا مفتاح «إدارة الملاك» وليس مفتاح إدارة مدرسة! يرجى اختيار «بوابة إدارة الملاك (ابتدائي / ثانوي)».'
    };
  }

  // 2. If school is already activated on this PC, also allow the school's saved manager passcode
  const localLic = getLocalLicense();
  if (localLic && cleanUpper === (localLic.license_key || '').trim().toUpperCase()) {
    return { ok: true, displayName, activatedLicenseKey: localLic.license_key };
  }

  const managerCode = (config.passcode || '').trim();
  const devCode = (config.developerCode || '').trim();
  if (isDesktopActivated() && ((managerCode && cleanRaw === managerCode) || (devCode && cleanRaw === devCode))) {
    return { ok: true, displayName };
  }

  return {
    ok: false,
    displayName: '',
    error: isDesktopActivated()
      ? 'الرمز غير صحيح. أدخل مفتاح المدرسة (BOSS-L1-...) أو رمز المدير المعتمد في الإعدادات.'
      : 'هذه المدرسة غير مفعّلة بعد! يرجى إدخال مفتاح المدرسة المولّد من تطبيق توليد المفاتيح (BOSS-L1-XXXX-XXXX-XX).'
  };
}

/**
 * Gate 2: Isolated Directorate Staffing Portal (Primary OR Secondary)
 * Strictly requires a real cryptographic KeyGen key (MLK-PRI-... or MLK-SEC-...).
 * Zero demo codes (1111/2222/2026 permanently removed).
 */
export async function verifyDirectorateStaffingKey(
  inputKey: string
): Promise<{
  ok: boolean;
  pool?: 'primary' | 'secondary';
  displayName: string;
  cleanKey?: string;
  error?: string;
}> {
  const cleanKey = (inputKey || '').trim().toUpperCase();
  if (!cleanKey) {
    return {
      ok: false,
      displayName: '',
      error: 'يرجى إدخال مفتاح الملاك المولّد من تطبيق المفاتيح (MLK-PRI-... للابتدائي أو MLK-SEC-... للثانوي).'
    };
  }

  if (cleanKey.startsWith('BOSS-')) {
    return {
      ok: false,
      displayName: '',
      error: 'هذا مفتاح إدارة مدرسة خاصة وليس مفتاح ملاك! استخدمه في «بوابة إدارة المدرسة».'
    };
  }

  const parsedPool = parseDirectoratePoolFromKey(cleanKey);
  if (!parsedPool) {
    return {
      ok: false,
      displayName: '',
      error: 'مفتاح الملاك غير صالح. يجب أن يكون مولّداً حصراً من تطبيق المفاتيح بصيغة (MLK-PRI-...) لملاك الابتدائي أو (MLK-SEC-...) لملاك الثانوي.'
    };
  }

  // Verify against Supabase (also auto-pins the first official fixed key per pool in directorate_pool_keys)
  const cloudRes = await fetchCloudDirectorateStaffing(cleanKey);
  if (!cloudRes.authorized || !cloudRes.pool) {
    return {
      ok: false,
      displayName: '',
      error: cloudRes.error || 'تعذر التحقق من مفتاح الملاك في السحابة. تأكد من استخدام المفتاح الثابت المعتمد.'
    };
  }

  return {
    ok: true,
    pool: cloudRes.pool,
    cleanKey,
    displayName:
      cloudRes.pool === 'primary'
        ? 'بوابة ملاك التعليم الابتدائي (معزولة • قراءة فقط)'
        : 'بوابة ملاك التعليم الثانوي الموحد (معزولة • قراءة فقط)'
  };
}

/**
 * Gate 3: Single-School Supervisor (Read-Only for THIS school ONLY)
 * Strictly requires the Supervisor Code generated by THIS school's Admin inside Desktop.
 * Cannot open any other school or the Directorate Staffing Portal.
 */
export async function verifySupervisorCode(
  inputCode: string,
  config: AppConfig
): Promise<{
  ok: boolean;
  displayName: string;
  supervisorMode: 'school';
  schoolIdBound?: string;
  error?: string;
}> {
  const clean = (inputCode || '').trim().toUpperCase();
  if (!clean) {
    return {
      ok: false,
      displayName: '',
      supervisorMode: 'school',
      error: 'يرجى إدخال كود المشرف المولّد من إدارة هذه المدرسة.'
    };
  }

  if (clean.startsWith('MLK-')) {
    return {
      ok: false,
      displayName: '',
      supervisorMode: 'school',
      error: 'هذا مفتاح إدارة الملاك المركزي! يرجى استخدامه في «بوابة إدارة الملاك (ابتدائي / ثانوي)».'
    };
  }

  const schoolId = (config.schoolId || localStorage.getItem('diyala_school_id') || '').trim();
  if (!schoolId || schoolId === 'school_01') {
    return {
      ok: false,
      displayName: '',
      supervisorMode: 'school',
      error: 'لم يتم تفعيل وربط هذه المدرسة بعد. يجب دخول إدارة المدرسة أولاً وتوليد كود المشرف.'
    };
  }

  // 1. Local school supervisor code generated by TeacherAuthorityHub for THIS schoolId
  try {
    const localSupCode = (localStorage.getItem(`diyala_supervisor_code_${schoolId}`) || '').trim().toUpperCase();
    if (localSupCode && clean === localSupCode) {
      let supName = `مشرف مدرسة ${config.schoolName || ''} (قراءة فقط)`;
      try {
        const profRaw = localStorage.getItem(`diyala_supervisor_profile_${schoolId}`);
        if (profRaw) {
          const prof = JSON.parse(profRaw);
          if (prof?.name) supName = `المشرف — ${prof.name} (قراءة فقط)`;
        }
      } catch {}
      return { ok: true, displayName: supName, supervisorMode: 'school', schoolIdBound: schoolId };
    }
  } catch {}

  // 2. Cloud verification strictly for THIS school's schools.config.supervisor_code
  try {
    const client = getSupabase(schoolId);
    const cfg = await readCloudSchoolConfig(client, schoolId);
    const cloudSupCode = String(cfg?.supervisor_code || cfg?.supervisorCode || '').trim().toUpperCase();
    if (cloudSupCode && clean === cloudSupCode) {
      return {
        ok: true,
        displayName: `مشرف مدرسة ${config.schoolName || ''} (قراءة فقط)`,
        supervisorMode: 'school',
        schoolIdBound: schoolId
      };
    }
  } catch {}

  return {
    ok: false,
    displayName: '',
    supervisorMode: 'school',
    error: 'كود مشرف المدرسة غير صحيح أو لا يعود لهذه المدرسة. احصل عليه من إدارة المدرسة عبر نافذة «تفويض الشعب والأكواد».'
  };
}

function dedupeSlots(slots: TeacherAssignedSlot[]): TeacherAssignedSlot[] {
  const seen = new Set<string>();
  const out: TeacherAssignedSlot[] = [];
  for (const slot of slots) {
    const g = standardizeGradeName(slot.grade || '');
    const s = standardizeSectionName(slot.section || 'أ');
    const sub = standardizeSubjectName(slot.subject || '');
    if (!g || !sub) continue;
    const key = `${g}|${s}|${sub}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ grade: g, section: s, subject: sub });
    }
  }
  return out;
}

export async function verifyTeacherCode(
  inputCode: string,
  config: AppConfig
): Promise<{
  ok: boolean;
  teacherId?: string;
  teacherName?: string;
  assignments?: TeacherAssignedSlot[];
  error?: string;
}> {
  const clean = (inputCode || '').trim().toUpperCase();
  if (clean.length < 3) {
    return { ok: false, error: 'يرجى إدخال كود الأستاذ الصادر من إدارة المدرسة.' };
  }

  const schoolId = (config.schoolId || localStorage.getItem('diyala_school_id') || '').trim();
  if (!schoolId) {
    return { ok: false, error: 'لم يتم ربط هذا الحاسوب بمدرسة بعد.' };
  }

  // 1. Check local TeacherAuthorityHub profiles first (fastest & works offline)
  try {
    const rawProfiles = localStorage.getItem(`diyala_teacher_profiles_${schoolId}`);
    if (rawProfiles) {
      const profiles = JSON.parse(rawProfiles);
      if (Array.isArray(profiles)) {
        const matched = profiles.find(
          (p: any) => !p?.isExempt && String(p?.secretCode || '').trim().toUpperCase() === clean
        );
        if (matched) {
          const slots: TeacherAssignedSlot[] = Array.isArray(matched.assignments)
            ? matched.assignments.map((a: any) => ({
                grade: String(a?.grade || a?.class_name || ''),
                section: String(a?.section || 'أ'),
                subject: String(a?.subject || a?.subject_name || '')
              }))
            : [];
          const cleanSlots = dedupeSlots(slots);
          if (cleanSlots.length === 0) {
            return {
              ok: false,
              error: `تم التعرف على الأستاذ (${matched.teacherName}) ولكن لم تُسند له شعب ومواد بعد في بوابة الإدارة.`
            };
          }
          return {
            ok: true,
            teacherId: String(matched.teacherId || matched.teacherName),
            teacherName: String(matched.teacherName || 'أستاذ المادة'),
            assignments: cleanSlots
          };
        }
      }
    }
  } catch {}

  // 2. Check local flattened subject assignments
  try {
    const rawFlat = localStorage.getItem(`diyala_subject_assignments_${schoolId}`);
    if (rawFlat) {
      const list = JSON.parse(rawFlat);
      if (Array.isArray(list)) {
        const matchedRows = list.filter(
          (r: any) =>
            String(r?.secret_code || r?.secretCode || r?.teacher_code || r?.pin || '').trim().toUpperCase() === clean
        );
        if (matchedRows.length > 0) {
          const tName = String(matchedRows[0]?.teacher_name || matchedRows[0]?.teacherName || 'أستاذ المادة');
          const tId = String(matchedRows[0]?.teacher_id || matchedRows[0]?.teacherId || tName);
          const cleanSlots = dedupeSlots(
            matchedRows.map((r: any) => ({
              grade: String(r?.grade || r?.class_name || ''),
              section: String(r?.section || 'أ'),
              subject: String(r?.subject || r?.subject_name || '')
            }))
          );
          if (cleanSlots.length > 0) {
            return { ok: true, teacherId: tId, teacherName: tName, assignments: cleanSlots };
          }
        }
      }
    }
  } catch {}

  // 3. Cloud verification via Supabase (works on any separate staff PC!)
  if (schoolId !== 'school_01') {
    try {
      const client = getSupabase(schoolId);
      const { data: assRows } = await client
        .from('teacher_assignments')
        .select('*')
        .eq('school_id', schoolId);

      if (Array.isArray(assRows) && assRows.length > 0) {
        const directMatches = assRows.filter((row: any) => {
          const rowPin = String(row?.secret_code || row?.pin || row?.teacher_pin || '').trim().toUpperCase();
          const rowTid = String(row?.teacher_id || '').trim().toUpperCase();
          return rowPin === clean || rowTid === clean || rowTid.endsWith(`-${clean}`);
        });

        let finalMatches = directMatches;
        let resolvedName = '';

        // Also check teachers table if pin is stored in teachers.id / teachers.email
        if (finalMatches.length === 0) {
          const { data: teacherRows } = await client
            .from('teachers')
            .select('*')
            .eq('school_id', schoolId);
          const matchedTeacher = (teacherRows || []).find((t: any) => {
            const tid = String(t?.id || '').trim().toUpperCase();
            const tPin = String(t?.secret_code || t?.pin || '').trim().toUpperCase();
            return tPin === clean || tid === clean || tid.endsWith(`-${clean}`);
          });
          if (matchedTeacher) {
            resolvedName = String(matchedTeacher.name || 'أستاذ المادة');
            finalMatches = assRows.filter((row: any) => String(row?.teacher_id || '') === String(matchedTeacher.id || ''));
          }
        }

        if (finalMatches.length > 0) {
          const cleanSlots = dedupeSlots(
            finalMatches.map((r: any) => ({
              grade: String(r?.class_name || r?.grade || ''),
              section: String(r?.section || 'أ'),
              subject: String(r?.subject_name || r?.subject || '')
            }))
          );
          if (cleanSlots.length > 0) {
            return {
              ok: true,
              teacherId: String(finalMatches[0]?.teacher_id || clean),
              teacherName: resolvedName || String(finalMatches[0]?.teacher_name || 'أستاذ المادة'),
              assignments: cleanSlots
            };
          }
        }
      }
    } catch {}
  }

  return {
    ok: false,
    error: 'كود الأستاذ غير صحيح أو لم تتم مزامنة أكواد المعلمين بعد. احصل على كودك من إدارة المدرسة (بوابة أكواد المعلمين وتفويض الشعب).'
  };
}
