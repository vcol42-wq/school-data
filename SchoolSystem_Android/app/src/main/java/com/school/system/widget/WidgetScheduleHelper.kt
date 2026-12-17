package com.school.system.widget

import android.app.AlarmManager
import android.app.PendingIntent
import android.os.Build
import android.content.Context
import android.content.Intent
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import java.util.Calendar
import java.util.Locale

data class LessonTimeInfo(
    val lessonNumber: Int,
    val className: String,
    val subject: String,
    val teacherName: String,
    val startHour: Int,
    val startMinute: Int,
    val endHour: Int,
    val endMinute: Int
)

data class LessonWindow(
    val lessonNumber: Int,
    val startMinuteOfDay: Int,
    val endMinuteOfDay: Int,
    val nextLessonStartMinuteOfDay: Int?
)

data class UpcomingLessonResult(
    val lessonNumber: Int,
    val className: String,
    val subject: String,
    val remainingMinutes: Int,
    val isOngoing: Boolean,
    val isUrgent: Boolean, // < 5 minutes
    val hasNoMoreLessons: Boolean,
    val isWeekend: Boolean,
    val nextDayName: String = "",
    val formattedTime: String = "",
    val isFutureDay: Boolean = false
)

data class WidgetLessonState(
    val activeLessonNumber: Int,      // 1..6 if currently inside a lesson, else 0
    val upcomingLessonNumber: Int,    // 1..6 if before a lesson or during break, else 0
    val highlightedLessonNumber: Int, // activeLessonNumber if ongoing, else upcomingLessonNumber during break / before school
    val isOngoing: Boolean,
    val isBreakNow: Boolean,
    val isBeforeSchool: Boolean,
    val isFinishedForDay: Boolean,
    val remainingMinutes: Int,        // minutes left in current lesson OR minutes until next lesson
    val activeWindow: LessonWindow?,
    val nextWindow: LessonWindow?
)

object WidgetScheduleHelper {

    fun cleanSubjectName(raw: String): String {
        var text = raw.trim()
        if (text.contains("انكليز") || text.contains("إنجليز") || text.contains("انجليز") || text.lowercase().contains("english")) {
            return "E"
        }
        if (text.contains("اجتماعيات") || text.contains("إجتماعيات") || text == "اجتماع") {
            return "اجتماعيات"
        }
        if (text.contains("النشاط البدني") || text.contains("نشاط بدني") || text.contains("التربية الرياضية") || text.contains("تربية رياضية") || text == "رياضية" || text == "الرياضية") {
            return "رياضة"
        }
        if (text.contains("العلوم العامة") || text.contains("علوم عامة")) {
            return "علوم"
        }
        if (text.contains("الفلسفة") || text.contains("فلسفة")) {
            return "فلسفة"
        }
        if (text.contains("النشيد") || text.contains("نشيد") || text.contains("الموسيقى") || text.contains("موسيقى")) {
            return "نشيد"
        }
        if (text.contains("القرآن") || text.contains("قرآن") || text.contains("القران")) {
            return "قرآن"
        }
        text = text.replace("التربية ", "")
            .replace("تربية ", "")
            .replace("اللغة ", "")
            .replace("لغة ", "")
        
        if (text.startsWith("ال") && text.length > 3) {
            text = text.substring(2)
        }
        return text.trim().ifEmpty { raw }
    }

    fun formatClassLabelForWidget(raw: String): String {
        val text = raw.trim()

        var sectionLetter = ""
        val secMatch = "\\b([أبجدـهوهزحطيكلمنسعفضقرشتثخذضظغa-zA-Z])\\b|\\(([أبجدـهوهزحطيكلمنسعفضقرشتثخذضظغa-zA-Z])\\)".toRegex().find(text)
        if (secMatch != null) {
            sectionLetter = (secMatch.groupValues[1].ifEmpty { secMatch.groupValues[2] }).trim()
        }

        val digit = text.firstOrNull { it.isDigit() }?.toString() ?: ""
        val wordGrade = when {
            text.contains("أول") || text.contains("الاول") || text.contains("الأول") || digit == "1" -> "اول"
            text.contains("ثاني") || text.contains("الثاني") || digit == "2" -> "ثاني"
            text.contains("ثالث") || text.contains("الثالث") || digit == "3" -> "ثالث"
            text.contains("رابع") || text.contains("الرابع") || digit == "4" -> "رابع"
            text.contains("خامس") || text.contains("الخامس") || digit == "5" -> "خامس"
            text.contains("سادس") || text.contains("السادس") || digit == "6" -> "سادس"
            else -> ""
        }

        return when {
            wordGrade.isNotEmpty() && sectionLetter.isNotEmpty() -> "$wordGrade $sectionLetter"
            wordGrade.isNotEmpty() -> wordGrade
            else -> text.replace("الصف ", "").replace("صف ", "").replace("(", "").replace(")", "").trim()
        }
    }

    fun cleanClassName(raw: String): String {
        var text = raw.trim()
        text = text.replace("الصف ", "")
            .replace("صف ", "")
            .replace("(", "").replace(")", "").replace("[", "").replace("]", "")
            .replace("الأول", "1")
            .replace("الاول", "1")
            .replace("أول", "1")
            .replace("الثاني", "2")
            .replace("ثاني", "2")
            .replace("الثالث", "3")
            .replace("ثالث", "3")
            .replace("الرابع", "4")
            .replace("رابع", "4")
            .replace("الخامس", "5")
            .replace("خامس", "5")
            .replace("السادس", "6")
            .replace("سادس", "6")
        return text.trim().ifEmpty { raw }
    }

    fun getClassRank(className: String): Int {
        val str = className.trim()
        val digit = str.firstOrNull { it.isDigit() }?.digitToInt()
        if (digit != null && digit in 1..12) return digit

        return when {
            str.contains("أول") || str.contains("الاول") || str.contains("الأول") || str.contains("اول") -> 1
            str.contains("ثاني") || str.contains("الثاني") -> 2
            str.contains("ثالث") || str.contains("الثالث") -> 3
            str.contains("رابع") || str.contains("الرابع") -> 4
            str.contains("خامس") || str.contains("الخامس") -> 5
            str.contains("سادس") || str.contains("السادس") -> 6
            str.contains("سابع") || str.contains("السابع") -> 7
            str.contains("ثامن") || str.contains("الثامن") -> 8
            str.contains("تاسع") || str.contains("التاسع") -> 9
            str.contains("عاشر") || str.contains("العاشر") -> 10
            else -> 99
        }
    }

    fun compareClassNames(a: String, b: String): Int {
        val rankA = getClassRank(a)
        val rankB = getClassRank(b)

        if (rankA != rankB) {
            return rankA.compareTo(rankB)
        }
        return a.compareTo(b)
    }

    fun cleanTeacherFirstName(raw: String): String {
        var text = raw.trim()
        text = text.replace("أ.", "").replace("م.", "").replace("الاستاذ ", "").replace("الأستاذ ", "").replace("أستاذ ", "").replace("ست ", "").replace("معلم ", "").replace("مدرس ", "")
        val parts = text.split(" ").filter { it.isNotBlank() }
        return parts.firstOrNull() ?: raw
    }

    /**
     * استخراج الاسم الثنائي للأستاذ لحمايته من التطابق الخاطئ عند تشابه الأسماء الأولى (مثل محمد أو أحمد أو علي)
     */
    fun cleanTeacherTwoPartName(raw: String): String {
        var text = raw.trim()
        text = text.replace("أ.", "")
            .replace("م.", "")
            .replace("الاستاذ ", "")
            .replace("الأستاذ ", "")
            .replace("أستاذ ", "")
            .replace("ست ", "")
            .replace("معلم ", "")
            .replace("مدرس ", "")
            .replace("د.", "")
            .replace("دكتور ", "")
            .replace("الشيخ ", "")
        val parts = text.split("\\s+".toRegex()).filter { it.isNotBlank() }
        return when {
            parts.size >= 2 -> "${parts[0]} ${parts[1]}"
            parts.size == 1 -> parts[0]
            else -> raw.trim()
        }
    }

