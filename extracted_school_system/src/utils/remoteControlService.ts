import { getSupabase } from './supabaseClient';
import { getLocalLicense } from './licenseService';

export interface RemoteAccessStatus {
  blocked: boolean;
  scope: 'active' | 'global_emergency' | 'license_revoked' | 'school_suspended' | 'cloud_paused';
  reason: string;
  cloudPaused: boolean;
  noticeType: 'none' | 'warning' | 'cloud_paused';
  cloudNotice: string;
  daysRemaining: number | null;
  renewalUrl: string;
  checkedAt: number;
}

const REMOTE_STATUS_CACHE_KEY = 'the_principal_remote_status_cache_v2';

export function getCachedRemoteBlockStatus(): RemoteAccessStatus | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(REMOTE_STATUS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RemoteAccessStatus;
    if (parsed && (parsed.blocked === true || parsed.cloudPaused === true || parsed.noticeType === 'warning')) {
      return parsed;
    }
  } catch {}
  return null;
}

export function isCloudSyncPausedBySubscription(): boolean {
  const cached = getCachedRemoteBlockStatus();
  return Boolean(cached && (cached.cloudPaused || cached.blocked));
}

function saveRemoteStatusCache(status: RemoteAccessStatus): void {
  if (typeof window === 'undefined') return;
  try {
    if (status.blocked || status.cloudPaused || status.noticeType === 'warning') {
      localStorage.setItem(REMOTE_STATUS_CACHE_KEY, JSON.stringify(status));
    } else {
      localStorage.removeItem(REMOTE_STATUS_CACHE_KEY);
    }
  } catch {}
}

/**
 * Checks Supabase remote status:
 * - `blocked = true`: ONLY for Global Emergency or Revoked License (hard lock).
 * - `cloudPaused = true`: Pauses ONLY Cloud Sync while Desktop keeps working 100% locally + dismissible notice on every launch!
 * - `noticeType = 'warning'`: Pre-expiry or custom Admin notice (Cloud Sync continues working).
 */
export async function checkRemoteAccessStatus(schoolId?: string): Promise<RemoteAccessStatus> {
  const cleanSchoolId = (schoolId || localStorage.getItem('diyala_school_id') || '').trim();
  const localLic = getLocalLicense();
  const cleanLicense = (localLic?.license_key || '').trim().toUpperCase();

  try {
    const client = getSupabase(cleanSchoolId || undefined);
    const { data, error } = await client.rpc('check_app_access_status', {
      p_school_id: cleanSchoolId,
      p_license_key: cleanLicense
    });

    if (!error && data && typeof data === 'object') {
      const result: RemoteAccessStatus = {
        blocked: data.blocked === true,
        scope: (data.scope as RemoteAccessStatus['scope']) || 'active',
        reason: String(data.reason || ''),
        cloudPaused: data.cloud_paused === true,
        noticeType: (data.notice_type as RemoteAccessStatus['noticeType']) || 'none',
        cloudNotice: String(data.cloud_notice || data.reason || ''),
        daysRemaining: typeof data.days_remaining === 'number' ? data.days_remaining : null,
        renewalUrl: String(data.renewal_url || '').trim(),
        checkedAt: Date.now()
      };
      saveRemoteStatusCache(result);
      return result;
    }

    // Fallback if RPC isn't updated yet: check app_remote_control directly
    const { data: cfgRows } = await client
      .from('app_remote_control')
      .select('control_key,control_value')
      .in('control_key', ['emergency_kill_switch', 'emergency_kill_message', 'renewal_url']);

    if (Array.isArray(cfgRows) && cfgRows.length > 0) {
      const killRow = cfgRows.find((r: any) => r.control_key === 'emergency_kill_switch');
      const msgRow = cfgRows.find((r: any) => r.control_key === 'emergency_kill_message');
      const renewRow = cfgRows.find((r: any) => r.control_key === 'renewal_url');
      const killActive = ['true', '1', 'yes', 'on'].includes(String(killRow?.control_value || '').trim().toLowerCase());
      if (killActive) {
        const blockedStatus: RemoteAccessStatus = {
          blocked: true,
          scope: 'global_emergency',
          reason: String(msgRow?.control_value || 'تم إيقاف التطبيق مؤقتاً لأمر طارئ. يرجى التواصل مع المطوّر.'),
          cloudPaused: true,
          noticeType: 'cloud_paused',
          cloudNotice: String(msgRow?.control_value || ''),
          daysRemaining: null,
          renewalUrl: String(renewRow?.control_value || '').trim(),
          checkedAt: Date.now()
        };
        saveRemoteStatusCache(blockedStatus);
        return blockedStatus;
      }
    }
  } catch {
    const cached = getCachedRemoteBlockStatus();
    if (cached) return cached;
  }

  return {
    blocked: false,
    scope: 'active',
    reason: '',
    cloudPaused: false,
    noticeType: 'none',
    cloudNotice: '',
    daysRemaining: null,
    renewalUrl: '',
    checkedAt: Date.now()
  };
}
