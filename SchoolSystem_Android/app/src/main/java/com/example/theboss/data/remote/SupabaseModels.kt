package com.example.theboss.data.remote

import com.google.gson.annotations.SerializedName

data class School(
    @SerializedName("id") val id: String,
    @SerializedName("school_code") val schoolCode: String? = null,
    @SerializedName("school_name") val schoolName: String? = null,
    @SerializedName("name") val name: String? = null,
    @SerializedName("pairing_code") val pairingCode: String? = null,
    @SerializedName("config") val config: Map<String, Any>? = null
)

data class JoinRequest(
    @SerializedName("id") val id: String? = null,
    @SerializedName("school_id") val schoolId: String,
    @SerializedName("role") val role: String = "student",
    @SerializedName("full_name") val fullName: String,
    @SerializedName("device_id") val deviceId: String,
    @SerializedName("class_name") val className: String? = null,
    @SerializedName("section_name") val sectionName: String? = null,
    @SerializedName("status") val status: String = "approved"
)

data class GradeDto(
    @SerializedName("school_id") val schoolId: String,
    @SerializedName("student_record_number") val studentRecordNumber: String,
    @SerializedName("subject") val subject: String,
    @SerializedName("grade") val grade: String? = null,
    @SerializedName("section") val section: String? = null,
    @SerializedName("marks") val marks: Map<String, Any>? = null
)

data class StudentRemoteDto(
    @SerializedName("id") val id: String? = null,
    @SerializedName("school_id") val schoolId: String? = null,
    @SerializedName("record_number") val recordNumber: String,
    @SerializedName("full_name") val fullName: String,
    @SerializedName("current_grade") val currentGrade: String? = null,
    @SerializedName("section") val section: String? = null,
    @SerializedName("first_name") val firstName: String? = null,
    @SerializedName("second_name") val secondName: String? = null,
    @SerializedName("third_name") val thirdName: String? = null,
    @SerializedName("fourth_name") val fourthName: String? = null,
    @SerializedName("title_name") val titleName: String? = null,
    @SerializedName("absences_count") val absencesCount: Int? = 0
)

// نموذج جدول إعدادات التطبيق (app_config) في Supabase
data class AppConfigDto(
    @SerializedName("key") val key: String,
    @SerializedName("value") val value: String,
    @SerializedName("school_id") val schoolId: String? = null
)

data class TimetableDto(
    @SerializedName("day") val day: String,
    @SerializedName("subject_name") val subjectName: String,
    @SerializedName("teacher_name") val teacherName: String,
    @SerializedName("start_time") val startTime: String,
    @SerializedName("end_time") val endTime: String
)

data class ScheduleDto(
    @SerializedName("id") val id: String,
    @SerializedName("schedule_map") val scheduleMap: Map<String, Any>? = null,
    @SerializedName("updated_at") val updatedAt: String? = null
)

data class AssignmentDto(
    @SerializedName("id") val id: String,
    @SerializedName("subject_id") val subjectId: String,
    @SerializedName("title") val title: String,
    @SerializedName("description") val description: String,
    @SerializedName("due_date") val dueDate: Long
)

data class DirectiveDto(
    @SerializedName("id") val id: String,
    @SerializedName("school_id") val schoolId: String,
    @SerializedName("title") val title: String,
    @SerializedName("content") val content: String,
    @SerializedName("target_role") val targetRole: String = "all",
    @SerializedName("is_active") val isActive: Boolean = true,
    @SerializedName("created_at") val createdAt: String? = null
) {
    fun hasEmbeddedImage(): Boolean {
        return content.contains("[IMG_DATA]") && content.contains("[/IMG_DATA]")
    }

    fun extractImageBase64(): String? {
        val startTag = "[IMG_DATA]"
        val endTag = "[/IMG_DATA]"
        val start = content.indexOf(startTag)
        val end = content.indexOf(endTag)
        if (start == -1 || end <= start) return null
        val raw = content.substring(start + startTag.length, end).trim()
        if (raw.isBlank()) return null
        val commaIdx = raw.indexOf("base64,")
        return if (commaIdx != -1) raw.substring(commaIdx + 7).trim() else raw
    }

    fun cleanTextForDisplay(): String {
        val startTag = "[IMG_DATA]"
        val endTag = "[/IMG_DATA]"
        val start = content.indexOf(startTag)
        val end = content.indexOf(endTag)
        if (start == -1 || end <= start) return content.trim()
        val before = content.substring(0, start).trim()
        val after = content.substring(end + endTag.length).trim()
        return listOf(before, after).filter { it.isNotBlank() }.joinToString("\n").trim()
    }
}

