import { 
  SupervisorSchool, 
  SupervisorTeacher, 
  SubjectStaffBalance, 
  ReallocationProposal, 
  DirectorateDashboardStats,
  SchoolTier,
  StaffMovementType,
  SchoolAdminStaffAnalysis,
  SchoolSectionCapacityAnalysis,
  SchoolComprehensiveProfile
} from '../types';

// ==========================================
// 1. Initial Mock Dataset (Strict Two-Tier Pools)
// ==========================================

export const INITIAL_MOCK_SCHOOLS: SupervisorSchool[] = [
  // إدارة التعليم الابتدائي (معزولة تماماً)
  {
    id: 'sch_pri_01',
    name: 'مدرسة النور الابتدائية للبنين',
    tier: 'primary',
    stage: 'primary',
    shift: 'morning',
    gender: 'boys',
    managerName: 'أ. جاسم محمد البياتي',
    district: 'بغداد - الكرخ الأولى',
    sectionsCount: 12,
    studentsCount: 420,
    vacantClassrooms: 2,
    totalClassrooms: 14,
    pairingCode: 'SCH-P01',
    vicePrincipalsCount: 2, // المستحق 2 => مكتفٍ
    clerksCount: 1,         // المستحق 2 => حاجة لكاتب
    serviceWorkersCount: 3  // المستحق 3 => مكتفٍ
  },
  {
    id: 'sch_pri_02',
    name: 'مدرسة الأمل الابتدائية للبنات',
    tier: 'primary',
    stage: 'primary',
    shift: 'morning',
    gender: 'girls',
    managerName: 'أ. هدى كريم العبيدي',
    district: 'بغداد - الكرخ الأولى',
    sectionsCount: 10,
    studentsCount: 350,
    vacantClassrooms: 1,
    totalClassrooms: 11,
    pairingCode: 'SCH-P02',
    vicePrincipalsCount: 1, // المستحق 2 => حاجة لمعاون
    clerksCount: 1,         // المستحق 1 => مكتفٍ
    serviceWorkersCount: 1  // المستحق 2 => حاجة لموظف خدمة
  },

  // إدارة التعليم الثانوي الموحد (متوسط + إعدادي + ثانوي، صباحي ومسائي)
  {
    id: 'sch_sec_01',
    name: 'ثانوية الرافدين للبنين',
    tier: 'secondary',
    stage: 'secondary',
    shift: 'morning',
    gender: 'boys',
    managerName: 'أ. د. رعد سالم المشهداني',
    district: 'بغداد - الكرخ الأولى',
    sectionsCount: 14,
    studentsCount: 540,
    vacantClassrooms: 3,
    totalClassrooms: 17,
    pairingCode: 'SCH-S01',
    vicePrincipalsCount: 3, // المستحق 2 => معاون فائض
    clerksCount: 2,         // المستحق 2 => مكتفٍ
    serviceWorkersCount: 4  // المستحق 4 => مكتفٍ
  },
  {
    id: 'sch_sec_02',
    name: 'ثانوية بلقيس للبنات',
    tier: 'secondary',
    stage: 'preparatory',
    shift: 'morning',
    gender: 'girls',
    managerName: 'أ. زينب عبد الحسين الربيعي',
    district: 'بغداد - الكرخ الأولى',
    sectionsCount: 12,
    studentsCount: 480,
    vacantClassrooms: 0,
    totalClassrooms: 12,
    pairingCode: 'SCH-S02',
    vicePrincipalsCount: 2, // المستحق 2 => مكتفٍ
    clerksCount: 1,         // المستحق 2 => حاجة لكاتب
    serviceWorkersCount: 2  // المستحق 3 => حاجة لموظف خدمة
  },
  {
    id: 'sch_sec_03',
    name: 'متوسطة المستقبل المسائية للبنين',
    tier: 'secondary',
    stage: 'intermediate',
    shift: 'evening',
    gender: 'boys',
    managerName: 'أ. ماجد حامد السعدي',
    district: 'بغداد - الكرخ الأولى',
    sectionsCount: 8,
    studentsCount: 290,
    vacantClassrooms: 4,
    totalClassrooms: 12,
    pairingCode: 'SCH-S03',
    vicePrincipalsCount: 1, // المستحق 1 => مكتفٍ
    clerksCount: 1,         // المستحق 1 => مكتفٍ
    serviceWorkersCount: 2  // المستحق 2 => مكتفٍ
  }
];

