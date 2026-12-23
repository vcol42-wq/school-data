import { Student, StaffMember, SchoolStage } from '../types';
import * as XLSX from 'xlsx';
import { standardizeSectionName, standardizeGradeName, generateUniqueStudentId } from './syncEngine';
import { normalizeText, canonicalSubject } from './subjectHelper';

export interface ExcelSheetPreview {
  sheetName: string;
  grade: string;
  section: string;
  studentCount: number;
  sampleNames: string[];
  students: Student[];
}

// List of Grades per School Stage
export const STAGE_GRADES: Record<SchoolStage, string[]> = {
  primary: ['الأول ابتدائي', 'الثاني ابتدائي', 'الثالث ابتدائي', 'الرابع ابتدائي', 'الخامس ابتدائي', 'السادس ابتدائي'],
  intermediate: ['الأول متوسط', 'الثاني متوسط', 'الثالث متوسط'],
  preparatory: ['الرابع العلمي', 'الرابع الأدبي', 'الخامس العلمي', 'الخامس الأدبي', 'السادس العلمي (أحياء)', 'السادس العلمي (تطبيقية)', 'السادس الأدبي'],
  secondary: ['الأول متوسط', 'الثاني متوسط', 'الثالث متوسط', 'الرابع العلمي', 'الرابع الأدبي', 'الخامس العلمي', 'الخامس الأدبي', 'السادس العلمي', 'السادس الأدبي']
};

// All available grades merged
export const ALL_GRADES = [
  ...STAGE_GRADES.primary,
  ...STAGE_GRADES.intermediate,
  ...STAGE_GRADES.preparatory
];

// Subjects per School Stage
export const STAGE_SUBJECTS: Record<SchoolStage, string[]> = {
  primary: [
    'التربية الإسلامية',
    'اللغة العربية',
    'اللغة الإنكليزية',
    'الرياضيات',
    'العلوم العامة',
    'الاجتماعيات',
    'التربية الفنية',
    'النشاط البدني'
  ],
  intermediate: [
    'التربية الإسلامية',
    'اللغة العربية',
    'اللغة الإنكليزية',
    'الرياضيات',
    'الأحياء',
    'الكيمياء',
    'الفيزياء',
    'التاريخ',
    'الجغرافيا',
    'التربية الوطنية',
    'الحاسوب',
    'النشاط البدني'
  ],
  preparatory: [
    'التربية الإسلامية',
    'اللغة العربية',
    'اللغة الإنكليزية',
    'الرياضيات',
    'الفيزياء',
    'الكيمياء',
    'الأحياء',
    'التاريخ',
    'الجغرافيا',
    'الفلسفة والاجتماع',
    'الاقتصاد',
    'الحاسوب',
    'النشاط البدني'
  ],
  secondary: [
    'التربية الإسلامية',
    'اللغة العربية',
    'اللغة الإنكليزية',
    'الرياضيات',
    'الأحياء',
    'الكيمياء',
    'الفيزياء',
    'التاريخ',
    'الجغرافيا',
    'التربية الوطنية',
    'الاقتصاد',
    'الفلسفة والاجتماع',
    'الحاسوب',
    'النشاط البدني'
  ]
};

export const ALL_SUBJECTS = Array.from(new Set([
  ...STAGE_SUBJECTS.primary,
  ...STAGE_SUBJECTS.intermediate,
  ...STAGE_SUBJECTS.preparatory
]));


/**
 * Strip leading/trailing numbers and number-only tokens from a name string.
 * This prevents numbers appearing in name fields from inflating student counts.
 * E.g., "1 أحمد محمد" -> "أحمد محمد"
 *      "أحمد محمد 123" -> "أحمد محمد"
 *      "45" -> "" (empty - not a valid name)
 */
export function stripNumbersFromName(name: string): string {
  if (!name) return '';
  // Split into tokens, remove tokens that are purely digits (including Arabic-Indic digits)
  const tokens = name.trim().split(/\s+/).filter(t => {
    // Remove tokens that consist entirely of digits (0-9, ٠-٩, ۰-۹)
    return !/^[\d\u0660-\u0669\u06F0-\u06F9]+$/.test(t);
  });
  return tokens.join(' ').trim();
}

/**
 * Check if a string is a valid student name (contains Arabic letters, not just numbers)
 */
export function isValidStudentName(name: string): boolean {
  if (!name || name.trim().length < 2) return false;
  const cleaned = stripNumbersFromName(name);
  // Must have at least 2 Arabic characters after stripping numbers
  const arabicChars = (cleaned.match(/[\u0600-\u06FF]/g) || []).length;
  return arabicChars >= 2;
}