data class DailyAssignmentDto(
    @SerializedName("id") val id: String? = null,
    @SerializedName("school_id") val schoolId: String,
    @SerializedName("teacher_id") val teacherId: String,
    @SerializedName("class_name") val className: String,
    @SerializedName("section") val section: String,
    @SerializedName("subject_name") val subjectName: String,
    @SerializedName("title") val title: String,
    @SerializedName("description") val description: String? = null,
    @SerializedName("due_date") val dueDate: String? = null,
    @SerializedName("is_private_tutoring") val isPrivateTutoring: Boolean = false,
    @SerializedName("student_record_number") val studentRecordNumber: String? = null,
    @SerializedName("created_at") val createdAt: String? = null
)

data class DirectMessageDto(
    @SerializedName("id") val id: String? = null,
    @SerializedName("school_id") val schoolId: String,
    @SerializedName("sender_id") val senderId: String,
    @SerializedName("sender_role") val senderRole: String, // 'teacher' or 'student'
    @SerializedName("receiver_id") val receiverId: String,
    @SerializedName("subject_name") val subjectName: String? = null,
    @SerializedName("message_text") val messageText: String,
    @SerializedName("created_at") val createdAt: String? = null,
    @SerializedName("is_read") val isRead: Boolean = false
)

data class TeacherAssignmentDto(
    @SerializedName("id") val id: Any? = null,
    @SerializedName("school_id") val schoolId: String? = null,
    @SerializedName("teacher_id") val teacherId: String? = null,
    @SerializedName("class_name") val className: String? = null,
    @SerializedName("section") val section: String? = null,
    @SerializedName("subject_name") val subjectName: String? = null
)

data class SubjectAssignmentDto(
    @SerializedName("id") val id: Any? = null,
    @SerializedName("school_id") val schoolId: String? = null,
    @SerializedName("grade") val grade: String? = null,
    @SerializedName("section") val section: String? = null,
    @SerializedName("subject") val subject: String? = null,
    @SerializedName("teacher_name") val teacherName: String? = null,
    @SerializedName("secret_code") val secretCode: String? = null
)

data class TeacherDto(
    @SerializedName("id") val id: String,
    @SerializedName("school_id") val schoolId: String,
    @SerializedName("name") val name: String,
    @SerializedName("specialization") val specialization: String? = null
)

data class AttendanceDto(
    @SerializedName("id") val id: String? = null,
    @SerializedName("school_id") val schoolId: String = "",
    @SerializedName("student_record_number") val studentRecordNumber: String = "",
    @SerializedName("date") val date: String? = null,
    @SerializedName("date_string") val dateString: String? = null,
    @SerializedName("status") val status: String = "absent",
    @SerializedName("subject") val subject: String? = null,
    @SerializedName("period_number") val periodNumber: Int? = null,
    @SerializedName("teacher_id") val teacherId: String? = null
) {
    fun resolvedDate(): String = (date ?: dateString ?: "").trim()
}

data class TodayPeriodStatus(
    @SerializedName("period_number") val periodNumber: Int,
    @SerializedName("subject") val subject: String = "",
    @SerializedName("teacher") val teacher: String = "",
    @SerializedName("time") val time: String = "",
    @SerializedName("state") val state: String = "none" // "present", "absent", "pending", "none"
)

data class TodayAttendanceSnapshot(
    @SerializedName("date_string") val dateString: String = "",
    @SerializedName("general_state") val generalState: String = "waiting", // "waiting", "present", "absent", "finalized_present", "weekend"
    @SerializedName("general_label") val generalLabel: String = "بانتظار تسجيل دوام اليوم",
    @SerializedName("general_detail") val generalDetail: String = "سيظهر حضور الطالب تلقائياً فور تفقّد الشعبة",
    @SerializedName("current_lesson_number") val currentLessonNumber: Int? = null,
    @SerializedName("current_lesson_subject") val currentLessonSubject: String? = null,
    @SerializedName("current_lesson_state") val currentLessonState: String = "none", // "present", "absent", "pending", "none"
    @SerializedName("current_lesson_detail") val currentLessonDetail: String = "",
    @SerializedName("period_statuses") val periodStatuses: List<TodayPeriodStatus> = emptyList(),
    @SerializedName("is_finalized") val isFinalized: Boolean = false
)

data class StudentReportCardRow(
    @SerializedName("subject") val subject: String,
    @SerializedName("m1") val m1: Int? = null,
    @SerializedName("m2") val m2: Int? = null,
    @SerializedName("m1_3") val m1_3: Int? = null,
    @SerializedName("term1") val term1: Int? = null,
    @SerializedName("midterm") val midterm: Int? = null,
    @SerializedName("m3") val m3: Int? = null,
    @SerializedName("m4") val m4: Int? = null,
    @SerializedName("m2_3") val m2_3: Int? = null,
    @SerializedName("term2") val term2: Int? = null,
    @SerializedName("annual") val annual: Int? = null,
    @SerializedName("final_grade") val finalGrade: Int? = null,
    @SerializedName("published_stages") val publishedStages: List<String> = emptyList()
)


