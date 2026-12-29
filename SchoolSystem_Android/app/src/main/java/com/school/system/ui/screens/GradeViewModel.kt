package com.school.system.ui.screens

import android.graphics.Bitmap
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.school.system.data.SupabaseDailyAssignmentDto
import com.school.system.data.SyncRepository
import com.school.system.data.SyncManager
import com.school.system.data.dao.StudentDao
import com.school.system.data.dao.ColumnSettingDao
import com.school.system.data.dao.DailyColumnDao
import com.school.system.data.dao.AbsenceDao
import com.school.system.data.dao.ConfigDao
import com.school.system.data.model.Student
import com.school.system.data.model.StudentMarks
import com.school.system.data.model.DailyColumnSetting
import com.school.system.data.model.AbsenceRecord
import com.school.system.data.model.latestRecordedScore
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.SharingStarted
import com.school.system.data.local.SecureKeyStorage
import com.school.system.data.model.SchoolConfig
import com.school.system.data.network.GeminiAssistantService
import com.school.system.data.repository.GradesRepository
import com.school.system.data.repository.SecureUploadResult
import com.school.system.data.GradeRestoreResult
import com.school.system.utils.ImageTextExtractor
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import javax.inject.Inject
import kotlin.math.round

@HiltViewModel
class GradeViewModel @Inject constructor(
    private val studentDao: StudentDao,
    private val columnSettingDao: ColumnSettingDao,
    private val dailyColumnDao: DailyColumnDao,
    private val absenceDao: AbsenceDao,
    val configDao: ConfigDao,
    private val syncManager: SyncManager,
    private val secureKeyStorage: SecureKeyStorage,
    private val gradesRepository: GradesRepository,
    private val syncRepository: SyncRepository,
    private val geminiService: GeminiAssistantService,
    @dagger.hilt.android.qualifiers.ApplicationContext private val context: android.content.Context
) : ViewModel() {

    var currentGrade: String = ""
        private set
    var currentSection: String = ""
        private set
    var currentSubject: String = ""
        private set

    private var autoUploadJob: Job? = null
    private var loadStudentsJob: Job? = null
    private var loadAbsencesJob: Job? = null
    private val _isAutoUploading = MutableStateFlow(false)
    val isAutoUploading: StateFlow<Boolean> = _isAutoUploading

    private val _autoUploadStatus = MutableStateFlow<String?>(null)
    val autoUploadStatus: StateFlow<String?> = _autoUploadStatus

    val config = configDao.getConfig().stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    private val _students = MutableStateFlow<List<Student>>(emptyList())
    val students: StateFlow<List<Student>> = _students

    private val _absences = MutableStateFlow<List<AbsenceRecord>>(emptyList())
    val absences: StateFlow<List<AbsenceRecord>> = _absences

    // أقفال رصد وتعديل الدرجات حسب الفترات والأشهر الدراسية
    private val _gradeLocks = MutableStateFlow<Map<String, Boolean>>(emptyMap())
    val gradeLocks: StateFlow<Map<String, Boolean>> = _gradeLocks

    // المراحل/الأشهر المنشورة لطلاب هذه الشعبة والمادة (مخفية افتراضياً حتى يفعّلها الأستاذ)
    private val _publishedStages = MutableStateFlow<Set<String>>(emptySet())
    val publishedStages: StateFlow<Set<String>> = _publishedStages

    fun loadPublishedStages(grade: String, section: String, subject: String) {
        viewModelScope.launch {
            _publishedStages.value = syncRepository.fetchPublishedGradeStages(grade, section, subject)
        }
    }

    fun savePublishedStages(
        grade: String,
        section: String,
        subject: String,
        stages: Set<String>,
        onResult: (Boolean, String) -> Unit
    ) {
        viewModelScope.launch {
            val res = syncRepository.savePublishedGradeStages(grade, section, subject, stages)
            if (res.isSuccess) {
                _publishedStages.value = stages
                onResult(true, res.getOrNull() ?: "تم تحديث إعدادات النشر ✓")
            } else {
                onResult(false, res.exceptionOrNull()?.message ?: "تعذر حفظ إعدادات النشر")
            }
        }
    }

    fun confirmSectionRollCall(
        grade: String,
        section: String,
        subject: String,
        dateString: String,
        periodNumber: Int,
        isGeneral: Boolean,
        finalized: Boolean = false,
        onResult: (Boolean, String) -> Unit
    ) {
        viewModelScope.launch {
            val currentStudents = _students.value
            val absentIds = _absences.value
                .filter { it.dateString == dateString }
                .map { it.studentId }
                .toSet()

            val allRecs = currentStudents.map { it.recordNumber.trim() }.filter { it.isNotBlank() }
            val absentRecs = currentStudents
                .filter { it.id in absentIds }
                .map { it.recordNumber.trim() }
                .filter { it.isNotBlank() }

            val distinctDaysByStudentId = _absences.value
                .groupBy { it.studentId }
                .mapValues { (_, list) -> list.map { it.dateString }.distinct().size }

            val cumulativeMap = LinkedHashMap<String, Int>()
            currentStudents.forEach { std ->
                val rec = std.recordNumber.trim()
                if (rec.isNotBlank()) {
                    val activeDays = distinctDaysByStudentId[std.id] ?: 0
                    cumulativeMap[rec] = std.historicalAbsences + activeDays
                }
            }

            val teacherName = context.getSharedPreferences("diyala_school_prefs", android.content.Context.MODE_PRIVATE)
                .getString("teacher_name", "")?.trim().orEmpty()

            val res = syncRepository.submitSectionRollCall(
                grade = grade,
                section = section,
                subject = subject,
                dateString = dateString,
                periodNumber = periodNumber,
                allSectionRecordNumbers = allRecs,
                absentRecordNumbers = absentRecs,
                teacherName = teacherName,
                isGeneral = isGeneral,
                finalized = finalized,
                cumulativeAbsencesByRecord = cumulativeMap
            )
            if (res.isSuccess) {
                onResult(true, res.getOrNull() ?: "تم تثبيت التفقّد بنجاح ✓")
            } else {
                onResult(false, res.exceptionOrNull()?.message ?: "تعذر تثبيت التفقّد السحابي")
            }
        }
    }

    fun loadGradeLocks(explicitSchoolId: String? = null) {
        viewModelScope.launch {
            val sid = if (!explicitSchoolId.isNullOrBlank()) {
                explicitSchoolId
            } else {
                config.value?.schoolId?.ifBlank { null } ?: configDao.getConfig().first()?.schoolId.orEmpty()
            }
            if (sid.isNotBlank()) {
                val locks = syncRepository.fetchGradeLocks(sid)
                _gradeLocks.value = locks
            }
        }
    }

    fun loadStudents(grade: String, section: String, subject: String) {
        val stdGrade = syncRepository.standardizeGradeName(grade)
        val stdSection = syncRepository.standardizeSectionName(section)
        val stdSubject = syncRepository.standardizeSubjectName(subject)

        currentGrade = stdGrade
        currentSection = stdSection
        currentSubject = stdSubject
        loadGradeLocks()
        loadPublishedStages(stdGrade, stdSection, stdSubject)

        loadStudentsJob?.cancel()
        loadStudentsJob = viewModelScope.launch(kotlinx.coroutines.Dispatchers.IO) {
            try {
                // فحص وتنظيف أي سجلات مكررة لنفس الطالب (بنفس رقم القيد) فقط،
                // دون حذف طالبين مختلفين يتشابهان بالاسم!
                val existingLocalList = studentDao.getStudentsListForClass(stdGrade, stdSection, stdSubject)
                if (existingLocalList.size > 1) {
                    val grouped = existingLocalList.groupBy { std ->
                        val rec = std.recordNumber.trim()
                        if (rec.isNotEmpty()) "REC:$rec" else "NAME:${(std.fullName ?: "").trim()}"
                    }
                    for ((_, group) in grouped) {
                        if (group.size > 1) {
                            // وجدنا سجلاً مكرراً لنفس الطالب: نحتفظ بالسجل الأفضل الذي يحتوي درجات ونحذف الزائد
                            val primary = group.maxByOrNull { s ->
                                val m = s.marks
                                (if (m.annualAverage > 0f) 100 else 0) +
                                (if (m.finalGrade > 0f) 100 else 0) +
                                (if (m.term1Avg > 0f) 50 else 0) +
                                (if (m.term2Avg > 0f) 50 else 0) +
                                (if (m.midtermFinalGrade > 0f) 40 else 0) +
                                (if (m.m1MonthAvg > 0f) 20 else 0) +
                                (if (m.m2MonthAvg > 0f) 20 else 0) +
                                s.historicalAbsences
                            } ?: group.first()

                            for (duplicate in group) {
                                if (duplicate.id != primary.id) {
                                    studentDao.deleteStudent(duplicate)
                                }
                            }
                        }
                    }
                }

                // One-time initialization outside the Flow: if this class/subject is currently empty, check if students exist for the grade & section
                val currentCount = studentDao.getStudentsListForClass(stdGrade, stdSection, stdSubject).size
                if (currentCount == 0) {
                    val rawList = studentDao.getStudentsListForClass(grade, section, subject)
                    if (rawList.isNotEmpty()) {
                        val distinctRaw = rawList.distinctBy { std ->
                            val rec = std.recordNumber.trim()
                            if (rec.isNotEmpty()) "REC:$rec" else "NAME:${(std.fullName ?: "").trim()}"
                        }
                        val toInsert = distinctRaw.map { it.copy(id = 0, grade = stdGrade, section = stdSection, subject = stdSubject) }
                        studentDao.insertStudents(toInsert)
                    } else {
                        val classStudents = studentDao.getStudentsForGradeAndSection(stdGrade, stdSection)
                            .filter { it.fullName.isNotBlank() && !it.fullName.startsWith("طالب (") }
                        if (classStudents.isNotEmpty()) {
                            val distinctMatched = classStudents.distinctBy {
                                val rec = it.recordNumber.trim()
                                if (rec.isNotEmpty()) "REC:$rec"
                                else "NAME:${syncRepository.normalizeArabic(it.fullName)}"
                            }
                            val toInsert = distinctMatched.map {
                                it.copy(id = 0, grade = stdGrade, section = stdSection, subject = stdSubject, marks = StudentMarks())
                            }
                            studentDao.insertStudents(toInsert)
                        }
                    }
                }

                val collator = java.text.Collator.getInstance(java.util.Locale("ar")).apply {
                    strength = java.text.Collator.PRIMARY
                }

                // Pure Flow collection: NO DATABASE WRITES inside collectLatest to prevent invalidation storms
                studentDao.getStudentsForClass(stdGrade, stdSection, stdSubject).collectLatest { list ->
                    try {
                        val cleanedList = list.map { s ->
                            try {
                                val recalculated = calculateTotals(s.marks, s.subject)
                                if (recalculated != s.marks) s.copy(marks = recalculated) else s
                            } catch (_: Exception) {
                                s
                            }
                        }
                        // تصفية التكرار حسب رقم القيد فقط لضمان مطابقة 100% مع سطح المكتب وعدم إخفاء أي طالبين متشابهين بالاسم
                        val deduplicatedList = mutableListOf<Student>()
                        val seen = mutableSetOf<String>()
                        for (std in cleanedList) {
                            val rec = std.recordNumber.trim()
                            val key = if (rec.isNotEmpty()) "REC:$rec" else "ID:${std.id}"
                            if (seen.add(key)) {
                                deduplicatedList.add(std)
                            }
                        }

                        _students.value = deduplicatedList.sortedWith { s1, s2 ->
                            val n1 = (s1.fullName ?: "").trim().replace("^\\d+[\\.\\-\\s]+".toRegex(), "")
                            val n2 = (s2.fullName ?: "").trim().replace("^\\d+[\\.\\-\\s]+".toRegex(), "")
                            collator.compare(n1, n2)
                        }
                    } catch (e: Exception) {
                        _students.value = list.distinctBy { std ->
                            val rec = std.recordNumber.trim()
                            if (rec.isNotEmpty()) "REC:$rec" else "ID:${std.id}"
                        }
                    }
                }
            } catch (e: Exception) {
                android.util.Log.e("GradeViewModel", "Failed to collect students", e)
            }
        }

        loadAbsencesJob?.cancel()
        loadAbsencesJob = viewModelScope.launch(kotlinx.coroutines.Dispatchers.IO) {
            try {
                absenceDao.getAllAbsences().collectLatest {
                    _absences.value = it
                }
            } catch (e: Exception) {
                android.util.Log.e("GradeViewModel", "Failed to collect absences", e)
            }
        }
    }

    fun extractStudentNamesFromPhoto(bitmap: Bitmap, onResult: (List<String>, String) -> Unit) {
        viewModelScope.launch {
            try {
                // 1. Try Gemini Vision AI for Arabic handwritten or printed paper
                val visionText = geminiService.extractArabicNamesFromImage(bitmap)
                var names = ImageTextExtractor.parseStudentNamesFromRawText(visionText)

                if (names.isNotEmpty()) {
                    onResult(names, visionText)
                    return@launch
                }

                // 2. Fallback to local ML Kit
                val localText = ImageTextExtractor.extractTextFromBitmap(bitmap)
                names = ImageTextExtractor.parseStudentNamesFromRawText(localText)
                onResult(names, if (localText.isNotBlank()) localText else visionText)
            } catch (e: Exception) {
                e.printStackTrace()
                onResult(emptyList(), "")
            }
        }
    }

    fun getDailyColumnSettings(id: String): kotlinx.coroutines.flow.Flow<DailyColumnSetting?> = dailyColumnDao.getSettings(id)

    fun updateDailyColumnSettings(setting: DailyColumnSetting) {
        viewModelScope.launch {
            dailyColumnDao.insertSetting(setting)
        }
    }

    fun refreshStudentsFromCloud(grade: String, section: String, subject: String, onComplete: (Boolean, String) -> Unit) {
        val stdGrade = syncRepository.standardizeGradeName(grade)
        val stdSection = syncRepository.standardizeSectionName(section)
        val stdSubject = syncRepository.standardizeSubjectName(subject)
        loadGradeLocks()
        viewModelScope.launch(kotlinx.coroutines.Dispatchers.IO) {
            try {
                val ok = syncManager.downloadSimpleRosterForClass(stdGrade, stdSection, stdSubject, forceRefresh = true)
                val count = studentDao.getStudentsListForClass(stdGrade, stdSection, stdSubject).size
                if (count > 0 || ok) {
                    val savedPin = getStoredPin(stdGrade, stdSection, stdSubject)
                    var gradesMsg = ""
                    if (!savedPin.isNullOrBlank()) {
                        val restoreRes = gradesRepository.restoreGradesSecurely(stdGrade, stdSection, stdSubject, savedPin)
                        if (restoreRes is GradeRestoreResult.Success && restoreRes.restoredCount > 0) {
                            gradesMsg = " واسترجاع درجات (${restoreRes.restoredCount}) طالباً"
                        }
                    }
                    kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main) {
                        onComplete(true, "تم تحديث ومزامنة قائمة الطلبة$gradesMsg من السحابة بنجاح! ⚡ (العدد الفعلي: $count)")
                    }
                } else {
                    kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main) {
                        onComplete(false, "تأكد من وجود الاتصال بالسحابة أو رفع القوائم من النظام المكتبي.")
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
                kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main) {
                    onComplete(false, "خطأ أثناء الاتصال بالسحابة: ${e.localizedMessage}")
                }
            }
        }
    }

    fun publishDailyHomework(
        grade: String,
        section: String,
        subject: String,
        title: String,
        description: String,
        dueDate: String,
        onComplete: (Boolean, String) -> Unit
    ) {
        viewModelScope.launch {
            try {
                val conf = config.value ?: SchoolConfig()
                val localPairing = conf.pairingCode.trim()
                val schoolId = when {
                    conf.schoolId.isNotBlank() && conf.schoolId != "school_01" -> conf.schoolId.trim()
                    else -> conf.schoolId.trim().ifEmpty { "school_01" }
                }
                val teacherId = conf.syncSealToken?.takeIf { it.isNotBlank() }
                    ?: syncRepository.getResolvedTeacherName().takeIf { it.isNotBlank() }
                    ?: (if (conf.role == "supervisor") conf.managerName else null)?.takeIf { it.isNotBlank() }
                    ?: "teacher_01"

                val dto = SupabaseDailyAssignmentDto(
                    school_id = schoolId,
                    teacher_id = teacherId,
                    class_name = grade,
                    section = section,
                    subject_name = subject,
                    title = title,
                    description = description,
                    due_date = dueDate,
                    is_private_tutoring = false,
                    student_record_number = null
                )
                val ok = syncRepository.publishDailyAssignment(dto)
                if (ok) {
                    onComplete(true, "تم إرسال الواجب والتعليمات بنجاح إلى كافة طلاب شعبة $grade ($section) 🚀")
                } else {
                    onComplete(false, "تعذر النشر في السحابة. تأكد من توفر الاتصال وتطبيق سكريبت جدول الواجبات في Supabase")
                }
            } catch (e: Exception) {
                e.printStackTrace()
                onComplete(false, "خطأ أثناء إرسال الواجب: ${e.localizedMessage}")
            }
        }
    }

    fun updateStudentMarks(student: Student, marks: StudentMarks) {
        if (config.value?.role == "supervisor") {
            // وضع القراءة فقط للمشرف: ممنوع تعديل الدرجات
            return
        }
        viewModelScope.launch(kotlinx.coroutines.Dispatchers.Default) {
            val updatedMarks = calculateTotals(marks, student.subject)
            val updatedStudent = student.copy(marks = updatedMarks)
            // Instant, rock-solid local database persistence
            studentDao.updateStudent(updatedStudent)
            // Debounced auto-upload to cloud
            triggerAutoUpload(student.grade, student.section, student.subject)
        }
    }

    /**
     * رفع آلي ذكي للدرجات عند أي تعديل (Debounced Auto-Upload)
     * يعتمد على الرمز السري المخزن مشفراً في عتاد الجهاز.
     */
    fun triggerAutoUpload(grade: String, section: String, subject: String) {
        if (config.value?.role == "supervisor") return
        if (config.value?.isCloudSyncEnabled == false) {
            android.util.Log.d("GradeViewModel", "Auto-upload: Cloud sync is disabled by user setting.")
            return
        }
        val targetGrade = grade.ifBlank { currentGrade }
        val targetSection = section.ifBlank { currentSection }
        val targetSubject = subject.ifBlank { currentSubject }
        if (targetGrade.isBlank() || targetSection.isBlank() || targetSubject.isBlank()) return

        val pin = getStoredPin(targetGrade, targetSection, targetSubject)
        if (pin.isNullOrBlank()) {
            android.util.Log.d("GradeViewModel", "Auto-upload: No stored PIN for $targetSubject ($targetGrade - $targetSection), skipping.")
            return
        }

        autoUploadJob?.cancel()
        autoUploadJob = viewModelScope.launch(kotlinx.coroutines.Dispatchers.IO) {
            delay(1800) // 1.8-second debounce while entering marks
            _isAutoUploading.value = true
            try {
                when (val result = gradesRepository.uploadGradesSecurely(targetGrade, targetSection, targetSubject, pin)) {
                    is SecureUploadResult.Success -> {
                        _autoUploadStatus.value = "تم الحفظ والرفع الآلي للسحابة ☁️✓"
                        android.util.Log.d("GradeViewModel", "Auto-upload success: ${result.message}")
                    }
                    is SecureUploadResult.InvalidPin -> {
                        clearPin(targetGrade, targetSection, targetSubject)
                        _autoUploadStatus.value = "الرمز السري المحفوظ غير صالح"
                    }
                    else -> {
                        _autoUploadStatus.value = null
                    }
                }
            } catch (e: Exception) {
                android.util.Log.e("GradeViewModel", "Auto-upload error: ${e.message}")
            } finally {
                _isAutoUploading.value = false
            }
        }
    }

    /**
     * حذف الشهر الثالث الاختياري للفصل الأول (term=1) أو الفصل الثاني (term=2)
     * يصفّر جميع درجاته (اليومي + التحريري + المعدل) ويعيد احتساب المعدلات فوراً ويرفع التحديث للسحابة.
     */
    fun clearOptionalThirdMonth(term: Int, onComplete: (Int) -> Unit = {}) {
        if (config.value?.role == "supervisor") {
            onComplete(0)
            return
        }
        val targetGrade = currentGrade
        val targetSection = currentSection
        val targetSubject = currentSubject
        if (targetGrade.isBlank() || targetSection.isBlank() || targetSubject.isBlank()) {
            onComplete(0)
            return
        }
        viewModelScope.launch(kotlinx.coroutines.Dispatchers.IO) {
            val list = studentDao.getStudentsListForClass(targetGrade, targetSection, targetSubject)
            var updatedCount = 0
            list.forEach { std ->
                val cleared = if (term == 1) {
                    std.marks.copy(
                        m1Month3Daily = List(5) { 0f },
                        m1Month3Written = 0f,
                        m1Month3Avg = 0f
                    )
                } else {
                    std.marks.copy(
                        m2Month3Daily = List(5) { 0f },
                        m2Month3Written = 0f,
                        m2Month3Avg = 0f
                    )
                }
                val recalculated = calculateTotals(cleared, std.subject)
                studentDao.updateStudent(std.copy(marks = recalculated))
                updatedCount++
            }
            if (updatedCount > 0) {
                triggerAutoUpload(targetGrade, targetSection, targetSubject)
            }
            kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main) {
                onComplete(updatedCount)
            }
        }
    }

    fun calculateTotals(marks: StudentMarks, subject: String): StudentMarks {
        val u = marks.copy()
        
        val isSpecial = isSpecialSubject(subject)

        val hasM1 = u.m1Written > 0f || u.m1Daily.any { it > 0f }
        val hasM2 = u.m2Written > 0f || u.m2Daily.any { it > 0f }
        val hasM1_3 = u.m1Month3Written > 0f || u.m1Month3Daily.any { it > 0f }
        val hasMidterm = u.midtermScore > 0f || u.midtermOral.any { it > 0f }
        val hasM3 = u.m3Written > 0f || u.m3Daily.any { it > 0f }
        val hasM4 = u.m4Written > 0f || u.m4Daily.any { it > 0f }
        val hasM2_3 = u.m2Month3Written > 0f || u.m2Month3Daily.any { it > 0f }
        val hasFinalExam = (u.finalWrittenD1 > 0f) || (u.finalWrittenD2 != null && u.finalWrittenD2!! > 0f)

        if (isSpecial) {
            // Month Total = Sum(daily) + written (No division)
            u.m1MonthAvg = if (hasM1) (u.m1Daily.sum() + u.m1Written) else 0f
            u.m2MonthAvg = if (hasM2) (u.m2Daily.sum() + u.m2Written) else 0f
            u.m1Month3Avg = if (hasM1_3) (u.m1Month3Daily.sum() + u.m1Month3Written) else 0f
            u.m3MonthAvg = if (hasM3) (u.m3Daily.sum() + u.m3Written) else 0f
            u.m4MonthAvg = if (hasM4) (u.m4Daily.sum() + u.m4Written) else 0f
            u.m2Month3Avg = if (hasM2_3) (u.m2Month3Daily.sum() + u.m2Month3Written) else 0f
            
            // Midterm for Special: Sum(Oral) + Score
            u.midtermTotal = if (hasMidterm) (u.midtermOral.sum() + u.midtermScore) else 0f
            u.midtermFinalGrade = u.midtermTotal

            // Final Exam for Special: Sum(FinalOral) + FinalWrittenD1
            u.finalExamTotal = if (hasFinalExam) (u.finalOral.sum() + u.finalWrittenD1) else 0f
        } else {
            // Other subjects: (Sum(daily) + written) / 2
            u.m1MonthAvg = if (hasM1) round((u.m1Daily.sum() + u.m1Written) / 2f) else 0f
            u.m2MonthAvg = if (hasM2) round((u.m2Daily.sum() + u.m2Written) / 2f) else 0f
            u.m1Month3Avg = if (hasM1_3) round((u.m1Month3Daily.sum() + u.m1Month3Written) / 2f) else 0f
            u.m3MonthAvg = if (hasM3) round((u.m3Daily.sum() + u.m3Written) / 2f) else 0f
            u.m4MonthAvg = if (hasM4) round((u.m4Daily.sum() + u.m4Written) / 2f) else 0f
            u.m2Month3Avg = if (hasM2_3) round((u.m2Month3Daily.sum() + u.m2Month3Written) / 2f) else 0f
            
            // Other subjects Midterm: Just Written Score
            u.midtermFinalGrade = if (hasMidterm) u.midtermScore else 0f
            u.midtermTotal = u.midtermFinalGrade

            // Other subjects Final: Just Written D1
            u.finalExamTotal = if (hasFinalExam) u.finalWrittenD1 else 0f
        }
        
        // فص1 = متوسط الأشهر المدخلة (شهران افتراضياً، أو 3 أشهر عند تفعيل الشهر الثالث الاختياري)
        u.term1Avg = if (hasM1_3) {
            val active = listOfNotNull(
                if (hasM1) u.m1MonthAvg else null,
                if (hasM2) u.m2MonthAvg else null,
                u.m1Month3Avg
            )
            if (active.isNotEmpty()) round(active.sum() / active.size.toFloat()) else 0f
        } else if (hasM2 && hasM1) {
            round((u.m1MonthAvg + u.m2MonthAvg) / 2f)
        } else if (hasM2) {
            u.m2MonthAvg
        } else {
            0f
        }

        // فص2 = متوسط الأشهر المدخلة (شهران افتراضياً، أو 3 أشهر عند تفعيل الشهر الثالث الاختياري)
        u.term2Avg = if (hasM2_3) {
            val active = listOfNotNull(
                if (hasM3) u.m3MonthAvg else null,
                if (hasM4) u.m4MonthAvg else null,
                u.m2Month3Avg
            )
            if (active.isNotEmpty()) round(active.sum() / active.size.toFloat()) else 0f
        } else if (hasM4 && hasM3) {
            round((u.m3MonthAvg + u.m4MonthAvg) / 2f)
        } else if (hasM4) {
            u.m4MonthAvg
        } else {
            0f
        }

        // Annual Effort (Sae'i) = (Term1 + MidtermFinal + Term2) / 3 (يحسب فقط عند اكتمال الفصلين ونصف السنة)
        u.annualAverage = if (u.term1Avg > 0f && u.midtermFinalGrade > 0f && u.term2Avg > 0f) {
            round((u.term1Avg + u.midtermFinalGrade + u.term2Avg) / 3f)
        } else {
            0f
        }

        // Final Grade Calculation (تحسب فقط عند توفر السعي السنوي والامتحان النهائي)
        if (hasFinalExam && u.annualAverage > 0f) {
            val d2 = u.finalWrittenD2
            if (d2 != null && d2 > 0f) {
                val d2ExamTotal = if (isSpecial) (u.finalOral.sum() + d2) else d2
                u.finalGrade = round((d2ExamTotal + u.annualAverage) / 2f)
            } else {
                u.finalGrade = round((u.finalExamTotal + u.annualAverage) / 2f)
            }
        } else {
            u.finalGrade = 0f
        }
        
        val activeScore = u.latestRecordedScore()
        u.result = if (activeScore >= 50f) "ناجح" else "مكمل/راسب"
        
        return u
    }

    fun isSpecialSubject(subject: String): Boolean {
        val s = subject.trim().lowercase()
        return s.contains("عرب") ||
               s.contains("انكل") || s.contains("إنكل") ||
               s.contains("انجلي") || s.contains("إنجلي") ||
               s.contains("انكلش") || s.contains("انجلش") ||
               s.contains("english") || s.contains("engl") || s == "e" || s == "eng" || s == "en" || s == "el" ||
               s.contains("اسلام") || s.contains("إسلام") ||
               s.contains("قرآن") || s.contains("قران") ||
               s.contains("دين") ||
               s.contains("فرنس") || s.contains("french") || s == "f" ||
               s.contains("كرد") || s.contains("kurd") ||
               s.contains("تركم") || s.contains("turk") ||
               s.contains("سريان") || s.contains("syriac") ||
               s.contains("المان") || s.contains("ألمان") || s.contains("german") ||
               s.contains("اسبان") || s.contains("إسبان") || s.contains("spanish") ||
               s.contains("لغة") || s.contains("لغات")
    }

    fun isPrincipalAdmin(): Boolean {
        return com.school.system.utils.RoleManager.getSelectedRole(context) == com.school.system.utils.AppRole.PRINCIPAL ||
            config.value?.role == "supervisor"
    }

    fun addMockStudent(
        grade: String,
        section: String,
        subject: String,
        name: String,
        onDone: (Boolean, String) -> Unit = { _, _ -> }
    ) {
        val isCloudSchool = config.value?.schoolId?.isNotBlank() == true && config.value?.schoolId != "school_01"
        if (isCloudSchool && !isPrincipalAdmin()) {
            onDone(false, "إضافة الطلبة مقتصرة على بوابة الإدارة")
            return
        }
        viewModelScope.launch {
            if (isCloudSchool && isPrincipalAdmin()) {
                val res = syncRepository.addStudentsAsPrincipal(grade, section, listOf(name), activeSubject = subject)
                if (res.isSuccess) {
                    onDone(true, "تمت إضافة الطالب وحفظه في السحابة بنجاح ☁️✓")
                } else {
                    onDone(false, res.exceptionOrNull()?.message ?: "تعذر إضافة الطالب للسحابة")
                }
            } else {
                studentDao.insertStudent(
                    Student(
                        recordNumber = (1000..9999).random().toString(),
                        fullName = name,
                        grade = grade,
                        section = section,
                        subject = subject
                    )
                )
                syncManager.propagateStudents()
                onDone(true, "تمت إضافة الطالب بنجاح")
            }
        }
    }

    fun importMultipleStudents(
        grade: String,
        section: String,
        subject: String,
        rawNamesText: String,
        onlyMatchExisting: Boolean = false,
        onDone: (Int) -> Unit = {}
    ) {
        val isCloudSchool = config.value?.schoolId?.isNotBlank() == true && config.value?.schoolId != "school_01"
        if (isCloudSchool && !isPrincipalAdmin()) {
            onDone(0)
            return
        }
        viewModelScope.launch {
            if (isCloudSchool && isPrincipalAdmin()) {
                val lines = rawNamesText.split(Regex("[\r\n;,|]+"))
                    .map { it.trim() }
                    .filter { it.isNotEmpty() && !it.contains("الاسم") && !it.contains("تسلسل") && !it.contains("اسم الطالب") }
                val res = syncRepository.addStudentsAsPrincipal(grade, section, lines, activeSubject = subject)
                onDone(res.getOrNull() ?: 0)
                return@launch
            }
            val existingStudents = studentDao.getStudentsForGradeAndSection(grade, section)
            val existingByName = existingStudents
                .groupBy { normalizeStudentName(it.fullName) }
                .mapValues { (_, matches) -> matches.singleOrNull() }
            val currentSubjectRecords = existingStudents
                .filter { it.subject == subject }
                .map { it.recordNumber }
                .toSet()
            val lines = rawNamesText.split(Regex("[\r\n;,|]+"))
                .map { it.trim() }
                .filter { it.isNotEmpty() && !it.contains("الاسم") && !it.contains("تسلسل") && !it.contains("اسم الطالب") }

            var count = 0
            lines.forEach { name ->
                val cleanName = name.replace(Regex("^[0-9]+[\\.\\-\\s]+"), "").trim()
                if (cleanName.isNotEmpty()) {
                    val matchedStudent = existingByName[normalizeStudentName(cleanName)]
                    if (matchedStudent != null && matchedStudent.recordNumber in currentSubjectRecords) {
                        return@forEach
                    }
                    if (onlyMatchExisting && matchedStudent == null) {
                        return@forEach
                    }
                    studentDao.insertStudent(
                        Student(
                            // Preserve the cloud-issued record number when OCR/paste
                            // reorders the roster; sequence is never an identity key.
                            recordNumber = matchedStudent?.recordNumber
                                ?: (1000..9999).random().toString(),
                            fullName = matchedStudent?.fullName ?: cleanName,
                            grade = grade,
                            section = section,
                            subject = subject,
                            historicalAbsences = matchedStudent?.historicalAbsences ?: 0
                        )
                    )
                    count++
                }
            }

            if (count > 0) {
                syncManager.propagateStudents()
                syncManager.syncGrades(grade, section, subject)
            }
            onDone(count)
        }
    }

    private fun normalizeStudentName(value: String): String {
        return value
            .trim()
            .replace(Regex("[ًٌٍَُِّْـ]"), "")
            .replace(Regex("[أإآٱ]"), "ا")
            .replace("ى", "ي")
            .replace("ة", "ه")
            .replace(Regex("[٠-٩]")) { (it.value[0].code - '٠'.code).toString() }
            .replace(Regex("[^\\p{L}\\p{N}]"), "")
            .lowercase()
    }

    fun updateStudentName(
        student: Student,
        newName: String,
        newGrade: String = student.grade,
        newSection: String = student.section,
        onDone: (Boolean, String) -> Unit = { _, _ -> }
    ) {
        val isCloudSchool = config.value?.schoolId?.isNotBlank() == true && config.value?.schoolId != "school_01"
        if (isCloudSchool && !isPrincipalAdmin()) {
            onDone(false, "تعديل أسماء الطلاب مقتصر على بوابة الإدارة")
            return
        }
        viewModelScope.launch {
            val trimmedName = newName.trim()
            if (isCloudSchool && isPrincipalAdmin()) {
                val res = syncRepository.updateStudentAsPrincipal(
                    recordNumber = student.recordNumber,
                    oldGrade = student.grade,
                    oldSection = student.section,
                    newFullName = trimmedName,
                    newGrade = newGrade.trim().ifBlank { student.grade },
                    newSection = newSection.trim().ifBlank { student.section }
                )
                if (res.isSuccess) {
                    onDone(true, res.getOrNull() ?: "تم تحديث الاسم في السحابة بنجاح ☁️✓")
                } else {
                    onDone(false, res.exceptionOrNull()?.message ?: "تعذر تحديث الاسم في السحابة")
                }
            } else {
                studentDao.updateStudent(student.copy(fullName = trimmedName))
                if (student.recordNumber.isNotEmpty()) {
                    studentDao.updateStudentNameForAllSubjects(student.grade, student.section, student.recordNumber, trimmedName)
                }
                onDone(true, "تم تحديث اسم الطالب بنجاح ✓")
            }
        }
    }

    fun deleteStudentAsPrincipal(student: Student, onDone: (Boolean, String) -> Unit) {
        if (!isPrincipalAdmin()) {
            onDone(false, "حذف الطلبة مقتصر على بوابة الإدارة")
            return
        }
        viewModelScope.launch {
            val ok = syncRepository.deleteStudentPermanently(student)
            if (ok) {
                syncRepository.clearMemoryCache()
                onDone(true, "تم حذف الطالب نهائياً من المدرسة والسحابة 🗑️✓")
            } else {
                onDone(false, "تعذر حذف الطالب، تأكد من اتصال الإنترنت")
            }
        }
    }

    suspend fun syncWithPrincipal(grade: String, section: String, subject: String): Boolean {
        return syncManager.syncGrades(grade, section, subject)
    }

    fun summonRosterForThisClass(grade: String, section: String, subject: String, onResult: (Boolean, String) -> Unit) {
        viewModelScope.launch {
            val result = syncManager.summonClassRosterDetailed(grade, section, subject)
            onResult(result.success, result.message)
        }
    }

    fun syncGradesOnly(grade: String, section: String, subject: String, onResult: (Boolean, String) -> Unit) {
        viewModelScope.launch {
            val success = syncManager.syncGrades(grade, section, subject)
            if (success) {
                onResult(true, "تم رفع ومزامنة درجات الشعبة للسحابة بنجاح ☁️✓")
            } else {
                onResult(false, "فشل رفع الدرجات. يرجى التأكد من الاتصال بالسحابة.")
            }
        }
    }

    fun getStoredPin(grade: String, section: String, subject: String): String? {
        val key = secureKeyStorage.buildSubjectKey(grade, section, subject)
        return secureKeyStorage.getSubjectPin(key)
    }

    fun savePin(grade: String, section: String, subject: String, pin: String) {
        val key = secureKeyStorage.buildSubjectKey(grade, section, subject)
        secureKeyStorage.saveSubjectPin(key, pin)
    }

    fun clearPin(grade: String, section: String, subject: String) {
        val key = secureKeyStorage.buildSubjectKey(grade, section, subject)
        secureKeyStorage.clearSubjectPin(key)
    }

    fun getSavedSupervisorCode(): String? = secureKeyStorage.getSupervisorCode()

    fun uploadGradesSecurely(
        grade: String,
        section: String,
        subject: String,
        secretPin: String,
        onResult: (SecureUploadResult) -> Unit
    ) {
        if (config.value?.role == "supervisor") {
            onResult(SecureUploadResult.Failure("غير مصرح: حساب المشرف مخصص للاطلاع والتوجيه فقط ولا يمكنه تعديل أو رفع الدرجات."))
            return
        }
        viewModelScope.launch {
            val result = gradesRepository.uploadGradesSecurely(grade, section, subject, secretPin)
            onResult(result)
        }
    }

    fun setCloudSyncEnabled(enabled: Boolean) {
        viewModelScope.launch {
            val current = configDao.getConfig().first() ?: SchoolConfig()
            configDao.saveConfig(current.copy(isCloudSyncEnabled = enabled))
        }
    }

    fun restoreGradesSecurely(
        grade: String,
        section: String,
        subject: String,
        secretPin: String,
        onResult: (GradeRestoreResult) -> Unit
    ) {
        viewModelScope.launch {
            val result = gradesRepository.restoreGradesSecurely(grade, section, subject, secretPin)
            if (result is GradeRestoreResult.Success) {
                savePin(grade, section, subject, secretPin)
            }
            onResult(result)
        }
    }

    fun saveAllMarksLocally(onResult: (String) -> Unit) {
        if (config.value?.role == "supervisor") {
            onResult("تنبيه: حساب المشرف في وضع القراءة فقط ولا يمكنه حفظ أو تعديل درجات.")
            return
        }
        viewModelScope.launch {
            val currentList = _students.value
            currentList.forEach { student ->
                val calculated = calculateTotals(student.marks, student.subject)
                studentDao.updateStudent(student.copy(marks = calculated))
            }
            triggerAutoUpload(currentGrade, currentSection, currentSubject)
            onResult("تم حفظ وتثبيت كافة درجات الطلاب محلياً ورفعها آلياً بنجاح 💾☁️✓")
        }
    }

    fun toggleAbsence(student: Student, dateString: String, periodNumber: Int = 1, isAbsent: Boolean) {
        viewModelScope.launch {
            if (isAbsent) {
                absenceDao.insertAbsence(AbsenceRecord(studentId = student.id, dateString = dateString, periodNumber = periodNumber))
            } else {
                absenceDao.deleteAbsence(student.id, dateString, periodNumber)
            }
            triggerAutoUpload(student.grade, student.section, student.subject)
        }
    }

    fun toggleDailyAbsence(student: Student, dateString: String, isAbsent: Boolean) {
        viewModelScope.launch {
            if (isAbsent) {
                absenceDao.insertAbsence(AbsenceRecord(studentId = student.id, dateString = dateString, periodNumber = 0))
            } else {
                absenceDao.deleteAbsence(student.id, dateString)
            }
            triggerAutoUpload(student.grade, student.section, student.subject)
        }
    }

    fun syncAndArchiveAbsences(grade: String, section: String, subject: String, onComplete: (String) -> Unit) {
        viewModelScope.launch {
            val success = syncManager.syncGrades(grade, section, subject)
            if (success) {
                val cutoffDate = java.time.LocalDate.now().minusDays(30).toString()
                val expiredCounts = absenceDao.getExpiredAbsencesCount(cutoffDate)
                for (item in expiredCounts) {
                    val student = studentDao.getStudentById(item.studentId)
                    if (student != null) {
                        studentDao.updateStudent(student.copy(
                            historicalAbsences = student.historicalAbsences + item.count
                        ))
                    }
                }
                absenceDao.deleteAbsencesOlderThan(cutoffDate)
                // Propagate students in case new packages were added
                syncManager.propagateStudents()
                onComplete("تمت المزامنة بنجاح وأرشفة غيابات ما قبل 30 يوم!")
            } else {
                onComplete("فشلت المزامنة!")
            }
        }
    }

    /**
     * جلب معلومات المدرسة الرسمية واسم المدير من السحابة وتحديثها في الذاكرة المحلية
     */
    fun refreshSchoolIdentityFromCloud(onResult: ((Boolean, String?) -> Unit)? = null) {
        viewModelScope.launch {
            try {
                val identity = syncRepository.fetchSchoolIdentityFromCloud()
                if (identity != null) {
                    val currentCfg = configDao.getConfig().first() ?: SchoolConfig()
                    val isInvalidName = { s: String? ->
                        s.isNullOrBlank() || s == "المدرسة الذكية" || s == "مدرسة التميز للبنين" || s == "مدرسة سحابية" || s == "سجل مستقل (أوفلاين)" || s == "مدرسة مرتبطة" || s == "المدرسة" || s == "school_01"
                    }
                    val validSchoolName = if (!isInvalidName(identity.schoolName)) identity.schoolName else currentCfg.schoolName
                    val validDir = identity.directorateName.ifBlank { currentCfg.directorateName }
                    val validManager = identity.managerName.ifBlank { "" }

                    val finalManager = if (validManager.isNotBlank() && validManager != currentCfg.syncSealToken) {
                        validManager
                    } else if (currentCfg.managerName.isNotBlank() && currentCfg.managerName != currentCfg.syncSealToken) {
                        currentCfg.managerName
                    } else {
                        ""
                    }

                    configDao.saveConfig(
                        currentCfg.copy(
                            schoolName = validSchoolName,
                            directorateName = validDir,
                            managerName = finalManager
                        )
                    )

                    val prefs = context.getSharedPreferences("diyala_school_prefs", android.content.Context.MODE_PRIVATE)
                    prefs.edit().apply {
                        if (validSchoolName.isNotBlank()) putString("school_name", validSchoolName)
                        if (validDir.isNotBlank()) putString("directorate_name", validDir)
                        if (finalManager.isNotBlank()) putString("manager_name", finalManager)
                        apply()
                    }

                    val bossPrefs = context.getSharedPreferences("the_boss_prefs", android.content.Context.MODE_PRIVATE)
                    bossPrefs.edit().apply {
                        if (validSchoolName.isNotBlank()) putString("school_name", validSchoolName)
                        if (validDir.isNotBlank()) putString("directorate_name", validDir)
                        if (finalManager.isNotBlank()) putString("manager_name", finalManager)
                        apply()
                    }

                    try {
                        val sessionManager = com.school.system.data.local.SessionManager(context)
                        if (validSchoolName.isNotBlank()) {
                            sessionManager.saveSchoolSession(
                                schoolId = currentCfg.schoolId.ifBlank { identity.schoolId },
                                schoolCode = currentCfg.pairingCode.ifBlank { identity.pairingCode },
                                schoolName = validSchoolName,
                                managerName = finalManager
                            )
                        }
                    } catch (_: Exception) {}

                    onResult?.invoke(true, "تم تحديث بيانات المدرسة والمدير من السحابة بنجاح: $validSchoolName ✓")
                } else {
                    onResult?.invoke(false, "لم يتم العثور على معلومات مدرسة على السحابة")
                }
            } catch (e: Exception) {
                onResult?.invoke(false, e.localizedMessage)
            }
        }
    }
}