    fun normArabic(s: String): String {
        return s.replace("[أإآ]".toRegex(), "ا")
            .replace("ة", "ه")
            .replace("ى", "ي")
            .trim()
            .lowercase()
    }

    data class EnrolledClassKey(val gradeNorm: String, val sectionNorm: String, val subjectNorm: String)

    /**
     * استرجاع الشعب والمواد التي قام الأستاذ باختيارها وتنزيل أسمائها فعلياً إلى جهازه
     */
    fun getTeacherEnrolledClasses(context: Context): List<EnrolledClassKey> {
        val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
        val cached = prefs.getStringSet("cached_teacher_enrolled_classes", null)
        if (cached != null && cached.isNotEmpty()) {
            return cached.mapNotNull { item ->
                val p = item.split("::")
                if (p.size >= 2) EnrolledClassKey(p[0], p[1], if (p.size > 2) p[2] else "") else null
            }
        }
        return try {
            val db = com.school.system.data.SchoolDatabase.getInstance(context)
            val pkgs = kotlinx.coroutines.runBlocking(kotlinx.coroutines.Dispatchers.IO) {
                db.classPackageDao().getAllPackagesList()
            }
            if (pkgs.isNotEmpty()) {
                val list = pkgs.map {
                    EnrolledClassKey(
                        gradeNorm = normArabic(cleanClassName(it.grade)),
                        sectionNorm = normArabic(it.section.trim()),
                        subjectNorm = normArabic(cleanSubjectName(it.subject))
                    )
                }
                val set = list.map { "${it.gradeNorm}::${it.sectionNorm}::${it.subjectNorm}" }.toSet()
                prefs.edit().putStringSet("cached_teacher_enrolled_classes", set).apply()
                list
            } else emptyList()
        } catch (e: Exception) {
            emptyList()
        }
    }

    /**
     * مطابقة دقيقة وذكية لدروس الأستاذ في الودجت:
     * 1. حصر التضليل بالشعب التي اختارها الأستاذ فقط (Enrolled Classes).
     * 2. اعتماد الاسم الثنائي للأستاذ لمنع تكرار التضليل عند تشابه الأسماء الأولى.
     * 3. منع مطابقة اسم الأستاذ مع اسم المادة نهائياً لتفادي خلط المعلمين.
     */
    fun isLessonMatchingTeacherStrict(
        context: Context,
        rawGrade: String,
        rawSection: String,
        rawSubject: String,
        rawTeacher: String,
        teacherConfigName: String
    ): Boolean {
        val cleanTeacherCfg = cleanTeacherTwoPartName(teacherConfigName)
        val normTeacherCfg = normArabic(cleanTeacherCfg)

        val enrolledClasses = getTeacherEnrolledClasses(context)
        val rowGradeNorm = normArabic(cleanClassName(rawGrade))
        val rowSecNorm = normArabic(rawSection.trim())
        val cellSubjNorm = normArabic(cleanSubjectName(rawSubject))
        val cellTeacherNorm = normArabic(cleanTeacherTwoPartName(rawTeacher))

        // 1. إذا كان الأستاذ قد نزل شعباً ومواد، نحصر التضليل حتماً في هذه الشعب دون غيرها
        if (enrolledClasses.isNotEmpty()) {
            val matchingEnrolledClass = enrolledClasses.firstOrNull { enrolled ->
                val gradeMatches = rowGradeNorm == enrolled.gradeNorm ||
                        rowGradeNorm.contains(enrolled.gradeNorm) ||
                        enrolled.gradeNorm.contains(rowGradeNorm)

                val secMatches = rowSecNorm.equals(enrolled.sectionNorm, ignoreCase = true) ||
                        (rowSecNorm.isNotEmpty() && enrolled.sectionNorm.isNotEmpty() && rowSecNorm.first() == enrolled.sectionNorm.first())

                gradeMatches && secMatches
            }

            // إذا كانت هذه الشعبة ليست من شعب الأستاذ المختارة، نرفضها فوراً
            if (matchingEnrolledClass == null) {
                return false
            }

            // داخل الشعبة الخاصة به:
            // أ) مطابقة الاسم الثنائي للأستاذ إذا كان معلوماً
            if (cellTeacherNorm.isNotEmpty() && normTeacherCfg.isNotEmpty()) {
                val matchesTwoPart = (cellTeacherNorm == normTeacherCfg) ||
                        (normTeacherCfg.length >= 4 && cellTeacherNorm.contains(normTeacherCfg)) ||
                        (cellTeacherNorm.length >= 4 && normTeacherCfg.contains(cellTeacherNorm))
                if (matchesTwoPart) return true
            }

            // ب) أو إذا كان اسم المدرس في الخلية فارغاً أو غير محدد، نتأكد من تطابق المادة مع المادة المسندة له في هذه الشعبة
            if (cellSubjNorm.isNotEmpty() && matchingEnrolledClass.subjectNorm.isNotEmpty()) {
                if (cellSubjNorm == matchingEnrolledClass.subjectNorm ||
                    cellSubjNorm.contains(matchingEnrolledClass.subjectNorm) ||
                    matchingEnrolledClass.subjectNorm.contains(cellSubjNorm)
                ) {
                    return true
                }
            }
            return normTeacherCfg.isEmpty()
        }

        if (normTeacherCfg.isEmpty()) return false

        // 2. إذا لم تكن هناك شعب منزلة بعد، نعتمد حصراً على الاسم الثنائي المكتوب في الخلية
        if (cellTeacherNorm.isNotEmpty()) {
            return (cellTeacherNorm == normTeacherCfg) ||
                    (normTeacherCfg.length >= 4 && cellTeacherNorm.contains(normTeacherCfg)) ||
                    (cellTeacherNorm.length >= 4 && normTeacherCfg.contains(cellTeacherNorm))
        }

        return false
    }

    fun isGradeMatch(g1: String?, g2: String?): Boolean {
        if (g1.isNullOrBlank() || g2.isNullOrBlank()) return false
        val n1 = normArabic(g1)
        val n2 = normArabic(g2)
        if (n1 == n2) return true

        fun extractBase(g: String): String {
            val norm = normArabic(g)
            return when {
                norm.contains("سادس") || norm.contains("6") || norm.contains("٦") -> "سادس"
                norm.contains("خامس") || norm.contains("5") || norm.contains("٥") -> "خامس"
                norm.contains("رابع") || norm.contains("4") || norm.contains("٤") -> "رابع"
                norm.contains("ثالث") || norm.contains("3") || norm.contains("٣") -> "ثالث"
                norm.contains("ثاني") || norm.contains("2") || norm.contains("٢") -> "ثاني"
                norm.contains("اول") || norm.contains("1") || norm.contains("١") -> "اول"
                else -> norm
            }
        }

        val b1 = extractBase(g1)
        val b2 = extractBase(g2)
        if (b1 != b2) return false

        val hasBranch1 = n1.contains("متوسط") || n1.contains("اعداد") || n1.contains("ابتدائ") || n1.contains("ثانوي")
        val hasBranch2 = n2.contains("متوسط") || n2.contains("اعداد") || n2.contains("ابتدائ") || n2.contains("ثانوي")
        if (!hasBranch1 || !hasBranch2) return true
        return (n1.contains("متوسط") && n2.contains("متوسط")) ||
               (n1.contains("ابتدائ") && n2.contains("ابتدائ")) ||
               (n1.contains("اعداد") && n2.contains("اعداد"))
    }

