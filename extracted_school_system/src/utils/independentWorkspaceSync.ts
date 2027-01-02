import { getSupabase } from './supabaseClient';
import { isValidUnifiedLicenseKey } from './licenseService';

export interface IndependentSyncResponse {
  ok: boolean;
  role?: 'teacher' | 'student';
  workspaceKey?: string;
  displayName?: string;
  payload?: any;
  updatedAt?: string;
  message?: string;
  error?: string;
}

export function isValidIndependentTeacherKey(key: string): boolean {
  const clean = (key || '').trim().toUpperCase();
  return clean.startsWith('TCH-IND-') && isValidUnifiedLicenseKey(clean);
}

export function isValidIndependentStudentKey(key: string): boolean {
  const clean = (key || '').trim().toUpperCase();
  return clean.startsWith('STD-IND-') && isValidUnifiedLicenseKey(clean);
}

export function isValidIndependentSchoolKey(key: string): boolean {
  const clean = (key || '').trim().toUpperCase();
  return clean.startsWith('BOSS-IND-') && isValidUnifiedLicenseKey(clean);
}

/**
 * Syncs an Independent Teacher (`TCH-IND-...`) or Independent Student (`STD-IND-...`)
 * personal workspace with Supabase via the cryptographically verified RPC `sync_independent_workspace`.
 */
export async function syncIndependentWorkspace(
  licenseKey: string,
  action: 'pull' | 'push' = 'pull',
  displayName = '',
  payload: any = null
): Promise<IndependentSyncResponse> {
  const cleanKey = (licenseKey || '').trim().toUpperCase();
  if (!isValidIndependentTeacherKey(cleanKey) && !isValidIndependentStudentKey(cleanKey)) {
    return {
      ok: false,
      error: 'الكود غير صالح. يلزم كود أستاذ مستقل (TCH-IND-...) أو طالب مستقل (STD-IND-...).'
    };
  }

  try {
    const client = getSupabase();
    const { data, error } = await client.rpc('sync_independent_workspace', {
      p_license_key: cleanKey,
      p_action: action,
      p_display_name: displayName,
      p_payload: action === 'push' ? payload : null
    });

    if (error) {
      return {
        ok: false,
        error: error.message.includes('sync_independent_workspace')
          ? 'دالة المزامنة السحابية للمستقلين غير مفعّلة في Supabase بعد. يرجى تشغيل ملف supabase_independent_and_org_assign.sql في SQL Editor.'
          : `تعذر الاتصال بالسحابة: ${error.message}`
      };
    }

    if (!data || data.ok !== true) {
      return {
        ok: false,
        error: data?.error || 'تعذر التحقق من الكود السحابي.'
      };
    }

    return {
      ok: true,
      role: data.role === 'teacher' ? 'teacher' : 'student',
      workspaceKey: data.workspace_key || cleanKey,
      displayName: data.display_name || displayName,
      payload: data.payload || {},
      updatedAt: data.updated_at || new Date().toISOString(),
      message: data.message || 'تمت المزامنة السحابية بنجاح ✓'
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'تعذر الاتصال بالسحابة حالياً — بياناتك محفوظة محلياً.'
    };
  }
}
