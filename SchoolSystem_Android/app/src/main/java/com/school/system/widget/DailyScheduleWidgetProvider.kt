package com.school.system.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.widget.RemoteViews
import com.school.system.MainActivity
import com.school.system.R
import java.util.Calendar

class DailyScheduleWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId)
        }
        WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(context)
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        updateAppWidget(context, appWidgetManager, appWidgetId)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_REFRESH_WIDGET ||
            intent.action == ACTION_PREV_DAY ||
            intent.action == ACTION_NEXT_DAY ||
            intent.action == AppWidgetManager.ACTION_APPWIDGET_UPDATE
        ) {
            val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
            val bossPrefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
            if (intent.action == ACTION_PREV_DAY) {
                val currentIdx = prefs.getInt("widget_selected_day_idx", WidgetScheduleHelper.getDefaultDayIndex())
                val newIdx = if (currentIdx > 0) currentIdx - 1 else 4
                prefs.edit().putInt("widget_selected_day_idx", newIdx).apply()
                bossPrefs.edit().putInt("widget_selected_day_idx", newIdx).apply()
            } else if (intent.action == ACTION_NEXT_DAY) {
                val currentIdx = prefs.getInt("widget_selected_day_idx", WidgetScheduleHelper.getDefaultDayIndex())
                val newIdx = if (currentIdx < 4) currentIdx + 1 else 0
                prefs.edit().putInt("widget_selected_day_idx", newIdx).apply()
                bossPrefs.edit().putInt("widget_selected_day_idx", newIdx).apply()
            } else if (intent.action == ACTION_REFRESH_WIDGET) {
                if (intent.getBooleanExtra("reset_day", false)) {
                    val defIdx = WidgetScheduleHelper.getDefaultDayIndex()
                    prefs.edit().putInt("widget_selected_day_idx", defIdx).apply()
                    bossPrefs.edit().putInt("widget_selected_day_idx", defIdx).apply()
                }
            }

            val appWidgetManager = AppWidgetManager.getInstance(context)
            val componentName = ComponentName(context, DailyScheduleWidgetProvider::class.java)
            val appWidgetIds = appWidgetManager.getAppWidgetIds(componentName)

            for (appWidgetId in appWidgetIds) {
                updateAppWidget(context, appWidgetManager, appWidgetId)
            }
            WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(context)
        }
    }

    companion object {
        const val ACTION_REFRESH_WIDGET = "com.school.system.widget.ACTION_REFRESH"
        const val ACTION_PREV_DAY = "com.school.system.widget.ACTION_PREV_DAY"
        const val ACTION_NEXT_DAY = "com.school.system.widget.ACTION_NEXT_DAY"

        fun updateAppWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val views = RemoteViews(context.packageName, R.layout.widget_daily_schedule_compact)

            val dayName = WidgetScheduleHelper.getEffectiveDayArabic(context)
            views.setTextViewText(R.id.compact_day_text, dayName)

            val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
            val bossPrefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)

            val teacherNameInput = prefs.getString("teacher_name", null)?.takeIf { it.isNotBlank() }
                ?: bossPrefs.getString("teacher_name", null)?.takeIf { it.isNotBlank() }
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
            val isStudentMode = roleKey.contains("student") || (studentGrade.isNotBlank() && teacherNameInput.isBlank())

            val lessons = WidgetScheduleHelper.getTodayTeacherLessons(context)
            val nowMinutes = Calendar.getInstance().get(Calendar.HOUR_OF_DAY) * 60 + Calendar.getInstance().get(Calendar.MINUTE)

            var subject = ""
            var className = ""
            var timerText = "لا توجد حصص لك اليوم"
            var badgeText = "لا توجد حصص"
            var statusBg = R.drawable.widget_compact_normal_bg
            var timerColor = "#FDE047"

            val currentLesson = lessons.firstOrNull { lesson ->
                val start = lesson.startHour * 60 + lesson.startMinute
                val end = lesson.endHour * 60 + lesson.endMinute
                nowMinutes in start..end
            }

            if (currentLesson != null) {
                subject = WidgetScheduleHelper.cleanSubjectName(currentLesson.subject)
                className = if (isStudentMode) {
                    if (currentLesson.teacherName.isNotBlank()) WidgetScheduleHelper.cleanTeacherFirstName(currentLesson.teacherName) else ""
                } else {
                    WidgetScheduleHelper.cleanClassName(currentLesson.className)
                }
                val remaining = (currentLesson.endHour * 60 + currentLesson.endMinute) - nowMinutes
                badgeText = "الآن"
                timerText = if (remaining <= 0) "انتهت الحصة" else "متبقي ${remaining} دقيقة"
                statusBg = if (remaining <= 5) R.drawable.widget_compact_urgent_bg else R.drawable.widget_compact_ongoing_bg
                timerColor = if (remaining <= 5) "#FECACA" else "#FDE047"
            } else {
                val nextLesson = lessons.firstOrNull { lesson ->
                    val start = lesson.startHour * 60 + lesson.startMinute
                    start > nowMinutes
                }
                if (nextLesson != null) {
                    subject = WidgetScheduleHelper.cleanSubjectName(nextLesson.subject)
                    className = if (isStudentMode) {
                        if (nextLesson.teacherName.isNotBlank()) WidgetScheduleHelper.cleanTeacherFirstName(nextLesson.teacherName) else ""
                    } else {
                        WidgetScheduleHelper.cleanClassName(nextLesson.className)
                    }
                    val start = nextLesson.startHour * 60 + nextLesson.startMinute
                    val remaining = start - nowMinutes
                    badgeText = "قادم"
                    timerText = if (remaining <= 0) "يبدأ الآن" else "يبدأ خلال ${remaining} دقيقة"
                    statusBg = if (remaining <= 10) R.drawable.widget_compact_ongoing_bg else R.drawable.widget_compact_normal_bg
                    timerColor = if (remaining <= 10) "#BAE6FD" else "#FDE047"
                } else if (lessons.isNotEmpty()) {
                    val lastLesson = lessons.last()
                    subject = WidgetScheduleHelper.cleanSubjectName(lastLesson.subject)
                    className = if (isStudentMode) {
                        if (lastLesson.teacherName.isNotBlank()) WidgetScheduleHelper.cleanTeacherFirstName(lastLesson.teacherName) else ""
                    } else {
                        WidgetScheduleHelper.cleanClassName(lastLesson.className)
                    }
                    badgeText = "انتهى"
                    timerText = "تمت الحصص اليوم"
                    statusBg = R.drawable.widget_compact_normal_bg
                    timerColor = "#E2E8F0"
                } else {
                    subject = "لا توجد حصص"
                    className = ""
                    badgeText = "لا توجد حصص"
                    timerText = "لا توجد حصص لك اليوم"
                    statusBg = R.drawable.widget_compact_normal_bg
                    timerColor = "#E2E8F0"
                }
            }

            if (subject.isBlank()) {
                subject = if (isStudentMode) "جدول الطالب" else "جدول الحصص"
            }
            if (className.isBlank() && isStudentMode && studentGrade.isNotBlank()) {
                className = "${WidgetScheduleHelper.cleanClassName(studentGrade)}${if (studentSection.isNotBlank()) "/$studentSection" else ""}"
            }

            views.setTextViewText(R.id.compact_badge_text, badgeText)
            views.setTextViewText(R.id.compact_subject_text, subject)
            views.setTextViewText(R.id.compact_class_text, className)
            views.setTextViewText(R.id.compact_timer_text, timerText)
            views.setTextColor(R.id.compact_timer_text, Color.parseColor(timerColor))
            views.setInt(R.id.compact_widget_root, "setBackgroundResource", statusBg)

            val prevIntent = Intent(context, DailyScheduleWidgetProvider::class.java).apply {
                action = ACTION_PREV_DAY
                setPackage(context.packageName)
            }
            val prevPending = PendingIntent.getBroadcast(
                context,
                101,
                prevIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.compact_btn_prev_day, prevPending)

            val nextIntent = Intent(context, DailyScheduleWidgetProvider::class.java).apply {
                action = ACTION_NEXT_DAY
                setPackage(context.packageName)
            }
            val nextPending = PendingIntent.getBroadcast(
                context,
                102,
                nextIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.compact_btn_next_day, nextPending)

            val refreshIntent = Intent(context, DailyScheduleWidgetProvider::class.java).apply {
                action = ACTION_REFRESH_WIDGET
                putExtra("reset_day", true)
                setPackage(context.packageName)
            }
            val refreshPendingIntent = PendingIntent.getBroadcast(
                context,
                103,
                refreshIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.compact_btn_refresh, refreshPendingIntent)

            val mainIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val mainPendingIntent = PendingIntent.getActivity(
                context,
                201,
                mainIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.compact_widget_root, mainPendingIntent)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}