import React, { useState, useRef, useEffect } from 'react';
import { Student, AppConfig, StudentMark } from '../types';
import { parseStudentsFromRawInput, parseExcelFileForStudents } from '../utils/parser';
import {
  quickSyncStudentsToSupabase,
  deleteStudentFromCloud,
  recordDesktopDeletedRecords,
  syncAndMergeAndroidPrincipalChanges,
  getPrincipalChangeLog,
  markPrincipalChangeLogSeen,
  clearPrincipalChangeLog,
  PrincipalChangeLogEntry
} from '../utils/syncService';
import {
  sortGradesList,
  sortSectionsAlphabetically,
  sortSectionsList,
  generateUniqueStudentId,
  sanitizeStudents,
  UNKNOWN_FIELD_LABEL,
  isUnknownFieldValue,
  cleanLegacySyntheticStudentFields
} from '../utils/syncEngine';
import { getNextStudentCode, ensureStudentCodes } from '../utils/studentIdentity';
import {
  GraduationCap, 
  Search, 
  Filter, 
  Plus,
  UserPlus, 
  Printer,
  FileSpreadsheet,
  Mic,
  X,
  Users,
  Archive,
  Award,
  Sparkles,
  Split,
  LayoutGrid,
  Table2,
  ShieldCheck,
  AlertTriangle,
  CloudUpload,
  CloudDownload,
  Smartphone,
  History,
  CheckCheck,
  ArrowLeft,
  Clock,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  QrCode
} from 'lucide-react';
import { DirectivesModal } from './DirectivesModal';

// Import our new sub-components
import { AddStudentModal } from './students/AddStudentModal';
import { PromotionModal } from './students/PromotionModal';
import { StudentRosterTable } from './students/StudentRosterTable';
import { StudentDetailModal } from './students/StudentDetailModal';
import { PrintReportModal } from './students/PrintReportModal';
import { ImportModal } from './students/ImportModal';
import { OcrModal } from './students/OcrModal';
import { SyncModal } from './students/SyncModal';
import { StudentTranscriptModal } from './StudentTranscriptModal';
import { SectionDividerModal } from './students/SectionDividerModal';


// Initial blank student factory to ensure clean resets on each add
const createEmptyStudent = (defaultGrade?: string, defaultSection?: string): Partial<Student> => ({
  firstName: '',
  secondName: '',
  thirdName: '',
  fourthName: '',
  titleName: '',
  motherName: '',
  nationalCardNumber: '',
  currentGrade: defaultGrade || 'الأول المتوسط',
  section: defaultSection || 'أ',
  recordNumber: '',
  registerPageNumber: '',
  guardianPhone: '',
  address: '',
  status: 'مستمر',
  healthStatus: 'سليم',
  absencesCount: 0
});

interface StudentRegisterViewProps {
  students: Student[];
  setStudents: React.Dispatch<React.SetStateAction<Student[]>>;
  config: AppConfig;
  onOpenStudentCodes?: () => void;
}

