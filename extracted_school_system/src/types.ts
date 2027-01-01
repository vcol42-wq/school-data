export type ActiveView =
  | 'launcher'
  | 'schedule'
  | 'smart_schedule'
  | 'students'
  | 'student_grades'
  | 'attendance'
  | 'former_students'
  | 'staff'
  | 'stats'
  | 'print'
  | 'themes'
  | 'fonts'
  | 'alarm'
  | 'settings'
  | 'desktop_guide'
  | 'teacher_portal'
  | 'approval_dashboard'
  | 'sync_center'
  | 'management_tips'
  | 'cloud_schedule'
  | 'mobile_dashboard'
  | 'teacher_authority'
  | 'student_codes'
  | 'directorate_portal';

export type AppTheme = 'cream' | 'burgundy' | 'sky' | 'emerald' | 'night' | 'moon';

export type AppFont = 'tajawal' | 'cairo' | 'amiri' | 'alexandria' | 'noto';

export type SchoolStage = 'primary' | 'intermediate' | 'preparatory' | 'secondary';

export interface AppConfig {
  schoolName: string;
  managerName: string;
  directorateName: string;
  sectionName: string;
  countryCode?: string;          // رمز الدولة القياسي (IQ)
  governorateCode?: string;      // رمز المديرية العامة / المحافظة المختوم من مزوّد الكود (مثل DYL)
  districtCode?: string;         // رمز القسم التربوي / المديرية الفرعية المختوم (مثل KHL, MQD, BLD, KHQ)
  orgVerified?: boolean;         // true عندما يكون النطاق الإداري مختوماً إلزامياً من مزوّد الترخيص
  schoolStage?: SchoolStage;
  passcode: string;
  developerCode: string;
  lessonDurationMinutes: number;
  breakDurationMinutes: number;
  customLessonDurations?: number[]; // [d1, d2, d3, d4, d5, d6] in minutes
  customBreakDurations?: number[];  // [b1, b2, b3, b4, b5] in minutes (0 for merged lessons / no break)
  schoolStartHour: string;
  enableBellSound: boolean;
  bellTone?: 'classic_brass' | 'electronic_melody' | 'digital_pulse' | 'gentle_chime' | 'siren_alert';
  bellVolume?: number;
  enableScreensaver?: boolean;
  splashImageUrl?: string;
  screensaverImageUrl?: string;
  adminEmail?: string;
  geminiApiKey?: string;
  schoolId?: string; // Permanent School Code
  pairingCode?: string; // Teacher Link Code
  studentPairingCode?: string; // Dedicated Student Link Code
  principalPairingCode?: string; // Dedicated Principal/Manager Link Code
  isAutoSyncEnabled?: boolean; // إمكانية تفعيل أو إيقاف التحديث والمزامنة التلقائية
  lastBackupDate?: string;
  backupCloudProvider?: 'google_drive' | 'local' | 'none';
  // بيانات التخطيط والإشراف التربوي الميدانية (Supervisory & Planning Data)
  totalClassrooms?: number;      // عدد الصفوف الصالحة (إجمالي القاعات الصالحة في البناية)
  usedClassrooms?: number;       // عدد الصفوف المستخدمة (المشغولة فعلياً بالشعب)
  vacantClassrooms?: number;     // عدد الصفوف الخالية الصالحة للتدريس (تلقائياً = الصالحة - المستخدمة)
  vicePrincipalsCount?: number;  // عدد المعاونين الحاليين بالمدرسة
  clerksCount?: number;          // عدد الموظفين الإداريين / الكتاب
  serviceWorkersCount?: number;  // عدد موظفي الخدمة والحراس
  schoolShift?: 'morning' | 'evening'; // نوع الدوام: صباحي أو مسائي
  schoolGender?: 'boys' | 'girls' | 'mixed'; // جنس المدرسة: بنين أو بنات أو مختلط
}

// 1. Schedule Types
export interface ScheduleCell {
  subject: string;
  teacherName: string;
  teacherCode?: string; // الرمز التعريفي الفريد للأستاذ (STF-001...) لربط الجدول بالسجل والملاك بلا تكرار
  isOff: boolean;
}

export interface ClassScheduleRow {
  id: string;
  grade: string;
  section: string;
  teacherInCharge: string;
  lessons: {
    lesson1: ScheduleCell;
    break1?: boolean;
    lesson2: ScheduleCell;
    break2?: boolean;
    lesson3: ScheduleCell;
    break3?: boolean;
    lesson4: ScheduleCell;
    break4?: boolean;
    lesson5: ScheduleCell;
    break5?: boolean;
    lesson6: ScheduleCell;
  };
}

