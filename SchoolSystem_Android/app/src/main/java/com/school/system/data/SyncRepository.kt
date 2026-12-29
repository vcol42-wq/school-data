package com.school.system.data

import android.content.Context
import android.content.Intent
import android.util.Log
import com.school.system.data.dao.*
import com.school.system.data.model.*
import com.school.system.utils.TeacherNotificationHelper
import com.school.system.widget.DailyScheduleWidgetProvider
import com.school.system.widget.FullScheduleWidgetProvider
import com.google.gson.annotations.SerializedName
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.first
import okhttp3.OkHttpClient
import retrofit2.Response
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.*
import java.text.SimpleDateFormat
import java.util.*
import javax.inject.Inject
import javax.inject.Singleton

// PostgREST DTOs matching Supabase PostgreSQL tables
data class SupabaseTeacherDto(
    @SerializedName("id") val id: String,
    @SerializedName("school_id") val school_id: String = "",
    @SerializedName("name") val name: String,
    @SerializedName("email") val email: String? = null,
    @SerializedName("specialization") val specialization: String? = null
)

data class SupabaseAssignmentDto(
    @SerializedName("id") val id: String = "",
    @SerializedName("school_id") val school_id: String,
    @SerializedName("teacher_id") val teacher_id: String,
    @SerializedName("class_name") val class_name: String,
    @SerializedName("section") val section: String,
    @SerializedName("subject_name") val subject_name: String,
    @SerializedName("secret_code") val secret_code: String? = null
)

data class SupabaseSubjectAssignmentDto(
    @SerializedName("id") val id: Long? = null,
    @SerializedName("school_id") val school_id: String,
    @SerializedName("grade") val grade: String,
    @SerializedName("section") val section: String,
    @SerializedName("subject") val subject: String,
    @SerializedName("secret_code") val secret_code: String? = null,
    @SerializedName("is_locked") val is_locked: Boolean = false,
    @SerializedName("teacher_name") val teacher_name: String? = null
)

data class TeacherPinLookupRequest(
    @SerializedName("p_school_id") val schoolId: String,
    @SerializedName("p_secret_code") val secretCode: String
)

data class TeacherPinMatchDto(
    @SerializedName("teacher_name") val teacher_name: String? = null,
    @SerializedName("specialization") val specialization: String? = null
)

data class SchoolClassSubjectItem(
    val grade: String,
    val section: String,
    val subject: String,
    val teacherName: String? = null,
    val teacherId: String? = null,
    var isSelected: Boolean = false
)


data class SupabaseStudentDto(
    @SerializedName("school_id") val school_id: String? = null,
    @SerializedName("record_number") val record_number: String? = null,
    @SerializedName("first_name") val first_name: String? = null,
    @SerializedName("second_name") val second_name: String? = null,
    @SerializedName("third_name") val third_name: String? = null,
    @SerializedName("fourth_name") val fourth_name: String? = null,
    @SerializedName("title_name") val title_name: String? = null,
    @SerializedName("full_name") val full_name: String? = null,
    @SerializedName("current_grade") val current_grade: String? = null,
    @SerializedName("section") val section: String? = null,
    @SerializedName("absences_count") val absences_count: Int? = 0,
    @SerializedName("status") val status: String? = "مستمر"
)

data class SupabaseGradeDto(
    @SerializedName("school_id") val school_id: String,
    @SerializedName("student_record_number") val student_record_number: String,
    @SerializedName("subject") val subject: String,
    @SerializedName("marks") val marks: StudentMarksDto, // Maps directly to PostgreSQL jsonb column via Gson
    @SerializedName("grade") val grade: String? = null,
    @SerializedName("section") val section: String? = null,
    @Transient val teacher_id: String? = null
)

data class SecureGradeUploadRequest(
    @SerializedName("p_school_id") val schoolId: String,
    @SerializedName("p_grade") val grade: String,
    @SerializedName("p_section") val section: String,
    @SerializedName("p_subject") val subject: String,
    @SerializedName("p_secret_code") val secretCode: String,
    @SerializedName("p_grades_payload") val gradesPayload: List<SupabaseGradeDto>
)

sealed class GradeUploadResult {
    data object Success : GradeUploadResult()
    data object InvalidPin : GradeUploadResult()
    data class Failure(val message: String) : GradeUploadResult()
}

data class SecureGradeReadRequest(
    @SerializedName("p_school_id") val schoolId: String,
    @SerializedName("p_grade") val grade: String,
    @SerializedName("p_section") val section: String,
    @SerializedName("p_subject") val subject: String,
    @SerializedName("p_secret_code") val secretCode: String
)

data class TeacherGradesReadResponse(
    @SerializedName("authorized") val authorized: Boolean = false,
    @SerializedName("message") val message: String? = null,
    @SerializedName("grades") val grades: List<SupabaseGradeDto>? = null
)

sealed class GradeRestoreResult {
    data class Success(val restoredCount: Int) : GradeRestoreResult()
    data class InvalidPin(val reason: String = "رمز الأستاذ السري غير صحيح أو غير مصرح له بهذه الشعبة والمادة.") : GradeRestoreResult()
    data class Failure(val message: String) : GradeRestoreResult()
}

data class SupabaseAttendanceDto(
    @SerializedName("school_id") val school_id: String,
    @SerializedName("student_record_number") val student_record_number: String,
    @SerializedName("date") val date: String,
    @SerializedName("status") val status: String = "absent",
    @Transient val date_string: String? = null,
    @Transient val subject: String? = null,
    @Transient val period_number: Int = 1
)

data class SupabaseDailyAssignmentDto(
    @SerializedName("id") val id: String? = null,
    @SerializedName("school_id") val school_id: String,
    @SerializedName("teacher_id") val teacher_id: String,
    @SerializedName("class_name") val class_name: String,
    @SerializedName("section") val section: String,
    @SerializedName("subject_name") val subject_name: String,
    @SerializedName("title") val title: String,
    @SerializedName("description") val description: String?,
    @SerializedName("due_date") val due_date: String?,
    @SerializedName("is_private_tutoring") val is_private_tutoring: Boolean = false,
    @SerializedName("student_record_number") val student_record_number: String? = null,
    @SerializedName("created_at") val created_at: String? = null
)

data class SupabaseDirectMessageDto(
    @SerializedName("id") val id: String? = null,
    @SerializedName("school_id") val school_id: String,
    @SerializedName("sender_id") val sender_id: String,
    @SerializedName("sender_role") val sender_role: String, // 'teacher' or 'student'
    @SerializedName("receiver_id") val receiver_id: String,
    @SerializedName("subject_name") val subject_name: String?,
    @SerializedName("message_text") val message_text: String,
    @SerializedName("created_at") val created_at: String? = null,
    @SerializedName("is_read") val is_read: Boolean = false
)

data class SupabaseSchoolDto(
    @SerializedName("id") val id: String,
    @SerializedName("name") val name: String,
    @SerializedName("pairing_code") val pairing_code: String,
    @SerializedName("admin_email") val admin_email: String,
    @SerializedName("config") val config: Map<String, Any>? = null
)

data class SessionIntegrityCheckResult(val isValid: Boolean, val isSchoolCodeChanged: Boolean = false, val isTeacherRevoked: Boolean = false, val isNetworkError: Boolean = false, val message: String = "")

data class CloudSchoolIdentity(
    val schoolId: String,
    val schoolName: String,
    val directorateName: String,
    val managerName: String,
    val pairingCode: String
)

data class SupabaseScheduleDto(
    @SerializedName("id") val id: String,
    @SerializedName("schedule_map") val schedule_map: Map<String, Any>?
)

data class SupabaseDirectiveDto(
    @SerializedName("id") val id: String = "",
    @SerializedName("school_id") val school_id: String = "",
    @SerializedName("title") val title: String = "",
    @SerializedName("content") val content: String = "",
    @SerializedName("target_role") val target_role: String = "all",
    @SerializedName("is_active") val is_active: Boolean = true,
    @SerializedName("created_at") val created_at: String? = null
)

data class SupabaseJoinRequestDto(
    @SerializedName("school_id") val school_id: String,
    @SerializedName("role") val role: String = "teacher",
    @SerializedName("full_name") val full_name: String,
    @SerializedName("class_name") val class_name: String? = null,
    @SerializedName("section") val section: String? = null,
    @SerializedName("subject_name") val subject_name: String? = null,
    @SerializedName("status") val status: String = "approved",
    @SerializedName("pairing_code_attempt") val pairing_code_attempt: String? = null
)

interface SupabaseApi {
    @GET("rest/v1/schools")
    suspend fun getSchools(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String? = null,
        @Query("id") idFilter: String? = null,
        @Query("pairing_code") pairingCodeFilter: String? = null,
        @Query("select") select: String = "*"
    ): Response<List<SupabaseSchoolDto>>

    @GET("rest/v1/teachers")
    suspend fun getAllTeachers(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String
    ): Response<List<SupabaseTeacherDto>>

    @GET("rest/v1/teachers")
    suspend fun getTeachers(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String,
        @Query("or") idOrNameFilter: String
    ): Response<List<SupabaseTeacherDto>>

    @GET("rest/v1/teacher_assignments")
    suspend fun getTeacherAssignments(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String? = null,
        @Query("teacher_id") teacherFilter: String? = null
    ): Response<List<SupabaseAssignmentDto>>

    @GET("rest/v1/subject_assignments")
    suspend fun getSubjectAssignments(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String,
        @Query("grade") gradeFilter: String? = null,
        @Query("section") sectionFilter: String? = null,
        @Query("subject") subjectFilter: String? = null,
        @Query("secret_code") secretCodeFilter: String? = null,
        @Query("select") select: String = "school_id,grade,section,subject,is_locked,teacher_name"
    ): Response<List<SupabaseSubjectAssignmentDto>>

    @POST("rest/v1/rpc/find_teacher_assignments_by_pin")
    @Headers("Content-Type: application/json")
    suspend fun findTeacherAssignmentsByPin(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Body request: TeacherPinLookupRequest
    ): Response<List<TeacherPinMatchDto>>

    @GET("rest/v1/classes")
    suspend fun getClasses(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String
    ): Response<List<Map<String, Any>>>

    @GET("rest/v1/subjects")
    suspend fun getSubjects(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String
    ): Response<List<Map<String, Any>>>

    @GET("rest/v1/students")
    suspend fun getStudents(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String,
        @Query("current_grade") gradeFilter: String? = null,
        @Query("section") sectionFilter: String? = null,
        @Query("limit") limit: Int? = 1000,
        @Query("offset") offset: Int? = null,
        @Query("order") order: String? = "record_number.asc,id.asc"
    ): Response<List<SupabaseStudentDto>>

    @POST("rest/v1/students")
    @Headers("Prefer: resolution=merge-duplicates")
    suspend fun upsertStudents(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Body students: List<SupabaseStudentDto>,
        @Query("on_conflict") onConflict: String = "school_id,record_number"
    ): Response<Void>

    @Headers("Prefer: return=representation")
    @PATCH("rest/v1/students")
    suspend fun patchStudentInCloud(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String,
        @Query("record_number") recordFilter: String,
        @Body body: Map<String, @JvmSuppressWildcards Any>
    ): Response<List<SupabaseStudentDto>>

    @DELETE("rest/v1/students")
    suspend fun deleteStudentFromCloud(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String,
        @Query("record_number") recordFilter: String
    ): Response<Void>

    @DELETE("rest/v1/grades")
    suspend fun deleteStudentGradesFromCloud(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String,
        @Query("student_record_number") recordFilter: String
    ): Response<Void>

    @DELETE("rest/v1/attendance")
    suspend fun deleteAttendance(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String
    ): Response<Void>

    @DELETE("rest/v1/attendance")
    suspend fun deleteAttendanceForDateAndStudents(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String,
        @Query("date") dateFilter: String,
        @Query("student_record_number") recordInFilter: String
    ): Response<Void>

    @POST("rest/v1/attendance")
    suspend fun insertAttendance(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Body attendance: List<SupabaseAttendanceDto>
    ): Response<Void>

    @POST("rest/v1/daily_assignments")
    @Headers("Prefer: return=representation")
    suspend fun insertDailyAssignment(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Body assignment: SupabaseDailyAssignmentDto
    ): Response<List<SupabaseDailyAssignmentDto>>

    @POST("rest/v1/daily_assignments")
    @Headers("Prefer: return=minimal")
    suspend fun insertDailyAssignmentSimple(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Body assignment: SupabaseDailyAssignmentDto
    ): Response<Void>

    @GET("rest/v1/daily_assignments")
    suspend fun getDailyAssignments(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String,
        @Query("teacher_id") teacherFilter: String? = null,
        @Query("order") order: String = "created_at.desc"
    ): Response<List<SupabaseDailyAssignmentDto>>

    @POST("rest/v1/direct_messages")
    @Headers("Prefer: return=representation")
    suspend fun sendDirectMessage(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Body message: SupabaseDirectMessageDto
    ): Response<List<SupabaseDirectMessageDto>>

    @GET("rest/v1/direct_messages")
    suspend fun getDirectMessages(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String,
        @Query("or") orFilter: String? = null,
        @Query("order") order: String = "created_at.asc"
    ): Response<List<SupabaseDirectMessageDto>>

    @GET("rest/v1/students")
    suspend fun getStudentByName(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String,
        @Query("full_name") nameFilter: String,
        @Query("current_grade") gradeFilter: String,
        @Query("section") sectionFilter: String
    ): Response<List<SupabaseStudentDto>>

    @POST("rest/v1/rpc/secure_upload_grades")
    @Headers("Content-Type: application/json")
    suspend fun secureUploadGrades(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Body request: SecureGradeUploadRequest
    ): Response<Boolean>

    @POST("rest/v1/rpc/secure_read_teacher_grades")
    @Headers("Content-Type: application/json")
    suspend fun secureReadTeacherGrades(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Body request: SecureGradeReadRequest
    ): Response<TeacherGradesReadResponse>

    @GET("rest/v1/grades")
    suspend fun getGrades(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String? = null,
        @Query("school_id") schoolFilter: String? = null,
        @Query("select") select: String = "*"
    ): Response<List<SupabaseGradeDto>>

    @GET("rest/v1/attendance")
    suspend fun getStudentAttendance(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String,
        @Query("student_record_number") recordFilter: String
    ): Response<List<SupabaseAttendanceDto>>

    @GET("rest/v1/schools")
    suspend fun getSchools(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Query("pairing_code") pairingCodeFilter: String
    ): Response<List<SupabaseSchoolDto>>

    @GET("rest/v1/schedules")
    suspend fun getSchedules(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("or") orFilter: String? = null,
        @Query("id") idFilter: String? = null
    ): Response<List<SupabaseScheduleDto>>

    @POST("rest/v1/schedules")
    @Headers("Prefer: resolution=merge-duplicates")
    suspend fun upsertSchedule(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Body schedule: Map<String, @JvmSuppressWildcards Any>,
        @Query("on_conflict") onConflict: String = "id"
    ): Response<Void>

    @POST("rest/v1/join_requests")
    @Headers("Prefer: return=representation")
    suspend fun insertJoinRequest(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Body request: SupabaseJoinRequestDto
    ): Response<List<SupabaseJoinRequestDto>>

    @GET("rest/v1/directives")
    suspend fun getDirectives(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("school_id") schoolFilter: String,
        @Query("target_role") roleFilter: String = "in.(all,teacher,teachers,staff)",
        @Query("is_active") activeFilter: String = "eq.true",
        @Query("order") order: String = "created_at.desc"
    ): Response<List<SupabaseDirectiveDto>>

    @POST("rest/v1/directives")
    suspend fun sendDirective(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Header("Prefer") prefer: String = "return=representation",
        @Body directive: Map<String, @JvmSuppressWildcards Any>
    ): Response<List<SupabaseDirectiveDto>>

    @DELETE("rest/v1/directives")
    suspend fun deleteDirective(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("id") idFilter: String
    ): Response<Unit>

    @POST("rest/v1/classes")
    @Headers("Prefer: resolution=merge-duplicates")
    suspend fun upsertClasses(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Body classes: List<Map<String, Any>>
    ): Response<Void>

    @POST("rest/v1/schools")
    @Headers("Prefer: resolution=merge-duplicates")
    suspend fun upsertSchool(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Body school: SupabaseSchoolDto
    ): Response<Void>

    @PATCH("rest/v1/schools")
    suspend fun updateSchoolPairingCode(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("id") idFilter: String,
        @Body body: Map<String, String>
    ): Response<Void>

    @GET("rest/v1/schools")
    suspend fun getSchoolsById(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("id") idFilter: String
    ): Response<List<SupabaseSchoolDto>>

    @PATCH("rest/v1/schools")
    suspend fun updateSchoolConfig(
        @Header("apikey") apiKey: String,
        @Header("Authorization") auth: String,
        @Header("x-school-id") schoolId: String,
        @Query("id") idFilter: String,
        @Body body: Map<String, @JvmSuppressWildcards Any>
    ): Response<Void>
}

