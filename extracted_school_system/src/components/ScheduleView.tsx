import React, { useState, useEffect } from 'react';
import { DayScheduleMap, ClassScheduleRow, DayOfWeek, AppConfig, ScheduleCell } from '../types';
import { 
  Calendar, 
  Clock, 
  Plus, 
  Trash2, 
  Edit3, 
  Check, 
  X, 
  Sparkles, 
  Volume2, 
  Info,
  SlidersHorizontal,
  BellRing,
  Printer,
  CloudUpload,
  Loader2,
  Wand2,
  CheckCircle2
} from 'lucide-react';
import { PrintPreviewModal } from './PrintPreviewModal';
import { Portal } from './common/Portal';
import { getSupabase } from '../utils/supabaseClient';
import { generateSmartFairSchedule, sanitizeAndRepairSections, checkScheduleCollisions, DAYS_OF_WEEK, LESSON_KEYS, LESSON_LABELS } from '../utils/scheduleSolver';
import { sortSectionsList, findBestTeacherForSubjectAndSection, isExemptStaff } from '../utils/syncEngine';
import { SmartScheduleSection, SectionSubjectAssignment, StaffMember, Student } from '../types';

export const COMMON_SCHEDULE_SUBJECTS = [
  'التربية الإسلامية',
  'اللغة العربية',
  'اللغة الانكليزية',
  'الرياضيات',
  'الكيمياء',
  'الفيزياء',
  'الأحياء',
  'الاجتماعيات',
  'التربية الأخلاقية',
  'النشاط البدني',
  'التربية الفنية',
  'العلوم',
  'الحاسوب',
  'شاغر / نشاط حر'
];

