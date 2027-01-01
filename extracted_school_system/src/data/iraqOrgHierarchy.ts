/**
 * Canonical Iraqi National Educational Hierarchy Registry
 * Strictly National Constants Only (Zero hardcoded regional bias):
 *   Level 1: Country / Ministry (IQ)
 *   Level 2: 18 Provinces (المحافظات الثابتة)
 *   Level 3: 23 General Directorates (المديريات العامة الثابتة — 6 في بغداد + 1 لكل محافظة)
 *   Level 4: Sub-Directorates / Districts (المديريات الفرعية — ديناميكية تُسحب حياً من Supabase `org_units`!)
 */

import { getSupabase } from '../utils/supabaseClient';

export type OrgScopeLevel = 'district' | 'governorate' | 'national';

export interface OrgDistrict {
  code: string;     // Dynamic canonical code stamped in keys, e.g. 'D01', 'D02'
  fullCode: string; // e.g. 'DYL-D01'
  nameAr: string;
}

export interface OrgGeneralDirectorate {
  code: string;         // Canonical fixed code, e.g. 'DYL', 'KR1', 'BSR'
  provinceCode: string; // e.g. 'PRV-DYL', 'PRV-BGD'
  provinceNameAr: string;
  nameAr: string;
  shortNameAr: string;
  districts: OrgDistrict[]; // Loaded dynamically from Supabase `org_units`
}

export interface OrgProvince {
  code: string;
  nameAr: string;
  generalDirectorates: OrgGeneralDirectorate[];
}

export interface ParsedOrgStamp {
  scopeLevel: OrgScopeLevel;
  countryCode: string;
  governorateCode: string; // General Directorate code (e.g. 'DYL', 'KR1') or 'ALL'
  districtCode: string;    // Dynamic Sub-Directorate short code (e.g. 'D01') or 'ALL'
  governorateNameAr: string;
  districtNameAr: string;
  scopeLabelAr: string;
  isProviderStamped: boolean;
}

/**
 * Fixed National Constants: 23 General Directorates mapped to Iraq's 18 Provinces.
 * Sub-directorates are NEVER hardcoded here — they are added dynamically per General Directorate in Supabase `org_units`.
 */
export const IRAQ_ORG_HIERARCHY: OrgGeneralDirectorate[] = [
  { code: 'KR1', provinceCode: 'PRV-BGD', provinceNameAr: 'محافظة بغداد', nameAr: 'المديرية العامة لتربية بغداد / الكرخ الأولى', shortNameAr: 'الكرخ الأولى', districts: [] },
  { code: 'KR2', provinceCode: 'PRV-BGD', provinceNameAr: 'محافظة بغداد', nameAr: 'المديرية العامة لتربية بغداد / الكرخ الثانية', shortNameAr: 'الكرخ الثانية', districts: [] },
  { code: 'KR3', provinceCode: 'PRV-BGD', provinceNameAr: 'محافظة بغداد', nameAr: 'المديرية العامة لتربية بغداد / الكرخ الثالثة', shortNameAr: 'الكرخ الثالثة', districts: [] },
  { code: 'RS1', provinceCode: 'PRV-BGD', provinceNameAr: 'محافظة بغداد', nameAr: 'المديرية العامة لتربية بغداد / الرصافة الأولى', shortNameAr: 'الرصافة الأولى', districts: [] },
  { code: 'RS2', provinceCode: 'PRV-BGD', provinceNameAr: 'محافظة بغداد', nameAr: 'المديرية العامة لتربية بغداد / الرصافة الثانية', shortNameAr: 'الرصافة الثانية', districts: [] },
  { code: 'RS3', provinceCode: 'PRV-BGD', provinceNameAr: 'محافظة بغداد', nameAr: 'المديرية العامة لتربية بغداد / الرصافة الثالثة', shortNameAr: 'الرصافة الثالثة', districts: [] },
  { code: 'DYL', provinceCode: 'PRV-DYL', provinceNameAr: 'محافظة ديالى', nameAr: 'المديرية العامة لتربية ديالى', shortNameAr: 'ديالى', districts: [] },
  { code: 'BSR', provinceCode: 'PRV-BSR', provinceNameAr: 'محافظة البصرة', nameAr: 'المديرية العامة لتربية البصرة', shortNameAr: 'البصرة', districts: [] },
  { code: 'NIN', provinceCode: 'PRV-NIN', provinceNameAr: 'محافظة نينوى', nameAr: 'المديرية العامة لتربية نينوى', shortNameAr: 'نينوى', districts: [] },
  { code: 'SLH', provinceCode: 'PRV-SLH', provinceNameAr: 'محافظة صلاح الدين', nameAr: 'المديرية العامة لتربية صلاح الدين', shortNameAr: 'صلاح الدين', districts: [] },
  { code: 'ANB', provinceCode: 'PRV-ANB', provinceNameAr: 'محافظة الأنبار', nameAr: 'المديرية العامة لتربية الأنبار', shortNameAr: 'الأنبار', districts: [] },
  { code: 'KRK', provinceCode: 'PRV-KRK', provinceNameAr: 'محافظة كركوك', nameAr: 'المديرية العامة لتربية كركوك', shortNameAr: 'كركوك', districts: [] },
  { code: 'BBL', provinceCode: 'PRV-BBL', provinceNameAr: 'محافظة بابل', nameAr: 'المديرية العامة لتربية بابل', shortNameAr: 'بابل', districts: [] },
  { code: 'KRB', provinceCode: 'PRV-KRB', provinceNameAr: 'محافظة كربلاء المقدسة', nameAr: 'المديرية العامة لتربية كربلاء المقدسة', shortNameAr: 'كربلاء المقدسة', districts: [] },
  { code: 'NJF', provinceCode: 'PRV-NJF', provinceNameAr: 'محافظة النجف الأشرف', nameAr: 'المديرية العامة لتربية النجف الأشرف', shortNameAr: 'النجف الأشرف', districts: [] },
  { code: 'WST', provinceCode: 'PRV-WST', provinceNameAr: 'محافظة واسط', nameAr: 'المديرية العامة لتربية واسط', shortNameAr: 'واسط', districts: [] },
  { code: 'QDS', provinceCode: 'PRV-QDS', provinceNameAr: 'محافظة القادسية', nameAr: 'المديرية العامة لتربية القادسية', shortNameAr: 'القادسية', districts: [] },
  { code: 'MTH', provinceCode: 'PRV-MTH', provinceNameAr: 'محافظة المثنى', nameAr: 'المديرية العامة لتربية المثنى', shortNameAr: 'المثنى', districts: [] },
  { code: 'DQR', provinceCode: 'PRV-DQR', provinceNameAr: 'محافظة ذي قار', nameAr: 'المديرية العامة لتربية ذي قار', shortNameAr: 'ذي قار', districts: [] },
  { code: 'MYS', provinceCode: 'PRV-MYS', provinceNameAr: 'محافظة ميسان', nameAr: 'المديرية العامة لتربية ميسان', shortNameAr: 'ميسان', districts: [] },
  { code: 'ERB', provinceCode: 'PRV-ERB', provinceNameAr: 'محافظة أربيل', nameAr: 'المديرية العامة لتربية أربيل', shortNameAr: 'أربيل', districts: [] },
  { code: 'SLM', provinceCode: 'PRV-SLM', provinceNameAr: 'محافظة السليمانية', nameAr: 'المديرية العامة لتربية السليمانية', shortNameAr: 'السليمانية', districts: [] },
  { code: 'DHK', provinceCode: 'PRV-DHK', provinceNameAr: 'محافظة دهوك', nameAr: 'المديرية العامة لتربية دهوك', shortNameAr: 'دهوك', districts: [] }
];

