/**
 * Canonical National Educational Hierarchy Registry (العراق — وزارة التربية)
 * 4-Tier Hierarchy: Country (IQ) -> General Directorate / Governorate (e.g. DYL) -> Sub-Directorate / District (e.g. KHL) -> School
 *
 * Strictly synchronized with `supabase_national_hierarchy_v2.sql` and Master KeyGen (`OrgHierarchyRegistry.kt`)
 * so provider-stamped keys eliminate 100% of spelling/naming mismatches across sub-directorates and governorates.
 */

export type OrgScopeLevel = 'district' | 'governorate' | 'national';

export interface OrgDistrict {
  code: string;     // Short code stamped in keys, e.g. 'KHL', 'MQD', 'BLD', 'KHQ', 'BCQ'
  fullCode: string; // e.g. 'DYL-KHL'
  nameAr: string;
}

export interface OrgGovernorate {
  code: string;     // 3-letter canonical code, e.g. 'DYL', 'BSR', 'KR1'
  nameAr: string;
  shortNameAr: string;
  districts: OrgDistrict[];
}

export interface ParsedOrgStamp {
  scopeLevel: OrgScopeLevel;
  countryCode: string;
  governorateCode: string; // 'ALL' for national
  districtCode: string;    // 'ALL' for governorate/national
  governorateNameAr: string;
  districtNameAr: string;
  scopeLabelAr: string;
  isProviderStamped: boolean;
}

