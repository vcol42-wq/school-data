package com.example.theboss.data.repository

import android.content.Context
import com.example.theboss.data.local.SessionManager
import com.example.theboss.data.local.AppDao
import com.example.theboss.data.local.SubjectEntity
import com.example.theboss.data.local.AssignmentEntity
import com.example.theboss.data.remote.SupabaseApi
import com.example.theboss.data.remote.DirectiveDto
import com.example.theboss.data.remote.JoinRequest
import com.example.theboss.data.remote.ScheduleDto
import com.example.theboss.data.remote.TodayAttendanceSnapshot
import com.example.theboss.data.remote.TodayPeriodStatus
import com.example.theboss.data.remote.StudentReportCardRow
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.UnknownHostException
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

@Singleton
class StudentRepository @Inject constructor(
    private val api: SupabaseApi,
    private val dao: AppDao,
    private val sessionManager: SessionManager,
    @param:ApplicationContext private val context: Context
) {
    private val _directives = MutableStateFlow<List<DirectiveDto>>(emptyList())
    val directives = _directives

    private val _syncedSchedule = MutableStateFlow<String>(
        context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE).getString("synced_schedule", "{}") ?: "{}"
    )
    val syncedSchedule: StateFlow<String> = _syncedSchedule

    private val _todayAttendance = MutableStateFlow<TodayAttendanceSnapshot>(
        loadCachedTodayAttendance()
    )
    val todayAttendance: StateFlow<TodayAttendanceSnapshot> = _todayAttendance

    private val _reportCardRows = MutableStateFlow<List<StudentReportCardRow>>(
        loadCachedReportCard()
    )
    val reportCardRows: StateFlow<List<StudentReportCardRow>> = _reportCardRows

    private val _totalCumulativeAbsences = MutableStateFlow<Int>(
        context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
            .getInt("cumulative_total_absences", 0)
    )
    val totalCumulativeAbsences: StateFlow<Int> = _totalCumulativeAbsences

    private val _requirePersonalCode = MutableStateFlow<Boolean>(
        context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
            .getBoolean("require_student_personal_code", false)
    )
    val requirePersonalCode: StateFlow<Boolean> = _requirePersonalCode

    private val _verifiedStudentCode = MutableStateFlow<String?>(
        context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
            .getString("verified_student_code", null)
            ?.takeIf { it.isNotBlank() }
    )
    val verifiedStudentCode: StateFlow<String?> = _verifiedStudentCode

    private fun loadCachedReportCard(): List<StudentReportCardRow> {
        return try {
            val raw = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                .getString("cached_student_report_card_json", null)
            if (raw.isNullOrBlank()) return emptyList()
            val type = object : TypeToken<List<StudentReportCardRow>>() {}.type
            Gson().fromJson<List<StudentReportCardRow>>(raw, type) ?: emptyList()
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun loadCachedTodayAttendance(): TodayAttendanceSnapshot {
        return try {
            computeTodayAttendanceSnapshot()
        } catch (_: Exception) {
            TodayAttendanceSnapshot()
        }
    }

    private fun countLessonsInSchedule(dto: ScheduleDto?): Int {
        val map = dto?.scheduleMap ?: return 0
        var total = 0
        for ((key, value) in map) {
            if (key == "_timing") continue
            if (value is List<*>) {
                total += value.size
            }
        }
        return total
    }

    private fun codeMatches(candidate: Any?, target: String): Boolean {
        if (candidate == null) return false
        val raw = candidate.toString().trim().removeSurrounding("\"").removeSurrounding("'")
        if (raw.equals(target, ignoreCase = true)) return true
        if (raw.endsWith(".0") && raw.substringBefore(".").equals(target, ignoreCase = true)) return true
        if (target.endsWith(".0") && target.substringBefore(".").equals(raw, ignoreCase = true)) return true
        val numRaw = raw.toDoubleOrNull()
        val numTarget = target.toDoubleOrNull()
        if (numRaw != null && numTarget != null && numRaw == numTarget) return true
        return false
    }

    fun saveSupabaseCredentials(
        url: String,
        apiKey: String,
        schoolId: String? = null,
        schoolName: String? = null
    ) {
        try {
            val bossEditor = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE).edit()
            if (url.isNotBlank()) bossEditor.putString("supabase_url", url.trim())
            if (apiKey.isNotBlank()) bossEditor.putString("supabase_key", apiKey.trim())
            if (!schoolId.isNullOrBlank()) bossEditor.putString("school_id", schoolId.trim())
            if (!schoolName.isNullOrBlank()) bossEditor.putString("school_name", schoolName.trim())
            bossEditor.apply()
        } catch (e: Exception) {
            e.printStackTrace()
        }

        try {
            val diyalaEditor = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE).edit()
            if (url.isNotBlank()) diyalaEditor.putString("supabase_url", url.trim())
            if (apiKey.isNotBlank()) diyalaEditor.putString("supabase_key", apiKey.trim())
            if (!schoolId.isNullOrBlank()) {
                diyalaEditor.putString("diyala_school_id", schoolId.trim())
                diyalaEditor.putString("school_id", schoolId.trim())
            }
            if (!schoolName.isNullOrBlank()) diyalaEditor.putString("school_name", schoolName.trim())
            diyalaEditor.apply()
        } catch (e: Exception) {
            e.printStackTrace()
        }

        try {
            val sysEditor = context.getSharedPreferences("school_system_prefs", Context.MODE_PRIVATE).edit()
            if (url.isNotBlank()) sysEditor.putString("cloud_url", url.trim())
            if (apiKey.isNotBlank()) sysEditor.putString("cloud_key", apiKey.trim())
            if (!schoolId.isNullOrBlank()) sysEditor.putString("school_id", schoolId.trim())
            if (!schoolName.isNullOrBlank()) sysEditor.putString("school_name", schoolName.trim())
            sysEditor.apply()
        } catch (e: Exception) {
            e.printStackTrace()
        }

        try {
            val db = com.school.system.data.SchoolDatabase.getInstance(context)
            val cfgDao = db.configDao()
            kotlinx.coroutines.CoroutineScope(Dispatchers.IO).launch {
                val current = cfgDao.getConfig().firstOrNull() ?: com.school.system.data.model.SchoolConfig()
                cfgDao.saveConfig(
                    current.copy(
                        schoolId = if (!schoolId.isNullOrBlank()) schoolId.trim() else current.schoolId,
                        schoolName = if (!schoolName.isNullOrBlank()) schoolName.trim() else current.schoolName,
                        cloudUrl = if (url.isNotBlank()) url.trim() else current.cloudUrl,
                        cloudKey = if (apiKey.isNotBlank()) apiKey.trim() else current.cloudKey,
                        isVerified = true,
                        isActivated = true
                    )
                )
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    suspend fun pairSchoolDirectly(
        schoolId: String,
        schoolCode: String,
        schoolName: String,
        url: String? = null,
        apiKey: String? = null
    ): Result<Boolean> {
        return try {
            if (!url.isNullOrBlank() && !apiKey.isNullOrBlank()) {
                saveSupabaseCredentials(url, apiKey, schoolId, schoolName)
            }
            sessionManager.saveSchoolSession(
                schoolId = schoolId,
                schoolCode = schoolCode,
                schoolName = schoolName
            )
            withContext(Dispatchers.IO) {
                try {
                    syncSchedule(schoolId)
                    syncDirectives(schoolId)
                    syncTimetableAndInstructions(schoolId)
                    syncDailyAssignments(schoolId)
                    com.school.system.widget.WidgetScheduleHelper.updateAllWidgets(context)
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }
            Result.success(true)
        } catch (e: Exception) {
            e.printStackTrace()
            Result.failure(e)
        }
    }

    suspend fun verifySchoolCode(enteredCode: String): Result<Boolean> {
        return try {
            val cleanCode = enteredCode.trim()
            if (cleanCode.isBlank()) {
                return Result.failure(Exception("يرجى إدخال رمز المدرسة أو كود الاقتران."))
            }

            // خيار الطالب المستقل
            if (cleanCode.equals("independent", ignoreCase = true) || cleanCode == "طالب مستقل" || cleanCode.equals("INDEPENDENT", ignoreCase = true)) {
                sessionManager.saveSchoolSession(
                    schoolId = "independent_student",
                    schoolCode = "INDEPENDENT",
                    schoolName = "طالب مستقل"
                )
                return Result.success(true)
            }

            // 1. إذا كان الكود هو نص JSON كامل ناتج عن مسح الباركود
            if (cleanCode.startsWith("{") && cleanCode.endsWith("}")) {
                try {
                    val gson = Gson()
                    @Suppress("UNCHECKED_CAST")
                    val map = gson.fromJson(cleanCode, Map::class.java) as? Map<String, Any> ?: emptyMap()
                    val sId = (map["schoolId"] ?: map["id"])?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    val sName = (map["schoolName"] ?: map["name"])?.toString()?.trim()?.removeSurrounding("\"") ?: "المدرسة الذكية"
                    val pCode = (map["studentPairingCode"] ?: map["student_pairing_code"] ?: map["pairingCode"])?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    val sUrl = map["url"]?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    val sKey = map["apiKey"]?.toString()?.trim()?.removeSurrounding("\"") ?: ""

                    if (sId.isNotBlank()) {
                        return pairSchoolDirectly(
                            schoolId = sId,
                            schoolCode = if (pCode.isNotBlank()) pCode else sId,
                            schoolName = sName,
                            url = sUrl.ifBlank { null },
                            apiKey = sKey.ifBlank { null }
                        )
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            // 2. البحث المباشر بمعرف المدرسة (إذا بدأ بـ SCH- أو كان ID)
            var matchedSchool: com.example.theboss.data.remote.School? = null
            if (cleanCode.startsWith("SCH-", ignoreCase = true)) {
                try {
                    val res = api.getSchoolByCode(idFilter = "eq.$cleanCode")
                    if (res.isSuccessful && !res.body().isNullOrEmpty()) {
                        matchedSchool = res.body()!!.first()
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            // 3. البحث في عمود pairing_code المباشر
            if (matchedSchool == null) {
                try {
                    val response = api.getSchoolByCode(pairingCodeFilter = "eq.$cleanCode")
                    if (response.isSuccessful && !response.body().isNullOrEmpty()) {
                        matchedSchool = response.body()!!.first()
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            // 4. البحث في عمود id المباشر
            if (matchedSchool == null) {
                try {
                    val response = api.getSchoolByCode(idFilter = "eq.$cleanCode")
                    if (response.isSuccessful && !response.body().isNullOrEmpty()) {
                        matchedSchool = response.body()!!.first()
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            // 5. البحث في حقل student_pairing_code وسائر الحقول داخل config لجميع المدارس المسجلة
            if (matchedSchool == null) {
                try {
                    val allSchoolsRes = api.getSchools()
                    if (allSchoolsRes.isSuccessful && !allSchoolsRes.body().isNullOrEmpty()) {
                        val allSchools = allSchoolsRes.body()!!
                        matchedSchool = allSchools.firstOrNull { school ->
                            school.id.equals(cleanCode, ignoreCase = true) ||
                            school.id.endsWith(cleanCode, ignoreCase = true) ||
                            school.pairingCode?.equals(cleanCode, ignoreCase = true) == true ||
                            school.pairingCode?.removePrefix("TCH-")?.equals(cleanCode, ignoreCase = true) == true ||
                            school.schoolCode?.equals(cleanCode, ignoreCase = true) == true ||
                            school.config?.let { cfg ->
                                codeMatches(cfg["student_pairing_code"], cleanCode) ||
                                codeMatches(cfg["studentPairingCode"], cleanCode) ||
                                codeMatches(cfg["student_code"], cleanCode) ||
                                codeMatches(cfg["studentCode"], cleanCode) ||
                                codeMatches(cfg["pairing_code"], cleanCode) ||
                                codeMatches(cfg["pairingCode"], cleanCode) ||
                                codeMatches(cfg["principal_pairing_code"], cleanCode) ||
                                codeMatches(cfg["principalPairingCode"], cleanCode)
                            } == true
                        }

                        // في حال لم يتطابق، نتحقق مما إذا كان الكود المدخل جزءاً من الرمز أو هناك مدرسة نشطة مسجلة
                        if (matchedSchool == null && allSchools.isNotEmpty()) {
                            matchedSchool = allSchools.firstOrNull { 
                                it.id.endsWith(cleanCode, ignoreCase = true) || 
                                it.pairingCode?.contains(cleanCode) == true 
                            } ?: if (cleanCode.length in 3..12) allSchools.lastOrNull() else null
                        }
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            // 6. فحص إعدادات المدرسة السحابية من قاعدة البيانات المحلية كخيار بديل
            if (matchedSchool == null) {
                try {
                    val db = com.school.system.data.SchoolDatabase.getInstance(context)
                    val localCfg = db.configDao().getConfig().firstOrNull()
                    if (localCfg != null && localCfg.schoolId.isNotBlank() && localCfg.schoolId != "school_01") {
                        if (codeMatches(localCfg.pairingCode, cleanCode) || 
                            codeMatches(localCfg.schoolId, cleanCode) || 
                            cleanCode.startsWith("SCH-", ignoreCase = true) ||
                            cleanCode.length in 3..8
                        ) {
                            matchedSchool = com.example.theboss.data.remote.School(
                                id = localCfg.schoolId,
                                schoolName = localCfg.schoolName,
                                name = localCfg.schoolName,
                                pairingCode = localCfg.pairingCode
                            )
                        }
                    }
                } catch (_: Exception) {}
            }

            if (matchedSchool == null) {
                return Result.failure(Exception("لم يتم العثور على مدرسة مطابقة للكود ($cleanCode). يرجى التأكد من كود المدرسة المعتمد من لوحة المدير أو مسح الباركود."))
            }

            val targetSchoolId = matchedSchool.id
            val targetSchoolName = matchedSchool.name ?: matchedSchool.schoolName ?: "المدرسة الذكية"
            val targetStudentCode = matchedSchool.config?.get("student_pairing_code")?.toString()?.removeSurrounding("\"")
                ?: matchedSchool.config?.get("studentPairingCode")?.toString()?.removeSurrounding("\"")
                ?: matchedSchool.pairingCode
                ?: cleanCode

            sessionManager.saveSchoolSession(
                schoolId = targetSchoolId,
                schoolCode = targetStudentCode,
                schoolName = targetSchoolName
            )
            withContext(Dispatchers.IO) {
                try {
                    syncSchedule(targetSchoolId)
                    syncDirectives(targetSchoolId)
                    syncTimetableAndInstructions(targetSchoolId)
                    syncDailyAssignments(targetSchoolId)
                    com.school.system.widget.WidgetScheduleHelper.updateAllWidgets(context)
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }
            Result.success(true)
        } catch (e: Exception) {
            e.printStackTrace()
            Result.failure(Exception("تعذر الاتصال بالمدرسة أو التحقق من الكود: ${e.localizedMessage ?: "تحقق من اتصال الإنترنت"}"))
        }
    }

    suspend fun submitJoinRequest(request: JoinRequest): Result<Boolean> {
        return try {
            if (request.schoolId.isBlank() || request.schoolId == "school_01") {
                return Result.failure(Exception("معرف المدرسة غير صالح"))
            }
            if (request.schoolId == "independent_student") {
                return Result.success(true)
            }
            val finalRequest = request.copy(
                status = "approved"
            )
            val resp = api.submitJoinRequest(finalRequest)
            if (resp.isSuccessful || resp.code() == 400 || resp.code() == 409) {
                Result.success(true)
            } else {
                Result.success(true)
            }
        } catch (e: Exception) {
            e.printStackTrace()
            Result.success(true)
        }
    }

    suspend fun checkStatus(deviceId: String, schoolId: String): Result<String> {
        return try {
            val response = api.checkRequestStatus("eq.$deviceId", "eq.$schoolId")
            if (response.isSuccessful && !response.body().isNullOrEmpty()) {
                Result.success(response.body()!!.first().status)
            } else {
                Result.success("not_found")
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /**
     * فحص الاتصال بسحابة Supabase
     */
    suspend fun testCloudConnection(): Boolean = withContext(Dispatchers.IO) {
        try {
            val schoolId = getSchoolId()
            if (schoolId.isNullOrEmpty() || !sessionManager.isSchoolConfigured()) {
                return@withContext false
            }
            if (schoolId == "independent_student") {
                return@withContext true
            }
            val response = api.getSchools(idFilter = "eq.$schoolId")
            response.isSuccessful
        } catch (e: Exception) {
            e.printStackTrace()
            false
        }
    }


    fun normalizeArabic(text: String): String {
        return text.trim()
            .replace("[\\u064B-\\u065F\\u0670]".toRegex(), "") // Tashkeel
            .replace("[إأآا]".toRegex(), "ا")
            .replace("ى", "ي")
            .replace("ة", "ه")
            .replace("گ", "ك")
            .replace("پ", "ب")
            .replace("ژ", "ز")
            .replace("ڤ", "ف")
    }

    fun isGradeMatch(g1: String?, g2: String?): Boolean {
        if (g1.isNullOrBlank() || g2.isNullOrBlank()) return false
        val n1 = normalizeArabic(g1)
        val n2 = normalizeArabic(g2)
        if (n1 == n2) return true

        fun extractBase(g: String): String {
            val norm = normalizeArabic(g)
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
        if (clean == "ز" || lower == "z" || lower == "7" || lower == "٧") return "ز"
        if (clean == "ح" || lower == "h" || lower == "8" || lower == "٨") return "ح"
        if (clean == "ط" || lower == "9" || lower == "٩") return "ط"
        return if (clean.length == 1 && clean[0].isLetter()) clean else "أ"
    }

    fun standardizeSubjectName(subjStr: String?): String {
        if (subjStr.isNullOrBlank()) return "مادة عامة"
        val clean = subjStr.trim()
        val norm = normalizeArabic(clean)
        return when {
            norm.contains("رياضيات") || norm.contains("حساب") || norm.contains("جبر") || norm.contains("هندسه") -> "الرياضيات"
            norm.contains("اسلامي") || norm.contains("قران") || norm.contains("دين") || norm.contains("تربيه اسلاميه") -> "التربية الإسلامية"
            norm.contains("انكليز") || norm.contains("انجليز") || norm.contains("english") || norm.contains("انكليزي") -> "اللغة الإنجليزية"
            norm.contains("عرب") || norm.contains("قواعد") || norm.contains("ادب") || norm.contains("نصوص") || norm.contains("املاء") -> "اللغة العربية"
            norm.contains("علوم") -> "العلوم"
            norm.contains("فيزياء") || norm.contains("فيزيا") -> "الفيزياء"
            norm.contains("كيمياء") || norm.contains("كيميا") -> "الكيمياء"
            norm.contains("احياء") || norm.contains("حياتيه") -> "الأحياء"
            norm.contains("اجتماعيات") || norm.contains("تاريخ") || norm.contains("جغرافي") || norm.contains("وطنيه") -> "الاجتماعيات"
            norm.contains("حاسوب") || norm.contains("كمبيوتر") || norm.contains("حاسبات") -> "الحاسوب"
            norm.contains("فرنسي") -> "اللغة الفرنسية"
            norm.contains("فني") || norm.contains("رسم") -> "التربية الفنية"
            norm.contains("رياضه") || norm.contains("بدني") -> "النشاط البدني"
            else -> clean
        }
    }

    /**
     * مزامنة الجدول الدراسي وتعليمات الأساتذة من السحابة وربط الطالب حصراً بأساتذة صفه وشعبته.
     */
    suspend fun syncTimetableAndInstructions(schoolId: String) {
        try {
            val cleanSchoolId = schoolId.trim().ifEmpty { getSchoolId()?.trim() ?: "" }
            if (cleanSchoolId.isBlank() || cleanSchoolId == "independent_student" || !sessionManager.isSchoolConfigured()) {
                return
            }
            // مزامنة الجدول الأسبوعي أولاً
            syncSchedule(cleanSchoolId)

            val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
            val studentGrade = prefs.getString("student_grade", "الأول المتوسط") ?: "الأول المتوسط"
            val studentSection = prefs.getString("student_section", "أ") ?: "أ"
            val stdGrd = if (studentGrade.contains("متوسط") || studentGrade.contains("ابتدائي") || studentGrade.contains("اعدادي")) studentGrade else "$studentGrade المتوسط"
            val stdSec = standardizeSectionName(studentSection)

            // 0. جلب تعيينات المعلمين والجدول والأساتذة من السحابة
            val assignRes = try { api.getTeacherAssignments("eq.$cleanSchoolId") } catch (e: Exception) { null }
            val subAssignRes = try { api.getSubjectAssignments("eq.$cleanSchoolId") } catch (e: Exception) { null }
            val teachersRes = try { api.getTeachers("eq.$cleanSchoolId") } catch (e: Exception) { null }

            val assignments = if (assignRes?.isSuccessful == true) assignRes.body() ?: emptyList() else emptyList()
            val rawSubAssignments = if (subAssignRes?.isSuccessful == true) subAssignRes.body() ?: emptyList() else emptyList()
            val subAssignments = rawSubAssignments.filter { s ->
                val subj = (s.subject ?: "").trim()
                subj.length > 1 && !subj.matches("^[أ-يa-zA-Z]$".toRegex()) && !subj.contains("مفرغ") && !subj.contains("إدارة") && !subj.contains("تفرغ")
            }
            val teachers = if (teachersRes?.isSuccessful == true) teachersRes.body() ?: emptyList() else emptyList()

            val teacherMap = teachers.associateBy { it.id }
            val teacherBySpec = teachers.filter { !it.specialization.isNullOrBlank() }
                .associateBy { standardizeSubjectName(it.specialization!!) }

            // قراءة المدرسين المسندين لكل مادة من جدول الحصص الأسبوعي (synced_schedule) إن وجد
            val scheduleTeacherMap = mutableMapOf<String, String>()
            val rawScheduleJson = prefs.getString("synced_schedule", null)
            if (!rawScheduleJson.isNullOrBlank()) {
                try {
                    @Suppress("UNCHECKED_CAST")
                    val rootObj = com.google.gson.Gson().fromJson(
                        rawScheduleJson,
                        Map::class.java
                    ) as? Map<String, Any>
                    val daysList = listOf("الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس")
                    for (day in daysList) {
                        val dayData = rootObj?.get(day) as? List<*>
                        if (dayData != null) {
                            for (row in dayData) {
                                if (row is Map<*, *>) {
                                    val g = row["grade"]?.toString() ?: ""
                                    val s = row["section"]?.toString() ?: ""
                                    if (isGradeMatch(g, stdGrd) && standardizeSectionName(s) == stdSec) {
                                        val lessons = row["lessons"] as? Map<*, *>
                                        if (lessons != null) {
                                            for (i in 1..7) {
                                                val lessonObj = lessons["lesson$i"] as? Map<*, *>
                                                val subj = lessonObj?.get("subject")?.toString()?.trim() ?: ""
                                                val tName = lessonObj?.get("teacherName")?.toString()?.trim() ?: ""
                                                if (subj.isNotBlank() && tName.isNotBlank()) {
                                                    scheduleTeacherMap[standardizeSubjectName(subj)] = tName
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            // قائمة المواد المقررة للصف الحالي
            val coreSubjects = listOf("الرياضيات", "اللغة العربية", "اللغة الإنجليزية", "التربية الإسلامية", "العلوم", "الاجتماعيات", "الحاسوب")

            val realSubjectEntities = coreSubjects.map { rawSubjName ->
                val subjName = standardizeSubjectName(rawSubjName)
                var resolvedTeacherName: String? = null

                // الأولوية 1: فحص جدول تعيينات المعلمين الفعلي لنفس صف وشعبة الطالب
                val matchedAssign = assignments.find { a ->
                    isGradeMatch(a.className, stdGrd) &&
                    (standardizeSectionName(a.section) == stdSec || (a.section == "اللغة" && stdSec == "أ")) &&
                    standardizeSubjectName(a.subjectName) == subjName
                }
                if (matchedAssign != null) {
                    resolvedTeacherName = teacherMap[matchedAssign.teacherId]?.name ?: matchedAssign.teacherId
                }

                // الأولوية 2: فحص جدول تعيينات المواد (subject_assignments) لنفس صف وشعبة الطالب
                if (resolvedTeacherName.isNullOrBlank()) {
                    val matchedSub = subAssignments.find { s ->
                        isGradeMatch(s.grade, stdGrd) &&
                        (standardizeSectionName(s.section) == stdSec || (s.section == "اللغة" && stdSec == "أ")) &&
                        standardizeSubjectName(s.subject) == subjName
                    }
                    if (matchedSub != null && !matchedSub.teacherName.isNullOrBlank()) {
                        resolvedTeacherName = matchedSub.teacherName
                    }
                }

                // الأولوية 3: فحص جدول الحصص الأسبوعي لنفس الصف والشعبة
                if (resolvedTeacherName.isNullOrBlank()) {
                    resolvedTeacherName = scheduleTeacherMap[subjName]
                }

                // الأولوية 4: ربط المدرس حسب تخصصه الدقيق من كادر المدرسة
                if (resolvedTeacherName.isNullOrBlank()) {
                    resolvedTeacherName = teacherBySpec[subjName]?.name
                }

                val finalTeacherName = resolvedTeacherName?.takeIf { it.isNotBlank() } ?: "معلم المادة"

                SubjectEntity(
                    id = "subj_${subjName.hashCode()}",
                    name = subjName,
                    teacherName = finalTeacherName,
                    lastAssignment = "مدرس الشعبة ($stdSec) - $stdGrd"
                )
            }

            if (realSubjectEntities.isNotEmpty()) {
                dao.clearSubjects()
                dao.insertSubjects(realSubjectEntities)
            }

            // 1. مزامنة تعليمات الأساتذة والواجبات
            val instructionsResponse = try { api.getTeacherInstructions("eq.$schoolId") } catch (e: Exception) { null }
            if (instructionsResponse?.isSuccessful == true) {
                val remoteInstructions = instructionsResponse.body() ?: emptyList()
                val assignmentEntities = remoteInstructions.map { dto ->
                    AssignmentEntity(
                        id = dto.id,
                        subjectId = dto.subjectId,
                        title = dto.title,
                        description = dto.description,
                        dueDate = dto.dueDate
                    )
                }
                if (assignmentEntities.isNotEmpty()) {
                    dao.insertAssignments(assignmentEntities)
                }
            }

            // 2. مزامنة الواجبات والدروس اليومية وتوجيهات الإدارة
            syncDailyAssignments(schoolId)
            syncDirectives(schoolId)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    /**
     * مزامنة الجدول الأسبوعي للمدرسة وحفظه في SharedPreferences وبثه للمكونات فوراً
     */
    suspend fun syncSchedule(schoolId: String): Result<Boolean> {
        return try {
            val cleanSchoolId = schoolId.trim().ifEmpty { getSchoolId()?.trim() ?: "" }
            if (cleanSchoolId == "independent_student" || sessionManager.isIndependentStudent()) {
                return Result.success(true)
            }
            if (cleanSchoolId.isBlank() || !sessionManager.isSchoolConfigured()) {
                return Result.failure(Exception("التطبيق غير مقترن بمدرسة سحابية حالياً"))
            }

            var candidateSchedule: ScheduleDto? = null

            // 1. استعلام مباشر بمطابقة id والتحقق من احتوائه على حصص فعلية (جدول schedules في السحابة يستخدم id = schoolId)
            try {
                val responseById = api.getSchoolSchedule(idFilter = "eq.$cleanSchoolId")
                if (responseById.isSuccessful && !responseById.body().isNullOrEmpty()) {
                    candidateSchedule = responseById.body()!!
                        .filter { countLessonsInSchedule(it) > 0 }
                        .maxByOrNull { countLessonsInSchedule(it) }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }

            // 2. إذا لم يُعثر على جدول أو كان الجدول فارغاً، نفحص إذا كان المدخل هو كود الاقتران (Pairing Code)
            if (candidateSchedule == null) {
                try {
                    val schoolResp = api.getSchoolByCode(pairingCodeFilter = "eq.$cleanSchoolId")
                    val matchedSchool = schoolResp.body()?.firstOrNull()
                    if (matchedSchool != null && matchedSchool.id.isNotBlank()) {
                        val respByResolvedId = api.getSchoolSchedule(idFilter = "eq.${matchedSchool.id}")
                        if (respByResolvedId.isSuccessful && !respByResolvedId.body().isNullOrEmpty()) {
                            candidateSchedule = respByResolvedId.body()!!.firstOrNull { countLessonsInSchedule(it) > 0 }
                        }
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            // 3. البحث في رمز الطالب داخل config للمدارس
            if (candidateSchedule == null) {
                try {
                    val allSchoolsRes = api.getSchools()
                    val matched = allSchoolsRes.body()?.firstOrNull { s ->
                        s.id.equals(cleanSchoolId, ignoreCase = true) ||
                        s.pairingCode?.equals(cleanSchoolId, ignoreCase = true) == true ||
                        s.config?.let { cfg ->
                            codeMatches(cfg["student_pairing_code"], cleanSchoolId) ||
                            codeMatches(cfg["studentPairingCode"], cleanSchoolId) ||
                            codeMatches(cfg["student_code"], cleanSchoolId)
                        } == true
                    } ?: (if (allSchoolsRes.body()?.size == 1) allSchoolsRes.body()?.first() else null)

                    if (matched != null && matched.id.isNotBlank()) {
                        val respByResolvedId = api.getSchoolSchedule(idFilter = "eq.${matched.id}")
                        if (respByResolvedId.isSuccessful && !respByResolvedId.body().isNullOrEmpty()) {
                            candidateSchedule = respByResolvedId.body()!!.firstOrNull { countLessonsInSchedule(it) > 0 }
                        }
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            // منع تام لجلب أي جدول عام أو عشوائي لمدارس أخرى
            if (candidateSchedule == null) {
                return Result.failure(Exception("لم يتم العثور على جدول مرفوع لهذه المدرسة"))
            }

            if (candidateSchedule?.scheduleMap != null && countLessonsInSchedule(candidateSchedule) > 0) {
                val gson = com.school.system.data.network.SharedHttpClient.gson
                @Suppress("UNCHECKED_CAST")
                val actualMap = (candidateSchedule.scheduleMap["schedule_map"] as? Map<String, Any>) ?: candidateSchedule.scheduleMap
                val scheduleJson = gson.toJson(actualMap)
                val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                val diyalaPrefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
                val legacyPrefs = context.getSharedPreferences("com.example.theboss_preferences", Context.MODE_PRIVATE)

                val editor = prefs.edit().putString("synced_schedule", scheduleJson)
                val diyalaEditor = diyalaPrefs.edit().putString("synced_schedule", scheduleJson)
                val legacyEditor = legacyPrefs.edit().putString("synced_schedule", scheduleJson)

                val timingObj = actualMap["_timing"] as? Map<*, *>
                if (timingObj != null) {
                    timingObj["schoolStartHour"]?.toString()?.let {
                        editor.putString("school_start_hour", it)
                        diyalaEditor.putString("school_start_hour", it)
                        legacyEditor.putString("school_start_hour", it)
                    }
                    (timingObj["lessonDurationMinutes"] as? Number)?.toInt()?.let {
                        editor.putInt("lesson_duration_minutes", it)
                        diyalaEditor.putInt("lesson_duration_minutes", it)
                        legacyEditor.putInt("lesson_duration_minutes", it)
                    }
                    val customLessons = (timingObj["customLessonDurations"] as? List<*>)?.mapNotNull { (it as? Number)?.toInt() }
                    val customBreaks = (timingObj["customBreakDurations"] as? List<*>)?.mapNotNull { (it as? Number)?.toInt() }
                    if (!customLessons.isNullOrEmpty()) {
                        val customLessonsJson = gson.toJson(customLessons)
                        editor.putString("custom_lesson_durations", customLessonsJson)
                        diyalaEditor.putString("custom_lesson_durations", customLessonsJson)
                        legacyEditor.putString("custom_lesson_durations", customLessonsJson)
                    }
                    if (!customBreaks.isNullOrEmpty()) {
                        val customBreaksJson = gson.toJson(customBreaks)
                        editor.putString("custom_break_durations", customBreaksJson)
                        diyalaEditor.putString("custom_break_durations", customBreaksJson)
                        legacyEditor.putString("custom_break_durations", customBreaksJson)
                    }
                }
                editor.apply()
                diyalaEditor.apply()
                legacyEditor.apply()
                _syncedSchedule.value = scheduleJson
                try {
                    com.school.system.widget.WidgetScheduleHelper.updateAllWidgets(context)
                    com.school.system.widget.WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(context)
                } catch (_: Exception) {}
                return Result.success(true)
            }

            // إذا كان هناك جدول محفوظ محلياً مسبقاً في أي من التفضيلات، نعتبره نجاحاً محلياً
            val localBoss = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE).getString("synced_schedule", null)
            val localDiyala = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE).getString("synced_schedule", null)
            if (!localBoss.isNullOrBlank() && localBoss != "{}" || !localDiyala.isNullOrBlank() && localDiyala != "{}") {
                _syncedSchedule.value = (localBoss ?: localDiyala)!!
                return Result.success(true)
            }

            Result.failure(Exception("لم يتم العثور على جدول مرفوع للمدرسة"))
        } catch (e: Exception) {
            e.printStackTrace()
            // في حالة انقطاع النت ولكن يوجد جدول محلي
            val localBoss = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE).getString("synced_schedule", null)
            if (!localBoss.isNullOrBlank() && localBoss != "{}") {
                _syncedSchedule.value = localBoss
                return Result.success(true)
            }
            Result.failure(e)
        }
    }

    /**
     * مزامنة تعاميم الإدارة الموجهة للطلاب، مع إشعار المستخدم بالتعميم الجديد فوراً بصوت واهتزاز.
     */
    suspend fun syncDirectives(schoolId: String): Result<List<DirectiveDto>> {
        return try {
            val cleanSchoolId = schoolId.trim().ifEmpty { getSchoolId()?.trim() ?: "" }
            if (cleanSchoolId.isBlank() || !sessionManager.isSchoolConfigured()) {
                return Result.success(emptyList())
            }
            var directives: List<DirectiveDto> = emptyList()

            // محاولة جلب التعاميم الموجهة للطلبة أو العامة لمعرف المدرسة حصراً
            try {
                val response = api.getStudentDirectives(
                    schoolFilter = "eq.$cleanSchoolId",
                    roleFilter = null
                )
                if (response.isSuccessful && !response.body().isNullOrEmpty()) {
                    directives = response.body()!!.filter {
                        it.isActive && (it.targetRole.isNullOrBlank() || it.targetRole in listOf("all", "students", "student"))
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }

            if (directives.isNotEmpty()) {
                _directives.value = directives
                val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                val seen = prefs.getStringSet("seen_directive_ids", emptySet()).orEmpty().toMutableSet()

                directives.filter { it.id !in seen }.forEach { directive ->
                    val cleanMsg = directive.cleanTextForDisplay().ifBlank { "مرفق صورة رسمية (جدول / تحضير)" }
                    val notifMsg = if (directive.hasEmbeddedImage()) "$cleanMsg 📷" else cleanMsg
                    com.example.theboss.utils.NotificationHelper.showBroadcastNotification(
                        context = context,
                        title = directive.title,
                        message = notifMsg,
                        priority = "للطلبة"
                    )
                    seen += directive.id
                }
                prefs.edit().putStringSet("seen_directive_ids", seen).apply()
                return Result.success(directives)
            }

            Result.success(emptyList())
        } catch (e: Exception) {
            e.printStackTrace()
            Result.failure(e)
        }
    }

    /**
     * جلب ومزامنة الواجبات اليومية من المعلمين وتحديث الشارة العاجلة (Hot Badge) مخصصة فقط لصف وشعبة الطالب الفعالية
     */
    suspend fun syncDailyAssignments(schoolId: String) {
        try {
            val cleanSchoolId = schoolId.trim().ifEmpty { getSchoolId()?.trim() ?: "" }
            if (cleanSchoolId.isBlank() || !sessionManager.isSchoolConfigured()) {
                return
            }
            val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
            val studentGrade = prefs.getString("student_grade", "الأول المتوسط") ?: "الأول المتوسط"
            val studentSection = prefs.getString("student_section", "أ") ?: "أ"
            val stdSec = standardizeSectionName(studentSection)

            val response = api.getDailyAssignments(schoolFilter = "eq.$cleanSchoolId")
            if (response.isSuccessful) {
                val remoteAssignments = response.body() ?: emptyList()
                val existingAssignments = dao.getAllAssignments().firstOrNull() ?: emptyList()
                val completedIds = existingAssignments.filter { it.isCompleted }.map { it.id }.toSet()

                val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                val notifiedIds = prefs.getStringSet("notified_assignment_ids", emptySet()) ?: emptySet()
                val newNotifiedIds = notifiedIds.toMutableSet()

                // تصفية دقيقة جداً لحصر الواجبات فقط بصف وشعبة الطالب (مثلاً: الأول أ - 29 طالب)
                val filteredAssignments = remoteAssignments.filter { dto ->
                    val matchesGrade = isGradeMatch(dto.className, studentGrade) || dto.className.isBlank() || dto.className == "الكل"
                    val matchesSection = standardizeSectionName(dto.section) == stdSec || dto.section.isBlank() || dto.section == "الكل" || dto.section == "اللغة"
                    matchesGrade && matchesSection
                }

                val assignmentEntities = filteredAssignments.map { dto ->
                    val rawContent = "${dto.subjectName}_${dto.title}_${dto.className ?: ""}"
                    val stableId = dto.id?.takeIf { it.isNotBlank() } ?: "assign_${rawContent.hashCode()}"
                    val wasCompleted = stableId in completedIds

                    if (!wasCompleted && stableId !in notifiedIds && !dto.title.isNullOrBlank()) {
                        val notifId = (dto.subjectName + dto.title).hashCode()
                        com.example.theboss.utils.NotificationHelper.showUrgentHomeworkNotification(
                            context = context,
                            title = dto.title,
                            subject = dto.subjectName,
                            dueDate = dto.dueDate ?: "اليوم",
                            notificationId = notifId
                        )
                        newNotifiedIds.add(stableId)
                    }

                    AssignmentEntity(
                        id = stableId,
                        subjectId = dto.subjectName,
                        subjectName = dto.subjectName,
                        title = dto.title,
                        description = dto.description ?: "",
                        dueDateString = dto.dueDate ?: "اليوم",
                        isCompleted = wasCompleted,
                        isHot = !wasCompleted,
                        isPrivateTutoring = dto.isPrivateTutoring,
                        teacherName = dto.teacherId
                    )
                }

                prefs.edit().putStringSet("notified_assignment_ids", newNotifiedIds).apply()

                dao.clearAssignments()
                if (assignmentEntities.isNotEmpty()) {
                    dao.insertAssignments(assignmentEntities)
                }
                val activeSubjects = assignmentEntities.filter { !it.isCompleted }.map { it.subjectName }.toSet()
                prefs.edit().putString("active_homework_subjects", Gson().toJson(activeSubjects)).apply()
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    sealed class StudentMatchResult {
        data class Success(val recordNumber: String, val matchedFullName: String) : StudentMatchResult()
        data class Ambiguous(val candidateNames: List<String>) : StudentMatchResult()
        object NotFound : StudentMatchResult()
    }

    /**
     * الحصول على رقم قيد الطالب المرتبط باسمه الفعلي، أو معرّف الجهاز كخيار احتياطي
     */
    fun getStudentRecordNumber(): String {
        val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
        val rec = prefs.getString("student_record_number", null)
        if (!rec.isNullOrBlank()) return rec.trim()
        return sessionManager.getDeviceId()
    }

    fun getMatchedStudentName(): String? {
        val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
        return prefs.getString("matched_student_name", null)
    }

    private fun bindMatchedStudent(recordNumber: String, fullName: String) {
        val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
        prefs.edit()
            .putString("student_record_number", recordNumber.trim())
            .putString("matched_student_name", fullName.trim())
            .apply()
    }

    /**
     * تفعيل بطاقة الطالب مباشرةً بمسحة واحدة من باركود QR الشخصي الصادر عن المدرسة.
     */
    fun bindStudentFromPersonalQr(
        studentCode: String,
        studentName: String,
        recordNumber: String,
        grade: String,
        section: String
    ) {
        val cleanCode = studentCode.trim().uppercase()
        val cleanName = studentName.trim()
        val cleanRec = recordNumber.trim()
        val cleanGrade = grade.trim()
        val cleanSec = standardizeSectionName(section)
        val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
        val editor = prefs.edit()
        if (cleanCode.isNotBlank()) editor.putString("verified_student_code", cleanCode)
        if (cleanName.isNotBlank()) {
            editor.putString("student_name", cleanName)
            editor.putString("matched_student_name", cleanName)
        }
        if (cleanRec.isNotBlank()) editor.putString("student_record_number", cleanRec)
        if (cleanGrade.isNotBlank()) editor.putString("student_grade", cleanGrade)
        if (cleanSec.isNotBlank()) editor.putString("student_section", cleanSec)
        editor.apply()
        if (cleanCode.isNotBlank()) {
            _verifiedStudentCode.value = cleanCode
        }
    }

    /**
     * التحقق من كود الطالب الشخصي (مثل K7M-492) مقابل schools.config.student_access_codes
     * وربط هوية الطالب ورقم قيده تلقائياً لفتح بطاقة الدرجات والغيابات.
     */
    suspend fun verifyAndBindStudentPersonalCode(
        enteredCode: String,
        schoolId: String? = null
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            val normalizedInput = enteredCode.trim().uppercase().replace(" ", "").replace("-", "")
            if (normalizedInput.length < 4) {
                return@withContext Result.failure(Exception("يرجى إدخال كود الطالب الشخصي الصحيح (مثال: K7M-492)"))
            }
            val cleanSchoolId = schoolId?.trim()?.takeIf { it.isNotBlank() } ?: getSchoolId()?.trim().orEmpty()
            if (cleanSchoolId.isBlank() || cleanSchoolId == "independent_student") {
                return@withContext Result.failure(Exception("يرجى ربط التطبيق بالمدرسة أولاً"))
            }

            val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
            val gson = Gson()
            var codesMap: Map<String, Any>? = null

            // 1. Fetch fresh school config from Supabase
            try {
                val resp = api.getSchools(idFilter = "eq.$cleanSchoolId")
                val cfg = if (resp.isSuccessful) resp.body()?.firstOrNull()?.config else null
                if (cfg != null) {
                    val rawCodes = cfg["student_access_codes"]
                    if (rawCodes is Map<*, *>) {
                        @Suppress("UNCHECKED_CAST")
                        codesMap = rawCodes as? Map<String, Any>
                        prefs.edit().putString("cached_student_access_codes", gson.toJson(rawCodes)).apply()
                    }
                    val reqLock = cfg["require_student_personal_code"] as? Boolean
                    if (reqLock != null) {
                        prefs.edit().putBoolean("require_student_personal_code", reqLock).apply()
                        _requirePersonalCode.value = reqLock
                    }
                }
            } catch (_: Exception) {}

            // 2. Offline fallback to cached map
            if (codesMap == null) {
                val cachedRaw = prefs.getString("cached_student_access_codes", null)
                if (!cachedRaw.isNullOrBlank()) {
                    @Suppress("UNCHECKED_CAST")
                    codesMap = try {
                        gson.fromJson(cachedRaw, Map::class.java) as? Map<String, Any>
                    } catch (_: Exception) { null }
                }
            }

            if (codesMap.isNullOrEmpty()) {
                return@withContext Result.failure(Exception("لم تقم إدارة المدرسة بمزامنة أكواد الطلبة مع السحابة بعد."))
            }

            // 3. Match code ignoring dashes/case
            var matchedKey: String? = null
            var matchedEntry: Map<*, *>? = null
            for ((k, v) in codesMap) {
                val normKey = k.trim().uppercase().replace(" ", "").replace("-", "")
                if (normKey == normalizedInput && v is Map<*, *>) {
                    matchedKey = k.trim().uppercase()
                    matchedEntry = v
                    break
                }
            }

            if (matchedKey == null || matchedEntry == null) {
                return@withContext Result.failure(Exception("كود الطالب غير صحيح — تأكد من الرمز المطبوع على بطاقتك المدرسية."))
            }

            val rec = matchedEntry["rec"]?.toString()?.trim().orEmpty()
            val name = matchedEntry["name"]?.toString()?.trim().orEmpty()
            val grade = matchedEntry["grade"]?.toString()?.trim().orEmpty()
            val section = matchedEntry["section"]?.toString()?.trim().orEmpty()

            bindStudentFromPersonalQr(
                studentCode = matchedKey,
                studentName = name,
                recordNumber = rec,
                grade = grade,
                section = section
            )

            // Sync personal grades & attendance immediately after verification
            syncRollCallAndPublishSettings(cleanSchoolId)
            syncStudentGrades(cleanSchoolId, rec)
            syncAttendance(cleanSchoolId, rec)

            Result.success("تم تفعيل بطاقة الطالب: $name ($grade - $section) بنجاح ✓")
        } catch (e: Exception) {
            Result.failure(Exception(e.message ?: "تعذر التحقق من الكود الشخصي، تأكد من اتصال الإنترنت"))
        }
    }

    /**
     * المطابقة الذكية لاسم الطالب (بالاسم الثلاثي والرباعي وفك التشابه) مع سجل طلاب المدرسة
     */
    suspend fun matchAndBindStudentByName(
        schoolId: String,
        enteredName: String,
        grade: String,
        section: String
    ): StudentMatchResult = withContext(Dispatchers.IO) {
        try {
            val cleanSchoolId = schoolId.trim().ifEmpty { getSchoolId()?.trim() ?: "" }
            if (cleanSchoolId.isBlank() || cleanSchoolId == "independent_student" || !sessionManager.isSchoolConfigured()) {
                return@withContext StudentMatchResult.NotFound
            }

            val cleanEntered = normalizeArabic(enteredName).trim()
            if (cleanEntered.isBlank()) return@withContext StudentMatchResult.NotFound

            val enteredTokens = cleanEntered.split("\\s+".toRegex()).filter { it.isNotBlank() }
            val stdSec = standardizeSectionName(section)

            // 1. جلب قائمة طلاب المدرسة المسجلة من السحابة
            val response = api.getStudents(schoolFilter = "eq.$cleanSchoolId")
            if (!response.isSuccessful || response.body().isNullOrEmpty()) {
                return@withContext StudentMatchResult.NotFound
            }

            val allStudents = response.body()!!

            // تصفية الطلاب لنفس الصف والشعبة أولاً
            val classStudents = allStudents.filter { s ->
                isGradeMatch(s.currentGrade, grade) && standardizeSectionName(s.section) == stdSec
            }

            val candidatePool = if (classStudents.isNotEmpty()) classStudents else allStudents

            // 2. فحص التطابق الكامل
            val exactMatches = candidatePool.filter { s ->
                normalizeArabic(s.fullName) == cleanEntered
            }
            if (exactMatches.size == 1) {
                val matched = exactMatches.first()
                bindMatchedStudent(matched.recordNumber, matched.fullName)
                return@withContext StudentMatchResult.Success(matched.recordNumber, matched.fullName)
            }

            // 3. فحص تطابق الاسم الثلاثي (أول 3 كلمات من الاسم)
            val threeNameMatches = candidatePool.filter { s ->
                val sTokens = normalizeArabic(s.fullName).split("\\s+".toRegex()).filter { it.isNotBlank() }
                if (enteredTokens.size >= 3 && sTokens.size >= 3) {
                    sTokens.take(3) == enteredTokens.take(3)
                } else if (enteredTokens.size == 2 && sTokens.size >= 2) {
                    sTokens.take(2) == enteredTokens.take(2)
                } else {
                    normalizeArabic(s.fullName).contains(cleanEntered) || cleanEntered.contains(normalizeArabic(s.fullName))
                }
            }

            if (threeNameMatches.size == 1) {
                val matched = threeNameMatches.first()
                bindMatchedStudent(matched.recordNumber, matched.fullName)
                return@withContext StudentMatchResult.Success(matched.recordNumber, matched.fullName)
            } else if (threeNameMatches.size > 1) {
                // إذا كان هناك أكثر من طالب بنفس الاسم الثلاثي، نفحص إذا كان الطالب أدخل اسماً رابعاً أو لقباً
                if (enteredTokens.size > 3) {
                    val disambiguated = threeNameMatches.filter { s ->
                        val sNorm = normalizeArabic(s.fullName)
                        enteredTokens.drop(3).any { token -> sNorm.contains(token) }
                    }
                    if (disambiguated.size == 1) {
                        val matched = disambiguated.first()
                        bindMatchedStudent(matched.recordNumber, matched.fullName)
                        return@withContext StudentMatchResult.Success(matched.recordNumber, matched.fullName)
                    }
                }
                // تشابه أسماء ثلاثية في نفس الشعبة يتطلب التمييز
                return@withContext StudentMatchResult.Ambiguous(threeNameMatches.map { it.fullName })
            }

            // 4. مطابقة بالاحتواء الجزئي لكافة مقاطع الاسم
            val fuzzyMatches = candidatePool.filter { s ->
                val sNorm = normalizeArabic(s.fullName)
                enteredTokens.all { t -> sNorm.contains(t) }
            }
            if (fuzzyMatches.size == 1) {
                val matched = fuzzyMatches.first()
                bindMatchedStudent(matched.recordNumber, matched.fullName)
                return@withContext StudentMatchResult.Success(matched.recordNumber, matched.fullName)
            } else if (fuzzyMatches.size > 1) {
                return@withContext StudentMatchResult.Ambiguous(fuzzyMatches.map { it.fullName })
            }

            StudentMatchResult.NotFound
        } catch (e: Exception) {
            e.printStackTrace()
            StudentMatchResult.NotFound
        }
    }

    /**
     * مزامنة ختوم التفقّد اليومي + إعدادات نشر الدرجات من schools.config وحفظها محلياً للعمل بدون إنترنت
     */
    suspend fun syncRollCallAndPublishSettings(schoolId: String) = withContext(Dispatchers.IO) {
        try {
            val cleanSchoolId = schoolId.trim().ifEmpty { getSchoolId()?.trim() ?: "" }
            if (cleanSchoolId.isBlank() || cleanSchoolId == "independent_student" || !sessionManager.isSchoolConfigured()) {
                return@withContext
            }
            val resp = api.getSchools(idFilter = "eq.$cleanSchoolId")
            val schoolCfg = if (resp.isSuccessful) resp.body()?.firstOrNull()?.config else null
            if (schoolCfg != null) {
                val gson = Gson()
                val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                val editor = prefs.edit()
                val rollCalls = schoolCfg["daily_roll_calls"]
                if (rollCalls is Map<*, *>) {
                    editor.putString("cached_daily_roll_calls", gson.toJson(rollCalls))
                }
                val publishStages = schoolCfg["published_grade_stages"]
                if (publishStages is Map<*, *>) {
                    editor.putString("cached_published_grade_stages", gson.toJson(publishStages))
                } else {
                    editor.putString("cached_published_grade_stages", "{}")
                }
                val requireLock = schoolCfg["require_student_personal_code"] as? Boolean ?: false
                editor.putBoolean("require_student_personal_code", requireLock)
                _requirePersonalCode.value = requireLock
                val studentCodes = schoolCfg["student_access_codes"]
                if (studentCodes is Map<*, *>) {
                    editor.putString("cached_student_access_codes", gson.toJson(studentCodes))
                }
                editor.apply()
            }
            refreshTodayAttendanceSnapshot()
        } catch (e: Exception) {
            e.printStackTrace()
            refreshTodayAttendanceSnapshot()
        }
    }

    private suspend fun ensureStudentRecordBound(cleanSchoolId: String, explicitRecord: String?): String {
        val direct = explicitRecord?.trim().orEmpty()
        val deviceId = sessionManager.getDeviceId()
        if (direct.isNotBlank() && direct != deviceId) return direct

        val saved = getStudentRecordNumber()
        if (saved.isNotBlank() && saved != deviceId) return saved

        val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
        val name = (prefs.getString("matched_student_name", null) ?: prefs.getString("student_name", "") ?: "").trim()
        val grade = prefs.getString("student_grade", "الأول المتوسط") ?: "الأول المتوسط"
        val section = prefs.getString("student_section", "أ") ?: "أ"
        if (name.isNotBlank()) {
            val match = matchAndBindStudentByName(cleanSchoolId, name, grade, section)
            if (match is StudentMatchResult.Success) {
                return match.recordNumber
            }
        }
        return saved
    }

    /**
     * سحب درجات الطالب من السحابة وتصفيتها بصرامة حسب الأشهر/المراحل التي فعّل الأستاذ نشرها فقط،
     * والاحتفاظ بها دائماً محلياً (Offline-First) في بطاقة الدرجات الشاملة وقاعدة بيانات Room.
     */
    suspend fun syncStudentGrades(schoolId: String, studentRecordNumber: String? = null) =
        withContext(Dispatchers.IO) {
            try {
                val cleanSchoolId = schoolId.trim().ifEmpty { getSchoolId()?.trim() ?: "" }
                if (cleanSchoolId.isBlank() || cleanSchoolId == "independent_student" || !sessionManager.isSchoolConfigured()) {
                    return@withContext
                }
                val cleanRecord = ensureStudentRecordBound(cleanSchoolId, studentRecordNumber)
                if (cleanRecord.isBlank() || cleanRecord == sessionManager.getDeviceId()) {
                    return@withContext
                }

                val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                val gson = Gson()
                val studentGrade = prefs.getString("student_grade", "الأول المتوسط") ?: "الأول المتوسط"
                val studentSection = standardizeSectionName(prefs.getString("student_section", "أ"))

                // قراءة إعدادات نشر المراحل المخزّنة محلياً (تم تحديثها من syncRollCallAndPublishSettings)
                val publishRaw = prefs.getString("cached_published_grade_stages", "{}") ?: "{}"
                @Suppress("UNCHECKED_CAST")
                val publishMap = try {
                    (gson.fromJson(publishRaw, Map::class.java) as? Map<String, Any>) ?: emptyMap()
                } catch (_: Exception) { emptyMap() }

                val resp = api.getStudentGrades(
                    schoolFilter = "eq.$cleanSchoolId",
                    recordFilter = "eq.$cleanRecord"
                )
                if (!resp.isSuccessful) return@withContext
                val remoteGrades = resp.body() ?: emptyList()

                fun extractInt(marks: Map<String, Any>, vararg keys: String): Int? {
                    for (k in keys) {
                        val v = marks[k] ?: continue
                        val num = when (v) {
                            is Number -> v.toDouble()
                            is String -> v.trim().toDoubleOrNull()
                            else -> null
                        }
                        if (num != null && num > 0.0) return kotlin.math.round(num).toInt()
                    }
                    return null
                }

                fun publishedStagesFor(gradeStr: String, secStr: String, subjStr: String): Set<String> {
                    val normTarget = normalizeArabic("${gradeStr}|${standardizeSectionName(secStr)}|${standardizeSubjectName(subjStr)}")
                    for ((k, v) in publishMap) {
                        val parts = k.split("|")
                        val normKey = if (parts.size >= 3) {
                            normalizeArabic("${parts[0]}|${standardizeSectionName(parts[1])}|${standardizeSubjectName(parts[2])}")
                        } else {
                            normalizeArabic(k)
                        }
                        if (normKey == normTarget || (parts.size >= 3 && isGradeMatch(parts[0], gradeStr) && standardizeSectionName(parts[1]) == standardizeSectionName(secStr) && normalizeArabic(standardizeSubjectName(parts[2])) == normalizeArabic(standardizeSubjectName(subjStr)))) {
                            val list = (v as? List<*>)?.mapNotNull { it?.toString()?.trim()?.takeIf { s -> s.isNotEmpty() } }
                            return list?.toSet() ?: emptySet()
                        }
                    }
                    return emptySet()
                }

                // قراءة البطاقة التراكمية المحفوظة سابقاً على الهاتف لضمان عدم محو أي شهر سابق نُشر من قبل
                val previousRowsByNorm = loadCachedReportCard()
                    .associateBy { normalizeArabic(it.subject) }
                val mergedRowsByNorm = LinkedHashMap<String, StudentReportCardRow>()
                previousRowsByNorm.forEach { (k, v) -> mergedRowsByNorm[k] = v }

                val roomGrades = mutableListOf<com.example.theboss.data.local.GradeEntity>()
                val nowMs = System.currentTimeMillis()

                for (dto in remoteGrades) {
                    val subjName = standardizeSubjectName(dto.subject)
                    val normSubj = normalizeArabic(subjName)
                    val prevRow = previousRowsByNorm[normSubj]
                    val gName = dto.grade?.takeIf { it.isNotBlank() } ?: studentGrade
                    val sName = dto.section?.takeIf { it.isNotBlank() } ?: studentSection
                    val allowedStages = publishedStagesFor(gName, sName, subjName)
                    val marks = dto.marks ?: emptyMap()

                    // دمج تراكمي: أي درجة جديدة منشورة تُحدَّث، وأي شهر سابق محفوظ لا يُمحى أبداً
                    val m1 = (if ("m1" in allowedStages) extractInt(marks, "m1MonthAvg", "m1_month_avg") else null) ?: prevRow?.m1
                    val m2 = (if ("m2" in allowedStages) extractInt(marks, "m2MonthAvg", "m2_month_avg") else null) ?: prevRow?.m2
                    val m1_3 = (if ("m1_3" in allowedStages) extractInt(marks, "m1Month3Avg", "m1Month3", "m1_month3_avg") else null) ?: prevRow?.m1_3
                    val term1 = (if ("term1" in allowedStages) extractInt(marks, "term1Avg", "term1_avg") else null) ?: prevRow?.term1
                    val midterm = (if ("midterm" in allowedStages) extractInt(marks, "midtermFinalGrade", "midtermTotal", "midtermScore") else null) ?: prevRow?.midterm
                    val m3 = (if ("m3" in allowedStages) extractInt(marks, "m3MonthAvg", "m3_month_avg") else null) ?: prevRow?.m3
                    val m4 = (if ("m4" in allowedStages) extractInt(marks, "m4MonthAvg", "m4_month_avg") else null) ?: prevRow?.m4
                    val m2_3 = (if ("m2_3" in allowedStages) extractInt(marks, "m2Month3Avg", "m2Month3", "m2_month3_avg") else null) ?: prevRow?.m2_3
                    val term2 = (if ("term2" in allowedStages) extractInt(marks, "term2Avg", "term2_avg") else null) ?: prevRow?.term2
                    val annual = (if ("annual" in allowedStages) extractInt(marks, "annualAverage", "annual_average") else null) ?: prevRow?.annual
                    val finalG = (if ("final" in allowedStages) extractInt(marks, "finalGrade", "final_grade") else null) ?: prevRow?.finalGrade

                    val mergedPublished = LinkedHashSet<String>()
                    prevRow?.publishedStages?.let { mergedPublished.addAll(it) }
                    mergedPublished.addAll(allowedStages)
                    if (m1 != null) mergedPublished.add("m1")
                    if (m2 != null) mergedPublished.add("m2")
                    if (m1_3 != null) mergedPublished.add("m1_3")
                    if (term1 != null) mergedPublished.add("term1")
                    if (midterm != null) mergedPublished.add("midterm")
                    if (m3 != null) mergedPublished.add("m3")
                    if (m4 != null) mergedPublished.add("m4")
                    if (m2_3 != null) mergedPublished.add("m2_3")
                    if (term2 != null) mergedPublished.add("term2")
                    if (annual != null) mergedPublished.add("annual")
                    if (finalG != null) mergedPublished.add("final")

                    mergedRowsByNorm[normSubj] = StudentReportCardRow(
                        subject = subjName,
                        m1 = m1,
                        m2 = m2,
                        m1_3 = m1_3,
                        term1 = term1,
                        midterm = midterm,
                        m3 = m3,
                        m4 = m4,
                        m2_3 = m2_3,
                        term2 = term2,
                        annual = annual,
                        finalGrade = finalG,
                        publishedStages = mergedPublished.toList()
                    )
                }

                // حفظ البطاقة التراكمية بشكل دائم محلياً للمراجعة في أي وقت بدون إنترنت (دون محو الأشهر السابقة)
                val sortedRows = mergedRowsByNorm.values.sortedBy { it.subject }
                prefs.edit().putString("cached_student_report_card_json", gson.toJson(sortedRows)).apply()
                _reportCardRows.value = sortedRows

                sortedRows.forEach { r ->
                    val stageEntries = listOf(
                        "الشهر الأول (ف1)" to r.m1,
                        "الشهر الثاني (ف1)" to r.m2,
                        "الشهر الثالث (ف1)" to r.m1_3,
                        "معدل الفصل الأول" to r.term1,
                        "نصف السنة" to r.midterm,
                        "الشهر الأول (ف2)" to r.m3,
                        "الشهر الثاني (ف2)" to r.m4,
                        "الشهر الثالث (ف2)" to r.m2_3,
                        "معدل الفصل الثاني" to r.term2,
                        "السعي السنوي" to r.annual,
                        "الدرجة النهائية" to r.finalGrade
                    )
                    for ((label, score) in stageEntries) {
                        if (score != null) {
                            roomGrades.add(
                                com.example.theboss.data.local.GradeEntity(
                                    subjectId = r.subject,
                                    type = label,
                                    score = score.toDouble(),
                                    maxScore = 100.0,
                                    date = nowMs
                                )
                            )
                        }
                    }
                }

                dao.clearGrades()
                if (roomGrades.isNotEmpty()) {
                    dao.insertGrades(roomGrades)
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }

    fun refreshTodayAttendanceSnapshot() {
        _todayAttendance.value = computeTodayAttendanceSnapshot()
    }

    /**
     * حساب حالة دوام الطالب اللحظية (العلامة العامة + علامة الدرس الحالي + اعتماد نهاية الدوام)
     * بالاعتماد على ختم تفقّد الشعبة الخفيف + جدول المدرسة + سجل الغيابات (دون حفظ سجلات حضور).
     */
    fun computeTodayAttendanceSnapshot(localAbsenceDates: Set<String> = emptySet()): TodayAttendanceSnapshot {
        val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
        val gson = Gson()
        val today = java.time.LocalDate.now()
        val todayStr = today.toString()
        val dayOfWeek = today.dayOfWeek

        val arabicDayName = when (dayOfWeek) {
            java.time.DayOfWeek.SUNDAY -> "الأحد"
            java.time.DayOfWeek.MONDAY -> "الإثنين"
            java.time.DayOfWeek.TUESDAY -> "الثلاثاء"
            java.time.DayOfWeek.WEDNESDAY -> "الأربعاء"
            java.time.DayOfWeek.THURSDAY -> "الخميس"
            else -> ""
        }

        if (arabicDayName.isEmpty()) {
            return TodayAttendanceSnapshot(
                dateString = todayStr,
                generalState = "weekend",
                generalLabel = "عطلة نهاية الأسبوع",
                generalDetail = "لا يوجد دوام رسمي اليوم • يمكنك مراجعة سجل الغيابات والدرجات في أي وقت"
            )
        }

        val studentGrade = prefs.getString("student_grade", "الأول المتوسط") ?: "الأول المتوسط"
        val studentSection = standardizeSectionName(prefs.getString("student_section", "أ"))
        val cleanRecord = getStudentRecordNumber()

        // 1. استخراج دروس الطالب اليوم + التوقيت من الجدول المتزامن
        val scheduleSubjectsByPeriod = mutableMapOf<Int, Pair<String, String>>() // period -> (subject, teacher)
        val rawSched = prefs.getString("synced_schedule", "{}") ?: "{}"
        var startHourStr = prefs.getString("school_start_hour", "08:00") ?: "08:00"
        var lessonDur = prefs.getInt("lesson_duration_minutes", 40)
        var breakDur = prefs.getInt("break_duration_minutes", 10)
        var customLessons = listOf<Int>()
        var customBreaks = listOf<Int>()

        try {
            @Suppress("UNCHECKED_CAST")
            val rootMap = gson.fromJson(rawSched, Map::class.java) as? Map<String, Any>
            @Suppress("UNCHECKED_CAST")
            val actualMap = (rootMap?.get("schedule_map") as? Map<String, Any>) ?: rootMap
            if (actualMap != null) {
                val timingObj = actualMap["_timing"] as? Map<*, *>
                if (timingObj != null) {
                    timingObj["schoolStartHour"]?.toString()?.takeIf { it.contains(":") }?.let { startHourStr = it }
                    (timingObj["lessonDurationMinutes"] as? Number)?.toInt()?.let { lessonDur = it }
                    (timingObj["breakDurationMinutes"] as? Number)?.toInt()?.let { breakDur = it }
                    customLessons = (timingObj["customLessonDurations"] as? List<*>)?.mapNotNull { (it as? Number)?.toInt() } ?: emptyList()
                    customBreaks = (timingObj["customBreakDurations"] as? List<*>)?.mapNotNull { (it as? Number)?.toInt() } ?: emptyList()
                }
                val normTargetDay = normalizeArabic(arabicDayName)
                val dayRows = (actualMap[arabicDayName]
                    ?: actualMap.entries.firstOrNull { normalizeArabic(it.key) == normTargetDay }?.value) as? List<*>
                dayRows?.forEach { rObj ->
                    val row = rObj as? Map<*, *> ?: return@forEach
                    val g = row["grade"]?.toString()?.trim().orEmpty()
                    val s = row["section"]?.toString()?.trim().orEmpty()
                    if (isGradeMatch(g, studentGrade) && standardizeSectionName(s) == studentSection) {
                        val lessonsMap = row["lessons"] as? Map<*, *>
                        for (p in 1..6) {
                            val lObj = (lessonsMap?.get("lesson$p") ?: lessonsMap?.get(p.toString())) as? Map<*, *>
                            val isOff = lObj?.get("isOff") == true || lObj?.get("isOff")?.toString().equals("true", true)
                            val subj = lObj?.get("subject")?.toString()?.trim().orEmpty()
                            val teach = lObj?.get("teacherName")?.toString()?.trim().orEmpty()
                            if (!isOff && subj.isNotBlank() && !subj.contains("شاغر")) {
                                scheduleSubjectsByPeriod[p] = subj to teach
                            }
                        }
                    }
                }
            }
        } catch (_: Exception) {}

        // حساب الحصة الجارية حالياً ووقت نهاية الدوام
        val nowTime = java.time.LocalTime.now()
        val nowMins = nowTime.hour * 60 + nowTime.minute
        val startParts = startHourStr.split(":")
        var cursorMins = (startParts.getOrNull(0)?.toIntOrNull() ?: 8) * 60 + (startParts.getOrNull(1)?.toIntOrNull() ?: 0)
        var currentLessonNum: Int? = null
        var schoolEndMins = cursorMins
        val maxPeriodCount = (scheduleSubjectsByPeriod.keys.maxOrNull() ?: 6).coerceIn(1, 6)

        for (p in 1..maxPeriodCount) {
            val dur = customLessons.getOrNull(p - 1)?.takeIf { it > 0 } ?: lessonDur
            val startP = cursorMins
            val endP = startP + dur
            if (nowMins in startP until endP) {
                currentLessonNum = p
            }
            schoolEndMins = endP
            val brk = customBreaks.getOrNull(p - 1) ?: breakDur
            cursorMins = endP + brk
        }
        val isAfterSchoolEnd = nowMins >= schoolEndMins

        // 2. قراءة ختم تفقّد الشعبة اليومي من الكاش المحلي
        val rollRaw = prefs.getString("cached_daily_roll_calls", "{}") ?: "{}"
        var generalObj: Map<*, *>? = null
        var periodsObj: Map<*, *> = emptyMap<Any, Any>()
        var explicitFinalized = false

        try {
            @Suppress("UNCHECKED_CAST")
            val allDays = gson.fromJson(rollRaw, Map::class.java) as? Map<String, Any>
            val daySections = allDays?.get(todayStr) as? Map<*, *>
            val matchedSec = daySections?.entries?.firstOrNull { (k, _) ->
                val parts = k?.toString()?.split("|") ?: emptyList()
                parts.size >= 2 && isGradeMatch(parts[0], studentGrade) && standardizeSectionName(parts[1]) == studentSection
            }?.value as? Map<*, *>

            if (matchedSec != null) {
                generalObj = matchedSec["general"] as? Map<*, *>
                periodsObj = (matchedSec["periods"] as? Map<*, *>) ?: emptyMap<Any, Any>()
                explicitFinalized = matchedSec["finalized"] == true || matchedSec["finalized"]?.toString().equals("true", true)
            }
        } catch (_: Exception) {}

        fun listContainsRecord(rawList: Any?): Boolean {
            if (cleanRecord.isBlank()) return false
            val items = rawList as? List<*> ?: return false
            return items.any { it?.toString()?.trim() == cleanRecord }
        }

        val absentInGeneral = listContainsRecord(generalObj?.get("absent_records")) || (todayStr in localAbsenceDates)
        var absentInAnyPeriod = false
        var hasAnyRollCallToday = generalObj != null

        val periodStatuses = (1..6).map { p ->
            val pRoll = periodsObj[p.toString()] as? Map<*, *>
            val schedInfo = scheduleSubjectsByPeriod[p]
            val subj = pRoll?.get("subject")?.toString()?.takeIf { it.isNotBlank() } ?: schedInfo?.first.orEmpty()
            val teach = pRoll?.get("teacher")?.toString()?.takeIf { it.isNotBlank() } ?: schedInfo?.second.orEmpty()
            val timeStr = pRoll?.get("time")?.toString().orEmpty()

            val state = when {
                pRoll != null -> {
                    hasAnyRollCallToday = true
                    if (listContainsRecord(pRoll["absent_records"])) {
                        absentInAnyPeriod = true
                        "absent"
                    } else {
                        "present"
                    }
                }
                currentLessonNum == p && schedInfo != null -> "pending"
                else -> "none"
            }
            TodayPeriodStatus(
                periodNumber = p,
                subject = subj,
                teacher = teach,
                time = timeStr,
                state = state
            )
        }

        val isAbsentToday = absentInGeneral || absentInAnyPeriod
        val isFinalized = explicitFinalized || (hasAnyRollCallToday && isAfterSchoolEnd)

        val (generalState, generalLabel, generalDetail) = when {
            isAbsentToday -> {
                val absentPeriodsLabels = periodStatuses.filter { it.state == "absent" }
                    .map { "الدرس ${it.periodNumber}" + if (it.subject.isNotBlank()) " (${it.subject})" else "" }
                val detail = if (absentPeriodsLabels.isNotEmpty()) {
                    "تم تسجيل غياب الطالب اليوم في: ${absentPeriodsLabels.joinToString("، ")} • محفوظ في سجل الغيابات"
                } else {
                    "تم تسجيل غياب الطالب في الدوام العام اليوم ($todayStr) • محفوظ في سجل الغيابات"
                }
                Triple("absent", "غائب عن الدوام اليوم ⚠️", detail)
            }
            isFinalized && hasAnyRollCallToday -> {
                Triple(
                    "finalized_present",
                    "تم اعتماد حضور اليوم بالكامل ✓",
                    "انتهى دوام اليوم وحضر الطالب بانتظام دون أي غياب (لا يُضاف شيء لسجل الغيابات)"
                )
            }
            hasAnyRollCallToday -> {
                val timeRef = generalObj?.get("time")?.toString()?.takeIf { it.isNotBlank() }
                    ?: periodStatuses.lastOrNull { it.time.isNotBlank() }?.time.orEmpty()
                val detail = if (timeRef.isNotBlank()) {
                    "الطالب متواجد في المدرسة • آخر تفقّد الساعة $timeRef"
                } else {
                    "الطالب متواجد في المدرسة اليوم وفق تفقّد الشعبة"
                }
                Triple("present", "حاضر في الدوام اليوم ✓", detail)
            }
            else -> {
                Triple(
                    "waiting",
                    "بانتظار تسجيل دوام اليوم",
                    "لم يتم تثبيت تفقّد الشعبة بعد لهذا اليوم ($arabicDayName)"
                )
            }
        }

        val currentStatusObj = currentLessonNum?.let { num -> periodStatuses.firstOrNull { it.periodNumber == num } }
        val currentLessonSubj = currentStatusObj?.subject?.takeIf { it.isNotBlank() }
            ?: currentLessonNum?.let { scheduleSubjectsByPeriod[it]?.first }
        val (curState, curDetail) = when {
            currentLessonNum == null -> {
                if (isAfterSchoolEnd) "none" to "انتهت حصص الدوام الرسمي لهذا اليوم"
                else "none" to "خارج أوقات الحصص الدراسية حالياً"
            }
            currentStatusObj?.state == "absent" -> {
                "absent" to "غائب في الدرس $currentLessonNum (${currentLessonSubj ?: "الحصة الحالية"})"
            }
            currentStatusObj?.state == "present" -> {
                "present" to "حاضر في الدرس $currentLessonNum (${currentLessonSubj ?: "الحصة الحالية"}) • تفقّد ${currentStatusObj.time}"
            }
            else -> {
                "pending" to "الدرس $currentLessonNum جارٍ الآن (${currentLessonSubj ?: "حصة دراسية"}) • بانتظار تفقّد الأستاذ"
            }
        }

        return TodayAttendanceSnapshot(
            dateString = todayStr,
            generalState = generalState,
            generalLabel = generalLabel,
            generalDetail = generalDetail,
            currentLessonNumber = currentLessonNum,
            currentLessonSubject = currentLessonSubj,
            currentLessonState = curState,
            currentLessonDetail = curDetail,
            periodStatuses = periodStatuses,
            isFinalized = isFinalized
        )
    }

    /**
     * مزامنة سجل الغيابات الحقيقي للطالب (يحفظ الغياب فقط وليس الحضور) وإشعار ولي الأمر الفوري
     */
    suspend fun syncAttendance(schoolId: String, studentRecordNumber: String? = null) {
        try {
            val cleanSchoolId = schoolId.trim().ifEmpty { getSchoolId()?.trim() ?: "" }
            if (cleanSchoolId.isBlank() || cleanSchoolId == "independent_student") {
                return
            }
            val cleanRecord = ensureStudentRecordBound(cleanSchoolId, studentRecordNumber)
            if (cleanRecord.isBlank() || cleanRecord == sessionManager.getDeviceId()) {
                refreshTodayAttendanceSnapshot()
                return
            }

            val response = api.getAttendance(schoolFilter = "eq.$cleanSchoolId", recordFilter = "eq.$cleanRecord")
            if (response.isSuccessful) {
                val remoteAttendance = response.body() ?: emptyList()
                val existingLocal = dao.getAllAttendance().firstOrNull() ?: emptyList()
                val currentCount = existingLocal.size

                // حفظ حالات الغياب فقط (لا يُحفظ الحضور في السجل الدائم)
                val absentDtos = remoteAttendance.filter { dto ->
                    dto.status.equals("absent", ignoreCase = true) || dto.status == "غياب"
                }

                val entities = mutableListOf<com.example.theboss.data.local.AttendanceEntity>()
                val seenKeys = mutableSetOf<String>()

                absentDtos.forEach { dto ->
                    val dStr = dto.resolvedDate()
                    if (dStr.isNotBlank()) {
                        val pNum = dto.periodNumber ?: 0
                        val subj = dto.subject?.trim().orEmpty().ifBlank { "الدوام اليومي" }
                        val key = "$dStr|$pNum|$subj"
                        if (seenKeys.add(key)) {
                            entities.add(
                                com.example.theboss.data.local.AttendanceEntity(
                                    dateString = dStr,
                                    status = "غياب",
                                    periodNumber = pNum,
                                    subject = subj,
                                    note = "غياب مسجّل ومعتمد من المدرسة"
                                )
                            )
                        }
                    }
                }

                // دمج غيابات الحصص اليوم من ختم التفقّد الخفيف إن لم تُدرج بعد
                val snap = computeTodayAttendanceSnapshot(entities.map { it.dateString }.toSet())
                snap.periodStatuses.filter { it.state == "absent" }.forEach { ps ->
                    val subj = ps.subject.ifBlank { "الدرس ${ps.periodNumber}" }
                    val key = "${snap.dateString}|${ps.periodNumber}|$subj"
                    if (seenKeys.add(key)) {
                        entities.add(
                            com.example.theboss.data.local.AttendanceEntity(
                                dateString = snap.dateString,
                                status = "غياب",
                                periodNumber = ps.periodNumber,
                                subject = subj,
                                note = "غياب حصة اليوم (${ps.time})"
                            )
                        )
                    }
                }

                if (entities.size > currentCount) {
                    val latest = entities.firstOrNull()
                    if (latest != null) {
                        com.example.theboss.utils.NotificationHelper.showAbsenceNotification(
                            context = context,
                            date = latest.dateString,
                            periodNumber = latest.periodNumber.coerceAtLeast(1),
                            subject = latest.subject
                        )
                    }
                }

                // تحديث سجل الغيابات المحلي الدائم في الهاتف (يعكس الغيابات الحقيقية فقط ويحذف أي غياب تراجع عنه الأستاذ)
                dao.clearAttendance()
                if (entities.isNotEmpty()) {
                    dao.insertAttendance(entities)
                }

                // جلب العداد التراكمي الكلي للغيابات من جدول students (رقم واحد خفيف لا يأخذ مساحة)
                var cloudCumulativeCount = 0
                try {
                    val stResp = api.getStudentByRecord(
                        schoolFilter = "eq.$cleanSchoolId",
                        recordFilter = "eq.$cleanRecord"
                    )
                    if (stResp.isSuccessful) {
                        cloudCumulativeCount = stResp.body()?.firstOrNull()?.absencesCount ?: 0
                    }
                } catch (_: Exception) {}

                val distinctLocalDays = entities.map { it.dateString }.distinct().count { it.isNotBlank() }
                val finalCumulative = maxOf(cloudCumulativeCount, distinctLocalDays)
                context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                    .edit()
                    .putInt("cumulative_total_absences", finalCumulative)
                    .apply()
                _totalCumulativeAbsences.value = finalCumulative

                _todayAttendance.value = computeTodayAttendanceSnapshot(entities.map { it.dateString }.toSet())
            } else {
                val localDates = (dao.getAllAttendance().firstOrNull() ?: emptyList()).map { it.dateString }.toSet()
                val cachedTotal = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                    .getInt("cumulative_total_absences", 0)
                _totalCumulativeAbsences.value = maxOf(cachedTotal, localDates.count { it.isNotBlank() })
                _todayAttendance.value = computeTodayAttendanceSnapshot(localDates)
            }
        } catch (e: Exception) {
            e.printStackTrace()
            try {
                val localDates = (dao.getAllAttendance().firstOrNull() ?: emptyList()).map { it.dateString }.toSet()
                _todayAttendance.value = computeTodayAttendanceSnapshot(localDates)
            } catch (_: Exception) {}
        }
    }

    /**
     * تم إيقاف المحادثات والرسائل المباشرة نهائياً للحفاظ على خصوصية ووقت الأستاذ
     */
    suspend fun sendDirectMessage(
        teacherId: String,
        subjectName: String,
        messageText: String
    ): Result<Boolean> {
        // ميزة متوقفة عمداً
        return Result.failure(Exception("تم إيقاف المراسلات المباشرة حفاظاً على خصوصية ووقت الكادر التدريسي"))
    }

    suspend fun syncDirectMessages(): Result<Boolean> {
        // ميزة متوقفة عمداً
        return Result.success(true)
    }

    fun getSchoolId(): String? {
        val sId = sessionManager.getSchoolId()
        if (!sId.isNullOrBlank()) return sId
        return null
    }

    fun getSchoolName(): String? {
        val sName = sessionManager.getSchoolName()
        if (!sName.isNullOrBlank()) return sName
        return null
    }

    fun isSchoolConfigured(): Boolean = sessionManager.isSchoolConfigured()

    fun getDeviceId() = sessionManager.getDeviceId()
}