// Live in-memory cache of dynamic sub-directorates fetched from Supabase `org_units`
const dynamicSubDirectoratesByGd = new Map<string, OrgDistrict[]>();

export async function fetchDynamicSubDirectorates(gdCode?: string): Promise<OrgDistrict[]> {
  try {
    const client = getSupabase();
    let query = client
      .from('org_units')
      .select('code, parent_code, short_code, name_ar')
      .in('level', ['sub_directorate', 'district'])
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (gdCode && gdCode !== 'ALL' && gdCode !== 'IQ') {
      query = query.eq('parent_code', gdCode.trim().toUpperCase());
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) return [];

    const grouped = new Map<string, OrgDistrict[]>();
    for (const row of data) {
      const parent = String(row.parent_code || '').trim().toUpperCase();
      if (!parent) continue;
      const item: OrgDistrict = {
        code: String(row.short_code || '').trim().toUpperCase(),
        fullCode: String(row.code || '').trim().toUpperCase(),
        nameAr: String(row.name_ar || '').trim()
      };
      if (!grouped.has(parent)) grouped.set(parent, []);
      grouped.get(parent)!.push(item);
    }

    grouped.forEach((list, parent) => {
      dynamicSubDirectoratesByGd.set(parent, list);
      const gd = IRAQ_ORG_HIERARCHY.find(g => g.code === parent);
      if (gd) gd.districts = list;
    });

    if (gdCode && gdCode !== 'ALL' && gdCode !== 'IQ') {
      return grouped.get(gdCode.trim().toUpperCase()) || [];
    }
    return Array.from(grouped.values()).flat();
  } catch {
    return [];
  }
}

export function findGovernorateByCode(code?: string | null): OrgGeneralDirectorate | undefined {
  const clean = (code || '').trim().toUpperCase();
  if (!clean || clean === 'ALL' || clean === 'IQ') return undefined;
  return IRAQ_ORG_HIERARCHY.find(g => g.code === clean);
}

export function findDistrictByCode(govCode?: string | null, distCode?: string | null): OrgDistrict | undefined {
  const cleanGov = (govCode || '').trim().toUpperCase();
  if (!cleanGov || cleanGov === 'ALL' || cleanGov === 'IQ') return undefined;
  const cleanDist = (distCode || '').trim().toUpperCase().replace(`${cleanGov}-`, '');
  if (!cleanDist || cleanDist === 'ALL') return undefined;
  const list = dynamicSubDirectoratesByGd.get(cleanGov) || findGovernorateByCode(cleanGov)?.districts || [];
  return list.find(d => d.code === cleanDist || d.fullCode === cleanDist);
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
      districtNameAr: 'جميع المديريات العامة والفرعية',
      scopeLabelAr: 'وزارة التربية — العراق بالكامل',
      isProviderStamped
    };
  }

  const govObj = findGovernorateByCode(govClean);
  const govName = govObj?.nameAr || `مديرية عامة (${govClean})`;

  if (!distClean || distClean === 'ALL') {
    return {
      scopeLevel: 'governorate',
      countryCode: 'IQ',
      governorateCode: govClean,
      districtCode: 'ALL',
      governorateNameAr: govName,
      districtNameAr: 'كافة المديريات الفرعية',
      scopeLabelAr: `${govName} (كافة المديريات الفرعية)`,
      isProviderStamped
    };
  }

  const distObj = findDistrictByCode(govClean, distClean);
  const distName = distObj?.nameAr || `مديرية فرعية (${distClean})`;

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