export const INITIAL_MOCK_TEACHERS: SupervisorTeacher[] = [
  // ملاك ثانوية الرافدين للبنين (فائض في الرياضيات، شاغر في الفيزياء)
  {
    id: 't_raf_01',
    assignedClasses: ["الرابع العلمي / أ","الرابع العلمي / ب"],
    name: 'أحمد محمود السامرائي',
    specialization: 'الرياضيات',
    schoolId: 'sch_sec_01',
    gender: 'male',
    joinedSchoolDate: '2023-10-15', // أحدث مباشرة في المدرسة (المرشح الأول لحركة الملاك)
    firstEmploymentDate: '2016-01-10',
    birthDate: '1988-04-12',
    weeklyQuota: 24,
    assignedLessons: 14 // لديه 10 حصص فائضة (مرشح مثالي لإكمال النصاب في مدرسة أخرى)
  },
  {
    id: 't_raf_02',
    assignedClasses: ["الخامس العلمي / أ","الخامس العلمي / ب","الخامس الأدبي"],
    name: 'عمار فاضل الجبوري',
    specialization: 'الرياضيات',
    schoolId: 'sch_sec_01',
    gender: 'male',
    joinedSchoolDate: '2018-09-01',
    firstEmploymentDate: '2012-11-20',
    birthDate: '1984-08-25',
    weeklyQuota: 24,
    assignedLessons: 24
  },
  {
    id: 't_raf_03',
    assignedClasses: ["السادس العلمي / أ","السادس العلمي / ب"],
    name: 'حسين علي الخزرجي',
    specialization: 'الرياضيات',
    schoolId: 'sch_sec_01',
    gender: 'male',
    joinedSchoolDate: '2015-10-01',
    firstEmploymentDate: '2010-02-14',
    birthDate: '1982-01-30',
    weeklyQuota: 20,
    assignedLessons: 20
  },
  {
    id: 't_raf_04',
    assignedClasses: ["الرابع الأدبي / أ","الرابع الأدبي / ب"],
    name: 'مصطفى صادق الكلابي',
    specialization: 'الرياضيات',
    schoolId: 'sch_sec_01',
    gender: 'male',
    joinedSchoolDate: '2024-02-01',
    firstEmploymentDate: '2019-12-01',
    birthDate: '1992-06-18',
    weeklyQuota: 24,
    assignedLessons: 12
  },
  {
    id: 't_raf_05',
    assignedClasses: ["الرابع العلمي / أ","الخامس العلمي / أ","السادس العلمي / أ"],
    name: 'بشير عبد الكريم الكرخي',
    specialization: 'اللغة الإنكليزية',
    schoolId: 'sch_sec_01',
    gender: 'male',
    joinedSchoolDate: '2020-09-15',
    firstEmploymentDate: '2015-03-01',
    birthDate: '1989-11-04',
    weeklyQuota: 24,
    assignedLessons: 24
  },
  {
    id: 't_raf_06',
    assignedClasses: ["الرابع العلمي / أ","الخامس العلمي / أ","السادس العلمي / أ"],
    name: 'حيدر صباح التميمي',
    specialization: 'الفيزياء',
    schoolId: 'sch_sec_01',
    gender: 'male',
    joinedSchoolDate: '2021-11-10',
    firstEmploymentDate: '2017-04-12',
    birthDate: '1990-09-14',
    weeklyQuota: 24,
    assignedLessons: 24
  },

  // ملاك ثانوية بلقيس للبنات (شاغر في الرياضيات، فائض في الفيزياء)
  {
    id: 't_blq_01',
    assignedClasses: ["الأول متوسط / أ","الأول متوسط / ب","الثاني متوسط / أ"],
    name: 'ميساء إبراهيم الحيالي',
    specialization: 'الرياضيات',
    schoolId: 'sch_sec_02',
    gender: 'female',
    joinedSchoolDate: '2017-10-01',
    firstEmploymentDate: '2011-01-15',
    birthDate: '1983-05-19',
    weeklyQuota: 24,
    assignedLessons: 24
  },
  {
    id: 't_blq_02',
    assignedClasses: ["الثالث متوسط / أ","الثالث متوسط / ب"],
    name: 'سحر عبد الله الزيدي',
    specialization: 'الفيزياء',
    schoolId: 'sch_sec_02',
    gender: 'female',
    joinedSchoolDate: '2024-01-10', // أحدث مباشرة
    firstEmploymentDate: '2018-09-20',
    birthDate: '1991-03-22',
    weeklyQuota: 24,
    assignedLessons: 14 // فائض 10 حصص
  },
  {
    id: 't_blq_03',
    assignedClasses: ["الثاني متوسط / أ","الثاني متوسط / ب"],
    name: 'فاطمة جواد الموسوي',
    specialization: 'الفيزياء',
    schoolId: 'sch_sec_02',
    gender: 'female',
    joinedSchoolDate: '2016-09-01',
    firstEmploymentDate: '2010-10-10',
    birthDate: '1985-07-11',
    weeklyQuota: 20,
    assignedLessons: 20
  },

  // ملاك متوسطة المستقبل المسائية للبنين (شاغر حاد في الرياضيات، دوام مسائي = ذكور حصراً)
  {
    id: 't_mst_01',
    assignedClasses: ["الأول متوسط / أ","الثاني متوسط / أ","الثالث متوسط / أ"],
    name: 'سلمان داود الشمري',
    specialization: 'اللغة العربية',
    schoolId: 'sch_sec_03',
    gender: 'male',
    joinedSchoolDate: '2022-10-01',
    firstEmploymentDate: '2014-05-15',
    birthDate: '1987-12-08',
    weeklyQuota: 24,
    assignedLessons: 24
  },
  {
    id: 't_mst_02',
    assignedClasses: ["الأول متوسط / أ","الثاني متوسط / أ","الثالث متوسط / أ"],
    name: 'ضرغام علي الدليمي',
    specialization: 'الفيزياء',
    schoolId: 'sch_sec_03',
    gender: 'male',
    joinedSchoolDate: '2023-01-15',
    firstEmploymentDate: '2016-08-01',
    birthDate: '1990-02-14',
    weeklyQuota: 24,
    assignedLessons: 24
  },

  // ملاك مدرسة النور الابتدائية (فائض لغة عربية)
  {
    id: 't_pri1_01',
    assignedClasses: ["الخامس الابتدائي / أ","الخامس الابتدائي / ب"],
    name: 'خالد وليد العاني',
    specialization: 'اللغة العربية',
    schoolId: 'sch_pri_01',
    gender: 'male',
    joinedSchoolDate: '2024-03-01', // الأحدث مباشرة
    firstEmploymentDate: '2020-01-10',
    birthDate: '1994-10-15',
    weeklyQuota: 24,
    assignedLessons: 14 // فائض 10 حصص لإكمال النصاب
  },
  {
    id: 't_pri1_02',
    assignedClasses: ["السادس الابتدائي / أ","السادس الابتدائي / ب"],
    name: 'طه ياسين القيسي',
    specialization: 'اللغة العربية',
    schoolId: 'sch_pri_01',
    gender: 'male',
    joinedSchoolDate: '2018-09-15',
    firstEmploymentDate: '2013-09-01',
    birthDate: '1986-04-05',
    weeklyQuota: 24,
    assignedLessons: 24
  },
  {
    id: 't_pri1_03',
    assignedClasses: ["الرابع الابتدائي / أ","الرابع الابتدائي / ب"],
    name: 'سامر عدنان العبيدي',
    specialization: 'اللغة العربية',
    schoolId: 'sch_pri_01',
    gender: 'male',
    joinedSchoolDate: '2016-10-01',
    firstEmploymentDate: '2011-03-12',
    birthDate: '1984-08-19',
    weeklyQuota: 20,
    assignedLessons: 20
  },
  {
    id: 't_pri1_04',
    assignedClasses: ["الخامس الابتدائي / أ","السادس الابتدائي / أ","السادس الابتدائي / ب"],
    name: 'عمر طارق النعيمي',
    specialization: 'الرياضيات',
    schoolId: 'sch_pri_01',
    gender: 'male',
    joinedSchoolDate: '2022-11-01',
    firstEmploymentDate: '2018-02-20',
    birthDate: '1992-05-30',
    weeklyQuota: 24,
    assignedLessons: 24
  },

  // ملاك مدرسة الأمل الابتدائية (شاغر في اللغة العربية)
  {
    id: 't_pri2_01',
    assignedClasses: ["الخامس الابتدائي / أ","السادس الابتدائي / أ"],
    name: 'نور الهدى صالح الشكرجي',
    specialization: 'اللغة العربية',
    schoolId: 'sch_pri_02',
    gender: 'female',
    joinedSchoolDate: '2019-10-01',
    firstEmploymentDate: '2014-04-10',
    birthDate: '1988-09-12',
    weeklyQuota: 24,
    assignedLessons: 24
  },
  {
    id: 't_pri2_02',
    assignedClasses: ["الرابع الابتدائي / أ","الخامس الابتدائي / أ","السادس الابتدائي / أ"],
    name: 'مروة عبد الكريم الحديثي',
    specialization: 'الرياضيات',
    schoolId: 'sch_pri_02',
    gender: 'female',
    joinedSchoolDate: '2021-09-15',
    firstEmploymentDate: '2017-06-01',
    birthDate: '1991-11-28',
    weeklyQuota: 24,
    assignedLessons: 24
  }
];