export const StudentRegisterView: React.FC<StudentRegisterViewProps> = ({
  students,
  setStudents,
  config,
  onOpenStudentCodes
}) => {
  // Navigation Tabs: 'active' (مستمرون) vs 'archive' (أرشيف المتخرجين)
  const [activeTab, setActiveTab] = useState<'active' | 'archive'>('active');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [onlyIncompleteFilter, setOnlyIncompleteFilter] = useState(false);
  const [isHubCollapsed, setIsHubCollapsed] = useState(false);
  const [isPullingFromPhone, setIsPullingFromPhone] = useState(false);
  const [showPhoneChangeLogModal, setShowPhoneChangeLogModal] = useState(false);
  const [showStudentPhotoBroadcastModal, setShowStudentPhotoBroadcastModal] = useState(false);
  const [phoneChangeLog, setPhoneChangeLog] = useState<PrincipalChangeLogEntry[]>(() => {
    const sid = config.schoolId || localStorage.getItem('diyala_school_id') || '';
    return sid ? getPrincipalChangeLog(sid) : [];
  });
  const [liveTimeStr, setLiveTimeStr] = useState(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeSchoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';

  useEffect(() => {
    const refreshLog = () => {
      const sid = config.schoolId || localStorage.getItem('diyala_school_id') || '';
      if (sid) setPhoneChangeLog(getPrincipalChangeLog(sid));
    };
    const handleOpenLog = () => {
      refreshLog();
      setShowPhoneChangeLogModal(true);
    };
    refreshLog();
    window.addEventListener('principal_changes_updated', refreshLog);
    window.addEventListener('open_phone_change_log', handleOpenLog);
    return () => {
      window.removeEventListener('principal_changes_updated', refreshLog);
      window.removeEventListener('open_phone_change_log', handleOpenLog);
    };
  }, [config.schoolId]);

  const unseenPhoneChangesCount = phoneChangeLog.filter(c => !c.seen).length;
  const recentPhoneChangesByStudent: Record<string, { oldName?: string; type: string; timestamp: number }> = {};
  phoneChangeLog.forEach(entry => {
    if (entry.seen) return;
    if (entry.studentId && !recentPhoneChangesByStudent[entry.studentId]) {
      recentPhoneChangesByStudent[entry.studentId] = { oldName: entry.oldName, type: entry.type, timestamp: entry.timestamp };
    }
    if (entry.recordNumber && !isUnknownFieldValue(entry.recordNumber) && !recentPhoneChangesByStudent[entry.recordNumber]) {
      recentPhoneChangesByStudent[entry.recordNumber] = { oldName: entry.oldName, type: entry.type, timestamp: entry.timestamp };
    }
  });

  const handlePullPhoneChanges = async () => {
    if (isPullingFromPhone) return;
    setIsPullingFromPhone(true);
    try {
      const res = await syncAndMergeAndroidPrincipalChanges(activeSchoolId, students, undefined, { forceCloudOverrides: true });
      if (res.hasChanges) {
        setStudents(res.mergedStudents);
        try {
          localStorage.setItem('diyala_school_students', JSON.stringify(res.mergedStudents));
        } catch (_) {}
        window.dispatchEvent(new Event('school_data_updated'));
        setPhoneChangeLog(getPrincipalChangeLog(activeSchoolId));
        setShowPhoneChangeLogModal(true);
      } else {
        alert(
          '✅ تم فحص السحابة بنجاح: الأسماء الموجودة حالياً في السحابة مطابقة تماماً لما في الحاسوب.\n\n' +
          '💡 ملاحظة مهمة: إذا كنت قد عدّلت اسماً على الهاتف قبل تثبيت الإصدار v8.0.3، فإن الإصدار الأقدم من سطح المكتب أعاد رفع الاسم القديم للسحابة سابقاً.\n' +
          'أعِد حفظ التعديل على الهاتف مرة واحدة الآن ثم اضغط «سحب تعديلات الهاتف» وسيظهر التعديل هنا فوراً مع مقارنة الاسم القديم والجديد!'
        );
      }
    } catch (e: any) {
      alert(`⚠️ تعذر سحب تعديلات الهاتف حالياً: ${e?.message || 'تأكد من اتصال الإنترنت'}`);
    } finally {
      setIsPullingFromPhone(false);
    }
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      setLiveTimeStr(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('الكل');
  const [selectedStatus, setSelectedStatus] = useState('الكل');
  const [healthFilter, setHealthFilter] = useState('الكل');
  const [selectedSection, setSelectedSection] = useState('الكل');
  const [selectedSubject, setSelectedSubject] = useState('اللغة العربية');

  // Modals Visibility States
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [showPromotionModal, setShowPromotionModal] = useState(false);
  const [showSectionDividerModal, setShowSectionDividerModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showOcrModal, setShowOcrModal] = useState(false);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [showPrintRosterModal, setShowPrintRosterModal] = useState(false);
  const [showTeacherSyncModal, setShowTeacherSyncModal] = useState(false);

  // Data States for Modals
  const [selectedStudentForDetail, setSelectedStudentForDetail] = useState<Student | null>(null);
  const [selectedStudentForPrint, setSelectedStudentForPrint] = useState<Student | null>(null);
  const [newStudent, setNewStudent] = useState<Partial<Student>>(() => createEmptyStudent());
  const [addStudentFeedback, setAddStudentFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [addModalFocusTrigger, setAddModalFocusTrigger] = useState(0);
  const [importRawText, setImportRawText] = useState('');
  const [auditPendingList, setAuditPendingList] = useState<any[] | null>(null);
  const [ocrPreviewUrl, setOcrPreviewUrl] = useState<string | null>(null);
  const [ocrImageFile, setOcrImageFile] = useState<File | null>(null);
  const [isOcrScanning, setIsOcrScanning] = useState(false);
  const [ocrExtractedStudents, setOcrExtractedStudents] = useState<any[]>([]);
  const [syncPasscode, setSyncPasscode] = useState('');
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [syncSealResult, setSyncSealResult] = useState<any>(null);
  const [selectedAuditStage, setSelectedAuditStage] = useState<any>('نصف السنة');
  const [auditPasscode, setAuditPasscode] = useState('');
  const [teacherSyncProgress, setTeacherSyncProgress] = useState(0);
  const [promotionReport, setPromotionReport] = useState<any>(null);

  // Helper: get or initialize a StudentMark object
  const getStudentMarkForSubject = (std: Student, subject: string): StudentMark => {
    const currentYear = std.registrationYear || '2024-2025';
    let mark = (std.marksHistory || []).find(m => m.subject === subject && m.year === currentYear);
    return mark || {
      year: currentYear, subject,
      m1Daily: [0, 0, 0, 0, 0], m1Written: 0, m1MonthAvg: 0,
      m2Daily: [0, 0, 0, 0, 0], m2Written: 0, m2MonthAvg: 0,
      term1Avg: 0, midtermOral: [0], midtermWritten: 0, midtermFinalGrade: 0,
      m3Daily: [0, 0, 0, 0, 0], m3Written: 0, m3MonthAvg: 0,
      m4Daily: [0, 0, 0, 0, 0], m4Written: 0, m4MonthAvg: 0,
      term2Avg: 0, annualAverage: 0, finalWrittenD1: 0, finalWrittenD2: null,
      finalGrade: 0, total: 0
    };
  };

// Smart Arabic text normalizer for accurate search matching
function normalizeForSearch(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F\u0670]/g, '') // remove tashkeel
    .replace(/ـ/g, '') // remove tatweel
    .replace(/\s+/g, ' ')
    .trim();
}

  // Logic: Handle Add Student
  const handleAddStudentSubmit = (e: React.FormEvent, keepOpen: boolean = false) => {
    e.preventDefault();

    const firstName = (newStudent.firstName || '').trim();
    const secondName = (newStudent.secondName || '').trim();
    const thirdName = (newStudent.thirdName || '').trim();
    const fourthName = (newStudent.fourthName || '').trim();
    const titleName = (newStudent.titleName || '').trim();

    if (!firstName || !secondName || !thirdName) {
      setAddStudentFeedback({
        type: 'error',
        text: 'يرجى إدخال الاسم الأول واسم الأب واسم الجد على الأقل (حقل إلزامي).'
      });
      return;
    }

    const motherNameVal = (newStudent.motherName || '').trim();
    if (!motherNameVal || isUnknownFieldValue(motherNameVal)) {
      setAddStudentFeedback({
        type: 'error',
        text: 'يرجى إدخال اسم الأم للطالب (حقل إلزامي).'
      });
      return;
    }

    const cleanGrade = (newStudent.currentGrade && newStudent.currentGrade !== 'الصف الأول')
      ? newStudent.currentGrade.trim()
      : (selectedGrade !== 'الكل' ? selectedGrade : (students[0]?.currentGrade || ''));

    const cleanSection = (newStudent.section || (selectedSection !== 'الكل' ? selectedSection : '')).trim();
    if (!cleanGrade || !cleanSection) {
      setAddStudentFeedback({
        type: 'error',
        text: 'يرجى تحديد الصف والشعبة للطالب (حقل إلزامي).'
      });
      return;
    }

    const cleanFullName = [
      firstName,
      secondName,
      thirdName,
      fourthName,
      titleName
    ].filter(Boolean).join(' ').trim();

    // Check for duplicate student by normalized name
    const normalizedNewName = normalizeForSearch(cleanFullName);

    const isDuplicate = students.some(s => {
      const existingName = normalizeForSearch(
        [s.firstName, s.secondName, s.thirdName, s.fourthName, s.titleName]
          .filter(v => v && !isUnknownFieldValue(v))
          .join(' ')
          .trim()
      );
      return existingName === normalizedNewName;
    });

    let disambiguationMark = (newStudent.disambiguationMark || '').trim();
    if (isDuplicate) {
      const sameNameCount = students.filter(s => {
        const existingName = normalizeForSearch(
          [s.firstName, s.secondName, s.thirdName, s.fourthName, s.titleName]
            .filter(v => v && !isUnknownFieldValue(v))
            .join(' ')
            .trim()
        );
        return existingName === normalizedNewName;
      }).length;
      const nextMark = String(sameNameCount + 1);
      const allowWithMark = window.confirm(
        `⚠️ تنبيه تشابه أسماء في سجل الطلبة:\nالاسم (${cleanFullName}) موجود مسبقاً.\n\n` +
        `• إذا كان نفس الطالب: اضغط «إلغاء» لمنع التكرار.\n` +
        `• إذا كان طالباً آخر بتشابه أسماء: اضغط «موافق» لإضافته بعلامة تمييز محايدة (${nextMark}) بدون إظهار اسم الأم.`
      );
      if (!allowWithMark) {
        setAddStudentFeedback({
          type: 'error',
          text: '⚠️ تم منع الإضافة المكررة. لإضافة طالب آخر بتشابه أسماء أضفه بعلامة التمييز.'
        });
        return;
      }
      disambiguationMark = nextMark;
    }

    const finalDisplayFullName = disambiguationMark ? `${cleanFullName} (${disambiguationMark})` : cleanFullName;

    // Strict Zero-Sensitive-PII Policy: never store national IDs, phones, or home addresses
    const cleanRecordNumber = (newStudent.recordNumber || '').trim() || UNKNOWN_FIELD_LABEL;
    const cleanMotherName = motherNameVal;
    const cleanBirthDate = (newStudent.birthDate || '').trim() || UNKNOWN_FIELD_LABEL;
    const cleanNationalCard = UNKNOWN_FIELD_LABEL;
    const cleanRegisterPage = (newStudent.registerPageNumber || '').trim() || UNKNOWN_FIELD_LABEL;
    const cleanGuardianPhone = UNKNOWN_FIELD_LABEL;
    const cleanAddress = UNKNOWN_FIELD_LABEL;

    const studentToAdd: Student = {
      ...newStudent as Student,
      id: generateUniqueStudentId(),
      studentCode: getNextStudentCode(students),
      sequence: students.length + 1,
      firstName,
      secondName,
      thirdName,
      fourthName: fourthName || UNKNOWN_FIELD_LABEL,
      titleName: titleName || UNKNOWN_FIELD_LABEL,
      disambiguationMark: disambiguationMark || undefined,
      motherName: cleanMotherName,
      birthDate: cleanBirthDate,
      nationalCardNumber: cleanNationalCard,
      currentGrade: cleanGrade,
      section: cleanSection,
      recordNumber: cleanRecordNumber,
      registerPageNumber: cleanRegisterPage,
      guardianPhone: cleanGuardianPhone,
      address: cleanAddress,
      conductScore: (newStudent.conductScore || '').trim() || UNKNOWN_FIELD_LABEL,
      fullName: finalDisplayFullName,
      status: 'مستمر',
      healthStatus: newStudent.healthStatus || 'سليم',
      absencesCount: 0,
      marksHistory: [],
      notesLog: []
    };

    const updated = [...students, studentToAdd];
    setStudents(updated);
    localStorage.setItem('diyala_school_students', JSON.stringify(updated));
    window.dispatchEvent(new Event('school_data_updated'));

    const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';
    quickSyncStudentsToSupabase(schoolId, updated).catch(err => {
      console.warn('Background sync on add student:', err);
    });

    // Reset form cleanly while keeping grade & section convenient for sequential entry
    setNewStudent(createEmptyStudent(cleanGrade, cleanSection));

    if (keepOpen) {
      setAddStudentFeedback({
        type: 'success',
        text: `تمت إضافة الطالب (${cleanFullName}) بنجاح ✓ يمكنك الآن إدخال الطالب التالي فوراً.`
      });
      setAddModalFocusTrigger(c => c + 1);
    } else {
      setAddStudentFeedback(null);
      setShowAddStudentModal(false);
      alert(`تمت إضافة الطالب (${cleanFullName}) بنجاح وحفظه في سجل المدرسة وسجل الدرجات والسحابة! ✓`);
    }
  };

  // Logic: Real AI OCR Scanner
  const handleScanPaperSheet = async () => {
    if (!ocrPreviewUrl) return;
    setIsOcrScanning(true);
    try {
      const apiKey = localStorage.getItem('gemini_api_key') || '';
      const response = await fetch('/api/ocr-score-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: ocrPreviewUrl, userApiKey: apiKey })
      });
      const result = await response.json();
      if (result.success) {
        setOcrExtractedStudents(result.data.students);
      }
    } catch (err) { alert('خطأ في الاتصال بالذكاء الاصطناعي'); }
    finally { setIsOcrScanning(false); }
  };

  const handleApplyOcrGrades = () => {
    // Merge logic...
    setShowOcrModal(false);
  };

  const handleExecutePromotion = (stage: 'متوسطة' | 'إعدادية' | 'ابتدائية', schoolType: 'صباحي' | 'مسائي') => {
    const getNextGrade = (curr: string): { next: string; isGrad: boolean } => {
      const g = curr || '';
      if (stage === 'متوسطة') {
        if (g.includes('الأول') || g.includes('1')) return { next: 'الصف الثاني', isGrad: false };
        if (g.includes('الثاني') || g.includes('2')) return { next: 'الصف الثالث', isGrad: false };
        if (g.includes('الثالث') || g.includes('3')) return { next: 'تخرج', isGrad: true };
      } else if (stage === 'إعدادية') {
        if (g.includes('الرابع') || g.includes('4')) return { next: 'الصف الخامس', isGrad: false };
        if (g.includes('الخامس') || g.includes('5')) return { next: 'الصف السادس', isGrad: false };
        if (g.includes('السادس') || g.includes('6')) return { next: 'تخرج', isGrad: true };
      } else if (stage === 'ابتدائية') {
        if (g.includes('الأول') || g.includes('1')) return { next: 'الصف الثاني', isGrad: false };
        if (g.includes('الثاني') || g.includes('2')) return { next: 'الصف الثالث', isGrad: false };
        if (g.includes('الثالث') || g.includes('3')) return { next: 'الصف الرابع', isGrad: false };
        if (g.includes('الرابع') || g.includes('4')) return { next: 'الصف الخامس', isGrad: false };
        if (g.includes('الخامس') || g.includes('5')) return { next: 'الصف السادس', isGrad: false };
        if (g.includes('السادس') || g.includes('6')) return { next: 'تخرج', isGrad: true };
      }
      return { next: curr, isGrad: false };
    };

    let countPromoted = 0;
    let countGraduated = 0;
    let countSeparated = 0;
    let countTransferred = 0;

    const updatedStudents = students.map(s => {
      if (!['مستمر', 'active'].includes(s.status)) return s;

      const hasFailingMarks = s.marksHistory && s.marksHistory.length > 0 && s.marksHistory.some(m => (m.finalGrade || 0) < 50);
      const isPassed = !hasFailingMarks && (s.currentResult === 'ناجح' || !s.previousYearResult?.includes('راسب'));

      if (isPassed) {
        const { next, isGrad } = getNextGrade(s.currentGrade);
        if (isGrad) {
          countGraduated++;
          return {
            ...s,
            status: 'متخرج' as const,
            promotionDestination: 'تخرج',
            previousYearResult: 'ناجح (تخرج)',
            currentResult: 'تخرج'
          };
        } else {
          countPromoted++;
          return {
            ...s,
            currentGrade: next,
            status: 'مستمر' as const,
            promotionDestination: `رُحّل إلى ${next}`,
            previousYearResult: 'ناجح',
            currentResult: 'مستمر'
          };
        }
      } else {
        // Failed
        if (schoolType === 'مسائي') {
          countSeparated++;
          return {
            ...s,
            status: 'مفصول' as const,
            promotionDestination: 'فصل',
            previousYearResult: 'راسب (فصل)',
            currentResult: 'مفصول'
          };
        } else {
          const wasPreviouslyFailing = (s.previousYearResult || '').includes('راسب') || (s.previousYearResult || '').includes('معيد');
          if (wasPreviouslyFailing) {
            countTransferred++;
            return {
              ...s,
              status: 'غادر المدرسة' as const,
              promotionDestination: 'نقل إلى المسائي',
              previousYearResult: 'راسب سنتين (نقل مسائي)',
              currentResult: 'نقل مسائي'
            };
          } else {
            return {
              ...s,
              status: 'مستمر' as const,
              promotionDestination: 'معيد في نفس الصف',
              previousYearResult: 'راسب (معيد)',
              currentResult: 'معيد'
            };
          }
        }
      }
    });

    setStudents(updatedStudents);
    localStorage.setItem('diyala_school_students', JSON.stringify(updatedStudents));
    window.dispatchEvent(new Event('school_data_updated'));
    const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';
    quickSyncStudentsToSupabase(schoolId, updatedStudents);

    alert(`تم الترحيل وتطبيق القواعد الوزارية بنجاح:
- رُحّل إلى الصف الأعلى: ${countPromoted} طالب
- تخرج (أرشيف): ${countGraduated} طالب
- فصل (أرشيف): ${countSeparated} طالب
- نقل إلى المسائي (أرشيف): ${countTransferred} طالب`);
  };

  const handleUpdateStatus = (id: string, newStatus: Student['status']) => {
    const updated = students.map(s => {
      if (s.id === id) {
        return { ...s, status: newStatus };
      }
      return s;
    });
    setStudents(updated);
    localStorage.setItem('diyala_school_students', JSON.stringify(updated));
    window.dispatchEvent(new Event('school_data_updated'));
    const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';
    quickSyncStudentsToSupabase(schoolId, updated);
  };

  const handleDeleteStudent = (id: string, name: string) => {
    if (confirm(`هل أنت متأكد من حذف الطالب [${name}] نهائياً من السجل؟`)) {
      const targetStudent = students.find(s => s.id === id);
      const updated = students.filter(s => s.id !== id);
      setStudents(updated);
      localStorage.setItem('diyala_school_students', JSON.stringify(updated));
      window.dispatchEvent(new Event('school_data_updated'));
      const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';
      
      // Delete from cloud immediately so background sync does not revive it
      if (targetStudent) {
        deleteStudentFromCloud(schoolId, targetStudent.id, targetStudent.recordNumber, targetStudent.fullName || name);
      }
      quickSyncStudentsToSupabase(schoolId, updated);
    }
  };

  const handleRestoreStudent = (id: string) => {
    handleUpdateStatus(id, 'active');
  };

  // Filter logic
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [sortOption, setSortOption] = useState<'name' | 'record' | 'marks'>('name');

  const gradeNames: string[] = students
    .map(student => student.currentGrade)
    .filter((grade): grade is string => typeof grade === 'string' && grade.length > 0);
  const sectionNames: string[] = students
    .map(student => student.section)
    .filter((section): section is string => typeof section === 'string' && section.length > 0);
  const uniqueGrades = sortGradesList(['الكل', ...Array.from(new Set(gradeNames))]);
  const uniqueSections = sortSectionsAlphabetically(['الكل', ...Array.from(new Set(sectionNames))]);

  // Extract all distinct Grade + Section pairs for the top Section Cards
  const sectionCards = React.useMemo(() => {
    const map = new Map<string, { grade: string; section: string; count: number }>();
    students.forEach(s => {
      if (s.currentGrade && s.section) {
        const key = `${s.currentGrade} - شعبة ${s.section}`;
        const existing = map.get(key);
        if (existing) {
          existing.count++;
        } else {
          map.set(key, { grade: s.currentGrade, section: s.section, count: 1 });
        }
      }
    });
    return sortSectionsList(Array.from(map.entries()).map(([key, data]) => ({
      key,
      ...data
    })));
  }, [students]);

  const incompleteStudentsCount = React.useMemo(() => {
    return students.filter(s => {
      const isContinuing = !s.status || ['active', 'مستمر', 'muted', 'نشط'].includes(String(s.status).trim());
      if (!isContinuing) return false;
      return isUnknownFieldValue(s.recordNumber) || isUnknownFieldValue(s.motherName);
    }).length;
  }, [students]);

  const handleCleanLegacyFakeData = () => {
    const { cleaned, modifiedCount } = cleanLegacySyntheticStudentFields(students);
    if (modifiedCount === 0) {
      alert('✅ جميع سجلات الطلبة نظيفة بالفعل ولا توجد قيم مولّدة وهمية (مثل فاطمة كريم / مريم جاسم / أرقام بطاقات وهمية).');
      return;
    }
    if (!confirm(`تم اكتشاف ${modifiedCount} سجل طالب يحتوي على حقول مولّدة أو فارغة.\n\nهل تريد تحويلها جميعاً إلى عبارة «لا يوجد» بشكل منظم؟`)) {
      return;
    }
    setStudents(cleaned);
    localStorage.setItem('diyala_school_students', JSON.stringify(cleaned));
    window.dispatchEvent(new Event('school_data_updated'));
    alert(`✅ تم تنقية ${modifiedCount} سجل وتحويل الحقول المجهولة إلى «لا يوجد» بنجاح!`);
  };

  // Filtered and Sorted Students with Smart Arabic Search
  const filteredStudents = React.useMemo(() => {
    const query = normalizeForSearch(searchQuery);
    const queryWords = query ? query.split(' ').filter(Boolean) : [];

    const list = students.filter(s => {
      const isContinuing = !s.status || ['active', 'مستمر', 'muted', 'نشط'].includes(String(s.status).trim());
      if (activeTab === 'active' && !isContinuing) return false;
      if (activeTab === 'archive' && isContinuing) return false;

      if (onlyIncompleteFilter) {
        const hasMissing = isUnknownFieldValue(s.recordNumber) || isUnknownFieldValue(s.motherName);
        if (!hasMissing) return false;
      }

      // When searching by query, search globally across the current active/archive tab
      if (queryWords.length > 0) {
        const full = normalizeForSearch(`${s.firstName} ${s.secondName || ''} ${s.thirdName || ''} ${s.fourthName || ''} ${s.titleName || ''} ${s.fullName || ''} ${s.motherName || ''}`);
        const rec = (s.recordNumber || '').trim();
        const nat = (s.nationalCardNumber || '').trim();

        const matchesQuery = queryWords.every(w => full.includes(w)) || rec.includes(query) || nat.includes(query);
        return matchesQuery;
      }

      // If no query, filter by selected grade and section
      if (selectedGrade !== 'الكل' && s.currentGrade !== selectedGrade) return false;
      if (selectedSection !== 'الكل' && s.section !== selectedSection) return false;

      return true;
    });

    return list.sort((a, b) => {
      if (sortOption === 'record') {
        const rA = parseInt(a.recordNumber, 10) || 0;
        const rB = parseInt(b.recordNumber, 10) || 0;
        return rA - rB;
      }
      if (sortOption === 'marks') {
        const mA = a.marksHistory?.reduce((acc, m) => acc + (m.finalGrade || m.total || 0), 0) || 0;
        const mB = b.marksHistory?.reduce((acc, m) => acc + (m.finalGrade || m.total || 0), 0) || 0;
        return mB - mA;
      }
      const nameA = [a.firstName, a.secondName, a.thirdName, a.fourthName, a.titleName].filter(Boolean).join(' ').trim();
      const nameB = [b.firstName, b.secondName, b.thirdName, b.fourthName, b.titleName].filter(Boolean).join(' ').trim();
      return nameA.localeCompare(nameB, 'ar', { sensitivity: 'base' });
    });
  }, [students, activeTab, selectedGrade, selectedSection, searchQuery, sortOption, onlyIncompleteFilter]);

  const handleConfirmImportStudents = async (
    imported: Student[],
    targetGrade?: string,
    targetSection?: string,
    replaceExisting: boolean = true
  ) => {
    if (!imported || imported.length === 0) {
      alert('لم يتم العثور على أي طلاب للاستيراد.');
      return;
    }

    // Remove duplicate students based on normalized full name
    const seenNames = new Set<string>();
    const uniqueImported: Student[] = [];
    for (const student of imported) {
      const normalizedFullName = [student.firstName, student.secondName, student.thirdName, student.fourthName, student.titleName]
        .filter(Boolean)
        .join(' ')
        .trim()
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/\s+/g, ' ')
        .toLowerCase();
      
      if (normalizedFullName && !seenNames.has(normalizedFullName)) {
        seenNames.add(normalizedFullName);
        uniqueImported.push(student);
      }
    }
    
    // Log if duplicates were removed
    if (uniqueImported.length < imported.length) {
      console.log(`[Import] Removed ${imported.length - uniqueImported.length} duplicate students from import.`);
    }

    let updatedList: Student[];
    let replacedStudents: Student[] = [];

    if (replaceExisting) {
      if (targetGrade && targetSection) {
        // Replace only students in this specific grade & section
        replacedStudents = students.filter(s => s.currentGrade === targetGrade && s.section === targetSection);
        const others = students.filter(s => !(s.currentGrade === targetGrade && s.section === targetSection));
        updatedList = [...others, ...uniqueImported];
      } else {
        // Multi-section replace: group imported by (grade, section) pairs and replace existing for those pairs
        const importedPairs = new Set(uniqueImported.map(s => `${s.currentGrade || ''}:::${s.section || ''}`));
        replacedStudents = students.filter(s => importedPairs.has(`${s.currentGrade || ''}:::${s.section || ''}`));
        const others = students.filter(s => !importedPairs.has(`${s.currentGrade || ''}:::${s.section || ''}`));
        updatedList = [...others, ...uniqueImported];
      }
    } else {
      // Append without replacing - but also check against existing students
      const existingNames = new Set<string>();
      for (const s of students) {
        const normName = [s.firstName, s.secondName, s.thirdName, s.fourthName, s.titleName]
          .filter(Boolean)
          .join(' ')
          .trim()
          .replace(/[أإآ]/g, 'ا')
          .replace(/ة/g, 'ه')
          .replace(/ى/g, 'ي')
          .replace(/\s+/g, ' ')
          .toLowerCase();
        if (normName) existingNames.add(normName);
      }
      
      // Filter out students that already exist
      const newStudentsOnly = uniqueImported.filter(s => {
        const normName = [s.firstName, s.secondName, s.thirdName, s.fourthName, s.titleName]
          .filter(Boolean)
          .join(' ')
          .trim()
          .replace(/[أإآ]/g, 'ا')
          .replace(/ة/g, 'ه')
          .replace(/ى/g, 'ي')
          .replace(/\s+/g, ' ')
          .toLowerCase();
        return !existingNames.has(normName);
      });
      
      updatedList = [...students, ...newStudentsOnly];
    }

    // Preserve genuine record numbers without fabricating fake numbers for missing ones
    const seenRecs = new Set<string>();
    const seenIds = new Set<string>();
    updatedList = updatedList.map((s, idx) => {
      let rec = (s.recordNumber || '').trim();
      if (isUnknownFieldValue(rec)) {
        rec = UNKNOWN_FIELD_LABEL;
      } else {
        if (seenRecs.has(rec)) {
          rec = `${rec}-${s.section || idx + 1}`;
        }
        seenRecs.add(rec);
      }

      let id = (s.id || '').trim();
      if (!id || seenIds.has(id)) {
        id = generateUniqueStudentId();
      }
      seenIds.add(id);

      return {
        ...s,
        id,
        sequence: idx + 1,
        recordNumber: rec
      };
    });

    const { updated: codedUpdatedList } = ensureStudentCodes(updatedList);
    setStudents(codedUpdatedList);
    localStorage.setItem('diyala_school_students', JSON.stringify(codedUpdatedList));
    window.dispatchEvent(new Event('school_data_updated'));

    // Automatically focus on the imported section in the view!
    if (targetGrade && targetSection) {
      setSelectedGrade(targetGrade);
      setSelectedSection(targetSection);
    } else if (imported[0]?.currentGrade && imported[0]?.section) {
      setSelectedGrade(imported[0].currentGrade);
      setSelectedSection(imported[0].section);
    }

    // Auto Sync to Cloud immediately (Supabase)
    const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';
    if (replaceExisting && replacedStudents.length > 0) {
      const nextRecs = new Set(updatedList.map(s => String(s.recordNumber || '').trim()).filter(Boolean));
      const obsoleteRecs = replacedStudents
        .map(s => String(s.recordNumber || '').trim())
        .filter(rec => rec && !nextRecs.has(rec));
      if (obsoleteRecs.length > 0) {
        recordDesktopDeletedRecords(schoolId, obsoleteRecs);
      }
    }
    await quickSyncStudentsToSupabase(schoolId, updatedList);

    const duplicatesRemoved = imported.length - uniqueImported.length;
    const secCounts = uniqueImported.reduce((acc, s) => {
      const secKey = s.section || 'أ';
      acc[secKey] = (acc[secKey] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const secSummary = Object.entries(secCounts).map(([sec, count]) => `شعبة (${sec}): ${count} طالب`).join('، ');

    let alertMsg = `✅ تم الاستيراد بنجاح!
${targetSection ? `تم استيراد شعبة (${targetSection}) على حده، وفصلها وعرضها مباشرة في الواجهة.` : `تم استيراد ${uniqueImported.length} طالب بنجاح ومزامنتهم مع السحابة.`}

تفاصيل الشعب: ${secSummary}`;

    if (duplicatesRemoved > 0) {
      alertMsg += `\n\n⚠️ تم حذف ${duplicatesRemoved} طالب مكرر من البيانات المستوردة.`;
    }
    
    if (replaceExisting) {
      alertMsg += '\n• تم استبدال وتحديث السجل لمنع تكرار أو جمع الأسماء.';
    }

    alert(alertMsg);

    setShowImportModal(false);
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = await parseExcelFileForStudents(file, students.length + 1);
      if (imported.length > 0) {
        await handleConfirmImportStudents(imported, undefined, undefined, true);
      } else {
        alert('لم يتم العثور على سجلات صالحة في ملف الأكسل. يرجى التأكد من احتواء الملف على أعمدة الأسماء.');
      }
    } catch (err: any) {
      alert(`خطأ في معالجة ملف الأكسل: ${err.message}`);
    }
  };


  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setShowImportModal(false);
    setOcrImageFile(file);
    setOcrPreviewUrl(URL.createObjectURL(file));
    setShowOcrModal(true);
  };

  const handleImportRawText = async () => {
    if (!importRawText.trim()) {
      alert('يرجى لصق قائمة الأسماء أولاً.');
      return;
    }
    const imported = parseStudentsFromRawInput(importRawText, students.length + 1);
    if (imported.length > 0) {
      // Remove duplicates from imported list
      const seenNames = new Set<string>();
      const uniqueImported: Student[] = [];
      for (const student of imported) {
        const normalizedFullName = [student.firstName, student.secondName, student.thirdName, student.fourthName, student.titleName]
          .filter(Boolean)
          .join(' ')
          .trim()
          .replace(/[أإآ]/g, 'ا')
          .replace(/ة/g, 'ه')
          .replace(/ى/g, 'ي')
          .replace(/\s+/g, ' ')
          .toLowerCase();
        
        if (normalizedFullName && !seenNames.has(normalizedFullName)) {
          seenNames.add(normalizedFullName);
          uniqueImported.push(student);
        }
      }

      // Filter out students that already exist in the current list
      const existingNames = new Set<string>();
      for (const s of students) {
        const normName = [s.firstName, s.secondName, s.thirdName, s.fourthName, s.titleName]
          .filter(Boolean)
          .join(' ')
          .trim()
          .replace(/[أإآ]/g, 'ا')
          .replace(/ة/g, 'ه')
          .replace(/ى/g, 'ي')
          .replace(/\s+/g, ' ')
          .toLowerCase();
        if (normName) existingNames.add(normName);
      }
      
      const newStudentsOnly = uniqueImported.filter(s => {
        const normName = [s.firstName, s.secondName, s.thirdName, s.fourthName, s.titleName]
          .filter(Boolean)
          .join(' ')
          .trim()
          .replace(/[أإآ]/g, 'ا')
          .replace(/ة/g, 'ه')
          .replace(/ى/g, 'ي')
          .replace(/\s+/g, ' ')
          .toLowerCase();
        return !existingNames.has(normName);
      });

      const duplicatesRemoved = imported.length - newStudentsOnly.length;
      
      const { sanitized } = sanitizeStudents([...students, ...newStudentsOnly]);
      const updatedList = sanitized;
      setStudents(updatedList);
      localStorage.setItem('diyala_school_students', JSON.stringify(updatedList));
      window.dispatchEvent(new Event('school_data_updated'));
      
      const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';
      await quickSyncStudentsToSupabase(schoolId, updatedList);
      
      const secCounts = newStudentsOnly.reduce((acc, s) => {
        const secKey = s.section || 'أ';
        acc[secKey] = (acc[secKey] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      const secSummary = Object.entries(secCounts).map(([sec, count]) => `شعبة (${sec}): ${count} طالب`).join('، ');

      let alertMsg = `تم استيراد ${newStudentsOnly.length} طالب بنجاح ومزامنتهم مع السحابة!\n\nتفاصيل الشعب المستوردة:\n${secSummary}`;
      if (duplicatesRemoved > 0) {
        alertMsg += `\n\n⚠️ تم حذف ${duplicatesRemoved} طالب مكرر من البيانات المستوردة.`;
      }

      alert(alertMsg);
      setImportRawText('');
      setShowImportModal(false);
    } else {
      alert('لم يتم التعرف على بنية الأسماء. يرجى التأكد من وضع كل اسم في سطر منفصل.');
    }
  };

  const activeStudentsCount = students.filter(s => !s.status || ['active', 'مستمر', 'muted', 'نشط'].includes(String(s.status).trim())).length;
  const archivedStudentsCount = students.length - activeStudentsCount;

  const openAddStudentForm = () => {
    const activeGrade = selectedGrade !== 'الكل' ? selectedGrade : (students[0]?.currentGrade || 'الأول المتوسط');
    const activeSec = selectedSection !== 'الكل' ? selectedSection : 'أ';
    setNewStudent(createEmptyStudent(activeGrade, activeSec));
    setAddStudentFeedback(null);
    setAddModalFocusTrigger(c => c + 1);
    setShowAddStudentModal(true);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-5 space-y-5 dir-rtl">

      {/* Clean, Balanced Student Register Header & Unified Control Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        {/* Top Row: Title + Primary Balanced Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-black text-slate-900">سجل الطلبة والشعب الدراسية</h2>
              <p className="text-xs font-bold text-slate-500 mt-0.5">
                {config.schoolName || 'إدارة المدرسة'} • بيانات حقيقية بدون توليد وهمي (الحقل غير المدخل يُحفظ «لا يوجد»)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddStudentForm}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>إضافة طالب جديد</span>
            </button>

            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>استيراد Excel</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSectionDividerModal(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Split className="w-4 h-4 text-indigo-600" />
              <span>تقسيم الشعب</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPromotionModal(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Award className="w-4 h-4 text-amber-600" />
              <span>الترفيع السنوي</span>
            </button>

            {onOpenStudentCodes && (
              <button
                type="button"
                onClick={onOpenStudentCodes}
                className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                title="فتح بوابة توليد أكواد وباركود QR للطلبة وطباعة بطاقات A4"
              >
                <QrCode className="w-4 h-4" />
                <span>أكواد وباركود الطلبة 🎫</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowStudentPhotoBroadcastModal(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
              title="إرسال صورة جدول أو تحضير أو تبليغ مباشر إلى نافذة الطلاب"
            >
              <ImagePlus className="w-4 h-4" />
              <span>إرسال صورة للطلاب 📷</span>
            </button>
          </div>
        </div>

        {/* Middle Row: 4 Calm Uniform Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => { setActiveTab('active'); setOnlyIncompleteFilter(false); }}
            className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer flex items-center justify-between ${
              activeTab === 'active' && !onlyIncompleteFilter
                ? 'bg-indigo-50/70 border-indigo-400 shadow-xs'
                : 'bg-slate-50/60 hover:bg-slate-50 border-slate-200'
            }`}
          >
            <div>
              <div className="text-[11px] font-bold text-slate-500">الطلاب المستمرون</div>
              <div className="text-xl font-mono font-black text-slate-900 mt-0.5">{activeStudentsCount}</div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('archive'); setOnlyIncompleteFilter(false); }}
            className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer flex items-center justify-between ${
              activeTab === 'archive'
                ? 'bg-indigo-50/70 border-indigo-400 shadow-xs'
                : 'bg-slate-50/60 hover:bg-slate-50 border-slate-200'
            }`}
          >
            <div>
              <div className="text-[11px] font-bold text-slate-500">أرشيف الطلبة</div>
              <div className="text-xl font-mono font-black text-slate-900 mt-0.5">{archivedStudentsCount}</div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-slate-200/80 text-slate-700 flex items-center justify-center shrink-0">
              <Archive className="w-5 h-5" />
            </div>
          </button>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-500">الشعب / المعروض الآن</div>
              <div className="text-xl font-mono font-black text-emerald-700 mt-0.5">
                {sectionCards.length} <span className="text-xs text-slate-400 font-bold">/ {filteredStudents.length} طالب</span>
              </div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => { setActiveTab('active'); setOnlyIncompleteFilter(v => !v); }}
            className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer flex items-center justify-between ${
              onlyIncompleteFilter
                ? 'bg-amber-50 border-amber-400 shadow-xs'
                : 'bg-slate-50/60 hover:bg-slate-50 border-slate-200'
            }`}
            title="عرض الطلبة الذين لا تزال بعض حقولهم «لا يوجد» لإكمالها"
          >
            <div>
              <div className="text-[11px] font-bold text-slate-500">بيانات ناقصة («لا يوجد»)</div>
              <div className="text-xl font-mono font-black text-amber-700 mt-0.5">{incompleteStudentsCount}</div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </button>
        </div>

        {/* Bottom Row: Harmonious Unified Toolbar (Display Mode + Data Quality + Phone/Cloud Sync) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
          {/* Left group: View Switcher & Data Cleanup */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                  viewMode === 'table' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>جدول</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                  viewMode === 'cards' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>بطاقات</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCleanLegacyFakeData}
              className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              title="تحويل القيم الوهمية القديمة إلى «لا يوجد»"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>تنقية إلى «لا يوجد»</span>
            </button>
          </div>

          {/* Right group: Phone Changes Sync & Cloud Push */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPhoneChangeLogModal(true)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
                unseenPhoneChangesCount > 0
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
              }`}
              title="عرض سجل التعديلات والإضافات الواردة من هاتف المدير"
            >
              <Smartphone className="w-4 h-4" />
              <span>تغييرات الهاتف</span>
              <span className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] ${
                unseenPhoneChangesCount > 0 ? 'bg-white text-emerald-800' : 'bg-slate-200 text-slate-700'
              }`}>
                {unseenPhoneChangesCount > 0 ? `${unseenPhoneChangesCount} جديد` : phoneChangeLog.length}
              </span>
            </button>

            <button
              type="button"
              disabled={isPullingFromPhone}
              onClick={handlePullPhoneChanges}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
              title="سحب ومقارنة أي اسم تم تعديله أو إضافته من تطبيق الهاتف فوراً"
            >
              <CloudDownload className={`w-4 h-4 ${isPullingFromPhone ? 'animate-bounce' : ''}`} />
              <span>{isPullingFromPhone ? 'جاري السحب...' : 'سحب تعديلات الهاتف'}</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                const pre = await syncAndMergeAndroidPrincipalChanges(activeSchoolId, students);
                let listToPush = students;
                if (pre.hasChanges) {
                  listToPush = pre.mergedStudents;
                  setStudents(listToPush);
                  localStorage.setItem('diyala_school_students', JSON.stringify(listToPush));
                  window.dispatchEvent(new Event('school_data_updated'));
                }
                const res = await quickSyncStudentsToSupabase(activeSchoolId, listToPush);
                alert(res.success ? `✅ ${res.message}${pre.summary ? `\n${pre.summary}` : ''}` : `⚠️ ${res.message}`);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
            >
              <CloudUpload className="w-4 h-4 text-slate-200" />
              <span>رفع للسحابة ☁️</span>
            </button>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 absolute right-3 top-2.5 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="ابحث بالاسم الرباعي، اسم الأم، رقم القيد، أو البطاقة الموحدة..."
              className="w-full pr-10 pl-4 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 outline-none font-bold text-sm"
            />
          </div>
          {(selectedGrade !== 'الكل' || selectedSection !== 'الكل' || searchQuery || onlyIncompleteFilter) && (
            <button 
              onClick={() => { setSelectedGrade('الكل'); setSelectedSection('الكل'); setSearchQuery(''); setOnlyIncompleteFilter(false); }}
              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
              <span>إعادة ضبط</span>
            </button>
          )}
        </div>

        {/* Section Icons Grid (أيقونة لكل شعبة + أيقونة الكل) */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-slate-900">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>توزيع الشعب الدراسية (اضغط على الشعبة للفرز المباشر):</span>
            </div>
            
            {/* Sorting Controls */}
            <div className="flex items-center gap-1.5 text-xs font-bold bg-slate-50 p-1 rounded-xl border border-slate-200">
              <span className="text-slate-500 text-[11px] px-1">الفرز:</span>
              <button
                onClick={() => setSortOption('name')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  sortOption === 'name' ? 'bg-indigo-600 text-white font-black shadow-xs' : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                أبجدي (أ - ي)
              </button>
              <button
                onClick={() => setSortOption('record')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  sortOption === 'record' ? 'bg-indigo-600 text-white font-black shadow-xs' : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                رقم القيد
              </button>
              <button
                onClick={() => setSortOption('marks')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  sortOption === 'marks' ? 'bg-indigo-600 text-white font-black shadow-xs' : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                الدرجات
              </button>
            </div>
          </div>

          {/* Gallery of Section Badges */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {/* 1. All Sections Badge */}
            <button
              onClick={() => { setSelectedGrade('الكل'); setSelectedSection('الكل'); }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-black text-xs transition-all shadow-xs cursor-pointer border-2 ${
                selectedGrade === 'الكل' && selectedSection === 'الكل'
                  ? 'bg-gradient-to-r from-indigo-700 to-blue-700 text-white border-indigo-400 shadow-md scale-105'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
              }`}
            >
              <Users className="w-4 h-4 text-amber-400" />
              <span>الكل (كافة الشعب)</span>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
                selectedGrade === 'الكل' && selectedSection === 'الكل' ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-900'
              }`}>
                {students.filter(s => s.status === 'مستمر' || activeTab === 'archive').length}
              </span>
            </button>

            {/* 2. Distinct Grade + Section Badges */}
            {sectionCards.map(sec => {
              const isSelected = selectedGrade === sec.grade && selectedSection === sec.section;
              return (
                <button
                  key={sec.key}
                  onClick={() => { setSelectedGrade(sec.grade); setSelectedSection(sec.section); }}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-black text-xs transition-all shadow-xs cursor-pointer border-2 ${
                    isSelected
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white border-emerald-400 shadow-md scale-105'
                      : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
                  }`}
                >
                  <GraduationCap className={`w-4 h-4 ${isSelected ? 'text-amber-300' : 'text-emerald-600'}`} />
                  <span>{sec.grade} ({sec.section})</span>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                  }`}>
                    {sec.count} طالب
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Table / Cards View */}
      <StudentRosterTable
        activeTab={activeTab}
        viewMode={viewMode}
        filteredStudents={filteredStudents}
        recentPhoneChangesByStudent={recentPhoneChangesByStudent}
        onSelectDetail={setSelectedStudentForDetail}
        onSelectPrint={setSelectedStudentForPrint}
        onRestore={handleRestoreStudent}
        onUpdateStatus={handleUpdateStatus}
        onSelectTranscript={(s) => { setSelectedStudent(s); setShowTranscript(true); }}
        onUpdateStudent={(u) => {
          const updated = students.map(s => s.id === u.id ? u : s);
          setStudents(updated);
          localStorage.setItem('diyala_school_students', JSON.stringify(updated));
          window.dispatchEvent(new Event('school_data_updated'));
          const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';
          quickSyncStudentsToSupabase(schoolId, updated);
        }}
        onDeleteStudent={handleDeleteStudent}
      />

      {/* Modals */}
      <AddStudentModal
        isOpen={showAddStudentModal}
        onClose={() => {
          setShowAddStudentModal(false);
          setAddStudentFeedback(null);
        }}
        newStudent={newStudent}
        setNewStudent={setNewStudent}
        onSubmit={handleAddStudentSubmit}
        feedback={addStudentFeedback}
        focusTrigger={addModalFocusTrigger}
      />

      <StudentDetailModal
        student={selectedStudentForDetail}
        onClose={() => setSelectedStudentForDetail(null)}
        onUpdate={(u) => {
          const updated = students.map(s => s.id === u.id ? u : s);
          setStudents(updated);
          localStorage.setItem('diyala_school_students', JSON.stringify(updated));
          setSelectedStudentForDetail(u);
          const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';
          quickSyncStudentsToSupabase(schoolId, updated);
        }}
      />

      <PrintReportModal
        student={selectedStudentForPrint}
        config={config}
        onClose={() => setSelectedStudentForPrint(null)}
      />

      <OcrModal
        isOpen={showOcrModal}
        onClose={() => setShowOcrModal(false)}
        ocrPreviewUrl={ocrPreviewUrl}
        setOcrPreviewUrl={setOcrPreviewUrl}
        setOcrImageFile={setOcrImageFile}
        isOcrScanning={isOcrScanning}
        ocrExtractedStudents={ocrExtractedStudents}
        onScan={handleScanPaperSheet}
        onApply={handleApplyOcrGrades}
      />
      <ImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        importRawText={importRawText}
        setImportRawText={setImportRawText}
        onExcelUpload={handleExcelUpload}
        onImageUpload={handleImageUpload}
        onImportText={handleImportRawText}
        onImportStudents={handleConfirmImportStudents}
      />

      {/* Student Transcript Modal (v4.0 NEW) */}
      {selectedStudent && (
        <StudentTranscriptModal
          student={selectedStudent}
          isOpen={showTranscript}
          onClose={() => { setShowTranscript(false); setSelectedStudent(null); }}
        />
      )}

      {/* Promotion Modal */}
      <PromotionModal
        isOpen={showPromotionModal}
        onClose={() => setShowPromotionModal(false)}
        students={students}
        onExecutePromotion={handleExecutePromotion}
      />

      {/* Section Divider Modal */}
      <SectionDividerModal
        isOpen={showSectionDividerModal}
        onClose={() => setShowSectionDividerModal(false)}
        students={students}
        setStudents={setStudents}
      />

      {/* نافذة إرسال صورة (جدول / تحضير) وتبليغات مباشرة إلى نافذة الطلاب */}
      <DirectivesModal
        isOpen={showStudentPhotoBroadcastModal}
        onClose={() => setShowStudentPhotoBroadcastModal(false)}
        schoolId={activeSchoolId}
        defaultTargetRole="students"
      />

      {/* سجل التغييرات الواردة من الهاتف (Phone Changes Log Modal) */}
      {showPhoneChangeLogModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4" dir="rtl">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border-2 border-emerald-600 overflow-hidden max-h-[85vh] flex flex-col">
            <div className="bg-gradient-to-l from-emerald-800 to-emerald-700 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-md">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black">سجل التغييرات الواردة من هاتف المدير</h3>
                  <p className="text-[11px] text-emerald-100 font-bold">
                    يعرض كل اسم تم تعديله أو إضافته أو حذفه من تطبيق الأندرويد مع مقارنة الاسم السابق والجديد
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPhoneChangeLogModal(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isPullingFromPhone}
                  onClick={handlePullPhoneChanges}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <CloudDownload className="w-4 h-4" />
                  <span>{isPullingFromPhone ? 'جاري الفحص والسحب...' : 'فحص وسحب أحدث التعديلات الآن'}</span>
                </button>
                {unseenPhoneChangesCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      markPrincipalChangeLogSeen(activeSchoolId);
                      setPhoneChangeLog(getPrincipalChangeLog(activeSchoolId));
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-xs font-black flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCheck className="w-4 h-4" />
                    <span>تحديد الكل كمقروء</span>
                  </button>
                )}
              </div>
              {phoneChangeLog.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirm('هل تريد تفريغ قائمة إشعارات التغييرات السابقة؟ (لن يتأثر سجل الطلاب)')) {
                      clearPrincipalChangeLog(activeSchoolId);
                      setPhoneChangeLog([]);
                    }
                  }}
                  className="text-xs font-black text-rose-600 hover:text-rose-800 cursor-pointer"
                >
                  مسح السجل
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-100/60">
              {phoneChangeLog.length === 0 ? (
                <div className="text-center py-12 space-y-2">
                  <History className="w-10 h-10 text-slate-400 mx-auto" />
                  <p className="text-sm font-black text-slate-700">لا توجد تغييرات مسجّلة من الهاتف حتى الآن</p>
                  <p className="text-xs font-bold text-slate-500">
                    اضغط على «فحص وسحب أحدث التعديلات الآن» لمقارنة سجل الحاسوب مع أحدث الأسماء المحفوظة على الهاتف والسحابة فوراً.
                  </p>
                </div>
              ) : (
                phoneChangeLog.map(entry => {
                  const dateStr = new Date(entry.timestamp).toLocaleString('ar-IQ', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  });
                  return (
                    <div
                      key={entry.id}
                      className={`rounded-2xl p-3.5 border-2 bg-white shadow-xs space-y-2 ${
                        entry.seen ? 'border-slate-200' : 'border-emerald-400 bg-emerald-50/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-black ${
                            entry.type === 'updated'
                              ? 'bg-blue-100 text-blue-900'
                              : entry.type === 'added'
                                ? 'bg-emerald-100 text-emerald-900'
                                : entry.type === 'deleted'
                                  ? 'bg-rose-100 text-rose-900'
                                  : 'bg-amber-100 text-amber-900'
                          }`}>
                            {entry.type === 'updated' ? '✏️ تعديل اسم / صف' : entry.type === 'added' ? '➕ طالب جديد' : entry.type === 'deleted' ? '🗑️ حذف طالب' : '📅 تحديث جدول'}
                          </span>
                          {!entry.seen && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-black">جديد</span>
                          )}
                          <span className="text-[10.5px] font-bold text-slate-500">{entry.source}</span>
                        </div>
                        <span className="text-[10.5px] font-mono font-bold text-slate-500">{dateStr}</span>
                      </div>

                      {entry.type === 'updated' ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs font-black bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                          <span className="text-rose-700 line-through">{entry.oldName}</span>
                          <ArrowLeft className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="text-emerald-800">{entry.newName}</span>
                          {(entry.newGrade || entry.newSection) && (
                            <span className="mr-auto px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[10.5px] text-slate-700">
                              {entry.newGrade} ({entry.newSection})
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs font-black text-slate-900 bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex items-center justify-between">
                          <span>{entry.newName || entry.oldName}</span>
                          {(entry.newGrade || entry.oldGrade) && (
                            <span className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[10.5px] text-slate-700">
                              {entry.newGrade || entry.oldGrade} ({entry.newSection || entry.oldSection})
                            </span>
                          )}
                        </div>
                      )}

                      {entry.newName && entry.type !== 'deleted' && entry.type !== 'schedule' && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery(entry.newName || '');
                              setSelectedGrade('الكل');
                              setSelectedSection('الكل');
                              setOnlyIncompleteFilter(false);
                              setShowPhoneChangeLogModal(false);
                            }}
                            className="text-[11px] font-black text-emerald-700 hover:text-emerald-900 cursor-pointer"
                          >
                            عرض الطالب في الجدول ←
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
