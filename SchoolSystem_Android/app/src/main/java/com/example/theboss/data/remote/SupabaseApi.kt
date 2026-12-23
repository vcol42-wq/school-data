package com.example.theboss.data.remote

import retrofit2.Response
import retrofit2.http.*

interface SupabaseApi {
    
    @GET("schools")
    suspend fun getSchools(
        @Query("id") idFilter: String? = null,
        @Query("select") select: String = "*"
    ): Response<List<School>>

    @GET("schools")
    suspend fun getSchoolByCode(
        @Query("pairing_code") pairingCodeFilter: String? = null,
        @Query("id") idFilter: String? = null,
        @Query("select") select: String = "*"
    ): Response<List<School>>

    @POST("join_requests")
    @Headers("Prefer: resolution=merge-duplicates,return=representation")
    suspend fun submitJoinRequest(
        @Body request: JoinRequest,
        @Query("on_conflict") onConflict: String = "school_id,device_id"
    ): Response<List<JoinRequest>>

    @GET("join_requests")
    suspend fun checkRequestStatus(
        @Query("device_id") deviceFilter: String,
        @Query("school_id") schoolFilter: String,
        @Query("select") select: String = "*"
    ): Response<List<JoinRequest>>

    @GET("students")
    suspend fun getStudents(
        @Query("school_id") schoolFilter: String,
        @Query("current_grade") gradeFilter: String? = null,
        @Query("section") sectionFilter: String? = null,
        @Query("select") select: String = "*"
    ): Response<List<StudentRemoteDto>>

    // جلب العدد التراكمي الكلي للغيابات للطالب (رقم خفيف واحد في جدول students)
    @GET("students")
    suspend fun getStudentByRecord(
        @Query("school_id") schoolFilter: String,
        @Query("record_number") recordFilter: String,
        @Query("select") select: String = "record_number,full_name,absences_count"
    ): Response<List<StudentRemoteDto>>

    // جلب إعدادات التطبيق (مثل مفتاح Gemini API) من جدول app_config
    @GET("app_config")
    suspend fun getAppConfig(
        @Query("key") keyFilter: String,
        @Query("select") select: String = "*"
    ): Response<List<AppConfigDto>>

    // جلب الجدول الدراسي
    @GET("timetable")
    suspend fun getTimetable(
        @Query("school_id") schoolFilter: String,
        @Query("select") select: String = "*"
    ): Response<List<TimetableDto>>

    // جلب خريطة الجدول الأسبوعي للمدرسة من جدول schedules بـ id الأساسي للمدرسة
    @GET("schedules")
    suspend fun getSchoolSchedule(
        @Query("id") idFilter: String,
        @Query("select") select: String = "*"
    ): Response<List<ScheduleDto>>

    // جلب خريطة الجدول بمطابقة id أو school_id لضمان عدم اختفاء الجدول
    @GET("schedules")
    suspend fun getSchoolScheduleByOr(
        @Query("or") orFilter: String,
        @Query("select") select: String = "*"
    ): Response<List<ScheduleDto>>

    // جلب تعليمات الأساتذة والواجبات
    @GET("assignments")
    suspend fun getTeacherInstructions(
        @Query("school_id") schoolFilter: String,
        @Query("select") select: String = "*"
    ): Response<List<AssignmentDto>>

    @GET("directives")
    suspend fun getStudentDirectives(
        @Query("school_id") schoolFilter: String,
        @Query("target_role") roleFilter: String? = null,
        @Query("is_active") activeFilter: String = "eq.true",
        @Query("order") order: String = "created_at.desc",
        @Query("select") select: String = "*"
    ): Response<List<DirectiveDto>>

    // جلب الواجبات والدروس اليومية
    @GET("daily_assignments")
    suspend fun getDailyAssignments(
        @Query("school_id") schoolFilter: String,
        @Query("class_name") classFilter: String? = null,
        @Query("section") sectionFilter: String? = null,
        @Query("or") orFilter: String? = null,
        @Query("order") order: String = "created_at.desc",
        @Query("select") select: String = "*"
    ): Response<List<DailyAssignmentDto>>

    // جلب سجل الغيابات (الجدول السحابي يستخدم عمود date)
    @GET("attendance")
    suspend fun getAttendance(
        @Query("school_id") schoolFilter: String,
        @Query("student_record_number") recordFilter: String,
        @Query("order") order: String = "date.desc",
        @Query("select") select: String = "*"
    ): Response<List<AttendanceDto>>

    // جلب درجات الطالب المرفوعة من الأساتذة (تُصفّى بدقة حسب الأشهر التي فعّل الأستاذ نشرها)
    @GET("grades")
    suspend fun getStudentGrades(
        @Query("school_id") schoolFilter: String,
        @Query("student_record_number") recordFilter: String,
        @Query("select") select: String = "*"
    ): Response<List<GradeDto>>

    // إرسال رسالة مباشرة / سؤال للأستاذ
    @POST("direct_messages")
    @Headers("Prefer: return=representation")
    suspend fun sendDirectMessage(
        @Body message: DirectMessageDto
    ): Response<List<DirectMessageDto>>

    // جلب المحادثات والرسائل المباشرة
    @GET("direct_messages")
    suspend fun getDirectMessages(
        @Query("school_id") schoolFilter: String,
        @Query("or") orFilter: String? = null,
        @Query("order") order: String = "created_at.asc",
        @Query("select") select: String = "*"
    ): Response<List<DirectMessageDto>>

    // جلب المعلمين المسندين
    @GET("teacher_assignments")
    suspend fun getTeacherAssignments(
        @Query("school_id") schoolFilter: String,
        @Query("select") select: String = "*"
    ): Response<List<TeacherAssignmentDto>>

    // جلب تعيينات المواد والتخصصات
    @GET("subject_assignments")
    suspend fun getSubjectAssignments(
        @Query("school_id") schoolFilter: String,
        @Query("select") select: String = "*"
    ): Response<List<SubjectAssignmentDto>>

    // جلب بيانات المعلمين
    @GET("teachers")
    suspend fun getTeachers(
        @Query("school_id") schoolFilter: String,
        @Query("select") select: String = "*"
    ): Response<List<TeacherDto>>
}