// ==========================================
// 2. Curricular Quotas per Section
// ==========================================

export const SUBJECT_LESSONS_PER_SECTION: Record<SchoolTier, Record<string, number>> = {
  primary: {
    'اللغة العربية': 6,
    'الرياضيات': 5,
    'اللغة الإنكليزية': 4,
    'العلوم': 4,
    'التربية الإسلامية': 3,
    'الاجتماعيات': 3
  },
  secondary: {
    'الرياضيات': 5,
    'اللغة العربية': 5,
    'اللغة الإنكليزية': 5,
    'الفيزياء': 3,
    'الكيمياء': 3,
    'الأحياء': 3,
    'التربية الإسلامية': 2,
    'الاجتماعيات': 3,
    'الحاسوب': 2
  }
};

/**
 * حساب نصاب التدريسي القانوني مع احتساب:
 * 1. عامل العمر وتخفيض السن (نظام وزارة التربية: السن 50 سنة فأكثر يخفض النصاب إلى 20 حصة، والسن 55 سنة فأكثر يخفض إلى 18 حصة، والسن 58 يخفض إلى 16 حصة).
 * 2. احتساب المدير والمعاون حسب الحصص المقررة:
 *    - المدير: يعفى أو يُكلف بنصاب مخفف (4 إلى 6 حصص حسب حجم المدرسة) أو إعفاء كامل عند تجاوز 8 شعب.
 *    - المعاون: نصاب مخفف قانوني (6 إلى 8 حصص أسبوعياً) للمساهمة في سد شواغر مادته الأصلية.
 */
