/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  ActiveView, 
  AppTheme, 
  AppFont, 
  AppConfig, 
  DayScheduleMap, 
  Student, 
  StaffMember, 
  OfficialDocument,
  SupervisorPortalMode 
} from './types';

import { 
  defaultAppConfig, 
  defaultDayScheduleMap, 
  defaultStudents, 
  defaultStaff, 
  defaultDocuments 
} from './data/initialData';

import { TopHeader } from './components/TopHeader';
import { MainLauncher } from './components/MainLauncher';
import { ScheduleView } from './components/ScheduleView';
import { StudentRegisterView } from './components/StudentRegisterView';
import { StudentGradesView } from './components/StudentGradesView';
import { StudentAttendanceView } from './components/StudentAttendanceView';
import { FormerStudentsView } from './components/FormerStudentsView';
import { StaffRegisterView } from './components/StaffRegisterView';
import { StatisticsView } from './components/StatisticsView';
import { PrintingCenterView } from './components/PrintingCenterView';
import { ThemesView } from './components/ThemesView';
import { FontsView } from './components/FontsView';
import { AlarmTimerView } from './components/AlarmTimerView';
import { SettingsView } from './components/SettingsView';
import { DesktopGuideView } from './components/DesktopGuideView';
import { SmartScheduleGeneratorView } from './components/SmartScheduleGeneratorView';
import { TeacherPortalView } from './components/TeacherPortalView';
import { VoiceAssistantModal } from './components/VoiceAssistantModal';
import { SplashModal } from './components/SplashModal';
import { ScreensaverModal } from './components/ScreensaverModal';
import { OnboardingModal } from './components/OnboardingModal';
import { ApprovalDashboard } from './components/ApprovalDashboard';
import { SyncCenterView } from './components/SyncCenterView';
import { ManagementTipsView } from './components/ManagementTipsView';
import { CloudScheduleView } from './components/CloudScheduleView';
import { DirectoratePortalView } from './components/DirectoratePortalView';
import { MobilePrincipalDashboard } from './components/MobilePrincipalDashboard';
import { TeacherAuthorityHub } from './components/TeacherAuthorityHub';
import { StudentAccessCodesHub } from './components/StudentAccessCodesHub';
import { DesktopRoleGatewayModal } from './components/DesktopRoleGatewayModal';
import { DesktopTeacherView } from './components/DesktopTeacherView';
import { DesktopStudentView } from './components/DesktopStudentView';
import { SimpleCloudDirectorateView } from './components/SimpleCloudDirectorateView';
import { DeveloperDisclaimerGate, hasAcceptedDevDisclaimer } from './components/DeveloperDisclaimerGate';
import { RemoteSuspensionScreen } from './components/RemoteSuspensionScreen';
import { CloudSubscriptionNoticeModal } from './components/CloudSubscriptionNoticeModal';
import {
  RemoteAccessStatus,
  checkRemoteAccessStatus,
  getCachedRemoteBlockStatus
} from './utils/remoteControlService';
import { LicenseModal } from './components/LicenseModal';
import { Sparkles, Eye, ShieldCheck, LogOut } from 'lucide-react';
import {
  DesktopRoleSession,
  loadDesktopRoleSession,
  saveDesktopRoleSession,
  clearDesktopRoleSession
} from './utils/desktopRoleSession';
import { exportSchoolData, importGradesAndAttendance, purgeSchoolDataFromCloud, syncAndMergeAndroidPrincipalChanges } from './utils/syncService';
import { getSupabase } from './utils/supabaseClient';
import { sanitizeStudents } from './utils/syncEngine';
import { ensureStudentCodes } from './utils/studentIdentity';
import { isDesktopActivated } from './utils/licenseService';
import { syncIndependentWorkspace } from './utils/independentWorkspaceSync';