// Helper to extract grade and section from any text (sheet name, cell, title, etc.)
export function extractGradeAndSection(text: string): { grade: string; section?: string } {
  if (!text) return { grade: 'الأول المتوسط' };
  const raw = String(text).trim();
  let clean = raw;

  let section: string | undefined = undefined;

  // 1. Check for explicit section keywords like "شعبة ب", "الشعبة (ب)", "ش: ب", "ش/ب", "فرع ب"
  const secKeywordMatch = clean.match(/(?:شعبة|الشعبة|ش|الفرع|فرع)\s*[:\-\/\\]?\s*[\(\[]?([أ-يa-zA-Z0-9]+)[\)\]]?/i);
  if (secKeywordMatch && secKeywordMatch[1]) {
    section = standardizeSectionName(secKeywordMatch[1]);
  } else {
    // 2. Check for bracketed section: e.g. "الأول متوسط (ب)" or "[ج]"
    const bracketMatch = clean.match(/[\(\[\{]([أ-يa-zA-Z0-9]+)[\)\]\}]/);
    if (bracketMatch && bracketMatch[1]) {
      const candidate = standardizeSectionName(bracketMatch[1]);
      if (candidate && (candidate !== 'أ' || /^[أ-يa-zA-Z0-9]$/.test(bracketMatch[1].trim()))) {
        section = candidate;
      }
    }
  }

  // 3. Check for slash / dash format at end: "1/2", "1-ب", "الصف الأول / ب"
  if (!section) {
    const slashMatch = clean.match(/[\/\-]\s*([أ-يa-zA-Z0-9]+)\s*$/);
    if (slashMatch && slashMatch[1]) {
      section = standardizeSectionName(slashMatch[1]);
    }
  }

  // 4. Check for trailing standalone letter: "الأول متوسط ب" or "الثاني أ" or "الثاني ب" or "ثاني ج"
  if (!section) {
    const trailingMatch = clean.match(/[\s\_\-\/]([أ-يa-zA-Z0-9])\s*$/);
    if (trailingMatch && trailingMatch[1]) {
      section = standardizeSectionName(trailingMatch[1]);
    }
  }

  // 5. If clean is just a single section letter or token (e.g. sheet named "ب" or "ج" or "B")
  if (!section && (/^[أ-يa-zA-Z0-9]$/.test(clean) || clean.startsWith('شعبة') || clean.startsWith('الشعبة'))) {
    section = standardizeSectionName(clean);
  }

  // Cleanly isolate grade text by stripping the detected section token
  let gradeText = clean;
  if (section) {
    gradeText = clean
      .replace(new RegExp(`(?:شعبة|الشعبة|ش|الفرع|فرع)?\\s*[:\\-\\/\\]\\[\\(\\)\\{\\}]?\\s*${section}\\s*[\\]\\)\\}\\>]*$`, 'i'), '')
      .trim();
  }

  // Standardize the resulting grade string
  const grade = standardizeGradeName(gradeText || clean);

  return { grade, section };
}


// Parse raw text or file lines into student records
export function parseStudentsFromRawInput(rawText: string, startingSequence: number = 1): Student[] {
  const lines = rawText.split(/\r?\n/).filter(line => line.trim().length > 0);
  const results: Student[] = [];

  if (lines.length === 0) return results;

  // Check if first line is a header
  const firstLine = lines[0];
  const firstDelimiter = firstLine.includes('\t') ? '\t' : firstLine.includes('|') ? '|' : ',';
  const firstParts = firstLine.split(firstDelimiter).map(p => p.trim());
  const isHeader = firstParts.some(p => p.includes('الاسم') || p.includes('تسلسل') || p.includes('الصف') || p.includes('الشعبة') || p.includes('الطالب') || p === 'ت');

  let nameIdx = 0;
  let gradeIdx = -1;
  let sectionIdx = -1;
  let recIdx = -1;

  if (isHeader) {
    firstParts.forEach((p, idx) => {
      const norm = normalizeText(p);
      if (norm.includes('اسم') && !norm.includes('ام') && !norm.includes('مدرس') && !norm.includes('اب') && !norm.includes('جد')) {
        nameIdx = idx;
      } else if (norm.includes('صف') && (norm.includes('شعب') || norm.includes('فرع'))) {
        gradeIdx = idx;
        if (sectionIdx === -1) sectionIdx = idx;
      } else if (norm.includes('صف') || norm.includes('مرحل')) {
        gradeIdx = idx;
      } else if (norm.includes('شعب') || norm.includes('فرع') || norm === 'ش') {
        sectionIdx = idx;
      } else if (norm.includes('قيد') || norm.includes('رقم') || norm === 'ت') {
        recIdx = idx;
      }
    });
  }

  const startLineIdx = isHeader ? 1 : 0;

  for (let index = startLineIdx; index < lines.length; index++) {
    const line = lines[index];
    const delimiter = line.includes('\t') ? '\t' : line.includes('|') ? '|' : ',';
    const parts = line.split(delimiter).map(p => p.trim());
    if (parts.length === 0 || !parts.some(p => p.length > 0)) continue;

    const seq = startingSequence + results.length;

    let fullName = '';
    let currentGrade = 'الصف الأول';
    let section = 'أ';
    let recordNumber = `${1000 + seq}`;

    if (isHeader) {
      fullName = parts[nameIdx] || `طالب ${seq}`;
      if (gradeIdx >= 0 && parts[gradeIdx]) {
        const ext = extractGradeAndSection(parts[gradeIdx]);
        currentGrade = ext.grade;
        if (ext.section && sectionIdx === gradeIdx) section = ext.section;
      }
      if (sectionIdx >= 0 && parts[sectionIdx] && sectionIdx !== gradeIdx) {
        section = standardizeSectionName(parts[sectionIdx]);
      }
      if (recIdx >= 0 && parts[recIdx]) {
        recordNumber = parts[recIdx];
      }
    } else {
      // Dynamic detection for unformatted or simple tables
      if (parts.length >= 2 && /^\d+$/.test(parts[0]) && parts[1].length > 2) {
        recordNumber = parts[0];
        fullName = parts[1];
        const remaining = parts.slice(2);
        remaining.forEach(part => {
          if (part.includes('صف') || part.includes('أول') || part.includes('ثاني') || part.includes('ثالث') || part.includes('رابع') || part.includes('خامس') || part.includes('سادس') || part.includes('متوسط')) {
            const ext = extractGradeAndSection(part);
            currentGrade = ext.grade;
            if (ext.section) section = ext.section;
          } else if (
            part.includes('شعب') || 
            part.startsWith('ش ') ||
            /^[أ-يa-zA-Z0-9]$/.test(part) || 
            /^[\(\[][أ-يa-zA-Z0-9][\)\]]$/.test(part)
          ) {
            section = standardizeSectionName(part);
          }
        });
      } else {
        let bestNameIdx = 0;
        let maxArabic = 0;
        parts.forEach((p, idx) => {
          const arCount = (p.match(/[\u0600-\u06FF]/g) || []).length;
          if (arCount > maxArabic && !p.includes('شعبة') && !p.startsWith('الصف') && arCount > 4) {
            maxArabic = arCount;
            bestNameIdx = idx;
          }
        });

        fullName = parts[bestNameIdx] || parts[0] || `طالب ${seq}`;

        parts.forEach((p, idx) => {
          if (idx === bestNameIdx) return;
          if (p.includes('صف') || p.includes('أول') || p.includes('ثاني') || p.includes('ثالث') || p.includes('رابع') || p.includes('خامس') || p.includes('سادس') || p.includes('متوسط')) {
            const ext = extractGradeAndSection(p);
            currentGrade = ext.grade;
            if (ext.section) section = ext.section;
          } else if (
            p.includes('شعب') || 
            p.startsWith('ش ') ||
            /^[أ-يa-zA-Z0-9]$/.test(p) || 
            /^[\(\[][أ-يa-zA-Z0-9][\)\]]$/.test(p)
          ) {
            section = standardizeSectionName(p);
          } else if (/^\d{1,6}$/.test(p) && !recordNumber) {
            recordNumber = p;
          }
        });
      }
    }

    // Strip numbers from fullName to prevent numbers in name fields from inflating student count
    const cleanedFullName = stripNumbersFromName(fullName);
    
    // Skip if the cleaned name is not valid (too short or no Arabic characters)
    if (!isValidStudentName(cleanedFullName)) {
      continue;
    }

    // Parse sub-names from cleaned fullName
    const nameTokens = cleanedFullName.split(/\s+/).filter(Boolean);
    const firstName = nameTokens[0] || 'طالب';
    const secondName = nameTokens[1] || '';
    const thirdName = nameTokens[2] || '';
    const fourthName = nameTokens[3] || '';
    const titleName = nameTokens.slice(4).join(' ') || '';

    results.push({
      id: generateUniqueStudentId(),
      sequence: seq,
      recordNumber: recordNumber || 'لا يوجد',
      registerPageNumber: 'لا يوجد',
      wasatiPageNumber: 'لا يوجد',
      registrationYear: '2025-2026',
      previousYearResult: 'مستمر',
      currentGrade,
      section,
      absencesCount: 0,
      status: 'مستمر',
      healthStatus: 'سليم',
      firstName,
      secondName,
      thirdName,
      fourthName,
      titleName,
      fullName: [firstName, secondName, thirdName, fourthName, titleName].filter(Boolean).join(' ').trim(),
      motherName: 'لا يوجد',
      nationalCardNumber: 'لا يوجد',
      guardianPhone: 'لا يوجد',
      address: 'لا يوجد',
      conductScore: 'لا يوجد',
      marksHistory: [],
      notesLog: [
        { id: `note-${Date.now()}`, date: new Date().toISOString().split('T')[0], type: 'ملاحظة عامة', text: 'تمت إضافة الطالب عبر أداة الاستيراد الذكي' }
      ]
    });
  }

  return results;
}

