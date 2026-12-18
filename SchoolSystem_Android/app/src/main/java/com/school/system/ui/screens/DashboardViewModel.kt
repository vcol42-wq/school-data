package com.school.system.ui.screens

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.school.system.data.SyncManager
import com.school.system.data.SyncRepository
import com.school.system.data.dao.ClassPackageDao
import com.school.system.data.dao.ConfigDao
import com.school.system.data.dao.StudentDao
import com.school.system.data.model.ClassPackage
import com.school.system.data.model.SchoolConfig
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class DashboardViewModel @Inject constructor(
    @dagger.hilt.android.qualifiers.ApplicationContext private val context: android.content.Context,
    private val packageDao: ClassPackageDao,
    val syncManager: SyncManager,
    private val configDao: ConfigDao,
    val syncRepository: SyncRepository,
    private val studentDao: StudentDao
) : ViewModel() {

    val packages = packageDao.getAllPackages()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val config = configDao.getConfig()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    val isSupervisor = configDao.getConfig()
        .map { it?.role == "supervisor" && com.school.system.utils.RoleManager.getSelectedRole(context) == com.school.system.utils.AppRole.PRINCIPAL }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), false)

    val directives = syncRepository.directives

    init {
        refreshAiStatus()
        refreshDirectives()
    }

    fun refreshDirectives() {
        viewModelScope.launch {
            syncRepository.fetchAndNotifyDirectives()
        }
    }

    private fun refreshAiStatus() {
        viewModelScope.launch {
            val current: SchoolConfig? = configDao.getConfig().first()
            if (current != null && current.userEmail.isNotEmpty()) {
                // Background AI Activation based on email
                try {
                    val aiResponse = syncManager.queryAiAssistant("ping_activation")
                    if (aiResponse.success) {
                        configDao.saveConfig(current.copy(isAiActivated = true))
                    }
                } catch (e: Exception) {
                    // Fail silently
                }
            }
        }
    }

    fun addPackage(grade: String, section: String, subject: String, icon: String) {
        viewModelScope.launch {
            val standardized = syncRepository.standardizeSubjectName(subject)
            val success = syncManager.downloadSimpleRosterForClass(grade, section, standardized)
            if (!success) {
                packageDao.insertPackage(
                    ClassPackage(grade = grade, section = section, subject = standardized, iconName = icon)
                )
            }
            syncManager.propagateStudents()
        }
    }

    fun updatePackage(pkg: ClassPackage, newGrade: String, newSection: String, newSubject: String) {
        viewModelScope.launch {
            val oldSubject = pkg.subject
            val oldGrade = pkg.grade
            val oldSection = pkg.section
            val cleanGrade = newGrade.trim()
            val cleanSection = newSection.trim()
            val cleanSubject = syncRepository.standardizeSubjectName(newSubject.trim())

            val updated = pkg.copy(
                grade = cleanGrade,
                section = cleanSection,
                subject = cleanSubject
            )
            packageDao.updatePackage(updated)

            // Update linked students in Room database so grades/roster remain connected
            studentDao.updateSubjectForClass(
                grade = oldGrade,
                section = oldSection,
                oldSubject = oldSubject,
                newSubject = cleanSubject
            )
            syncManager.propagateStudents()
        }
    }

    fun deletePackage(pkg: ClassPackage) {
        viewModelScope.launch {
            packageDao.deletePackage(pkg)
        }
    }

    fun clearAllPackagesAndStudents() {
        viewModelScope.launch {
            packageDao.clearAll()
            studentDao.clearAll()
            syncManager.propagateStudents()
        }
    }

    fun summonSectionDetailed(grade: String, section: String, subject: String, onComplete: (com.school.system.data.SummonResult) -> Unit) {
        viewModelScope.launch {
            val result = syncManager.summonClassRosterDetailed(grade, section, subject)
            syncManager.propagateStudents()
            onComplete(result)
        }
    }

    suspend fun syncGradesOnly(): Boolean {
        return syncManager.syncGrades("", "", "")
    }

    suspend fun syncAllFromPrincipal(): Boolean {
        return syncManager.fetchDataFromPrincipal()
    }

    suspend fun queryAi(queryText: String) = syncManager.queryAiAssistant(queryText)

    suspend fun pairSchoolByCode(pairingCode: String, teacherName: String) = 
        syncManager.pairSchoolByCode(pairingCode, teacherName)

    suspend fun fetchStudentData(schoolId: String, name: String, grade: String, section: String) =
        syncRepository.fetchStudentDashboardData(schoolId, name, grade, section)

    suspend fun getAvailableSchoolClasses(): List<com.school.system.data.SchoolClassSubjectItem> =
        syncManager.getSchoolAvailableClasses()

    suspend fun downloadSelectedClasses(selectedItems: List<com.school.system.data.SchoolClassSubjectItem>): Boolean =
        syncManager.downloadSelectedClasses(selectedItems)

    fun sendSupervisorDirective(
        title: String,
        content: String,
        targetRole: String = "teacher",
        onResult: (Boolean, String) -> Unit
    ) {
        viewModelScope.launch {
            if (title.isBlank()) {
                onResult(false, "يرجى كتابة عنوان للتوجيه")
                return@launch
            }
            if (content.isBlank()) {
                onResult(false, "يرجى كتابة نص التوجيه والتعليمات")
                return@launch
            }
            val result = syncRepository.sendSupervisorDirective(title, content, targetRole)
            if (result.isSuccess) {
                onResult(true, "تم إرسال وبث التوجيه بنجاح لكافة الكادر 📢")
            } else {
                onResult(false, result.exceptionOrNull()?.message ?: "فشل إرسال التوجيه")
            }
        }
    }

    fun deleteSupervisorDirective(
        directiveId: String,
        onResult: (Boolean, String) -> Unit
    ) {
        viewModelScope.launch {
            val result = syncRepository.deleteSupervisorDirective(directiveId)
            if (result.isSuccess) {
                onResult(true, "تم حذف التوجيه بنجاح 🗑️")
            } else {
                onResult(false, result.exceptionOrNull()?.message ?: "فشل حذف التوجيه")
            }
        }
    }

    fun syncAllSchoolClasses(onResult: (Boolean, String) -> Unit) {
        viewModelScope.launch {
            val current = configDao.getConfig().first() ?: return@launch onResult(false, "لم يتم العثور على إعدادات المدرسة")
            val success = syncRepository.downloadRoster(
                schoolId = current.schoolId,
                teacherId = "__supervisor__",
                providedUrl = current.cloudUrl,
                providedKey = current.cloudKey
            )
            if (success) {
                onResult(true, "تم سحب وتحديث كافة شعب وصفوف المدرسة بنجاح 🏫✓")
            } else {
                onResult(false, "تعذر سحب الشعب. يرجى التأكد من اتصال الإنترنت أو اتصال السحابة.")
            }
        }
    }

    fun uploadImportedExcelClasses(
        parsedClasses: List<com.school.system.utils.excel.ParsedSchoolClass>,
        onProgress: (progress: Float, message: String) -> Unit,
        onResult: (Boolean, String, Pair<Int, Int>?) -> Unit
    ) {
        viewModelScope.launch {
            val result = syncRepository.uploadImportedClassesAndStudents(parsedClasses, onProgress)
            if (result.isSuccess) {
                val counts = result.getOrNull()
                val classCount = counts?.first ?: 0
                val studentCount = counts?.second ?: 0
                onResult(true, "تم رفع $classCount صف/شعبة و $studentCount طالب بنجاح! 🚀", counts)
            } else {
                onResult(false, result.exceptionOrNull()?.message ?: "فشل الرفع إلى السحابة", null)
            }
        }
    }

    fun fetchSchoolPairingQr(
        forceNew: Boolean = false,
        onResult: (Boolean, String, com.school.system.data.SchoolPairingQrData?) -> Unit
    ) {
        viewModelScope.launch {
            val result = syncRepository.getSchoolPairingQrData(forceNew)
            if (result.isSuccess) {
                onResult(true, "تم تجهيز رمز الاقتران السحابي", result.getOrNull())
            } else {
                onResult(false, result.exceptionOrNull()?.message ?: "تعذر جلب رمز الاقتران", null)
            }
        }
    }

    fun fetchCloudStudentsForPrincipal(
        onResult: (Boolean, List<com.school.system.data.SupabaseStudentDto>, String?) -> Unit
    ) {
        viewModelScope.launch {
            val result = syncRepository.fetchAllSchoolStudentsForPrincipal()
            if (result.isSuccess) {
                onResult(true, result.getOrNull().orEmpty(), null)
            } else {
                onResult(false, emptyList(), result.exceptionOrNull()?.message)
            }
        }
    }

    fun addStudentsAsPrincipal(
        grade: String,
        section: String,
        names: List<String>,
        onResult: (Boolean, String) -> Unit
    ) {
        viewModelScope.launch {
            val result = syncRepository.addStudentsAsPrincipal(grade, section, names)
            if (result.isSuccess) {
                val count = result.getOrNull() ?: 0
                onResult(true, "تمت إضافة ورفع ($count) طالب إلى السحابة بنجاح ☁️✓")
            } else {
                onResult(false, result.exceptionOrNull()?.message ?: "تعذر إضافة الطلبة")
            }
        }
    }

    fun updateStudentAsPrincipal(
        recordNumber: String,
        oldGrade: String,
        oldSection: String,
        newFullName: String,
        newGrade: String,
        newSection: String,
        onResult: (Boolean, String) -> Unit
    ) {
        viewModelScope.launch {
            val result = syncRepository.updateStudentAsPrincipal(
                recordNumber = recordNumber,
                oldGrade = oldGrade,
                oldSection = oldSection,
                newFullName = newFullName,
                newGrade = newGrade,
                newSection = newSection
            )
            if (result.isSuccess) {
                onResult(true, result.getOrNull() ?: "تم تحديث بيانات الطالب في السحابة ☁️✓")
            } else {
                onResult(false, result.exceptionOrNull()?.message ?: "فشل تحديث بيانات الطالب")
            }
        }
    }

    fun deleteStudentAsPrincipal(
        recordNumber: String,
        fullName: String,
        grade: String,
        section: String,
        onResult: (Boolean, String) -> Unit
    ) {
        viewModelScope.launch {
            val result = syncRepository.deleteStudentByRecordAsPrincipal(recordNumber, fullName, grade, section)
            if (result.isSuccess) {
                onResult(true, result.getOrNull() ?: "تم حذف الطالب نهائياً 🗑️")
            } else {
                onResult(false, result.exceptionOrNull()?.message ?: "تعذر حذف الطالب")
            }
        }
    }
}

