import { Student } from '../types';

const STUDENT_CODE_REGEX = /^STU-(\d{3,})$/i;

export function formatStudentCode(num: number): string {
  return `STU-${String(Math.max(1, Math.floor(num))).padStart(3, '0')}`;
}

export function extractStudentCodeNumber(code?: string): number | null {
  const m = String(code || '').trim().toUpperCase().match(STUDENT_CODE_REGEX);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isNaN(n) ? null : n;
}

export function getNextStudentCode(existingStudents: Student[]): string {
  let maxNum = 0;
  for (const s of existingStudents) {
    const n = extractStudentCodeNumber(s.studentCode);
    if (n && n > maxNum) maxNum = n;
  }
  return formatStudentCode(maxNum + 1);
}

/**
 * Ensures every student in the school register has a permanent, unique, non-repeating
 * identity code (`STU-001`, `STU-002`, ...) attached to their profile, attendance, and grades.
 */
export function ensureStudentCodes(list: Student[]): { updated: Student[]; changed: boolean } {
  const used = new Set<string>();
  let maxNum = 0;

  for (const s of list) {
    const n = extractStudentCodeNumber(s.studentCode);
    if (n && n > maxNum) maxNum = n;
  }

  let changed = false;
  const updated = list.map((s) => {
    const clean = String(s.studentCode || '').trim().toUpperCase();
    const isValid = STUDENT_CODE_REGEX.test(clean);
    if (isValid && !used.has(clean)) {
      used.add(clean);
      if (s.studentCode !== clean) {
        changed = true;
        return { ...s, studentCode: clean };
      }
      return s;
    }

    maxNum += 1;
    let candidate = formatStudentCode(maxNum);
    while (used.has(candidate)) {
      maxNum += 1;
      candidate = formatStudentCode(maxNum);
    }
    used.add(candidate);
    changed = true;
    return { ...s, studentCode: candidate };
  });

  return { updated, changed };
}