export type DayOfWeek = 'الأحد' | 'الإثنين' | 'الثلاثاء' | 'الأربعاء' | 'الخميس';

export interface DayScheduleMap {
  [day: string]: ClassScheduleRow[];
}

export interface SectionSubjectAssignment {
  id: string;
  subjectName: string;
  teacherName: string;
  weeklyLessons: number;
}

export interface SmartScheduleSection {
  id: string;
  grade: string;
  section: string;
  subjects: SectionSubjectAssignment[];
}

// 2. Student Record Types
export interface StudentMark {
  year: string;
  subject: string;
  firstSemester?: number; // الفصل الأول
  midterm?: number;        // نصف السنة
  secondSemester?: number;// الفصل الثاني
  yearlyEffort?: number;  // السعي السنوي
  finalExam?: number;     // امتحان آخر السنة
  secondRound?: number;   // امتحان الدور الثاني
  finalGrade?: number;    // الدرجة النهائية

  // تفاصيل سجل اليومي والشهور (المبسطة للمدير)
  month1Daily?: number;    // مجم ش1
  month1Written?: number;  // تحر ش1
  month1?: number;         // ش1 = مجم + تحر

  month2Daily?: number;    // مجم ش2
  month2Written?: number;  // تحر ش2
  month2?: number;         // ش2 = مجم + تحر

  midtermDaily?: number;   // يومي نصف السنة (مجم)
  midtermWritten?: number; // تحريري نصف السنة (تحر)

  // تفاصيل الدرجات اليومية والشهرية الكاملة من الأندرويد (تطابق StudentMarks.kt)
  m1Daily?: number[];
  m1Written?: number;
  m1MonthAvg?: number;
  m2Daily?: number[];
  m2Written?: number;
  m2MonthAvg?: number;
  term1Avg?: number;
  midtermOral?: number[];
  midtermScore?: number;
  midtermTotal?: number;
  midtermFinalGrade?: number;
  m3Daily?: number[];
  m3Written?: number;
  m3MonthAvg?: number;
  m4Daily?: number[];
  m4Written?: number;
  m4MonthAvg?: number;
  term2Avg?: number;
  annualAverage?: number;
  finalOral?: number[];
  finalWrittenD1?: number;
  finalWrittenD2?: number | null;
  finalExamTotal?: number;
  // الشهر الثالث الاختياري المكتمل (يومي + تحريري + معدل) ودرجات القرار
  m1Month3Daily?: number[];
  m1Month3Written?: number;
  m1Month3Avg?: number;
  m1Month3?: number;       // شهر ثالث اختياري للفصل الأول
  m2Month3Daily?: number[];
  m2Month3Written?: number;
  m2Month3Avg?: number;
  m2Month3?: number;       // شهر ثالث اختياري للفصل الثاني
  decisionGrace?: number;  // درجة القرار المضافة (1 إلى 5)
  isDecisionApplied?: boolean;
  calculationMode?: 'sum' | 'average'; // جمع أو تقسيم لليومي
  isOralSubject?: boolean; // هل المادة ذات تقييم شفهي

  final?: number;
  total?: number;
}

export interface StudentNote {
  id: string;
  date: string;
  type: 'وثيقة' | 'فصل' | 'تخرج' | 'نقل' | 'صحي' | 'ملاحظة عامة';
  text: string;
}

export interface Student {
  id: string;
  studentCode?: string; // الرمز التعريفي الفريد الدائم للطالب (STU-001...) يولّد تلقائياً عند الإدخال ويلتصق باسمه
  sequence?: number;
  recordNumber: string;
  registerPageNumber?: string;
  wasatiPageNumber?: string;
  registrationYear?: string;
  previousYearResult?: string;
  currentGrade: string;
  section: string;
  absencesCount?: number;
  finalYearScore?: number;
  isLockedAndSynced?: boolean;
  syncSealToken?: string;
  promotionDestination?: string;
  attestationStage?: 'غير مصادق' | 'الفصل الأول' | 'نصف السنة' | 'الفصل الثاني' | 'أخر السنة' | 'الدور الثاني';
  status: 'مستمر' | 'غادر المدرسة' | 'متخرج' | 'مفصول' | 'active' | 'muted' | 'graduated' | 'transferred';
  cloudSyncStatus?: 'synced' | 'pending' | 'disconnected';
  healthStatus?: string;
  firstName: string;
  secondName?: string;
  thirdName?: string;
  fourthName?: string;
  titleName?: string;
  motherName?: string;
  disambiguationMark?: string; // علامة تمييز محايدة عند تشابه الأسماء (مثل 1 أو 2) بدون إظهار اسم الأم
  birthDate?: string;
  gender?: 'male' | 'female' | 'لا يوجد';
  nationalCardNumber?: string;
  conductScore?: string;
  marksHistory?: StudentMark[];
  notesLog?: StudentNote[];
  guardianPhone?: string;
  address?: string;
  previousSchool?: string;
  consecutiveFailureYears?: number;
  currentResult?: string;
  academicStatus?: string;
  addedByTeacher?: boolean;
  teacherName?: string;
  fullName?: string;
}