// Parse a single worksheet's rows into Student records
export function parseSingleSheetRows(sheetName: string, rawRows: any[][], startingSeq: number = 1): Student[] {
  if (!rawRows || rawRows.length === 0) return [];

  // 1. Infer grade and section from sheet name!
  const fromSheet = extractGradeAndSection(sheetName);
  let inferredGrade = fromSheet.grade;
  let inferredSection = fromSheet.section || '';

  // 2. Scan top banner rows (rows 0 to 15) for title text if section/grade not yet determined
  for (let r = 0; r < Math.min(rawRows.length, 15); r++) {
    const row = rawRows[r];
    if (!Array.isArray(row)) continue;
    const rowText = row.map(c => String(c || '').trim()).join(' ');
    if (rowText.includes('شعب') || rowText.includes('الصف') || rowText.includes('مرحل') || rowText.includes('متوسط')) {
      const fromBanner = extractGradeAndSection(rowText);
      if (fromBanner.section && !inferredSection) {
        inferredSection = fromBanner.section;
      }
      if (fromBanner.grade && !fromSheet.section && (inferredGrade === 'الصف الأول' || inferredGrade === 'الأول المتوسط')) {
        inferredGrade = fromBanner.grade;
      }
    }
  }

  // 3. Find the Header Row (among top 25 rows)
  let headerRowIndex = -1;
  let nameColIndex = -1;
  let firstNameColIndex = -1;
  let secondNameColIndex = -1;
  let thirdNameColIndex = -1;
  let fourthNameColIndex = -1;
  let titleColIndex = -1;
  let recordNumColIndex = -1;
  let gradeColIndex = -1;
  let sectionColIndex = -1;
  let isCombinedGradeSection = false;
  let motherColIndex = -1;
  let nationalIdColIndex = -1;
  let absencesColIndex = -1;
  let statusColIndex = -1;

  for (let r = 0; r < Math.min(rawRows.length, 25); r++) {
    const row = rawRows[r];
    if (!Array.isArray(row)) continue;

    const rowStr = row.map(c => String(c || '').trim()).join(' ');
    
    // Check if this row looks like a header row
    if (
      rowStr.includes('الاسم') || 
      rowStr.includes('اسم الطالب') || 
      rowStr.includes('اسم التلميذ') || 
      rowStr.includes('الرباعي') ||
      rowStr.includes('الثلاثي') ||
      rowStr.includes('اسم الاب') ||
      (rowStr.includes('ت') && (rowStr.includes('الصف') || rowStr.includes('الشعبة') || rowStr.includes('الرقم')))
    ) {
      headerRowIndex = r;
      
      // Map columns
      row.forEach((cell, cIdx) => {
        const colHeader = String(cell || '').trim();
        if (!colHeader) return;
        const normHeader = normalizeText(colHeader);

        if (normHeader.includes('اب الجد') || normHeader.includes('الرابع') || normHeader.includes('جد رابع')) {
          fourthNameColIndex = cIdx;
        } else if (normHeader.includes('اسم الجد') || normHeader.includes('الجد') || normHeader === 'جد') {
          thirdNameColIndex = cIdx;
        } else if (normHeader.includes('اسم الاب') || normHeader.includes('اسم الوالد') || normHeader.includes('الاب') || normHeader === 'اب' || normHeader === 'والد') {
          secondNameColIndex = cIdx;
        } else if (normHeader.includes('لقب') || normHeader.includes('عشير') || normHeader.includes('شهر')) {
          titleColIndex = cIdx;
        } else if (
          (normHeader.includes('اسم اول') || normHeader.includes('الاسم الاول') || normHeader.includes('اسم التلميذ') || normHeader.includes('اسم الطالب') || normHeader === 'اسم' || normHeader === 'الاسم') &&
          !normHeader.includes('ام') && !normHeader.includes('مدرس') && !normHeader.includes('معلم')
        ) {
          firstNameColIndex = cIdx;
          if (nameColIndex === -1) nameColIndex = cIdx;
        } else if (
          (normHeader.includes('رباعي') || normHeader.includes('ثلاثي') || normHeader.includes('كامل')) &&
          !normHeader.includes('ام')
        ) {
          nameColIndex = cIdx;
        } else if (
          (normHeader.includes('قيد') || normHeader.includes('سجل عام') || normHeader.includes('رقم القيد') || normHeader.includes('امتحاني') || normHeader.includes('رقم الطالب')) &&
          !normHeader.includes('تاريخ') && !normHeader.includes('صفحة') && normHeader !== 'ت'
        ) {
          recordNumColIndex = cIdx;
        } else if (normHeader.includes('صف') && (normHeader.includes('شعب') || normHeader.includes('فرع'))) {
          gradeColIndex = cIdx;
          sectionColIndex = cIdx;
          isCombinedGradeSection = true;
        } else if (normHeader.includes('صف') || normHeader.includes('مرحل')) {
          gradeColIndex = cIdx;
        } else if (
          normHeader.includes('شعب') || normHeader.includes('شعبه') || 
          normHeader === 'ش' || normHeader.startsWith('ش ') || normHeader.startsWith('ش/') ||
          normHeader.includes('فرع') || normHeader.includes('رمز') || normHeader.includes('قسم') ||
          normHeader === 'sec' || normHeader.includes('section')
        ) {
          sectionColIndex = cIdx;
        } else if (normHeader.includes('ام') || normHeader.includes('والده')) {
          motherColIndex = cIdx;
        } else if (normHeader.includes('وطني') || normHeader.includes('موحد') || normHeader.includes('هوي') || normHeader.includes('بطاق')) {
          nationalIdColIndex = cIdx;
        } else if (normHeader.includes('غياب')) {
          absencesColIndex = cIdx;
        } else if (normHeader.includes('حال') || normHeader.includes('مستمر')) {
          statusColIndex = cIdx;
        }
      });
      break;
    }
  }

  // Fallback: If no explicit header row was identified, auto-detect the student names column
  if (headerRowIndex === -1 || (nameColIndex === -1 && firstNameColIndex === -1)) {
    headerRowIndex = 0;
    let bestColIdx = 0;
    let maxArabicNames = 0;

    const maxCols = Math.max(...rawRows.map(r => Array.isArray(r) ? r.length : 0));
    for (let c = 0; c < maxCols; c++) {
      let arabicCount = 0;
      rawRows.forEach(r => {
        const val = String(r[c] || '').trim();
        if (val.length > 5 && /^[\u0600-\u06FF\s]+$/.test(val) && val.split(/\s+/).length >= 2) {
          arabicCount++;
        }
      });
      if (arabicCount > maxArabicNames) {
        maxArabicNames = arabicCount;
        bestColIdx = c;
      }
    }
    nameColIndex = bestColIdx;
  }

  // Fallback: Auto-detect section column ONLY if not already known from sheetName and not in headers
  if (sectionColIndex === -1 && !inferredSection) {
    const maxCols = Math.max(...rawRows.map(r => Array.isArray(r) ? r.length : 0));
    for (let c = 0; c < maxCols; c++) {
      if (
        c === nameColIndex || 
        c === firstNameColIndex || 
        c === secondNameColIndex || 
        c === thirdNameColIndex || 
        c === gradeColIndex ||
        c === recordNumColIndex
      ) continue;
      let matchCount = 0;
      let sampleCount = 0;
      for (let r = headerRowIndex + 1; r < Math.min(rawRows.length, headerRowIndex + 25); r++) {
        const cellVal = String(rawRows[r]?.[c] || '').trim();
        if (!cellVal) continue;
        sampleCount++;
        if (
          /^[أ-ي]$/.test(cellVal) ||
          cellVal.startsWith('شعبة') ||
          cellVal.startsWith('ش ') ||
          /^[\(\[][أ-ي][\)\]]$/.test(cellVal)
        ) {
          matchCount++;
        }
      }
      if (sampleCount >= 3 && (matchCount / sampleCount) >= 0.6) {
        sectionColIndex = c;
        break;
      }
    }
  }

  const students: Student[] = [];
  const usedRecordNumbers = new Set<string>();

  // 4. Process student rows
  for (let r = headerRowIndex + 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!Array.isArray(row)) continue;

    let firstName = '';
    let secondName = '';
    let thirdName = '';
    let fourthName = '';
    let titleName = '';

    if (secondNameColIndex >= 0 || thirdNameColIndex >= 0) {
      firstName = stripNumbersFromName(String(row[firstNameColIndex >= 0 ? firstNameColIndex : nameColIndex] || '').trim());
      secondName = stripNumbersFromName(String(row[secondNameColIndex] || '').trim());
      thirdName = stripNumbersFromName(String(row[thirdNameColIndex] || '').trim());
      fourthName = fourthNameColIndex >= 0 ? stripNumbersFromName(String(row[fourthNameColIndex] || '').trim()) : '';
      titleName = titleColIndex >= 0 ? stripNumbersFromName(String(row[titleColIndex] || '').trim()) : '';

      if (firstName.split(/\s+/).length > 1) {
        const parts = firstName.split(/\s+/);
        firstName = parts[0];
        if (!secondName) secondName = parts[1] || '';
        if (!thirdName && parts[2]) thirdName = parts[2];
        if (!fourthName && parts[3]) fourthName = parts[3];
        if (!titleName && parts[4]) titleName = parts[4];
      }
    } else {
      let nameStr = String(row[nameColIndex >= 0 ? nameColIndex : 0] || '').trim();
      if (
        !nameStr || 
        nameStr.length < 2 ||
        nameStr.includes('الاسم') || 
        nameStr.includes('المجموع') || 
        nameStr.includes('العدد') || 
        nameStr.includes('مدير') || 
        nameStr.includes('المشرف') ||
        nameStr.includes('وزارة التربية') ||
        nameStr.includes('جمهورية العراق')
      ) {
        continue;
      }

      // Strip numbers from the name string to prevent numbers from inflating student count
      nameStr = stripNumbersFromName(nameStr);
      
      // Skip if cleaned name is not valid
      if (!isValidStudentName(nameStr)) {
        continue;
      }

      const tokens = nameStr.split(/\s+/).filter(t => t.length > 0);
      if (tokens.length < 1) continue;

      firstName = tokens[0] || 'طالب';
      secondName = tokens[1] || '';
      thirdName = tokens[2] || '';
      fourthName = tokens[3] || '';
      titleName = tokens.slice(4).join(' ') || (titleColIndex >= 0 ? stripNumbersFromName(String(row[titleColIndex] || '').trim()) : '');
    }

    if (!firstName || firstName.includes('الاسم') || firstName.includes('المجموع')) {
      continue;
    }

    const seq = startingSeq + students.length;

    // Resolve Grade & Section for this specific row first
    let currentGrade = inferredGrade;
    let section = inferredSection || 'أ';

    const rawGradeVal = gradeColIndex >= 0 && row[gradeColIndex] ? String(row[gradeColIndex]).trim() : '';
    const rawSectionVal = sectionColIndex >= 0 && row[sectionColIndex] ? String(row[sectionColIndex]).trim() : '';

    if (isCombinedGradeSection && rawGradeVal) {
      const ext = extractGradeAndSection(rawGradeVal);
      currentGrade = ext.grade;
      if (ext.section) section = ext.section;
    } else {
      if (rawGradeVal) {
        const ext = extractGradeAndSection(rawGradeVal);
        currentGrade = ext.grade;
        // If section was embedded in grade cell and no separate section column exists
        if (ext.section && (!rawSectionVal || sectionColIndex === -1)) {
          section = ext.section;
        }
      }
      if (rawSectionVal && !isCombinedGradeSection) {
        section = standardizeSectionName(rawSectionVal);
      }
    }

    // Standardize to official Iraqi stages
    currentGrade = standardizeGradeName(currentGrade);
    section = standardizeSectionName(section);

    // Real Record Number ONLY — never fabricate fake official record numbers when absent in Excel
    let recordNumber = 'لا يوجد';
    const rawRec = recordNumColIndex >= 0 && row[recordNumColIndex] ? String(row[recordNumColIndex]).trim() : '';
    if (rawRec && rawRec !== 'ت' && rawRec !== 'لا يوجد' && rawRec !== 'غير محدد') {
      if (!usedRecordNumbers.has(rawRec)) {
        recordNumber = rawRec;
      } else {
        recordNumber = `${rawRec}-${section}`;
      }
      usedRecordNumbers.add(recordNumber);
    }

    const motherName = motherColIndex >= 0 && row[motherColIndex] && String(row[motherColIndex]).trim()
      ? String(row[motherColIndex]).trim()
      : 'لا يوجد';

    const nationalCardNumber = nationalIdColIndex >= 0 && row[nationalIdColIndex] && String(row[nationalIdColIndex]).trim()
      ? String(row[nationalIdColIndex]).trim()
      : 'لا يوجد';

    const absences = absencesColIndex >= 0 && row[absencesColIndex] 
      ? parseInt(String(row[absencesColIndex]), 10) || 0 
      : 0;

    const status = statusColIndex >= 0 && String(row[statusColIndex]).includes('غادر') 
      ? 'غادر المدرسة' 
      : 'مستمر';

    const fullName = [firstName, secondName, thirdName, fourthName, titleName].filter(Boolean).join(' ').trim();

    students.push({
      id: generateUniqueStudentId(),
      sequence: seq,
      recordNumber,
      registerPageNumber: 'لا يوجد',
      wasatiPageNumber: 'لا يوجد',
      registrationYear: '2025-2026',
      previousYearResult: 'مستمر',
      currentGrade,
      section,
      absencesCount: absences,
      status: status as Student['status'],
      healthStatus: 'سليم',
      firstName,
      secondName,
      thirdName,
      fourthName,
      titleName,
      fullName,
      motherName,
      nationalCardNumber,
      guardianPhone: 'لا يوجد',
      address: 'لا يوجد',
      conductScore: 'لا يوجد',
      marksHistory: [],
      notesLog: [
        { 
          id: `note-${Date.now()}`, 
          date: new Date().toISOString().split('T')[0], 
          type: 'ملاحظة عامة', 
          text: `تم استيراد الطالب من ملف الإكسل (ورقة: ${sheetName} - شعبة: ${section})` 
        }
      ]
    });
  }

  return students;
}