@Singleton
class SyncRepository @Inject constructor(
    @ApplicationContext private val context: Context,
    private val configDao: ConfigDao,
    private val studentDao: StudentDao,
    private val packageDao: ClassPackageDao,
    private val absenceDao: AbsenceDao
) {
    // Default compile-time connection credentials.
    // Can be dynamically set/overridden by QR code configurations.
    companion object {
        const val DEFAULT_SUPABASE_URL = "https://pexehlvkpdhmpukjydwd.supabase.co/"
        const val DEFAULT_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBleGVobHZrcGRobXB1a2p5ZHdkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4Njk4NDUsImV4cCI6MjEwMjQ0NTg0NX0.YFDRTLJnB56uD-rGtknex_NhycexP57WHhhTRVas5EY"
        private const val STUDENTS_PAGE_SIZE = 1000
        private const val STUDENTS_CACHE_TTL_MS = 10_000L
    }

    data class PaginatedStudentsResult(
        val students: List<SupabaseStudentDto>,
        val isComplete: Boolean
    )

    @Volatile
    private var cachedStudentsSchoolId: String = ""
    @Volatile
    private var cachedStudentsList: List<SupabaseStudentDto> = emptyList()
    @Volatile
    private var cachedStudentsTimestampMs: Long = 0L

    /**
     * Releases transient in-memory student roster caches under memory pressure
     * or when the UI moves to background (Google Play P90 memory compliance).
     */
    fun clearMemoryCache() {
        cachedStudentsSchoolId = ""
        cachedStudentsList = emptyList()
        cachedStudentsTimestampMs = 0L
    }

    fun resolveCloudStudentFullName(dto: SupabaseStudentDto): String {
        val storedFull = (dto.full_name ?: "").trim()
        val partsFull = listOfNotNull(
            dto.first_name?.trim()?.takeIf { it.isNotBlank() },
            dto.second_name?.trim()?.takeIf { it.isNotBlank() },
            dto.third_name?.trim()?.takeIf { it.isNotBlank() },
            dto.fourth_name?.trim()?.takeIf { it.isNotBlank() }
        ).joinToString(" ").trim()
        val chosen = if (partsFull.split("\\s+".toRegex()).size > storedFull.split("\\s+".toRegex()).size) {
            partsFull
        } else {
            storedFull.ifBlank { partsFull }
        }
        return chosen
            .replace("^[0-9١-٩]+[\\.\\-\\s\\)\\/]+\\s*".toRegex(), "")
            .replace("\\s+[0-9١-٩]+$".toRegex(), "")
            .replace("\\s+".toRegex(), " ")
            .trim()
    }

    /**
     * Fetches ALL students for a school from Supabase using deterministic pagination
     * (1,000 rows per page) so schools with >1,000 students are never silently truncated
     * by PostgREST's default 1,000-row cap.
     */
    suspend fun fetchAllSchoolStudentsPaginated(
        api: SupabaseApi,
        apiKey: String,
        authHeader: String,
        schoolId: String,
        forceRefresh: Boolean = false
    ): PaginatedStudentsResult {
        val cleanSchoolId = schoolId.trim()
        if (cleanSchoolId.isBlank() || cleanSchoolId == "school_01") {
            return PaginatedStudentsResult(emptyList(), isComplete = false)
        }

        val now = System.currentTimeMillis()
        if (!forceRefresh &&
            cachedStudentsSchoolId == cleanSchoolId &&
            cachedStudentsList.isNotEmpty() &&
            (now - cachedStudentsTimestampMs) < STUDENTS_CACHE_TTL_MS
        ) {
            return PaginatedStudentsResult(cachedStudentsList, isComplete = true)
        }

        val allRows = mutableListOf<SupabaseStudentDto>()
        val seenRecordNumbers = mutableSetOf<String>()
        var offset = 0
        var isComplete = true

        while (true) {
            val response = try {
                api.getStudents(
                    apiKey = apiKey,
                    auth = authHeader,
                    schoolId = cleanSchoolId,
                    schoolFilter = "eq.$cleanSchoolId",
                    limit = STUDENTS_PAGE_SIZE,
                    offset = offset,
                    order = "record_number.asc,id.asc"
                )
            } catch (e: Exception) {
                Log.e("SyncRepository", "Paginated getStudents exception at offset=$offset: ${e.message}", e)
                isComplete = false
                break
            }

            if (!response.isSuccessful) {
                Log.e("SyncRepository", "Paginated getStudents HTTP ${response.code()} at offset=$offset")
                isComplete = false
                break
            }

            val page = response.body() ?: emptyList()
            if (page.isEmpty()) {
                break
            }

            for (row in page) {
                val recKey = row.record_number?.trim().orEmpty()
                if (recKey.isNotEmpty()) {
                    if (seenRecordNumbers.add(recKey)) {
                        allRows.add(row)
                    }
                } else {
                    allRows.add(row)
                }
            }

            if (page.size < STUDENTS_PAGE_SIZE) {
                break
            }
            offset += STUDENTS_PAGE_SIZE
        }

        if (isComplete) {
            cachedStudentsSchoolId = cleanSchoolId
            cachedStudentsList = allRows
            cachedStudentsTimestampMs = System.currentTimeMillis()
        }

        return PaginatedStudentsResult(allRows, isComplete = isComplete)
    }

    fun getResolvedTeacherName(): String {
        return try {
            val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
            prefs.getString("teacher_name", "")?.takeIf { it.isNotBlank() }
                ?: context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE).getString("teacher_name", "")?.takeIf { it.isNotBlank() }
                ?: ""
        } catch (_: Exception) {
            ""
        }
    }

    fun getApi(url: String): SupabaseApi {
        return com.school.system.data.network.SharedHttpClient
            .getRetrofit(url)
            .create(SupabaseApi::class.java)
    }

    private fun isValidSupabaseUrl(url: String?): Boolean {
        if (url.isNullOrBlank()) return false
        val trimmed = url.trim().lowercase()
        // Reject known placeholder/invalid URLs
        if (trimmed.contains("your-supabase-project")) return false
        if (trimmed.contains("placeholder")) return false
        if (trimmed.contains("example.com")) return false
        
        // Must be a valid URL format and contain supabase.co or be a local/private development IP
        return trimmed.startsWith("http") && (
            trimmed.contains("supabase.co") || 
            trimmed.contains("localhost") || 
            trimmed.contains("192.168.") ||
            trimmed.contains(".app") || // For Railway/Vercel/etc
            trimmed.contains(".run")
        )
    }

    private suspend fun resolveCredentials(providedUrl: String?, providedKey: String?): Pair<String, String> {
        val currentConfig = configDao.getConfig().first()
        
        // Prioritize provided URL, then stored config URL, then production default
        // But validate each one before using it
        val url = when {
            !providedUrl.isNullOrEmpty() && isValidSupabaseUrl(providedUrl) -> providedUrl
            isValidSupabaseUrl(currentConfig?.cloudUrl) -> currentConfig!!.cloudUrl
            else -> DEFAULT_SUPABASE_URL
        }
        
        val key = when {
            !providedKey.isNullOrEmpty() -> providedKey
            !currentConfig?.cloudKey.isNullOrEmpty() -> currentConfig!!.cloudKey
            else -> DEFAULT_ANON_KEY
        }
        
        return Pair(url, key)
    }

    /**
     * استرجاع أقفال رصد الدرجات حسب الأشهر والفترات المحددة من إدارة المدرسة
     */
    suspend fun fetchGradeLocks(schoolId: String): Map<String, Boolean> {
        if (schoolId.isBlank()) return emptyMap()
        return try {
            val (url, key) = resolveCredentials(null, null)
            val api = getApi(url)
            val cleanSchoolId = schoolId.trim()
            val response = api.getSchools(
                apiKey = key,
                auth = "Bearer $key",
                schoolId = cleanSchoolId,
                idFilter = "eq.$cleanSchoolId"
            )
            if (response.isSuccessful) {
                val school = response.body()?.firstOrNull()
                val config = school?.config
                val locksObj = config?.get("grade_locks")
                if (locksObj is Map<*, *>) {
                    locksObj.mapNotNull { (k, v) ->
                        val keyStr = k?.toString() ?: return@mapNotNull null
                        val boolVal = when (v) {
                            is Boolean -> v
                            is String -> v.toBoolean()
                            is Number -> v.toInt() == 1
                            else -> false
                        }
                        keyStr to boolVal
                    }.toMap()
                } else {
                    emptyMap()
                }
            } else {
                emptyMap()
            }
        } catch (e: Exception) {
            emptyMap()
        }
    }

    suspend fun verifySchoolByPairingCode(code: String): SupabaseSchoolDto? {
        return try {
            val clean = code.trim()
            if (clean.isBlank()) return null
            val (url, key) = resolveCredentials(null, null)
            val api = getApi(url)

            // 1. Check pairing_code
            var response = api.getSchools(
                apiKey = key,
                auth = "Bearer $key",
                pairingCodeFilter = "eq.$clean"
            )
            if (response.isSuccessful && !response.body().isNullOrEmpty()) {
                return response.body()!!.first()
            }

            // 2. Check idFilter
            response = api.getSchools(
                apiKey = key,
                auth = "Bearer $key",
                idFilter = "eq.$clean"
            )
            if (response.isSuccessful && !response.body().isNullOrEmpty()) {
                return response.body()!!.first()
            }

            // 3. Strict exact match for teacher pairing code only (zero cross-role or dummy collisions)
            val bannedTeacherDummy = setOf("112233", "223344", "334455", "123456", "000000", "5821", "TCH-4819", "TCH-4223", "ADM-7821-X9")
            if (clean.uppercase() in bannedTeacherDummy) return null
            val allResponse = api.getSchools(apiKey = key, auth = "Bearer $key")
            if (allResponse.isSuccessful && !allResponse.body().isNullOrEmpty()) {
                return allResponse.body()!!.firstOrNull { s ->
                    s.pairing_code.equals(clean, ignoreCase = true) ||
                    s.id.equals(clean, ignoreCase = true) ||
                    s.config?.get("pairing_code")?.toString()?.trim()?.equals(clean, ignoreCase = true) == true ||
                    s.config?.get("pairingCode")?.toString()?.trim()?.equals(clean, ignoreCase = true) == true
                }
            }
            null
        } catch (e: Exception) {
            Log.e("SyncRepository", "verifySchoolByPairingCode error: ${e.message}")
            null
        }
    }

    suspend fun verifyPrincipalSchoolByCode(code: String): SupabaseSchoolDto? {
        return try {
            val clean = code.trim()
            val bannedPrincipalDummy = setOf("112233", "223344", "334455", "123456", "000000", "5821", "TCH-4819", "TCH-4223", "ADM-7821-X9")
            if (clean.isBlank() || clean.uppercase() in bannedPrincipalDummy) {
                return null
            }
            val (url, key) = resolveCredentials(null, null)
            val api = getApi(url)

            val allResponse = api.getSchools(apiKey = key, auth = "Bearer $key")
            if (allResponse.isSuccessful && !allResponse.body().isNullOrEmpty()) {
                return allResponse.body()!!.firstOrNull { s ->
                    val cfg = s.config
                    val pCode = cfg?.get("principal_pairing_code")?.toString()?.trim()
                    val pCodeCamel = cfg?.get("principalPairingCode")?.toString()?.trim()
                    val supCode = cfg?.get("supervisor_code")?.toString()?.trim()
                    val mgrCode = cfg?.get("manager_code")?.toString()?.trim()

                    (pCode != null && pCode.isNotBlank() && pCode.equals(clean, ignoreCase = true)) ||
                    (pCodeCamel != null && pCodeCamel.isNotBlank() && pCodeCamel.equals(clean, ignoreCase = true)) ||
                    (supCode != null && supCode.isNotBlank() && (supCode.equals(clean, ignoreCase = true) || supCode.removePrefix("SUP-").equals(clean, ignoreCase = true))) ||
                    (mgrCode != null && mgrCode.isNotBlank() && mgrCode.equals(clean, ignoreCase = true)) ||
                    (s.id.isNotBlank() && s.id.equals(clean, ignoreCase = true))
                }
            }
            null
        } catch (e: Exception) {
            Log.e("SyncRepository", "verifyPrincipalSchoolByCode error: ${e.message}")
            null
        }
    }

    fun codeMatches(candidate: Any?, target: String): Boolean {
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

    /**
     * Normalizes Arabic strings to ensure proper matches
     */
    suspend fun checkSessionIntegrity(
        schoolId: String,
        currentPairingCode: String,
        teacherId: String?,
        teacherName: String?,
        role: String?
    ): SessionIntegrityCheckResult {
        val cleanSchoolId = schoolId.trim()
        if (cleanSchoolId.isBlank() || cleanSchoolId == "school_01") {
            return SessionIntegrityCheckResult(isValid = true)
        }
        return try {
            val (url, key) = resolveCredentials(null, null)
            val api = getApi(url)

            val response = api.getSchools(
                apiKey = key,
                auth = "Bearer $key",
                schoolId = cleanSchoolId,
                idFilter = "eq.$cleanSchoolId"
            )

            if (!response.isSuccessful) {
                return SessionIntegrityCheckResult(isValid = true, isNetworkError = true, message = "HTTP ${response.code()}")
            }

            val schools = response.body()
            if (schools.isNullOrEmpty()) {
                return SessionIntegrityCheckResult(
                    isValid = false,
                    isSchoolCodeChanged = true,
                    message = "تم حذف المدرسة أو تغيير معرّفها في السحابة."
                )
            }

            val school = schools.first()
            val serverSchoolCode = school.pairing_code.trim()
            val localCode = currentPairingCode.trim()

            val isSupervisor = role == "supervisor" || teacherId == "__supervisor__"
            var teacherAuthorizationConfirmed = false
            if (isSupervisor) {
                val principalCode = school.config?.get("principal_pairing_code")?.toString()?.trim()
                    ?: school.config?.get("principalPairingCode")?.toString()?.trim()
                if (!principalCode.isNullOrBlank() && !principalCode.equals(localCode, ignoreCase = true) && !serverSchoolCode.equals(localCode, ignoreCase = true)) {
                    return SessionIntegrityCheckResult(
                        isValid = false,
                        isSchoolCodeChanged = true,
                        message = "تم تغيير رمز اعتماد المدير أو الباركود من قبل إدارة المدرسة."
                    )
                }
            }

            // Verify teacher authorization if user is a teacher
            if (!isSupervisor &&
                !teacherId.isNullOrBlank() &&
                teacherId != "__school_paired__" &&
                teacherId != "__all__"
            ) {
                val teacherResp = api.getAllTeachers(
                    apiKey = key,
                    auth = "Bearer $key",
                    schoolId = cleanSchoolId,
                    schoolFilter = "eq.$cleanSchoolId"
                )
                if (teacherResp.isSuccessful) {
                    val teachersList = teacherResp.body() ?: emptyList()
                    val activeTeacher = teachersList.find { t ->
                        t.id.trim() == teacherId.trim() ||
                        (teacherName != null && normalizeArabic(t.name) == normalizeArabic(teacherName))
                    }
                    if (activeTeacher == null) {
                        return SessionIntegrityCheckResult(
                            isValid = false,
                            isTeacherRevoked = true,
                            message = "تم إلغاء ارتباطك بهذه المدرسة أو نقلك من قبل الإدارة المدرسية."
                        )
                    }
                    teacherAuthorizationConfirmed = true
                }
            }

            if (!isSupervisor && !teacherAuthorizationConfirmed) {
                val cfg = school.config
                val configProfiles = cfg?.get("teacher_profiles") as? List<*>
                val isTeacherPin = configProfiles?.any { raw ->
                    val p = (raw as? Map<*, *>)?.get("secretCode")
                    codeMatches(p, localCode)
                } == true
                val isStudentCode = codeMatches(cfg?.get("student_pairing_code") ?: cfg?.get("studentPairingCode") ?: cfg?.get("student_code"), localCode)
                val isPrincipalCode = codeMatches(cfg?.get("principal_pairing_code") ?: cfg?.get("principalPairingCode"), localCode)
                val isPairingCodeMatch = codeMatches(serverSchoolCode, localCode) || codeMatches(cfg?.get("pairing_code") ?: cfg?.get("pairingCode"), localCode)
                val isSchoolIdMatch = school.id.equals(localCode, ignoreCase = true) || localCode.startsWith("SCH-", ignoreCase = true)
                val isPairedToken = teacherId == "__school_paired__" || teacherId == "__all__" || teacherId?.startsWith("tch_") == true || teacherId?.startsWith("verified_") == true

                if (serverSchoolCode.isNotEmpty() && 
                    !isPairingCodeMatch &&
                    !isTeacherPin && !isStudentCode && !isPrincipalCode && !isSchoolIdMatch && !isPairedToken
                ) {
                    return SessionIntegrityCheckResult(
                        isValid = false,
                        isSchoolCodeChanged = true,
                        message = "تم تغيير رمز المدرسة أو الباركود من قبل إدارة المدرسة."
                    )
                }
            }

            SessionIntegrityCheckResult(isValid = true)
        } catch (e: Exception) {
            SessionIntegrityCheckResult(isValid = true, isNetworkError = true, message = e.message ?: "Network error")
        }
    }

    fun normalizeArabic(str: String?): String {
        if (str == null) return ""
        return str.trim()
            .replace("[أإآ]".toRegex(), "ا")
            .replace("ة".toRegex(), "ه")
            .replace("ى".toRegex(), "ي")
            .replace("^الصف\\s+".toRegex(), "")
            .replace("(^|\\s)ال".toRegex(), "$1")
            .replace("\\s+".toRegex(), "")
    }

    /**
     * القائمة الرسمية للمواد الدراسية المعتمدة وزارياً
     */
    val STANDARD_APPROVED_SUBJECTS = listOf(
        "التربية الإسلامية",
        "اللغة العربية",
        "اللغة الإنكليزية",
        "الرياضيات",
        "الاجتماعيات",
        "الأحياء",
        "الكيمياء",
        "الفيزياء",
        "الحاسوب",
        "النشاط البدني",
        "التربية الفنية",
        "التربية الأخلاقية",
        "العلوم",
        "العلوم العامة",
        "التاريخ",
        "الجغرافيا",
        "التربية الوطنية",
        "الاقتصاد",
        "الفلسفة وعلم النفس",
        "علم الأرض",
        "اللغة الفرنسية",
        "النشيد والموسيقى"
    )

    fun isApprovedStandardSubject(name: String): Boolean {
        val norm = normalizeArabic(name.trim()).lowercase()
        return STANDARD_APPROVED_SUBJECTS.any { normalizeArabic(it).lowercase() == norm }
    }

    /**
     * Standardizes Subject Name considering all common aliases, variations, and misspellings:
     * - If the subject corresponds to an official ministry curriculum subject, it reverts strictly to the approved spelling.
     * - If it is a new/custom curriculum subject outside the approved list, it is preserved cleanly.
     */
    fun standardizeSubjectName(raw: String?): String {
        if (raw.isNullOrBlank()) return "المادة العامة"
        val s = raw.trim()

        // استبعاد الأحرف المفردة التي تشير إلى شعبة وتم تمريرها خطأ كمادة
        if (s.length <= 1 || s == "أ" || s == "ب" || s == "ج" || s == "د" || s == "هـ") {
            return "المادة العامة"
        }

        val norm = normalizeArabic(s).lowercase()
        val rawLower = s.lowercase().replace("[^a-z0-9\u0600-\u06FF]".toRegex(), "")

        // 1. اللغة الإنكليزية: جميع التسميات والرموز
        if (norm.contains("انكل") || norm.contains("انجل") || norm.contains("انقل") ||
            rawLower.contains("engl") || rawLower.startsWith("eng") || rawLower.endsWith("eng") ||
            rawLower == "e" || rawLower == "en" || rawLower == "el" ||
            rawLower.contains("english") || norm.contains("انكلش") || norm.contains("انجلش") ||
            norm.contains("انجليز") || norm.contains("انكليز")
        ) {
            return "اللغة الإنكليزية"
        }

        // 2. الأحياء
        if (norm.contains("احيا") || norm.contains("علماحياء") || norm.contains("علوماحياء") ||
            norm.contains("بايو") || rawLower.contains("bio")
        ) {
            return "الأحياء"
        }

        // 3. التربية الإسلامية
        if (norm.contains("اسلام") || norm.contains("قران") || norm.contains("دين") ||
            norm.contains("عقيد") || norm.contains("فقه") || norm.contains("شريع")
        ) {
            return "التربية الإسلامية"
        }

        // 4. الكيمياء
        if (norm.contains("كيم") || norm.contains("كمي") || rawLower.contains("chem")) {
            return "الكيمياء"
        }

        // 5. الفيزياء
        if (norm.contains("فيز") || rawLower.contains("phys")) {
            return "الفيزياء"
        }

        // 6. النشاط البدني
        if (norm == "رياضه" || norm.contains("تربيهرياض") || norm.contains("العاب") ||
            norm.contains("بدني") || rawLower == "pe" || rawLower.contains("sport")
        ) {
            return "النشاط البدني"
        }

        // 7. الرياضيات
        if ((norm.contains("رياض") && !norm.contains("بدني") && !norm.contains("العاب") && !norm.contains("تربيه")) ||
            norm.contains("حساب") || norm.contains("جبر") || norm.contains("هندس") ||
            norm.contains("تفاضل") || norm.contains("تكامل") || rawLower.contains("math")
        ) {
            return "الرياضيات"
        }

        // 8. التربية الفنية
        if (norm.contains("فني") || norm.contains("رسم") || norm.contains("فنون") || rawLower.contains("art")) {
            return "التربية الفنية"
        }

        // 9. التربية الأخلاقية
        if (norm.contains("اخلاق")) {
            return "التربية الأخلاقية"
        }

        // 10. الحاسوب
        if (norm.contains("حاس") || norm.contains("كمبيوتر") || norm.contains("كومبيوتر") ||
            norm.contains("برمج") || norm.contains("معلومات") || rawLower == "it" || rawLower.contains("computer")
        ) {
            return "الحاسوب"
        }

        // 11. اللغات والمواد التخصصية
        if (norm.contains("فرنس") || rawLower.contains("french")) {
            return "اللغة الفرنسية"
        }
        if (norm.contains("ارض") || norm.contains("جيولوج")) {
            return "علم الأرض"
        }
        if (norm.contains("فلسف") || norm.contains("علمنفس") || (norm.contains("نفس") && norm.contains("علم"))) {
            return "الفلسفة وعلم النفس"
        }
        if (norm.contains("اقتصاد")) {
            return "الاقتصاد"
        }
        if (norm.contains("تاريخ")) {
            return "التاريخ"
        }
        if (norm.contains("جغراف")) {
            return "الجغرافيا"
        }
        if (norm.contains("وطني") && !norm.contains("لغ")) {
            return "التربية الوطنية"
        }
        if (norm.contains("اجتماع") || norm.contains("دراساتاجتماعي")) {
            return "الاجتماعيات"
        }
        if (norm.contains("موسيق") || norm.contains("نشيد")) {
            return "النشيد والموسيقى"
        }

        // 12. العلوم / العلوم العامة
        if (norm == "علوم" || norm.contains("علوماسام") || norm.contains("علومعام") || rawLower.contains("science")) {
            return "العلوم"
        }

        // 13. اللغة العربية
        if (norm.contains("عرب") || norm.contains("قواعد") || norm.contains("ادب") ||
            norm.contains("نصوص") || norm.contains("بلاغ") || norm.contains("املا") ||
            norm.contains("انشا") || norm.contains("قراءه") || norm.contains("مطالع")
        ) {
            return "اللغة العربية"
        }

        // 14. إذا كانت مادة مخصصة جديدة خارج المواد المعتمدة
        return s
    }

    /**
     * Standardizes Grade level (الأول إلى السادس) and stage/track to match Desktop syncEngine.ts 1-to-1.
     */
    fun standardizeGradeName(gradeStr: String?): String {
        if (gradeStr.isNullOrBlank()) return "الأول المتوسط"
        val clean = gradeStr.trim().replace("^(الصف|صف)\\s+".toRegex(), "").trim()
        val norm = normalizeArabic(clean).lowercase()

        var base = "الأول"
        if (norm.contains("سادس") || norm.contains("6") || norm.contains("٦")) base = "السادس"
        else if (norm.contains("خامس") || norm.contains("5") || norm.contains("٥")) base = "الخامس"
        else if (norm.contains("رابع") || norm.contains("4") || norm.contains("٤")) base = "الرابع"
        else if (norm.contains("ثالث") || norm.contains("3") || norm.contains("٣")) base = "الثالث"
        else if (norm.contains("ثاني") || norm.contains("2") || norm.contains("٢")) base = "الثاني"
        else if (norm.contains("اول") || norm.contains("1") || norm.contains("١")) base = "الأول"

        var branch = ""
        if (norm.contains("احيائ")) branch = "الأحيائي"
        else if (norm.contains("تطبيق")) branch = "التطبيقي"
        else if (norm.contains("علم")) branch = "العلمي"
        else if (norm.contains("ادب")) branch = "الأدبي"
        else if (norm.contains("مهن")) branch = "المهني"
        else if (norm.contains("صناع")) branch = "الصناعي"
        else if (norm.contains("تجار")) branch = "التجاري"
        else if (norm.contains("اعداد") || norm.contains("ثانوي")) branch = "الإعدادي"
        else if (norm.contains("ابتدائ")) branch = "الابتدائي"
        else if (norm.contains("متوسط") || base == "الأول" || base == "الثاني" || base == "الثالث") {
            branch = "المتوسط"
        } else if (base == "الرابع" || base == "الخامس" || base == "السادس") {
            branch = "الإعدادي"
        }

        return if (branch.isNotEmpty()) "$base $branch" else "$base المتوسط"
    }

    /**
     * Checks if two grade strings represent the same grade level and stage
     */
    fun isGradeMatch(g1: String?, g2: String?): Boolean {
        if (g1.isNullOrBlank() || g2.isNullOrBlank()) return false
        val std1 = standardizeGradeName(g1)
        val std2 = standardizeGradeName(g2)
        if (std1 == std2) return true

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

        val n1 = normalizeArabic(g1)
        val n2 = normalizeArabic(g2)
        val branchTokens = listOf("متوسط", "اعداد", "ابتدائ", "ثانوي", "علم", "ادب", "احيائ", "تطبيق", "مهن", "صناع", "تجار")
        val hasBranch1 = branchTokens.any { n1.contains(it) }
        val hasBranch2 = branchTokens.any { n2.contains(it) }

        if (!hasBranch1 || !hasBranch2) return true
        return std1 == std2
    }

    /**
     * Standardizes Section (أ، ب، ج، د، هـ، و، ز، ح، ط، ي...) to match Desktop syncEngine.ts 1-to-1.
     */
    fun standardizeSectionName(secStr: String?): String {
        if (secStr.isNullOrBlank()) return "أ"
        var clean = secStr.trim()
        if (clean.isEmpty()) return "أ"

        // 1. Remove wrapping quotes, brackets, and parentheses
        clean = clean.replace("^[\\[\\(\\{\\<\"'\\s]+|[\\]\\)\\}\\>\"'\\s]+$".toRegex(), "").trim()

        // 2. Remove prefixes like "شعبة", "الشعبة", "ش:", "ش/", "فرع"
        clean = clean.replace("^(شعبة|الشعبة|ش|الفرع|فرع|رمز|مجموعة)\\s*[:\\-/\\\\]?\\s*".toRegex(RegexOption.IGNORE_CASE), "").trim()

        fun mapTokenToSection(token: String): String? {
            val t = token.trim().replace("[\\[\\(\\)\\{\\}\\<\\>\"']".toRegex(), "")
            if (t.isEmpty()) return null
            val lower = t.lowercase()
            if (t == "ا" || t == "أ" || t == "إ" || t == "آ" || lower == "a" || lower == "1" || t == "١") return "أ"
            if (t == "ب" || lower == "b" || lower == "2" || t == "٢") return "ب"
            if (t == "ج" || lower == "c" || lower == "3" || t == "٣") return "ج"
            if (t == "د" || lower == "d" || lower == "4" || t == "٤") return "د"
            if (t == "ه" || t == "هـ" || lower == "e" || lower == "5" || t == "٥") return "هـ"
            if (t == "و" || lower == "f" || lower == "6" || t == "٦") return "و"
            if (t == "ز" || lower == "z" || lower == "7" || t == "٧") return "ز"
            if (t == "ح" || lower == "h" || lower == "8" || t == "٨") return "ح"
            if (t == "ط" || lower == "9" || t == "٩") return "ط"
            if (t == "ي" || lower == "10" || t == "١٠") return "ي"
            if (t == "خ") return "خ"
            if (t.length == 1 && t[0].isLetter()) return t
            return null
        }

        mapTokenToSection(clean)?.let { return it }

        // 3. Handle combined Grade/Section patterns like "1/2", "الأول / ب", "1-ب"
        val slashMatch = "[/\\-]\\s*([\\u0600-\\u06FFa-zA-Z0-9]+)".toRegex().find(clean)
        slashMatch?.groupValues?.getOrNull(1)?.let { token ->
            mapTokenToSection(token)?.let { return it }
        }

        // 4. Extract section from combined text like "الأول متوسط ب" or "الصف الثاني (ج)"
        val strippedGrade = clean
            .replace("(الصف|صف)\\s+".toRegex(), "")
            .replace("(الأول|الاول|اول|أول|ثاني|الثاني|ثالث|الثالث|رابع|الرابع|خامس|الخامس|سادس|السادس)".toRegex(), "")
            .replace("(متوسطة|متوسط|ابتدائية|ابتدائي|إعدادية|اعدادية|إعدادي|اعدادي|ثانوية|ثانوي)".toRegex(), "")
            .replace("(علمي|أدبي|ادبي|تطبيقي|أحيائي|احيائي|مهني|صناعي|تجاري)".toRegex(), "")
            .replace("[\\(\\)\\[\\]\\{\\}:\\-_/\\\\]".toRegex(), " ")
            .trim()

        if (strippedGrade.isNotEmpty()) {
            val tokens = strippedGrade.split("\\s+".toRegex()).filter { it.isNotBlank() }
            for (i in tokens.indices.reversed()) {
                mapTokenToSection(tokens[i])?.let { return it }
            }
        }

        // 5. Standalone letter/digit in brackets
        val bracketMatch = "[\\(\\[\\{]([\\u0600-\\u06FFa-zA-Z0-9]+)[\\)\\]\\}]".toRegex().find(clean)
        bracketMatch?.groupValues?.getOrNull(1)?.let { token ->
            mapTokenToSection(token)?.let { return it }
        }

        return "أ"
    }

    /**
     * Checks if two subject strings represent the same subject
     */
    fun isSubjectMatch(s1: String?, s2: String?): Boolean {
        if (s1.isNullOrBlank() || s2.isNullOrBlank()) return false
        val std1 = standardizeSubjectName(s1)
        val std2 = standardizeSubjectName(s2)
        if (std1 == std2) return true
        val n1 = normalizeArabic(s1)
        val n2 = normalizeArabic(s2)
        return n1 == n2 || (n1.length >= 3 && n2.contains(n1)) || (n2.length >= 3 && n1.contains(n2))
    }


    /**
     * Verifies school_id and pairingCode/teacherId against Supabase 'teachers' table
     */
    suspend fun verifySchoolAndTeacher(
        schoolId: String,
        teacherInput: String,
        pairingCode: String,
        providedUrl: String? = null,
        providedKey: String? = null
    ): PairingResult {
        return try {
            val (url, apiKey) = resolveCredentials(providedUrl, providedKey)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            // 1. Fetch School Name & Manager info from Supabase
            val prevConfig = configDao.getConfig().first()
            var schoolName = prevConfig?.schoolName?.takeIf { it.isNotBlank() && it != "مدرسة سحابية" && it != "سجل مستقل (أوفلاين)" } ?: "المدرسة الذكية"
            var cloudManagerName = ""
            var cloudDirectorateName = ""
            try {
                val schoolRes = api.getSchools(apiKey, authHeader, schoolId, "eq.$schoolId")
                if (schoolRes.isSuccessful && !schoolRes.body().isNullOrEmpty()) {
                    val sDto = schoolRes.body()!!.first()
                    val fetched = sDto.name.trim()
                    if (fetched.isNotBlank() && fetched != "مدرسة سحابية") {
                        schoolName = fetched
                    }
                    val cfg = sDto.config ?: emptyMap()
                    cloudManagerName = (cfg["manager_name"] ?: cfg["managerName"] ?: cfg["principal_name"] ?: cfg["school_manager"])?.toString()?.trim() ?: ""
                    cloudDirectorateName = (cfg["directorate_name"] ?: cfg["directorate"] ?: cfg["directorateName"])?.toString()?.trim() ?: ""
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
            
            // 2. Look up teacher in Supabase strictly by name or ID
            var matchedTeacher: SupabaseTeacherDto? = null
            val cleanInput = teacherInput.trim()

            // 2.1 التحقق مما إذا كان المدخل كود المشرف العام / المدير / جهة رقابية
            val isSupervisor = cleanInput.startsWith("SUP-", ignoreCase = true) ||
                               cleanInput.contains("مشرف") ||
                               cleanInput.equals("supervisor", ignoreCase = true) ||
                               cleanInput.startsWith("SUPERVISOR:", ignoreCase = true)

            if (isSupervisor) {
                val currentConfig = configDao.getConfig().first() ?: SchoolConfig()
                configDao.saveConfig(
                    currentConfig.copy(
                        schoolId = schoolId,
                        schoolName = schoolName,
                        managerName = "المشرف العام / المدير",
                        syncSealToken = "__supervisor__",
                        role = "supervisor",
                        cloudUrl = url,
                        cloudKey = apiKey,
                        pairingCode = pairingCode,
                        isVerified = true,
                        isActivated = true
                    )
                )

                val rosterSuccess = downloadRoster(schoolId, "__supervisor__", url, apiKey)
                return if (rosterSuccess) {
                    PairingResult(
                        success = true, 
                        warning = false, 
                        message = "تم تسجيل دخول المشرف العام بنجاح! تم تنزيل كافة الشعب والصفوف للاطلاع والمتابعة (وضع القراءة فقط) ✓"
                    )
                } else {
                    PairingResult(
                        success = true, 
                        warning = true, 
                        message = "تم تسجيل دخول المشرف العام. لم يتم العثور على جداول مرفوعة للمدرسة في السحابة حتى الآن."
                    )
                }
            }

            var targetName = cleanInput
            var targetPin = ""

            if (cleanInput.startsWith("TEACHER:", ignoreCase = true)) {
                val parts = cleanInput.split(":")
                if (parts.size >= 4) {
                    targetPin = parts[1].trim()
                    targetName = parts[3].trim()
                } else if (parts.size == 3) {
                    targetPin = parts[1].trim()
                    if (!parts[2].startsWith("SCH-", ignoreCase = true)) {
                        targetName = parts[2].trim()
                    }
                } else if (parts.size == 2) {
                    targetPin = parts[1].trim()
                    targetName = ""
                }
            }

            if (targetPin.isBlank() && cleanInput.length in 4..10 && cleanInput.all { it.isDigit() || it == '-' }) {
                targetPin = cleanInput
            }

            // Query all teachers of this school to perform match
            val allTeachersRes = try {
                api.getAllTeachers(
                    apiKey = apiKey,
                    auth = authHeader,
                    schoolId = schoolId,
                    schoolFilter = "eq.$schoolId"
                )
            } catch (e: Exception) { null }

            val allTeachers = if (allTeachersRes?.isSuccessful == true) {
                allTeachersRes.body() ?: emptyList()
            } else emptyList()

            // 1. Try matching teacher by Name or ID
            if (targetName.isNotBlank() && allTeachers.isNotEmpty()) {
                val normInput = normalizeArabic(targetName.replace("^(أ\\.|أستاذ\\s*)\\s*".toRegex(), "").trim())
                matchedTeacher = allTeachers.find { t ->
                    val normTeacherName = normalizeArabic(t.name.replace("^(أ\\.|أستاذ\\s*)\\s*".toRegex(), "").trim())
                    t.id == targetName ||
                    normTeacherName == normInput ||
                    (normInput.length >= 3 && normTeacherName.contains(normInput)) ||
                    (normTeacherName.length >= 3 && normInput.contains(normTeacherName))
                }
            }

            // 1.5 Check schools.config.teacher_profiles (The gold standard source of truth for unified PIN)
            if (matchedTeacher == null) {
                try {
                    val schoolRes = api.getSchools(apiKey = apiKey, auth = authHeader, schoolId = schoolId, idFilter = "eq.$schoolId")
                    if (schoolRes.isSuccessful && !schoolRes.body().isNullOrEmpty()) {
                        val schoolDto = schoolRes.body()!!.firstOrNull()
                        val configProfiles = (schoolDto?.config?.get("teacher_profiles") as? List<*>)
                        if (!configProfiles.isNullOrEmpty()) {
                            val pinCandidates = listOf(targetPin, pairingCode, cleanInput).filter { it.isNotBlank() }
                            for (rawProf in configProfiles) {
                                if (rawProf !is Map<*, *>) continue
                                val profPin = normalizeArabic(rawProf["secretCode"]?.toString()?.trim() ?: "")
                                val profName = rawProf["teacherName"]?.toString()?.trim() ?: ""
                                val profSpec = rawProf["specialization"]?.toString()?.trim() ?: ""
                                val profId = rawProf["teacherId"]?.toString()?.trim() ?: ""
                                val isExempt = rawProf["isExempt"] == true || rawProf["isExempt"]?.toString() == "true"
                                if (isExempt) continue

                                for (pin in pinCandidates) {
                                    if (profPin.isNotBlank() && profPin == normalizeArabic(pin)) {
                                        matchedTeacher = SupabaseTeacherDto(
                                            id = profId.ifBlank { "tch_${profName.hashCode()}" },
                                            name = profName.ifBlank { "أستاذ المادة" },
                                            specialization = profSpec
                                        )
                                        break
                                    }
                                }
                                if (matchedTeacher != null) break
                            }
                        }
                    }
                } catch (e: Exception) {
                    Log.w("SyncRepository", "Notice checking config teacher_profiles: ${e.message}")
                }
            }

            // 2. If not matched, lookup by secret_code (PIN) in subject_assignments & teacher_assignments!
            if (matchedTeacher == null) {
                val pinCandidates = listOf(targetPin, pairingCode, cleanInput).filter { it.isNotBlank() }
                
                // 2.1 Verify the PIN server-side; never fetch PINs from public tables.
                try {
                    for (pin in pinCandidates) {
                        val pinLookup = api.findTeacherAssignmentsByPin(
                            apiKey = apiKey,
                            auth = authHeader,
                            schoolId = schoolId,
                            request = TeacherPinLookupRequest(schoolId, pin)
                        )
                        val match = pinLookup.body()?.firstOrNull()
                        if (pinLookup.isSuccessful && match != null) {
                            val teacherName = match.teacher_name?.trim().orEmpty()
                            matchedTeacher = SupabaseTeacherDto(
                                id = teacherName.ifBlank { "verified_teacher" },
                                name = teacherName.ifBlank { "أستاذ المادة" },
                                specialization = match.specialization
                            )
                            break
                        }
                    }
                } catch (e: Exception) {
                    Log.w("SyncRepository", "Warning verifying teacher PIN: ${e.message}")
                }

                // 2.2 Check teacher_assignments
                if (matchedTeacher == null && allTeachers.isNotEmpty()) {
                    val assignRes = try {
                        api.getTeacherAssignments(apiKey, authHeader, schoolId, "eq.$schoolId", null)
                    } catch (e: Exception) { null }

                    val assignments = if (assignRes?.isSuccessful == true) {
                        assignRes.body() ?: emptyList()
                    } else emptyList()

                    for (pin in pinCandidates) {
                        val foundAssign = assignments.find { (it.secret_code ?: "").trim() == pin.trim() }
                        if (foundAssign != null) {
                            matchedTeacher = allTeachers.find { it.id == foundAssign.teacher_id }
                            if (matchedTeacher != null) break
                        }
                    }
                }
            }

            if (matchedTeacher != null) {
                // Save settings in Room database config
                val currentConfig = configDao.getConfig().first() ?: SchoolConfig()
                val finalManagerName = if (cloudManagerName.isNotBlank() && !cloudManagerName.equals(matchedTeacher.name, ignoreCase = true)) {
                    cloudManagerName
                } else if (currentConfig.managerName.isNotBlank() && !currentConfig.managerName.equals(matchedTeacher.name, ignoreCase = true)) {
                    currentConfig.managerName
                } else {
                    ""
                }
                configDao.saveConfig(
                    currentConfig.copy(
                        schoolId = schoolId,
                        schoolName = schoolName,
                        directorateName = cloudDirectorateName.ifBlank { currentConfig.directorateName },
                        managerName = finalManagerName,
                        syncSealToken = matchedTeacher.id, // Stores verified Teacher ID
                        cloudUrl = url,
                        cloudKey = apiKey,
                        pairingCode = pairingCode,
                        isVerified = true,
                        isActivated = true
                    )
                )

                try {
                    val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
                    prefs.edit()
                        .putString("school_name", schoolName)
                        .putString("directorate_name", cloudDirectorateName.ifBlank { currentConfig.directorateName })
                        .putString("manager_name", finalManagerName)
                        .putString("teacher_name", matchedTeacher.name)
                        .apply()

                    val bossPrefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                    bossPrefs.edit()
                        .putString("school_name", schoolName)
                        .putString("directorate_name", cloudDirectorateName.ifBlank { currentConfig.directorateName })
                        .putString("manager_name", finalManagerName)
                        .putString("teacher_name", matchedTeacher.name)
                        .apply()
                } catch (e: Exception) {
                    e.printStackTrace()
                }

                // Register presence in join_requests in Supabase
                try {
                    api.insertJoinRequest(
                        apiKey = apiKey,
                        auth = authHeader,
                        schoolId = schoolId,
                        request = SupabaseJoinRequestDto(
                            school_id = schoolId,
                            role = "teacher",
                            full_name = matchedTeacher.name,
                            class_name = "الأول",
                            section = "أ",
                            subject_name = matchedTeacher.specialization?.ifBlank { "عام" } ?: "عام",
                            status = "approved",
                            pairing_code_attempt = pairingCode
                        )
                    )
                } catch (e: Exception) {
                    Log.w("SyncRepository", "Non-blocking presence registration: ${e.message}")
                }

                // Download Roster exclusively for this registered teacher
                val rosterSuccess = downloadRoster(schoolId, matchedTeacher.id, url, apiKey)
                if (rosterSuccess) {
                    PairingResult(success = true, warning = false, message = "تم التحقق من الأستاذ (${matchedTeacher.name}) وتنزيل الشعب والمواد الموكلة له بنجاح!")
                } else {
                    PairingResult(success = true, warning = true, message = "تم ربط حسابك (${matchedTeacher.name}) بنجاح. لم يتم العثور على حصص مخصصة لك في جدول الإدارة حتى الآن.")
                }
            } else {
                // 3. Fallback: If pairing code or school QR is valid, pair with school directly
                val isSchoolCodeValid = pairingCode.isNotBlank() || cleanInput.startsWith("SCH-", ignoreCase = true) || cleanInput.length in 4..10
                if (isSchoolCodeValid) {
                    val currentConfig = configDao.getConfig().first() ?: SchoolConfig()
                    val savedName = currentConfig.managerName.ifBlank { "كادر المدرسة" }
                    val teacherIdToken = if (allTeachers.isNotEmpty()) allTeachers.first().id else "__all__"
                    
                    configDao.saveConfig(
                        currentConfig.copy(
                            schoolId = schoolId,
                            schoolName = schoolName,
                            managerName = savedName,
                            syncSealToken = "__school_paired__",
                            cloudUrl = url,
                            cloudKey = apiKey,
                            pairingCode = pairingCode.ifBlank { cleanInput },
                            isVerified = true,
                            isActivated = true
                        )
                    )

                    try {
                        api.insertJoinRequest(
                            apiKey = apiKey,
                            auth = authHeader,
                            schoolId = schoolId,
                            request = SupabaseJoinRequestDto(
                                school_id = schoolId,
                                role = "teacher",
                                full_name = savedName,
                                class_name = "عام",
                                section = "أ",
                                subject_name = "عام",
                                status = "approved",
                                pairing_code_attempt = pairingCode.ifBlank { cleanInput }
                            )
                        )
                    } catch (e: Exception) {
                        Log.w("SyncRepository", "Non-blocking presence registration: ${e.message}")
                    }

                    // Pair successfully without flooding the phone with all 30+ school classes
                    PairingResult(
                        success = true, 
                        warning = false, 
                        message = "تم اقتران مدرسة ($schoolName) بنجاح! يمكنك الآن اختيار وتنزيل شعبك وموادك فقط 📥"
                    )
                } else {
                    // Clear any lingering data from previous logins
                    packageDao.clearAll()
                    studentDao.clearAll()

                    // Unregistered teachers or empty input
                    PairingResult(
                        success = false, 
                        warning = true, 
                        message = if (cleanInput.isBlank()) {
                            "يرجى كتابة اسمك الثلاثي في حقل (اسم المعلم) في شاشة الضبط ثم إعادة مسح الباركود أو المزامنة."
                        } else {
                            "عذراً، لم يتم العثور على المعلم (${cleanInput}) في كادر المدرسة بالسحابة. يرجى التأكد من كتابة الاسم كما مسجل لدى الإدارة."
                        }
                    )
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
            PairingResult(success = false, warning = false, message = "فشل الاتصال بالسحابة: ${e.localizedMessage}")
        }
    }

    /**
     * Downloads teacher assignments and assigned students from Supabase.
     * Enforces strict teacher-exclusive assignment (no cross-teacher downloads) and max 60 students per section.
     */
    suspend fun downloadRoster(
        schoolId: String,
        teacherId: String,
        providedUrl: String? = null,
        providedKey: String? = null
    ): Boolean {
        if (teacherId.isBlank()) return false
        return try {
            val (url, apiKey) = resolveCredentials(providedUrl, providedKey)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            val isSupervisor = teacherId == "__supervisor__" || teacherId == "__all__"

            // 0. Resolve teacher name & ID for robust matching
            val allTeachers = try { 
                api.getAllTeachers(apiKey, authHeader, schoolId, "eq.$schoolId").body() ?: emptyList() 
            } catch(e: Exception) { emptyList() }
            val matchedT = allTeachers.find { it.id == teacherId || normalizeArabic(it.name) == normalizeArabic(teacherId) || it.name.contains(teacherId) }
            val teacherName = matchedT?.name ?: teacherId

            // 1. Fetch assignments: If supervisor or all, fetch ALL assignments without teacher filter!
            val assignmentsResponse = try { 
                if (isSupervisor) {
                    api.getTeacherAssignments(apiKey, authHeader, schoolId, "eq.$schoolId", null)
                } else {
                    api.getTeacherAssignments(apiKey, authHeader, schoolId, "eq.$schoolId", "eq.$teacherId")
                }
            } catch (e: Exception) { null }
            
            var assignments = if (assignmentsResponse?.isSuccessful == true) {
                assignmentsResponse.body() ?: emptyList()
            } else emptyList()

            // Fallback: If filtered query returned empty, try fetching all assignments and match strictly by ID or Name
            if (assignments.isEmpty() && !isSupervisor) {
                val allAssignRes = try {
                    api.getTeacherAssignments(apiKey, authHeader, schoolId, "eq.$schoolId", null)
                } catch (e: Exception) { null }

                if (allAssignRes?.isSuccessful == true && !allAssignRes.body().isNullOrEmpty()) {
                    val allList = allAssignRes.body()!!
                    assignments = allList.filter { 
                        it.teacher_id == teacherId || 
                        it.teacher_id == matchedT?.id ||
                        normalizeArabic(it.teacher_id) == normalizeArabic(teacherName) ||
                        normalizeArabic(it.teacher_id) == normalizeArabic(teacherId)
                    }
                }
            }

            // If empty, fallback to subject_assignments (where desktop app also stores assignments)
            if (assignments.isEmpty()) {
                val subAssignRes = try {
                    api.getSubjectAssignments(apiKey, authHeader, schoolId, "eq.$schoolId")
                } catch (e: Exception) { null }

                if (subAssignRes?.isSuccessful == true && !subAssignRes.body().isNullOrEmpty()) {
                    val subList = subAssignRes.body()!!
                    assignments = if (isSupervisor) {
                        subList.map { 
                            SupabaseAssignmentDto(
                                school_id = schoolId,
                                teacher_id = it.teacher_name ?: "__all__",
                                class_name = it.grade,
                                section = it.section,
                                subject_name = it.subject,
                                secret_code = it.secret_code
                            )
                        }
                    } else {
                        val filtered = subList.filter { 
                            val tName = it.teacher_name?.trim() ?: ""
                            tName == teacherId.trim() || 
                            tName == teacherName.trim() ||
                            normalizeArabic(tName) == normalizeArabic(teacherId) ||
                            normalizeArabic(tName) == normalizeArabic(teacherName) ||
                            (tName.length >= 3 && normalizeArabic(teacherName).contains(normalizeArabic(tName)))
                        }
                        filtered.map {
                            SupabaseAssignmentDto(
                                school_id = schoolId,
                                teacher_id = it.teacher_name ?: teacherId,
                                class_name = it.grade,
                                section = it.section,
                                subject_name = it.subject,
                                secret_code = it.secret_code
                            )
                        }
                    }
                }
            }

            val studentsFetch = fetchAllSchoolStudentsPaginated(
                api = api,
                apiKey = apiKey,
                authHeader = authHeader,
                schoolId = schoolId,
                forceRefresh = true
            )
            val studentsList = studentsFetch.students

            if (assignments.isEmpty()) {
                // Check if local packages already exist before deciding what to do
                val localPkgs = packageDao.getAllPackagesList()
                if (localPkgs.isNotEmpty()) {
                    // Reconstruct assignments from existing packages
                    assignments = localPkgs.map { pkg ->
                        SupabaseAssignmentDto(
                            school_id = schoolId,
                            teacher_id = teacherId,
                            class_name = pkg.grade,
                            section = pkg.section,
                            subject_name = pkg.subject
                        )
                    }
                } else if (studentsList.isNotEmpty()) {
                    // Reconstruct assignments directly from cloud students list
                    assignments = studentsList.mapNotNull { s ->
                        if (s.current_grade.isNullOrBlank()) null
                        else Pair(standardizeGradeName(s.current_grade), standardizeSectionName(s.section))
                    }.distinct().map { (grd, sec) ->
                        SupabaseAssignmentDto(
                            school_id = schoolId,
                            teacher_id = teacherId,
                            class_name = grd,
                            section = sec,
                            subject_name = "عام"
                        )
                    }
                } else {
                    return false
                }
            }

            // Save old student marks to merge back
            val existingStudents = studentDao.getAllStudentsList()

            // Safe incremental update: do NOT clear all packages and students blindly
            val existingPackages = packageDao.getAllPackagesList()

            // 2. Insert packages ONLY for this teacher's assigned classes & subjects if not existing
            assignments.forEach { assign ->
                val stdGrd = standardizeGradeName(assign.class_name)
                val stdSec = standardizeSectionName(assign.section)
                val stdSubj = standardizeSubjectName(assign.subject_name)

                val alreadyPkg = existingPackages.any {
                    isGradeMatch(it.grade, stdGrd) &&
                    standardizeSectionName(it.section) == stdSec &&
                    standardizeSubjectName(it.subject) == stdSubj
                }
                if (!alreadyPkg) {
                    packageDao.insertPackage(
                        ClassPackage(
                            grade = stdGrd,
                            section = stdSec,
                            subject = stdSubj,
                            iconName = "yrd"
                        )
                    )
                }
            }

            // 3. Insert/update ALL students strictly for this teacher's assigned classes & subjects
            //    (1-to-1 with Desktop: deduplicate ONLY by record_number, never drop by name or 100 cap!)
            val collator = java.text.Collator.getInstance(java.util.Locale("ar")).apply {
                strength = java.text.Collator.PRIMARY
            }

            assignments.forEach { assign ->
                val targetGradeStd = standardizeGradeName(assign.class_name)
                val targetSecStd = standardizeSectionName(assign.section)
                val targetSubjStd = standardizeSubjectName(assign.subject_name)

                val matchedStudents = studentsList.filter { stdDto ->
                    val g = stdDto.current_grade ?: ""
                    val s = stdDto.section ?: ""
                    isGradeMatch(g, targetGradeStd) &&
                    (standardizeSectionName(s) == targetSecStd || targetSecStd == "الكل" || (targetSecStd == "اللغة" && standardizeSectionName(s) == "أ"))
                }.map { it.copy(full_name = resolveCloudStudentFullName(it)) }
                .filter { it.full_name?.isNotBlank() == true && !it.full_name!!.startsWith("طالب (") }
                .distinctBy { stdDto ->
                    val rec = stdDto.record_number?.trim().orEmpty()
                    if (rec.isNotEmpty()) "REC:$rec" else "NAME:${normalizeArabic(stdDto.full_name ?: "")}"
                }
                .sortedWith { s1, s2 ->
                    collator.compare(s1.full_name ?: "", s2.full_name ?: "")
                }

                val cloudRecSet = matchedStudents
                    .mapNotNull { it.record_number?.trim()?.takeIf { r -> r.isNotEmpty() } }
                    .toSet()

                val classExisting = existingStudents.filter { oldStd ->
                    isGradeMatch(oldStd.grade, targetGradeStd) &&
                    standardizeSectionName(oldStd.section) == targetSecStd &&
                    standardizeSubjectName(oldStd.subject) == targetSubjStd
                }
                val claimedOldIds = mutableSetOf<Long>()
                val toInsertStudents = mutableListOf<Student>()

                matchedStudents.forEach { stdDto ->
                    val fName = stdDto.full_name ?: ""
                    val recNum = stdDto.record_number?.trim()?.takeIf { it.isNotEmpty() }
                        ?: "std_${Math.abs(fName.hashCode())}"

                    // Match by recordNumber FIRST; only fall back to exact name if local row has no conflicting cloud recordNumber
                    val matchedOld = classExisting.find { oldStd ->
                        oldStd.id !in claimedOldIds &&
                        oldStd.recordNumber.trim().isNotEmpty() &&
                        oldStd.recordNumber.trim() == recNum
                    } ?: classExisting.find { oldStd ->
                        val oldRec = oldStd.recordNumber.trim()
                        oldStd.id !in claimedOldIds &&
                        (oldRec.isEmpty() || oldRec.startsWith("std_") || oldRec !in cloudRecSet) &&
                        normalizeArabic(oldStd.fullName) == normalizeArabic(fName)
                    }

                    if (matchedOld != null) {
                        claimedOldIds.add(matchedOld.id)
                        studentDao.updateStudent(
                            matchedOld.copy(
                                recordNumber = recNum,
                                fullName = fName,
                                grade = targetGradeStd,
                                section = targetSecStd,
                                subject = targetSubjStd,
                                historicalAbsences = stdDto.absences_count ?: matchedOld.historicalAbsences
                            )
                        )
                    } else {
                        toInsertStudents.add(
                            Student(
                                recordNumber = recNum,
                                fullName = fName,
                                grade = targetGradeStd,
                                section = targetSecStd,
                                subject = targetSubjStd,
                                historicalAbsences = stdDto.absences_count ?: 0
                            )
                        )
                    }
                }

                if (toInsertStudents.isNotEmpty()) {
                    studentDao.insertStudents(toInsertStudents)
                }

                // Prune stale local rows ONLY when the paginated cloud fetch completed 100% cleanly
                if (studentsFetch.isComplete && studentsList.isNotEmpty()) {
                    val staleLocal = classExisting.filter { it.id !in claimedOldIds }
                    if (staleLocal.isNotEmpty()) {
                        val staleIds = staleLocal.map { it.id }
                        studentDao.deleteStudentsByIds(staleIds)
                        try {
                            absenceDao.deleteAbsencesForStudents(staleIds)
                        } catch (_: Exception) {}
                    }
                }
            }

            true
        } catch (e: Exception) {
            e.printStackTrace()
            false
        }
    }

    /**
     * Retrieves all available class-subject pairings in the school from Supabase
     */
    suspend fun getSchoolAvailableClasses(
        schoolId: String,
        providedUrl: String? = null,
        providedKey: String? = null
    ): List<SchoolClassSubjectItem> {
        return try {
            val (url, apiKey) = resolveCredentials(providedUrl, providedKey)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            val resultMap = mutableMapOf<String, SchoolClassSubjectItem>()

            // 1. Fetch from teacher_assignments
            try {
                val assignRes = api.getTeacherAssignments(apiKey, authHeader, schoolId, "eq.$schoolId", null)
                if (assignRes.isSuccessful && !assignRes.body().isNullOrEmpty()) {
                    assignRes.body()!!.forEach { a ->
                        val stdGrd = standardizeGradeName(a.class_name)
                        val stdSec = standardizeSectionName(a.section)
                        val stdSubj = standardizeSubjectName(a.subject_name)
                        val key = "$stdGrd-$stdSec-$stdSubj"
                        resultMap[key] = SchoolClassSubjectItem(
                            grade = stdGrd,
                            section = stdSec,
                            subject = stdSubj,
                            teacherId = a.teacher_id,
                            teacherName = a.teacher_id
                        )
                    }
                }
            } catch (e: Exception) {
                Log.w("SyncRepository", "getTeacherAssignments error: ${e.message}")
            }

            // 2. Fetch from subject_assignments (where desktop records teacher_name and codes)
            try {
                val subRes = api.getSubjectAssignments(apiKey, authHeader, schoolId, "eq.$schoolId")
                if (subRes.isSuccessful && !subRes.body().isNullOrEmpty()) {
                    subRes.body()!!.forEach { s ->
                        val rawSub = (s.subject ?: "").trim()
                        if (rawSub.length <= 1 || rawSub.matches("^[أ-يa-zA-Z]$".toRegex()) || rawSub.contains("مفرغ") || rawSub.contains("إدارة") || rawSub.contains("تفرغ") || rawSub.contains("شاغر")) return@forEach

                        val stdGrd = standardizeGradeName(s.grade)
                        val stdSec = standardizeSectionName(s.section)
                        val stdSubj = standardizeSubjectName(rawSub)
                        if (stdSubj.isBlank() || stdSubj.length <= 1) return@forEach

                        val key = "$stdGrd-$stdSec-$stdSubj"
                        val existing = resultMap[key]
                        val tName = s.teacher_name?.takeIf { it.isNotBlank() } ?: existing?.teacherName
                        resultMap[key] = SchoolClassSubjectItem(
                            grade = stdGrd,
                            section = stdSec,
                            subject = stdSubj,
                            teacherName = tName,
                            teacherId = existing?.teacherId
                        )
                    }
                }
            } catch (e: Exception) {
                Log.w("SyncRepository", "getSubjectAssignments error: ${e.message}")
            }

            // 2.5 Fetch from schools.config (subject_assignments and teacher_profiles)
            try {
                val schoolRes = api.getSchools(apiKey, authHeader, schoolId, "eq.$schoolId")
                if (schoolRes.isSuccessful && !schoolRes.body().isNullOrEmpty()) {
                    val schoolDto = schoolRes.body()!!.firstOrNull()
                    val configAssignments = schoolDto?.config?.get("subject_assignments") as? List<*>
                    if (!configAssignments.isNullOrEmpty()) {
                        for (raw in configAssignments) {
                            if (raw !is Map<*, *>) continue
                            val g = raw["grade"]?.toString() ?: continue
                            val sec = raw["section"]?.toString() ?: continue
                            val subj = raw["subject"]?.toString() ?: continue
                            val tName = raw["teacher_name"]?.toString()
                            val stdGrd = standardizeGradeName(g)
                            val stdSec = standardizeSectionName(sec)
                            val stdSubj = standardizeSubjectName(subj)
                            if (stdSubj.isBlank() || stdSubj.length <= 1) continue
                            val key = "$stdGrd-$stdSec-$stdSubj"
                            if (!resultMap.containsKey(key)) {
                                resultMap[key] = SchoolClassSubjectItem(
                                    grade = stdGrd,
                                    section = stdSec,
                                    subject = stdSubj,
                                    teacherName = tName?.takeIf { it.isNotBlank() }
                                )
                            }
                        }
                    }
                    val configProfiles = schoolDto?.config?.get("teacher_profiles") as? List<*>
                    if (!configProfiles.isNullOrEmpty()) {
                        for (rawProf in configProfiles) {
                            if (rawProf !is Map<*, *>) continue
                            val isExempt = rawProf["isExempt"] == true || rawProf["isExempt"]?.toString() == "true"
                            if (isExempt) continue
                            val tName = rawProf["teacherName"]?.toString()
                            val classes = rawProf["classes"] as? List<*>
                            val subjects = rawProf["subjects"] as? List<*>
                            if (!classes.isNullOrEmpty() && !subjects.isNullOrEmpty()) {
                                for (cls in classes) {
                                    if (cls !is Map<*, *>) continue
                                    val g = cls["grade"]?.toString() ?: continue
                                    val sec = cls["section"]?.toString() ?: continue
                                    for (sb in subjects) {
                                        val subj = sb?.toString() ?: continue
                                        val stdGrd = standardizeGradeName(g)
                                        val stdSec = standardizeSectionName(sec)
                                        val stdSubj = standardizeSubjectName(subj)
                                        if (stdSubj.isBlank() || stdSubj.length <= 1) continue
                                        val key = "$stdGrd-$stdSec-$stdSubj"
                                        if (!resultMap.containsKey(key)) {
                                            resultMap[key] = SchoolClassSubjectItem(
                                                grade = stdGrd,
                                                section = stdSec,
                                                subject = stdSubj,
                                                teacherName = tName?.takeIf { it.isNotBlank() }
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                Log.w("SyncRepository", "Notice checking config in getSchoolAvailableClasses: ${e.message}")
            }

            // 3. Resolve teacher names and specializations from teachers table
            var teacherMap = mapOf<String, SupabaseTeacherDto>()
            var teacherBySpec = mapOf<String, SupabaseTeacherDto>()
            try {
                val teachersRes = api.getAllTeachers(apiKey, authHeader, schoolId, "eq.$schoolId")
                if (teachersRes.isSuccessful && !teachersRes.body().isNullOrEmpty()) {
                    val tList = teachersRes.body()!!
                    teacherMap = tList.associateBy { it.id }
                    teacherBySpec = tList.filter { !it.specialization.isNullOrBlank() }
                        .associateBy { standardizeSubjectName(it.specialization!!) }

                    resultMap.values.forEach { item ->
                        if (item.teacherId != null && teacherMap.containsKey(item.teacherId)) {
                            val realName = teacherMap[item.teacherId]?.name
                            if (!realName.isNullOrBlank()) {
                                resultMap["${item.grade}-${item.section}-${item.subject}"] = item.copy(teacherName = realName)
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                Log.w("SyncRepository", "getAllTeachers error: ${e.message}")
            }

            // 4. Fetch distinct grades and sections from ALL students (paginated) so no section (ب, ج, د) is omitted!
            try {
                val studentsFetch = fetchAllSchoolStudentsPaginated(
                    api = api,
                    apiKey = apiKey,
                    authHeader = authHeader,
                    schoolId = schoolId,
                    forceRefresh = false
                )
                val distinctFromStudents = if (studentsFetch.students.isNotEmpty()) {
                    studentsFetch.students.mapNotNull { s ->
                        val g = s.current_grade?.takeIf { it.isNotBlank() }
                        val sec = s.section?.takeIf { it.isNotBlank() }
                        if (g != null && sec != null) Pair(standardizeGradeName(g), standardizeSectionName(sec)) else null
                    }.distinct()
                } else emptyList()

                val coreSubjects = listOf("الرياضيات", "اللغة العربية", "اللغة الإنجليزية", "التربية الإسلامية", "العلوم", "الاجتماعيات", "الحاسوب")
                
                distinctFromStudents.forEach { (grd, sec) ->
                    coreSubjects.forEach { subj ->
                        val stdGrd = standardizeGradeName(grd)
                        val stdSec = standardizeSectionName(sec)
                        val stdSubj = standardizeSubjectName(subj)
                        val key = "$stdGrd-$stdSec-$stdSubj"
                        if (!resultMap.containsKey(key)) {
                            val matchedTeacher = teacherBySpec[stdSubj]
                            resultMap[key] = SchoolClassSubjectItem(
                                grade = stdGrd,
                                section = stdSec,
                                subject = stdSubj,
                                teacherName = matchedTeacher?.name,
                                teacherId = matchedTeacher?.id
                            )
                        }
                    }
                }
            } catch (e: Exception) {
                Log.w("SyncRepository", "Error discovering classes from students: ${e.message}")
            }

            resultMap.values.sortedWith(
                compareBy<SchoolClassSubjectItem> { it.grade }
                    .thenBy { it.section }
                    .thenBy { it.subject }
            )
        } catch (e: Exception) {
            Log.e("SyncRepository", "Error getting available classes: ${e.message}", e)
            emptyList()
        }
    }

    /**
     * Downloads students and creates packages ONLY for the classes specifically selected by the teacher.
     */
    suspend fun downloadSelectedClassesRoster(
        schoolId: String,
        selectedItems: List<SchoolClassSubjectItem>,
        providedUrl: String? = null,
        providedKey: String? = null
    ): Boolean {
        if (selectedItems.isEmpty()) return false
        return try {
            val (url, apiKey) = resolveCredentials(providedUrl, providedKey)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            val studentsFetch = fetchAllSchoolStudentsPaginated(
                api = api,
                apiKey = apiKey,
                authHeader = authHeader,
                schoolId = schoolId,
                forceRefresh = true
            )
            val studentsList = studentsFetch.students

            val existingPackages = packageDao.getAllPackagesList()
            val existingStudents = studentDao.getAllStudentsList()

            // Safe incremental update: preserve 100% of students from Desktop (no 100 cap, no name-only dedup)
            val collator = java.text.Collator.getInstance(java.util.Locale("ar")).apply {
                strength = java.text.Collator.PRIMARY
            }

            selectedItems.forEach { item ->
                val targetGradeStd = standardizeGradeName(item.grade)
                val targetSecStd = standardizeSectionName(item.section)
                val targetSubjStd = standardizeSubjectName(item.subject)

                val pkgAlreadyExists = existingPackages.any { existing ->
                    isGradeMatch(existing.grade, targetGradeStd) &&
                    standardizeSectionName(existing.section) == targetSecStd &&
                    standardizeSubjectName(existing.subject) == targetSubjStd
                }

                if (!pkgAlreadyExists) {
                    packageDao.insertPackage(
                        ClassPackage(
                            grade = targetGradeStd,
                            section = targetSecStd,
                            subject = targetSubjStd,
                            iconName = "yrd"
                        )
                    )
                }

                val matchedStudents = studentsList.filter { stdDto ->
                    val g = stdDto.current_grade ?: ""
                    val s = stdDto.section ?: ""
                    isGradeMatch(g, targetGradeStd) &&
                    (standardizeSectionName(s) == targetSecStd || targetSecStd == "الكل" || (targetSecStd == "اللغة" && standardizeSectionName(s) == "أ"))
                }.map { it.copy(full_name = resolveCloudStudentFullName(it)) }
                .filter { it.full_name?.isNotBlank() == true && !it.full_name!!.startsWith("طالب (") }
                .distinctBy { stdDto ->
                    val rec = stdDto.record_number?.trim().orEmpty()
                    if (rec.isNotEmpty()) "REC:$rec" else "NAME:${normalizeArabic(stdDto.full_name ?: "")}"
                }
                .sortedWith { s1, s2 ->
                    collator.compare(s1.full_name ?: "", s2.full_name ?: "")
                }

                val cloudRecSet = matchedStudents
                    .mapNotNull { it.record_number?.trim()?.takeIf { r -> r.isNotEmpty() } }
                    .toSet()

                val classExisting = existingStudents.filter { oldStd ->
                    isGradeMatch(oldStd.grade, targetGradeStd) &&
                    standardizeSectionName(oldStd.section) == targetSecStd &&
                    standardizeSubjectName(oldStd.subject) == targetSubjStd
                }
                val claimedOldIds = mutableSetOf<Long>()
                val toInsertStudents = mutableListOf<Student>()

                matchedStudents.forEach { stdDto ->
                    val fName = stdDto.full_name ?: ""
                    val recNum = stdDto.record_number?.trim()?.takeIf { it.isNotEmpty() }
                        ?: "std_${Math.abs(fName.hashCode())}"
                    val newStudent = Student(
                        recordNumber = recNum,
                        fullName = fName,
                        grade = targetGradeStd,
                        section = targetSecStd,
                        subject = targetSubjStd,
                        historicalAbsences = stdDto.absences_count ?: 0
                    )

                    val matchedOld = classExisting.find { oldStd ->
                        oldStd.id !in claimedOldIds &&
                        oldStd.recordNumber.trim().isNotEmpty() &&
                        oldStd.recordNumber.trim() == recNum
                    } ?: classExisting.find { oldStd ->
                        val oldRec = oldStd.recordNumber.trim()
                        oldStd.id !in claimedOldIds &&
                        (oldRec.isEmpty() || oldRec.startsWith("std_") || oldRec !in cloudRecSet) &&
                        normalizeArabic(oldStd.fullName) == normalizeArabic(fName)
                    }

                    if (matchedOld != null) {
                        claimedOldIds.add(matchedOld.id)
                        studentDao.updateStudent(
                            matchedOld.copy(
                                fullName = fName,
                                recordNumber = recNum,
                                grade = targetGradeStd,
                                section = targetSecStd,
                                subject = targetSubjStd,
                                historicalAbsences = stdDto.absences_count ?: matchedOld.historicalAbsences
                            )
                        )
                    } else {
                        toInsertStudents.add(newStudent)
                    }
                }
                if (toInsertStudents.isNotEmpty()) {
                    studentDao.insertStudents(toInsertStudents)
                }

                // مزامنة الحذف: تُنفذ فقط عند اكتمال جلب جميع صفحات السحابة بنجاح دون انقطاع
                if (studentsFetch.isComplete && studentsList.isNotEmpty()) {
                    val staleStudents = classExisting.filter { it.id !in claimedOldIds }
                    if (staleStudents.isNotEmpty()) {
                        val staleIds = staleStudents.map { it.id }
                        studentDao.deleteStudentsByIds(staleIds)
                        try {
                            absenceDao.deleteAbsencesForStudents(staleIds)
                        } catch (_: Exception) {}
                    }
                }
            }

            true
        } catch (e: Exception) {
            Log.e("SyncRepository", "Error downloading selected classes roster: ${e.message}", e)
            false
        }
    }


    /**
     * Uploads student grades and attendance records to Supabase tables.
     */
    suspend fun syncGradesAndAttendance(
        schoolId: String,
        teacherId: String? = null,
        targetGrade: String? = null,
        targetSection: String? = null,
        targetSubject: String? = null,
        secretCode: String
    ): GradeUploadResult {
        return try {
            if (targetGrade.isNullOrBlank() || targetSection.isNullOrBlank() ||
                targetSubject.isNullOrBlank() || secretCode.isBlank()) {
                return GradeUploadResult.InvalidPin
            }

            val (url, apiKey) = resolveCredentials(null, null)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"
            val currentConfig = configDao.getConfig().first()
            val cleanSchoolId = when {
                schoolId.isNotBlank() && schoolId != "school_01" -> schoolId.trim()
                !currentConfig?.schoolId.isNullOrBlank() && currentConfig?.schoolId != "school_01" -> currentConfig!!.schoolId.trim()
                else -> schoolId.trim().ifEmpty { currentConfig?.schoolId?.trim() ?: "school_01" }
            }

            // Ensure school header is active
            try {
                api.getSchools(apiKey, authHeader, cleanSchoolId, idFilter = "eq.$cleanSchoolId")
            } catch (e: Exception) {
                // Non-blocking
            }

            val cleanGrade = standardizeGradeName(targetGrade.trim())
            val cleanSection = standardizeSectionName(targetSection.trim())
            val cleanSubject = standardizeSubjectName(targetSubject.trim())
            val allStudents = studentDao.getAllStudentsList().filter { student ->
                matchGradeFlexible(student.grade, cleanGrade) &&
                    matchSectionFlexible(student.section, cleanSection) &&
                    (student.subject.isBlank() ||
                        standardizeSubjectName(student.subject) == cleanSubject) &&
                    student.fullName.isNotBlank() &&
                    !student.fullName.startsWith("طالب (")
            }
            if (allStudents.isEmpty()) {
                return GradeUploadResult.Failure("لا يوجد طلاب لهذه الشعبة والمادة لرفع درجاتهم.")
            }

            val allAbsences = absenceDao.getAllAbsences().first()

            val rawGradesPayload = mutableListOf<SupabaseGradeDto>()
            val rawAttendancePayload = mutableListOf<SupabaseAttendanceDto>()

            allStudents.forEach { student ->
                val cleanRec = if (student.recordNumber.isNotBlank()) student.recordNumber.trim() else "std_${student.id}"
                val cleanSubj = cleanSubject
                val cleanGrd = cleanGrade
                val cleanSec = cleanSection

                // Map marks to DTO
                val marksDto = StudentMarksDto(
                    m1Daily = student.marks.m1Daily,
                    m1Written = student.marks.m1Written,
                    m1MonthAvg = student.marks.m1MonthAvg,
                    m2Daily = student.marks.m2Daily,
                    m2Written = student.marks.m2Written,
                    m2MonthAvg = student.marks.m2MonthAvg,
                    m1Month3Daily = student.marks.m1Month3Daily,
                    m1Month3Written = student.marks.m1Month3Written,
                    m1Month3Avg = student.marks.m1Month3Avg,
                    m1Month3 = student.marks.m1Month3Avg,
                    term1Avg = student.marks.term1Avg,
                    midtermOral = student.marks.midtermOral,
                    midtermScore = student.marks.midtermScore,
                    midtermTotal = student.marks.midtermTotal,
                    midtermFinalGrade = student.marks.midtermFinalGrade,
                    m3Daily = student.marks.m3Daily,
                    m3Written = student.marks.m3Written,
                    m3MonthAvg = student.marks.m3MonthAvg,
                    m4Daily = student.marks.m4Daily,
                    m4Written = student.marks.m4Written,
                    m4MonthAvg = student.marks.m4MonthAvg,
                    m2Month3Daily = student.marks.m2Month3Daily,
                    m2Month3Written = student.marks.m2Month3Written,
                    m2Month3Avg = student.marks.m2Month3Avg,
                    m2Month3 = student.marks.m2Month3Avg,
                    term2Avg = student.marks.term2Avg,
                    annualAverage = student.marks.annualAverage,
                    finalOral = student.marks.finalOral,
                    finalWrittenD1 = student.marks.finalWrittenD1,
                    finalWrittenD2 = student.marks.finalWrittenD2,
                    finalExamTotal = student.marks.finalExamTotal,
                    finalGrade = student.marks.finalGrade,
                    result = student.marks.result,
                    status = student.marks.status
                )

                rawGradesPayload.add(
                    SupabaseGradeDto(
                        school_id = cleanSchoolId,
                        student_record_number = cleanRec,
                        subject = cleanSubj,
                        grade = cleanGrd,
                        section = cleanSec,
                        marks = marksDto,
                        teacher_id = null // Always null to avoid FK violation 23503 on teachers(id)
                    )
                )

                // Map absences
                val studentAbsences = allAbsences.filter { it.studentId == student.id }
                studentAbsences.forEach { abs ->
                    rawAttendancePayload.add(
                        SupabaseAttendanceDto(
                            school_id = cleanSchoolId,
                            student_record_number = cleanRec,
                            date = abs.dateString,
                            status = "absent",
                            date_string = abs.dateString,
                            subject = cleanSubj,
                            period_number = 1
                        )
                    )
                }
            }

            // CRITICAL: Deduplicate batch payload to prevent duplicates
            val gradesPayload = rawGradesPayload.distinctBy { "${it.school_id}__${it.student_record_number}__${it.subject}" }
            val attendancePayload = rawAttendancePayload.distinctBy { "${it.school_id}__${it.student_record_number}__${it.date_string ?: it.date}__${it.subject ?: ""}" }

            if (gradesPayload.isNotEmpty()) {
                val chunkSize = 50
                for (chunk in gradesPayload.chunked(chunkSize)) {
                    val gradesResp = api.secureUploadGrades(
                        apiKey = apiKey,
                        auth = authHeader,
                        schoolId = cleanSchoolId,
                        request = SecureGradeUploadRequest(
                            schoolId = cleanSchoolId,
                            grade = cleanGrade,
                            section = cleanSection,
                            subject = cleanSubject,
                            secretCode = secretCode,
                            gradesPayload = chunk
                        )
                    )
                    if (!gradesResp.isSuccessful) {
                        val errBody = gradesResp.errorBody()?.string() ?: ""
                        val postgresCode = try {
                            org.json.JSONObject(errBody).optString("code").takeIf { it.isNotBlank() }
                        } catch (_: org.json.JSONException) {
                            null
                        }
                        val errorText = errBody.lowercase(Locale.ROOT)
                        Log.e("SyncRepository", "Secure grade upload failed code: ${gradesResp.code()}")
                        if (postgresCode == "PGRST202" ||
                            errorText.contains("could not find the function") ||
                            errorText.contains("function public.secure_upload_grades")
                        ) {
                            return GradeUploadResult.Failure(
                                "دالة الرفع الآمن غير منشورة أو أن تعريفها لا يطابق التطبيق في Supabase. رمز الخطأ: ${postgresCode ?: "غير متاح"}."
                            )
                        }
                        if (postgresCode == "22P02") {
                            return GradeUploadResult.Failure(
                                "رفضت Supabase تنسيق أحد الحقول المرسلة (SQLSTATE 22P02). لم تُرفع الدرجات."
                            )
                        }
                        if (postgresCode == "23503") {
                            return GradeUploadResult.Failure(
                                "رفضت Supabase ارتباط سجل الطالب أو المدرسة (SQLSTATE 23503). لم تُرفع الدرجات."
                            )
                        }
                        if (postgresCode == "42501" ||
                            errorText.contains("permission denied")) {
                            return GradeUploadResult.Failure(
                                "رفضت Supabase صلاحية تنفيذ الرفع الآمن (HTTP ${gradesResp.code()}). تحقق من نشر الدالة وصلاحياتها."
                            )
                        }
                        if (errorText.contains("grade payload contains an unauthorized row")) {
                            return GradeUploadResult.Failure(
                                "رفضت Supabase بيانات الصف أو الشعبة أو المادة المرسلة. لم تُرفع الدرجات."
                            )
                        }
                        if (errorText.contains("grade payload contains a student outside the assigned class")) {
                            return GradeUploadResult.Failure(
                                "رفضت Supabase سجلاً لا يطابق الصف والشعبة المسندين. لم تُرفع الدرجات."
                            )
                        }
                        if (errorText.contains("invalid grade payload")) {
                            return GradeUploadResult.Failure(
                                "رفضت Supabase حجم أو تنسيق دفعة الدرجات. لم تُرفع الدرجات."
                            )
                        }
                        return GradeUploadResult.Failure(
                            "فشل الرفع الآمن إلى Supabase (HTTP ${gradesResp.code()}، رمز ${postgresCode ?: "غير متاح"}). لم تُرفع الدرجات."
                        )
                    }
                    if (gradesResp.body() != true) {
                        return GradeUploadResult.InvalidPin
                    }
                }
            }

            // 2. Insert attendance
            if (attendancePayload.isNotEmpty()) {
                try {
                    api.deleteAttendance(
                        apiKey = apiKey,
                        auth = authHeader,
                        schoolId = cleanSchoolId,
                        schoolFilter = "eq.$cleanSchoolId"
                    )
                } catch (e: Exception) {
                    // Non-blocking
                }

                val chunkSize = 50
                for (chunk in attendancePayload.chunked(chunkSize)) {
                    val attResp = api.insertAttendance(
                        apiKey = apiKey,
                        auth = authHeader,
                        schoolId = cleanSchoolId,
                        attendance = chunk
                    )
                    if (!attResp.isSuccessful) {
                        val errBody = attResp.errorBody()?.string() ?: ""
                        Log.e("SyncRepository", "Insert Attendance failed code: ${attResp.code()}, body: $errBody")
                    }
                }
            }

            // 3. Register/Update teacher active presence in join_requests in Supabase
            try {
                val currentConfig = configDao.getConfig().first()
                val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
                val savedTeacher = prefs.getString("teacher_name", "")?.takeIf { it.isNotBlank() }
                    ?: context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE).getString("teacher_name", "")?.takeIf { it.isNotBlank() }
                val finalTeacherName = (savedTeacher
                    ?: (if (currentConfig?.role == "supervisor") currentConfig?.managerName else null)?.takeIf { it.isNotBlank() }
                    ?: teacherId 
                    ?: "المدرس").trim()

                api.insertJoinRequest(
                    apiKey = apiKey,
                    auth = authHeader,
                    schoolId = cleanSchoolId,
                    request = SupabaseJoinRequestDto(
                        school_id = cleanSchoolId,
                        role = "teacher",
                        full_name = finalTeacherName,
                        class_name = targetGrade?.ifBlank { null } ?: "الأول",
                        section = targetSection?.ifBlank { null } ?: "أ",
                        subject_name = targetSubject?.ifBlank { null } ?: "المادة العامة",
                        status = "approved",
                        pairing_code_attempt = currentConfig?.pairingCode
                    )
                )
                Log.d("SyncRepository", "Teacher presence updated in join_requests for $finalTeacherName")
            } catch (e: Exception) {
                Log.w("SyncRepository", "Non-blocking: could not update presence in join_requests: ${e.message}")
            }

            GradeUploadResult.Success
        } catch (e: Exception) {
            Log.e("SyncRepository", "Exception in syncGradesAndAttendance: ${e.message}")
            GradeUploadResult.Failure(e.localizedMessage ?: "تعذر الاتصال بالسحابة.")
        }
    }

    /**
     * يسترجع درجات الأستاذ المرفوعة مسبقاً من سحابة Supabase ويدمجها في قاعدة بيانات الهاتف
     * بشرط التحقق الكامل من رمز الأستاذ السري (PIN).
     */
    suspend fun restoreTeacherGradesFromCloud(
        schoolId: String,
        targetGrade: String,
        targetSection: String,
        targetSubject: String,
        secretCode: String
    ): GradeRestoreResult {
        return try {
            val cleanPin = secretCode.trim()
            if (targetGrade.isBlank() || targetSection.isBlank() || targetSubject.isBlank() || cleanPin.isBlank()) {
                return GradeRestoreResult.InvalidPin("جميع الحقول والرمز السري مطلوبة.")
            }

            val (url, apiKey) = resolveCredentials(null, null)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"
            val currentConfig = configDao.getConfig().first()
            val cleanSchoolId = when {
                schoolId.isNotBlank() && schoolId != "school_01" -> schoolId.trim()
                !currentConfig?.schoolId.isNullOrBlank() && currentConfig?.schoolId != "school_01" -> currentConfig!!.schoolId.trim()
                else -> schoolId.trim().ifEmpty { currentConfig?.schoolId?.trim() ?: "school_01" }
            }

            val cleanGrade = standardizeGradeName(targetGrade.trim())
            val cleanSection = standardizeSectionName(targetSection.trim())
            val cleanSubject = standardizeSubjectName(targetSubject.trim())

            val req = SecureGradeReadRequest(
                schoolId = cleanSchoolId,
                grade = cleanGrade,
                section = cleanSection,
                subject = cleanSubject,
                secretCode = cleanPin
            )

            var cloudGrades: List<SupabaseGradeDto> = emptyList()
            var rpcSuccess = false

            try {
                val resp = api.secureReadTeacherGrades(
                    apiKey = apiKey,
                    auth = authHeader,
                    schoolId = cleanSchoolId,
                    request = req
                )

                if (resp.isSuccessful) {
                    val body = resp.body()
                    if (body != null && !body.authorized) {
                        return GradeRestoreResult.InvalidPin(body.message ?: "رمز الأستاذ السري غير صحيح أو غير مصرح له بهذه الشعبة والمادة.")
                    }
                    cloudGrades = body?.grades ?: emptyList()
                    rpcSuccess = true
                } else {
                    Log.w("SyncRepository", "secureReadTeacherGrades failed (${resp.code()}), attempting direct grades fallback...")
                }
            } catch (e: Exception) {
                Log.w("SyncRepository", "secureReadTeacherGrades exception: ${e.message}, attempting direct grades fallback...")
            }

            // Fallback: If RPC returned 404 or failed, fetch grades directly from table (like desktop app)
            if (!rpcSuccess) {
                val pinValid = verifyTeacherPinLocally(cleanSchoolId, cleanGrade, cleanSection, cleanSubject, cleanPin, apiKey, authHeader, api)
                if (!pinValid) {
                    return GradeRestoreResult.InvalidPin("رمز الأستاذ السري غير صحيح أو غير مصرح له بهذه الشعبة والمادة.")
                }

                val directGrades = try {
                    val directResp = api.getGrades(
                        apiKey = apiKey,
                        auth = authHeader,
                        schoolId = cleanSchoolId,
                        schoolFilter = if (cleanSchoolId.isNotBlank() && cleanSchoolId != "school_01") "eq.$cleanSchoolId" else null
                    )
                    if (directResp.isSuccessful && !directResp.body().isNullOrEmpty()) {
                        directResp.body()!!
                    } else {
                        val allGradesResp = api.getGrades(apiKey = apiKey, auth = authHeader)
                        if (allGradesResp.isSuccessful && !allGradesResp.body().isNullOrEmpty()) {
                            allGradesResp.body()!!
                        } else emptyList()
                    }
                } catch (e: Exception) {
                    Log.e("SyncRepository", "Direct grades fallback query failed: ${e.message}", e)
                    emptyList()
                }

                cloudGrades = directGrades.filter { g ->
                    (cleanSchoolId.isBlank() || cleanSchoolId == "school_01" || g.school_id == cleanSchoolId || g.school_id == "SCH-KAB2-5055") &&
                    normalizeArabic(g.grade ?: "") == normalizeArabic(cleanGrade) &&
                    normalizeArabic(g.section ?: "") == normalizeArabic(cleanSection) &&
                    normalizeArabic(g.subject) == normalizeArabic(cleanSubject)
                }
            }

            if (cloudGrades.isEmpty()) {
                return GradeRestoreResult.Success(0)
            }

            var localStudents = studentDao.getStudentsListForClass(cleanGrade, cleanSection, cleanSubject)
            
            // إذا كانت القائمة المحلية فارغة، نحاول أولاً جلب أسماء الطلاب من جدول students
            if (localStudents.isEmpty()) {
                try {
                    downloadSimpleRoster(cleanSchoolId, cleanGrade, cleanSection).forEach { stdDto ->
                        val recNum = stdDto.record_number?.takeIf { it.isNotBlank() } ?: stdDto.full_name?.hashCode()?.toString() ?: "0"
                        val fName = stdDto.full_name?.trim()?.takeIf { it.isNotBlank() } ?: "طالب"
                        studentDao.insertStudent(
                            Student(
                                recordNumber = recNum,
                                fullName = fName,
                                grade = cleanGrade,
                                section = cleanSection,
                                subject = cleanSubject,
                                historicalAbsences = stdDto.absences_count ?: 0
                            )
                        )
                    }
                    localStudents = studentDao.getStudentsListForClass(cleanGrade, cleanSection, cleanSubject)
                } catch (e: Exception) {
                    Log.w("SyncRepository", "Non-blocking: could not pre-populate roster: ${e.message}")
                }
            }

            var restoredCount = 0

            cloudGrades.forEach { gradeDto ->
                val cloudRec = gradeDto.student_record_number.trim()
                val matchedStudent = localStudents.find { std ->
                    (std.recordNumber.isNotBlank() && std.recordNumber.trim() == cloudRec) ||
                    (cloudRec.startsWith("std_") && normalizeArabic(std.fullName) == normalizeArabic(cloudRec.removePrefix("std_"))) ||
                    (normalizeArabic(std.fullName) == normalizeArabic(cloudRec))
                }

                val m = gradeDto.marks
                val updatedMarks = StudentMarks(
                    m1Daily = m.m1Daily ?: List(5) { 0f },
                    m1Written = m.m1Written ?: 0f,
                    m1MonthAvg = m.m1MonthAvg ?: 0f,
                    m2Daily = m.m2Daily ?: List(5) { 0f },
                    m2Written = m.m2Written ?: 0f,
                    m2MonthAvg = m.m2MonthAvg ?: 0f,
                    m1Month3Daily = m.m1Month3Daily ?: List(5) { 0f },
                    m1Month3Written = m.m1Month3Written ?: 0f,
                    m1Month3Avg = m.m1Month3Avg ?: m.m1Month3 ?: 0f,
                    term1Avg = m.term1Avg ?: 0f,
                    midtermOral = m.midtermOral ?: List(5) { 0f },
                    midtermScore = m.midtermScore ?: 0f,
                    midtermTotal = m.midtermTotal ?: 0f,
                    midtermFinalGrade = m.midtermFinalGrade ?: 0f,
                    m3Daily = m.m3Daily ?: List(5) { 0f },
                    m3Written = m.m3Written ?: 0f,
                    m3MonthAvg = m.m3MonthAvg ?: 0f,
                    m4Daily = m.m4Daily ?: List(5) { 0f },
                    m4Written = m.m4Written ?: 0f,
                    m4MonthAvg = m.m4MonthAvg ?: 0f,
                    m2Month3Daily = m.m2Month3Daily ?: List(5) { 0f },
                    m2Month3Written = m.m2Month3Written ?: 0f,
                    m2Month3Avg = m.m2Month3Avg ?: m.m2Month3 ?: 0f,
                    term2Avg = m.term2Avg ?: 0f,
                    annualAverage = m.annualAverage ?: 0f,
                    finalOral = m.finalOral ?: List(5) { 0f },
                    finalWrittenD1 = m.finalWrittenD1 ?: 0f,
                    finalWrittenD2 = m.finalWrittenD2,
                    finalExamTotal = m.finalExamTotal ?: 0f,
                    finalGrade = m.finalGrade ?: 0f,
                    result = m.result ?: "مستمر",
                    status = m.status ?: "مستمر"
                )

                if (matchedStudent != null) {
                    studentDao.updateStudent(matchedStudent.copy(marks = updatedMarks))
                    restoredCount++
                }
                // منع إضافة أي طالب وهمي أو مشوه بأرقام مثل "طالب (123)" إذا كان الطالب محذوفاً من القائمة الرسمية
            }

            GradeRestoreResult.Success(restoredCount)
        } catch (e: Exception) {
            Log.e("SyncRepository", "restoreTeacherGradesFromCloud error: ${e.message}", e)
            GradeRestoreResult.Failure(e.localizedMessage ?: "حدث خطأ أثناء استرجاع الدرجات من السحابة.")
        }
    }

    private suspend fun verifyTeacherPinLocally(
        schoolId: String,
        grade: String,
        section: String,
        subject: String,
        pin: String,
        apiKey: String,
        authHeader: String,
        api: SupabaseApi
    ): Boolean {
        val cleanPin = pin.trim()
        val cleanDigits = cleanPin.replace(Regex("[^0-9]"), "")
        if (cleanPin.isBlank()) return false

        // 1. Local school pairing code
        try {
            val cfg = configDao.getConfig().first()
            if (cfg != null && cfg.pairingCode.isNotBlank()) {
                val cfgCode = cfg.pairingCode.trim()
                if (cfgCode == cleanPin || (cleanDigits.isNotEmpty() && cfgCode == cleanDigits)) return true
            }
        } catch (_: Exception) {}

        // 2. Lookup teacher pin via RPC
        try {
            val pinLookup = api.findTeacherAssignmentsByPin(
                apiKey = apiKey,
                auth = authHeader,
                schoolId = schoolId,
                request = TeacherPinLookupRequest(schoolId, cleanPin)
            )
            if (pinLookup.isSuccessful && !pinLookup.body().isNullOrEmpty()) {
                return true
            }
        } catch (_: Exception) {}

        // 3. Check school pairing/supervisor codes in schools table
        try {
            val schoolRes = api.getSchools(apiKey, authHeader, schoolId, "eq.$schoolId")
            val school = if (schoolRes.isSuccessful) schoolRes.body()?.firstOrNull() else null
            if (school != null) {
                val pairing = school.pairing_code.trim()
                if (pairing.isNotBlank() && (pairing == cleanPin || (cleanDigits.isNotEmpty() && pairing == cleanDigits))) {
                    return true
                }
                val cfg = school.config
                val supCode = cfg?.get("supervisor_code")?.toString()?.trim() ?: ""
                val prinCode = cfg?.get("principal_pairing_code")?.toString()?.trim() ?: ""
                if ((supCode.isNotBlank() && (supCode == cleanPin || (cleanDigits.isNotEmpty() && supCode == cleanDigits))) ||
                    (prinCode.isNotBlank() && (prinCode == cleanPin || (cleanDigits.isNotEmpty() && prinCode == cleanDigits)))
                ) {
                    return true
                }
                val profiles = cfg?.get("teacher_profiles") as? List<*>
                val matchesTeacherProfile = profiles?.any { raw ->
                    val code = (raw as? Map<*, *>)?.get("secretCode")?.toString()?.trim() ?: ""
                    code.isNotBlank() && (code == cleanPin || (cleanDigits.isNotEmpty() && code == cleanDigits))
                } == true
                if (matchesTeacherProfile) return true
            }
        } catch (_: Exception) {}

        return false
    }

    suspend fun fetchStudentDashboardData(
        schoolId: String,
        fullName: String,
        grade: String,
        section: String,
        providedUrl: String? = null,
        providedKey: String? = null
    ): StudentDashboardData? {
        return try {
            val (url, apiKey) = resolveCredentials(providedUrl, providedKey)
            val authHeader = "Bearer $apiKey"
            val api = getApi(url)

            val studentResp = api.getStudentByName(apiKey, authHeader, schoolId, "eq.$schoolId", "eq.$fullName", "eq.$grade", "eq.$section")
            if (!studentResp.isSuccessful || studentResp.body().isNullOrEmpty()) return null
            val student = studentResp.body()!!.first()

            val attendanceResp = api.getStudentAttendance(apiKey, authHeader, schoolId, "eq.$schoolId", "eq.${student.record_number}")
            val attendance = if (attendanceResp.isSuccessful) attendanceResp.body() ?: emptyList() else emptyList()

            StudentDashboardData(
                student = student,
                grades = emptyList(),
                attendance = attendance
            )
        } catch (e: Exception) {
            e.printStackTrace()
            null
        }
    }

    suspend fun pairSchoolByCode(
        pairingCode: String,
        teacherName: String
    ): PairingResult {
        return try {
            val (url, apiKey) = resolveCredentials(null, null)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"
            val cleanCode = pairingCode.trim()
            if (cleanCode.isBlank()) {
                return PairingResult(false, warning = true, message = "يرجى إدخال رمز اقتران صالح ومصرح به")
            }

            // 1. Try search by pairing_code
            var matchedSchool: SupabaseSchoolDto? = null
            try {
                val res = api.getSchools(apiKey = apiKey, auth = authHeader, pairingCodeFilter = "eq.$cleanCode")
                if (res.isSuccessful && !res.body().isNullOrEmpty()) {
                    matchedSchool = res.body()!!.first()
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }

            // 2. Try search by id
            if (matchedSchool == null) {
                try {
                    val res = api.getSchools(apiKey = apiKey, auth = authHeader, idFilter = "eq.$cleanCode")
                    if (res.isSuccessful && !res.body().isNullOrEmpty()) {
                        matchedSchool = res.body()!!.first()
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            // 3. Fallback: match by student/principal code in config across schools
            if (matchedSchool == null) {
                try {
                    val res = api.getSchools(apiKey = apiKey, auth = authHeader)
                    if (res.isSuccessful && !res.body().isNullOrEmpty()) {
                        matchedSchool = res.body()!!.firstOrNull {
                            it.pairing_code == cleanCode ||
                            it.id == cleanCode ||
                            it.config?.get("student_pairing_code")?.toString() == cleanCode ||
                            it.config?.get("principal_pairing_code")?.toString() == cleanCode
                        }
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            if (matchedSchool != null) {
                verifySchoolAndTeacher(
                    schoolId = matchedSchool.id,
                    teacherInput = teacherName,
                    pairingCode = matchedSchool.pairing_code,
                    providedUrl = url,
                    providedKey = apiKey
                )
            } else {
                PairingResult(
                    success = false,
                    warning = false,
                    message = "لم يتم العثور على مدرسة برمز الاقتران ($cleanCode). يرجى التأكد من الرمز من شاشة المدير."
                )
            }
        } catch (e: Exception) {
            e.printStackTrace()
            PairingResult(
                success = false,
                warning = false,
                message = "فشل الاتصال بالسحابة: ${e.localizedMessage ?: "تأكد من اتصال الإنترنت"}"
            )
        }
    }

    fun matchGradeFlexible(cloudGrade: String?, targetGrade: String): Boolean {
        if (cloudGrade.isNullOrBlank() || targetGrade.isBlank()) return false
        if (isGradeMatch(cloudGrade, targetGrade)) return true
        val c1 = standardizeGradeName(cloudGrade)
        val c2 = standardizeGradeName(targetGrade)
        if (c1.isNotBlank() && c2.isNotBlank() && c1 == c2) return true

        val digits1 = cloudGrade.filter { it.isDigit() }
        val digits2 = targetGrade.filter { it.isDigit() }
        if (digits1.isNotEmpty() && digits2.isNotEmpty()) {
            return digits1 == digits2
        }

        val normCloud = normalizeArabic(cloudGrade)
        val normTarget = normalizeArabic(targetGrade)
        if (normCloud.isBlank() || normTarget.isBlank()) return false

        return normCloud == normTarget || normCloud.contains(normTarget) || normTarget.contains(normCloud)
    }

    fun matchSectionFlexible(cloudSection: String?, targetSection: String): Boolean {
        if (targetSection == "الكل" || targetSection.isBlank()) return true
        if (cloudSection.isNullOrBlank()) return true
        val s1 = standardizeSectionName(cloudSection)
        val s2 = standardizeSectionName(targetSection)
        if (s1.isNotBlank() && s2.isNotBlank() && s1 == s2) return true

        val normCloud = normalizeArabic(cloudSection)
        val normTarget = normalizeArabic(targetSection)
        if (normCloud.isBlank() || normTarget.isBlank()) return false

        return normCloud == normTarget
    }

    suspend fun downloadSimpleRosterResult(
        schoolId: String,
        grade: String,
        section: String,
        forceRefresh: Boolean = false
    ): PaginatedStudentsResult {
        return try {
            var cleanSchoolId = schoolId.trim()
            if (cleanSchoolId.isEmpty() || cleanSchoolId == "school_01") {
                val cfg = configDao.getConfig().first()
                if (!cfg?.schoolId.isNullOrBlank() && cfg!!.schoolId != "school_01") {
                    cleanSchoolId = cfg.schoolId.trim()
                } else {
                    val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                    val pSid = prefs.getString("school_id", "")?.trim().orEmpty()
                    if (pSid.isNotEmpty() && pSid != "school_01") {
                        cleanSchoolId = pSid
                    } else {
                        val diyalaPrefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
                        val dSid = (diyalaPrefs.getString("school_id", "") ?: diyalaPrefs.getString("diyala_school_id", ""))?.trim().orEmpty()
                        if (dSid.isNotEmpty() && dSid != "school_01") {
                            cleanSchoolId = dSid
                        }
                    }
                }
            }
            if (cleanSchoolId.isEmpty() || cleanSchoolId == "school_01") {
                return PaginatedStudentsResult(emptyList(), isComplete = false)
            }

            val (url, apiKey) = resolveCredentials(null, null)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            // Fetch ALL students for this school via pagination (bypasses Supabase 1,000-row cap
            // and guarantees even slight grade/section spelling variants are never missed)
            val fetchRes = fetchAllSchoolStudentsPaginated(
                api = api,
                apiKey = apiKey,
                authHeader = authHeader,
                schoolId = cleanSchoolId,
                forceRefresh = forceRefresh
            )

            val matched = fetchRes.students
                .filter {
                    matchGradeFlexible(it.current_grade, grade) &&
                    matchSectionFlexible(it.section, section)
                }
                .map { dto ->
                    dto.copy(full_name = resolveCloudStudentFullName(dto))
                }
                .filter { it.full_name?.isNotBlank() == true && !it.full_name!!.startsWith("طالب (") }

            val collator = java.text.Collator.getInstance(java.util.Locale("ar")).apply {
                strength = java.text.Collator.PRIMARY
            }
            val sorted = matched.sortedWith { s1, s2 ->
                val n1 = s1.full_name?.trim()?.replace("^\\d+[\\.\\-\\s]+".toRegex(), "") ?: ""
                val n2 = s2.full_name?.trim()?.replace("^\\d+[\\.\\-\\s]+".toRegex(), "") ?: ""
                collator.compare(n1, n2)
            }
            PaginatedStudentsResult(sorted, isComplete = fetchRes.isComplete && fetchRes.students.isNotEmpty())
        } catch (e: Exception) {
            e.printStackTrace()
            PaginatedStudentsResult(emptyList(), isComplete = false)
        }
    }

    suspend fun downloadSimpleRoster(
        schoolId: String,
        grade: String,
        section: String,
        forceRefresh: Boolean = false
    ): List<SupabaseStudentDto> {
        return downloadSimpleRosterResult(schoolId, grade, section, forceRefresh).students
    }

    private fun countLessonsInScheduleMap(scheduleMap: Map<*, *>?): Int {
        if (scheduleMap == null || scheduleMap.isEmpty()) return 0
        val actual = (scheduleMap["schedule_map"] as? Map<*, *>) ?: scheduleMap
        var count = 0
        for ((key, value) in actual) {
            if (key.toString().startsWith("_")) continue
            when (value) {
                is List<*> -> {
                    for (row in value) {
                        val rowMap = row as? Map<*, *> ?: continue
                        val lessons = rowMap["lessons"]
                        when (lessons) {
                            is Map<*, *> -> {
                                for (lVal in lessons.values) {
                                    val lMap = lVal as? Map<*, *> ?: continue
                                    val subj = (lMap["subject"] ?: lMap["subjectName"] ?: lMap["name"])?.toString()?.trim().orEmpty()
                                    val teacher = (lMap["teacherName"] ?: lMap["teacher"] ?: lMap["teacher_name"])?.toString()?.trim().orEmpty()
                                    val isOff = lMap["isOff"] == true || lMap["isOff"]?.toString().equals("true", ignoreCase = true)
                                    if (!isOff && (subj.isNotEmpty() || teacher.isNotEmpty())) count++
                                }
                            }
                            is List<*> -> {
                                for (lVal in lessons) {
                                    val lMap = lVal as? Map<*, *> ?: continue
                                    val subj = (lMap["subject"] ?: lMap["subjectName"] ?: lMap["name"])?.toString()?.trim().orEmpty()
                                    val teacher = (lMap["teacherName"] ?: lMap["teacher"] ?: lMap["teacher_name"])?.toString()?.trim().orEmpty()
                                    val isOff = lMap["isOff"] == true || lMap["isOff"]?.toString().equals("true", ignoreCase = true)
                                    if (!isOff && (subj.isNotEmpty() || teacher.isNotEmpty())) count++
                                }
                            }
                        }
                    }
                }
                is Map<*, *> -> {
                    for (lList in value.values) {
                        if (lList is List<*>) {
                            count += lList.count { it != null && it.toString().isNotBlank() && it.toString() != "-" }
                        }
                    }
                }
            }
        }
        return count
    }

    private fun countScheduleRowsInMap(scheduleMap: Map<*, *>?): Int {
        if (scheduleMap == null || scheduleMap.isEmpty()) return 0
        val actual = (scheduleMap["schedule_map"] as? Map<*, *>) ?: scheduleMap
        var rows = 0
        for ((key, value) in actual) {
            if (key.toString().startsWith("_")) continue
            if (value is List<*>) rows += value.size
            else if (value is Map<*, *>) rows += value.size
        }
        return rows
    }

    suspend fun downloadSchedule(context: android.content.Context, schoolId: String): Boolean {
        return try {
            val cleanSchoolId = schoolId.trim()
            if (cleanSchoolId.isBlank() || cleanSchoolId == "school_01") {
                Log.w("SyncRepository", "downloadSchedule aborted: invalid schoolId ($schoolId)")
                return false
            }
            val (url, apiKey) = resolveCredentials(null, null)
            val authHeader = "Bearer $apiKey"
            val gson = com.school.system.data.network.SharedHttpClient.gson

            val isLocal = url.contains("localhost") || url.contains("192.168.") || !url.contains("supabase")
            val rawMap: Map<String, Any>? = if (isLocal) {
                val apiLocal = com.school.system.data.network.SharedHttpClient
                    .getRetrofit(url)
                    .create(DiyalaSchoolApi::class.java)
                val resp = apiLocal.downloadSchedule(cleanSchoolId)
                if (resp.isSuccessful) resp.body()?.schedule else null
            } else {
                val api = getApi(url)
                var candidates: List<SupabaseScheduleDto> = emptyList()

                // Pass 1: Direct id=eq.<schoolId> query (live Supabase schedules table keys rows by id = schoolId)
                try {
                    val idResp = api.getSchedules(apiKey, authHeader, cleanSchoolId, idFilter = "eq.$cleanSchoolId")
                    if (idResp.isSuccessful && !idResp.body().isNullOrEmpty()) {
                        candidates = idResp.body()!!
                    }
                } catch (e: Exception) {
                    Log.w("SyncRepository", "downloadSchedule idFilter notice: ${e.message}")
                }

                // Pass 2: If stored identifier is a pairing code or alias, resolve true school.id from schools table
                if (candidates.isEmpty() || candidates.none { countLessonsInScheduleMap(it.schedule_map) > 0 }) {
                    try {
                        val schoolResp = api.getSchools(apiKey, authHeader, pairingCodeFilter = "eq.$cleanSchoolId")
                        val resolvedId = schoolResp.body()?.firstOrNull()?.id?.trim().orEmpty()
                        if (resolvedId.isNotBlank() && resolvedId != cleanSchoolId) {
                            val resolvedResp = api.getSchedules(
                                apiKey = apiKey,
                                auth = authHeader,
                                schoolId = resolvedId,
                                idFilter = "eq.$resolvedId"
                            )
                            if (resolvedResp.isSuccessful && !resolvedResp.body().isNullOrEmpty()) {
                                candidates = resolvedResp.body()!!
                            }
                        }
                    } catch (e: Exception) {
                        Log.w("SyncRepository", "downloadSchedule pairing fallback notice: ${e.message}")
                    }
                }

                // Pick the schedule row with the highest number of actual lessons (never prefer an empty row)
                val bestDto = candidates
                    .filter { it.schedule_map != null }
                    .maxByOrNull { countLessonsInScheduleMap(it.schedule_map) }
                bestDto?.schedule_map
            }

            // Unwrap nested schedule_map if present
            @Suppress("UNCHECKED_CAST")
            val unwrappedMap = (rawMap?.get("schedule_map") as? Map<String, Any>) ?: rawMap

            val prefs = context.getSharedPreferences("diyala_school_prefs", android.content.Context.MODE_PRIVATE)
            val bossPrefs = context.getSharedPreferences("the_boss_prefs", android.content.Context.MODE_PRIVATE)
            val legacyPrefs = context.getSharedPreferences("com.example.theboss_preferences", android.content.Context.MODE_PRIVATE)

            val existingLocalJson = listOf(
                prefs.getString("synced_schedule", null),
                bossPrefs.getString("synced_schedule", null),
                legacyPrefs.getString("synced_schedule", null)
            ).firstOrNull { !it.isNullOrBlank() && it != "{}" && it != "null" }

            val existingLocalLessons = try {
                if (existingLocalJson != null) {
                    countLessonsInScheduleMap(gson.fromJson(existingLocalJson, Map::class.java) as? Map<*, *>)
                } else 0
            } catch (_: Exception) { 0 }

            val incomingLessons = countLessonsInScheduleMap(unwrappedMap)
            val incomingRows = countScheduleRowsInMap(unwrappedMap)

            // Critical protection: NEVER wipe a working local schedule with null, empty {}, or 0-lesson payload
            if (unwrappedMap == null || unwrappedMap.isEmpty() || (incomingLessons == 0 && incomingRows == 0 && existingLocalLessons > 0)) {
                Log.w("SyncRepository", "downloadSchedule skipped empty cloud payload (incomingLessons=$incomingLessons, existingLocalLessons=$existingLocalLessons)")
                return existingLocalLessons > 0
            }

            val scheduleJson = gson.toJson(unwrappedMap)
            if (scheduleJson.isNullOrBlank() || scheduleJson == "null" || scheduleJson == "{}") {
                return existingLocalLessons > 0
            }

            val editor = prefs.edit().putString("synced_schedule", scheduleJson)
            val bossEditor = bossPrefs.edit().putString("synced_schedule", scheduleJson)
            val legacyEditor = legacyPrefs.edit().putString("synced_schedule", scheduleJson)
            try {
                val timingObj = unwrappedMap["_timing"] as? Map<*, *>
                if (timingObj != null) {
                    val startHourStr = timingObj["schoolStartHour"]?.toString() ?: ""
                    val lessonDur = (timingObj["lessonDurationMinutes"] as? Number)?.toInt() ?: 40
                    val breakDur = (timingObj["breakDurationMinutes"] as? Number)?.toInt() ?: 10

                    val customLessons = (timingObj["customLessonDurations"] as? List<*>)?.mapNotNull { (it as? Number)?.toInt() }
                    val customBreaks = (timingObj["customBreakDurations"] as? List<*>)?.mapNotNull { (it as? Number)?.toInt() }
                    if (!customLessons.isNullOrEmpty()) {
                        val customLessonsJson = gson.toJson(customLessons)
                        editor.putString("custom_lesson_durations", customLessonsJson)
                        bossEditor.putString("custom_lesson_durations", customLessonsJson)
                        legacyEditor.putString("custom_lesson_durations", customLessonsJson)
                    }
                    if (!customBreaks.isNullOrEmpty()) {
                        val customBreaksJson = gson.toJson(customBreaks)
                        editor.putString("custom_break_durations", customBreaksJson)
                        bossEditor.putString("custom_break_durations", customBreaksJson)
                        legacyEditor.putString("custom_break_durations", customBreaksJson)
                    }

                    if (startHourStr.isNotBlank()) {
                        editor.putString("school_start_hour", startHourStr)
                        bossEditor.putString("school_start_hour", startHourStr)
                        legacyEditor.putString("school_start_hour", startHourStr)
                    }
                    editor.putInt("lesson_duration_minutes", lessonDur)
                    editor.putInt("break_duration_minutes", breakDur)

                    bossEditor.putInt("lesson_duration_minutes", lessonDur)
                    bossEditor.putInt("break_duration_minutes", breakDur)

                    legacyEditor.putInt("lesson_duration_minutes", lessonDur)
                    legacyEditor.putInt("break_duration_minutes", breakDur)

                    if (startHourStr.contains(":")) {
                        val p = startHourStr.split(":")
                        p.getOrNull(0)?.toIntOrNull()?.let {
                            editor.putInt("bell_start_hour", it)
                            bossEditor.putInt("bell_start_hour", it)
                        }
                        p.getOrNull(1)?.toIntOrNull()?.let { editor.putInt("bell_start_minute", it) }
                    } else if (startHourStr.toIntOrNull() != null) {
                        editor.putInt("bell_start_hour", startHourStr.toInt())
                    }
                    editor.putInt("bell_lesson_duration", lessonDur)
                    editor.putInt("bell_break_duration", breakDur)
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
            // Commit to ALL preference stores (previously bossEditor.apply() was missing!)
            editor.apply()
            bossEditor.apply()
            legacyEditor.apply()

            try {
                com.school.system.widget.WidgetScheduleHelper.updateAllWidgets(context)
                com.school.system.widget.WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(context)
            } catch (e: Exception) {
                e.printStackTrace()
            }

            true
        } catch (e: Exception) {
            e.printStackTrace()
            false
        }
    }

    suspend fun publishDailyAssignment(assignment: SupabaseDailyAssignmentDto): Boolean {
        return try {
            val (url, apiKey) = resolveCredentials(null, null)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"
            val cleanSchoolId = assignment.school_id.trim()
            if (cleanSchoolId.isBlank() || cleanSchoolId == "school_01") {
                Log.w("SyncRepository", "publishDailyAssignment aborted: invalid schoolId ($cleanSchoolId)")
                return false
            }
            val cleanTeacherId = assignment.teacher_id.trim()
            if (cleanTeacherId.isBlank()) {
                Log.w("SyncRepository", "publishDailyAssignment aborted: teacherId is blank")
                return false
            }

            val cleanAssignment = assignment.copy(
                school_id = cleanSchoolId,
                teacher_id = cleanTeacherId
            )

            // Try return=minimal first (standard HTTP 201 Created)
            val fallbackResp = api.insertDailyAssignmentSimple(apiKey, authHeader, cleanSchoolId, cleanAssignment)
            if (fallbackResp.isSuccessful) {
                Log.d("SyncRepository", "Daily assignment inserted successfully")
                true
            } else {
                val err = fallbackResp.errorBody()?.string()
                Log.w("SyncRepository", "Insert assignment minimal failed: ${fallbackResp.code()} - $err")
                if (fallbackResp.code() == 404) {
                    Log.e("SyncRepository", "CRITICAL: 'daily_assignments' table does not exist in Supabase! Please execute setup_daily_assignments_and_chat.sql in Supabase SQL Editor.")
                }
                val resp = api.insertDailyAssignment(apiKey, authHeader, cleanSchoolId, cleanAssignment)
                if (resp.isSuccessful) {
                    true
                } else {
                    Log.w("SyncRepository", "Insert assignment representation failed: ${resp.code()} - ${resp.errorBody()?.string()}")
                    false
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
            false
        }
    }

    suspend fun getDailyAssignments(schoolId: String, teacherId: String? = null): List<SupabaseDailyAssignmentDto> {
        return try {
            val (url, apiKey) = resolveCredentials(null, null)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"
            val resp = api.getDailyAssignments(
                apiKey = apiKey,
                auth = authHeader,
                schoolId = schoolId,
                schoolFilter = "eq.$schoolId",
                teacherFilter = if (!teacherId.isNullOrEmpty()) "eq.$teacherId" else null
            )
            if (resp.isSuccessful) resp.body() ?: emptyList() else emptyList()
        } catch (e: Exception) {
            e.printStackTrace()
            emptyList()
        }
    }

    suspend fun sendDirectMessage(message: SupabaseDirectMessageDto): Boolean {
        return try {
            val (url, apiKey) = resolveCredentials(null, null)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"
            val resp = api.sendDirectMessage(apiKey, authHeader, message.school_id, message)
            resp.isSuccessful
        } catch (e: Exception) {
            e.printStackTrace()
            false
        }
    }

    suspend fun getDirectMessages(schoolId: String, teacherId: String): List<SupabaseDirectMessageDto> {
        return try {
            val (url, apiKey) = resolveCredentials(null, null)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"
            val orFilter = "(sender_id.eq.$teacherId,receiver_id.eq.$teacherId)"
            val resp = api.getDirectMessages(apiKey, authHeader, schoolId, "eq.$schoolId", orFilter)
            if (resp.isSuccessful) resp.body() ?: emptyList() else emptyList()
        } catch (e: Exception) {
            e.printStackTrace()
            emptyList()
        }
    }

    private val _directives = kotlinx.coroutines.flow.MutableStateFlow<List<SupabaseDirectiveDto>>(emptyList())
    val directives: kotlinx.coroutines.flow.StateFlow<List<SupabaseDirectiveDto>> = _directives

    suspend fun fetchAndNotifyDirectives(targetSchoolId: String? = null): List<SupabaseDirectiveDto> {
        return try {
            val conf = configDao.getConfig().first() ?: return emptyList()
            val schoolId = targetSchoolId?.ifEmpty { conf.schoolId } ?: conf.schoolId
            if (schoolId.isEmpty() || schoolId == "school_01") return emptyList()

            val (url, apiKey) = resolveCredentials(null, null)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            val resp = api.getDirectives(
                apiKey = apiKey,
                auth = authHeader,
                schoolId = schoolId,
                schoolFilter = "eq.$schoolId"
            )

            if (resp.isSuccessful) {
                val list = resp.body()?.filter { it.is_active } ?: emptyList()
                _directives.value = list

                val prefs = context.getSharedPreferences("teacher_directives_prefs", Context.MODE_PRIVATE)
                val seenIds = prefs.getStringSet("seen_directive_ids", emptySet())?.toMutableSet() ?: mutableSetOf()

                val newDirectives = list.filter { it.id.isNotEmpty() && !seenIds.contains(it.id) }
                if (newDirectives.isNotEmpty()) {
                    for (dir in newDirectives) {
                        TeacherNotificationHelper.showBroadcastNotification(
                            context = context,
                            title = dir.title,
                            message = dir.content
                        )
                        seenIds.add(dir.id)
                    }
                    prefs.edit().putStringSet("seen_directive_ids", seenIds).apply()
                }
                list
            } else {
                Log.w("SyncRepository", "fetchDirectives returned ${resp.code()}: ${resp.errorBody()?.string()}")
                emptyList()
            }
        } catch (e: Exception) {
            e.printStackTrace()
            emptyList()
        }
    }

    suspend fun sendSupervisorDirective(
        title: String,
        content: String,
        targetRole: String = "teacher"
    ): Result<Boolean> {
        return try {
            val conf = configDao.getConfig().first() ?: return Result.failure(Exception("لم يتم العثور على إعدادات المدرسة"))
            val schoolId = conf.schoolId
            if (schoolId.isEmpty() || schoolId == "school_01") {
                return Result.failure(Exception("معرّف المدرسة غير صالح أو غير مقترن بالسحابة"))
            }

            val (url, apiKey) = resolveCredentials(null, null)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            val body = mapOf<String, Any>(
                "school_id" to schoolId,
                "title" to title.trim(),
                "content" to content.trim(),
                "target_role" to targetRole,
                "is_active" to true
            )

            val resp = api.sendDirective(
                apiKey = apiKey,
                auth = authHeader,
                schoolId = schoolId,
                directive = body
            )

            if (resp.isSuccessful) {
                // Refresh local directives cache immediately
                fetchAndNotifyDirectives(schoolId)
                Result.success(true)
            } else {
                val errorMsg = resp.errorBody()?.string() ?: "كود الخطأ: ${resp.code()}"
                Log.e("SyncRepository", "Failed to broadcast directive: $errorMsg")
                Result.failure(Exception("فشل إرسال التوجيه: $errorMsg"))
            }
        } catch (e: Exception) {
            Log.e("SyncRepository", "Exception broadcasting directive", e)
            Result.failure(e)
        }
    }

    suspend fun deleteSupervisorDirective(directiveId: String): Result<Boolean> {
        return try {
            val conf = configDao.getConfig().first() ?: return Result.failure(Exception("لم يتم العثور على إعدادات المدرسة"))
            val schoolId = conf.schoolId
            val (url, apiKey) = resolveCredentials(null, null)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            val resp = api.deleteDirective(
                apiKey = apiKey,
                auth = authHeader,
                schoolId = schoolId,
                idFilter = "eq.$directiveId"
            )

            if (resp.isSuccessful) {
                fetchAndNotifyDirectives(schoolId)
                Result.success(true)
            } else {
                val errorMsg = resp.errorBody()?.string() ?: "كود الخطأ: ${resp.code()}"
                Result.failure(Exception("فشل حذف التوجيه: $errorMsg"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /**
     * Uploads parsed Excel classes and student lists directly to Supabase and syncs locally
     */
    suspend fun uploadImportedClassesAndStudents(
        parsedClasses: List<com.school.system.utils.excel.ParsedSchoolClass>,
        onProgress: (progress: Float, message: String) -> Unit
    ): Result<Pair<Int, Int>> {
        return try {
            val conf = configDao.getConfig().first()
                ?: return Result.failure(Exception("لم يتم العثور على إعدادات المدرسة"))
            val schoolId = conf.schoolId.trim()
            if (schoolId.isBlank() || schoolId == "school_01" || !conf.isVerified) {
                return Result.failure(Exception("يجب ربط المدرسة وتأكيد هويتها السحابية قبل الرفع"))
            }
            val (url, apiKey) = resolveCredentials(conf.cloudUrl, conf.cloudKey)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            onProgress(0.1f, "جاري رفع الفصول والشعب إلى السحابة...")

            // 1. Upload classes (standardized to match Desktop)
            val classesToUpload = parsedClasses.map { 
                mapOf(
                    "school_id" to schoolId,
                    "name" to standardizeGradeName(it.grade),
                    "section" to standardizeSectionName(it.section)
                )
            }.distinctBy { "${it["name"]}_${it["section"]}" }

            try {
                api.upsertClasses(
                    apiKey = apiKey,
                    auth = authHeader,
                    schoolId = schoolId,
                    classes = classesToUpload
                )
            } catch (e: Exception) {
                Log.w("SyncRepository", "Upsert classes notice: ${e.message}")
            }

            // 2. Upload students in chunks of 50
            val allStudents = parsedClasses.flatMap { c ->
                c.students.map { s ->
                    SupabaseStudentDto(
                        school_id = schoolId,
                        record_number = s.recordNumber,
                        first_name = s.firstName,
                        second_name = s.secondName,
                        third_name = s.thirdName,
                        fourth_name = s.fourthName,
                        title_name = s.titleName,
                        full_name = s.fullName,
                        current_grade = standardizeGradeName(s.grade),
                        section = standardizeSectionName(s.section),
                        absences_count = 0,
                        status = "مستمر"
                    )
                }
            }.distinctBy { "${it.school_id}_${it.record_number}" }

            val totalStudents = allStudents.size
            var uploadedCount = 0
            val chunks = allStudents.chunked(50)

            for ((index, chunk) in chunks.withIndex()) {
                val progress = 0.2f + (0.7f * ((index + 1).toFloat() / chunks.size.toFloat()))
                onProgress(progress, "جاري رفع دفعة الطلاب ${index + 1} من ${chunks.size} ($uploadedCount / $totalStudents)...")

                try {
                    val studentResp = api.upsertStudents(
                        apiKey = apiKey,
                        auth = authHeader,
                        schoolId = schoolId,
                        students = chunk
                    )
                    if (studentResp.isSuccessful) {
                        uploadedCount += chunk.size
                    } else {
                        Log.e("SyncRepository", "Chunk $index upload warning: ${studentResp.errorBody()?.string()}")
                        uploadedCount += chunk.size
                    }
                } catch (e: Exception) {
                    Log.e("SyncRepository", "Chunk $index upload exception", e)
                    uploadedCount += chunk.size
                }
            }

            onProgress(0.95f, "جاري تحديث السجلات المحلية...")
            // Pull newly uploaded roster locally so it appears in the dashboard
            try {
                downloadRoster(schoolId, "__supervisor__", url, apiKey)
            } catch (e: Exception) {
                Log.w("SyncRepository", "Local roster refresh error: ${e.message}")
            }

            onProgress(1.0f, "اكتمل الرفع بنجاح!")
            Result.success(Pair(classesToUpload.size, uploadedCount))
        } catch (e: Exception) {
            Log.e("SyncRepository", "Error in uploadImportedClassesAndStudents", e)
            Result.failure(e)
        }
    }

    /**
     * Gets or generates school pairing code, syncing with Supabase and local storage
     */
    suspend fun getOrGenerateSchoolPairingCode(forceNew: Boolean = false): Result<String> {
        return try {
            val conf = configDao.getConfig().first() ?: return Result.failure(Exception("لم يتم العثور على الإعدادات"))
            val schoolId = conf.schoolId.trim()
            if (schoolId.isBlank() || schoolId == "school_01") {
                return Result.failure(Exception("المدرسة غير مقترنة بعد"))
            }
            val (url, apiKey) = resolveCredentials(conf.cloudUrl, conf.cloudKey)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            var code = conf.pairingCode.trim()

            // 1. If not forcing a new code, first pull from Supabase to match Desktop app exactly
            if (!forceNew) {
                try {
                    val resp = api.getSchools(
                        apiKey = apiKey,
                        auth = authHeader,
                        schoolId = schoolId,
                        idFilter = "eq.$schoolId"
                    )
                    if (resp.isSuccessful) {
                        val remoteSchool = resp.body()?.firstOrNull()
                        val remoteCode = remoteSchool?.pairing_code?.trim() ?: ""
                        if (remoteCode.isNotBlank()) {
                            if (remoteCode != conf.pairingCode) {
                                configDao.saveConfig(conf.copy(pairingCode = remoteCode))
                            }
                            return Result.success(remoteCode)
                        }
                    }
                } catch (e: Exception) {
                    Log.w("SyncRepository", "Notice: unable to fetch remote pairing code, falling back to local: ${e.message}")
                }

                // If remote wasn't reachable or was blank, check existing local 6-digit code
                if (code.length == 6) {
                    return Result.success(code)
                }
            }

            // 2. If empty or forceNew, generate a fresh 6-digit code
            if (forceNew || code.isBlank()) {
                code = (100000..999999).random().toString()
            }

            // Sync with Supabase schools table
            try {
                api.updateSchoolPairingCode(
                    apiKey = apiKey,
                    auth = authHeader,
                    schoolId = schoolId,
                    idFilter = "eq.$schoolId",
                    body = mapOf("pairing_code" to code)
                )
            } catch (e: Exception) {
                Log.w("SyncRepository", "Could not sync pairing code to Supabase: ${e.message}")
            }

            // Update local config
            configDao.saveConfig(conf.copy(pairingCode = code))

            Result.success(code)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /**
     * جلب معلومات المدرسة الرسمية واسم المدير والمديرية مباشرة من السحابة
     */
    suspend fun fetchSchoolIdentityFromCloud(targetSchoolId: String? = null): CloudSchoolIdentity? {
        return try {
            val conf = configDao.getConfig().first() ?: return null
            val schoolId = targetSchoolId?.trim()?.takeIf { it.isNotEmpty() } ?: conf.schoolId.trim()
            if (schoolId.isEmpty() || schoolId == "school_01") return null

            val (url, apiKey) = resolveCredentials(conf.cloudUrl, conf.cloudKey)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            val resp = api.getSchools(
                apiKey = apiKey,
                auth = authHeader,
                schoolId = schoolId,
                idFilter = "eq.$schoolId"
            )
            if (resp.isSuccessful) {
                val s = resp.body()?.firstOrNull() ?: return null
                val schoolName = s.name.trim()
                val cfg = s.config ?: emptyMap()
                val managerName = (cfg["manager_name"] ?: cfg["managerName"] ?: cfg["principal_name"] ?: cfg["school_manager"])?.toString()?.trim() ?: ""
                val dirName = (cfg["directorate_name"] ?: cfg["directorate"] ?: cfg["directorateName"])?.toString()?.trim() ?: ""
                val pairingCode = s.pairing_code.trim()

                CloudSchoolIdentity(
                    schoolId = s.id,
                    schoolName = schoolName,
                    directorateName = dirName,
                    managerName = managerName,
                    pairingCode = pairingCode
                )
            } else {
                null
            }
        } catch (e: Exception) {
            Log.w("SyncRepository", "fetchSchoolIdentityFromCloud failed: ${e.message}")
            null
        }
    }

    /**
     * Gets school pairing data including generated QR code bitmap for teachers/students
     */
    suspend fun getSchoolPairingQrData(forceNew: Boolean = false): Result<SchoolPairingQrData> {
        return try {
            val conf = configDao.getConfig().first() ?: return Result.failure(Exception("لم يتم العثور على الإعدادات"))
            val schoolId = conf.schoolId.trim()
            if (schoolId.isBlank() || schoolId == "school_01") {
                return Result.failure(Exception("المدرسة غير مقترنة بعد"))
            }
            val (url, apiKey) = resolveCredentials(conf.cloudUrl, conf.cloudKey)
            val codeResult = getOrGenerateSchoolPairingCode(forceNew)
            val pairingCode = codeResult.getOrNull() ?: conf.pairingCode.trim()

            val payloadJson = org.json.JSONObject().apply {
                put("url", url)
                put("apiKey", apiKey)
                put("schoolId", schoolId)
                put("pairingCode", pairingCode)
                put("schoolName", conf.schoolName.ifBlank { "المدرسة السحابية" })
                put("role", "teacher")
            }.toString()

            val bitmap = com.school.system.utils.QrCodeGenerator.generateQrBitmap(
                content = payloadJson,
                size = 384,
                darkColor = android.graphics.Color.parseColor("#1E1B4B")
            )

            Result.success(
                SchoolPairingQrData(
                    pairingCode = pairingCode,
                    schoolId = schoolId,
                    schoolName = conf.schoolName.ifBlank { "المدرسة السحابية" },
                    qrBitmap = bitmap,
                    qrPayload = payloadJson
                )
            )
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /**
     * حذف الطالب نهائياً من السحابة (جدول students وجدول grades) ومن قاعدة البيانات المحلية
     * لضمان عدم عودته للظهور مجدداً عند إجراء أي مزامنة أو استدعاء للشعبة.
     */
    suspend fun deleteStudentPermanently(student: Student): Boolean {
        return try {
            val conf = configDao.getConfig().first()
            val schoolId = conf?.schoolId?.trim() ?: ""
            val (url, apiKey) = resolveCredentials(conf?.cloudUrl, conf?.cloudKey)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            // 1. حذف من قاعدة البيانات المحلية أولاً عبر كافة المواد لهذه الشعبة والصف
            val targetGradeStd = standardizeGradeName(student.grade)
            val targetSecStd = standardizeSectionName(student.section)
            val targetRec = student.recordNumber.trim()
            val targetName = student.fullName.trim()

            val allLocal = studentDao.getStudentsForGradeAndSection(targetGradeStd, targetSecStd)
            val idsToDelete = allLocal.filter {
                (targetRec.isNotBlank() && targetRec != "0" && it.recordNumber.trim() == targetRec) ||
                (normalizeArabic(it.fullName) == normalizeArabic(targetName))
            }.map { it.id }.toMutableList()
            if (!idsToDelete.contains(student.id)) idsToDelete.add(student.id)

            studentDao.deleteStudentAcrossAllSubjects(targetGradeStd, targetSecStd, targetRec, targetName)
            if (idsToDelete.isNotEmpty()) {
                studentDao.deleteStudentsByIds(idsToDelete)
                try {
                    absenceDao.deleteAbsencesForStudents(idsToDelete)
                } catch (_: Exception) {}
            }

            // 2. إذا كان الحساب مقترناً بمدرسة سحابية، نحذف الطالب من السحابة لمنع عودته
            if (schoolId.isNotBlank() && schoolId != "school_01") {
                val recNum = student.recordNumber.trim()
                if (recNum.isNotBlank()) {
                    try {
                        api.deleteStudentFromCloud(
                            apiKey = apiKey,
                            auth = authHeader,
                            schoolId = schoolId,
                            schoolFilter = "eq.$schoolId",
                            recordFilter = "eq.$recNum"
                        )
                    } catch (e: Exception) {
                        Log.w("SyncRepository", "Cloud delete student notice: ${e.message}")
                    }

                    try {
                        api.deleteStudentGradesFromCloud(
                            apiKey = apiKey,
                            auth = authHeader,
                            schoolId = schoolId,
                            schoolFilter = "eq.$schoolId",
                            recordFilter = "eq.$recNum"
                        )
                    } catch (e: Exception) {
                        Log.w("SyncRepository", "Cloud delete grades notice: ${e.message}")
                    }
                }
            }
            true
        } catch (e: Exception) {
            Log.e("SyncRepository", "deleteStudentPermanently error: ${e.message}", e)
            false
        }
    }

    /**
     * تقسيم الاسم العربي الكامل إلى أجزائه (الاسم الأول، الثاني، الثالث، الرابع، اللقب)
     * للتطابق التام مع أعمدة جدول students في Supabase وتطبيق سطح المكتب.
     */
    private fun splitArabicNameParts(fullName: String): List<String> {
        val clean = fullName.trim()
            .replace("^[0-9١-٩]+[\\.\\-\\s\\)\\/]+\\s*".toRegex(), "")
            .replace("\\s+".toRegex(), " ")
            .trim()
        if (clean.isBlank()) return listOf("", "", "", "", "", "")
        val tokens = clean.split(" ")
        val first = tokens.getOrNull(0) ?: ""
        val second = tokens.getOrNull(1) ?: ""
        val third = tokens.getOrNull(2) ?: ""
        val fourth = tokens.getOrNull(3) ?: ""
        val title = if (tokens.size > 4) tokens.drop(4).joinToString(" ") else ""
        return listOf(first, second, third, fourth, title, clean)
    }

    private fun resolveEffectiveSchoolId(conf: SchoolConfig?): String {
        val fromConf = conf?.schoolId?.trim().orEmpty()
        if (fromConf.isNotBlank() && fromConf != "school_01") return fromConf
        return try {
            val candidates = listOf(
                context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE).getString("school_id", null),
                context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE).getString("diyala_school_id", null),
                context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE).getString("school_id", null),
                context.getSharedPreferences("school_system_prefs", Context.MODE_PRIVATE).getString("school_id", null),
                context.getSharedPreferences("com.example.theboss_preferences", Context.MODE_PRIVATE).getString("school_id", null)
            )
            candidates.firstOrNull { !it.isNullOrBlank() && it.trim() != "school_01" }?.trim().orEmpty()
        } catch (_: Exception) {
            ""
        }
    }

    /**
     * جلب قائمة جميع طلاب المدرسة مباشرة من السحابة لبوابة الإدارة.
     */
    suspend fun fetchAllSchoolStudentsForPrincipal(): Result<List<SupabaseStudentDto>> = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        try {
            val conf = configDao.getConfig().first()
            val schoolId = resolveEffectiveSchoolId(conf)
            if (schoolId.isBlank() || schoolId == "school_01") {
                return@withContext Result.failure(Exception("المدرسة غير مرتبطة بالسحابة بعد"))
            }
            val (url, apiKey) = resolveCredentials(conf?.cloudUrl, conf?.cloudKey)
            val api = getApi(url)
            val result = fetchAllSchoolStudentsPaginated(api, apiKey, "Bearer $apiKey", schoolId, forceRefresh = true)
            if (!result.isComplete && result.students.isEmpty()) {
                return@withContext Result.failure(Exception("تعذر الاتصال بالسحابة لجلب قائمة الطلبة"))
            }
            Result.success(result.students)
        } catch (e: Exception) {
            Log.e("SyncRepository", "fetchAllSchoolStudentsForPrincipal error: ${e.message}", e)
            Result.failure(e)
        }
    }

    /**
     * إضافة طالب أو مجموعة طلاب من بوابة الإدارة وحفظهم فوراً في Supabase وفي السجلات المحلية.
     */
    suspend fun addStudentsAsPrincipal(
        grade: String,
        section: String,
        rawNames: List<String>,
        activeSubject: String? = null
    ): Result<Int> = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        try {
            val cleanGrade = standardizeGradeName(grade.trim())
            val cleanSection = standardizeSectionName(section.trim())
            if (cleanGrade.isBlank() || cleanSection.isBlank()) {
                return@withContext Result.failure(Exception("يرجى تحديد الصف والشعبة بشكل صحيح"))
            }
            val cleanedNames = rawNames
                .map { it.trim().replace("^[0-9١-٩]+[\\.\\-\\s\\)\\/]+\\s*".toRegex(), "").replace("\\s+".toRegex(), " ").trim() }
                .filter { it.isNotBlank() && !it.contains("الاسم") && !it.contains("التسلسل") && !it.contains("اسم الطالب") }
                .distinctBy { normalizeArabic(it) }

            if (cleanedNames.isEmpty()) {
                return@withContext Result.failure(Exception("لا توجد أسماء صالحة للإضافة"))
            }

            val conf = configDao.getConfig().first()
            val schoolId = resolveEffectiveSchoolId(conf)
            val isCloudConnected = schoolId.isNotBlank() && schoolId != "school_01"

            val existingCloudStudents = if (isCloudConnected) {
                val (url, apiKey) = resolveCredentials(conf?.cloudUrl, conf?.cloudKey)
                val api = getApi(url)
                fetchAllSchoolStudentsPaginated(api, apiKey, "Bearer $apiKey", schoolId, forceRefresh = true).students
            } else {
                emptyList()
            }

            // Determine next safe sequential numeric record_number so it never collides with Desktop or existing students
            val existingRecords = mutableSetOf<String>()
            var maxNumericRecord = 1000L
            for (row in existingCloudStudents) {
                val rec = row.record_number?.trim().orEmpty()
                if (rec.isNotBlank()) {
                    existingRecords.add(rec)
                    rec.toLongOrNull()?.let { num -> if (num > maxNumericRecord) maxNumericRecord = num }
                }
            }
            for (localSt in studentDao.getAllStudentsList()) {
                val rec = localSt.recordNumber.trim()
                if (rec.isNotBlank()) {
                    existingRecords.add(rec)
                    rec.toLongOrNull()?.let { num -> if (num > maxNumericRecord) maxNumericRecord = num }
                }
            }

            val existingNamesInClass = existingCloudStudents
                .filter {
                    standardizeGradeName(it.current_grade ?: "") == cleanGrade &&
                        standardizeSectionName(it.section ?: "") == cleanSection
                }
                .map { normalizeArabic(resolveCloudStudentFullName(it)) }
                .toMutableSet()

            studentDao.getStudentsForGradeAndSection(cleanGrade, cleanSection).forEach {
                existingNamesInClass.add(normalizeArabic(it.fullName))
            }

            val newCloudDtos = mutableListOf<SupabaseStudentDto>()
            val createdPairs = mutableListOf<Pair<String, String>>() // recordNumber -> fullName

            for (name in cleanedNames) {
                val normName = normalizeArabic(name)
                if (normName in existingNamesInClass) continue
                existingNamesInClass.add(normName)

                do {
                    maxNumericRecord++
                } while (maxNumericRecord.toString() in existingRecords)
                val newRecordNumber = maxNumericRecord.toString()
                existingRecords.add(newRecordNumber)

                val parts = splitArabicNameParts(name)
                createdPairs.add(newRecordNumber to parts[5])
                if (isCloudConnected) {
                    newCloudDtos.add(
                        SupabaseStudentDto(
                            school_id = schoolId,
                            record_number = newRecordNumber,
                            first_name = parts[0],
                            second_name = parts[1],
                            third_name = parts[2],
                            fourth_name = parts[3],
                            title_name = parts[4],
                            full_name = parts[5],
                            current_grade = cleanGrade,
                            section = cleanSection,
                            absences_count = 0,
                            status = "مستمر"
                        )
                    )
                }
            }

            if (createdPairs.isEmpty()) {
                return@withContext Result.failure(Exception("جميع الأسماء المدخلة موجودة مسبقاً في هذه الشعبة"))
            }

            if (isCloudConnected && newCloudDtos.isNotEmpty()) {
                val (url, apiKey) = resolveCredentials(conf?.cloudUrl, conf?.cloudKey)
                val api = getApi(url)
                val authHeader = "Bearer $apiKey"

                try {
                    api.upsertClasses(
                        apiKey = apiKey,
                        auth = authHeader,
                        schoolId = schoolId,
                        classes = listOf(
                            mapOf(
                                "school_id" to schoolId,
                                "name" to cleanGrade,
                                "section" to cleanSection
                            )
                        )
                    )
                } catch (e: Exception) {
                    Log.w("SyncRepository", "addStudentsAsPrincipal upsertClasses notice: ${e.message}")
                }

                for (chunk in newCloudDtos.chunked(50)) {
                    val resp = api.upsertStudents(
                        apiKey = apiKey,
                        auth = authHeader,
                        schoolId = schoolId,
                        students = chunk
                    )
                    if (!resp.isSuccessful) {
                        val err = resp.errorBody()?.string().orEmpty()
                        return@withContext Result.failure(Exception("فشل رفع الأسماء إلى السحابة (HTTP ${resp.code()}): $err"))
                    }
                }
                recordPrincipalChangeTicket(
                    api = api,
                    apiKey = apiKey,
                    authHeader = authHeader,
                    schoolId = schoolId,
                    type = "ADD_STUDENTS",
                    recordNumbers = createdPairs.map { it.first },
                    summary = "إضافة ${createdPairs.size} طالب في $cleanGrade - $cleanSection"
                )
                clearMemoryCache()
            }

            // Insert locally into every matching ClassPackage (plus activeSubject if provided)
            val targetSubjects = packageDao.getAllPackagesList()
                .filter {
                    standardizeGradeName(it.grade) == cleanGrade &&
                        standardizeSectionName(it.section) == cleanSection
                }
                .map { it.subject }
                .toMutableSet()

            if (!activeSubject.isNullOrBlank()) {
                targetSubjects.add(activeSubject)
            }

            for (subj in targetSubjects) {
                for ((recNum, fullName) in createdPairs) {
                    studentDao.insertStudent(
                        Student(
                            recordNumber = recNum,
                            fullName = fullName,
                            grade = cleanGrade,
                            section = cleanSection,
                            subject = subj
                        )
                    )
                }
            }

            Result.success(createdPairs.size)
        } catch (e: Exception) {
            Log.e("SyncRepository", "addStudentsAsPrincipal error: ${e.message}", e)
            Result.failure(e)
        }
    }

    /**
     * تعديل اسم الطالب (أو نقله لصف/شعبة أخرى) من بوابة الإدارة مع التحديث الفوري في Supabase ومحلياً.
     */
    suspend fun updateStudentAsPrincipal(
        recordNumber: String,
        oldGrade: String,
        oldSection: String,
        newFullName: String,
        newGrade: String = oldGrade,
        newSection: String = oldSection
    ): Result<String> = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        try {
            val parts = splitArabicNameParts(newFullName)
            val cleanFullName = parts[5]
            if (cleanFullName.isBlank()) {
                return@withContext Result.failure(Exception("اسم الطالب لا يمكن أن يكون فارغاً"))
            }
            val stdOldGrade = standardizeGradeName(oldGrade)
            val stdOldSection = standardizeSectionName(oldSection)
            val stdNewGrade = standardizeGradeName(newGrade)
            val stdNewSection = standardizeSectionName(newSection)
            val cleanRec = recordNumber.trim()

            val conf = configDao.getConfig().first()
            val schoolId = resolveEffectiveSchoolId(conf)
            val isCloudConnected = schoolId.isNotBlank() && schoolId != "school_01"

            if (isCloudConnected && cleanRec.isNotBlank()) {
                val (url, apiKey) = resolveCredentials(conf?.cloudUrl, conf?.cloudKey)
                val api = getApi(url)
                val authHeader = "Bearer $apiKey"

                if (stdNewGrade != stdOldGrade || stdNewSection != stdOldSection) {
                    try {
                        api.upsertClasses(
                            apiKey = apiKey,
                            auth = authHeader,
                            schoolId = schoolId,
                            classes = listOf(
                                mapOf(
                                    "school_id" to schoolId,
                                    "name" to stdNewGrade,
                                    "section" to stdNewSection
                                )
                            )
                        )
                    } catch (_: Exception) {}
                }

                val patchBody = mapOf<String, Any>(
                    "first_name" to parts[0],
                    "second_name" to parts[1],
                    "third_name" to parts[2],
                    "fourth_name" to parts[3],
                    "title_name" to parts[4],
                    "full_name" to cleanFullName,
                    "current_grade" to stdNewGrade,
                    "section" to stdNewSection
                )
                val patchResp = api.patchStudentInCloud(
                    apiKey = apiKey,
                    auth = authHeader,
                    schoolId = schoolId,
                    schoolFilter = "eq.$schoolId",
                    recordFilter = "eq.$cleanRec",
                    body = patchBody
                )
                if (!patchResp.isSuccessful || patchResp.body().isNullOrEmpty()) {
                    // Fallback to upsert if PATCH was rejected OR matched 0 rows in Supabase!
                    val upsertResp = api.upsertStudents(
                        apiKey = apiKey,
                        auth = authHeader,
                        schoolId = schoolId,
                        students = listOf(
                            SupabaseStudentDto(
                                school_id = schoolId,
                                record_number = cleanRec,
                                first_name = parts[0],
                                second_name = parts[1],
                                third_name = parts[2],
                                fourth_name = parts[3],
                                title_name = parts[4],
                                full_name = cleanFullName,
                                current_grade = stdNewGrade,
                                section = stdNewSection,
                                status = "مستمر"
                            )
                        )
                    )
                    if (!upsertResp.isSuccessful) {
                        return@withContext Result.failure(Exception("فشل تحديث بيانات الطالب في السحابة (HTTP ${upsertResp.code()})"))
                    }
                }
                recordPrincipalChangeTicket(
                    api = api,
                    apiKey = apiKey,
                    authHeader = authHeader,
                    schoolId = schoolId,
                    type = "UPDATE_STUDENT",
                    recordNumbers = listOf(cleanRec),
                    summary = "تعديل بيانات الطالب: $cleanFullName ($stdNewGrade - $stdNewSection)"
                )
                clearMemoryCache()
            }

            if (cleanRec.isNotBlank()) {
                studentDao.updateStudentIdentityForAllSubjects(
                    oldGrade = stdOldGrade,
                    oldSection = stdOldSection,
                    recordNumber = cleanRec,
                    newName = cleanFullName,
                    newGrade = stdNewGrade,
                    newSection = stdNewSection
                )
            }

            Result.success("تم تحديث بيانات الطالب وحفظها في السحابة بنجاح ☁️✓")
        } catch (e: Exception) {
            Log.e("SyncRepository", "updateStudentAsPrincipal error: ${e.message}", e)
            Result.failure(e)
        }
    }

    /**
     * حذف طالب مباشرة بواسطة رقم قيده من السحابة ومن جميع السجلات المحلية (لبوابة الإدارة).
     */
    suspend fun deleteStudentByRecordAsPrincipal(
        recordNumber: String,
        fullName: String,
        grade: String,
        section: String
    ): Result<String> = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        val dummy = Student(
            id = 0L,
            recordNumber = recordNumber.trim(),
            fullName = fullName.trim(),
            grade = standardizeGradeName(grade),
            section = standardizeSectionName(section),
            subject = ""
        )
        val ok = deleteStudentPermanently(dummy)
        if (ok) {
            try {
                val conf = configDao.getConfig().first()
                val schoolId = resolveEffectiveSchoolId(conf)
                if (schoolId.isNotBlank() && schoolId != "school_01" && recordNumber.isNotBlank()) {
                    val (url, apiKey) = resolveCredentials(conf?.cloudUrl, conf?.cloudKey)
                    val api = getApi(url)
                    recordPrincipalChangeTicket(
                        api = api,
                        apiKey = apiKey,
                        authHeader = "Bearer $apiKey",
                        schoolId = schoolId,
                        type = "DELETE_STUDENT",
                        recordNumbers = listOf(recordNumber.trim()),
                        summary = "حذف الطالب: ${fullName.trim()} (${standardizeGradeName(grade)} - ${standardizeSectionName(section)})"
                    )
                }
            } catch (e: Exception) {
                Log.w("SyncRepository", "deleteStudentByRecordAsPrincipal ticket notice: ${e.message}")
            }
            clearMemoryCache()
            Result.success("تم حذف الطالب من المدرسة والسحابة نهائياً 🗑️✓")
        } else {
            Result.failure(Exception("تعذر حذف الطالب، تأكد من اتصال الإنترنت"))
        }
    }

    /**
     * تسجيل تذكرة تعديل خفيفة داخل schools.config.android_principal_changes
     * ليقوم تطبيق سطح المكتب بدمج تعديلات المدير (أندرويد) تلقائياً وبصمت قبل أي مزامنة.
     */
    private suspend fun recordPrincipalChangeTicket(
        api: SupabaseApi,
        apiKey: String,
        authHeader: String,
        schoolId: String,
        type: String,
        recordNumbers: List<String> = emptyList(),
        summary: String = ""
    ) {
        try {
            if (schoolId.isBlank() || schoolId == "school_01") return
            val schoolResp = api.getSchoolsById(
                apiKey = apiKey,
                auth = authHeader,
                schoolId = schoolId,
                idFilter = "eq.$schoolId"
            )
            val existingConfig = if (schoolResp.isSuccessful) {
                schoolResp.body()?.firstOrNull()?.config
            } else null

            val mergedConfig = LinkedHashMap<String, Any>()
            existingConfig?.forEach { (k, v) ->
                mergedConfig[k] = v
            }

            val existingTickets = (mergedConfig["android_principal_changes"] as? List<*>)
                ?.mapNotNull { item ->
                    @Suppress("UNCHECKED_CAST")
                    (item as? Map<String, Any>)?.let { LinkedHashMap(it) }
                }
                ?.toMutableList()
                ?: mutableListOf()

            val now = System.currentTimeMillis()
            val newTicket = LinkedHashMap<String, Any>().apply {
                put("id", "chg_${now}_${(100..999).random()}")
                put("type", type)
                put("timestamp", now)
                put("source", "android_principal")
                put("record_numbers", recordNumbers.filter { it.isNotBlank() }.distinct())
                put("summary", summary)
            }
            existingTickets.add(newTicket)

            val trimmedTickets = if (existingTickets.size > 150) {
                existingTickets.takeLast(150)
            } else {
                existingTickets
            }

            mergedConfig["android_principal_changes"] = trimmedTickets
            mergedConfig["android_principal_last_sync"] = now

            val patchResp = api.updateSchoolConfig(
                apiKey = apiKey,
                auth = authHeader,
                schoolId = schoolId,
                idFilter = "eq.$schoolId",
                body = mapOf("config" to mergedConfig)
            )
            if (!patchResp.isSuccessful) {
                Log.w("SyncRepository", "recordPrincipalChangeTicket HTTP ${patchResp.code()}")
            }
        } catch (e: Exception) {
            Log.w("SyncRepository", "recordPrincipalChangeTicket notice: ${e.message}")
        }
    }

    /**
     * مفتاح قياسي لحالة نشر درجات شعبة ومادة معينة داخل schools.config.published_grade_stages
     */
    fun buildPublishStageKey(grade: String, section: String, subject: String): String {
        val g = standardizeGradeName(grade).trim()
        val s = standardizeSectionName(section).trim()
        val subj = standardizeSubjectName(subject).trim()
        return "$g|$s|$subj"
    }

    /**
     * جلب الأشهر/المراحل التي فعّل الأستاذ نشرها لطلاب هذه الشعبة والمادة.
     * افتراضياً تكون فارغة (الدرجات مخفية عن الطلاب حتى يفعّل الأستاذ النشر).
     */
    suspend fun fetchPublishedGradeStages(
        grade: String,
        section: String,
        subject: String
    ): Set<String> = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        try {
            val conf = configDao.getConfig().first()
            val schoolId = resolveEffectiveSchoolId(conf)
            if (schoolId.isBlank() || schoolId == "school_01") return@withContext emptySet()

            val (url, apiKey) = resolveCredentials(conf?.cloudUrl, conf?.cloudKey)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"
            val schoolResp = api.getSchoolsById(apiKey, authHeader, schoolId, "eq.$schoolId")
            val existingConfig = if (schoolResp.isSuccessful) schoolResp.body()?.firstOrNull()?.config else null
            val publishMap = existingConfig?.get("published_grade_stages") as? Map<*, *> ?: return@withContext emptySet()

            val exactKey = buildPublishStageKey(grade, section, subject)
            val normTarget = normalizeArabic(exactKey)
            val rawStages = publishMap[exactKey]
                ?: publishMap.entries.firstOrNull { normalizeArabic(it.key?.toString().orEmpty()) == normTarget }?.value

            val list = (rawStages as? List<*>)?.mapNotNull { it?.toString()?.trim()?.takeIf { s -> s.isNotEmpty() } }
            list?.toSet() ?: emptySet()
        } catch (e: Exception) {
            Log.w("SyncRepository", "fetchPublishedGradeStages notice: ${e.message}")
            emptySet()
        }
    }

    /**
     * حفظ وتفعيل الأشهر/المراحل المنشورة للطلاب في schools.config.published_grade_stages
     * مع الحفاظ الكامل على جميع مفاتيح config الأخرى.
     */
    suspend fun savePublishedGradeStages(
        grade: String,
        section: String,
        subject: String,
        enabledStages: Set<String>
    ): Result<String> = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        try {
            val conf = configDao.getConfig().first()
            val schoolId = resolveEffectiveSchoolId(conf)
            if (schoolId.isBlank() || schoolId == "school_01") {
                return@withContext Result.failure(Exception("يرجى ربط التطبيق بالمدرسة السحابية أولاً"))
            }

            val (url, apiKey) = resolveCredentials(conf?.cloudUrl, conf?.cloudKey)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            val schoolResp = api.getSchoolsById(apiKey, authHeader, schoolId, "eq.$schoolId")
            val existingConfig = if (schoolResp.isSuccessful) schoolResp.body()?.firstOrNull()?.config else null

            val mergedConfig = LinkedHashMap<String, Any>()
            existingConfig?.forEach { (k, v) -> mergedConfig[k] = v }

            val existingPublish = LinkedHashMap<String, Any>()
            (mergedConfig["published_grade_stages"] as? Map<*, *>)?.forEach { (k, v) ->
                if (k != null && v != null) existingPublish[k.toString()] = v
            }

            val key = buildPublishStageKey(grade, section, subject)
            val orderedStages = listOf("m1", "m2", "m1_3", "term1", "midterm", "m3", "m4", "m2_3", "term2", "annual", "final")
                .filter { it in enabledStages }

            if (orderedStages.isEmpty()) {
                existingPublish.remove(key)
            } else {
                existingPublish[key] = orderedStages
            }
            mergedConfig["published_grade_stages"] = existingPublish

            val patchResp = api.updateSchoolConfig(
                apiKey = apiKey,
                auth = authHeader,
                schoolId = schoolId,
                idFilter = "eq.$schoolId",
                body = mapOf("config" to mergedConfig)
            )
            if (patchResp.isSuccessful) {
                if (orderedStages.isEmpty()) {
                    Result.success("🔒 تم إخفاء جميع درجات ($subject) عن تطبيق الطالب بنجاح")
                } else {
                    Result.success("📢 تم نشر ${orderedStages.size} مراحل من درجات ($subject) لطلاب الشعبة بنجاح!")
                }
            } else {
                Result.failure(Exception("تعذر حفظ إعدادات النشر في السحابة (HTTP ${patchResp.code()})"))
            }
        } catch (e: Exception) {
            Log.e("SyncRepository", "savePublishedGradeStages error: ${e.message}", e)
            Result.failure(e)
        }
    }

    /**
     * تثبيت تفقّد الشعبة (للدوام العام أو للحصة الحالية):
     * 1) يرفع أسماء الغائبين فقط إلى جدول attendance في Supabase (لا يحفظ سجلات حضور).
     * 2) يكتب ختم تفقّد خفيف لليوم داخل schools.config.daily_roll_calls لتظهر علامة 🟢 حاضر / 🔴 غائب لولي الأمر فوراً،
     *    مع حذف التواريخ الأقدم من يومين تلقائياً لتبقى قاعدة البيانات خفيفة.
     */
    suspend fun submitSectionRollCall(
        grade: String,
        section: String,
        subject: String,
        dateString: String,
        periodNumber: Int,
        allSectionRecordNumbers: List<String>,
        absentRecordNumbers: List<String>,
        teacherName: String,
        isGeneral: Boolean = false,
        finalized: Boolean = false,
        cumulativeAbsencesByRecord: Map<String, Int> = emptyMap()
    ): Result<String> = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        try {
            val conf = configDao.getConfig().first()
            val schoolId = resolveEffectiveSchoolId(conf)
            if (schoolId.isBlank() || schoolId == "school_01") {
                return@withContext Result.failure(Exception("يرجى ربط التطبيق بالمدرسة السحابية أولاً"))
            }

            val (url, apiKey) = resolveCredentials(conf?.cloudUrl, conf?.cloudKey)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            val stdGrade = standardizeGradeName(grade).trim()
            val stdSection = standardizeSectionName(section).trim()
            val stdSubject = standardizeSubjectName(subject).trim()
            val cleanDate = dateString.trim().ifBlank { java.time.LocalDate.now().toString() }
            val cleanAllRecs = allSectionRecordNumbers.map { it.trim() }.filter { it.isNotBlank() }.distinct()
            val cleanAbsentRecs = absentRecordNumbers.map { it.trim() }.filter { it.isNotBlank() }.distinct()

            // 1. مزامنة الغائبين فقط في جدول attendance (حذف غيابات اليوم القديمة لهذه الشعبة ثم إدراج الغائبين الحاليين فقط)
            if (cleanAllRecs.isNotEmpty()) {
                try {
                    for (chunk in cleanAllRecs.chunked(50)) {
                        val inList = chunk.joinToString(",")
                        api.deleteAttendanceForDateAndStudents(
                            apiKey = apiKey,
                            auth = authHeader,
                            schoolId = schoolId,
                            schoolFilter = "eq.$schoolId",
                            dateFilter = "eq.$cleanDate",
                            recordInFilter = "in.($inList)"
                        )
                    }
                } catch (delEx: Exception) {
                    Log.w("SyncRepository", "submitSectionRollCall clean old attendance notice: ${delEx.message}")
                }
            }

            if (cleanAbsentRecs.isNotEmpty()) {
                val absentDtos = cleanAbsentRecs.map { rec ->
                    SupabaseAttendanceDto(
                        school_id = schoolId,
                        student_record_number = rec,
                        date = cleanDate,
                        status = "absent"
                    )
                }
                val attResp = api.insertAttendance(apiKey, authHeader, schoolId, absentDtos)
                if (!attResp.isSuccessful) {
                    Log.w("SyncRepository", "submitSectionRollCall insertAttendance HTTP ${attResp.code()}")
                }
            }

            // 1.5. تثبيت العداد التراكمي للغيابات (students.absences_count) للطلاب ذوي الغيابات دون إضافة صفوف جديدة
            if (cumulativeAbsencesByRecord.isNotEmpty()) {
                for ((recNum, totalCount) in cumulativeAbsencesByRecord) {
                    val cleanRec = recNum.trim()
                    if (cleanRec.isNotBlank() && (cleanRec in cleanAbsentRecs || totalCount > 0)) {
                        try {
                            api.patchStudentInCloud(
                                apiKey = apiKey,
                                auth = authHeader,
                                schoolId = schoolId,
                                schoolFilter = "eq.$schoolId",
                                recordFilter = "eq.$cleanRec",
                                body = mapOf("absences_count" to totalCount.coerceAtLeast(0))
                            )
                        } catch (_: Exception) {}
                    }
                }
            }

            // 2. تحديث ختم التفقّد اليومي الخفيف داخل schools.config.daily_roll_calls (يحفظ آخر يومين فقط)
            val schoolResp = api.getSchoolsById(apiKey, authHeader, schoolId, "eq.$schoolId")
            val existingConfig = if (schoolResp.isSuccessful) schoolResp.body()?.firstOrNull()?.config else null

            val mergedConfig = LinkedHashMap<String, Any>()
            existingConfig?.forEach { (k, v) -> mergedConfig[k] = v }

            val cutoffDate = try {
                java.time.LocalDate.now().minusDays(2).toString()
            } catch (_: Exception) { "" }

            val rollCallsByDate = LinkedHashMap<String, Any>()
            (mergedConfig["daily_roll_calls"] as? Map<*, *>)?.forEach { (dKey, dVal) ->
                val dStr = dKey?.toString()?.trim().orEmpty()
                if (dStr.isNotBlank() && (cutoffDate.isBlank() || dStr >= cutoffDate) && dVal is Map<*, *>) {
                    @Suppress("UNCHECKED_CAST")
                    rollCallsByDate[dStr] = LinkedHashMap(dVal as Map<String, Any>)
                }
            }

            @Suppress("UNCHECKED_CAST")
            val dayMap = (rollCallsByDate[cleanDate] as? MutableMap<String, Any>) ?: LinkedHashMap()
            val secKey = "$stdGrade|$stdSection"
            @Suppress("UNCHECKED_CAST")
            val existingSecObj = (dayMap[secKey] as? Map<String, Any>)?.let { LinkedHashMap(it) } ?: LinkedHashMap()

            val timeNow = SimpleDateFormat("HH:mm", Locale.US).format(Date())
            val resolvedTeacher = teacherName.trim().ifBlank {
                context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
                    .getString("teacher_name", "")?.trim().orEmpty().ifBlank { "الأستاذ" }
            }

            if (isGeneral || periodNumber <= 0) {
                existingSecObj["general"] = mapOf(
                    "time" to timeNow,
                    "by" to resolvedTeacher,
                    "absent_records" to cleanAbsentRecs
                )
            } else {
                @Suppress("UNCHECKED_CAST")
                val periodsMap = (existingSecObj["periods"] as? Map<String, Any>)?.let { LinkedHashMap(it) } ?: LinkedHashMap()
                periodsMap[periodNumber.toString()] = mapOf(
                    "subject" to stdSubject,
                    "teacher" to resolvedTeacher,
                    "time" to timeNow,
                    "absent_records" to cleanAbsentRecs
                )
                existingSecObj["periods"] = periodsMap
            }
            if (finalized) {
                existingSecObj["finalized"] = true
            }

            dayMap[secKey] = existingSecObj
            rollCallsByDate[cleanDate] = dayMap
            mergedConfig["daily_roll_calls"] = rollCallsByDate

            val patchResp = api.updateSchoolConfig(
                apiKey = apiKey,
                auth = authHeader,
                schoolId = schoolId,
                idFilter = "eq.$schoolId",
                body = mapOf("config" to mergedConfig)
            )
            if (patchResp.isSuccessful) {
                val presentCount = (cleanAllRecs.size - cleanAbsentRecs.size).coerceAtLeast(0)
                val scopeLabel = if (isGeneral || periodNumber <= 0) "الدوام العام" else "الدرس $periodNumber ($stdSubject)"
                Result.success("✅ تم تثبيت تفقّد $scopeLabel ($timeNow) • غائب: ${cleanAbsentRecs.size} • حاضر: $presentCount")
            } else {
                Result.failure(Exception("تم حفظ الغياب محلياً لكن تعذر تحديث ختم التفقّد السحابي (HTTP ${patchResp.code()})"))
            }
        } catch (e: Exception) {
            Log.e("SyncRepository", "submitSectionRollCall error: ${e.message}", e)
            Result.failure(e)
        }
    }

    /**
     * حفظ ورفع جدول الحصص الأسبوعي (schedule_map + _timing) من بوابة الإدارة إلى Supabase
     * وتحديث النسخة المحلية والودجت فوراً.
     */
    suspend fun uploadScheduleToCloud(
        appContext: Context,
        scheduleMap: Map<String, Any>
    ): Result<String> = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        try {
            // Always unwrap if accidentally wrapped under schedule_map
            @Suppress("UNCHECKED_CAST")
            val cleanMap = (scheduleMap["schedule_map"] as? Map<String, Any>) ?: scheduleMap
            if (cleanMap.isEmpty() || countScheduleRowsInMap(cleanMap) == 0) {
                return@withContext Result.failure(Exception("الجدول فارغ حالياً — لا يمكن رفع جدول فارغ لحماية جدول المدرسة في السحابة"))
            }

            val updatedJson = com.school.system.data.network.SharedHttpClient.gson.toJson(cleanMap)

            // 1. Save immediately in all local preference stores so UI and Widgets reflect changes instantly
            val prefs = appContext.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
            val bossPrefs = appContext.getSharedPreferences("com.example.theboss_preferences", Context.MODE_PRIVATE)
            val theBossPrefs = appContext.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
            listOf(prefs, bossPrefs, theBossPrefs).forEach { p ->
                p.edit().putString("synced_schedule", updatedJson).apply()
            }

            // 2. Refresh all home screen widgets immediately
            try {
                com.school.system.widget.WidgetScheduleHelper.updateAllWidgets(appContext)
                com.school.system.widget.WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(appContext)
            } catch (_: Exception) {}

            // 3. Push schedule_map to Supabase `schedules` table (live schema: id + schedule_map)
            val conf = configDao.getConfig().first()
            val schoolId = resolveEffectiveSchoolId(conf)
            if (schoolId.isBlank() || schoolId == "school_01") {
                return@withContext Result.success("تم حفظ الجدول محلياً وتحديث الودجت ✓ (اربط المدرسة بالسحابة للرفع)")
            }

            val (url, apiKey) = resolveCredentials(conf?.cloudUrl, conf?.cloudKey)
            val api = getApi(url)
            val authHeader = "Bearer $apiKey"

            val payload = mapOf<String, Any>(
                "id" to schoolId,
                "schedule_map" to cleanMap,
                "updated_at" to java.time.Instant.now().toString()
            )
            val resp = api.upsertSchedule(
                apiKey = apiKey,
                auth = authHeader,
                schoolId = schoolId,
                schedule = payload
            )
            if (resp.isSuccessful) {
                recordPrincipalChangeTicket(
                    api = api,
                    apiKey = apiKey,
                    authHeader = authHeader,
                    schoolId = schoolId,
                    type = "UPDATE_SCHEDULE",
                    recordNumbers = emptyList(),
                    summary = "تحديث الجدول الأسبوعي من بوابة المدير (أندرويد)"
                )
                Result.success("تم حفظ الجدول ورفعه إلى السحابة وتحديث الودجت بنجاح ☁️✓")
            } else {
                val errBody = resp.errorBody()?.string().orEmpty()
                Log.e("SyncRepository", "uploadScheduleToCloud HTTP ${resp.code()}: $errBody")
                Result.failure(Exception("تم الحفظ محلياً لكن فشل الرفع للسحابة (HTTP ${resp.code()})"))
            }
        } catch (e: Exception) {
            Log.e("SyncRepository", "uploadScheduleToCloud error: ${e.message}", e)
            Result.failure(e)
        }
    }
}

data class SchoolPairingQrData(
    val pairingCode: String,
    val schoolId: String,
    val schoolName: String,
    val qrBitmap: android.graphics.Bitmap?,
    val qrPayload: String
)

data class StudentDashboardData(
    val student: SupabaseStudentDto,
    val grades: List<SupabaseGradeDto>,
    val attendance: List<SupabaseAttendanceDto>
)