    fun standardizeSectionName(secStr: String?): String {
        if (secStr.isNullOrBlank()) return "أ"
        val clean = secStr.trim().replace("^(شعبة|الشعبة|ش)\\s*".toRegex(), "").trim()
        val lower = clean.lowercase()
        if (clean.contains("متوسط") || clean.contains("اول") || clean.contains("ثاني") || clean.contains("ثالث") || clean.contains("صف")) {
            return "أ"
        }
        if (clean == "ا" || clean == "أ" || clean == "إ" || clean == "آ" || lower == "a" || lower == "1" || lower == "١") return "أ"
        if (clean == "ب" || lower == "b" || lower == "2" || lower == "٢") return "ب"
        if (clean == "ج" || lower == "c" || lower == "3" || lower == "٣") return "ج"
        if (clean == "د" || lower == "d" || lower == "4" || lower == "٤") return "د"
        if (clean == "ه" || clean == "هـ" || lower == "e" || lower == "5" || lower == "٥") return "هـ"
        if (clean == "و" || lower == "f" || lower == "6" || lower == "٦") return "و"
        return clean.ifEmpty { "أ" }
    }

    fun isLessonMatchingTeacherFlexible(
        context: Context,
        rawGrade: String,
        rawSection: String,
        rawSubject: String,
        rawTeacher: String,
        teacherConfigName: String
    ): Boolean {
        if (teacherConfigName.isBlank()) return false

        // 1. الأولوية للمطابقة الدقيقة (في الشعب المنزلة أو الاسم الثنائي)
        if (isLessonMatchingTeacherStrict(context, rawGrade, rawSection, rawSubject, rawTeacher, teacherConfigName)) {
            return true
        }

        // 2. مطابقة مرنة بالاسم الأول أو الاسم الجزئي
        val normTeacherCfg = normArabic(teacherConfigName)
        val normRawTeacher = normArabic(rawTeacher)
        val cleanCfgFirst = normArabic(cleanTeacherFirstName(teacherConfigName))
        val cleanTeacherFirst = normArabic(cleanTeacherFirstName(rawTeacher))
        val cleanCfgTwoPart = normArabic(cleanTeacherTwoPartName(teacherConfigName))
        val cleanTeacherTwoPart = normArabic(cleanTeacherTwoPartName(rawTeacher))

        if (normRawTeacher.isNotEmpty()) {
            if (normRawTeacher == normTeacherCfg || cleanTeacherTwoPart == cleanCfgTwoPart) {
                return true
            }
            if (cleanTeacherFirst.isNotEmpty() && cleanTeacherFirst == cleanCfgFirst) {
                return true
            }
            if (normTeacherCfg.length >= 3 && normRawTeacher.contains(normTeacherCfg)) {
                return true
            }
            if (normRawTeacher.length >= 3 && normTeacherCfg.contains(normRawTeacher)) {
                return true
            }
            if (cleanCfgFirst.length >= 3 && normRawTeacher.contains(cleanCfgFirst)) {
                return true
            }
        }

        // فحص ما إذا كان اسم المعلم مدوناً داخل اسم المادة (مثل "عربي (علي)")
        val normSubj = normArabic(rawSubject)
        if (normTeacherCfg.length >= 3 && normSubj.contains(normTeacherCfg)) {
            return true
        }
        if (cleanCfgFirst.length >= 3 && normSubj.contains(cleanCfgFirst)) {
            return true
        }

        // فحص ما إذا كان الأستاذ قد حدد مادته وصفه في الإعدادات
        val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
        val teacherSubject = prefs.getString("teacher_subject", null)?.takeIf { it.isNotBlank() }
        val teacherGrade = prefs.getString("teacher_grade", null)?.takeIf { it.isNotBlank() }
        val teacherSection = prefs.getString("teacher_section", null)?.takeIf { it.isNotBlank() }

        if (!teacherSubject.isNullOrBlank() && !teacherGrade.isNullOrBlank()) {
            val subjMatch = normArabic(cleanSubjectName(rawSubject)) == normArabic(cleanSubjectName(teacherSubject))
            val gradeMatch = isGradeMatch(rawGrade, teacherGrade)
            val secMatch = teacherSection.isNullOrBlank() || standardizeSectionName(rawSection) == standardizeSectionName(teacherSection)
            if (subjMatch && gradeMatch && secMatch) {
                return true
            }
        }

        return false
    }

    fun isLessonMatchingTeacher(input: String, teacher: String, subject: String): Boolean {
        val q = normArabic(cleanTeacherTwoPartName(input))
        if (q.isEmpty()) return true

        val normTeacher = normArabic(cleanTeacherTwoPartName(teacher))
        if (normTeacher.isNotEmpty()) {
            return normTeacher == q || (q.length >= 4 && normTeacher.contains(q)) || (normTeacher.length >= 4 && q.contains(normTeacher))
        }
        return false
    }

    val SCHOOL_DAYS = listOf("الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس")
    private const val MANUAL_DAY_OVERRIDE_TIMEOUT_MS = 10 * 60 * 1000L // 10 دقائق ثم يعود آلياً لليوم الفعلي