export const IRAQ_ORG_HIERARCHY: OrgGovernorate[] = [
  {
    code: 'DYL',
    nameAr: 'المديرية العامة لتربية ديالى',
    shortNameAr: 'ديالى',
    districts: [
      { code: 'BCQ', fullCode: 'DYL-BCQ', nameAr: 'قسم تربية بعقوبة (المركز)' },
      { code: 'KHL', fullCode: 'DYL-KHL', nameAr: 'قسم تربية الخالص' },
      { code: 'MQD', fullCode: 'DYL-MQD', nameAr: 'قسم تربية المقدادية' },
      { code: 'BLD', fullCode: 'DYL-BLD', nameAr: 'قسم تربية بلدروز' },
      { code: 'KHQ', fullCode: 'DYL-KHQ', nameAr: 'قسم تربية خانقين' },
      { code: 'KFR', fullCode: 'DYL-KFR', nameAr: 'قسم تربية كفري' },
      { code: 'MND', fullCode: 'DYL-MND', nameAr: 'قسم تربية مندلي' },
      { code: 'QRT', fullCode: 'DYL-QRT', nameAr: 'قسم تربية قرة تبة' },
      { code: 'SDY', fullCode: 'DYL-SDY', nameAr: 'قسم تربية جلولاء والسعدية' },
      { code: 'BHR', fullCode: 'DYL-BHR', nameAr: 'قسم تربية بهرز وكنعان' },
      { code: 'MNZ', fullCode: 'DYL-MNZ', nameAr: 'قسم تربية المنصورية' },
      { code: 'WJH', fullCode: 'DYL-WJH', nameAr: 'قسم تربية الوجيهية وأبي صيدا' },
      { code: 'BNS', fullCode: 'DYL-BNS', nameAr: 'قسم تربية خان بني سعد' }
    ]
  },
  {
    code: 'KR1',
    nameAr: 'المديرية العامة لتربية بغداد / الكرخ الأولى',
    shortNameAr: 'الكرخ الأولى',
    districts: [
      { code: 'CTR', fullCode: 'KR1-CTR', nameAr: 'قسم المركز' },
      { code: 'MNX', fullCode: 'KR1-MNX', nameAr: 'قسم المنصور' },
      { code: 'ABG', fullCode: 'KR1-ABG', nameAr: 'قسم أبو غريب' }
    ]
  },
  {
    code: 'KR2',
    nameAr: 'المديرية العامة لتربية بغداد / الكرخ الثانية',
    shortNameAr: 'الكرخ الثانية',
    districts: [
      { code: 'CTR', fullCode: 'KR2-CTR', nameAr: 'قسم المركز والدورة' },
      { code: 'BYA', fullCode: 'KR2-BYA', nameAr: 'قسم البياع' },
      { code: 'MHM', fullCode: 'KR2-MHM', nameAr: 'قسم المحمودية' }
    ]
  },
  {
    code: 'KR3',
    nameAr: 'المديرية العامة لتربية بغداد / الكرخ الثالثة',
    shortNameAr: 'الكرخ الثالثة',
    districts: [
      { code: 'KDM', fullCode: 'KR3-KDM', nameAr: 'قسم الكاظمية' },
      { code: 'SHL', fullCode: 'KR3-SHL', nameAr: 'قسم الشعلة' },
      { code: 'TRM', fullCode: 'KR3-TRM', nameAr: 'قسم الطارمية' }
    ]
  },
  {
    code: 'RS1',
    nameAr: 'المديرية العامة لتربية بغداد / الرصافة الأولى',
    shortNameAr: 'الرصافة الأولى',
    districts: [
      { code: 'ADM', fullCode: 'RS1-ADM', nameAr: 'قسم الأعظمية' },
      { code: 'SHB', fullCode: 'RS1-SHB', nameAr: 'قسم الشعب' },
      { code: 'HSS', fullCode: 'RS1-HSS', nameAr: 'قسم الحسينية' }
    ]
  },
  {
    code: 'RS2',
    nameAr: 'المديرية العامة لتربية بغداد / الرصافة الثانية',
    shortNameAr: 'الرصافة الثانية',
    districts: [
      { code: 'BGD', fullCode: 'RS2-BGD', nameAr: 'قسم بغداد الجديدة' },
      { code: 'MDN', fullCode: 'RS2-MDN', nameAr: 'قسم المدائن' },
      { code: 'ZFR', fullCode: 'RS2-ZFR', nameAr: 'قسم الزعفرانية' }
    ]
  },
  {
    code: 'RS3',
    nameAr: 'المديرية العامة لتربية بغداد / الرصافة الثالثة',
    shortNameAr: 'الرصافة الثالثة',
    districts: [
      { code: 'SD1', fullCode: 'RS3-SD1', nameAr: 'قسم مدينة الصدر الأولى' },
      { code: 'SD2', fullCode: 'RS3-SD2', nameAr: 'قسم مدينة الصدر الثانية' }
    ]
  },
  {
    code: 'BSR',
    nameAr: 'المديرية العامة لتربية البصرة',
    shortNameAr: 'البصرة',
    districts: [
      { code: 'CTR', fullCode: 'BSR-CTR', nameAr: 'قسم مركز البصرة' },
      { code: 'ZBR', fullCode: 'BSR-ZBR', nameAr: 'قسم الزبير' },
      { code: 'QRN', fullCode: 'BSR-QRN', nameAr: 'قسم القرنة' },
      { code: 'SHT', fullCode: 'BSR-SHT', nameAr: 'قسم شط العرب' },
      { code: 'ABK', fullCode: 'BSR-ABK', nameAr: 'قسم أبي الخصيب' },
      { code: 'FAW', fullCode: 'BSR-FAW', nameAr: 'قسم الفاو' }
    ]
  },
  {
    code: 'NIN',
    nameAr: 'المديرية العامة لتربية نينوى',
    shortNameAr: 'نينوى',
    districts: [
      { code: 'CTR', fullCode: 'NIN-CTR', nameAr: 'قسم مركز الموصل' },
      { code: 'TLA', fullCode: 'NIN-TLA', nameAr: 'قسم تلعفر' },
      { code: 'HMD', fullCode: 'NIN-HMD', nameAr: 'قسم الحمدانية' },
      { code: 'SNJ', fullCode: 'NIN-SNJ', nameAr: 'قسم سنجار' }
    ]
  },
  {
    code: 'SLH',
    nameAr: 'المديرية العامة لتربية صلاح الدين',
    shortNameAr: 'صلاح الدين',
    districts: [
      { code: 'TKR', fullCode: 'SLH-TKR', nameAr: 'قسم تكريت' },
      { code: 'SMR', fullCode: 'SLH-SMR', nameAr: 'قسم سامراء' },
      { code: 'BLD', fullCode: 'SLH-BLD', nameAr: 'قسم بلد' },
      { code: 'DJL', fullCode: 'SLH-DJL', nameAr: 'قسم الدجيل' },
      { code: 'BJI', fullCode: 'SLH-BJI', nameAr: 'قسم بيجي' },
      { code: 'TUZ', fullCode: 'SLH-TUZ', nameAr: 'قسم طوزخورماتو' }
    ]
  },
  {
    code: 'ANB',
    nameAr: 'المديرية العامة لتربية الأنبار',
    shortNameAr: 'الأنبار',
    districts: [
      { code: 'RMD', fullCode: 'ANB-RMD', nameAr: 'قسم الرمادي' },
      { code: 'FLJ', fullCode: 'ANB-FLJ', nameAr: 'قسم الفلوجة' },
      { code: 'HIT', fullCode: 'ANB-HIT', nameAr: 'قسم هيت' },
      { code: 'HDT', fullCode: 'ANB-HDT', nameAr: 'قسم حديثة' }
    ]
  },
  {
    code: 'KRK',
    nameAr: 'المديرية العامة لتربية كركوك',
    shortNameAr: 'كركوك',
    districts: [
      { code: 'CTR', fullCode: 'KRK-CTR', nameAr: 'قسم مركز كركوك' },
      { code: 'HWJ', fullCode: 'KRK-HWJ', nameAr: 'قسم الحويجة' },
      { code: 'DQQ', fullCode: 'KRK-DQQ', nameAr: 'قسم داقوق' }
    ]
  },
  {
    code: 'BBL',
    nameAr: 'المديرية العامة لتربية بابل',
    shortNameAr: 'بابل',
    districts: [
      { code: 'HLL', fullCode: 'BBL-HLL', nameAr: 'قسم مركز الحلة' },
      { code: 'MSY', fullCode: 'BBL-MSY', nameAr: 'قسم المسيب' },
      { code: 'MHW', fullCode: 'BBL-MHW', nameAr: 'قسم المحاويل' },
      { code: 'HSH', fullCode: 'BBL-HSH', nameAr: 'قسم الهاشمية' }
    ]
  },
  {
    code: 'KRB',
    nameAr: 'المديرية العامة لتربية كربلاء المقدسة',
    shortNameAr: 'كربلاء المقدسة',
    districts: [
      { code: 'CTR', fullCode: 'KRB-CTR', nameAr: 'قسم مركز كربلاء' },
      { code: 'HND', fullCode: 'KRB-HND', nameAr: 'قسم الهندية' },
      { code: 'AWT', fullCode: 'KRB-AWT', nameAr: 'قسم عين التمر' }
    ]
  },
  {
    code: 'NJF',
    nameAr: 'المديرية العامة لتربية النجف الأشرف',
    shortNameAr: 'النجف الأشرف',
    districts: [
      { code: 'CTR', fullCode: 'NJF-CTR', nameAr: 'قسم مركز النجف' },
      { code: 'KFA', fullCode: 'NJF-KFA', nameAr: 'قسم الكوفة' },
      { code: 'MND', fullCode: 'NJF-MND', nameAr: 'قسم المناذرة' }
    ]
  },
  {
    code: 'WST',
    nameAr: 'المديرية العامة لتربية واسط',
    shortNameAr: 'واسط',
    districts: [
      { code: 'KUT', fullCode: 'WST-KUT', nameAr: 'قسم الكوت' },
      { code: 'SWY', fullCode: 'WST-SWY', nameAr: 'قسم الصويرة' },
      { code: 'HAY', fullCode: 'WST-HAY', nameAr: 'قسم الحي' },
      { code: 'AZI', fullCode: 'WST-AZI', nameAr: 'قسم العزيزية' }
    ]
  },
  {
    code: 'QDS',
    nameAr: 'المديرية العامة لتربية القادسية (الديوانية)',
    shortNameAr: 'القادسية',
    districts: [
      { code: 'CTR', fullCode: 'QDS-CTR', nameAr: 'قسم مركز الديوانية' },
      { code: 'SHM', fullCode: 'QDS-SHM', nameAr: 'قسم الشامية' },
      { code: 'AFK', fullCode: 'QDS-AFK', nameAr: 'قسم عفك' }
    ]
  },
  {
    code: 'MTH',
    nameAr: 'المديرية العامة لتربية المثنى',
    shortNameAr: 'المثنى',
    districts: [
      { code: 'SMW', fullCode: 'MTH-SMW', nameAr: 'قسم السماوة' },
      { code: 'RMH', fullCode: 'MTH-RMH', nameAr: 'قسم الرميثة' },
      { code: 'KHD', fullCode: 'MTH-KHD', nameAr: 'قسم الخضر' }
    ]
  },
  {
    code: 'DQR',
    nameAr: 'المديرية العامة لتربية ذي قار',
    shortNameAr: 'ذي قار',
    districts: [
      { code: 'NSR', fullCode: 'DQR-NSR', nameAr: 'قسم الناصرية' },
      { code: 'SHT', fullCode: 'DQR-SHT', nameAr: 'قسم الشطرة' },
      { code: 'RFA', fullCode: 'DQR-RFA', nameAr: 'قسم الرفاعي' },
      { code: 'SQS', fullCode: 'DQR-SQS', nameAr: 'قسم سوق الشيوخ' }
    ]
  },
  {
    code: 'MYS',
    nameAr: 'المديرية العامة لتربية ميسان',
    shortNameAr: 'ميسان',
    districts: [
      { code: 'AMR', fullCode: 'MYS-AMR', nameAr: 'قسم العمارة' },
      { code: 'QSL', fullCode: 'MYS-QSL', nameAr: 'قسم قلعة صالح' },
      { code: 'MJR', fullCode: 'MYS-MJR', nameAr: 'قسم المجر الكبير' }
    ]
  },
  {
    code: 'ERB',
    nameAr: 'المديرية العامة لتربية أربيل',
    shortNameAr: 'أربيل',
    districts: [{ code: 'CTR', fullCode: 'ERB-CTR', nameAr: 'قسم مركز أربيل' }]
  },
  {
    code: 'SLM',
    nameAr: 'المديرية العامة لتربية السليمانية',
    shortNameAr: 'السليمانية',
    districts: [{ code: 'CTR', fullCode: 'SLM-CTR', nameAr: 'قسم مركز السليمانية' }]
  },
  {
    code: 'DHK',
    nameAr: 'المديرية العامة لتربية دهوك',
    shortNameAr: 'دهوك',
    districts: [{ code: 'CTR', fullCode: 'DHK-CTR', nameAr: 'قسم مركز دهوك' }]
  }
];