// 3. Staff Member Types
export interface StaffMember {
  id: string;
  staffCode?: string; // الرمز التعريفي الفريد الثابت في سجل الملاك والجدول والأكواد (STF-001, STF-002...)
  jobTitle: string;
  firstName: string;
  secondName: string;
  thirdName: string;
  fourthName: string;
  titleName: string;
  disambiguationMark?: string; // علامة تمييز محايدة عند تشابه الأسماء في الملاك (مثل 1 أو 2) بدون إظهار اسم الأم
  motherName: string;
  gender?: 'male' | 'female';
  birthDay: string;
  birthMonth: string;
  birthYear: string;
  nationalCardNumber: string;
  rationCardNumber: string;
  rationCenterNumber: string;
  spouseOccupation: string;
  phoneNumber: string;
  specialization: string;
  firstDirectDay: string;
  firstDirectMonth: string;
  firstDirectYear: string;
  hasMasterDegree: boolean;
  schoolDirectDay: string;
  schoolDirectMonth: string;
  schoolDirectYear: string;
  academicDegree: string;
  yearsOfService: number;
  status: 'مستمر' | 'مجاز إجازة طويلة' | 'منسب إلى المدرسة' | 'منسب خارج المدرسة' | 'مكلف بعمل آخر / لديه عذر';
  appointmentOrderNo: string;
  firstDirectOrderNo: string;
  functionalTitle: string;
  residenceDistrict: string;
  nearestLandmark: string;
  residenceCardNumber: string;
  fullName?: string;
  actualSubjectTaught?: string; // المادة التي يدرسها فعلياً (قد تختلف عن الاختصاص)
  classesTaught: string[];
  sectionsTaughtCount: number;
  teachingQuota: number;        // النصاب الفعلي (يُحسب ويُحدّث آلياً من جدول الحصص)
  legalQuota?: number;          // النصاب القانوني المستحق (لحساب الفائض والشاغر بدقة)
  salaryAccountNumber?: string;
  leaveType?: string;           // نوع الإجازة (أمومة / مرضية / دراسية / 5 سنوات...)
  excuseReason?: string;        // العذر الرسمي أو التكليف أو سبب التفريغ/تخفيض النصاب
  releaseOrderNoAndDate?: string;
}

// 4. Official Document / Print Center Types
export interface OfficialDocument {
  id: string;
  title: string;
  templateType: 'enrollment' | 'transfer' | 'transcript' | 'staff_service' | 'release' | 'custom';
  refNumber: string;
  date: string;
  recipient: string;
  studentOrStaffName?: string;
  subject: string;
  bodyContent: string;
  managerTitle: string;
  managerName: string;
  watermarkText: string;
}

// 5. Directorate & Multi-School Supervisory Portal Types
export type SchoolTier = 'primary' | 'secondary';
export type SchoolShift = 'morning' | 'evening';
export type SchoolGender = 'boys' | 'girls' | 'mixed';

export interface SupervisorSchool {
  id: string;
  name: string;
  tier: SchoolTier; // 'primary' | 'secondary'
  stage: 'primary' | 'intermediate' | 'preparatory' | 'secondary';
  shift: SchoolShift;
  gender: SchoolGender;
  managerName: string;
  district: string;
  sectionsCount: number;
  studentsCount: number;
  vacantClassrooms: number; // عدد الصفوف الخالية الصالحة للاستيعاب
  totalClassrooms: number;
  pairingCode: string;
  vicePrincipalsCount?: number; // عدد المعاونين الفعليين
  clerksCount?: number;          // عدد الكُتّاب / الموظفين الإداريين الفعليين
  serviceWorkersCount?: number;  // عدد موظفي الخدمة والحرفيين الفعليين
}

export interface SupervisorTeacher {
  id: string;
  name: string;
  specialization: string;
  schoolId: string;
  gender: 'male' | 'female';
  joinedSchoolDate: string; // YYYY-MM-DD (الأحدث مباشرة يُنقل أولاً)
  firstEmploymentDate: string; // YYYY-MM-DD
  birthDate: string; // YYYY-MM-DD
  weeklyQuota: number; // e.g. 24 or 20
  assignedLessons: number;
  role?: 'teacher' | 'principal' | 'vice_principal';
  assignedClasses?: string[];
  assignedSubjects?: string[]; // الصفة الوظيفية
  ageReductionHours?: number; // ساعات التخفيض المستحقة بسبب العمر
}

