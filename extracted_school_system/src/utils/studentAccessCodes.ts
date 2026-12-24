import { AppConfig, Student } from '../types';
import { getSupabase, getSupabaseKey, getSupabaseUrl } from './supabaseClient';
import {
  isUnknownFieldValue,
  standardizeGradeName,
  standardizeSectionName
} from './syncEngine';
import { readCloudSchoolConfig } from './syncService';

export interface StudentAccessCodeRecord {
  studentId: string;
  cloudRecordKey: string;
  code: string;
  fullName: string;
  grade: string;
  section: string;
  updatedAt: number;
}

const VAULT_PREFIX = 'diyala_student_code_vault_';
const REQUIRE_LOCK_PREFIX = 'diyala_require_student_personal_code_';

// Readable alphabet without confusing 0/O/1/I/L
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_DIGITS = '23456789';

export function resolveStudentCloudRecordKey(student: Student): string {
  const rawRec = String(student.recordNumber || '').trim();
  if (rawRec && !isUnknownFieldValue(rawRec)) return rawRec;
  const cleanId = String(student.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(-12);
  return cleanId ? `AUTO-${cleanId}` : `AUTO-${student.sequence || 1}`;
}

export function resolveStudentDisplayName(student: Student): string {
  return (
    [student.firstName, student.secondName, student.thirdName, student.fourthName, student.titleName]
      .filter(Boolean)
      .join(' ')
      .trim() ||
    String(student.fullName || '').trim() ||
    'طالب'
  );
}

export function generateReadableStudentCode(usedCodes: Set<string>): string {
  for (let attempt = 0; attempt < 500; attempt++) {
    let letters = '';
    let digits = '';
    for (let i = 0; i < 3; i++) {
      letters += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
      digits += CODE_DIGITS[Math.floor(Math.random() * CODE_DIGITS.length)];
    }
    const candidate = `${letters}-${digits}`;
    if (!usedCodes.has(candidate)) {
      usedCodes.add(candidate);
      return candidate;
    }
  }
  const fallback = `ST-${Date.now().toString().slice(-5)}`;
  usedCodes.add(fallback);
  return fallback;
}

export function getStudentCodeVault(schoolId: string): Record<string, StudentAccessCodeRecord> {
  if (typeof window === 'undefined' || !schoolId) return {};
  try {
    const raw = localStorage.getItem(`${VAULT_PREFIX}${schoolId.trim()}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveStudentCodeVault(
  schoolId: string,
  vault: Record<string, StudentAccessCodeRecord>
): void {
  if (typeof window === 'undefined' || !schoolId) return;
  try {
    localStorage.setItem(`${VAULT_PREFIX}${schoolId.trim()}`, JSON.stringify(vault));
  } catch (e) {
    console.error('saveStudentCodeVault error:', e);
  }
}

export function getRequireStudentPersonalCode(schoolId: string): boolean {
  if (typeof window === 'undefined' || !schoolId) return false;
  try {
    return localStorage.getItem(`${REQUIRE_LOCK_PREFIX}${schoolId.trim()}`) === 'true';
  } catch {
    return false;
  }
}

export function setRequireStudentPersonalCode(schoolId: string, required: boolean): void {
  if (typeof window === 'undefined' || !schoolId) return;
  try {
    localStorage.setItem(`${REQUIRE_LOCK_PREFIX}${schoolId.trim()}`, required ? 'true' : 'false');
  } catch {}
}

/**
 * Ensures every active student has a permanent unique access code stored in the vault.
 * Preserves existing codes even if a student's name, grade, or section changes.
 */
export function ensureStudentAccessCodes(
  schoolId: string,
  students: Student[]
): { vault: Record<string, StudentAccessCodeRecord>; newlyCreatedCount: number } {
  const existingVault = getStudentCodeVault(schoolId);
  const nextVault: Record<string, StudentAccessCodeRecord> = { ...existingVault };

  const usedCodes = new Set<string>();
  const byCloudKey = new Map<string, StudentAccessCodeRecord>();
  Object.values(existingVault).forEach(entry => {
    if (entry?.code) usedCodes.add(entry.code.toUpperCase().trim());
    if (entry?.cloudRecordKey) byCloudKey.set(entry.cloudRecordKey, entry);
  });

  let newlyCreatedCount = 0;
  const now = Date.now();

  students.forEach(std => {
    const cloudKey = resolveStudentCloudRecordKey(std);
    const fullName = resolveStudentDisplayName(std);
    const grade = standardizeGradeName(std.currentGrade || 'الأول المتوسط');
    const section = standardizeSectionName(std.section || 'أ');

    const prev = nextVault[std.id] || byCloudKey.get(cloudKey);
    if (prev && prev.code) {
      nextVault[std.id] = {
        ...prev,
        studentId: std.id,
        cloudRecordKey: cloudKey,
        fullName,
        grade,
        section,
        updatedAt: prev.updatedAt || now
      };
    } else {
      const code = generateReadableStudentCode(usedCodes);
      nextVault[std.id] = {
        studentId: std.id,
        cloudRecordKey: cloudKey,
        code,
        fullName,
        grade,
        section,
        updatedAt: now
      };
      newlyCreatedCount++;
    }
  });

  saveStudentCodeVault(schoolId, nextVault);
  return { vault: nextVault, newlyCreatedCount };
}

export function regenerateSingleStudentCode(
  schoolId: string,
  student: Student
): Record<string, StudentAccessCodeRecord> {
  const vault = getStudentCodeVault(schoolId);
  const usedCodes = new Set<string>();
  Object.values(vault).forEach(entry => {
    if (entry?.code) usedCodes.add(entry.code.toUpperCase().trim());
  });
  const newCode = generateReadableStudentCode(usedCodes);
  const nextVault: Record<string, StudentAccessCodeRecord> = {
    ...vault,
    [student.id]: {
      studentId: student.id,
      cloudRecordKey: resolveStudentCloudRecordKey(student),
      code: newCode,
      fullName: resolveStudentDisplayName(student),
      grade: standardizeGradeName(student.currentGrade || 'الأول المتوسط'),
      section: standardizeSectionName(student.section || 'أ'),
      updatedAt: Date.now()
    }
  };
  saveStudentCodeVault(schoolId, nextVault);
  return nextVault;
}

/**
 * Builds the scannable QR JSON payload for a single student.
 * Includes dynamic Supabase url + apiKey per AGENTS.md rule 3 so one scan pairs & activates everything!
 */
export function buildStudentPersonalQrPayload(
  config: AppConfig,
  student: Student,
  studentCode: string
): string {
  const schoolId = (config.schoolId || localStorage.getItem('diyala_school_id') || '').trim();
  const payload = {
    type: 'student_personal',
    role: 'student',
    schoolId,
    schoolName: (config.schoolName || localStorage.getItem('diyala_school_name') || 'المدرسة الذكية').trim(),
    studentPairingCode: (config.studentPairingCode || config.pairingCode || '').trim(),
    studentCode: studentCode.toUpperCase().trim(),
    studentName: resolveStudentDisplayName(student),
    recordNumber: resolveStudentCloudRecordKey(student),
    grade: standardizeGradeName(student.currentGrade || 'الأول المتوسط'),
    section: standardizeSectionName(student.section || 'أ'),
    url: getSupabaseUrl(),
    apiKey: getSupabaseKey()
  };
  return JSON.stringify(payload);
}

/**
 * Safely uploads student_access_codes and require_student_personal_code into schools.config JSONB
 * without overwriting any existing config keys (android_principal_changes, published_grade_stages, daily_roll_calls, etc.).
 */
export async function syncStudentAccessCodesToCloud(
  schoolId: string,
  students: Student[],
  vault: Record<string, StudentAccessCodeRecord>,
  requirePersonalCode: boolean
): Promise<{ success: boolean; message: string; syncedCount: number }> {
  try {
    const cleanSchoolId = (schoolId || '').trim();
    if (!cleanSchoolId || cleanSchoolId === 'school_01') {
      return {
        success: false,
        message: 'يرجى ربط المدرسة بالسحابة أولاً من الإعدادات قبل مزامنة أكواد الطلبة.',
        syncedCount: 0
      };
    }

    const client = getSupabase(cleanSchoolId);
    const existingCloudConfig = await readCloudSchoolConfig(client, cleanSchoolId);

    const activeStudents = students.filter(
      s => !s.status || ['مستمر', 'active', 'نشط', 'muted'].includes(String(s.status).trim())
    );

    const codeMap: Record<string, { rec: string; name: string; grade: string; section: string }> = {};
    activeStudents.forEach(std => {
      const entry = vault[std.id];
      if (!entry?.code) return;
      const cleanCode = entry.code.toUpperCase().trim();
      codeMap[cleanCode] = {
        rec: resolveStudentCloudRecordKey(std),
        name: resolveStudentDisplayName(std),
        grade: standardizeGradeName(std.currentGrade || 'الأول المتوسط'),
        section: standardizeSectionName(std.section || 'أ')
      };
    });

    const nextConfig = {
      ...existingCloudConfig,
      student_access_codes: codeMap,
      require_student_personal_code: Boolean(requirePersonalCode),
      student_access_codes_updated_at: new Date().toISOString()
    };

    const { error } = await client
      .from('schools')
      .update({ config: nextConfig })
      .eq('id', cleanSchoolId);

    if (error) {
      return {
        success: false,
        message: `تعذر رفع أكواد الطلبة للسحابة: ${error.message}`,
        syncedCount: 0
      };
    }

    setRequireStudentPersonalCode(cleanSchoolId, requirePersonalCode);
    return {
      success: true,
      message: `تمت مزامنة ${Object.keys(codeMap).length} كود طالب فريد مع السحابة بنجاح ☁️✓ (${requirePersonalCode ? 'قفل الدرجات والغيابات بالكود الشخصي مُفعّل 🔒' : 'الدخول الموحد مفتوح مع دعم التفعيل بالباركود الشخصي 🔓'})`,
      syncedCount: Object.keys(codeMap).length
    };
  } catch (e: any) {
    return {
      success: false,
      message: `خطأ أثناء المزامنة: ${e?.message || 'تأكد من اتصال الإنترنت'}`,
      syncedCount: 0
    };
  }
}
