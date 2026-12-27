import { ScheduleCell, StaffMember } from '../types';
import { isUnknownFieldValue } from './syncEngine';

/**
 * Normalizes Arabic text for deterministic identity matching without any sensitive PII.
 */
export function normalizeArabicIdentity(raw?: string | null): string {
  const clean = String(raw || '')
    .trim()
    .replace(/^(أ\.|ا\.|الاستاذ|الأستاذ|استاذ|أستاذ|الست|ست|د\.|دكتور|م\.)\s+/gi, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/ـ/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
  if (!clean || clean === 'لا يوجد' || clean === 'غير محدد') return '';
  return clean;
}

/**
 * Returns the canonical Arabic triplet name (الأول + الأب + الجد) cleanly without 'لا يوجد'.
 * If a neutral `disambiguationMark` (e.g. "2") is present for identical names, appends ` (2)` respectfully.
 */
export function getStaffTripletName(staff: Partial<StaffMember>): string {
  const parts = [staff.firstName, staff.secondName, staff.thirdName]
    .map((p) => String(p || '').trim())
    .filter((p) => p.length > 0 && !isUnknownFieldValue(p));
  let baseName = '';
  if (parts.length >= 2) {
    baseName = parts.join(' ');
  } else {
    const fromFull = String(staff.fullName || '')
      .trim()
      .split(/\s+/)
      .filter((t) => t.length > 0 && !isUnknownFieldValue(t));
    baseName = fromFull.length >= 3 ? fromFull.slice(0, 3).join(' ') : (fromFull.join(' ') || parts.join(' ').trim());
  }

  const mark = String(staff.disambiguationMark || '').trim();
  if (mark && !isUnknownFieldValue(mark) && baseName && !baseName.includes(`(${mark})`)) {
    return `${baseName} (${mark})`;
  }
  return baseName;
}

/**
 * Returns the raw base triplet name WITHOUT any `(2)` mark for duplicate detection.
 */
export function getStaffBaseTripletNorm(staff: Partial<StaffMember>): string {
  const raw = getStaffTripletName({ ...staff, disambiguationMark: '' }).replace(/\s*\(\d+\)\s*$/g, '').trim();
  return normalizeArabicIdentity(raw);
}

/**
 * Allocates the next neutral disambiguation mark ("2", "3", ...) when two distinct individuals share the same triplet name.
 */
export function allocateNextDisambiguationMark(
  existingList: StaffMember[],
  candidate: Partial<StaffMember>
): string {
  const candBase = getStaffBaseTripletNorm(candidate);
  if (!candBase) return '2';
  let maxMark = 1;
  existingList.forEach((s) => {
    if (getStaffBaseTripletNorm(s) === candBase) {
      const m = parseInt(String(s.disambiguationMark || '').replace(/\D/g, ''), 10);
      if (!Number.isNaN(m) && m > maxMark) {
        maxMark = m;
      } else {
        maxMark = Math.max(maxMark, 1);
      }
    }
  });
  return String(maxMark + 1);
}

/**
 * Deterministic non-PII deduplication key: Triplet Name + Specialization (disambiguated by Mother Name if present).
 */
export function buildStaffCanonicalKey(staff: Partial<StaffMember>): string {
  const triplet = normalizeArabicIdentity(getStaffTripletName(staff));
  const spec = normalizeArabicIdentity(staff.specialization || staff.actualSubjectTaught || 'عام');
  return `${triplet}|${spec}`;
}

/**
 * Checks if a candidate staff member duplicates an existing staff entry (same triplet name + specialization,
 * unless disambiguated with a distinct neutral `disambiguationMark` like "(2)").
 * Never uses visible mother names for disambiguation.
 */
export function findDuplicateStaffMember(
  existingList: StaffMember[],
  candidate: Partial<StaffMember>,
  excludeId?: string
): StaffMember | null {
  const candBase = getStaffBaseTripletNorm(candidate);
  if (!candBase) return null;
  const candSpec = normalizeArabicIdentity(candidate.specialization || candidate.actualSubjectTaught || '');
  const candMark = String(candidate.disambiguationMark || '').trim();

  for (const existing of existingList) {
    if (excludeId && existing.id === excludeId) continue;
    const exBase = getStaffBaseTripletNorm(existing);
    if (!exBase) continue;

    const sameTriplet = exBase === candBase;
    const exSpec = normalizeArabicIdentity(existing.specialization || existing.actualSubjectTaught || '');
    const sameSpec = !candSpec || !exSpec || candSpec === exSpec || candSpec === 'عام' || exSpec === 'عام';

    if (sameTriplet && sameSpec) {
      const exMark = String(existing.disambiguationMark || '').trim();
      // If a distinct neutral disambiguation mark is explicitly assigned (e.g. "2"), treat as a distinct teacher
      if (candMark && candMark !== exMark) {
        continue;
      }
      return existing;
    }
  }
  return null;
}

/**
 * Generates the next unique sequential readable staff code (STF-001, STF-002, ...).
 */
export function allocateNextStaffCode(existingList: StaffMember[]): string {
  let maxNum = 0;
  existingList.forEach((s) => {
    const m = String(s.staffCode || '').trim().toUpperCase().match(/^STF-(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  return `STF-${String(maxNum + 1).padStart(3, '0')}`;
}

/**
 * Deduplicates staff list cleanly (by staffCode OR canonical triplet+spec key)
 * and ensures every staff member has a permanent unique readable `staffCode` (STF-001, STF-002, ...).
 */
export function ensureStaffIdentityCodes(list: StaffMember[]): {
  normalized: StaffMember[];
  changed: boolean;
  mergedDuplicatesCount: number;
} {
  let changed = false;
  let mergedDuplicatesCount = 0;

  const deduped: StaffMember[] = [];
  const usedCodes = new Set<string>();

  // Pass 1: Collect valid existing STF-XXX codes
  list.forEach((item) => {
    const code = String(item.staffCode || '').trim().toUpperCase();
    if (/^STF-\d{3,}$/.test(code)) {
      usedCodes.add(code);
    }
  });

  // Pass 2: Deduplicate by staffCode or (triplet name + specialization)
  for (const item of list) {
    const rawCode = String(item.staffCode || '').trim().toUpperCase();
    const byCode = /^STF-\d{3,}$/.test(rawCode)
      ? deduped.find((d) => String(d.staffCode || '').toUpperCase() === rawCode)
      : undefined;
    const byIdentity = byCode ? undefined : findDuplicateStaffMember(deduped, item);
    const existing = byCode || byIdentity;

    if (existing) {
      mergedDuplicatesCount++;
      changed = true;
      // Preserve whichever record has richer real data (quota / mother name / direct year)
      if ((existing.teachingQuota || 0) === 0 && (item.teachingQuota || 0) > 0) {
        existing.teachingQuota = item.teachingQuota;
      }
      if (isUnknownFieldValue(existing.motherName) && !isUnknownFieldValue(item.motherName)) {
        existing.motherName = item.motherName;
      }
      if (isUnknownFieldValue(existing.schoolDirectYear) && !isUnknownFieldValue(item.schoolDirectYear)) {
        existing.schoolDirectYear = item.schoolDirectYear;
      }
      continue;
    }

    deduped.push({ ...item });
  }

  // Pass 3: Assign permanent sequential STF-001..N code to any member missing a valid unique code
  let maxNum = 0;
  usedCodes.forEach((c) => {
    const n = parseInt(c.replace('STF-', ''), 10);
    if (!Number.isNaN(n) && n > maxNum) maxNum = n;
  });

  const assignedInResult = new Set<string>();
  const normalized = deduped.map((member) => {
    let code = String(member.staffCode || '').trim().toUpperCase();
    if (!/^STF-\d{3,}$/.test(code) || assignedInResult.has(code)) {
      maxNum += 1;
      code = `STF-${String(maxNum).padStart(3, '0')}`;
      changed = true;
    }
    assignedInResult.add(code);

    const triplet = getStaffTripletName(member);
    const desiredFullName =
      member.fullName && member.fullName.trim().length >= triplet.length
        ? member.fullName.trim()
        : triplet;

    if (member.staffCode !== code || member.fullName !== desiredFullName) {
      changed = true;
    }

    return {
      ...member,
      staffCode: code,
      fullName: desiredFullName
    };
  });

  return { normalized, changed, mergedDuplicatesCount };
}

/**
 * Matches a schedule cell to a staff member using exact `teacherCode === staff.staffCode` FIRST,
 * then falling back to triplet-name matching for legacy schedule cells.
 */
export function matchCellToStaffByIdentity(staff: StaffMember, cell?: ScheduleCell | null): boolean {
  if (!cell || cell.isOff) return false;

  const cellCode = String(cell.teacherCode || '').trim().toUpperCase();
  const staffCode = String(staff.staffCode || '').trim().toUpperCase();
  if (cellCode && staffCode && cellCode === staffCode) {
    return true;
  }

  const cellName = normalizeArabicIdentity(cell.teacherName);
  if (!cellName || cellName.includes('شاغر') || cellName.includes('بلا استاذ')) return false;

  const tripletNorm = normalizeArabicIdentity(getStaffTripletName(staff));
  const fullNorm = normalizeArabicIdentity(staff.fullName);

  if (tripletNorm && cellName === tripletNorm) return true;
  if (fullNorm && cellName === fullNorm) return true;

  const cellTokens = cellName.split(' ').filter(Boolean);
  const staffTokens = (tripletNorm || fullNorm).split(' ').filter(Boolean);
  if (cellTokens.length >= 2 && staffTokens.length >= 2) {
    if (cellTokens[0] === staffTokens[0] && cellTokens[1] === staffTokens[1]) {
      if (cellTokens.length === 2 || staffTokens.length === 2) return true;
      if (cellTokens[2] === staffTokens[2]) return true;
    }
  }
  return false;
}