    private fun getTodayDateStamp(): String {
        val cal = Calendar.getInstance()
        return String.format(
            Locale.US,
            "%04d-%02d-%02d",
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH) + 1,
            cal.get(Calendar.DAY_OF_MONTH)
        )
    }

    /**
     * حفظ اختيار يدوي مؤقت لليوم (عند تصفح يوم آخر)، مع تسجيل التاريخ والوقت
     * حتى يعود الودجت آلياً إلى اليوم الفعلي عند تغيّر اليوم أو انتهاء مهلة التصفح.
     */
    fun saveManualDaySelection(context: Context, dayIdx: Int) {
        val clamped = dayIdx.coerceIn(0, 4)
        val todayStamp = getTodayDateStamp()
        val nowMs = System.currentTimeMillis()
        val realTodayIdx = getDefaultDayIndex(context)

        val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
        val bossPrefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)

        if (clamped == realTodayIdx) {
            // إذا اختار اليوم الفعلي، نعود للوضع التلقائي الكامل
            clearManualDaySelection(context)
        } else {
            prefs.edit()
                .putInt("widget_selected_day_idx", clamped)
                .putString("widget_manual_day_date", todayStamp)
                .putLong("widget_manual_day_ts", nowMs)
                .apply()
            bossPrefs.edit()
                .putInt("widget_selected_day_idx", clamped)
                .putString("widget_manual_day_date", todayStamp)
                .putLong("widget_manual_day_ts", nowMs)
                .apply()
        }
    }

    fun clearManualDaySelection(context: Context) {
        context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE).edit()
            .remove("widget_selected_day_idx")
            .remove("widget_manual_day_date")
            .remove("widget_manual_day_ts")
            .apply()
        context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE).edit()
            .remove("widget_selected_day_idx")
            .remove("widget_manual_day_date")
            .remove("widget_manual_day_ts")
            .apply()
    }

    fun isUsingManualDayOverride(context: Context): Boolean {
        val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
        val selectedIdx = prefs.getInt("widget_selected_day_idx", -1)
        if (selectedIdx !in 0..4) return false

        val savedDate = prefs.getString("widget_manual_day_date", "") ?: ""
        val savedTs = prefs.getLong("widget_manual_day_ts", 0L)
        val todayStamp = getTodayDateStamp()
        val nowMs = System.currentTimeMillis()

        // إذا تغيّر اليوم أو انتهت مهلة التصفح اليدوي (10 دقائق) أو كان اختياراً قديماً بلا طابع زمني -> نلغي التجاوز ونعود تلقائياً لليوم الفعلي
        if (savedDate != todayStamp || savedTs <= 0L || (nowMs - savedTs) > MANUAL_DAY_OVERRIDE_TIMEOUT_MS) {
            clearManualDaySelection(context)
            return false
        }
        return true
    }

    fun getRealCurrentDayArabic(): String {
        val calendar = Calendar.getInstance()
        return when (calendar.get(Calendar.DAY_OF_WEEK)) {
            Calendar.SUNDAY -> "الأحد"
            Calendar.MONDAY -> "الإثنين"
            Calendar.TUESDAY -> "الثلاثاء"
            Calendar.WEDNESDAY -> "الأربعاء"
            Calendar.THURSDAY -> "الخميس"
            else -> ""
        }
    }

    fun getDefaultDayIndex(context: Context? = null): Int {
        val calendar = Calendar.getInstance()
        val dayOfWeek = calendar.get(Calendar.DAY_OF_WEEK)
        val nowMinutes = calendar.get(Calendar.HOUR_OF_DAY) * 60 + calendar.get(Calendar.MINUTE)

        return when (dayOfWeek) {
            Calendar.SUNDAY -> 0
            Calendar.MONDAY -> 1
            Calendar.TUESDAY -> 2
            Calendar.WEDNESDAY -> 3
            Calendar.THURSDAY -> {
                // نستخدم نهاية آخر حصة فعلية من توقيت المدرسة (يدعم الدوام الصباحي والمسائي)
                val lastLessonEnd = if (context != null) {
                    getLessonWindows(context).lastOrNull()?.endMinuteOfDay ?: (14 * 60)
                } else {
                    14 * 60
                }
                // بعد انتهاء دوام الخميس بساعة نعرض يوم الأحد القادم، وخلال الدوام نبقى على الخميس
                if (nowMinutes > lastLessonEnd + 60) 0 else 4
            }
            Calendar.FRIDAY, Calendar.SATURDAY -> 0 // عطلة نهاية الأسبوع -> الأحد تلقائياً
            else -> 0
        }
    }

    fun getEffectiveDayIndex(context: Context): Int {
        if (isUsingManualDayOverride(context)) {
            val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
            val selectedIdx = prefs.getInt("widget_selected_day_idx", -1)
            if (selectedIdx in 0..4) return selectedIdx
        }
        return getDefaultDayIndex(context)
    }

    fun getEffectiveDayArabic(context: Context): String {
        return SCHOOL_DAYS[getEffectiveDayIndex(context)]
    }

    data class ScheduleTimingInfo(
        val startHour: String,
        val lessonDuration: Int,
        val breakDuration: Int,
        val customLessons: List<Int> = emptyList(),
        val customBreaks: List<Int> = emptyList()
    )

    fun getFullTimingFromScheduleJson(context: Context): ScheduleTimingInfo {
        return try {
            val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
            val bossPrefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
            val legacyPrefs = context.getSharedPreferences("com.example.theboss_preferences", Context.MODE_PRIVATE)

            val rawScheduleJson = prefs.getString("synced_schedule", null)?.takeIf { it.isNotBlank() && it != "{}" }
                ?: bossPrefs.getString("synced_schedule", null)?.takeIf { it.isNotBlank() && it != "{}" }
                ?: legacyPrefs.getString("synced_schedule", null)?.takeIf { it.isNotBlank() && it != "{}" }
                ?: "{}"
            @Suppress("UNCHECKED_CAST")
            val rootObj = try {
                Gson().fromJson(rawScheduleJson, Map::class.java) as? Map<String, Any>
            } catch (_: Exception) {
                null
            }
            val timingObj = rootObj?.get("_timing") as? Map<*, *>

            val startHour = timingObj?.get("schoolStartHour")?.toString()
                ?.ifBlank { null }
                ?: prefs.getString("school_start_hour", null)?.takeIf { it.isNotBlank() }
                ?: bossPrefs.getString("school_start_hour", null)?.takeIf { it.isNotBlank() }
                ?: legacyPrefs.getString("school_start_hour", null)?.takeIf { it.isNotBlank() }
                ?: "08:00"

            val lessonDur = (timingObj?.get("lessonDurationMinutes") as? Number)?.toInt()
                ?: prefs.getInt("lesson_duration_minutes", 0).takeIf { it > 0 }
                ?: bossPrefs.getInt("lesson_duration_minutes", 0).takeIf { it > 0 }
                ?: legacyPrefs.getInt("lesson_duration_minutes", 0).takeIf { it > 0 }
                ?: prefs.getInt("bell_lesson_duration", 0).takeIf { it > 0 }
                ?: bossPrefs.getInt("bell_lesson_duration", 0).takeIf { it > 0 }
                ?: 45

            val breakDur = (timingObj?.get("breakDurationMinutes") as? Number)?.toInt()
                ?: prefs.getInt("break_duration_minutes", 0).takeIf { it > 0 }
                ?: bossPrefs.getInt("break_duration_minutes", 0).takeIf { it > 0 }
                ?: legacyPrefs.getInt("break_duration_minutes", 0).takeIf { it > 0 }
                ?: prefs.getInt("bell_break_duration", 0).takeIf { it > 0 }
                ?: bossPrefs.getInt("bell_break_duration", 0).takeIf { it > 0 }
                ?: 10

            var customLessons = (timingObj?.get("customLessonDurations") as? List<*>)?.mapNotNull { (it as? Number)?.toInt() }
            if (customLessons.isNullOrEmpty()) {
                val cached = prefs.getString("custom_lesson_durations", null)?.takeIf { it.isNotBlank() }
                    ?: bossPrefs.getString("custom_lesson_durations", null)?.takeIf { it.isNotBlank() }
                    ?: legacyPrefs.getString("custom_lesson_durations", null)?.takeIf { it.isNotBlank() }
                if (!cached.isNullOrBlank()) {
                    customLessons = try {
                        Gson().fromJson(cached, Array<Int>::class.java)?.toList()
                    } catch (_: Exception) {
                        null
                    }
                }
            }

            var customBreaks = (timingObj?.get("customBreakDurations") as? List<*>)?.mapNotNull { (it as? Number)?.toInt() }
            if (customBreaks.isNullOrEmpty()) {
                val cached = prefs.getString("custom_break_durations", null)?.takeIf { it.isNotBlank() }
                    ?: bossPrefs.getString("custom_break_durations", null)?.takeIf { it.isNotBlank() }
                    ?: legacyPrefs.getString("custom_break_durations", null)?.takeIf { it.isNotBlank() }
                if (!cached.isNullOrBlank()) {
                    customBreaks = try {
                        Gson().fromJson(cached, Array<Int>::class.java)?.toList()
                    } catch (_: Exception) {
                        null
                    }
                }
            }

            ScheduleTimingInfo(startHour, lessonDur, breakDur, customLessons ?: emptyList(), customBreaks ?: emptyList())
        } catch (e: Exception) {
            ScheduleTimingInfo("08:00", 45, 10, emptyList(), emptyList())
        }
    }

    fun getTimingFromScheduleJson(context: Context): Triple<String, Int, Int> {
        val info = getFullTimingFromScheduleJson(context)
        return Triple(info.startHour, info.lessonDuration, info.breakDuration)
    }

    fun calculateLessonTiming(
        lessonNumber: Int,
        startHourStr: String = "08:00",
        lessonDuration: Int = 45,
        breakDuration: Int = 10,
        isShort: Boolean = true,
        customLessons: List<Int> = emptyList(),
        customBreaks: List<Int> = emptyList()
    ): String {
        if (lessonNumber < 1) return ""
        val parts = startHourStr.split(":").mapNotNull { it.toIntOrNull() }
        val startH = if (parts.isNotEmpty()) parts[0] else 8
        val startM = if (parts.size > 1) parts[1] else 0

        var currentTotalMinutes = startH * 60 + startM
        for (i in 1 until lessonNumber) {
            val lDur = customLessons.getOrNull(i - 1) ?: lessonDuration
            val bDur = customBreaks.getOrNull(i - 1) ?: breakDuration
            currentTotalMinutes += lDur + bDur
        }

        val lDurCurrent = customLessons.getOrNull(lessonNumber - 1) ?: lessonDuration
        val lessonStartMin = currentTotalMinutes
        val lessonEndMin = currentTotalMinutes + lDurCurrent

        fun formatMin(min: Int): String {
            var h = min / 60
            val m = min % 60
            var period = if (h in 12..23) "م" else "ص"
            h %= 12
            if (h == 0) h = 12
            val timeStr = String.format(Locale.US, "%02d:%02d", h, m)
            return if (isShort) timeStr else "$timeStr $period"
        }

        return "${formatMin(lessonStartMin)} - ${formatMin(lessonEndMin)}"
    }

    fun getLessonWindows(context: Context): List<LessonWindow> {
        val timing = getFullTimingFromScheduleJson(context)
        val parts = timing.startHour.split(":").mapNotNull { it.toIntOrNull() }
        val startH = if (parts.isNotEmpty()) parts[0] else 8
        val startM = if (parts.size > 1) parts[1] else 0

        val windows = mutableListOf<LessonWindow>()
        var currentTotalMinutes = startH * 60 + startM
        val totalLessons = 6

        val startMinutes = mutableListOf<Int>()
        val endMinutes = mutableListOf<Int>()

        for (i in 1..totalLessons) {
            val lDur = timing.customLessons.getOrNull(i - 1) ?: timing.lessonDuration
            val bDur = timing.customBreaks.getOrNull(i - 1) ?: timing.breakDuration

            val lessonStartMin = currentTotalMinutes
            val lessonEndMin = currentTotalMinutes + lDur

            startMinutes.add(lessonStartMin)
            endMinutes.add(lessonEndMin)

            currentTotalMinutes = lessonEndMin + bDur
        }

        for (i in 0 until totalLessons) {
            val nextStart = if (i + 1 < totalLessons) startMinutes[i + 1] else null
            windows.add(
                LessonWindow(
                    lessonNumber = i + 1,
                    startMinuteOfDay = startMinutes[i],
                    endMinuteOfDay = endMinutes[i],
                    nextLessonStartMinuteOfDay = nextStart
                )
            )
        }

        return windows
    }

    /**
     * حساب الحالة الزمنية الموحّدة للدروس اليوم (للـ Full Widget والـ Compact Widget معاً):
     * - أثناء وقت الدرس (start <= now < end): يبرز الدرس الجاري.
     * - فور انتهاء الدرس (في الاستراحة): ينتقل تلقائياً إلى الدرس التالي (upcomingLessonNumber).
     * - قبل بدء الدرس الأول: يبرز الدرس الأول كدرس قادم.
     * - بعد نهاية آخر درس: يُعلن اكتمال الدوام.
     */
    fun getCurrentLessonState(context: Context): WidgetLessonState {
        val calendar = Calendar.getInstance()
        val dayOfWeek = calendar.get(Calendar.DAY_OF_WEEK)
        val windows = getLessonWindows(context)
        if (dayOfWeek == Calendar.FRIDAY || dayOfWeek == Calendar.SATURDAY || windows.isEmpty()) {
            return WidgetLessonState(
                activeLessonNumber = 0,
                upcomingLessonNumber = windows.firstOrNull()?.lessonNumber ?: 1,
                highlightedLessonNumber = 0,
                isOngoing = false,
                isBreakNow = false,
                isBeforeSchool = true,
                isFinishedForDay = false,
                remainingMinutes = 0,
                activeWindow = null,
                nextWindow = windows.firstOrNull()
            )
        }

        val nowMinutes = calendar.get(Calendar.HOUR_OF_DAY) * 60 + calendar.get(Calendar.MINUTE)

        // 1. هل نحن داخل وقت أحد الدروس حالياً؟ (start <= now < end)
        val active = windows.firstOrNull { nowMinutes >= it.startMinuteOfDay && nowMinutes < it.endMinuteOfDay }
        if (active != null) {
            val next = windows.firstOrNull { it.lessonNumber == active.lessonNumber + 1 }
            return WidgetLessonState(
                activeLessonNumber = active.lessonNumber,
                upcomingLessonNumber = next?.lessonNumber ?: 0,
                highlightedLessonNumber = active.lessonNumber,
                isOngoing = true,
                isBreakNow = false,
                isBeforeSchool = false,
                isFinishedForDay = false,
                remainingMinutes = (active.endMinuteOfDay - nowMinutes).coerceAtLeast(1),
                activeWindow = active,
                nextWindow = next
            )
        }

        // 2. هل هناك درس قادم اليوم (سواء قبل الدوام أو أثناء الاستراحة بين درسين)؟
        val next = windows.firstOrNull { it.startMinuteOfDay > nowMinutes }
        if (next != null) {
            val prev = windows.lastOrNull { it.endMinuteOfDay <= nowMinutes }
            val isBreak = prev != null
            val remainingUntilStart = (next.startMinuteOfDay - nowMinutes).coerceAtLeast(1)
            return WidgetLessonState(
                activeLessonNumber = 0,
                upcomingLessonNumber = next.lessonNumber,
                highlightedLessonNumber = next.lessonNumber,
                isOngoing = false,
                isBreakNow = isBreak,
                isBeforeSchool = !isBreak,
                isFinishedForDay = false,
                remainingMinutes = remainingUntilStart,
                activeWindow = null,
                nextWindow = next
            )
        }

        // 3. انتهت كافة الدروس لهذا اليوم
        return WidgetLessonState(
            activeLessonNumber = 0,
            upcomingLessonNumber = 0,
            highlightedLessonNumber = 0,
            isOngoing = false,
            isBreakNow = false,
            isBeforeSchool = false,
            isFinishedForDay = true,
            remainingMinutes = 0,
            activeWindow = null,
            nextWindow = null
        )
    }

    /**
     * إرجاع رقم الحصة النشطة حالياً لتظليلها في الودجت:
     * - أثناء الدرس: يعيد رقم الدرس الجاري.
     * - فور انتهاء الدرس (الاستراحة): ينتقل آلياً للدرس التالي.
     */
    fun getCurrentActiveLessonNumber(context: Context): Int {
        return getCurrentLessonState(context).highlightedLessonNumber
    }

    fun getTodayTeacherLessons(context: Context): List<LessonTimeInfo> {
        val dayArabic = getEffectiveDayArabic(context)
        return getTeacherLessonsForDay(context, dayArabic)
    }

    fun getTeacherLessonsForDay(context: Context, dayArabic: String): List<LessonTimeInfo> {
        val result = mutableListOf<LessonTimeInfo>()
        try {
            val fullTiming = getFullTimingFromScheduleJson(context)
            val startHourStr = fullTiming.startHour
            val lessonD = fullTiming.lessonDuration
            val breakD = fullTiming.breakDuration
            val customLessons = fullTiming.customLessons
            val customBreaks = fullTiming.customBreaks

            val parts = startHourStr.split(":").mapNotNull { it.toIntOrNull() }
            val startH = if (parts.isNotEmpty()) parts[0] else 8
            val startM = if (parts.size > 1) parts[1] else 0

            val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
            val bossPrefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
            val legacyPrefs = context.getSharedPreferences("com.example.theboss_preferences", Context.MODE_PRIVATE)
            val schoolPrefs = context.getSharedPreferences("school_system_prefs", Context.MODE_PRIVATE)

            val rawScheduleJson = prefs.getString("synced_schedule", null)?.takeIf { it.isNotBlank() && it != "{}" }
                ?: bossPrefs.getString("synced_schedule", null)?.takeIf { it.isNotBlank() && it != "{}" }
                ?: legacyPrefs.getString("synced_schedule", null)?.takeIf { it.isNotBlank() && it != "{}" }
                ?: schoolPrefs.getString("synced_schedule", null)?.takeIf { it.isNotBlank() && it != "{}" }
                ?: "{}"

            val teacherNameInput = prefs.getString("teacher_name", null)?.takeIf { it.isNotBlank() }
                ?: bossPrefs.getString("teacher_name", null)?.takeIf { it.isNotBlank() }
                ?: legacyPrefs.getString("teacher_name", null)?.takeIf { it.isNotBlank() }
                ?: schoolPrefs.getString("teacher_name", null)?.takeIf { it.isNotBlank() }
                ?: prefs.getString("user_name", null)?.takeIf { it.isNotBlank() }
                ?: bossPrefs.getString("user_name", null)?.takeIf { it.isNotBlank() }
                ?: ""

            val studentGrade = prefs.getString("student_grade", null)?.takeIf { it.isNotBlank() }
                ?: prefs.getString("selected_grade", null)?.takeIf { it.isNotBlank() }
                ?: bossPrefs.getString("student_grade", null)?.takeIf { it.isNotBlank() }
                ?: bossPrefs.getString("selected_grade", null)?.takeIf { it.isNotBlank() }
                ?: ""

            val studentSection = prefs.getString("student_section", null)?.takeIf { it.isNotBlank() }
                ?: prefs.getString("selected_section", null)?.takeIf { it.isNotBlank() }
                ?: bossPrefs.getString("student_section", null)?.takeIf { it.isNotBlank() }
                ?: bossPrefs.getString("selected_section", null)?.takeIf { it.isNotBlank() }
                ?: ""

            val roleKey = context.getSharedPreferences("app_portal_prefs", Context.MODE_PRIVATE)
                .getString("selected_role", null)?.lowercase() ?: ""
            val isStudentMode = roleKey.contains("student") ||
                    (studentGrade.isNotBlank() && teacherNameInput.isBlank())

            val gson = Gson()
            @Suppress("UNCHECKED_CAST")
            val rootObj = try {
                gson.fromJson(rawScheduleJson, Map::class.java) as? Map<String, Any>
            } catch (_: Exception) {
                null
            } ?: return emptyList()
            val actualMap = (rootObj["schedule_map"] as? Map<String, Any>) ?: rootObj

            val targetDayNorm = normArabic(dayArabic)
            val dayData = actualMap[dayArabic]
                ?: actualMap.entries.firstOrNull { normArabic(it.key.toString()) == targetDayNorm }?.value
                ?: return emptyList()

            // Map<lessonNumber, Triple<className, subject, teacherName>>
            val lessonsByNumber = mutableMapOf<Int, Triple<String, String, String>>()

            fun extractSlot(slotRaw: Any?): Triple<String, String, Boolean>? {
                if (slotRaw == null) return null
                if (slotRaw is Map<*, *>) {
                    val subj = (slotRaw["subject"] ?: slotRaw["subjectName"] ?: slotRaw["name"])?.toString()?.trim() ?: ""
                    val tName = (slotRaw["teacherName"] ?: slotRaw["teacher"] ?: slotRaw["teacher_name"])?.toString()?.trim() ?: ""
                    val isOff = slotRaw["isOff"] == true || slotRaw["isOff"]?.toString() == "true"
                    return Triple(subj, tName, isOff)
                }
                val s = slotRaw.toString().trim()
                if (s.isNotEmpty() && s != "-") return Triple(s, "", false)
                return null
            }

            if (isStudentMode) {
                val stdSec = standardizeSectionName(studentSection)
                var matchedRow: Map<*, *>? = null

                if (dayData is List<*>) {
                    for (row in dayData) {
                        if (row is Map<*, *>) {
                            val g = row["grade"]?.toString() ?: ""
                            val s = row["section"]?.toString() ?: ""
                            if (isGradeMatch(g, studentGrade) && (standardizeSectionName(s) == stdSec || studentSection.isBlank())) {
                                matchedRow = row
                                break
                            }
                        }
                    }
                    if (matchedRow == null && studentGrade.isNotBlank()) {
                        for (row in dayData) {
                            if (row is Map<*, *>) {
                                val g = row["grade"]?.toString() ?: ""
                                if (isGradeMatch(g, studentGrade)) {
                                    matchedRow = row
                                    break
                                }
                            }
                        }
                    }
                    if (matchedRow == null) {
                        matchedRow = dayData.firstOrNull { it is Map<*, *> } as? Map<*, *>
                    }

                    if (matchedRow != null) {
                        val g = matchedRow["grade"]?.toString() ?: ""
                        val s = matchedRow["section"]?.toString() ?: ""
                        val className = cleanClassName(if (g.isNotBlank()) "$g ($s)" else s)
                        val lessonsObj = matchedRow["lessons"]

                        for (i in 1..7) {
                            val slotRaw = if (lessonsObj is Map<*, *>) {
                                lessonsObj["lesson$i"] ?: lessonsObj["$i"] ?: lessonsObj[i.toString()]
                            } else if (lessonsObj is List<*> && i - 1 in lessonsObj.indices) {
                                lessonsObj[i - 1]
                            } else null

                            val slot = extractSlot(slotRaw)
                            if (slot != null && !slot.third && (slot.first.isNotBlank() || slot.second.isNotBlank())) {
                                lessonsByNumber[i] = Triple(className, cleanSubjectName(slot.first), slot.second)
                            }
                        }
                    }
                } else if (dayData is Map<*, *>) {
                    for ((clsKey, lessonsList) in dayData) {
                        val clsStr = clsKey.toString()
                        if (isGradeMatch(clsStr, studentGrade) || matchedRow == null) {
                            if (lessonsList is List<*>) {
                                lessonsList.forEachIndexed { idx, item ->
                                    val slot = extractSlot(item)
                                    if (slot != null && !slot.third && slot.first.isNotBlank()) {
                                        lessonsByNumber[idx + 1] = Triple(cleanClassName(clsStr), cleanSubjectName(slot.first), slot.second)
                                    }
                                }
                                if (lessonsByNumber.isNotEmpty()) break
                            }
                        }
                    }
                }
            } else {
                // Teacher Mode
                if (dayData is List<*>) {
                    for (row in dayData) {
                        if (row is Map<*, *>) {
                            val grade = row["grade"]?.toString() ?: ""
                            val section = row["section"]?.toString() ?: ""
                            val className = cleanClassName(if (grade.isNotBlank()) "$grade ($section)" else section)
                            val lessonsObj = row["lessons"]

                            for (i in 1..7) {
                                val slotRaw = if (lessonsObj is Map<*, *>) {
                                    lessonsObj["lesson$i"] ?: lessonsObj["$i"] ?: lessonsObj[i.toString()]
                                } else if (lessonsObj is List<*> && i - 1 in lessonsObj.indices) {
                                    lessonsObj[i - 1]
                                } else null

                                val slot = extractSlot(slotRaw)
                                if (slot != null && !slot.third && (slot.first.isNotBlank() || slot.second.isNotBlank())) {
                                    val subjRaw = slot.first
                                    val teacherRaw = slot.second

                                    val isMatch = if (teacherNameInput.isNotBlank()) {
                                        isLessonMatchingTeacherFlexible(
                                            context = context,
                                            rawGrade = grade,
                                            rawSection = section,
                                            rawSubject = subjRaw,
                                            rawTeacher = teacherRaw,
                                            teacherConfigName = teacherNameInput
                                        )
                                    } else false

                                    if (isMatch) {
                                        lessonsByNumber[i] = Triple(className, cleanSubjectName(subjRaw), teacherRaw)
                                    }
                                }
                            }
                        }
                    }

                    // Fallback: If no teacher matches found and teacherNameInput is blank (e.g. fresh install / principal)
                    if (lessonsByNumber.isEmpty() && teacherNameInput.isBlank()) {
                        val firstRow = dayData.firstOrNull { it is Map<*, *> } as? Map<*, *>
                        if (firstRow != null) {
                            val g = firstRow["grade"]?.toString() ?: ""
                            val s = firstRow["section"]?.toString() ?: ""
                            val className = cleanClassName(if (g.isNotBlank()) "$g ($s)" else s)
                            val lessonsObj = firstRow["lessons"]
                            for (i in 1..7) {
                                val slotRaw = if (lessonsObj is Map<*, *>) {
                                    lessonsObj["lesson$i"] ?: lessonsObj["$i"] ?: lessonsObj[i.toString()]
                                } else if (lessonsObj is List<*> && i - 1 in lessonsObj.indices) {
                                    lessonsObj[i - 1]
                                } else null
                                val slot = extractSlot(slotRaw)
                                if (slot != null && !slot.third && (slot.first.isNotBlank() || slot.second.isNotBlank())) {
                                    lessonsByNumber[i] = Triple(className, cleanSubjectName(slot.first), slot.second)
                                }
                            }
                        }
                    }
                } else if (dayData is Map<*, *>) {
                    for ((clsKey, lessonsList) in dayData) {
                        val className = cleanClassName(clsKey.toString())
                        if (lessonsList is List<*>) {
                            lessonsList.forEachIndexed { idx, item ->
                                val slot = extractSlot(item)
                                if (slot != null && !slot.third && slot.first.isNotBlank()) {
                                    val isMatch = if (teacherNameInput.isNotBlank()) {
                                        isLessonMatchingTeacherFlexible(context, className, "", slot.first, slot.second, teacherNameInput)
                                    } else true
                                    if (isMatch) {
                                        lessonsByNumber[idx + 1] = Triple(className, cleanSubjectName(slot.first), slot.second)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            var currentTotalMinutes = startH * 60 + startM
            for (i in 1..7) {
                val lDur = customLessons.getOrNull(i - 1) ?: lessonD
                val bDur = customBreaks.getOrNull(i - 1) ?: breakD

                val lessonStartH = currentTotalMinutes / 60
                val lessonStartM = currentTotalMinutes % 60
                val lessonEndTotal = currentTotalMinutes + lDur
                val lessonEndH = lessonEndTotal / 60
                val lessonEndM = lessonEndTotal % 60

                val lessonData = lessonsByNumber[i]
                if (lessonData != null) {
                    val displayedTeacher = if (lessonData.third.isNotBlank()) {
                        cleanTeacherFirstName(lessonData.third)
                    } else if (teacherNameInput.isNotBlank()) {
                        cleanTeacherFirstName(teacherNameInput)
                    } else ""

                    result.add(
                        LessonTimeInfo(
                            lessonNumber = i,
                            className = lessonData.first,
                            subject = lessonData.second,
                            teacherName = displayedTeacher,
                            startHour = lessonStartH,
                            startMinute = lessonStartM,
                            endHour = lessonEndH,
                            endMinute = lessonEndM
                        )
                    )
                }
                currentTotalMinutes = lessonEndTotal + bDur
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
        return result
    }

    fun calculateUpcomingTeacherLesson(context: Context): UpcomingLessonResult {
        val calendar = Calendar.getInstance()
        val dayOfWeek = calendar.get(Calendar.DAY_OF_WEEK)
        val nowMinutes = calendar.get(Calendar.HOUR_OF_DAY) * 60 + calendar.get(Calendar.MINUTE)

        val daysList = listOf("الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس")

        val currentDayIndex = when (dayOfWeek) {
            Calendar.SUNDAY -> 0
            Calendar.MONDAY -> 1
            Calendar.TUESDAY -> 2
            Calendar.WEDNESDAY -> 3
            Calendar.THURSDAY -> 4
            else -> -1 // Friday or Saturday
        }

        // 1. Check today's lessons if today is a school day
        if (currentDayIndex in 0..4) {
            val todayArabic = daysList[currentDayIndex]
            val todayLessons = getTeacherLessonsForDay(context, todayArabic)

            // Check if currently inside a lesson
            for (l in todayLessons) {
                val startTotal = l.startHour * 60 + l.startMinute
                val endTotal = l.endHour * 60 + l.endMinute

                if (nowMinutes in startTotal..endTotal) {
                    val remainingInLesson = endTotal - nowMinutes
                    val formatTime = String.format("%02d:%02d", l.startHour, l.startMinute)
                    return UpcomingLessonResult(
                        lessonNumber = l.lessonNumber,
                        className = l.className,
                        subject = l.subject,
                        remainingMinutes = remainingInLesson,
                        isOngoing = true,
                        isUrgent = remainingInLesson <= 5,
                        hasNoMoreLessons = false,
                        isWeekend = false,
                        nextDayName = todayArabic,
                        formattedTime = formatTime,
                        isFutureDay = false
                    )
                }
            }

            // Find next upcoming lesson today
            val upcomingToday = todayLessons.firstOrNull { (it.startHour * 60 + it.startMinute) > nowMinutes }
            if (upcomingToday != null) {
                val startTotal = upcomingToday.startHour * 60 + upcomingToday.startMinute
                val remainingUntilStart = startTotal - nowMinutes
                val formatTime = String.format("%02d:%02d", upcomingToday.startHour, upcomingToday.startMinute)
                return UpcomingLessonResult(
                    lessonNumber = upcomingToday.lessonNumber,
                    className = upcomingToday.className,
                    subject = upcomingToday.subject,
                    remainingMinutes = remainingUntilStart,
                    isOngoing = false,
                    isUrgent = remainingUntilStart <= 5,
                    hasNoMoreLessons = false,
                    isWeekend = false,
                    nextDayName = todayArabic,
                    formattedTime = formatTime,
                    isFutureDay = false
                )
            }
        }

        // 2. Search for the next upcoming lesson on future days in the week
        val startIndex = if (currentDayIndex in 0..4) (currentDayIndex + 1) % 5 else 0
        for (step in 0..4) {
            val nextDayIdx = (startIndex + step) % 5
            val nextDayArabic = daysList[nextDayIdx]
            val dayLessons = getTeacherLessonsForDay(context, nextDayArabic)

            if (dayLessons.isNotEmpty()) {
                val firstLesson = dayLessons.first()
                val formatTime = String.format("%02d:%02d", firstLesson.startHour, firstLesson.startMinute)
                return UpcomingLessonResult(
                    lessonNumber = firstLesson.lessonNumber,
                    className = firstLesson.className,
                    subject = firstLesson.subject,
                    remainingMinutes = 0,
                    isOngoing = false,
                    isUrgent = false,
                    hasNoMoreLessons = false,
                    isWeekend = false,
                    nextDayName = nextDayArabic,
                    formattedTime = formatTime,
                    isFutureDay = true
                )
            }
        }

        return UpcomingLessonResult(
            lessonNumber = 0,
            className = "",
            subject = "لا توجد دروس مسجلة لك",
            remainingMinutes = 0,
            isOngoing = false,
            isUrgent = false,
            hasNoMoreLessons = true,
            isWeekend = false,
            nextDayName = "",
            formattedTime = "",
            isFutureDay = false
        )
    }

    private fun scheduleAlarmAt(
        context: Context,
        alarmManager: AlarmManager,
        triggerTimeMs: Long,
        requestCode: Int,
        actionName: String
    ) {
        val intent = Intent(context, WidgetAutoUpdateReceiver::class.java).apply {
            action = actionName
            setPackage(context.packageName)
        }
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val canScheduleExact = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                alarmManager.canScheduleExactAlarms()
            } catch (_: Exception) {
                false
            }
        } else {
            true
        }

        try {
            if (canScheduleExact) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    alarmManager.setExactAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        triggerTimeMs,
                        pendingIntent
                    )
                } else {
                    alarmManager.setExact(
                        AlarmManager.RTC_WAKEUP,
                        triggerTimeMs,
                        pendingIntent
                    )
                }
            } else {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    alarmManager.setAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        triggerTimeMs,
                        pendingIntent
                    )
                } else {
                    alarmManager.set(
                        AlarmManager.RTC_WAKEUP,
                        triggerTimeMs,
                        pendingIntent
                    )
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    /**
     * جدولة ذكية ودقيقة للتحديث التلقائي لجميع الودجات (الكبير والمصغر):
     * 1. منبه لحظي متوافق مع رأس الدقيقة أثناء الدوام لتحديث العداد التنازلي.
     * 2. منبه مخصص عند أقرب نقطة انتقال دقيقة بين الحصص (بداية درس / نهاية درس / تحذير آخر 5 دقائق).
     * 3. منبه منتصف الليل (00:00:05) لتغيير اليوم آلياً بمجرد دخول اليوم الجديد دون أي تدخل يدوي.
     */
    fun scheduleNextLessonWidgetUpdate(context: Context) {
        try {
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            val windows = getLessonWindows(context)
            val nowMs = System.currentTimeMillis()
            val nowCal = Calendar.getInstance()
            val dayOfWeek = nowCal.get(Calendar.DAY_OF_WEEK)
            val nowMinutes = nowCal.get(Calendar.HOUR_OF_DAY) * 60 + nowCal.get(Calendar.MINUTE)

            fun todayTimeMillis(minuteOfDay: Int, secondOffset: Int = 2): Long {
                return Calendar.getInstance().apply {
                    set(Calendar.HOUR_OF_DAY, minuteOfDay / 60)
                    set(Calendar.MINUTE, minuteOfDay % 60)
                    set(Calendar.SECOND, secondOffset)
                    set(Calendar.MILLISECOND, 0)
                }.timeInMillis
            }

            // 1. منبه التحديث الدوري الدقيق (رأس الدقيقة أثناء الدوام، أو عند بداية الدوام / كل 15 دقيقة خارجه)
            val nextTickTriggerMs: Long = if (windows.isNotEmpty() && dayOfWeek in Calendar.SUNDAY..Calendar.THURSDAY) {
                val firstStart = windows.first().startMinuteOfDay
                val lastEnd = windows.last().endMinuteOfDay

                when {
                    // أثناء الدوام (خلال الحصص والاستراحات): تحديث مضبوط على رأس كل دقيقة (+2 ثانية)
                    nowMinutes in firstStart..lastEnd -> {
                        val nextMinuteCal = Calendar.getInstance().apply {
                            add(Calendar.MINUTE, 1)
                            set(Calendar.SECOND, 2)
                            set(Calendar.MILLISECOND, 0)
                        }
                        nextMinuteCal.timeInMillis
                    }
                    // قبل بدء الدوام بساعة: كل دقيقتين ومضبوط لعدم تجاوز بداية الدرس الأول
                    nowMinutes in (firstStart - 60) until firstStart -> {
                        val candidate = nowMs + 2 * 60 * 1000L
                        val firstStartMs = todayTimeMillis(firstStart, 2)
                        minOf(candidate, firstStartMs)
                    }
                    // قبل الدوام بأكثر من ساعة
                    nowMinutes < firstStart - 60 -> {
                        val wakeBeforeStart = todayTimeMillis((firstStart - 60).coerceAtLeast(0), 2)
                        minOf(nowMs + 15 * 60 * 1000L, wakeBeforeStart)
                    }
                    // بعد انتهاء الدوام: كل 15 دقيقة
                    else -> nowMs + 15 * 60 * 1000L
                }
            } else {
                nowMs + 15 * 60 * 1000L
            }

            scheduleAlarmAt(
                context = context,
                alarmManager = alarmManager,
                triggerTimeMs = maxOf(nextTickTriggerMs, nowMs + 15_000L),
                requestCode = 9999,
                actionName = WidgetAutoUpdateReceiver.ACTION_AUTO_UPDATE_WIDGETS
            )

            // 2. منبه مخصص لأقرب انتقال فعلي بين الحصص (بداية درس / نهاية درس / تحذير آخر 5 دقائق)
            if (windows.isNotEmpty() && dayOfWeek in Calendar.SUNDAY..Calendar.THURSDAY) {
                val boundaryMinutes = mutableListOf<Int>()
                for (w in windows) {
                    boundaryMinutes.add(w.startMinuteOfDay)
                    if (w.endMinuteOfDay - 5 > w.startMinuteOfDay) {
                        boundaryMinutes.add(w.endMinuteOfDay - 5)
                    }
                    boundaryMinutes.add(w.endMinuteOfDay)
                }
                val nextBoundaryMs = boundaryMinutes
                    .distinct()
                    .sorted()
                    .map { todayTimeMillis(it, 1) }
                    .firstOrNull { it > nowMs + 3_000L }

                if (nextBoundaryMs != null) {
                    scheduleAlarmAt(
                        context = context,
                        alarmManager = alarmManager,
                        triggerTimeMs = nextBoundaryMs,
                        requestCode = 9998,
                        actionName = WidgetAutoUpdateReceiver.ACTION_LESSON_BOUNDARY
                    )
                }
            }

            // 3. منبه منتصف الليل (00:00:05) لتبديل اليوم آلياً عند دخول يوم جديد
            val midnightCal = Calendar.getInstance().apply {
                add(Calendar.DAY_OF_YEAR, 1)
                set(Calendar.HOUR_OF_DAY, 0)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 5)
                set(Calendar.MILLISECOND, 0)
            }
            scheduleAlarmAt(
                context = context,
                alarmManager = alarmManager,
                triggerTimeMs = midnightCal.timeInMillis,
                requestCode = 9997,
                actionName = WidgetAutoUpdateReceiver.ACTION_MIDNIGHT_DAY_ROLLOVER
            )
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    /**
     * تحديث فوري مباشر لجميع الودجات على الشاشة الرئيسية (الودجت اليومي الصغير والودجت الكامل الكبير)
     * دون إرسال إذاعات متداخلة مكررة.
     */
    fun updateAllWidgets(context: Context, resetDayToToday: Boolean = false) {
        try {
            if (resetDayToToday) {
                clearManualDaySelection(context)
            }

            // مسح الكاش لإعادة قراءة شعب الأستاذ المحدثة فوراً
            context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
                .edit().remove("cached_teacher_enrolled_classes").apply()
            context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                .edit().remove("cached_teacher_enrolled_classes").apply()
            context.getSharedPreferences("com.example.theboss_preferences", Context.MODE_PRIVATE)
                .edit().remove("cached_teacher_enrolled_classes").apply()

            val appWidgetManager = android.appwidget.AppWidgetManager.getInstance(context)

            // 1. تحديث الودجت الصغير (2x1) مباشرة
            val dailyComponent = android.content.ComponentName(context, DailyScheduleWidgetProvider::class.java)
            val dailyIds = appWidgetManager.getAppWidgetIds(dailyComponent)
            if (dailyIds.isNotEmpty()) {
                for (appWidgetId in dailyIds) {
                    DailyScheduleWidgetProvider.updateAppWidget(context, appWidgetManager, appWidgetId)
                }
            }

            // 2. تحديث الودجت الكبير مباشرة مع إشعار بيانات الجدول
            val fullComponent = android.content.ComponentName(context, FullScheduleWidgetProvider::class.java)
            val fullIds = appWidgetManager.getAppWidgetIds(fullComponent)
            if (fullIds.isNotEmpty()) {
                for (appWidgetId in fullIds) {
                    FullScheduleWidgetProvider.updateAppWidget(context, appWidgetManager, appWidgetId)
                }
                appWidgetManager.notifyAppWidgetViewDataChanged(fullIds, com.school.system.R.id.widget_list_view)
            }

            // 3. تأمين جدولة التحديث القادم
            scheduleNextLessonWidgetUpdate(context)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
}
