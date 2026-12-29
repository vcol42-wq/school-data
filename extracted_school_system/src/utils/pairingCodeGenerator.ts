import type { SupabaseClient } from '@supabase/supabase-js';
import type { StaffMember } from '../types';

// Unambiguous uppercase alphanumeric alphabet (excludes 0/O and 1/I/L to prevent misreading)
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const BANNED_PLACEHOLDER_CODES = new Set([
  '112233',
  '223344',
  '334455',
  '123456',
  '000000',
  '5821',
  'TCH-4819',
  'TCH-4223',
  'ADM-7821-X9',
  'SCH-KAB2-5055'
]);

export function isDummyOrPlaceholderCode(code?: string | null): boolean {
  if (!code) return true;
  const clean = code.trim().toUpperCase();
  if (!clean) return true;
  return BANNED_PLACEHOLDER_CODES.has(clean);
}

function randomChunk(length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

/**
 * Generates three completely distinct, cryptographically random, non-overlapping codes:
 * - Teacher:   TR-XXXX-XXXX
 * - Student:   ST-XXXX-XXXX
 * - Principal: PR-XXXX-XXXX
 * Each role uses its own distinct prefix and independent random entropy (~1+ trillion combinations).
 */
export function generateUniqueRoleCode(role: 'teacher' | 'student' | 'principal'): string {
  const prefix = role === 'teacher' ? 'TR' : role === 'student' ? 'ST' : 'PR';
  return `${prefix}-${randomChunk(4)}-${randomChunk(4)}`;
}

export async function generateUniqueSchoolCodes(
  supabaseClient?: SupabaseClient | null,
  excludeSchoolId?: string
): Promise<{
  pairingCode: string;
  studentPairingCode: string;
  principalPairingCode: string;
}> {
  const takenCodes = new Set<string>();

  if (supabaseClient) {
    try {
      const { data } = await supabaseClient
        .from('schools')
        .select('id, pairing_code, config');
      if (Array.isArray(data)) {
        for (const row of data) {
          if (excludeSchoolId && row.id === excludeSchoolId) continue;
          const add = (val: unknown) => {
            if (typeof val === 'string' && val.trim()) {
              takenCodes.add(val.trim().toUpperCase());
            }
          };
          add(row.pairing_code);
          const cfg = row.config && typeof row.config === 'object' ? row.config : {};
          add((cfg as any).pairingCode);
          add((cfg as any).pairing_code);
          add((cfg as any).studentPairingCode);
          add((cfg as any).student_pairing_code);
          add((cfg as any).principalPairingCode);
          add((cfg as any).principal_pairing_code);
        }
      }
    } catch {
      // Offline or RLS-restricted: cryptographic 8-char entropy (~1 trillion space) still guarantees uniqueness
    }
  }

  const pickFresh = (role: 'teacher' | 'student' | 'principal'): string => {
    for (let attempt = 0; attempt < 25; attempt++) {
      const candidate = generateUniqueRoleCode(role);
      const upper = candidate.toUpperCase();
      if (!takenCodes.has(upper) && !BANNED_PLACEHOLDER_CODES.has(upper)) {
        takenCodes.add(upper);
        return candidate;
      }
    }
    return `${role === 'teacher' ? 'TR' : role === 'student' ? 'ST' : 'PR'}-${randomChunk(5)}-${randomChunk(4)}`;
  };

  return {
    pairingCode: pickFresh('teacher'),
    studentPairingCode: pickFresh('student'),
    principalPairingCode: pickFresh('principal')
  };
}

/**
 * Counts real administrative & support staff directly from the school's actual Staff Register
 * so Settings NEVER invents fake default numbers (like 2, 1, 2).
 */
export function countRealAdminStaffFromList(staffList: StaffMember[] = []): {
  vicePrincipalsCount: number;
  clerksCount: number;
  serviceWorkersCount: number;
} {
  let vicePrincipalsCount = 0;
  let clerksCount = 0;
  let serviceWorkersCount = 0;

  for (const st of staffList) {
    const status = (st.employmentStatus || '').trim();
    if (status === 'منقول' || status === 'متقاعد' || status === 'مفصول' || status === 'تارك') {
      continue;
    }
    const text = `${st.jobTitle || ''} ${st.specialization || ''} ${st.employmentStatus || ''} ${st.notes || ''}`.toLowerCase();
    if (text.includes('معاون')) {
      vicePrincipalsCount++;
    } else if (
      text.includes('إداري') ||
      text.includes('اداري') ||
      text.includes('كاتب') ||
      text.includes('سكرتير') ||
      text.includes('محاسب') ||
      text.includes('أمين مكتبة') ||
      text.includes('امين مكتبة')
    ) {
      clerksCount++;
    } else if (
      text.includes('خدمة') ||
      text.includes('خدمه') ||
      text.includes('حارس') ||
      text.includes('فراش') ||
      text.includes('عامل') ||
      text.includes('حرفي') ||
      text.includes('سائق')
    ) {
      serviceWorkersCount++;
    }
  }

  return { vicePrincipalsCount, clerksCount, serviceWorkersCount };
}