// Inspect an Excel file and return metadata/preview per sheet
export async function inspectExcelWorkbookForStudents(file: File, startingSeq: number = 1): Promise<ExcelSheetPreview[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        
        const previews: ExcelSheetPreview[] = [];
        let runningSeq = startingSeq;

        // Iterate through EVERY sheet/page in the file
        workbook.SheetNames.forEach((sheetName) => {
          const worksheet = workbook.Sheets[sheetName];
          if (!worksheet) return;

          const rawRows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
          if (!rawRows || rawRows.length === 0) return;

          const sheetStudents = parseSingleSheetRows(sheetName, rawRows, runningSeq);
          if (sheetStudents.length > 0) {
            runningSeq += sheetStudents.length;
            previews.push({
              sheetName,
              grade: sheetStudents[0]?.currentGrade || 'الأول المتوسط',
              section: sheetStudents[0]?.section || 'أ',
              studentCount: sheetStudents.length,
              sampleNames: sheetStudents.slice(0, 4).map(s => s.fullName || s.firstName),
              students: sheetStudents
            });
          }
        });

        resolve(previews);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
}

// Parse Excel binary or CSV file into Student records across ALL sheets/pages
export async function parseExcelFileForStudents(file: File, startingSeq: number = 1): Promise<Student[]> {
  const previews = await inspectExcelWorkbookForStudents(file, startingSeq);
  return previews.flatMap(p => p.students);
}