export function calculateLegalWeeklyQuota(teacher: SupervisorTeacher, sectionsCount: number = 10): number {
  // احتساب العمر بالسنوات
  let age = 35;
  if (teacher.birthDate) {
    const birthYear = parseInt(teacher.birthDate.substring(0, 4), 10);
    if (!isNaN(birthYear)) {
      age = new Date().getFullYear() - birthYear;
    }
  }

  // إذا كان مدير مدرسة
  if (teacher.role === 'principal' || teacher.name.includes('مدير')) {
    return sectionsCount >= 10 ? 0 : 4; // إعفاء للمدارس 10 شعب فما فوق، أو 4 حصص
  }

  // إذا كان معاون مدرسة
  if (teacher.role === 'vice_principal' || teacher.name.includes('معاون')) {
    return sectionsCount >= 14 ? 4 : 6; // نصاب المعاون المقرر
  }

  // إذا كان مدرساً عادياً (تطبيق ضوابط السن والتخفيض الوزاري)
  if (age >= 58) {
    return 16;
  } else if (age >= 55) {
    return 18;
  } else if (age >= 50) {
    return 20;
  }

  return teacher.weeklyQuota || 24;
}

// ==========================================
// 3. Balance Calculation Engine (ميزان الملاك والشواغر)
// ==========================================