interface ScheduleViewProps {
  scheduleMap: DayScheduleMap;
  setScheduleMap: React.Dispatch<React.SetStateAction<DayScheduleMap>>;
  config: AppConfig;
  setConfig?: React.Dispatch<React.SetStateAction<AppConfig>>;
  staffList?: StaffMember[];
  setStaffList?: React.Dispatch<React.SetStateAction<StaffMember[]>>;
  students?: Student[];
  onOpenSmartGenerator?: () => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  scheduleMap,
  setScheduleMap,
  config,
  setConfig,
  staffList = [],
  setStaffList,
  students = [],
  onOpenSmartGenerator
}) => {
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('الأحد');
  const [activeSlotIndex, setActiveSlotIndex] = useState<number | null>(null);
  const [scheduleNow, setScheduleNow] = useState(() => new Date());
  const [editingCell, setEditingCell] = useState<{
    rowId: string;
    lessonKey: keyof ClassScheduleRow['lessons'];
  } | null>(null);

  const [cellForm, setCellForm] = useState<ScheduleCell>({
    subject: '',
    teacherName: '',
    isOff: false
  });
  const [showCoverTeacherBox, setShowCoverTeacherBox] = useState(false);
  const [customCoverTeacherName, setCustomCoverTeacherName] = useState('');

  const [showAddRowModal, setShowAddRowModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showPrintPreviewModal, setShowPrintPreviewModal] = useState(false);
  const [showTimingsModal, setShowTimingsModal] = useState(false);
  const [tempLessonDurations, setTempLessonDurations] = useState<number[]>(() => {
    return config.customLessonDurations && config.customLessonDurations.length === 6
      ? [...config.customLessonDurations]
      : [Number(config.lessonDurationMinutes) || 45, Number(config.lessonDurationMinutes) || 45, Number(config.lessonDurationMinutes) || 45, Number(config.lessonDurationMinutes) || 45, Number(config.lessonDurationMinutes) || 45, Number(config.lessonDurationMinutes) || 45];
  });
  const [tempBreakDurations, setTempBreakDurations] = useState<number[]>(() => {
    return config.customBreakDurations && config.customBreakDurations.length === 5
      ? [...config.customBreakDurations]
      : [Number(config.breakDurationMinutes) || 10, Number(config.breakDurationMinutes) || 10, Number(config.breakDurationMinutes) || 10, Number(config.breakDurationMinutes) || 10, Number(config.breakDurationMinutes) || 10];
  });
  const [timingSaveSuccessMsg, setTimingSaveSuccessMsg] = useState('');
  const [isUploadingSchedule, setIsUploadingSchedule] = useState(false);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState('');
  const [newRowGrade, setNewRowGrade] = useState('الصف الأول');
  const [newRowSection, setNewRowSection] = useState('أ');
  const [newRowTeacher, setNewRowTeacher] = useState('أ. أستاذ المادة');

  const handleUploadScheduleToCloud = async () => {
    setIsUploadingSchedule(true);
    setUploadSuccessMsg('');
    try {
      const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';
      const client = getSupabase(schoolId);

      // 1. Save locally to localStorage
      localStorage.setItem('diyala_school_schedule', JSON.stringify(scheduleMap));

      const enrichedScheduleMap = {
        ...scheduleMap,
        _timing: {
          schoolStartHour: config.schoolStartHour || '08:00',
          lessonDurationMinutes: Number(config.lessonDurationMinutes) || 45,
          breakDurationMinutes: Number(config.breakDurationMinutes) || 10,
          customLessonDurations: config.customLessonDurations || [45, 45, 45, 45, 45, 45],
          customBreakDurations: config.customBreakDurations || [10, 10, 10, 10, 10]
        }
      };

      // 2. Direct upsert to Supabase (schedules schema uses id = schoolId, schedule_map, updated_at)
      const { error } = await client.from('schedules').upsert({
        id: schoolId,
        schedule_map: enrichedScheduleMap,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id', ignoreDuplicates: false });

      if (error) {
        throw error;
      }

      setUploadSuccessMsg('تم رفع وحفظ جدول الحصص الأسبوعي إلى السحابة بنجاح! 🚀');
      setTimeout(() => setUploadSuccessMsg(''), 5000);
    } catch (e: any) {
      alert('فشل في رفع الجدول للسحابة: ' + (e.message || 'تأكد من الاتصال بالإنترنت'));
    } finally {
      setIsUploadingSchedule(false);
    }
  };

  // Schedule Custom Names State
  const [customLessonNames, setCustomLessonNames] = useState<{ [key: string]: string }>({
    lesson1: 'الدرس الأول',
    lesson2: 'الدرس الثاني',
    lesson3: 'الدرس الثالث',
    lesson4: 'الدرس الرابع',
    lesson5: 'الدرس الخامس',
    lesson6: 'الدرس السادس',
  });

  const [replaceOldTeacher, setReplaceOldTeacher] = useState('');
  const [replaceNewTeacher, setReplaceNewTeacher] = useState('');
  const [replaceStatus, setReplaceStatus] = useState('');
  const [isDirectGenerating, setIsDirectGenerating] = useState(false);
  const [directSuccessMsg, setDirectSuccessMsg] = useState('');

  // ⚡ Direct Smart Auto-Generation and Instant Saving (التوليد الآلي المباشر والحفظ في جدول الحصص)
  const handleDirectAutoGenerateAndSave = async () => {
    setIsDirectGenerating(true);
    setDirectSuccessMsg('');
    // Yield execution to allow React UI to immediately paint the loading indicator
    await new Promise(resolve => setTimeout(resolve, 60));

    try {
      const activeSchoolId = config.schoolId || localStorage.getItem('diyala_school_id') || '';
      if (!activeSchoolId) {
        throw new Error('يرجى تحديد أو ربط المدرسة أولاً قبل توليد وحفظ الجدول');
      }

      // 1. Gather sections from existing saved smart sections, or discover dynamically from students/schedule
      let candidateSections: SmartScheduleSection[] = [];
      try {
        const savedSecs = localStorage.getItem('diyala_smart_schedule_sections');
        if (savedSecs) {
          const parsed = JSON.parse(savedSecs);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const { repaired } = sanitizeAndRepairSections(parsed);
            candidateSections = sortSectionsList(repaired);
          }
        }
      } catch {}

      // If no saved smart sections, discover from students or scheduleMap
      if (candidateSections.length === 0) {
        const studentSectionMap = new Map<string, { grade: string; section: string }>();
        if (students && students.length > 0) {
          students.forEach(s => {
            if (s.currentGrade && s.section) {
              const rawGrade = s.currentGrade.trim();
              const cleanGrade = rawGrade.startsWith('الصف') ? rawGrade : `الصف ${rawGrade}`;
              const cleanSec = s.section.trim();
              const key = `${cleanGrade}_${cleanSec}`;
              if (!studentSectionMap.has(key)) {
                studentSectionMap.set(key, { grade: cleanGrade, section: cleanSec });
              }
            }
          });
        }

        if (studentSectionMap.size === 0 && scheduleMap) {
          DAYS_OF_WEEK.forEach(day => {
            (scheduleMap[day] || []).forEach(row => {
              if (row.grade && row.section) {
                const rawGrade = row.grade.trim();
                const cleanGrade = rawGrade.startsWith('الصف') ? rawGrade : `الصف ${rawGrade}`;
                const cleanSec = row.section.trim();
                const key = `${cleanGrade}_${cleanSec}`;
                if (!studentSectionMap.has(key)) {
                  studentSectionMap.set(key, { grade: cleanGrade, section: cleanSec });
                }
              }
            });
          });
        }

        const discovered = sortSectionsList(Array.from(studentSectionMap.values()));
        if (discovered.length === 0) {
          alert('لم يتم العثور على أي صفوف أو شعب في سجل الطلاب أو الجدول الحالي. يرجى إضافة صفوف وشعب أولاً.');
          setIsDirectGenerating(false);
          return;
        }

        // Standard Ministry Template for intermediate schools (29 academic + 1 Thursday 6th Activity/Vacant = 30)
        const STANDARD_TEMPLATE = [
          { name: 'التربية الإسلامية', quota: 2 },
          { name: 'اللغة العربية', quota: 5 },
          { name: 'اللغة الانكليزية', quota: 5 },
          { name: 'الرياضيات', quota: 5 },
          { name: 'الكيمياء', quota: 2 },
          { name: 'الفيزياء', quota: 2 },
          { name: 'الأحياء', quota: 2 },
          { name: 'الاجتماعيات', quota: 4 },
          { name: 'التربية الأخلاقية', quota: 1 },
          { name: 'النشاط البدني', quota: 1 },
          { name: 'التربية الفنية', quota: 1 },
          { name: 'شاغر / نشاط حر', quota: 1 },
        ];

        candidateSections = discovered.map((item, idx) => ({
          id: `sec-direct-${Date.now()}-${idx}`,
          grade: item.grade,
          section: item.section,
          subjects: STANDARD_TEMPLATE.map((tmpl, sIdx) => {
            if (tmpl.name.includes('شاغر') || tmpl.name.includes('نشاط')) {
              return {
                id: `sub-${idx}-${sIdx}`,
                subjectName: tmpl.name,
                teacherName: 'شاغر',
                weeklyLessons: tmpl.quota
              };
            }

            // Match teacher strictly by specialization and section from staff register, excluding mufarragh
            const assignedTeacher = findBestTeacherForSubjectAndSection(
              item.grade,
              item.section,
              tmpl.name,
              staffList
            );

            return {
              id: `sub-${idx}-${sIdx}`,
              subjectName: tmpl.name,
              teacherName: assignedTeacher,
              weeklyLessons: tmpl.quota
            };
          })
        }));
      }

      // 2. Run smart fair solver with full charter rules
      const freshSeed = Date.now() + Math.random() * 100000;
      const result = generateSmartFairSchedule(candidateSections, 500, freshSeed);

      if (!result.success) {
        if (result.errorMsg && result.collisions.length === 0) {
          alert(`⚠️ ${result.errorMsg}`);
          setIsDirectGenerating(false);
          return;
        }
        if (result.collisions.length > 0) {
          if (!confirm(`⚠️ تم توليد الجدول مع (${result.collisions.length}) تضارب في أنصبة بعض المعلمين. هل ترغب في اعتماده وحفظه الآن؟`)) {
            setIsDirectGenerating(false);
            return;
          }
        }
      }

      // 3. Adopt directly to state and local storage
      setScheduleMap(result.scheduleMap);
      localStorage.setItem('diyala_school_schedule', JSON.stringify(result.scheduleMap));

      // 4. Update Staff assignments & teaching quotas automatically (excluding exempt/mufarragh staff)
      if (staffList && staffList.length > 0 && setStaffList) {
        const updatedStaffList = staffList.map(staff => {
          if (isExemptStaff(staff)) {
            // المفرغ إدارياً يبقى محافظاً على نصابه (0) وتفريغه دون أي تغيير
            return staff;
          }

          let totalLessons = 0;
          const classesSet = new Set<string>();
          const subjectsSet = new Set<string>();

          DAYS_OF_WEEK.forEach(day => {
            const rows = result.scheduleMap[day] || [];
            rows.forEach(row => {
              LESSON_KEYS.forEach(lk => {
                const cell = row.lessons[lk];
                if (cell && !cell.isOff && cell.teacherName) {
                  const sName = (staff.fullName || `${staff.firstName} ${staff.secondName}`).trim().toLowerCase();
                  const cName = cell.teacherName.trim().toLowerCase();
                  if (cName.includes(sName) || sName.includes(cName)) {
                    totalLessons++;
                    classesSet.add(`${row.grade} (${row.section})`);
                    if (cell.subject) subjectsSet.add(cell.subject);
                  }
                }
              });
            });
          });

          if (totalLessons > 0 || classesSet.size > 0) {
            return {
              ...staff,
              teachingQuota: totalLessons,
              classesTaught: Array.from(classesSet),
              actualSubjectTaught: Array.from(subjectsSet)[0] || staff.actualSubjectTaught || staff.specialization
            };
          }
          return staff;
        });

        setStaffList(updatedStaffList);
        localStorage.setItem('diyala_school_staff', JSON.stringify(updatedStaffList));
      }

      // 5. Direct Cloud Sync to Supabase
      try {
        const client = getSupabase(activeSchoolId);
        const enrichedDirectMap = {
          ...result.scheduleMap,
          _timing: {
            schoolStartHour: config.schoolStartHour || '08:00',
            lessonDurationMinutes: Number(config.lessonDurationMinutes) || 45,
            breakDurationMinutes: Number(config.breakDurationMinutes) || 10,
            customLessonDurations: config.customLessonDurations || [45, 45, 45, 45, 45, 45],
            customBreakDurations: config.customBreakDurations || [10, 10, 10, 10, 10]
          }
        };
        await client.from('schedules').upsert({
          id: activeSchoolId,
          schedule_map: enrichedDirectMap,
          updated_at: new Date().toISOString()
        }, { onConflict: 'id', ignoreDuplicates: false });
      } catch (err) {
        console.warn('Could not sync to cloud in background:', err);
      }

      setDirectSuccessMsg('تم التوليد الآلي المباشر للجدول المدرسي وحفظه وتحديث أنصبة الكادر بنجاح! ⚡');
      setTimeout(() => setDirectSuccessMsg(''), 6000);
    } catch (e: any) {
      alert('حدث خطأ أثناء التوليد الآلي المباشر: ' + (e?.message || 'يرجى المحاولة مجدداً'));
    } finally {
      setIsDirectGenerating(false);
    }
  };

  const daysList: DayOfWeek[] = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];

  // Current day's rows
  const currentDayRows: ClassScheduleRow[] = sortSectionsList<ClassScheduleRow>(scheduleMap[selectedDay] || []);

  // Calculate start and end times for all 6 lesson slots & breaks in 12-Hour format (ص/م)
  const calculateSlotTimings = () => {
    const timings: { type: 'lesson' | 'break'; name: string; start: string; end: string; slotNum?: number; dur?: number; startMin: number; endMin: number }[] = [];
    
    const [startH, startM] = (config.schoolStartHour || '08:00').split(':').map(Number);
    let currentTotalMinutes = (startH || 8) * 60 + (startM || 0);

    const formatTime12 = (totalMin: number) => {
      let h = Math.floor(totalMin / 60);
      const m = totalMin % 60;
      const period = h >= 12 ? 'م' : 'ص';
      h = h % 12;
      if (h === 0) h = 12;
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')} ${period}`;
    };

    const getLessonDur = (idx: number) => {
      if (config.customLessonDurations && config.customLessonDurations[idx] !== undefined && Number(config.customLessonDurations[idx]) > 0) {
        return Number(config.customLessonDurations[idx]);
      }
      return Number(config.lessonDurationMinutes) || 45;
    };

    const getBreakDur = (idx: number) => {
      if (config.customBreakDurations && config.customBreakDurations[idx] !== undefined) {
        const n = Number(config.customBreakDurations[idx]);
        // Guard against NaN/invalid values so the break slot is never dropped (prevents header column shift)
        return Number.isFinite(n) ? Math.max(0, n) : (Number(config.breakDurationMinutes) || 0);
      }
      return Number(config.breakDurationMinutes) || 10;
    };

    for (let i = 1; i <= 6; i++) {
      // Lesson
      const lDur = getLessonDur(i - 1);
      const lessonStart = formatTime12(currentTotalMinutes);
      currentTotalMinutes += lDur;
      const lessonEnd = formatTime12(currentTotalMinutes);

      timings.push({
        type: 'lesson',
        name: `الدرس ${i}`,
        start: lessonStart,
        end: lessonEnd,
        startMin: currentTotalMinutes - lDur, endMin: currentTotalMinutes, slotNum: i
      });

      // Break (after lessons 1 to 5)
      if (i < 6) {
        const bDur = getBreakDur(i - 1);
        if (true) {
          const breakStart = formatTime12(currentTotalMinutes);
          currentTotalMinutes += bDur;
          const breakEnd = formatTime12(currentTotalMinutes);

          timings.push({
            type: 'break',
            name: bDur === 0 ? 'دمج' : `${bDur} د`,
            dur: bDur,
            start: breakStart,
            end: breakEnd, startMin: currentTotalMinutes - bDur, endMin: currentTotalMinutes
          });
        }
      }
    }

    return timings;
  };

  const slotTimings = calculateSlotTimings();
  const activeTiming = activeSlotIndex === null ? null : slotTimings[activeSlotIndex];
  const activeRemainingSeconds = activeTiming
    ? Math.max(0, Math.floor(activeTiming.endMin * 60 - (scheduleNow.getHours() * 3600 + scheduleNow.getMinutes() * 60 + scheduleNow.getSeconds())))
    : 0;
  const activeTotalSeconds = activeTiming ? Math.max(1, (activeTiming.endMin - activeTiming.startMin) * 60) : 1;
  const activeProgressPct = activeTiming
    ? Math.max(0, Math.min(100, Math.round(((activeTotalSeconds - activeRemainingSeconds) / activeTotalSeconds) * 100)))
    : 0;
  const isFinalFiveMins = Boolean(activeTiming && activeRemainingSeconds > 0 && activeRemainingSeconds <= 300);

  const firstSlotStartSec = (slotTimings[0]?.startMin ?? 8 * 60) * 60;
  const lastSlotEndSec = (slotTimings[slotTimings.length - 1]?.endMin ?? 13 * 60) * 60;
  const currentSecOfDay = scheduleNow.getHours() * 3600 + scheduleNow.getMinutes() * 60 + scheduleNow.getSeconds();
  const isBeforeSchoolDay = activeSlotIndex === null && currentSecOfDay < firstSlotStartSec;
  const secondsUntilNextStart = isBeforeSchoolDay
    ? Math.max(0, firstSlotStartSec - currentSecOfDay)
    : Math.max(0, (24 * 3600 - currentSecOfDay) + firstSlotStartSec);

  const formatScheduleCountdown = (seconds: number) =>
    `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const formatHoursMinutesAr = (seconds: number) => {
    const totalMins = Math.max(0, Math.ceil(seconds / 60));
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return hrs > 0 ? `${hrs} س و ${String(mins).padStart(2, '0')} د` : `${mins} دقيقة`;
  };

  const activeLessonDisplayTitle = (() => {
    if (activeSlotIndex === null || !activeTiming) {
      return isBeforeSchoolDay ? 'قبل بداية الدوام الرسمي' : 'انتهى الدوام الرسمي اليوم';
    }
    if (activeTiming.type === 'break') {
      const breakIdx = Math.floor(activeSlotIndex / 2) + 1;
      return `الفرصة بعد الدرس ${breakIdx}`;
    }
    const lessonIdx = Math.floor(activeSlotIndex / 2) + 1;
    const key = `lesson${lessonIdx}`;
    return customLessonNames[key] || `الدرس ${lessonIdx}`;
  })();

  // Determine active slot based on system clock
  useEffect(() => {
    const checkActiveSlot = () => {
      const now = new Date();
      setScheduleNow(now);
      const currentMin = now.getHours() * 60 + now.getMinutes();

      let activeIdx: number | null = null;

      slotTimings.forEach((slot, idx) => {
        // 12h labels (ص/م) are display-only; use numeric minutes for comparisons
        if (slot.endMin <= slot.startMin) return; // merged (0-min) break
        const startTotal = slot.startMin;
        const endTotal = slot.endMin;

        if (currentMin >= startTotal && currentMin < endTotal) {
          activeIdx = idx;
        }
      });

      setActiveSlotIndex(activeIdx);
    };

    checkActiveSlot();
    const interval = setInterval(checkActiveSlot, 1000);
    return () => clearInterval(interval);
  }, [config]);

  // Open Cell Editor
  const handleEditCell = (rowId: string, lessonKey: keyof ClassScheduleRow['lessons']) => {
    const row = currentDayRows.find(r => r.id === rowId);
    if (!row) return;

    const cell = row.lessons[lessonKey] as ScheduleCell;
    if (cell) {
      setCellForm({ ...cell });
      setShowCoverTeacherBox(false);
      setCustomCoverTeacherName('');
      setEditingCell({ rowId, lessonKey });
    }
  };

  // Save Cell Edit
  const handleSaveCell = async () => {
    if (!editingCell) return;

    const currentDayKey = selectedDay;
    const dayRows = scheduleMap[currentDayKey] ? [...scheduleMap[currentDayKey]] : [];
    const updatedRows = dayRows.map(row => {
      if (row.id === editingCell.rowId) {
        const cleanSubject = cellForm.subject.trim();
        const cleanTeacher = cellForm.teacherName.trim();
        // Type 1 Vacancy (Full Off: no subject & no teacher)
        const isFullVacantOff = Boolean(cellForm.isOff || !cleanSubject || cleanSubject.includes('شاغر'));
        // Type 2 Vacancy (Subject exists in schedule, but NO teacher assigned -> Urgent Need!)
        const isTeacherOnlyVacant = !isFullVacantOff && (!cleanTeacher || cleanTeacher === 'شاغر' || cleanTeacher === 'شاغر (بلا أستاذ)');
        const matchedStaffObj = !isFullVacantOff && !isTeacherOnlyVacant
          ? staffList.find(s => (s.fullName || `${s.firstName} ${s.secondName} ${s.thirdName || ''}`).trim() === cleanTeacher)
          : undefined;
        return {
          ...row,
          lessons: {
            ...row.lessons,
            [editingCell.lessonKey]: {
              subject: isFullVacantOff ? 'شاغر / نشاط حر' : cleanSubject,
              teacherName: isFullVacantOff ? 'شاغر' : (isTeacherOnlyVacant ? 'شاغر (بلا أستاذ)' : cleanTeacher),
              teacherCode: isFullVacantOff || isTeacherOnlyVacant ? undefined : (cellForm.teacherCode || matchedStaffObj?.staffCode),
              isOff: isFullVacantOff
            }
          }
        };
      }
      return row;
    });

    const updatedScheduleMap: DayScheduleMap = {
      ...scheduleMap,
      [currentDayKey]: updatedRows
    };

    // 1. Update State
    setScheduleMap(updatedScheduleMap);

    // 2. Persist IMMEDIATELY to localStorage
    localStorage.setItem('diyala_school_schedule', JSON.stringify(updatedScheduleMap));

    // 3. Recalculate and update Staff Quotas & Assignments
    if (staffList && staffList.length > 0 && setStaffList) {
      const updatedStaffList = staffList.map(staff => {
        let totalLessons = 0;
        const classesSet = new Set<string>();
        const subjectsSet = new Set<string>();

        DAYS_OF_WEEK.forEach(day => {
          const rows = updatedScheduleMap[day] || [];
          rows.forEach(row => {
            LESSON_KEYS.forEach(lk => {
              const cell = row.lessons[lk];
              if (cell && !cell.isOff && cell.teacherName) {
                const sName = (staff.fullName || `${staff.firstName} ${staff.secondName}`).trim().toLowerCase();
                const cName = cell.teacherName.trim().toLowerCase();
                if (cName.includes(sName) || sName.includes(cName)) {
                  totalLessons++;
                  classesSet.add(`${row.grade} (${row.section})`);
                  if (cell.subject) subjectsSet.add(cell.subject);
                }
              }
            });
          });
        });

        if (totalLessons > 0 || classesSet.size > 0) {
          return {
            ...staff,
            teachingQuota: totalLessons,
            classesTaught: Array.from(classesSet),
            actualSubjectTaught: Array.from(subjectsSet)[0] || staff.actualSubjectTaught || staff.specialization
          };
        }
        return staff;
      });

      setStaffList(updatedStaffList);
      localStorage.setItem('diyala_school_staff', JSON.stringify(updatedStaffList));
    }

    // 4. Background Cloud Sync to Supabase
    try {
      const schoolId = config.schoolId || localStorage.getItem('diyala_school_id') || 'school_01';
      const client = getSupabase(schoolId);
      const enrichedUpdateMap = {
        ...updatedScheduleMap,
        _timing: {
          schoolStartHour: config.schoolStartHour || '08:00',
          lessonDurationMinutes: Number(config.lessonDurationMinutes) || 45,
          breakDurationMinutes: Number(config.breakDurationMinutes) || 10,
          customLessonDurations: config.customLessonDurations || [45, 45, 45, 45, 45, 45],
          customBreakDurations: config.customBreakDurations || [10, 10, 10, 10, 10]
        }
      };
      await client.from('schedules').upsert({
        id: schoolId,
        schedule_map: enrichedUpdateMap,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id', ignoreDuplicates: false });
    } catch (err) {
      console.warn('Could not sync cell edit to cloud:', err);
    }

    setEditingCell(null);
    setUploadSuccessMsg('تم حفظ وتثبيت تعديل الحصة وتحديث أنصبة الكادر بنجاح! 💾');
    setTimeout(() => setUploadSuccessMsg(''), 4000);
  };

  // Add new Class Row
  const handleAddRow = (e: React.FormEvent) => {
    e.preventDefault();
    const newRow: ClassScheduleRow = {
      id: `row-${Date.now()}`,
      grade: newRowGrade,
      section: newRowSection,
      teacherInCharge: newRowTeacher,
      lessons: {
        lesson1: { subject: 'مادة جديدة', teacherName: 'أستاذ المادة', isOff: false },
        lesson2: { subject: 'مادة جديدة', teacherName: 'أستاذ المادة', isOff: false },
        lesson3: { subject: 'مادة جديدة', teacherName: 'أستاذ المادة', isOff: false },
        lesson4: { subject: 'مادة جديدة', teacherName: 'أستاذ المادة', isOff: false },
        lesson5: { subject: 'مادة جديدة', teacherName: 'أستاذ المادة', isOff: false },
        lesson6: { subject: 'مادة جديدة', teacherName: 'أستاذ المادة', isOff: false }
      }
    };

    setScheduleMap(prev => ({
      ...prev,
      [selectedDay]: sortSectionsList<ClassScheduleRow>([...(prev[selectedDay] || []), newRow])
    }));

    setShowAddRowModal(false);
  };

  // Delete Row
  const handleDeleteRow = (rowId: string) => {
    if (confirm('هل أنت تأكد من حذف هذا الصف من الجدول؟')) {
      setScheduleMap(prev => ({
        ...prev,
        [selectedDay]: (prev[selectedDay] || []).filter(r => r.id !== rowId)
      }));
    }
  };

  // Compute Teacher Quota / Load for active day
  const teacherLoadMap: { [teacher: string]: number } = {};
  currentDayRows.forEach(row => {
    Object.values(row.lessons).forEach(val => {
      if (typeof val === 'object' && val && 'teacherName' in val) {
        const cell = val as ScheduleCell;
        if (!cell.isOff && cell.teacherName) {
          const clean = cleanTeacherName(cell.teacherName);
          if (clean && clean !== 'شاغر' && clean !== 'مفرغ') {
            teacherLoadMap[clean] = (teacherLoadMap[clean] || 0) + 1;
          }
        }
      }
    });
  });

  // Compute Weekly Teacher Quota across ALL 5 days of the week
  const weeklyTeacherLoadMap: { [teacher: string]: number } = {};
  daysList.forEach(day => {
    const dayRows = scheduleMap[day] || [];
    dayRows.forEach(row => {
      Object.values(row.lessons).forEach(val => {
        if (typeof val === 'object' && val && 'teacherName' in val) {
          const cell = val as ScheduleCell;
          if (!cell.isOff && cell.teacherName) {
            const clean = cleanTeacherName(cell.teacherName);
            if (clean && clean !== 'شاغر' && clean !== 'مفرغ') {
              weeklyTeacherLoadMap[clean] = (weeklyTeacherLoadMap[clean] || 0) + 1;
            }
          }
        }
      });
    });
  });

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      
      {/* Title & Day Selector Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-[var(--theme-card)] p-5 rounded-2xl border border-[var(--theme-card-border)] shadow-sm no-print">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 text-xs font-bold mb-2">
            <Calendar className="w-3.5 h-3.5" />
            <span>الجدول الدراسي اليومي المنظم</span>
          </div>
          <h2 className="text-xl md:text-2xl font-black text-[var(--theme-text-main)]">
            جدول دروس اليوم - {selectedDay}
          </h2>
          <p className="text-xs text-[var(--theme-text-muted)] mt-1">
            مدة الدرس: {config.lessonDurationMinutes} دقيقة | مدة الفرصة: {config.breakDurationMinutes} دقائق | بداية الدوام: {config.schoolStartHour} صباحاً
          </p>
          <div className={`inline-flex items-center gap-2 mt-3 px-3 py-1.5 rounded-xl border text-xs font-black ${activeTiming ? 'bg-amber-100 text-amber-950 border-amber-300' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
            <Clock className="w-3.5 h-3.5" />
            <span>{activeTiming ? `${activeTiming.type === 'break' ? 'الفرصة الحالية' : activeTiming.name} — متبقٍ` : 'لا توجد حصة جارية الآن'}</span>
            {activeTiming && <strong className="font-mono dir-ltr">{formatScheduleCountdown(activeRemainingSeconds)}</strong>}
          </div>
        </div>

        {/* Days Bar */}
        <div className="flex items-center gap-2 overflow-x-auto p-1.5 bg-slate-900 rounded-2xl border-2 border-indigo-500 shadow-md">
          {daysList.map(day => (
            <button
              key={day}
              onClick={() => setSelectedDay(day)}
              className={`px-5 py-2.5 rounded-xl text-xs font-black transition-all whitespace-nowrap cursor-pointer ${
                selectedDay === day
                  ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-lg font-black scale-105 border-2 border-amber-300 ring-2 ring-amber-400/50'
                  : 'bg-slate-800 hover:bg-slate-700 text-white font-bold border border-slate-700 hover:scale-102'
              }`}
            >
              {day}
            </button>
          ))}
        </div>
      </div>

      {/* Main Timetable Table Container */}
      <div className="bg-[var(--theme-card)] rounded-2xl border border-[var(--theme-card-border)] shadow-lg overflow-hidden print-page">
        <div className="p-4 border-b border-[var(--theme-card-border)] flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-500" />
            <span className="text-xs font-bold text-[var(--theme-text-main)]">
              توقيتات الحصص ومؤشر الدرس الحالي النشط
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {directSuccessMsg && (
              <span className="text-xs font-black text-emerald-700 bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-300 animate-pulse flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{directSuccessMsg}</span>
              </span>
            )}

            {uploadSuccessMsg && (
              <span className="text-xs font-black text-emerald-700 bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-300 animate-pulse">
                {uploadSuccessMsg}
              </span>
            )}

            {/* زر التوليد الآلي المباشر والحفظ فوراً في جدول الحصص */}
            <button
              onClick={handleDirectAutoGenerateAndSave}
              disabled={isDirectGenerating}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white text-xs font-black transition-all cursor-pointer shadow-lg border-2 border-emerald-300 hover:scale-105 active:scale-95 disabled:opacity-50"
              title="توليد جدول الحصص آلياً وفق كافة الضوابط التربوية والموازين وحفظه وتحديث أنصبة المعلمين مباشرة"
            >
              {isDirectGenerating ? (
                <Loader2 className="w-4 h-4 text-amber-300 animate-spin" />
              ) : (
                <Wand2 className="w-4 h-4 text-amber-300 animate-bounce" />
              )}
              <span>{isDirectGenerating ? 'جاري التوليد والحفظ...' : 'توليد آلي وحفظ مباشر ⚡'}</span>
            </button>

            {onOpenSmartGenerator && (
              <button
                onClick={onOpenSmartGenerator}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-indigo-800 text-white text-xs font-black transition-all cursor-pointer shadow-md border border-purple-400"
                title="فتح معالج التوليد الذكي للتحكم بالأنصبة والمواد والشعب يدوياً"
              >
                <Sparkles className="w-4 h-4 text-amber-300 animate-pulse" />
                <span>معالج الجدول المتقدم 🪄</span>
              </button>
            )}

            <button
              onClick={handleUploadScheduleToCloud}
              disabled={isUploadingSchedule}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-700 via-indigo-700 to-purple-700 hover:from-blue-600 hover:to-indigo-600 text-white text-xs font-black transition-all cursor-pointer shadow-md border border-blue-400/40 disabled:opacity-50"
              title="رفع وحفظ خريطة جدول الحصص في السحابة لتصل لتطبيقات المدرسين فوراً"
            >
              {isUploadingSchedule ? (
                <Loader2 className="w-4 h-4 text-amber-300 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4 text-amber-300" />
              )}
              <span>{isUploadingSchedule ? 'جاري الرفع السحابي...' : 'حفظ ورفع الجدول للسحابة 📤'}</span>
            </button>

            <button
              onClick={() => {
                setTempLessonDurations(
                  config.customLessonDurations && config.customLessonDurations.length === 6
                    ? [...config.customLessonDurations]
                    : [Number(config.lessonDurationMinutes) || 45, Number(config.lessonDurationMinutes) || 45, Number(config.lessonDurationMinutes) || 45, Number(config.lessonDurationMinutes) || 45, Number(config.lessonDurationMinutes) || 45, Number(config.lessonDurationMinutes) || 45]
                );
                setTempBreakDurations(
                  config.customBreakDurations && config.customBreakDurations.length === 5
                    ? [...config.customBreakDurations]
                    : [Number(config.breakDurationMinutes) || 10, Number(config.breakDurationMinutes) || 10, Number(config.breakDurationMinutes) || 10, Number(config.breakDurationMinutes) || 10, Number(config.breakDurationMinutes) || 10]
                );
                setShowTimingsModal(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-600 hover:to-orange-600 text-slate-950 text-xs font-black transition-all cursor-pointer shadow-md border-2 border-amber-300 hover:scale-102"
              title="تعديل وقت كل درس على حدة والفرص بين الدروس وإمكانية دمج الحصص (0 دقيقة)"
            >
              <Clock className="w-4 h-4 text-slate-950" />
              <span>تخصيص أوقات الحصص والفرص ⏱️</span>
            </button>

            <button
              onClick={() => setShowSettingsModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-amber-400 text-xs font-bold transition-colors cursor-pointer shadow border border-slate-700"
              title="تعديل ألقاب وأسماء الدروس والأساتذة والتوقيتات"
            >
              <SlidersHorizontal className="w-4 h-4 text-amber-400" />
              <span>ضبط الدروس والأساتذة</span>
            </button>

            <button
              onClick={() => setShowPrintPreviewModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black transition-all cursor-pointer shadow-md border border-emerald-400/40"
              title="معاينة الجدول الدراسي ورقية قبل الطباعة والتصدير"
            >
              <Printer className="w-4 h-4 text-amber-300" />
              <span>معاينة وطباعة الجدول</span>
            </button>

            <button
              onClick={() => setShowAddRowModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer shadow"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة صف / شعبة جديدة</span>
            </button>
          </div>
        </div>

        {/* Always-Visible Sticky Live Remaining Time Bar (ظاهر دوماً أثناء تصفح الجدول) */}
        <div
          className={`sticky top-0 z-20 mb-2.5 rounded-2xl border-2 px-4 py-2.5 shadow-md transition-all no-print ${
            activeTiming
              ? isFinalFiveMins
                ? 'bg-gradient-to-l from-rose-950 via-rose-900 to-red-900 border-rose-400 text-white'
                : activeTiming.type === 'break'
                  ? 'bg-gradient-to-l from-pink-900 via-fuchsia-900 to-purple-900 border-pink-400 text-white'
                  : 'bg-gradient-to-l from-slate-950 via-indigo-950 to-sky-950 border-amber-400 text-white'
              : 'bg-gradient-to-l from-slate-900 via-slate-800 to-slate-900 border-slate-600 text-slate-100'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-3 w-3 shrink-0">
                {activeTiming && (
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isFinalFiveMins ? 'bg-rose-400' : 'bg-emerald-400'}`} />
                )}
                <span className={`relative inline-flex rounded-full h-3 w-3 ${activeTiming ? (isFinalFiveMins ? 'bg-rose-400' : 'bg-emerald-400') : 'bg-slate-400'}`} />
              </span>
              <div className="leading-tight">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs sm:text-sm font-black text-white">{activeLessonDisplayTitle}</span>
                  {activeTiming && (
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg bg-white/15 text-amber-200" dir="ltr">
                      {activeTiming.start} — {activeTiming.end}
                    </span>
                  )}
                </div>
                {activeTiming && (
                  <div className="mt-1 w-44 sm:w-64 h-1.5 bg-white/15 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${isFinalFiveMins ? 'bg-rose-400' : 'bg-amber-400'}`}
                      style={{ width: `${activeProgressPct}%` }}
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-black/35 border border-white/15">
                <Clock className={`w-4 h-4 ${activeTiming ? (isFinalFiveMins ? 'text-rose-300 animate-pulse' : 'text-amber-300') : 'text-sky-300'}`} />
                <span className="text-[11px] font-bold text-slate-200">
                  {activeTiming ? 'الوقت المتبقي:' : 'لبداية الدوام القادم:'}
                </span>
                <span
                  className={`font-mono text-base sm:text-lg font-black tracking-wider ${
                    activeTiming ? (isFinalFiveMins ? 'text-rose-300' : 'text-amber-300') : 'text-sky-300'
                  }`}
                  dir="ltr"
                >
                  {activeTiming ? formatScheduleCountdown(activeRemainingSeconds) : formatHoursMinutesAr(secondsUntilNextStart)}
                </span>
              </div>

              <span className="hidden sm:inline-block text-[11px] font-mono font-bold text-slate-300 bg-white/10 px-2.5 py-1 rounded-lg">
                {scheduleNow.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
            </div>
          </div>
        </div>

        {/* Responsive Table */}
        <div className="overflow-x-auto no-scrollbar bg-[#e6f4f1] p-2 rounded-2xl shadow-inner">
          <table className="w-full text-center border-separate border-spacing-1 min-w-[950px]">
            <thead>
              {/* Row 1: Timings header (replaces active slot's static time with live remaining countdown!) */}
              <tr className="bg-gradient-to-r from-sky-800 via-sky-700 to-pink-700 text-white text-xs font-mono">
                <th className="py-2 px-2 rounded-xl bg-sky-900 text-amber-300 font-sans font-black w-40 text-center">
                  {activeTiming ? '⏱️ المتبقي / التوقيت' : 'توقيت الدرس ←'}
                </th>
                {slotTimings.map((st, i) => {
                  const isCurrent = activeSlotIndex === i;
                  return (
                    <th
                      key={i}
                      title={isCurrent ? `الوقت المتبقي حالياً (${st.start} - ${st.end})` : `${st.start} - ${st.end}`}
                      className={`py-2 px-1 rounded-xl font-black text-xs transition-all ${
                        isCurrent
                          ? isFinalFiveMins
                            ? 'bg-rose-600 text-white ring-2 ring-rose-300 shadow-md'
                            : 'bg-amber-400 text-slate-950 ring-2 ring-amber-200 shadow-md'
                          : st.type === 'break'
                            ? (st.dur === 0 ? 'bg-pink-200 text-pink-950 font-bold text-[11px]' : 'bg-pink-600 text-white')
                            : ''
                      }`}
                    >
                      {st.type === 'break' && st.dur === 0 ? 'دمج' : isCurrent ? (
                        <span className="flex flex-col items-center leading-tight whitespace-nowrap">
                          <span className={`text-[9px] font-sans font-black ${isFinalFiveMins ? 'text-rose-100' : 'text-slate-800'}`}>
                            {st.type === 'break' ? '🔔 متبقي' : '⏱️ المتبقي'}
                          </span>
                          <span className="font-mono text-sm font-black tracking-wider" dir="ltr">
                            {formatScheduleCountdown(activeRemainingSeconds)}
                          </span>
                        </span>
                      ) : (
                        <span className={`flex flex-col items-center leading-tight whitespace-nowrap ${st.type === 'break' ? 'text-[9px]' : ''}`} dir="ltr">
                          <span>{st.start}</span>
                          <span className="opacity-80">{st.end}</span>
                        </span>
                      )}
                    </th>
                  );
                })}
                <th className="py-2 px-1 w-10 font-black rounded-xl text-center">إجراء</th>
              </tr>

              {/* Row 2: Columns Titles with primary vertical distinction */}
              <tr className="text-xs font-black">
                <th className="py-2 px-2 rounded-xl bg-sky-800 text-amber-200">
                  الصفوف والشعب
                </th>
                <th className={`py-2 px-1 rounded-xl bg-sky-200 text-sky-950 font-black ${activeSlotIndex === 0 ? 'bg-amber-400 text-slate-950' : ''}`}>
                  {customLessonNames.lesson1 || 'الدرس الأول'} ({config.customLessonDurations?.[0] || config.lessonDurationMinutes} د)
                </th>
                <th className={`py-2 px-1 rounded-xl bg-pink-200 text-pink-950 font-black text-[11px] ${activeSlotIndex === 1 ? 'bg-amber-400 text-slate-950' : ''}`}>
                  {slotTimings[1]?.name}
                </th>
                <th className={`py-2 px-1 rounded-xl bg-cyan-200 text-cyan-950 font-black ${activeSlotIndex === 2 ? 'bg-amber-400 text-slate-950' : ''}`}>
                  {customLessonNames.lesson2 || 'الدرس الثاني'} ({config.customLessonDurations?.[1] || config.lessonDurationMinutes} د)
                </th>
                <th className={`py-2 px-1 rounded-xl bg-pink-200 text-pink-950 font-black text-[11px] ${activeSlotIndex === 3 ? 'bg-amber-400 text-slate-950' : ''}`}>
                  {slotTimings[3]?.name}
                </th>
                <th className={`py-2 px-1 rounded-xl bg-amber-200 text-amber-950 font-black ${activeSlotIndex === 4 ? 'bg-amber-400 text-slate-950' : ''}`}>
                  {customLessonNames.lesson3 || 'الدرس الثالث'} ({config.customLessonDurations?.[2] || config.lessonDurationMinutes} د)
                </th>
                <th className={`py-2 px-1 rounded-xl bg-pink-200 text-pink-950 font-black text-[11px] ${activeSlotIndex === 5 ? 'bg-amber-400 text-slate-950' : ''}`}>
                  {slotTimings[5]?.name}
                </th>
                <th className={`py-2 px-1 rounded-xl bg-emerald-200 text-emerald-950 font-black ${activeSlotIndex === 6 ? 'bg-amber-400 text-slate-950' : ''}`}>
                  {customLessonNames.lesson4 || 'الدرس الرابع'} ({config.customLessonDurations?.[3] || config.lessonDurationMinutes} د)
                </th>
                <th className={`py-2 px-1 rounded-xl bg-pink-200 text-pink-950 font-black text-[11px] ${activeSlotIndex === 7 ? 'bg-amber-400 text-slate-950' : ''}`}>
                  {slotTimings[7]?.name}
                </th>
                <th className={`py-2 px-1 rounded-xl bg-indigo-200 text-indigo-950 font-black ${activeSlotIndex === 8 ? 'bg-amber-400 text-slate-950' : ''}`}>
                  {customLessonNames.lesson5 || 'الدرس الخامس'} ({config.customLessonDurations?.[4] || config.lessonDurationMinutes} د)
                </th>
                <th className={`py-2 px-1 rounded-xl bg-pink-200 text-pink-950 font-black text-[11px] ${activeSlotIndex === 9 ? 'bg-amber-400 text-slate-950' : ''}`}>
                  {slotTimings[9]?.name}
                </th>
                <th className={`py-2 px-1 rounded-xl bg-rose-200 text-rose-950 font-black ${activeSlotIndex === 10 ? 'bg-amber-400 text-slate-950' : ''}`}>
                  {customLessonNames.lesson6 || 'الدرس السادس'} ({config.customLessonDurations?.[5] || config.lessonDurationMinutes} د)
                </th>
                <th className="py-2 px-1 rounded-xl bg-slate-300 text-slate-900 text-center">حذف</th>
              </tr>
            </thead>

            <tbody className="text-xs">
              {currentDayRows.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-8 text-center text-slate-500 font-bold bg-white rounded-xl">
                    لا توجد صفوف مضافة لجدول يوم {selectedDay}. اضغط على "إضافة صف" بالأعلى لإضافة الصفوف.
                  </td>
                </tr>
              ) : (
                currentDayRows.map((row) => (
                  <tr key={row.id}>
                    
                    {/* Class & Section title */}
                    <td className="p-0.5 align-middle bg-[#e6f4f1]">
                      <div className="px-2.5 py-1.5 rounded-xl border-2 border-sky-300 bg-white font-black text-slate-900 text-right shadow-xs min-h-[56px] flex flex-col justify-center">
                        <span className="text-sky-950 font-black text-xs block leading-tight">
                          {row.grade} ({row.section})
                        </span>
                        <span className="text-[11px] text-slate-600 font-bold block mt-0.5">
                          مرشد: {cleanTeacherName(row.teacherInCharge)}
                        </span>
                      </div>
                    </td>

                    {/* Lesson 1 */}
                    <LessonCell
                      cell={row.lessons.lesson1}
                      isActive={activeSlotIndex === 0}
                      columnBgClass="bg-[#e6f4f1]"
                      onClick={() => handleEditCell(row.id, 'lesson1')}
                    />

                    {/* Break 1 */}
                    <BreakCell isActive={activeSlotIndex === 1} durationMinutes={slotTimings[1]?.dur} />

                    {/* Lesson 2 */}
                    <LessonCell
                      cell={row.lessons.lesson2}
                      isActive={activeSlotIndex === 2}
                      columnBgClass="bg-[#e6f4f1]"
                      onClick={() => handleEditCell(row.id, 'lesson2')}
                    />

                    {/* Break 2 */}
                    <BreakCell isActive={activeSlotIndex === 3} durationMinutes={slotTimings[3]?.dur} />

                    {/* Lesson 3 */}
                    <LessonCell
                      cell={row.lessons.lesson3}
                      isActive={activeSlotIndex === 4}
                      columnBgClass="bg-[#e6f4f1]"
                      onClick={() => handleEditCell(row.id, 'lesson3')}
                    />

                    {/* Break 3 */}
                    <BreakCell isActive={activeSlotIndex === 5} durationMinutes={slotTimings[5]?.dur} />

                    {/* Lesson 4 */}
                    <LessonCell
                      cell={row.lessons.lesson4}
                      isActive={activeSlotIndex === 6}
                      columnBgClass="bg-[#e6f4f1]"
                      onClick={() => handleEditCell(row.id, 'lesson4')}
                    />

                    {/* Break 4 */}
                    <BreakCell isActive={activeSlotIndex === 7} durationMinutes={slotTimings[7]?.dur} />

                    {/* Lesson 5 */}
                    <LessonCell
                      cell={row.lessons.lesson5}
                      isActive={activeSlotIndex === 8}
                      columnBgClass="bg-[#e6f4f1]"
                      onClick={() => handleEditCell(row.id, 'lesson5')}
                    />

                    {/* Break 5 */}
                    <BreakCell isActive={activeSlotIndex === 9} durationMinutes={slotTimings[9]?.dur} />

                    {/* Lesson 6 */}
                    <LessonCell
                      cell={row.lessons.lesson6}
                      isActive={activeSlotIndex === 10}
                      columnBgClass="bg-[#e6f4f1]"
                      onClick={() => handleEditCell(row.id, 'lesson6')}
                    />

                    {/* Row Action */}
                    <td className="p-0.5 align-middle bg-[#e6f4f1]">
                      <div className="px-1.5 py-1.5 rounded-xl border-2 border-slate-300 bg-white flex items-center justify-center gap-1 shadow-xs min-h-[56px]">
                        <button
                          onClick={() => handleEditCell(row.id, 'lesson1')}
                          className="p-1 rounded-lg text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                          title="تعديل حصص هذا الصف"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => handleDeleteRow(row.id)}
                          className="p-1 rounded-lg text-rose-600 hover:bg-rose-100 transition-colors cursor-pointer"
                          title="حذف هذا الصف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>

                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Teacher Load / Quota Section (نصاب كل مدرس أو معلم - مخفي في الطباعة بطلب المدير) */}
      <div className="bg-white rounded-2xl border-2 border-sky-300 p-5 shadow-lg no-print">
        <div className="flex items-center justify-between gap-2 mb-4 border-b border-sky-200 pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-sky-600" />
            <h3 className="text-base font-black text-slate-900">
              نصاب المدرسين اليومي (عدد الحصص اليومية - {selectedDay})
            </h3>
          </div>
          <span className="text-xs font-black text-sky-700 bg-sky-50 px-3 py-1 rounded-full border border-sky-200">
            {Object.keys(teacherLoadMap).length} مدرس نشط اليوم
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {Object.entries(teacherLoadMap).length === 0 ? (
            <div className="col-span-full text-xs text-slate-500 font-bold">لا توجد حصص مسندة للمدرسين لهذا اليوم.</div>
          ) : (
            Object.entries(teacherLoadMap).map(([teacher, count]) => (
              <div key={teacher} className="p-3 rounded-xl bg-slate-50 border-2 border-sky-300 flex flex-col justify-between shadow-sm">
                <span className="text-xs font-black text-slate-900 truncate">{teacher}</span>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200">
                  <span className="text-[11px] text-slate-600 font-bold">النصاب اليومي:</span>
                  <span className="text-sm font-black text-sky-900 bg-sky-100 px-2.5 py-0.5 rounded-full border border-sky-300">
                    {count} حصة
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Weekly Teacher Quota Section (نصاب الأسبوع الكلي) */}
      <div className="bg-white rounded-2xl border-2 border-indigo-300 p-5 shadow-lg no-print">
        <div className="flex items-center justify-between gap-2 mb-4 border-b border-indigo-200 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold shadow">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">
                نصاب الأسبوع الكلي للمدرسين (إجمالي الحصص الأسبوعية)
              </h3>
              <p className="text-xs text-slate-500 font-bold">
                مجموع الحصص الأسبوعية الفعلية لكل مدرس في الجدول الأسبوعي كاملاً (أحد إلى خميس)
              </p>
            </div>
          </div>
          <span className="text-xs font-black text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200">
            {Object.keys(weeklyTeacherLoadMap).length} مدرس مسند بالجدول الأسبوعي
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {Object.entries(weeklyTeacherLoadMap).length === 0 ? (
            <div className="col-span-full text-xs text-slate-500 font-bold">لا توجد حصص مسندة للمدرسين في الجدول الأسبوعي.</div>
          ) : (
            Object.entries(weeklyTeacherLoadMap)
              .sort((a, b) => b[1] - a[1])
              .map(([teacher, count]) => (
                <div key={teacher} className="p-3 rounded-xl bg-indigo-50/40 border-2 border-indigo-200 flex flex-col justify-between shadow-sm hover:bg-indigo-50 transition">
                  <span className="text-xs font-black text-slate-900 truncate">{teacher}</span>
                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-indigo-100">
                    <span className="text-[11px] text-slate-600 font-bold">نصاب الأسبوع:</span>
                    <span className="text-sm font-black text-indigo-900 bg-indigo-100 px-2.5 py-0.5 rounded-full border border-indigo-300">
                      {count} حصة
                    </span>
                  </div>
                </div>
              ))
          )}
        </div>
      </div>

      {/* FULL WEEKLY SCHEDULE PRINT TEMPLATE (PRINT / PDF EXPORT ONLY) */}
      <div className="hidden print:block space-y-8 w-full dir-rtl">
        {daysList.map((day) => {
          const dayRows = scheduleMap[day] || [];
          return (
            <div key={day} className="page-break-after font-sans p-6 bg-white border-2 border-slate-900 rounded-xl mb-8 min-h-[95vh] flex flex-col justify-between">
              
              {/* Day Header */}
              <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3 mb-4">
                <div className="text-right leading-tight">
                  <h2 className="text-base font-black text-slate-950">الجدول الدراسي الرسمي - {config.schoolName}</h2>
                  <p className="text-xs font-bold text-slate-700">جدول يوم: <span className="text-amber-950 font-black text-sm">{day}</span> | العام الدراسي 2025-2026</p>
                </div>
                <div className="text-left leading-tight text-xs font-bold text-slate-950">
                  <p className="font-black text-sm">{config.schoolName}</p>
                  {config.managerName && <p>إشراف المدير: {config.managerName}</p>}
                </div>
              </div>

              {/* Day Timetable Table - Auto-fits A4 landscape width 100% without clipping */}
              <div className="w-full overflow-hidden flex-1">
                <table className="w-full text-center border-collapse border-2 border-slate-900 text-[11px] font-bold">
                  <thead>
                    <tr className="bg-slate-950 text-white font-black text-[10px]">
                      <th className="p-2 border border-slate-700 w-32 bg-sky-950">الصف والشعبة</th>
                      <th className="p-2 border border-slate-700">الدرس الأول</th>
                      <th className="p-1 border border-slate-700 w-10 text-[9px] bg-pink-900">{config.breakDurationMinutes} د</th>
                      <th className="p-2 border border-slate-700">الدرس الثاني</th>
                      <th className="p-1 border border-slate-700 w-10 text-[9px] bg-pink-900">{config.breakDurationMinutes} د</th>
                      <th className="p-2 border border-slate-700">الدرس الثالث</th>
                      <th className="p-1 border border-slate-700 w-10 text-[9px] bg-pink-900">{config.breakDurationMinutes} د</th>
                      <th className="p-2 border border-slate-700">الدرس الرابع</th>
                      <th className="p-1 border border-slate-700 w-10 text-[9px] bg-pink-900">{config.breakDurationMinutes} د</th>
                      <th className="p-2 border border-slate-700">الدرس الخامس</th>
                      <th className="p-1 border border-slate-700 w-10 text-[9px] bg-pink-900">{config.breakDurationMinutes} د</th>
                      <th className="p-2 border border-slate-700">الدرس السادس</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dayRows.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="p-6 text-center text-slate-500 font-bold">
                          لا توجد حصص مسندة ليوم {day}
                        </td>
                      </tr>
                    ) : (
                      dayRows.map((row) => (
                        <tr key={row.id} className="border-b border-slate-800">
                          <td className="p-2 border border-slate-400 font-black bg-slate-100 text-slate-950">
                            <div className="text-xs">{row.grade} ({row.section})</div>
                            <div className="text-[9px] text-slate-700 font-normal">مرشد: {cleanTeacherName(row.teacherInCharge)}</div>
                          </td>
                          
                          <td className="p-1.5 border border-slate-300">
                            {row.lessons.lesson1.isOff ? <span className="text-rose-700 font-bold text-[9px]">شاغرة</span> : (
                              <div>
                                <div className="font-black text-slate-950">{row.lessons.lesson1.subject || '-'}</div>
                                <div className="text-[9px] text-slate-700">{cleanTeacherName(row.lessons.lesson1.teacherName)}</div>
                              </div>
                            )}
                          </td>
                          <td className="p-0.5 border border-slate-300 bg-pink-50"></td>

                          <td className="p-1.5 border border-slate-300">
                            {row.lessons.lesson2.isOff ? <span className="text-rose-700 font-bold text-[9px]">شاغرة</span> : (
                              <div>
                                <div className="font-black text-slate-950">{row.lessons.lesson2.subject || '-'}</div>
                                <div className="text-[9px] text-slate-700">{cleanTeacherName(row.lessons.lesson2.teacherName)}</div>
                              </div>
                            )}
                          </td>
                          <td className="p-0.5 border border-slate-300 bg-pink-50"></td>

                          <td className="p-1.5 border border-slate-300">
                            {row.lessons.lesson3.isOff ? <span className="text-rose-700 font-bold text-[9px]">شاغرة</span> : (
                              <div>
                                <div className="font-black text-slate-950">{row.lessons.lesson3.subject || '-'}</div>
                                <div className="text-[9px] text-slate-700">{cleanTeacherName(row.lessons.lesson3.teacherName)}</div>
                              </div>
                            )}
                          </td>
                          <td className="p-0.5 border border-slate-300 bg-pink-50"></td>

                          <td className="p-1.5 border border-slate-300">
                            {row.lessons.lesson4.isOff ? <span className="text-rose-700 font-bold text-[9px]">شاغرة</span> : (
                              <div>
                                <div className="font-black text-slate-950">{row.lessons.lesson4.subject || '-'}</div>
                                <div className="text-[9px] text-slate-700">{cleanTeacherName(row.lessons.lesson4.teacherName)}</div>
                              </div>
                            )}
                          </td>
                          <td className="p-0.5 border border-slate-300 bg-pink-50"></td>

                          <td className="p-1.5 border border-slate-300">
                            {row.lessons.lesson5.isOff ? <span className="text-rose-700 font-bold text-[9px]">شاغرة</span> : (
                              <div>
                                <div className="font-black text-slate-950">{row.lessons.lesson5.subject || '-'}</div>
                                <div className="text-[9px] text-slate-700">{cleanTeacherName(row.lessons.lesson5.teacherName)}</div>
                              </div>
                            )}
                          </td>
                          <td className="p-0.5 border border-slate-300 bg-pink-50"></td>

                          <td className="p-1.5 border border-slate-300">
                            {row.lessons.lesson6.isOff ? <span className="text-rose-700 font-bold text-[9px]">شاغرة</span> : (
                              <div>
                                <div className="font-black text-slate-950">{row.lessons.lesson6.subject || '-'}</div>
                                <div className="text-[9px] text-slate-700">{cleanTeacherName(row.lessons.lesson6.teacherName)}</div>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Day Footer Signatures */}
              <div className="pt-4 border-t-2 border-slate-900 flex justify-between items-center text-xs font-black">
                <span>توقيع رئيس لجنة الجدول المدرسي</span>
                <span>توقيع وختم مدير المدرسة: {config.managerName}</span>
              </div>

            </div>
          );
        })}
      </div>

      {/* Modal: Edit Schedule Cell */}
      {editingCell && (() => {
        const editingRow = currentDayRows.find(r => r.id === editingCell.rowId);
        return (
          <Portal>
            <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white border-2 border-sky-400 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto dir-rtl">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-black text-slate-900">تعديل مادة الحصة والأستاذ</h3>
                  <p className="text-[11px] font-bold text-sky-700 mt-0.5">
                    {editingRow ? `${editingRow.grade} (${editingRow.section})` : ''} | {LESSON_LABELS[editingCell.lessonKey] || editingCell.lessonKey} - يوم ({selectedDay})
                  </p>
                </div>
                <button onClick={() => setEditingCell(null)} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-600 transition cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                {/* Teacher Selection */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-black text-slate-900">أستاذ / معلم الحصة:</label>
                    <span className="text-[10px] text-slate-500 font-bold">اختر من الكادر أو اكتب باليد</span>
                  </div>
                  
                  {/* Quick Teacher Dropdown / Select */}
                  <select
                    value={cellForm.teacherName}
                    onChange={e => {
                      const val = e.target.value;
                      const selectedStaff = staffList.find(s => (s.fullName || `${s.firstName} ${s.secondName} ${s.thirdName || ''}`).trim() === val);
                      setCellForm(prev => ({
                        ...prev,
                        teacherName: val,
                        teacherCode: selectedStaff?.staffCode,
                        isOff: val === 'شاغر',
                        subject: selectedStaff?.actualSubjectTaught || selectedStaff?.specialization || prev.subject
                      }));
                    }}
                    className="w-full mb-2 px-3 py-2.5 rounded-xl border-2 border-sky-200 bg-sky-50 text-slate-900 font-bold focus:outline-none focus:border-sky-500 cursor-pointer shadow-xs"
                  >
                    <option value="">-- اضغط لاختيار أستاذ من كادر المدرسة --</option>
                    {staffList.map(stf => {
                      const name = (stf.fullName || `${stf.firstName} ${stf.secondName} ${stf.thirdName || ''}`).trim();
                      const codeTag = stf.staffCode ? `[${stf.staffCode}] ` : '';
                      const spec = stf.specialization ? ` (${stf.specialization})` : '';
                      return <option key={stf.id} value={name}>{codeTag}{name}{spec}</option>;
                    })}
                    <option value="شاغر">شاغر (بدون أستاذ)</option>
                  </select>

                  <input
                    type="text"
                    list="schedule-teachers-list"
                    value={cellForm.teacherName}
                    onChange={e => {
                      const val = e.target.value;
                      const matchedStaff = staffList.find(s => (s.fullName || `${s.firstName} ${s.secondName}`).trim() === val.trim());
                      setCellForm(prev => ({
                        ...prev,
                        teacherName: val,
                        isOff: val === 'شاغر',
                        subject: matchedStaff?.actualSubjectTaught || matchedStaff?.specialization || prev.subject
                      }));
                    }}
                    placeholder="أو اكتب اسم الأستاذ مباشرة..."
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-sky-300 bg-white text-slate-900 font-bold placeholder-slate-400 focus:outline-none focus:border-sky-500 shadow-xs"
                  />

                  {/* Fast Teacher Chips */}
                  {staffList.length > 0 && (
                    <div className="mt-2">
                      <span className="text-[10px] font-extrabold text-slate-500 block mb-1">اختيار سريع بنقرة واحدة:</span>
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1 bg-slate-50 rounded-xl border border-slate-200">
                        {staffList.slice(0, 15).map(stf => {
                          const name = (stf.fullName || `${stf.firstName} ${stf.secondName}`).trim();
                          const isSelected = cellForm.teacherName.trim() === name;
                          return (
                            <button
                              key={stf.id}
                              type="button"
                              onClick={() => {
                                setCellForm(prev => ({
                                  ...prev,
                                  teacherName: name,
                                  isOff: false,
                                  subject: stf.actualSubjectTaught || stf.specialization || prev.subject
                                }));
                              }}
                              className={`px-2 py-1 rounded-lg text-[10px] font-black transition cursor-pointer ${
                                isSelected 
                                  ? 'bg-sky-600 text-white shadow-xs' 
                                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-sky-100 hover:text-sky-900'
                              }`}
                            >
                              {name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Subject Selection */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-black text-slate-900">اسم المادة الدراسية:</label>
                    <span className="text-[10px] text-slate-500 font-bold">اختر المادة أو اكتبها</span>
                  </div>

                  <input
                    type="text"
                    list="schedule-subjects-list"
                    value={cellForm.subject}
                    onChange={e => setCellForm(prev => ({ 
                      ...prev, 
                      subject: e.target.value,
                      isOff: e.target.value.includes('شاغر') 
                    }))}
                    placeholder="مثال: الرياضيات، اللغة العربية، شاغر..."
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-sky-300 bg-white text-slate-900 font-bold placeholder-slate-400 focus:outline-none focus:border-sky-500 shadow-xs"
                  />

                  {/* Fast Subject Chips */}
                  <div className="mt-2">
                    <span className="text-[10px] font-extrabold text-slate-500 block mb-1">المواد الرسمية المعتمدة:</span>
                    <div className="flex flex-wrap gap-1.5 p-1 bg-slate-50 rounded-xl border border-slate-200">
                      {COMMON_SCHEDULE_SUBJECTS.map(subj => {
                        const isSelected = cellForm.subject.trim() === subj;
                        return (
                          <button
                            key={subj}
                            type="button"
                            onClick={() => {
                              const isVac = subj.includes('شاغر');
                              setCellForm(prev => ({
                                ...prev,
                                subject: subj,
                                isOff: isVac,
                                teacherName: isVac ? 'شاغر' : prev.teacherName
                              }));
                            }}
                            className={`px-2 py-1 rounded-lg text-[10px] font-black transition cursor-pointer ${
                              isSelected 
                                ? 'bg-indigo-600 text-white shadow-xs' 
                                : 'bg-white text-slate-700 border border-slate-200 hover:bg-indigo-50 hover:text-indigo-900'
                            }`}
                          >
                            {subj}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Two Types of Vacancy + Cover Vacancy With Any Teacher (Preserves Existing Flow 100%) */}
                <div className="space-y-2.5">
                  {/* Type 2 Vacancy: Subject exists, teacher is vacant (Urgent Need for Directorate!) */}
                  <div className="p-3 rounded-xl bg-amber-50 border-2 border-amber-300 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-black text-amber-950 block">⚠️ شاغر أستاذ فقط (مادة بلا أستاذ — حاجة ماسة للملاك)</span>
                        <span className="text-[10.5px] font-bold text-amber-800">
                          تبقى المادة في الجدول وتُكتب تحتها عبارة «شاغر (بلا أستاذ)» لتظهر كحاجة ماسة في بوابة الملاك
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowCoverTeacherBox(false);
                          setCellForm(prev => ({
                            ...prev,
                            subject: (!prev.subject || prev.subject.includes('شاغر')) ? 'الرياضيات' : prev.subject,
                            teacherName: 'شاغر (بلا أستاذ)',
                            isOff: false
                          }));
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black transition cursor-pointer shadow-xs"
                      >
                        تعيين: شاغر (بلا أستاذ)
                      </button>
                    </div>

                    {/* Cover Vacancy Button: Pick ANY teacher (from another specialization) or type any name WITHOUT changing the subject! */}
                    <div className="pt-2 border-t border-amber-200 space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowCoverTeacherBox(v => !v)}
                        className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <span>➕ سدّ الشاغر بإضافة أي اسم أستاذ (من اختصاص آخر أو اسم حر) مع إبقاء المادة كما هي</span>
                      </button>

                      {showCoverTeacherBox && (
                        <div className="p-2.5 rounded-xl bg-white border border-emerald-300 space-y-2">
                          <label className="block text-[10.5px] font-black text-emerald-900">
                            اختر أي أستاذ من كادر المدرسة لسد شاغر مادة ({cellForm.subject || 'المحددة'}) دون تغيير اسم المادة:
                          </label>
                          <select
                            value=""
                            onChange={e => {
                              const chosen = e.target.value;
                              if (!chosen) return;
                              const chosenStaff = staffList.find(s => (s.fullName || `${s.firstName} ${s.secondName} ${s.thirdName || ''}`).trim() === chosen);
                              setCellForm(prev => ({
                                ...prev,
                                teacherName: chosen,
                                teacherCode: chosenStaff?.staffCode,
                                isOff: false
                              }));
                              setShowCoverTeacherBox(false);
                            }}
                            className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50/50 text-slate-900 font-bold text-xs cursor-pointer"
                          >
                            <option value="">-- اختر أي أستاذ من جميع الاختصاصات لسد الشاغر --</option>
                            {staffList.map(stf => {
                              const name = (stf.fullName || `${stf.firstName} ${stf.secondName} ${stf.thirdName || ''}`).trim();
                              const codeTag = stf.staffCode ? `[${stf.staffCode}] ` : '';
                              const spec = stf.specialization ? ` — اختصاص: ${stf.specialization}` : '';
                              return <option key={stf.id} value={name}>{codeTag}{name}{spec}</option>;
                            })}
                          </select>

                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={customCoverTeacherName}
                              onChange={e => setCustomCoverTeacherName(e.target.value)}
                              placeholder="أو اكتب أي اسم أستاذ (محاضر / منسب / اختصاص آخر)..."
                              className="flex-1 px-3 py-2 rounded-lg border border-emerald-300 bg-white text-slate-900 font-bold text-xs focus:outline-none focus:border-emerald-600"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!customCoverTeacherName.trim()) return;
                                setCellForm(prev => ({
                                  ...prev,
                                  teacherName: customCoverTeacherName.trim(),
                                  isOff: false
                                }));
                                setCustomCoverTeacherName('');
                                setShowCoverTeacherBox(false);
                              }}
                              className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-black cursor-pointer whitespace-nowrap"
                            >
                              اعتماد لسد الشاغر ✓
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Type 1 Vacancy: Full Off / Vacant (No subject & no teacher) */}
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="cellOffToggle"
                        checked={cellForm.isOff}
                        onChange={e => setCellForm(prev => ({ 
                          ...prev, 
                          isOff: e.target.checked,
                          subject: e.target.checked ? 'شاغر / نشاط حر' : (prev.subject === 'شاغر / نشاط حر' ? '' : prev.subject),
                          teacherName: e.target.checked ? 'شاغر' : (prev.teacherName === 'شاغر' ? '' : prev.teacherName)
                        }))}
                        className="w-4 h-4 text-rose-600 rounded cursor-pointer"
                      />
                      <label htmlFor="cellOffToggle" className="font-extrabold text-rose-700 cursor-pointer">
                        شاغر كامل (بلا مادة وبلا أستاذ — نهاية دوام / Off)
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCellForm({ subject: 'شاغر / نشاط حر', teacherName: 'شاغر', isOff: true })}
                      className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-[10px] font-black transition cursor-pointer"
                    >
                      تفريغ كامل ✕
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-black border border-slate-300 hover:bg-slate-200 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleSaveCell}
                  className="px-6 py-2 rounded-xl bg-sky-600 text-white text-xs font-black hover:bg-sky-700 shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>حفظ وتثبيت التعديل ✓</span>
                </button>
              </div>
            </div>
          </div>
          </Portal>
        );
      })()}

      {/* Modal: Add Row (New Class) */}
      {showAddRowModal && (
        <Portal>
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form onSubmit={handleAddRow} className="bg-white border-2 border-sky-300 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-black text-slate-900">إضافة صف / شعبة لجدول {selectedDay}</h3>
                <button type="button" onClick={() => setShowAddRowModal(false)} className="p-1 rounded-lg hover:bg-slate-100 text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-black mb-1 text-slate-900">الصف الدراسـي:</label>
                  <select
                    value={newRowGrade}
                    onChange={e => setNewRowGrade(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-sky-300 bg-white text-slate-900 font-black focus:outline-none focus:border-sky-500 shadow-sm cursor-pointer"
                  >
                    <optgroup label="المرحلة الابتدائية">
                      <option value="الأول ابتدائي">الأول ابتدائي</option>
                      <option value="الثاني ابتدائي">الثاني ابتدائي</option>
                      <option value="الثالث ابتدائي">الثالث ابتدائي</option>
                      <option value="الرابع ابتدائي">الرابع ابتدائي</option>
                      <option value="الخامس ابتدائي">الخامس ابتدائي</option>
                      <option value="السادس ابتدائي">السادس ابتدائي</option>
                    </optgroup>
                    <optgroup label="المرحلة المتوسطة">
                      <option value="الأول متوسط">الأول متوسط</option>
                      <option value="الثاني متوسط">الثاني متوسط</option>
                      <option value="الثالث متوسط">الثالث متوسط</option>
                    </optgroup>
                    <optgroup label="المرحلة الإعدادية والثانوية">
                      <option value="الرابع العلمي">الرابع العلمي</option>
                      <option value="الرابع الأدبي">الرابع الأدبي</option>
                      <option value="الخامس العلمي">الخامس العلمي</option>
                      <option value="الخامس الأدبي">الخامس الأدبي</option>
                      <option value="السادس العلمي (أحياء)">السادس العلمي (أحياء)</option>
                      <option value="السادس العلمي (تطبيقية)">السادس العلمي (تطبيقية)</option>
                      <option value="السادس الأدبي">السادس الأدبي</option>
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label className="block font-black mb-1 text-slate-900">الشعبة:</label>
                  <input
                    type="text"
                    value={newRowSection}
                    onChange={e => setNewRowSection(e.target.value)}
                    placeholder="أ / ب / ج / د..."
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-sky-300 bg-white text-slate-900 font-black placeholder-slate-400 focus:outline-none focus:border-sky-500 shadow-sm"
                  />
                </div>

                <div>
                  <label className="block font-black mb-1 text-slate-900">مرشد الصف المسؤول:</label>
                  <input
                    type="text"
                    value={newRowTeacher}
                    onChange={e => setNewRowTeacher(e.target.value)}
                    placeholder="اسم المدرس..."
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-sky-300 bg-white text-slate-900 font-black placeholder-slate-400 focus:outline-none focus:border-sky-500 shadow-sm"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddRowModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-black border border-slate-300 hover:bg-slate-200"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-sky-600 text-white text-xs font-black hover:bg-sky-700 shadow-md"
                >
                  إضافة للصفوف
                </button>
              </div>
            </form>
          </div>
        </Portal>
      )}

      {/* Modal: Schedule Settings Modal (ضبط وتعديل أسماء الدروس والأساتذة) */}
      {showSettingsModal && (
        <Portal>
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 dir-rtl">
            <div className="bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-slate-900 dark:text-white">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <SlidersHorizontal className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    إعدادات وضبط أسماء الدروس والأساتذة بالجدول
                  </h3>
                </div>
                <button 
                  onClick={() => setShowSettingsModal(false)} 
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <p className="font-black text-sm text-slate-900 dark:text-slate-100 mb-2.5 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500 inline-block"></span>
                    1. تخصيص أسماء وألقاب الحصص والدروس:
                  </p>

                  <div className="grid grid-cols-2 gap-2.5">
                    {Object.keys(customLessonNames).map((key, idx) => (
                      <div key={key}>
                        <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                          الدرس {idx + 1}:
                        </label>
                        <input
                          type="text"
                          value={customLessonNames[key]}
                          onChange={e => setCustomLessonNames(prev => ({ ...prev, [key]: e.target.value }))}
                          className="w-full px-3 py-2 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-black text-xs placeholder-slate-400 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 shadow-sm transition-all"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <p className="font-black text-sm text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500 inline-block"></span>
                    2. إعادة تخصيص واستبدال الأستاذ في جدول اليوم ({selectedDay}):
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                        اسم الأستاذ الحالي للبحث عنه:
                      </label>
                      <input
                        type="text"
                        placeholder="مثال: أ. أحمد"
                        value={replaceOldTeacher}
                        onChange={e => setReplaceOldTeacher(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-black text-xs placeholder-slate-400 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 shadow-sm transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                        اسم الأستاذ البديل الجديد:
                      </label>
                      <input
                        type="text"
                        placeholder="مثال: أ. حيدر"
                        value={replaceNewTeacher}
                        onChange={e => setReplaceNewTeacher(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-black text-xs placeholder-slate-400 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 shadow-sm transition-all"
                      />
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      const oldT = replaceOldTeacher.trim();
                      const newT = replaceNewTeacher.trim();
                      if (!oldT || !newT) {
                        setReplaceStatus('يرجى إدخال اسم الأستاذ الحالي والجديد أولاً.');
                        return;
                      }

                      setScheduleMap(prev => {
                        const dayRows = prev[selectedDay] || [];
                        const updated = dayRows.map(row => {
                          const newLessons = { ...row.lessons };
                          (Object.keys(newLessons) as Array<keyof typeof newLessons>).forEach(k => {
                            if (newLessons[k].teacherName && newLessons[k].teacherName.includes(oldT)) {
                              newLessons[k] = { ...newLessons[k], teacherName: newT };
                            }
                          });
                          return { ...row, lessons: newLessons };
                        });
                        return { ...prev, [selectedDay]: updated };
                      });

                      setReplaceStatus(`تم استبدال الأستاذ "${oldT}" بـ "${newT}" بنجاح! ✓`);
                      setReplaceOldTeacher('');
                      setReplaceNewTeacher('');
                      setTimeout(() => setReplaceStatus(''), 3500);
                    }}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black transition-all shadow-md cursor-pointer text-xs"
                  >
                    استبدال الأستاذ في جدول اليوم الحالي ✓
                  </button>

                  {replaceStatus && (
                    <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-black rounded-xl text-center">
                      {replaceStatus}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => setShowSettingsModal(false)}
                  className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black shadow-md transition-all cursor-pointer"
                >
                  حفظ وإغلاق الضبط
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}

      {/* Modal: Custom Timing Per Lesson & Per Break (With 0 min Merged Support) */}
      {showTimingsModal && (
        <Portal>
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 animate-fade-in font-tajawal dir-rtl">
            <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-5 shadow-2xl border-2 border-amber-400/60 max-h-[92vh] overflow-y-auto space-y-4">
              
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl text-slate-950 shadow-md">
                    <Clock className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="font-black text-base md:text-lg text-slate-900 dark:text-white flex items-center gap-2">
                      <span>تخصيص وقت كل درس على حدة والفرص والدمج ⏱️</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 font-bold mt-0.5">
                      يمكنك تحديد مدة كل حصة بدقة، وتعديل الفرص بين كل درسين، أو وضع 0 دقيقة لدمج درسين متتاليين
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowTimingsModal(false)} 
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 1. Lessons Durations Grid */}
              <div className="bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                    1. مدة كل درس على حدة (بالدقائق):
                  </label>
                  <span className="text-[10px] font-bold text-slate-500">مثال: الدرس الأول 30 د والثاني 40 د</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {tempLessonDurations.map((dur, idx) => (
                    <div key={idx} className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 shadow-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black text-blue-700 dark:text-blue-300">
                          {customLessonNames[`lesson${idx + 1}`] || `الدرس ${idx + 1}`}
                        </span>
                        <span className="text-xs font-mono font-black text-slate-900 dark:text-white bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-800">
                          {dur} د
                        </span>
                      </div>

                      <input
                        type="number"
                        min={15}
                        max={120}
                        value={dur}
                        onChange={e => {
                          const val = Math.max(10, Math.min(120, Number(e.target.value) || 0));
                          setTempLessonDurations(prev => {
                            const next = [...prev];
                            next[idx] = val;
                            return next;
                          });
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-black rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                      />

                      {/* Quick Presets */}
                      <div className="flex items-center gap-1">
                        {[30, 40, 45].map(preset => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setTempLessonDurations(prev => {
                                const next = [...prev];
                                next[idx] = preset;
                                return next;
                              });
                            }}
                            className={`flex-1 text-[9.5px] font-bold py-0.5 rounded transition-colors ${
                              dur === preset ? 'bg-blue-600 text-white font-black' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                            }`}
                          >
                            {preset}د
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 2. Break Durations Grid (With 0 min Merged Support) */}
              <div className="bg-amber-50/60 dark:bg-amber-950/20 p-3.5 rounded-2xl border border-amber-200 dark:border-amber-800/60 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                    2. مدة الفرص بين كل درسين (0 دقيقة = دمج درسين معاً):
                  </label>
                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">0 دقيقة تعني لا توجد فرصة ودمج الحصتين</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {tempBreakDurations.map((bDur, bIdx) => (
                    <div key={bIdx} className={`p-2.5 rounded-xl border-2 transition-all shadow-xs space-y-1.5 ${
                      bDur === 0 
                        ? 'bg-amber-100/80 dark:bg-amber-900/40 border-amber-400 border-dashed' 
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black text-slate-800 dark:text-slate-200">
                          فرصة ما بين الدرسين ({bIdx + 1}) و ({bIdx + 2}):
                        </span>
                        <span className={`text-xs font-mono font-black px-2 py-0.5 rounded-md border ${
                          bDur === 0 
                            ? 'bg-amber-400 text-slate-950 border-amber-500 font-black' 
                            : 'bg-pink-100 dark:bg-pink-950/50 text-pink-700 dark:text-pink-300 border-pink-200 dark:border-pink-800'
                        }`}>
                          {bDur === 0 ? 'دمج درسين (0 د)' : `${bDur} دقيقة`}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={bDur}
                          onChange={e => {
                            const val = Math.max(0, Math.min(60, Number(e.target.value) || 0));
                            setTempBreakDurations(prev => {
                              const next = [...prev];
                              next[bIdx] = val;
                              return next;
                            });
                          }}
                          className="w-24 px-2.5 py-1.5 text-xs font-black rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                        />

                        {/* Presets: 0 (دمج), 5, 10, 15 */}
                        <div className="flex items-center gap-1 flex-1">
                          <button
                            type="button"
                            onClick={() => {
                              setTempBreakDurations(prev => {
                                const next = [...prev];
                                next[bIdx] = 0;
                                return next;
                              });
                            }}
                            className={`flex-1 text-[10px] font-black py-1 rounded transition-colors ${
                              bDur === 0 ? 'bg-amber-500 text-slate-950 shadow-xs' : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                            }`}
                            title="دمج الدرسين بدون فرصة استراحة"
                          >
                            🔗 دمج (0د)
                          </button>
                          {[5, 10, 15].map(preset => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                setTempBreakDurations(prev => {
                                  const next = [...prev];
                                  next[bIdx] = preset;
                                  return next;
                                });
                              }}
                              className={`px-2 text-[10px] font-bold py-1 rounded transition-colors ${
                                bDur === preset ? 'bg-pink-600 text-white font-black' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                              }`}
                            >
                              {preset}د
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. Live Calculated Timeline Preview */}
              <div className="bg-slate-900 text-white p-3 rounded-2xl border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-amber-300 border-b border-slate-800 pb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    معاينة حية ومباشرة للجدول الزمني:
                  </span>
                  <span className="text-[11px] text-slate-400">بداية الدوام: {config.schoolStartHour || '08:00'} صباحاً</span>
                </div>

                <div className="flex items-center gap-1 overflow-x-auto py-1 text-[11px] font-mono no-scrollbar">
                  {(() => {
                    const [sH, sM] = (config.schoolStartHour || '08:00').split(':').map(Number);
                    let curMin = (sH || 8) * 60 + (sM || 0);

                    const f12 = (min: number) => {
                      let h = Math.floor(min / 60);
                      const m = min % 60;
                      const p = h >= 12 ? 'م' : 'ص';
                      h = h % 12;
                      if (h === 0) h = 12;
                      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}${p}`;
                    };

                    const timeline: React.ReactNode[] = [];
                    for (let l = 1; l <= 6; l++) {
                      const dur = tempLessonDurations[l - 1] || 45;
                      const st = f12(curMin);
                      curMin += dur;
                      const en = f12(curMin);

                      timeline.push(
                        <div key={`l-${l}`} className="flex-1 min-w-[76px] bg-blue-900/60 border border-blue-400/40 rounded-xl p-1 text-center font-sans">
                          <div className="text-[10px] text-blue-200 font-bold truncate">الدرس {l}</div>
                          <div className="text-[9.5px] text-amber-300 font-black font-mono">{st}-{en}</div>
                          <div className="text-[9px] text-slate-300 font-mono">({dur} د)</div>
                        </div>
                      );

                      if (l < 6) {
                        const bDur = tempBreakDurations[l - 1] ?? 10;
                        if (Number(bDur) > 0) {
                          const bSt = f12(curMin);
                          curMin += bDur;
                          const bEn = f12(curMin);
                          timeline.push(
                            <div key={`b-${l}`} className="min-w-[42px] bg-pink-900/60 border border-pink-400/40 rounded-xl p-1 text-center font-sans">
                              <div className="text-[9px] text-pink-300 font-bold">فرصة</div>
                              <div className="text-[8.5px] text-pink-200 font-mono">{bDur}د</div>
                            </div>
                          );
                        } else {
                          timeline.push(
                            <div key={`m-${l}`} className="px-1 text-[10px] text-amber-400 font-black" title="دمج درسين متتاليين">
                              🔗
                            </div>
                          );
                        }
                      }
                    }
                    return timeline;
                  })()}
                </div>
              </div>

              {timingSaveSuccessMsg && (
                <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-black rounded-xl text-center animate-bounce">
                  {timingSaveSuccessMsg}
                </div>
              )}

              {/* Actions Footer */}
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    const defL = [45, 45, 45, 45, 45, 45];
                    const defB = [10, 10, 10, 10, 10];
                    setTempLessonDurations(defL);
                    setTempBreakDurations(defB);
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all cursor-pointer"
                >
                  استعادة التوقيت الموحد (45د/10د) 🔄
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTimingsModal(false)}
                    className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all cursor-pointer"
                  >
                    إلغاء
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const updatedConfig: AppConfig = {
                        ...config,
                        customLessonDurations: [...tempLessonDurations],
                        customBreakDurations: [...tempBreakDurations]
                      };

                      if (setConfig) {
                        setConfig(updatedConfig);
                      }
                      localStorage.setItem('diyala_school_config', JSON.stringify(updatedConfig));

                      setTimingSaveSuccessMsg('تم حفظ وتطبيق توقيتات الحصص والفرص والدمج بنجاح! ✓');
                      setTimeout(() => {
                        setTimingSaveSuccessMsg('');
                        setShowTimingsModal(false);
                      }, 1200);
                    }}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 text-xs font-black shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-slate-950" />
                    <span>حفظ التوقيتات وتطبيقها فوراً ✓</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        </Portal>
      )}

      {/* Print Preview Modal */}
      <PrintPreviewModal
        isOpen={showPrintPreviewModal}
        onClose={() => setShowPrintPreviewModal(false)}
        title={`جدول الحصص والتوقيتات - يوم (${selectedDay})`}
        subtitle="معاينة الجدول الدراسي والتوقيتات للطباعة الرسمية"
        config={config}
        defaultOrientation="landscape"
        hideOfficialHeader={true}
        hideFooterSignatures={true}
        hideWatermark={true}
        hideSeal={true}
      >
        <div className="space-y-3 font-tajawal dir-rtl text-slate-900">
          
          {/* Top Title Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between bg-gradient-to-r from-sky-900 via-indigo-900 to-sky-900 text-white px-4 py-2.5 rounded-2xl border-2 border-sky-600 shadow-sm gap-2">
            <div className="flex items-center gap-2">
              <span className="text-base md:text-lg font-black text-amber-300">{config.schoolName || 'المدرسة النموذجية'}</span>
              <span className="text-xs text-sky-200 font-bold">| جدول توزيع الحصص والتوقيتات الأسبوعي - يوم ({selectedDay})</span>
            </div>
            <div className="text-xs text-sky-100 font-mono font-bold bg-white/10 px-3 py-1 rounded-xl border border-white/20">
              بداية الدوام: <span className="text-amber-300 font-black">{config.schoolStartHour}</span> | الحصة: <span className="text-amber-300 font-black">{config.lessonDurationMinutes} د</span> | الفرصة: <span className="text-pink-300 font-black">{config.breakDurationMinutes} د</span>
            </div>
          </div>

          {/* Table Matching the Live Schedule Style Exactly */}
          <div className="overflow-x-auto bg-[#e6f4f1] p-2 rounded-2xl border-2 border-sky-300 shadow-sm">
            <table className="w-full text-center border-separate border-spacing-1 text-xs">
              <thead>
                {/* Row 1: Timings Header */}
                <tr className="bg-sky-900 text-white text-xs font-mono">
                  <th className="py-2 px-2 rounded-xl bg-sky-950 text-amber-300 font-sans font-black w-36 text-center">
                    توقيت الدرس ←
                  </th>
                  {slotTimings.map((st, i) => (
                    <th 
                      key={i} 
                      className={`py-2 px-1 rounded-xl font-black text-[11px] ${
                        st.type === 'break' ? (st.dur === 0 ? 'bg-pink-200 text-pink-950 font-bold' : 'bg-pink-600 text-white') : 'bg-sky-800 text-white'
                      }`}
                    >
                      {st.type === 'break' && st.dur === 0 ? 'دمج' : (
                      <span className={`flex flex-col items-center leading-tight whitespace-nowrap ${st.type === 'break' ? 'text-[9px]' : ''}`} dir="ltr">
                        <span>{st.start}</span>
                        <span className="opacity-80">{st.end}</span>
                      </span>
                    )}
                    </th>
                  ))}
                </tr>

                {/* Row 2: Columns Titles with Distinct Colors */}
                <tr className="text-xs font-black">
                  <th className="py-2 px-2 rounded-xl bg-sky-800 text-amber-200">الصفوف والشعب</th>
                  <th className="py-2 px-1 rounded-xl bg-sky-200 text-sky-950">الدرس الأول</th>
                  <th className="py-2 px-1 rounded-xl bg-pink-200 text-pink-950 text-[11px]">{config.breakDurationMinutes} د</th>
                  <th className="py-2 px-1 rounded-xl bg-cyan-200 text-cyan-950">الدرس الثاني</th>
                  <th className="py-2 px-1 rounded-xl bg-pink-200 text-pink-950 text-[11px]">{config.breakDurationMinutes} د</th>
                  <th className="py-2 px-1 rounded-xl bg-amber-200 text-amber-950">الدرس الثالث</th>
                  <th className="py-2 px-1 rounded-xl bg-pink-200 text-pink-950 text-[11px]">{config.breakDurationMinutes} د</th>
                  <th className="py-2 px-1 rounded-xl bg-emerald-200 text-emerald-950">الدرس الرابع</th>
                  <th className="py-2 px-1 rounded-xl bg-pink-200 text-pink-950 text-[11px]">{config.breakDurationMinutes} د</th>
                  <th className="py-2 px-1 rounded-xl bg-indigo-200 text-indigo-950">الدرس الخامس</th>
                  <th className="py-2 px-1 rounded-xl bg-pink-200 text-pink-950 text-[11px]">{config.breakDurationMinutes} د</th>
                  <th className="py-2 px-1 rounded-xl bg-rose-200 text-rose-950">الدرس السادس</th>
                </tr>
              </thead>

              <tbody className="text-xs">
                {currentDayRows.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-8 text-center text-slate-500 font-bold bg-white rounded-xl">
                      لا توجد حصص مضافة لهذا اليوم
                    </td>
                  </tr>
                ) : (
                  currentDayRows.map((row) => (
                    <tr key={row.id}>
                      {/* Class & Section */}
                      <td className="p-0.5 align-middle bg-[#e6f4f1]">
                        <div className="px-2.5 py-1.5 rounded-xl border-2 border-sky-300 bg-white font-black text-slate-900 text-right shadow-2xs min-h-[54px] flex flex-col justify-center">
                          <span className="text-sky-950 font-black text-xs block leading-tight">
                            {row.grade} ({row.section})
                          </span>
                          <span className="text-[10px] text-slate-600 font-bold block mt-0.5">
                            مرشد: {cleanTeacherName(row.teacherInCharge)}
                          </span>
                        </div>
                      </td>

                      {/* 6 Lessons & 5 Breaks */}
                      {['lesson1', 'lesson2', 'lesson3', 'lesson4', 'lesson5', 'lesson6'].map((lKey, idx) => {
                        const cell = row.lessons[lKey as keyof typeof row.lessons];
                        const isVacant = cell?.isOff || cell?.subject === 'شاغر / نشاط حر' || cell?.teacherName === 'شاغر';

                        return (
                          <React.Fragment key={lKey}>
                            <td className="p-0.5 align-middle bg-[#e6f4f1]">
                              <div className={`px-1.5 py-1 rounded-xl border-2 text-center min-h-[54px] flex flex-col justify-center items-center shadow-2xs ${
                                cell?.isOff 
                                  ? 'bg-rose-50 text-rose-900 border-rose-300 font-bold' 
                                  : isVacant
                                  ? 'bg-slate-100/90 text-slate-500 border-dashed border-slate-300 font-bold'
                                  : 'bg-white text-slate-900 border-slate-300'
                              }`}>
                                {cell?.isOff ? (
                                  <span className="text-[10px] font-black text-rose-700 bg-rose-200/80 px-2 py-0.5 rounded-md border border-rose-300">
                                    شاغرة
                                  </span>
                                ) : isVacant ? (
                                  <span className="text-[11px] font-bold text-slate-500">
                                    شاغر
                                  </span>
                                ) : (
                                  <div className="space-y-0.5 w-full">
                                    <span className="font-black text-xs block leading-tight text-slate-900 truncate">
                                      {cell?.subject || 'مادة'}
                                    </span>
                                    <span className="text-[10px] font-bold block leading-tight text-slate-600 truncate">
                                      {cleanTeacherName(cell?.teacherName)}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Break column */}
                            {idx < 5 && (
                              <td className="p-0.5 align-middle bg-[#e6f4f1] text-center w-8">
                                <div className="py-1 rounded-xl bg-pink-100 text-pink-950 border border-pink-300 text-[10px] font-black flex items-center justify-center min-h-[54px]">
                                  {slotTimings[idx * 2 + 1]?.name}
                                </div>
                              </td>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-300 text-xs font-tajawal text-slate-700 flex justify-between items-center">
            <span>عدد الشعب في الجدول: <strong>{currentDayRows.length} شعبة</strong></span>
          </div>

        </div>
      </PrintPreviewModal>

      {/* Datalists for Quick Schedule Input */}
      <datalist id="schedule-teachers-list">
        {staffList.map(stf => {
          const fullName = (stf.fullName || `${stf.firstName} ${stf.secondName}`).trim();
          const spec = stf.specialization ? ` (${stf.specialization})` : '';
          return <option key={stf.id} value={fullName}>{fullName}{spec}</option>;
        })}
        <option value="شاغر" />
      </datalist>

      <datalist id="schedule-subjects-list">
        {COMMON_SCHEDULE_SUBJECTS.map(sub => (
          <option key={sub} value={sub} />
        ))}
      </datalist>

    </div>
  );
};

// Subcomponent: Lesson Cell in schedule
const cleanTeacherName = (name?: string) => {
  if (!name) return 'غير مخصص';
  let cleaned = name.replace(/^(أ\.|أستاذ\s*|د\.|م\.|السيد\s*)\s*/gi, '').trim();
  const tokens = cleaned.split(/\s+/).filter(t => t.length > 0);
  if (tokens.length >= 3) {
    return `${tokens[0]} ${tokens[1]} ${tokens[2]}`;
  }
  return cleaned;
};

const LessonCell: React.FC<{
  cell: ScheduleCell;
  isActive: boolean;
  columnBgClass?: string;
  onClick: () => void;
}> = ({ cell, isActive, columnBgClass = 'bg-[#e6f4f1]', onClick }) => {
  const isTeacherOnlyVacant =
    !cell.isOff &&
    Boolean(cell.subject && !cell.subject.includes('شاغر')) &&
    (!cell.teacherName || cell.teacherName.trim() === '' || cell.teacherName.includes('شاغر'));
  const displayTeacher = isTeacherOnlyVacant ? '⚠️ شاغر (بلا أستاذ)' : cleanTeacherName(cell.teacherName);

  return (
    <td 
      onClick={onClick}
      className={`p-0.5 align-middle cursor-pointer transition-all ${columnBgClass}`}
    >
      <div className={`px-1.5 py-1 rounded-xl border-2 transition-all hover:scale-[1.02] relative text-center min-h-[56px] flex flex-col justify-center items-center ${
        isActive 
          ? 'bg-amber-300 text-slate-950 font-black border-amber-500 shadow-md ring-2 ring-amber-400' 
          : cell.isOff 
          ? 'bg-rose-50 text-rose-900 border-rose-300 font-bold shadow-2xs' 
          : isTeacherOnlyVacant
          ? 'bg-amber-50 text-rose-950 border-rose-400 border-dashed font-black shadow-2xs'
          : 'bg-white text-slate-900 border-slate-300/90 shadow-2xs hover:border-sky-400'
      }`}>
        {isActive && (
          <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded-full text-[8px] font-black bg-rose-600 text-white shadow-xs whitespace-nowrap animate-pulse">
            الدرس الحالي
          </span>
        )}

        {cell.isOff ? (
          <span className="text-[10px] font-black text-rose-700 bg-rose-200/80 px-1.5 py-0.5 rounded-lg border border-rose-300 inline-block">
            شاغرة (Off)
          </span>
        ) : (
          <div className="space-y-0.5 w-full">
            <span className="font-black text-xs block leading-tight text-slate-900 truncate max-w-full">
              {cell.subject || 'بدون مادة'}
            </span>
            <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-full inline-block whitespace-nowrap truncate max-w-full ${
              isTeacherOnlyVacant
                ? 'text-rose-800 bg-rose-100 border border-rose-300'
                : 'text-slate-800 bg-slate-100 border border-slate-300'
            }`}>
              {displayTeacher}
            </span>
          </div>
        )}
      </div>
    </td>
  );
};

// Subcomponent: Break Cell in schedule (Slim bar, with merged support if 0 minutes)
const BreakCell: React.FC<{ isActive: boolean; durationMinutes?: number }> = ({ isActive, durationMinutes }) => {
  const isMerged = durationMinutes === 0;
  return (
    <td className="p-0.5 align-middle bg-[#e6f4f1] w-6 min-w-[22px] max-w-[28px]" title={isMerged ? "درسان مدمجان (بدون استراحة)" : `استراحة ${durationMinutes ?? 10} دقيقة`}>
      <div className={`w-full rounded-xl border-2 transition-all min-h-[56px] flex flex-col items-center justify-center ${
        isActive 
          ? 'bg-emerald-500 border-emerald-600 animate-pulse shadow-md' 
          : isMerged
            ? 'bg-amber-100/90 border-amber-400 border-dashed shadow-2xs'
            : 'bg-pink-100/90 border-pink-300 shadow-2xs'
      }`}>
        {isMerged ? (
          <span className="text-[9px] font-black text-amber-800 rotate-90 whitespace-nowrap select-none">دمج</span>
        ) : (
          <div className="w-1 h-6 bg-pink-400/60 rounded-full"></div>
        )}
      </div>
    </td>
  );
};