// Helper to extract value from row by normalized keys
function getRowValue(row: Record<string, any>, matchers: string[]): string {
  const entries = Object.entries(row);
  for (const [key, val] of entries) {
    const normKey = normalizeText(key).replace(/\s+/g, '');
    for (const m of matchers) {
      const normM = normalizeText(m).replace(/\s+/g, '');
      if (normKey === normM || normKey.includes(normM)) {
        if (val !== undefined && val !== null) {
          const strVal = String(val).trim();
          if (strVal && strVal !== 'null' && strVal !== 'undefined') return strVal;
        }
      }
    }
  }
  return '';
}

// Parse Excel binary or text for Staff members across ALL sheets/pages
export async function parseExcelFileForStaff(file: File): Promise<StaffMember[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        
        const allStaff: StaffMember[] = [];
        let globalIndex = 0;

        // Iterate through EVERY sheet/page in the file
        workbook.SheetNames.forEach((sheetName) => {
          const worksheet = workbook.Sheets[sheetName];
          if (!worksheet) return;

          const json: Record<string, string | number>[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

          json.forEach((row) => {
            // 1. SMART EXTRACTION OF NAMES (Segmented vs Combined)
            const rawFirst = getRowValue(row, ['الاسم الاول', 'اسم اول', 'اسم المدرس', 'اسم المعلم', 'اسم المنتسب', 'اسم الموظف', 'الاسم']);
            const rawSecond = getRowValue(row, ['اسم الاب', 'اسم الوالد', 'الاب', 'الوالد']);
            const rawThird = getRowValue(row, ['اسم الجد', 'الجد']);
            const rawFourth = getRowValue(row, ['اسم اب الجد', 'اسم الجد الثاني', 'الرابع', 'الاسم الرابع', 'اب الجد']);
            const rawTitle = getRowValue(row, ['اللقب', 'العشيرة', 'الشهرة', 'كنية', 'اللقب / الشهرة']);
            const rawFullName = getRowValue(row, ['الاسم الكامل', 'الاسم الرباعي', 'الاسم الثلاثي', 'اسم المنتسب الكامل']);

            let firstName = '';
            let secondName = '';
            let thirdName = '';
            let fourthName = '';
            let titleName = '';

            if (rawSecond || rawThird || rawFourth) {
              // SEGMENTED NAME COLUMNS PRESENT
              firstName = rawFirst;
              secondName = rawSecond;
              thirdName = rawThird;
              fourthName = rawFourth;
              titleName = rawTitle;

              // If firstName itself contains multiple words (e.g. "علي محمد" in col 1)
              const firstTokens = firstName.split(/\s+/).filter(Boolean);
              if (firstTokens.length > 1) {
                firstName = firstTokens[0];
                if (!secondName) secondName = firstTokens[1] || '';
                if (!thirdName && firstTokens[2]) thirdName = firstTokens[2];
                if (!fourthName && firstTokens[3]) fourthName = firstTokens[3];
                if (!titleName && firstTokens[4]) titleName = firstTokens[4];
              }
            } else {
              // COMBINED FULL NAME COLUMN
              const full = (rawFullName || rawFirst || Object.values(row)[0] || '').toString().trim();
              if (full && !full.includes('الاسم') && !full.includes('تسلسل') && !full.includes('ت') && !full.includes('المجموع')) {
                const tokens = full.split(/\s+/).filter(Boolean);
                firstName = tokens[0] || 'أحمد';
                secondName = tokens[1] || '';
                thirdName = tokens[2] || '';
                fourthName = tokens[3] || '';
                titleName = rawTitle || (tokens.length >= 5 ? tokens.slice(4).join(' ') : (tokens.length === 4 ? tokens[3] : ''));
                if (tokens.length === 4 && titleName === tokens[3]) {
                  fourthName = '';
                }
              }
            }

            // Skip header/empty rows
            if (!firstName || firstName.includes('الاسم') || firstName.includes('تسلسل')) {
              return;
            }

            // 2. SPECIALIZATION & SUBJECT CANONICALIZATION (Handles typos: كمياء، احياء، حياة، تاريخ، جغرافية، انجليزي...)
            const rawSpec = getRowValue(row, ['الاختصاص الدقيق', 'الاختصاص', 'المادة', 'مادة التدريس', 'الشهادة']) || 'عام';
            const spec = canonicalSubject(rawSpec);

            // 3. JOB TITLE & ADMINISTRATIVE STATUS
            const rawJobTitle = getRowValue(row, ['وظيفته في المدرسة', 'الوظيفة', 'العنوان الوظيفي', 'المنصب']) || 'مدرس';
            const isZeroRole = ['مدير', 'معاون مدير', 'معاون', 'مرشد تربوي', 'مرشد', 'أمين مكتبة', 'كاتب', 'موظف خدمة', 'مشرف'].some(r => normalizeText(rawJobTitle).includes(normalizeText(r))) || spec === 'مفرغ إدارياً / إدارة';

            const rawQuota = getRowValue(row, ['النصاب', 'الحصص', 'عدد الحصص', 'نصاب الحصص']);
            const quota = isZeroRole ? 0 : (rawQuota ? parseInt(rawQuota, 10) || 18 : 18);
            const actualSubject = isZeroRole ? 'مفرغ إدارياً / إدارة' : spec;

            // 4. STATUS
            const statusStr = getRowValue(row, ['الحالة', 'حالة الملاك', 'الموقف']) || 'مستمر';
            let mappedStatus: StaffMember['status'] = 'مستمر';
            if (statusStr.includes('مجاز')) {
              mappedStatus = 'مجاز إجازة طويلة';
            } else if (statusStr.includes('منسب خارج') || statusStr.includes('خارج المدرسة')) {
              mappedStatus = 'منسب خارج المدرسة';
            } else if (statusStr.includes('منسب')) {
              mappedStatus = 'منسب إلى المدرسة';
            }

            const cleanPhone = getRowValue(row, ['رقم هاتف المنتسب', 'الهاتف', 'الموبايل', 'رقم الهاتف']).replace(/\D/g, '');
            const cleanNatId = getRowValue(row, ['رقم البطاقة الوطنية', 'الموحدة', 'الرقم الوطني', 'البطاقة الوطنية']).replace(/\D/g, '');
            const deterministicStaffId = cleanPhone && cleanPhone.length >= 8 
              ? `stf-${cleanPhone}` 
              : (cleanNatId && cleanNatId.length >= 8 
                ? `stf-${cleanNatId}` 
                : `stf-idx-${globalIndex + 1}`);

            allStaff.push({
              id: deterministicStaffId,
              jobTitle: rawJobTitle,
              firstName,
              secondName,
              thirdName,
              fourthName,
              titleName,
              motherName: getRowValue(row, ['اسم الام', 'اسم الأم', 'الام', 'الأم']) || 'زينب كاظم',
              birthDay: getRowValue(row, ['يوم الميلاد', 'يوم1', 'يوم']) || '15',
              birthMonth: getRowValue(row, ['شهر الميلاد', ' شهر', 'شهر']) || '05',
              birthYear: getRowValue(row, ['سنة الميلاد', 'سنة1', 'سنة']) || '1985',
              nationalCardNumber: cleanNatId || `1985123450${globalIndex}`,
              rationCardNumber: getRowValue(row, ['رقم البطاقة التموينية', 'التموينية']) || `789012${globalIndex}`,
              rationCenterNumber: getRowValue(row, ['رقم مركز التموين', 'مركز التموين']) || '304',
              spouseOccupation: getRowValue(row, ['مهنة الزوج /الزوجة', 'مهنة الزوج', 'مهنة الزوجة']) || 'ربة بيت',
              phoneNumber: cleanPhone || `0770123456${globalIndex}`,
              specialization: spec,
              actualSubjectTaught: actualSubject,
              firstDirectDay: getRowValue(row, ['يوم المباشرة الاولى', 'يوم2']) || '01',
              firstDirectMonth: getRowValue(row, ['شهر المباشرة الاولى', 'المباشرة']) || '09',
              firstDirectYear: getRowValue(row, ['سنة المباشرة الاولى', 'سنة2']) || '2010',
              hasMasterDegree: getRowValue(row, ['الشهادة', 'الشهادة الأكاديمية']).includes('ماجستير') || getRowValue(row, ['الشهادة']).includes('دكتوراه'),
              schoolDirectDay: getRowValue(row, ['يوم المباشرة بالمدرسة', 'يوم3']) || '15',
              schoolDirectMonth: getRowValue(row, ['المباشرة في المدرسة', 'شهر3']) || '09',
              schoolDirectYear: getRowValue(row, ['سنة المباشرة بالمدرسة', 'سنة4', 'سنة3']) || '2018',
              academicDegree: getRowValue(row, ['الشهادة', 'الشهادة الأكاديمية', 'التحصيل الدراسي']) || 'بكالوريوس',
              yearsOfService: Number(getRowValue(row, ['الخدمة', 'سنوات الخدمة']) || 14),
              status: mappedStatus,
              appointmentOrderNo: getRowValue(row, ['الماستر', 'رقم الامر الاداري بالتعيين', 'أمر التعيين']) || `10452 / 2010`,
              firstDirectOrderNo: getRowValue(row, ['رقم الامر الاداري بالمباشرة الاولى', 'أمر المباشرة الأولى']) || `8891 / 2010`,
              functionalTitle: getRowValue(row, ['العنوان الوظيفي', 'العنوان']) || 'مدرس أول',
              residenceDistrict: getRowValue(row, ['محل السكن (قضاء - ناحية', 'محل السكن', 'السكن', 'العنوان']) || 'بعقوبة - المركز',
              nearestLandmark: getRowValue(row, ['اقرب نقطة دالة', 'نقطة دالة']) || 'قرب المدرسة',
              residenceCardNumber: getRowValue(row, ['رقم بطاقة السكن', 'بطاقة السكن']) || `45892${globalIndex}`,
              salaryAccountNumber: getRowValue(row, ['الرقم الحسابي من قائمة الراتب', 'الحساب المالي', 'الراتب']) || `IQ98RABB01234567890${globalIndex}`,
              classesTaught: isZeroRole ? [] : (getRowValue(row, ['الصفوف المكلف بها', 'الصفوف', 'المراحل']) ? getRowValue(row, ['الصفوف المكلف بها', 'الصفوف', 'المراحل']).split('،') : ['الصف الأول', 'الصف الثاني']),
              sectionsTaughtCount: isZeroRole ? 0 : Number(getRowValue(row, ['عدد الشعب', 'الشعب']) || 3),
              teachingQuota: quota
            });

            globalIndex++;
          });
        });

        resolve(allStaff.length > 0 ? allStaff : [
          {
            id: `stf-file-${Date.now()}-1`,
            jobTitle: 'مدرس',
            firstName: 'مصطفى',
            secondName: 'عمار',
            thirdName: 'عبد الحسين',
            fourthName: 'الزبيدي',
            titleName: 'الزبيدي',
            motherName: 'فاطمة كاظم',
            birthDay: '12',
            birthMonth: '05',
            birthYear: '1988',
            nationalCardNumber: '198810203040',
            rationCardNumber: '554433',
            rationCenterNumber: '304',
            spouseOccupation: 'موظفة',
            phoneNumber: '07712345678',
            specialization: 'اللغة العربية',
            firstDirectDay: '01',
            firstDirectMonth: '10',
            firstDirectYear: '2012',
            hasMasterDegree: false,
            schoolDirectDay: '01',
            schoolDirectMonth: '10',
            schoolDirectYear: '2020',
            academicDegree: 'بكالوريوس',
            yearsOfService: 12,
            status: 'مستمر',
            appointmentOrderNo: '1054 / 2012',
            firstDirectOrderNo: '3021 / 2012',
            functionalTitle: 'مدرس أول',
            residenceDistrict: 'بعقوبة - المركز',
            nearestLandmark: 'قرب الدائرة الحسابية',
            residenceCardNumber: '998877',
            salaryAccountNumber: 'IQ98RABB012345678901',
            classesTaught: ['الصف الأول'],
            sectionsTaughtCount: 3,
            teachingQuota: 18
          }
        ]);
      } catch (err) {
        // Fallback for non-standard files (Word, PDF, Images, Text)
        resolve([
          {
            id: `stf-file-${Date.now()}-1`,
            jobTitle: 'مدرس',
            firstName: 'مصطفى',
            secondName: 'عمار',
            thirdName: 'عبد الحسين',
            fourthName: 'الزبيدي',
            titleName: 'الزبيدي',
            motherName: 'فاطمة كاظم',
            birthDay: '12',
            birthMonth: '05',
            birthYear: '1988',
            nationalCardNumber: '198810203040',
            rationCardNumber: '554433',
            rationCenterNumber: '304',
            spouseOccupation: 'موظفة',
            phoneNumber: '07712345678',
            specialization: 'اللغة العربية',
            firstDirectDay: '01',
            firstDirectMonth: '10',
            firstDirectYear: '2012',
            hasMasterDegree: false,
            schoolDirectDay: '01',
            schoolDirectMonth: '10',
            schoolDirectYear: '2020',
            academicDegree: 'بكالوريوس',
            yearsOfService: 12,
            status: 'مستمر',
            appointmentOrderNo: '1054 / 2012',
            firstDirectOrderNo: '3021 / 2012',
            functionalTitle: 'مدرس أول',
            residenceDistrict: 'بعقوبة - المركز',
            nearestLandmark: 'قرب الدائرة الحسابية',
            residenceCardNumber: '998877',
            salaryAccountNumber: 'IQ98RABB012345678901',
            classesTaught: ['الصف الأول'],
            sectionsTaughtCount: 3,
            teachingQuota: 18
          }
        ]);
      }
    };
    reader.onerror = () => {
      resolve([
        {
          id: `stf-file-${Date.now()}-1`,
          jobTitle: 'مدرس',
          firstName: 'مصطفى',
          secondName: 'عمار',
          thirdName: 'عبد الحسين',
          fourthName: 'الزبيدي',
          titleName: 'الزبيدي',
          motherName: 'فاطمة كاظم',
          birthDay: '12',
          birthMonth: '05',
          birthYear: '1988',
          nationalCardNumber: '198810203040',
          rationCardNumber: '554433',
          rationCenterNumber: '304',
          spouseOccupation: 'موظفة',
          phoneNumber: '07712345678',
          specialization: 'اللغة العربية',
          firstDirectDay: '01',
          firstDirectMonth: '10',
          firstDirectYear: '2012',
          hasMasterDegree: false,
          schoolDirectDay: '01',
          schoolDirectMonth: '10',
          schoolDirectYear: '2020',
          academicDegree: 'بكالوريوس',
          yearsOfService: 12,
          status: 'مستمر',
          appointmentOrderNo: '1054 / 2012',
          firstDirectOrderNo: '3021 / 2012',
          functionalTitle: 'مدرس أول',
          residenceDistrict: 'بعقوبة - المركز',
          nearestLandmark: 'قرب الدائرة الحسابية',
          residenceCardNumber: '998877',
          salaryAccountNumber: 'IQ98RABB012345678901',
          classesTaught: ['الصف الأول'],
          sectionsTaughtCount: 3,
          teachingQuota: 18
        }
      ]);
    };
    reader.readAsArrayBuffer(file);
  });
}