export function calculateStaffBalance(
  schools: SupervisorSchool[],
  teachers: SupervisorTeacher[],
  tierFilter?: SchoolTier
): SubjectStaffBalance[] {
  const balances: SubjectStaffBalance[] = [];
  const targetSchools = tierFilter ? schools.filter(s => s.tier === tierFilter) : schools;

  targetSchools.forEach(school => {
    const quotaMap = SUBJECT_LESSONS_PER_SECTION[school.tier] || {};
    const schoolTeachers = teachers.filter(t => t.schoolId === school.id);

    Object.entries(quotaMap).forEach(([subjectName, lessonsPerSection]) => {
      const requiredLessons = school.sectionsCount * lessonsPerSection;
      const subjectTeachers = schoolTeachers.filter(t => t.specialization === subjectName);

      // احتساب النصاب المتوفر بعد تطبيق عامل السن ونصاب الإدارة المقررة
      const totalQuota = subjectTeachers.reduce((acc, t) => {
        const legalQuota = calculateLegalWeeklyQuota(t, school.sectionsCount);
        return acc + legalQuota;
      }, 0);

      const balanceHours = totalQuota - requiredLessons;

      let status: 'vacancy' | 'surplus' | 'stable' = 'stable';
      if (balanceHours <= -8) {
        status = 'vacancy'; // شاغر (ملاك غير مكتمل)
      } else if (balanceHours >= 16) {
        status = 'surplus'; // ملاك فائض
      }

      balances.push({
        id: `${school.id}_${subjectName}`,
        subjectName,
        schoolId: school.id,
        schoolName: school.name,
        tier: school.tier,
        teachersCount: subjectTeachers.length,
        totalQuota,
        requiredLessons,
        balanceHours,
        status
      });
    });
  });

  return balances;
}

// ==========================================
// 4. Proposed Staff Movements (حركات الملاك المقترحة: إكمال نصاب / تسوية)
// ==========================================

export function computeSmartReallocations(
  balances: SubjectStaffBalance[],
  schools: SupervisorSchool[],
  teachers: SupervisorTeacher[],
  tierFilter?: SchoolTier
): ReallocationProposal[] {
  const proposals: ReallocationProposal[] = [];
  const targetSchools = tierFilter ? schools.filter(s => s.tier === tierFilter) : schools;
  const schoolMap = new Map<string, SupervisorSchool>(targetSchools.map(s => [s.id, s]));

  const vacancies = balances.filter(b => b.status === 'vacancy' && (!tierFilter || b.tier === tierFilter));
  const surpluses = balances.filter(b => b.status === 'surplus' && (!tierFilter || b.tier === tierFilter));

  surpluses.forEach(surplus => {
    const srcSchool = schoolMap.get(surplus.schoolId);
    if (!srcSchool) return;

    // Matching vacancies in the SAME tier and for the SAME subject
    const matchingVacancies = vacancies.filter(
      vac => vac.tier === surplus.tier && vac.subjectName === surplus.subjectName
    );

    matchingVacancies.forEach(vacancy => {
      const targetSchool = schoolMap.get(vacancy.schoolId);
      if (!targetSchool) return;

      const candidates = teachers.filter(
        t => t.schoolId === srcSchool.id && t.specialization === surplus.subjectName
      );

      if (candidates.length === 0) return;

      // Ministerial Gender & Shift Rules
      let eligibleCandidates = candidates;
      if (targetSchool.shift === 'evening') {
        eligibleCandidates = eligibleCandidates.filter(t => t.gender === 'male');
      }

      if (targetSchool.gender === 'boys') {
        const maleCandidates = eligibleCandidates.filter(t => t.gender === 'male');
        if (maleCandidates.length > 0) {
          eligibleCandidates = maleCandidates;
        }
      }

      if (targetSchool.gender === 'girls') {
        const femaleCandidates = eligibleCandidates.filter(t => t.gender === 'female');
        if (femaleCandidates.length > 0) {
          eligibleCandidates = femaleCandidates;
        }
      }

      if (eligibleCandidates.length === 0) return;

      // Sort: latest joined school date first (الأحدث مباشرة يُرشح أولاً)
      eligibleCandidates.sort((a, b) => {
        return new Date(b.joinedSchoolDate).getTime() - new Date(a.joinedSchoolDate).getTime();
      });

      const selectedTeacher = eligibleCandidates[0];

      // Determine movement type:
      // If the teacher has remaining quota (assigned < weeklyQuota) or surplus is partial => 'quota_completion' (إكمال نصاب مع بقاء المدرس بملاكه)
      // Otherwise => 'reallocation' (تسوية ونقل ملاك)
      const isQuotaCompletion = (selectedTeacher.weeklyQuota - selectedTeacher.assignedLessons) >= 6;
      const movementType: StaffMovementType = isQuotaCompletion ? 'quota_completion' : 'reallocation';
      const lessonsCount = Math.min(Math.abs(vacancy.balanceHours), isQuotaCompletion ? (selectedTeacher.weeklyQuota - selectedTeacher.assignedLessons) : selectedTeacher.weeklyQuota);

      const justificationNotes: string[] = [
        `أسبقية الترشيح للأحدث مباشرة في ملاك المدرسة: تاريخ المباشرة (${selectedTeacher.joinedSchoolDate}).`,
        movementType === 'quota_completion'
          ? `إكمال نصاب تدريسي: سد (${lessonsCount}) حصص في مدرسة الشاغر مع بقاء المدرس ضمن كادر مدرسته الأصلية (${srcSchool.name}).`
          : `تسوية ونقل ملاك: معالجة الشاغر البالغ (${Math.abs(vacancy.balanceHours)}) حصة في مدرسة المستقبلة.`,
        `الاستيعاب الميداني: المدرسة المستقبلة تضم (${targetSchool.vacantClassrooms}) صفوف خالية صالحة لاستقبال الكوادر والطلبة.`
      ];

      if (targetSchool.shift === 'evening') {
        justificationNotes.push('مطابقة ضوابط الدوام المسائي: ترشيح كادر رجالي حصراً.');
      }

      const proposalId = `mov_${srcSchool.id}_${targetSchool.id}_${selectedTeacher.id}`;
      if (!proposals.some(p => p.teacher.id === selectedTeacher.id)) {
        proposals.push({
          id: proposalId,
          movementType,
          subjectName: surplus.subjectName,
          sourceSchool: srcSchool,
          targetSchool: targetSchool,
          teacher: selectedTeacher,
          lessonsCount,
          reason: movementType === 'quota_completion'
            ? `إكمال نصاب بمادة ${surplus.subjectName} (${lessonsCount} حصص) في ${targetSchool.name} مع الاحتفاظ بملاكه في ${srcSchool.name}`
            : `تسوية ونقل ملاك مادة ${surplus.subjectName} من ${srcSchool.name} إلى ${targetSchool.name} لسد الشاغر`,
          justificationNotes,
          priorityScore: Math.abs(vacancy.balanceHours) + targetSchool.vacantClassrooms * 5,
          status: 'recommended'
        });
      }
    });
  });

  return proposals.sort((a, b) => b.priorityScore - a.priorityScore);
}