export interface SubjectStaffBalance {
  id: string;
  subjectName: string;
  schoolId: string;
  schoolName: string;
  tier: SchoolTier;
  teachersCount: number;
  totalQuota: number;
  requiredLessons: number;
  balanceHours: number; // positive = surplus lessons, negative = shortage/vacancy lessons
  status: 'vacancy' | 'surplus' | 'stable'; // شاغر (ملاك غير مكتمل) | ملاك فائض | مستقر الملاك (مكتفٍ)
}

export type StaffMovementType = 'quota_completion' | 'reallocation'; // إكمال نصاب (مع بقاء المدرس بملاكه الأصلي) | نقل وتسوية كادر

export interface ReallocationProposal {
  id: string;
  movementType: StaffMovementType;
  subjectName: string;
  sourceSchool: SupervisorSchool;
  targetSchool: SupervisorSchool;
  teacher: SupervisorTeacher;
  lessonsCount: number; // عدد الحصص المنقولة أو حصص إكمال النصاب
  reason: string;
  justificationNotes: string[];
  priorityScore: number;
  status: 'recommended' | 'approved' | 'rejected';
}

export type SupervisorPortalMode = 'primary' | 'secondary';

export interface SchoolAdminStaffAnalysis {
  vicePrincipals: {
    actual: number;
    required: number;
    diff: number; // positive = surplus, negative = deficit
    status: 'surplus' | 'deficit' | 'balanced';
    statusText: string;
  };
  clerks: {
    actual: number;
    required: number;
    diff: number;
    status: 'surplus' | 'deficit' | 'balanced';
    statusText: string;
  };
  serviceWorkers: {
    actual: number;
    required: number;
    diff: number;
    status: 'surplus' | 'deficit' | 'balanced';
    statusText: string;
  };
}

export interface SchoolSectionCapacityAnalysis {
  sectionsCount: number;
  totalClassrooms: number;
  vacantClassrooms: number;
  studentsCount: number;
  density: number; // students per section
  recommendationType: 'split_possible' | 'split_needed_no_space' | 'merge_recommended' | 'balanced';
  recommendationTitle: string;
  recommendationDetails: string;
}

export interface SchoolComprehensiveProfile {
  school: SupervisorSchool;
  teachers: SupervisorTeacher[];
  subjectBalances: SubjectStaffBalance[];
  overallStatus: 'stable' | 'vacancy' | 'surplus' | 'mixed';
  statusBadge: {
    label: string;
    sublabel: string;
    badgeType: 'stable' | 'vacancy' | 'surplus' | 'mixed';
  };
  totalShortageHours: number;
  totalSurplusHours: number;
  adminAnalysis: SchoolAdminStaffAnalysis;
  capacityAnalysis: SchoolSectionCapacityAnalysis;
}

export interface DirectorateDashboardStats {
  totalSchools: number;
  primarySchoolsCount: number;
  secondarySchoolsCount: number;
  totalTeachers: number;
  totalStudents: number;
  totalVacancies: number; // إجمالي المواد التي بها شواغر (ملاك غير مكتمل)
  totalSurpluses: number; // إجمالي المواد التي بها فوائض ملاك
  totalStable: number;    // المواد المستقرة والمكتملة
  totalVacantClassrooms: number;
}

export type SupervisorTier = 'primary' | 'secondary';

// 6. Supervisor & Principal Messaging Protocol (نظام المخاطبات وطلبات تعديل الملاك)
export type SchoolSupervisorRequestType =
  | 'staff_shortage'    // طلب إضافة كادر لسد شاغر
  | 'staff_surplus'     // إشعار بوجود فائض ملاك للتدوير أو النقل
  | 'quota_completion'  // طلب إكمال نصاب تدريسي
  | 'add_vice_principal'// طلب إضافة معاون مدرسة
  | 'add_service_clerk' // طلب إضافة كاتب أو موظف خدمة
  | 'urgent_inquiry';   // استفسار أو إشعار إداري عاجل

export interface SchoolSupervisorMessage {
  id: string;
  schoolId: string;
  schoolName: string;
  tier: SupervisorTier;
  stage: SchoolStage;
  managerName: string;
  requestType: SchoolSupervisorRequestType;
  subjectName?: string; // المادة المعنية إن وجدت (رياضيات، لغة عربية، إلخ)
  title: string;
  details: string;
  urgency: 'normal' | 'urgent' | 'critical';
  timestamp: string; // ISO string
  status: 'pending' | 'reviewed' | 'resolved';
  supervisorReply?: string;
  resolvedAt?: string;
}
