import { AppConfig, DayScheduleMap, Student, StaffMember, OfficialDocument } from '../types';

export const defaultAppConfig: AppConfig = {
  schoolName: '',
  schoolId: '',
  pairingCode: '',
  studentPairingCode: '',
  principalPairingCode: '',
  isAutoSyncEnabled: true,
  managerName: '',
  directorateName: 'لا يوجد',
  sectionName: 'لا يوجد',
  passcode: '1234',
  developerCode: '9999',
  lessonDurationMinutes: 45,
  breakDurationMinutes: 10,
  customLessonDurations: [45, 45, 45, 45, 45, 45],
  customBreakDurations: [10, 10, 10, 10, 10],
  schoolStartHour: '08:00',
  enableBellSound: true,
  enableScreensaver: false,
  adminEmail: '',
  geminiApiKey: '',
  splashImageUrl: '',
  screensaverImageUrl: ''
};

export const defaultDayScheduleMap: DayScheduleMap = {
  'الأحد': [],
  'الإثنين': [],
  'الثلاثاء': [],
  'الأربعاء': [],
  'الخميس': []
};

// Strictly empty by default — NEVER generate or seed fake/demo students or staff
export const defaultStudents: Student[] = [];

export const defaultStaff: StaffMember[] = [];

export const defaultDocuments: OfficialDocument[] = [];