export default function App() {
  // Activation State (Enforces commercial desktop license key)
  const [isActivated, setIsActivated] = useState<boolean>(() => isDesktopActivated());

  // Auto-Sync Toggle State (Allows toggling automatic cloud updates on/off)
  const [isAutoSyncEnabled, setIsAutoSyncEnabled] = useState<boolean>(() => {
    return localStorage.getItem('diyala_auto_sync_enabled') !== 'false';
  });

  const handleToggleAutoSync = () => {
    const next = !isAutoSyncEnabled;
    setIsAutoSyncEnabled(next);
    localStorage.setItem('diyala_auto_sync_enabled', next ? 'true' : 'false');
    setConfig(prev => ({ ...prev, isAutoSyncEnabled: next }));
  };

  // Navigation & Theme
  const [activeView, setActiveView] = useState<ActiveView>(() => {
    try {
      const hash = window.location.hash.replace('#', '') as ActiveView;
      if (hash && ['launcher', 'students', 'student_grades', 'attendance', 'schedule', 'smart_schedule', 'staff', 'stats', 'print', 'settings', 'sync_center', 'teacher_authority', 'student_codes'].includes(hash)) {
        return hash;
      }
    } catch {}
    return 'launcher';
  });
  const [theme, setTheme] = useState<AppTheme>(() => {
    const savedTheme = localStorage.getItem('diyala_school_theme');
    const supportedThemes: AppTheme[] = ['cream', 'burgundy', 'sky', 'emerald', 'night', 'moon'];
    return supportedThemes.includes(savedTheme as AppTheme) ? savedTheme as AppTheme : 'cream';
  });
  const [font, setFont] = useState<AppFont>(() => {
    return (localStorage.getItem('diyala_school_font') as AppFont) || 'tajawal';
  });
  const [supervisorPortalMode, setSupervisorPortalMode] = useState<SupervisorPortalMode>('secondary');

  // Data Persistence with Safety Checks
  const [config, setConfig] = useState<AppConfig>(() => {
    try {
      const saved = localStorage.getItem('diyala_school_config');
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...defaultAppConfig, ...parsed };
      }
      return defaultAppConfig;
    } catch (e) {
      console.error('Failed to parse config:', e);
      return defaultAppConfig;
    }
  });

  const [scheduleMap, setScheduleMap] = useState<DayScheduleMap>(() => {
    try {
      const saved = localStorage.getItem('diyala_school_schedule');
      return (saved && saved !== 'undefined') ? JSON.parse(saved) : { 'الأحد': [], 'الإثنين': [], 'الثلاثاء': [], 'الأربعاء': [], 'الخميس': [] };
    } catch (e) {
      return { 'الأحد': [], 'الإثنين': [], 'الثلاثاء': [], 'الأربعاء': [], 'الخميس': [] };
    }
  });

  const [students, setStudents] = useState<Student[]>(() => {
    try {
      const saved = localStorage.getItem('diyala_school_students');
      if (saved && saved !== 'undefined') {
        const list = JSON.parse(saved);
        if (Array.isArray(list)) {
          const { sanitized, hasRepairs } = sanitizeStudents(list);
          const { updated: withCodes, changed: codesAdded } = ensureStudentCodes(sanitized);
          if (hasRepairs || codesAdded) {
            localStorage.setItem('diyala_school_students', JSON.stringify(withCodes));
          }
          return withCodes;
        }
      }
      return defaultStudents;
    } catch (e) {
      return defaultStudents;
    }
  });

  const [staffList, setStaffList] = useState<StaffMember[]>(() => {
    try {
      const saved = localStorage.getItem('diyala_school_staff');
      if (saved && saved !== 'undefined') {
        const list = JSON.parse(saved);
        if (Array.isArray(list)) {
          return list;
        }
      }
      return defaultStaff;
    } catch (e) {
      return defaultStaff;
    }
  });

  const [documents, setDocuments] = useState<OfficialDocument[]>(() => {
    try {
      const saved = localStorage.getItem('diyala_school_documents');
      return (saved && saved !== 'undefined') ? JSON.parse(saved) : defaultDocuments;
    } catch (e) {
      return defaultDocuments;
    }
  });

  // Modal Overlays
  const [showSplash, setShowSplash] = useState(false);
  const [showScreensaver, setShowScreensaver] = useState(false);
  const [showVoiceModal, setShowVoiceModal] = useState(false);

  // Keep students state in sync whenever updated by any view or sync service
  useEffect(() => {
    const handleDataUpdate = () => {
      try {
        const saved = localStorage.getItem('diyala_school_students');
        if (saved && saved !== 'undefined') {
          const list = JSON.parse(saved);
          if (Array.isArray(list)) {
            const { sanitized, hasRepairs } = sanitizeStudents(list);
            if (hasRepairs) {
              localStorage.setItem('diyala_school_students', JSON.stringify(sanitized));
            }
            setStudents(sanitized);
          }
        }
      } catch (e) {
        console.error('Failed to sync students from storage event:', e);
      }
    };
    window.addEventListener('school_data_updated', handleDataUpdate);
    window.addEventListener('storage', handleDataUpdate);
    return () => {
      window.removeEventListener('school_data_updated', handleDataUpdate);
      window.removeEventListener('storage', handleDataUpdate);
    };
  }, []);

  // Sync active school identity to localStorage whenever config is valid
  useEffect(() => {
    if (!config.schoolId || !config.schoolName || config.schoolName === 'مدرستي النموذجية') return;

    localStorage.setItem('diyala_school_id', config.schoolId);
    if (config.pairingCode) localStorage.setItem('diyala_pairing_code', config.pairingCode);
    if (config.studentPairingCode) localStorage.setItem('diyala_student_pairing_code', config.studentPairingCode);
    if (config.principalPairingCode) localStorage.setItem('diyala_principal_pairing_code', config.principalPairingCode);
    if (config.schoolName) localStorage.setItem('diyala_school_name', config.schoolName);
    if (config.adminEmail) localStorage.setItem('diyala_admin_email', config.adminEmail);
  }, [config.schoolName, config.schoolId, config.pairingCode, config.studentPairingCode, config.principalPairingCode, config.adminEmail]);

  // Silent Android Principal Merge coordination refs & subtle toast
  const hasInitialAndroidMergeCompletedRef = useRef<boolean>(false);
  const suppressNextAutoExportRef = useRef<boolean>(false);
  const isAndroidMergeInFlightRef = useRef<boolean>(false);
  const [principalMergeNotice, setPrincipalMergeNotice] = useState<string | null>(null);

  // Mandatory Development & Privacy Disclaimer Gate (blocks app opening until accepted once per device)
  const [disclaimerAccepted, setDisclaimerAccepted] = useState<boolean>(() => hasAcceptedDevDisclaimer());

  // Remote Emergency Kill-Switch & Cloud-Only Subscription Notice Guard
  const [remoteAccessStatus, setRemoteAccessStatus] = useState<RemoteAccessStatus | null>(() =>
    getCachedRemoteBlockStatus()
  );
  // Dismissible per launch (re-appears on every app open when cloud is paused or warning is active!)
  const [cloudNoticeDismissed, setCloudNoticeDismissed] = useState<boolean>(false);

  const runRemoteAccessCheck = async () => {
    const res = await checkRemoteAccessStatus(config.schoolId);
    setRemoteAccessStatus(res);
    if (!res.cloudPaused && res.noticeType === 'none') {
      setCloudNoticeDismissed(false);
    }
  };

  useEffect(() => {
    runRemoteAccessCheck();
    const interval = setInterval(runRemoteAccessCheck, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [config.schoolId]);

  // Four-Role Isolated Desktop Session (Admin / Directorate Staffing / School Supervisor Read-Only / Teacher Isolated)
  const [roleSession, setRoleSession] = useState<DesktopRoleSession | null>(() => {
    try {
      const savedCfg = localStorage.getItem('diyala_school_config');
      const sid = savedCfg ? JSON.parse(savedCfg)?.schoolId : localStorage.getItem('diyala_school_id');
      return loadDesktopRoleSession(sid || 'directorate_global');
    } catch {
      return null;
    }
  });

  const isDirectorateIsolated = roleSession?.role === 'directorate';
  const isSupervisorReadOnly = roleSession?.role === 'supervisor';
  const isTeacherIsolated = roleSession?.role === 'teacher';

  const handleRoleAuthenticated = (nextSession: DesktopRoleSession) => {
    const sid = (config.schoolId || localStorage.getItem('diyala_school_id') || 'directorate_global').trim();
    saveDesktopRoleSession(sid, nextSession);
    setRoleSession(nextSession);
    if (nextSession.role === 'directorate' && nextSession.directoratePool) {
      setSupervisorPortalMode(nextSession.directoratePool);
    } else if (nextSession.role === 'supervisor' || nextSession.role === 'admin') {
      setActiveView('launcher');
    }
  };

  const handleSwitchDesktopRole = () => {
    const sid = (config.schoolId || localStorage.getItem('diyala_school_id') || 'directorate_global').trim();
    clearDesktopRoleSession(sid);
    clearDesktopRoleSession('directorate_global');
    setRoleSession(null);
    setActiveView('launcher');
  };

  const notifySupervisorReadOnly = () => {
    setPrincipalMergeNotice('👁️ وضع المشرف التربوي للمشاهدة والتصفح والطباعة فقط — التعديل غير متاح.');
    setTimeout(() => setPrincipalMergeNotice(null), 4000);
  };

  const safeSetStudents: React.Dispatch<React.SetStateAction<Student[]>> = isSupervisorReadOnly
    ? (() => { notifySupervisorReadOnly(); }) as any
    : setStudents;
  const safeSetStaffList: React.Dispatch<React.SetStateAction<StaffMember[]>> = isSupervisorReadOnly
    ? (() => { notifySupervisorReadOnly(); }) as any
    : setStaffList;
  const safeSetScheduleMap: React.Dispatch<React.SetStateAction<DayScheduleMap>> = isSupervisorReadOnly
    ? (() => { notifySupervisorReadOnly(); }) as any
    : setScheduleMap;
  const safeSetConfig: React.Dispatch<React.SetStateAction<AppConfig>> = isSupervisorReadOnly
    ? (() => { notifySupervisorReadOnly(); }) as any
    : setConfig;
  const safeSetDocuments: React.Dispatch<React.SetStateAction<OfficialDocument[]>> = isSupervisorReadOnly
    ? (() => { notifySupervisorReadOnly(); }) as any
    : setDocuments;

  const SUPERVISOR_BLOCKED_VIEWS: ActiveView[] = [
    'settings',
    'sync_center',
    'smart_schedule',
    'teacher_authority',
    'student_codes',
    'directorate_portal'
  ];

  const safeSetActiveView = (nextView: ActiveView) => {
    if (isSupervisorReadOnly && SUPERVISOR_BLOCKED_VIEWS.includes(nextView)) {
      notifySupervisorReadOnly();
      return;
    }
    setActiveView(nextView);
  };

  // Automatic Background Cloud Sync for School, Students, Staff, and Classes (ADMIN ROLE ONLY!)
  useEffect(() => {
    if (!isAutoSyncEnabled) return;
    // STRICT ISOLATION: Supervisor (Read-Only), Teacher, Standalone Offline, and Cloud-Paused sessions NEVER push to cloud!
    if (roleSession?.role !== 'admin' || roleSession?.isOfflineStandalone || remoteAccessStatus?.cloudPaused) return;
    if (!config.schoolId || !config.schoolName || config.schoolName === 'مدرستي النموذجية') return;
    // STRICT LICENSE GATE: Unlicensed local-only schools (SCH-LOCAL-*) MUST NEVER upload to Supabase cloud!
    if (config.schoolId.startsWith('SCH-LOCAL-') || config.schoolId === 'school_01') {
      return;
    }
    if (!isDesktopActivated()) {
      return;
    }

    // Do not push Desktop data until initial Android Principal silent merge finishes
    if (!hasInitialAndroidMergeCompletedRef.current) return;

    // Skip echo export caused directly by applying a silent Android Principal merge
    if (suppressNextAutoExportRef.current) {
      suppressNextAutoExportRef.current = false;
      return;
    }

    const activeSchoolId = config.schoolId;
    const activeSchoolName = config.schoolName;
    const activePairingCode = config.pairingCode || '';
    const activeEmail = config.adminEmail || '';

    const timer = setTimeout(async () => {
      try {
        // Always check & silently merge any pending Android Principal edits BEFORE pushing Desktop data
        let studentsToExport = students;
        let scheduleToExport = scheduleMap;

        const preMerge = await syncAndMergeAndroidPrincipalChanges(activeSchoolId, students, scheduleMap);
        if (preMerge.hasChanges) {
          studentsToExport = preMerge.mergedStudents;
          if (preMerge.mergedSchedule) {
            scheduleToExport = preMerge.mergedSchedule;
          }
          suppressNextAutoExportRef.current = true;
          setStudents(studentsToExport);
          try {
            localStorage.setItem('diyala_school_students', JSON.stringify(studentsToExport));
          } catch (_) {}
          if (preMerge.mergedSchedule) {
            setScheduleMap(preMerge.mergedSchedule);
            try {
              localStorage.setItem('diyala_school_schedule', JSON.stringify(preMerge.mergedSchedule));
            } catch (_) {}
          }
          if (preMerge.summary) {
            setPrincipalMergeNotice(preMerge.summary);
            setTimeout(() => setPrincipalMergeNotice(null), 6500);
          }
        }

        const res = await exportSchoolData(
          activeSchoolId,
          activeSchoolName,
          activePairingCode,
          activeEmail,
          studentsToExport,
          staffList,
          scheduleToExport
        );
        if (res.success) {
          console.log('✓ Auto Cloud Sync Completed:', res.message);
        }
      } catch (e) {
        console.warn('Auto Cloud Sync warning:', e);
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [config.schoolId, config.schoolName, config.pairingCode, config.adminEmail, students, staffList, scheduleMap]);

  // Automatic Background Sync: Silent Android Principal Merge + Teacher Grades Pull (Realtime + Polling)
  useEffect(() => {
    if (!isAutoSyncEnabled) return;
    const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'SCH-KAB2-5055';
    if (!schoolId) return;

    const resolveTargetSchoolId = () => (
      (config.schoolId && config.schoolId !== 'school_01')
        ? config.schoolId
        : (localStorage.getItem('diyala_school_id') && localStorage.getItem('diyala_school_id') !== 'school_01')
          ? localStorage.getItem('diyala_school_id')!
          : 'SCH-KAB2-5055'
    );

    const pullAndroidPrincipalChanges = async () => {
      if (isAndroidMergeInFlightRef.current) return;
      isAndroidMergeInFlightRef.current = true;
      try {
        const targetSchoolId = resolveTargetSchoolId();
        const storedStudents = localStorage.getItem('diyala_school_students');
        const currentList: Student[] = storedStudents ? JSON.parse(storedStudents) : students;
        const storedSched = localStorage.getItem('diyala_school_schedule');
        const currentSched: DayScheduleMap = storedSched ? JSON.parse(storedSched) : scheduleMap;

        const mergeRes = await syncAndMergeAndroidPrincipalChanges(targetSchoolId, currentList, currentSched);
        if (mergeRes.hasChanges) {
          suppressNextAutoExportRef.current = true;
          setStudents(mergeRes.mergedStudents);
          try {
            localStorage.setItem('diyala_school_students', JSON.stringify(mergeRes.mergedStudents));
          } catch (_) {}
          if (mergeRes.mergedSchedule) {
            setScheduleMap(mergeRes.mergedSchedule);
            try {
              localStorage.setItem('diyala_school_schedule', JSON.stringify(mergeRes.mergedSchedule));
            } catch (_) {}
          }
          window.dispatchEvent(new Event('school_data_updated'));
          if (mergeRes.summary) {
            setPrincipalMergeNotice(mergeRes.summary);
            setTimeout(() => setPrincipalMergeNotice(null), 6500);
          }
        }
      } catch (e) {
        console.warn('Background Android Principal merge notice:', e);
      } finally {
        hasInitialAndroidMergeCompletedRef.current = true;
        isAndroidMergeInFlightRef.current = false;
      }
    };

    const pullLatestGrades = async () => {
      try {
        const targetSchoolId = resolveTargetSchoolId();
        const stored = localStorage.getItem('diyala_school_students');
        const currentList = stored ? JSON.parse(stored) : students;
        if (!currentList || currentList.length === 0) {
          // If local list is empty (e.g. cleared or reset), do not resurrect cloud records
          return;
        }
        const res = await importGradesAndAttendance(targetSchoolId, currentList);
        if (res.success && res.updatedStudents) {
          suppressNextAutoExportRef.current = true;
          setStudents(res.updatedStudents);
        }
      } catch (e) {
        console.warn('Background grade sync notice:', e);
      }
    };

    // 1. Initial silent check on app launch: merge Android Principal edits FIRST, then pull teacher grades
    pullAndroidPrincipalChanges().then(() => pullLatestGrades());

    // 2. Realtime listener for teacher grade uploads AND Android Principal changes
    const client = getSupabase(schoolId);
    const channelName = `global_school_sync_${Date.now()}`;
    const channel = client.channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'grades' }, (payload) => {
        console.log('[Global Realtime] Teacher uploaded grades to Supabase:', payload);
        pullLatestGrades();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schools' }, () => {
        pullAndroidPrincipalChanges();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'students' }, () => {
        pullAndroidPrincipalChanges();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedules' }, () => {
        pullAndroidPrincipalChanges();
      })
      .subscribe();

    // 3. Periodic fallback check every 15 seconds for seamless automatic pulling
    const interval = setInterval(() => {
      pullAndroidPrincipalChanges().then(() => pullLatestGrades());
    }, 15000);

    return () => {
      try {
        client.removeChannel(channel);
      } catch (_) {}
      clearInterval(interval);
    };
  }, [config.schoolId]);

  // Sync Font to LocalStorage & Body
  useEffect(() => {
    localStorage.setItem('diyala_school_font', font);
    document.body.className = `font-${font} min-h-screen`;
  }, [font]);

  useEffect(() => {
    localStorage.setItem('diyala_school_config', JSON.stringify(config));
  }, [config]);

  useEffect(() => {
    localStorage.setItem('diyala_school_schedule', JSON.stringify(scheduleMap));
  }, [scheduleMap]);

  useEffect(() => {
    localStorage.setItem('diyala_school_students', JSON.stringify(students));
  }, [students]);

  useEffect(() => {
    localStorage.setItem('diyala_school_staff', JSON.stringify(staffList));
  }, [staffList]);

  useEffect(() => {
    localStorage.setItem('diyala_school_documents', JSON.stringify(documents));
  }, [documents]);

  // Theme & Font Synchronization
  useEffect(() => {
    localStorage.setItem('diyala_school_theme', theme);
    localStorage.setItem('diyala_school_font', font);
    document.documentElement.className = `theme-${theme} font-${font}`;
    document.body.className = `theme-${theme} font-${font}`;
  }, [theme, font]);

  // Reset to empty fresh state from scratch
  const handleResetData = () => {
    if (confirm('هل أنت متأكد من تصفير كافة البيانات ومسح السجلات للبدء من الصفر تماماً؟')) {
      const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';
      purgeSchoolDataFromCloud(schoolId, 'all');
      localStorage.clear();
      setConfig(defaultAppConfig);
      setScheduleMap(defaultDayScheduleMap);
      setStudents([]);
      setStaffList([]);
      setDocuments([]);
      localStorage.setItem('diyala_school_students', JSON.stringify([]));
      localStorage.setItem('diyala_school_staff', JSON.stringify([]));
      localStorage.setItem('diyala_school_documents', JSON.stringify([]));
      localStorage.setItem('diyala_school_config', JSON.stringify(defaultAppConfig));
      alert('تم تصفير كافة البيانات ومسح السحابة بنجاح! النظام الآن فارغ ونظيف وجاهز لاستقبال بيانات مدرستكم من الصفر.');
    }
  };

  // Screensaver Idle Inactivity Timer (5 Minutes of no activity)
  useEffect(() => {
    if (config.enableScreensaver === false) return;

    let idleTimer: NodeJS.Timeout;
    const FIVE_MINUTES_MS = 5 * 60 * 1000;

    const resetIdleTimer = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        setShowScreensaver(true);
      }, FIVE_MINUTES_MS);
    };

    // Event listeners to detect activity
    window.addEventListener('mousemove', resetIdleTimer);
    window.addEventListener('keydown', resetIdleTimer);
    window.addEventListener('touchstart', resetIdleTimer);
    window.addEventListener('click', resetIdleTimer);

    resetIdleTimer();

    return () => {
      clearTimeout(idleTimer);
      window.removeEventListener('mousemove', resetIdleTimer);
      window.removeEventListener('keydown', resetIdleTimer);
      window.removeEventListener('touchstart', resetIdleTimer);
      window.removeEventListener('click', resetIdleTimer);
    };
  }, [config.enableScreensaver]);

  // Icon Shape state
  const [iconShape, setIconShape] = useState<'squircle' | 'round'>('squircle');

  // -1. Remote Kill-Switch / Suspension / License Revocation Lock (Highest Priority!)
  if (remoteAccessStatus?.blocked) {
    return (
      <RemoteSuspensionScreen
        status={remoteAccessStatus}
        onRecheck={runRemoteAccessCheck}
      />
    );
  }

  // 0. Mandatory Development & Privacy Disclaimer Gate (applies to ALL schools — existing & new!)
  if (!disclaimerAccepted) {
    return (
      <DeveloperDisclaimerGate
        onAccepted={() => setDisclaimerAccepted(true)}
      />
    );
  }

  // 1. Four-Role Isolated Gateway (works both on fresh Directorate PCs and configured School PCs)
  if (!roleSession) {
    return (
      <DesktopRoleGatewayModal
        config={config}
        onAuthenticated={handleRoleAuthenticated}
      />
    );
  }

  // 2. Strictly Isolated Directorate Staffing Shell (MLK-PRI / MLK-SEC ONLY — ZERO school name/header/sidebar!)
  if (isDirectorateIsolated && roleSession) {
    const isPri = roleSession.directoratePool === 'primary';
    const poolTitle = isPri ? 'الملاك الابتدائي المعزول' : 'الملاك الثانوي الموحد';
    if (typeof document !== 'undefined') {
      document.title = `بوابة ${poolTitle} — The Principal`;
    }
    return (
      <div className="h-screen flex flex-col bg-[#f4f8ff] text-slate-900 overflow-hidden" dir="rtl">
        <header className="bg-slate-900 text-white px-4 py-3 border-b border-slate-800 shadow-md shrink-0 no-print">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-sm ${isPri ? 'bg-amber-500 text-slate-950' : 'bg-blue-600 text-white'}`}>
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-black tracking-tight">{poolTitle}</h1>
                <p className="text-[11px] font-bold text-slate-300">
                  بوابة إدارة الملاكات المعزولة كلياً — الشواغر والأنصبة والاختصاصات فقط (قراءة فقط 👁️)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSwitchDesktopRole}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <LogOut className="w-4 h-4" />
              <span>خروج / تبديل البوابة</span>
            </button>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto">
          <SimpleCloudDirectorateView
            initialPoolMode={roleSession.directoratePool || 'secondary'}
            initialPoolPin={roleSession.directoratePoolKey}
            onBackToApp={handleSwitchDesktopRole}
            isStandaloneDirectorate={true}
          />
        </div>
      </div>
    );
  }

  // 2.5 Dedicated Independent Student Study Workspace (Timetable, Study Sheets, Tasks, Pomodoro Timer, Reminders, Grades + Optional Cloud Sync via STD-IND)
  if (roleSession && roleSession.role === 'student_independent') {
    return (
      <DesktopStudentView
        session={roleSession}
        onSwitchRole={handleSwitchDesktopRole}
        onActivateCloudKey={(licenseKey, displayName) => {
          const upgraded: DesktopRoleSession = {
            ...roleSession,
            displayName: displayName || roleSession.displayName,
            independentLicenseKey: licenseKey,
            isOfflineStandalone: false,
            authenticatedAt: Date.now()
          };
          saveDesktopRoleSession(config.schoolId || 'global', upgraded);
          setRoleSession(upgraded);
        }}
      />
    );
  }

  // 3. Strictly Isolated Teacher Shell (Assigned Classes/Subjects in THIS school ONLY!)
  if (config.schoolId && isTeacherIsolated && roleSession) {
    return (
      <DesktopTeacherView
        session={roleSession}
        students={students}
        setStudents={setStudents}
        config={config}
        onSwitchRole={handleSwitchDesktopRole}
      />
    );
  }

  return (
    <div className={`h-screen flex flex-col theme-${theme} font-${font} transition-colors duration-300 overflow-hidden bg-[var(--theme-bg)] text-[var(--theme-text-main)]`}>
      
      {/* Fixed Header Bar */}
      <TopHeader
        config={config}
        activeView={activeView}
        setActiveView={safeSetActiveView}
        scheduleMap={scheduleMap}
        onOpenPasscode={() => safeSetActiveView('settings')}
        onOpenVoiceModal={() => setShowVoiceModal(true)}
        studentsCount={students.length}
        staffCount={staffList.length}
        iconShape={iconShape}
        setIconShape={setIconShape}
        isAutoSyncEnabled={isSupervisorReadOnly ? false : isAutoSyncEnabled}
        onToggleAutoSync={isSupervisorReadOnly ? notifySupervisorReadOnly : handleToggleAutoSync}
        supervisorPortalMode={supervisorPortalMode}
        setSupervisorPortalMode={setSupervisorPortalMode}
        roleSession={roleSession}
        onSwitchRole={handleSwitchDesktopRole}
      />

      {/* Prominent Main-Screen Reminder Strip for Limited Activation Notice or Paused Cloud (Local work always continues 100%) */}
      {!isSupervisorReadOnly &&
        roleSession?.role === 'admin' &&
        !roleSession?.isOfflineStandalone &&
        (remoteAccessStatus?.cloudPaused || remoteAccessStatus?.noticeType === 'warning') && (
          <div
            className={`${
              remoteAccessStatus.cloudPaused
                ? 'bg-gradient-to-l from-amber-700 via-orange-700 to-amber-800 border-amber-900'
                : 'bg-gradient-to-l from-blue-700 via-indigo-700 to-blue-800 border-blue-900'
            } text-white px-4 py-2 border-b shadow-sm no-print`}
            dir="rtl"
          >
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-black">
                <span>
                  {remoteAccessStatus.cloudPaused
                    ? '☁️ توقف الربط السحابي — يعمل التطبيق محلياً بشكل طبيعي 100%'
                    : `🔔 رسالة الإدارة الفنية: ${remoteAccessStatus.cloudNotice}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCloudNoticeDismissed(false)}
                className="px-3.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 border border-white/25 text-white font-black text-[11px] cursor-pointer"
              >
                {remoteAccessStatus.cloudPaused ? 'تفاصيل إعادة التفعيل عبر الواتساب' : 'عرض التفاصيل والتواصل'}
              </button>
            </div>
          </div>
        )}

      {/* Persistent Independent Teacher Cloud Sync Banner (TCH-IND-...) */}
      {!isSupervisorReadOnly && roleSession?.role === 'teacher_independent' && roleSession.independentLicenseKey && (
        <div className="bg-emerald-900 text-white px-4 py-1.5 border-b border-emerald-950 shadow-xs no-print" dir="rtl">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-black">
              <span>👨‍🏫 مساحة الأستاذ المستقل السحابية ({roleSession.displayName}) — مربوطة بالسحابة بكود {roleSession.independentLicenseKey}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await syncIndependentWorkspace(
                    roleSession.independentLicenseKey!,
                    'push',
                    roleSession.displayName,
                    { students, scheduleMap, config }
                  );
                  alert(res.ok ? '✅ تم حفظ ومزامنة سجل الأستاذ المستقل في السحابة بنجاح!' : `⚠️ ${res.error || 'تعذر الحفظ'}`);
                }}
                className="px-3 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-[11px] cursor-pointer"
              >
                حفظ ومزامنة السحابة ☁️
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await syncIndependentWorkspace(roleSession.independentLicenseKey!, 'pull', roleSession.displayName);
                  if (res.ok && res.payload) {
                    if (Array.isArray(res.payload.students)) setStudents(res.payload.students);
                    if (res.payload.scheduleMap) setScheduleMap(res.payload.scheduleMap);
                    alert('✅ تم سحب أحدث نسخة لسجل الأستاذ المستقل من السحابة!');
                  } else {
                    alert(res.error || 'لا توجد نسخة محفوظة في السحابة بعد.');
                  }
                }}
                className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-black text-[11px] cursor-pointer"
              >
                سحب من السحابة 🔄
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Offline Standalone Indicator Banner */}
      {!isSupervisorReadOnly && (roleSession?.isOfflineStandalone || config.schoolId?.startsWith('SCH-LOCAL-')) && !roleSession?.independentLicenseKey && (
        <div className="bg-sky-900 text-white px-4 py-1.5 border-b border-sky-950 shadow-xs no-print" dir="rtl">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-black">
              <span>💻 وضع المستخدم المستقل (محلي أوفلاين 100%) — كافة الصلاحيات متاحة على هذا الحاسوب فقط دون ربط بالسحابة أو الأندرويد</span>
            </div>
            <button
              type="button"
              onClick={handleSwitchDesktopRole}
              className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-black text-[11px] cursor-pointer"
            >
              تبديل البوابة / تفعيل ترخيص
            </button>
          </div>
        </div>
      )}

      {/* Persistent Read-Only Banner for Supervisor Mode */}
      {isSupervisorReadOnly && (
        <div className="bg-emerald-800 text-white px-4 py-2 border-b border-emerald-900 shadow-sm no-print" dir="rtl">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-black">
              <Eye className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{roleSession?.displayName || 'وضع المشرف التربوي'} — تصفح ومشاهدة وطباعة فقط (كافة التعديلات والرفع السحابي معطّلة 🔒)</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSwitchDesktopRole}
                className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>تبديل الدور</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scrollable Main View Area - FORCED SCROLL FIX */}
      <div className="flex-1 overflow-y-auto custom-scrollbar relative">
        <main className="pb-24 max-w-7xl mx-auto w-full">
          {!config.schoolId && roleSession?.role !== 'teacher_independent' ? (
            <div className="flex-1 flex items-center justify-center p-4">
               <OnboardingModal
                  isOfflineStandalone={Boolean(roleSession?.isOfflineStandalone)}
                  onSwitchRole={handleSwitchDesktopRole}
                  onComplete={(data) => {
                    const { restoredStudents, restoredTeachers, restoredSchedule, ...onboardConfig } = data;
                    setConfig(prev => ({ ...prev, ...onboardConfig }));
                    if (restoredStudents) setStudents(restoredStudents);
                    if (restoredTeachers) setStaffList(restoredTeachers);
                    if (restoredSchedule) setScheduleMap(restoredSchedule);
                    setIsActivated(isDesktopActivated());
                    // First onboarding automatically enters as Admin (preserving offline standalone mode if selected)
                    if (onboardConfig.schoolId) {
                      const offlineMode = Boolean(onboardConfig.isOfflineStandalone || roleSession?.isOfflineStandalone);
                      const initSession: DesktopRoleSession = {
                        role: 'admin',
                        displayName: offlineMode
                          ? (onboardConfig.managerName ? `مستخدم مستقل (أوفلاين) — ${onboardConfig.managerName}` : 'مستخدم مستقل — عمل محلي أوفلاين')
                          : (onboardConfig.managerName ? `الإدارة — ${onboardConfig.managerName}` : 'إدارة المدرسة'),
                        isOfflineStandalone: offlineMode,
                        schoolIdBound: onboardConfig.schoolId,
                        remembered: true,
                        authenticatedAt: Date.now()
                      };
                      saveDesktopRoleSession(onboardConfig.schoolId, initSession);
                      setRoleSession(initSession);
                    }
                  }}
                />
            </div>
          ) : (
            <>
            {activeView === 'launcher' && (
              <MainLauncher
                setActiveView={safeSetActiveView}
                studentsCount={students.length}
                staffCount={staffList.length}
                onOpenVoiceModal={() => setShowVoiceModal(true)}
                students={students}
                setStudents={safeSetStudents}
                scheduleMap={scheduleMap}
                config={config}
                onResetData={isSupervisorReadOnly ? notifySupervisorReadOnly : handleResetData}
              />
            )}

            {activeView === 'schedule' && (
              <ScheduleView
                scheduleMap={scheduleMap}
                setScheduleMap={safeSetScheduleMap}
                config={config}
                setConfig={safeSetConfig}
                staffList={staffList}
                setStaffList={safeSetStaffList}
                students={students}
                onOpenSmartGenerator={isSupervisorReadOnly ? undefined : () => safeSetActiveView('smart_schedule')}
              />
            )}

            {activeView === 'smart_schedule' && !isSupervisorReadOnly && (
              <SmartScheduleGeneratorView
                scheduleMap={scheduleMap}
                setScheduleMap={safeSetScheduleMap}
                staffList={staffList}
                setStaffList={safeSetStaffList}
                students={students}
                config={config}
                onBackToLauncher={() => safeSetActiveView('launcher')}
              />
            )}

            {activeView === 'students' && (
              <StudentRegisterView
                students={students}
                setStudents={safeSetStudents}
                config={config}
                onOpenStudentCodes={isSupervisorReadOnly ? undefined : () => safeSetActiveView('student_codes')}
              />
            )}

            {activeView === 'student_grades' && (
              <StudentGradesView
                students={students}
                setStudents={safeSetStudents}
                config={config}
              />
            )}

            {activeView === 'attendance' && (
              <StudentAttendanceView
                students={students}
                setStudents={safeSetStudents}
                config={config}
                onBackToMain={() => safeSetActiveView('launcher')}
              />
            )}

            {activeView === 'former_students' && (
              <FormerStudentsView
                students={students}
                setStudents={safeSetStudents}
                config={config}
              />
            )}

            {activeView === 'staff' && (
              <StaffRegisterView
                staffList={staffList}
                setStaffList={safeSetStaffList}
                config={config}
                scheduleMap={scheduleMap}
              />
            )}

            {activeView === 'teacher_authority' && !isSupervisorReadOnly && (
              <TeacherAuthorityHub
                staffList={staffList}
                setStaffList={safeSetStaffList}
                config={config}
                scheduleMap={scheduleMap}
                onBackToMain={() => safeSetActiveView('launcher')}
              />
            )}

            {activeView === 'student_codes' && !isSupervisorReadOnly && (
              <StudentAccessCodesHub
                students={students}
                config={config}
                onBackToMain={() => safeSetActiveView('launcher')}
              />
            )}

            {activeView === 'stats' && (
              <StatisticsView
                staffList={staffList}
                setStaffList={safeSetStaffList}
                students={students}
                scheduleMap={scheduleMap}
              />
            )}

            {activeView === 'print' && (
              <PrintingCenterView
                documents={documents}
                setDocuments={safeSetDocuments}
                config={config}
              />
            )}

            {activeView === 'themes' && (
              <ThemesView
                currentTheme={theme}
                setTheme={setTheme}
                currentFont={font}
                setFont={setFont}
              />
            )}

            {activeView === 'fonts' && (
              <FontsView
                currentFont={font}
                setFont={setFont}
              />
            )}

            {activeView === 'alarm' && (
              <AlarmTimerView
                config={config}
                setConfig={safeSetConfig}
              />
            )}

            {activeView === 'desktop_guide' && (
              <DesktopGuideView
                config={config}
              />
            )}

            {activeView === 'teacher_portal' && !isSupervisorReadOnly && (
              <TeacherPortalView
                students={students}
                setStudents={safeSetStudents}
                staffList={staffList}
                config={config}
                onBackToMain={() => safeSetActiveView('launcher')}
              />
            )}

            {activeView === 'settings' && !isSupervisorReadOnly && (
              <SettingsView
                config={config}
                setConfig={setConfig}
                students={students}
                setStudents={setStudents}
                staffList={staffList}
                setStaffList={setStaffList}
                onResetData={handleResetData}
                onTriggerScreensaver={() => setShowScreensaver(true)}
                onTriggerSplash={() => setShowSplash(true)}
                onSmartCodeAuthenticated={(session) => {
                  setIsActivated(isDesktopActivated());
                  handleRoleAuthenticated(session);
                }}
              />
            )}

            {activeView === 'approval_dashboard' && !isSupervisorReadOnly && (
              <ApprovalDashboard schoolId={config.schoolId || 'school_01'} />
            )}

            {activeView === 'sync_center' && !isSupervisorReadOnly && (
              <SyncCenterView
                students={students}
                setStudents={setStudents}
                staffList={staffList}
                config={config}
                scheduleMap={scheduleMap}
                onBackToMain={() => safeSetActiveView('launcher')}
              />
            )}

            {activeView === 'management_tips' && (
              <ManagementTipsView
                onBack={() => safeSetActiveView('launcher')}
              />
            )}

            {activeView === 'cloud_schedule' && (
              <CloudScheduleView
                currentSchedule={scheduleMap}
                onImport={isSupervisorReadOnly ? (() => notifySupervisorReadOnly()) : ((newSchedule) => setScheduleMap(newSchedule))}
                onBack={() => safeSetActiveView('launcher')}
                students={students}
                staffList={staffList}
              />
            )}

            {activeView === 'mobile_dashboard' && (
              <MobilePrincipalDashboard
                students={students}
                staffList={staffList}
                schedule={scheduleMap}
                schoolName={config.schoolName || 'مدرستنا'}
                onBack={() => safeSetActiveView('launcher')}
              />
            )}

            {/* Directorate Portal is strictly isolated to Gate 2 (initial login only — never rendered inside School Shell) */}
          </>
        )}
        </main>
      </div>

      {/* Voice Assistant Modal */}
      <VoiceAssistantModal
        isOpen={showVoiceModal}
        onClose={() => setShowVoiceModal(false)}
        students={students}
        setStudents={safeSetStudents}
        staffList={staffList}
        setStaffList={safeSetStaffList}
        setActiveView={safeSetActiveView}
        setTheme={setTheme}
        config={config}
      />

      {/* Dismissible Cloud Subscription / Pre-Expiry Notice Modal (Appears on Every Launch for Admin Only) */}
      {roleSession?.role === 'admin' &&
        !roleSession?.isOfflineStandalone &&
        !cloudNoticeDismissed &&
        remoteAccessStatus &&
        (remoteAccessStatus.cloudPaused || remoteAccessStatus.noticeType === 'warning') && (
          <CloudSubscriptionNoticeModal
            status={remoteAccessStatus}
            schoolId={config.schoolId}
            schoolName={config.schoolName}
            onClose={() => setCloudNoticeDismissed(true)}
            onRecheck={runRemoteAccessCheck}
          />
        )}

      {/* Splash Screen Overlay */}
      {showSplash && (
        <SplashModal
          config={config}
          onClose={() => setShowSplash(false)}
        />
      )}

      {/* Screensaver Overlay */}
      {showScreensaver && (
        <ScreensaverModal
          config={config}
          scheduleMap={scheduleMap}
          onUnlock={() => setShowScreensaver(false)}
        />
      )}


      {/* Subtle Non-Blocking Toast for Silent Android Principal Auto-Merge */}
      {principalMergeNotice && (
        <div className="fixed bottom-6 left-6 z-50 max-w-lg bg-emerald-950/95 text-emerald-50 border-2 border-emerald-400/60 px-4 py-3 rounded-2xl shadow-2xl text-xs font-bold flex items-center justify-between gap-3 dir-rtl backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="leading-relaxed">{principalMergeNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveView('students');
              setPrincipalMergeNotice(null);
              setTimeout(() => window.dispatchEvent(new Event('open_phone_change_log')), 150);
            }}
            className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] shrink-0 cursor-pointer"
          >
            عرض التغييرات
          </button>
        </div>
      )}

      {/* Floating AI Assistant Button */}
      <button
        onClick={() => setShowVoiceModal(true)}
        className="fixed bottom-20 right-6 z-50 w-14 h-14 bg-indigo-600 text-white rounded-full shadow-2xl flex items-center justify-center hover:bg-indigo-700 hover:scale-110 transition-all cursor-pointer group border-4 border-white"
        title="مساعد الإدارة الذكي (AI Assistant)"
      >
        <Sparkles className="w-7 h-7 group-hover:animate-pulse" />
      </button>

    </div>
  );
}