// ==========================================
// 5. Directorate Stats
// ==========================================

export function computeDirectorateStats(
  schools: SupervisorSchool[],
  teachers: SupervisorTeacher[],
  balances: SubjectStaffBalance[],
  tierFilter?: SchoolTier
): DirectorateDashboardStats {
  const targetSchools = tierFilter ? schools.filter(s => s.tier === tierFilter) : schools;
  const targetSchoolIds = new Set(targetSchools.map(s => s.id));
  const targetTeachers = teachers.filter(t => targetSchoolIds.has(t.schoolId));
  const targetBalances = balances.filter(b => targetSchoolIds.has(b.schoolId));

  const primarySchoolsCount = targetSchools.filter(s => s.tier === 'primary').length;
  const secondarySchoolsCount = targetSchools.filter(s => s.tier === 'secondary').length;
  const totalStudents = targetSchools.reduce((acc, s) => acc + s.studentsCount, 0);
  const totalVacantClassrooms = targetSchools.reduce((acc, s) => acc + s.vacantClassrooms, 0);
  const totalVacancies = targetBalances.filter(b => b.status === 'vacancy').length;
  const totalSurpluses = targetBalances.filter(b => b.status === 'surplus').length;
  const totalStable = targetBalances.filter(b => b.status === 'stable').length;

  return {
    totalSchools: targetSchools.length,
    primarySchoolsCount,
    secondarySchoolsCount,
    totalTeachers: targetTeachers.length,
    totalStudents,
    totalVacancies,
    totalSurpluses,
    totalStable,
    totalVacantClassrooms
  };
}

// ==========================================
// 6. School Administrative & Service Staff Standards Analysis
// ==========================================