export function findGovernorateByCode(code?: string | null): OrgGovernorate | undefined {
  const clean = (code || '').trim().toUpperCase();
  if (!clean || clean === 'ALL' || clean === 'IQ') return undefined;
  return IRAQ_ORG_HIERARCHY.find(g => g.code === clean);
}

export function findDistrictByCode(govCode?: string | null, distCode?: string | null): OrgDistrict | undefined {
  const gov = findGovernorateByCode(govCode);
  if (!gov) return undefined;
  const cleanDist = (distCode || '').trim().toUpperCase().replace(`${gov.code}-`, '');
  if (!cleanDist || cleanDist === 'ALL') return undefined;
  return gov.districts.find(d => d.code === cleanDist || d.fullCode === cleanDist);
}

export function resolveOrgStampFromCodes(
  governorateCode?: string | null,
  districtCode?: string | null,
  isProviderStamped = true
): ParsedOrgStamp {
  const govClean = (governorateCode || 'ALL').trim().toUpperCase();
  const distClean = (districtCode || 'ALL').trim().toUpperCase().replace(`${govClean}-`, '');

  if (!govClean || govClean === 'ALL' || govClean === 'IQ') {
    return {
      scopeLevel: 'national',
      countryCode: 'IQ',
      governorateCode: 'ALL',
      districtCode: 'ALL',
      governorateNameAr: 'وزارة التربية — جمهورية العراق',
      districtNameAr: 'جميع المديريات والأقسام',
      scopeLabelAr: 'وزارة التربية — العراق بالكامل',
      isProviderStamped
    };
  }

  const govObj = findGovernorateByCode(govClean);
  const govName = govObj?.nameAr || `مديرية (${govClean})`;

  if (!distClean || distClean === 'ALL') {
    return {
      scopeLevel: 'governorate',
      countryCode: 'IQ',
      governorateCode: govClean,
      districtCode: 'ALL',
      governorateNameAr: govName,
      districtNameAr: 'كافة الأقسام التربوية',
      scopeLabelAr: `${govName} (كافة الأقسام)`,
      isProviderStamped
    };
  }

  const distObj = findDistrictByCode(govClean, distClean);
  const distName = distObj?.nameAr || `قسم تربية (${distClean})`;

  return {
    scopeLevel: 'district',
    countryCode: 'IQ',
    governorateCode: govClean,
    districtCode: distClean,
    governorateNameAr: govName,
    districtNameAr: distName,
    scopeLabelAr: `${distName} — ${govObj?.shortNameAr || govClean}`,
    isProviderStamped
  };
}
