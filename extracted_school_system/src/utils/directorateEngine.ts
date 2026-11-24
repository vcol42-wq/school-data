import { 
  SupervisorSchool, 
  SupervisorTeacher, 
  SubjectStaffBalance, 
  ReallocationProposal, 
  DirectorateDashboardStats,
  SchoolTier 
} from '../types';

// ==========================================
// 1. Initial Mock Dataset (Local Zero-Risk Simulation)
// ==========================================

export const INITIAL_MOCK_SCHOOLS: SupervisorSchool[] = [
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
    pairingCode: 'SCH-P01'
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
    pairingCode: 'SCH-P02'
  },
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
    pairingCode: 'SCH-S01'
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
    pairingCode: 'SCH-S02'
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
    pairingCode: 'SCH-S03'
  }
];

export const INITIAL_MOCK_TEACHERS: SupervisorTeacher[] = [
  // ثانوية الرافدين للبنين (فائض في الرياضيات، عجز في الفيزياء)
  {
    id: 't_raf_01',
    name: 'أحمد محمود السامرائي',
    specialization: 'الرياضيات',
    schoolId: 'sch_sec_01',
    gender: 'male',
    joinedSchoolDate: '2023-10-15', // أحدث مباشرة في المدرسة (المرشح الأول للنقل عند الفائض)
    firstEmploymentDate: '2016-01-10',
    birthDate: '1988-04-12',
    weeklyQuota: 24,
    assignedLessons: 18
  },
  {
    id: 't_raf_02',
    name: 'عمار فاضل الجبوري',
    specialization: 'الرياضيات',
    schoolId: 'sch_sec_01',
    gender: 'male',
    joinedSchoolDate: '2018-09-01', // أقدم في المدرسة
    firstEmploymentDate: '2012-11-20',
    birthDate: '1984-08-25',
    weeklyQuota: 24,
    assignedLessons: 24
  },
  {
    id: 't_raf_03',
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
    name: 'مصطفى صادق الكلابي',
    specialization: 'الرياضيات',
    schoolId: 'sch_sec_01',
    gender: 'male',
    joinedSchoolDate: '2024-02-01', // الأحدث جداً
    firstEmploymentDate: '2019-12-01',
    birthDate: '1992-06-18',
    weeklyQuota: 24,
    assignedLessons: 16
  },
  {
    id: 't_raf_05',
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

  // ثانوية بلقيس للبنات (عجز في الرياضيات، فائض في الفيزياء)
  {
    id: 't_blq_01',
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
    name: 'سحر عبد الله الزيدي',
    specialization: 'الفيزياء',
    schoolId: 'sch_sec_02',
    gender: 'female',
    joinedSchoolDate: '2024-01-10', // أحدث في المدرسة
    firstEmploymentDate: '2018-09-20',
    birthDate: '1991-03-22',
    weeklyQuota: 24,
    assignedLessons: 14
  },
  {
    id: 't_blq_03',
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

  // متوسطة المستقبل المسائية للبنين (عجز حاد في الرياضيات، دوام مسائي = ذكور حصراً)
  {
    id: 't_mst_01',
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

  // مدرسة النور الابتدائية (حوض ابتدائي مغلق)
  {
    id: 't_pri1_01',
    name: 'خالد وليد العاني',
    specialization: 'اللغة العربية',
    schoolId: 'sch_pri_01',
    gender: 'male',
    joinedSchoolDate: '2024-03-01', // أحدث في المدرسة
    firstEmploymentDate: '2020-01-10',
    birthDate: '1994-10-15',
    weeklyQuota: 24,
    assignedLessons: 18
  },
  {
    id: 't_pri1_02',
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

  // مدرسة الأمل الابتدائية (عجز في اللغة العربية)
  {
    id: 't_pri2_01',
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
// 2. Curricular Quotas per Section (الحصص الأسبوعية المعتمدة)
// ==========================================

const SUBJECT_LESSONS_PER_SECTION: Record<SchoolTier, Record<string, number>> = {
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

// ==========================================
// 3. Balance Calculation Engine (ميزان الحصص والشواغر)
// ==========================================

export function calculateStaffBalance(
  schools: SupervisorSchool[],
  teachers: SupervisorTeacher[]
): SubjectStaffBalance[] {
  const balances: SubjectStaffBalance[] = [];

  schools.forEach(school => {
    const quotaMap = SUBJECT_LESSONS_PER_SECTION[school.tier] || {};
    const schoolTeachers = teachers.filter(t => t.schoolId === school.id);

    Object.entries(quotaMap).forEach(([subjectName, lessonsPerSection]) => {
      const requiredLessons = school.sectionsCount * lessonsPerSection;
      const subjectTeachers = schoolTeachers.filter(t => t.specialization === subjectName);
      const totalQuota = subjectTeachers.reduce((acc, t) => acc + (t.weeklyQuota || 24), 0);
      const balanceHours = totalQuota - requiredLessons;

      let status: 'deficit' | 'surplus' | 'sufficient' = 'sufficient';
      // Threshold: if short by >= 8 lessons, marked as deficit; if surplus by >= 16 lessons, marked as surplus
      if (balanceHours <= -8) {
        status = 'deficit';
      } else if (balanceHours >= 16) {
        status = 'surplus';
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
// 4. Smart Reallocation & Secondment Engine (محرك التسوية والتنسيب الذكي)
// ==========================================

export function computeSmartReallocations(
  balances: SubjectStaffBalance[],
  schools: SupervisorSchool[],
  teachers: SupervisorTeacher[]
): ReallocationProposal[] {
  const proposals: ReallocationProposal[] = [];
  const schoolMap = new Map<string, SupervisorSchool>(schools.map(s => [s.id, s]));

  // Find all deficits and surpluses
  const deficits = balances.filter(b => b.status === 'deficit');
  const surpluses = balances.filter(b => b.status === 'surplus');

  surpluses.forEach(surplus => {
    const srcSchool = schoolMap.get(surplus.schoolId);
    if (!srcSchool) return;

    // Matching deficits in the SAME tier and for the SAME subject
    const matchingDeficits = deficits.filter(
      def => def.tier === surplus.tier && def.subjectName === surplus.subjectName
    );

    matchingDeficits.forEach(deficit => {
      const targetSchool = schoolMap.get(deficit.schoolId);
      if (!targetSchool) return;

      // Filter teachers of this subject in the surplus school
      const candidates = teachers.filter(
        t => t.schoolId === srcSchool.id && t.specialization === surplus.subjectName
      );

      if (candidates.length === 0) return;

      // Filter candidates based on Ministerial Gender Rules:
      // Rule 1: In Evening schools, ONLY male teachers are allowed
      let eligibleCandidates = candidates;
      if (targetSchool.shift === 'evening') {
        eligibleCandidates = eligibleCandidates.filter(t => t.gender === 'male');
      }

      // Rule 2: In Boys schools, prefer male teachers
      if (targetSchool.gender === 'boys') {
        const maleCandidates = eligibleCandidates.filter(t => t.gender === 'male');
        if (maleCandidates.length > 0) {
          eligibleCandidates = maleCandidates;
        }
      }

      // Rule 3: In Girls schools, prefer female teachers
      if (targetSchool.gender === 'girls') {
        const femaleCandidates = eligibleCandidates.filter(t => t.gender === 'female');
        if (femaleCandidates.length > 0) {
          eligibleCandidates = femaleCandidates;
        }
      }

      if (eligibleCandidates.length === 0) return;

      // Rule 4: Ministerial Juniority in School (الأحدث مباشرة في المدرسة يُنقل أولاً)
      // Sort candidates descending by joinedSchoolDate (latest date first)
      eligibleCandidates.sort((a, b) => {
        return new Date(b.joinedSchoolDate).getTime() - new Date(a.joinedSchoolDate).getTime();
      });

      const selectedTeacher = eligibleCandidates[0];

      // Build ministerial justification notes
      const justificationNotes: string[] = [
        `أسبقية النقل للأحدث مباشرة في ملاك المدرسة: باشر بتاريخ (${selectedTeacher.joinedSchoolDate}).`,
        `المدرسة المستقبلة تعاني من نقص فعلي قدره (${Math.abs(deficit.balanceHours)}) حصة أسبوعية في مادة (${surplus.subjectName}).`,
        `جاهزية البنية التحتية: المدرسة المستقبلة تضم (${targetSchool.vacantClassrooms}) صفوف خالية صالحة لاستيعاب الحصص والطلبة.`,
      ];

      if (targetSchool.shift === 'evening') {
        justificationNotes.push('مطابقة ضوابط الدوام المسائي: ترشيح كادر رجالي حصراً.');
      } else if (targetSchool.gender === 'boys' && selectedTeacher.gender === 'male') {
        justificationNotes.push('توافق بيئة التعليم: ترشيح مدرس لثانوية بنين صباحية.');
      }

      const proposalId = `prop_${srcSchool.id}_${targetSchool.id}_${selectedTeacher.id}`;
      // Avoid duplicate proposals for the same teacher
      if (!proposals.some(p => p.teacher.id === selectedTeacher.id)) {
        proposals.push({
          id: proposalId,
          subjectName: surplus.subjectName,
          sourceSchool: srcSchool,
          targetSchool: targetSchool,
          teacher: selectedTeacher,
          reason: `تسوية ملاك مادة ${surplus.subjectName}: نقل من ${srcSchool.name} (فائض +${surplus.balanceHours} حصة) إلى ${targetSchool.name} (عجز ${deficit.balanceHours} حصة)`,
          justificationNotes,
          priorityScore: Math.abs(deficit.balanceHours) + targetSchool.vacantClassrooms * 5,
          status: 'recommended'
        });
      }
    });
  });

  // Sort proposals by priority score descending
  return proposals.sort((a, b) => b.priorityScore - a.priorityScore);
}

// ==========================================
// 5. Overall Directorate Stats (المؤشرات العامة)
// ==========================================

export function computeDirectorateStats(
  schools: SupervisorSchool[],
  teachers: SupervisorTeacher[],
  balances: SubjectStaffBalance[]
): DirectorateDashboardStats {
  const primarySchoolsCount = schools.filter(s => s.tier === 'primary').length;
  const secondarySchoolsCount = schools.filter(s => s.tier === 'secondary').length;
  const totalStudents = schools.reduce((acc, s) => acc + s.studentsCount, 0);
  const totalVacantClassrooms = schools.reduce((acc, s) => acc + s.vacantClassrooms, 0);
  const totalDeficits = balances.filter(b => b.status === 'deficit').length;
  const totalSurpluses = balances.filter(b => b.status === 'surplus').length;

  return {
    totalSchools: schools.length,
    primarySchoolsCount,
    secondarySchoolsCount,
    totalTeachers: teachers.length,
    totalStudents,
    totalDeficits,
    totalSurpluses,
    totalVacantClassrooms
  };
}