export function analyzeSchoolAdminStaff(school: SupervisorSchool): SchoolAdminStaffAnalysis {
  const students = school.studentsCount;

  // 1. المعاونون (Vice Principals):
  // حتى 300 طالب => 1 معاون
  // من 301 إلى 600 طالب => 2 معاونين
  // من 601 إلى 900 طالب => 3 معاونين
  // أكثر من 900 طالب => 4 معاونين (معاون إضافي لكل 300 طالب)
  let requiredVP = 1;
  if (students <= 300) {
    requiredVP = 1;
  } else if (students <= 600) {
    requiredVP = 2;
  } else if (students <= 900) {
    requiredVP = 3;
  } else {
    requiredVP = 3 + Math.ceil((students - 900) / 300);
  }

  const actualVP = school.vicePrincipalsCount ?? 1;
  const diffVP = actualVP - requiredVP;
  let statusVP: 'surplus' | 'deficit' | 'balanced' = 'balanced';
  let textVP = 'مكتفٍ حسب النظام المعتمد';
  if (diffVP > 0) {
    statusVP = 'surplus';
    textVP = `معاون فائض (+${diffVP})`;
  } else if (diffVP < 0) {
    statusVP = 'deficit';
    textVP = `حاجة لإضافة معاون (${Math.abs(diffVP)})`;
  }

  // 2. الكُتّاب والموظفون الإداريون (Clerks):
  // حتى 400 طالب => 1 كاتب
  // أكثر من 400 طالب => 2 كاتب
  // أكثر من 800 طالب => 3 كاتب
  let requiredClerks = 1;
  if (students <= 400) {
    requiredClerks = 1;
  } else if (students <= 800) {
    requiredClerks = 2;
  } else {
    requiredClerks = 3;
  }

  const actualClerks = school.clerksCount ?? 1;
  const diffClerks = actualClerks - requiredClerks;
  let statusClerks: 'surplus' | 'deficit' | 'balanced' = 'balanced';
  let textClerks = 'مكتفٍ حسب النظام المعتمد';
  if (diffClerks > 0) {
    statusClerks = 'surplus';
    textClerks = `كاتب فائض (+${diffClerks})`;
  } else if (diffClerks < 0) {
    statusClerks = 'deficit';
    textClerks = `حاجة لإضافة كاتب (${Math.abs(diffClerks)})`;
  }

  // 3. موظفو الخدمة والحرفيون (Service Workers):
  // حد أدنى 2 موظف للمدرسة، بالإضافة إلى موظف لكل 5 قاعات أو لكل 250 طالب
  const requiredService = Math.max(2, Math.ceil(school.totalClassrooms / 5));
  const actualService = school.serviceWorkersCount ?? 2;
  const diffService = actualService - requiredService;
  let statusService: 'surplus' | 'deficit' | 'balanced' = 'balanced';
  let textService = 'مكتفٍ حسب النظام المعتمد';
  if (diffService > 0) {
    statusService = 'surplus';
    textService = `موظف خدمة فائض (+${diffService})`;
  } else if (diffService < 0) {
    statusService = 'deficit';
    textService = `حاجة لموظف خدمة (${Math.abs(diffService)})`;
  }

  return {
    vicePrincipals: {
      actual: actualVP,
      required: requiredVP,
      diff: diffVP,
      status: statusVP,
      statusText: textVP
    },
    clerks: {
      actual: actualClerks,
      required: requiredClerks,
      diff: diffClerks,
      status: statusClerks,
      statusText: textClerks
    },
    serviceWorkers: {
      actual: actualService,
      required: requiredService,
      diff: diffService,
      status: statusService,
      statusText: textService
    }
  };
}

// ==========================================
// 7. Section Splitting & Merging Analysis
// ==========================================

export function analyzeSchoolSectionCapacity(school: SupervisorSchool): SchoolSectionCapacityAnalysis {
  const sections = Math.max(1, school.sectionsCount);
  const density = school.studentsCount / sections;
  const vacant = school.vacantClassrooms;

  if (density >= 40) {
    if (vacant > 0) {
      return {
        sectionsCount: school.sectionsCount,
        totalClassrooms: school.totalClassrooms,
        vacantClassrooms: vacant,
        studentsCount: school.studentsCount,
        density,
        recommendationType: 'split_possible',
        recommendationTitle: 'يوصى بشطر شعبة دراسية لتقليل الكثافة',
        recommendationDetails: `الكثافة مرتفعة (${density.toFixed(1)} طالب/شعبة) وتتوفر (${vacant}) قاعات خالية صالحة تسمح بالشطر فوراً وتحسين البيئة التعليمية.`
      };
    } else {
      return {
        sectionsCount: school.sectionsCount,
        totalClassrooms: school.totalClassrooms,
        vacantClassrooms: 0,
        studentsCount: school.studentsCount,
        density,
        recommendationType: 'split_needed_no_space',
        recommendationTitle: 'كثافة مرتفعة - يتعذر الشطر لعدم توفر قاعات',
        recommendationDetails: `الكثافة مرتفعة جداً (${density.toFixed(1)} طالب/شعبة) وتتطلب شطراً، لكن لا توجد أي صفوف خالية صالحة (0 قاعة). يوصى بتفويج روافد إلى المدارس المجاورة ذات الصفوف الخالية.`
      };
    }
  }

  if (density < 22 && school.sectionsCount > 1) {
    return {
      sectionsCount: school.sectionsCount,
      totalClassrooms: school.totalClassrooms,
      vacantClassrooms: vacant,
      studentsCount: school.studentsCount,
      density,
      recommendationType: 'merge_recommended',
      recommendationTitle: 'يوصى بدمج شعبتين لتوفير قاعة وملاك',
      recommendationDetails: `الكثافة منخفضة (${density.toFixed(1)} طالب/شعبة). دمج شعبتين سيوفر قاعة دراسية صالحة ويقلص الحاجة لملاك تدريسي إضافي.`
    };
  }

  return {
    sectionsCount: school.sectionsCount,
    totalClassrooms: school.totalClassrooms,
    vacantClassrooms: vacant,
    studentsCount: school.studentsCount,
    density,
    recommendationType: 'balanced',
    recommendationTitle: 'الكثافة متوازنة ومستقرة ومطابقة للضوابط',
    recommendationDetails: `معدل الكثافة (${density.toFixed(1)} طالب/شعبة) ضمن المدى القياسي المعتمد وزارياً (22 - 39 طالباً للشعبة).`
  };
}

// ==========================================
// 8. Comprehensive School Profile Builder
// ==========================================

export function getSchoolComprehensiveProfile(
  school: SupervisorSchool,
  teachers: SupervisorTeacher[],
  balances: SubjectStaffBalance[]
): SchoolComprehensiveProfile {
  const schoolTeachers = teachers.filter(t => t.schoolId === school.id);
  const schoolBalances = balances.filter(b => b.schoolId === school.id);

  const shortageBalances = schoolBalances.filter(b => b.status === 'vacancy');
  const surplusBalances = schoolBalances.filter(b => b.status === 'surplus');

  const totalShortageHours = shortageBalances.reduce((acc, b) => acc + Math.abs(b.balanceHours), 0);
  const totalSurplusHours = surplusBalances.reduce((acc, b) => acc + Math.max(0, b.balanceHours), 0);

  let overallStatus: 'stable' | 'vacancy' | 'surplus' | 'mixed' = 'stable';
  let badgeType: 'stable' | 'vacancy' | 'surplus' | 'mixed' = 'stable';
  let label = 'المدرسة مستقرة ومكتفية الملاك';
  let sublabel = 'كافة الحصص والمواد مغطاة بنصاب نظامي متكافئ ولا يوجد شواغر أو عجز';

  if (shortageBalances.length > 0 && surplusBalances.length > 0) {
    overallStatus = 'mixed';
    badgeType = 'mixed';
    label = 'تفاوت ومزيج في الملاك';
    sublabel = `يوجد شواغر في (${shortageBalances.length}) مواد دراسية (-${totalShortageHours} حصة) وفوائض في (${surplusBalances.length}) مواد (+${totalSurplusHours} حصة)`;
  } else if (shortageBalances.length > 0) {
    overallStatus = 'vacancy';
    badgeType = 'vacancy';
    label = 'يوجد شواغر / ملاك غير مكتمل';
    sublabel = `شواغر غير مغطاة في (${shortageBalances.length}) مواد دراسية بنقص إجمالي (${totalShortageHours}) حصة أسبوعية`;
  } else if (surplusBalances.length > 0) {
    overallStatus = 'surplus';
    badgeType = 'surplus';
    label = 'يوجد ملاك فائض';
    sublabel = `فائض تدريسي في (${surplusBalances.length}) مواد دراسية بزيادة (${totalSurplusHours}) حصة أسبوعية متاحة لإكمال النصاب`;
  }

  const adminAnalysis = analyzeSchoolAdminStaff(school);
  const capacityAnalysis = analyzeSchoolSectionCapacity(school);

  return {
    school,
    teachers: schoolTeachers,
    subjectBalances: schoolBalances,
    overallStatus,
    statusBadge: {
      label,
      sublabel,
      badgeType
    },
    totalShortageHours,
    totalSurplusHours,
    adminAnalysis,
    capacityAnalysis
  };
}
