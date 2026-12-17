package com.school.system.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.widget.RemoteViews
import com.school.system.MainActivity
import com.school.system.R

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
        when (intent.action) {
            ACTION_PREV_DAY -> {
                val currentIdx = WidgetScheduleHelper.getEffectiveDayIndex(context)
                val newIdx = if (currentIdx > 0) currentIdx - 1 else 4
                WidgetScheduleHelper.saveManualDaySelection(context, newIdx)
                WidgetScheduleHelper.updateAllWidgets(context, resetDayToToday = false)
            }
            ACTION_NEXT_DAY -> {
                val currentIdx = WidgetScheduleHelper.getEffectiveDayIndex(context)
                val newIdx = if (currentIdx < 4) currentIdx + 1 else 0
                WidgetScheduleHelper.saveManualDaySelection(context, newIdx)
                WidgetScheduleHelper.updateAllWidgets(context, resetDayToToday = false)
            }
            ACTION_REFRESH_WIDGET, AppWidgetManager.ACTION_APPWIDGET_UPDATE -> {
                val shouldReset = intent.getBooleanExtra("reset_day", true)
                WidgetScheduleHelper.updateAllWidgets(context, resetDayToToday = shouldReset)
            }
        }
    }

    companion object {
        const val ACTION_REFRESH_WIDGET = "com.school.system.widget.ACTION_REFRESH"
        const val ACTION_PREV_DAY = "com.school.system.widget.ACTION_PREV_DAY"
        const val ACTION_NEXT_DAY = "com.school.system.widget.ACTION_NEXT_DAY"

        private fun formatHourMin(minuteOfDay: Int): String {
            val hour = minuteOfDay / 60
            val minute = minuteOfDay % 60
            val h12 = if (hour > 12) hour - 12 else if (hour == 0) 12 else hour
            return String.format(java.util.Locale.US, "%d:%02d", h12, minute)
        }

        private fun getDotsTracker(lessonNum: Int): String {
            return when (lessonNum) {
                1 -> "⦿ ○ ○ ○ ○ ○"
                2 -> "● ⦿ ○ ○ ○ ○"
                3 -> "● ● ⦿ ○ ○ ○"
                4 -> "● ● ● ⦿ ○ ○"
                5 -> "● ● ● ● ⦿ ○"
                6 -> "● ● ● ● ● ⦿"
                else -> "○ ○ ○ ○ ○ ○"
            }
        }

        fun updateAppWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            try {
                val views = RemoteViews(context.packageName, R.layout.widget_daily_schedule_compact)

                val dayName = WidgetScheduleHelper.getEffectiveDayArabic(context)
                val realDayArabic = WidgetScheduleHelper.getRealCurrentDayArabic()
                val isViewingRealToday = (realDayArabic.isNotBlank() && dayName == realDayArabic)
                val isManualOverride = WidgetScheduleHelper.isUsingManualDayOverride(context)

                val dayHeaderLabel = when {
                    isViewingRealToday -> "اليوم • $dayName"
                    isManualOverride -> "استعراض • $dayName"
                    else -> "القادم • $dayName"
                }
                views.setTextViewText(R.id.compact_day_text, dayHeaderLabel)

                val lessons = WidgetScheduleHelper.getTeacherLessonsForDay(context, dayName)
                val windows = WidgetScheduleHelper.getLessonWindows(context)
                val state = WidgetScheduleHelper.getCurrentLessonState(context)

                var lessonTitle = "الدرس 1"
                var subTimeText = "08:00 - 08:45"
                var timerText = "يبدأ 8:00"
                var badgeText = "قادم ⏳"
                var dotsTracker = "⦿ ○ ○ ○ ○ ○"
                var statusBg = R.drawable.widget_compact_normal_bg
                var timerColor = "#7DD3FC"
                var badgeColor = "#F8FAFC"

                if (!isViewingRealToday) {
                    val firstTeacherLesson = lessons.firstOrNull()
                    val targetWindow = if (firstTeacherLesson != null) {
                        windows.firstOrNull { it.lessonNumber == firstTeacherLesson.lessonNumber } ?: windows.firstOrNull()
                    } else {
                        windows.firstOrNull()
                    }
                    val targetNum = targetWindow?.lessonNumber ?: 1
                    val startStr = targetWindow?.startMinuteOfDay?.let { formatHourMin(it) } ?: "8:00"
                    val endStr = targetWindow?.endMinuteOfDay?.let { formatHourMin(it) } ?: "8:45"

                    lessonTitle = if (firstTeacherLesson != null) {
                        "الدرس $targetNum • ${firstTeacherLesson.subject}"
                    } else {
                        "الدرس $targetNum"
                    }
                    subTimeText = if (firstTeacherLesson != null) {
                        "${firstTeacherLesson.className} • $startStr - $endStr"
                    } else {
                        "$startStr - $endStr"
                    }
                    timerText = "يبدأ $startStr"
                    badgeText = if (firstTeacherLesson != null) "حصة تدريس 📚" else "شاغر للأستاذ ☕"
                    dotsTracker = getDotsTracker(targetNum)
                    statusBg = R.drawable.widget_compact_normal_bg
                    timerColor = "#7DD3FC"
                    badgeColor = "#BAE6FD"
                } else {
                    when {
                        // 1. أثناء وقت الدرس الجاري الآن
                        state.isOngoing && state.activeWindow != null -> {
                            val w = state.activeWindow
                            val remaining = state.remainingMinutes
                            val endStr = formatHourMin(w.endMinuteOfDay)
                            val myLesson = lessons.firstOrNull { it.lessonNumber == w.lessonNumber }
                            val isUrgent = remaining <= 5

                            lessonTitle = if (myLesson != null) {
                                "الدرس ${w.lessonNumber} • ${myLesson.subject}"
                            } else {
                                "الدرس ${w.lessonNumber}"
                            }
                            subTimeText = if (myLesson != null) {
                                "${myLesson.className} • ينتهي $endStr"
                            } else {
                                "ينتهي $endStr"
                            }
                            timerText = "متبقي $remaining د"
                            badgeText = if (myLesson != null) "حصة الآن 🟢" else "شاغر للأستاذ ☕"
                            dotsTracker = getDotsTracker(w.lessonNumber)
                            statusBg = if (isUrgent) R.drawable.widget_compact_urgent_bg else R.drawable.widget_compact_ongoing_bg
                            timerColor = if (isUrgent) "#FEF08A" else "#6EE7B7"
                            badgeColor = if (isUrgent) "#FDE68A" else "#FFFFFF"
                        }
                        // 2. استراحة بين درسين أو قبل بداية الدرس القادم اليوم -> ينتقل تلقائياً للدرس التالي
                        state.nextWindow != null -> {
                            val nextW = state.nextWindow
                            val remaining = state.remainingMinutes
                            val startStr = formatHourMin(nextW.startMinuteOfDay)
                            val endStr = formatHourMin(nextW.endMinuteOfDay)
                            val myLesson = lessons.firstOrNull { it.lessonNumber == nextW.lessonNumber }

                            lessonTitle = if (myLesson != null) {
                                "الدرس ${nextW.lessonNumber} • ${myLesson.subject}"
                            } else {
                                "الدرس ${nextW.lessonNumber}"
                            }
                            subTimeText = when {
                                state.isBreakNow && myLesson != null -> "استراحة 🔔 • ${myLesson.className}"
                                state.isBreakNow -> "استراحة فرصة 🔔 • $startStr - $endStr"
                                myLesson != null -> "${myLesson.className} • $startStr - $endStr"
                                else -> "$startStr - $endStr"
                            }
                            timerText = if (remaining <= 15) "بعد $remaining د ($startStr)" else "يبدأ $startStr"
                            badgeText = when {
                                state.isBreakNow && myLesson != null -> "التالي: حصتك ⏳"
                                state.isBreakNow -> "فرصة بين الحصص ☕"
                                myLesson != null -> "حصة قادمة ⏳"
                                else -> "شاغر للأستاذ ☕"
                            }
                            dotsTracker = getDotsTracker(nextW.lessonNumber)
                            statusBg = R.drawable.widget_compact_normal_bg
                            timerColor = if (remaining <= 10) "#FEF08A" else "#7DD3FC"
                            badgeColor = if (state.isBreakNow) "#FEF08A" else "#E2E8F0"
                        }
                        // 3. اكتمل الدوام الرسمي لهذا اليوم
                        else -> {
                            lessonTitle = "اكتمل الدوام"
                            subTimeText = "انتهت حصص يوم $dayName 🏫"
                            timerText = "تمت الحصص ✓"
                            badgeText = "تم الدوام 🏁"
                            dotsTracker = "● ● ● ● ● ●"
                            statusBg = R.drawable.widget_compact_finished_bg
                            timerColor = "#A7F3D0"
                            badgeColor = "#E0E7FF"
                        }
                    }
                }

                views.setTextViewText(R.id.compact_lesson_title, lessonTitle)
                views.setTextViewText(R.id.compact_sub_time_text, subTimeText)
                views.setTextViewText(R.id.compact_timer_text, timerText)
                views.setTextColor(R.id.compact_timer_text, Color.parseColor(timerColor))
                views.setTextViewText(R.id.compact_dots_tracker, dotsTracker)
                views.setTextViewText(R.id.compact_badge_text, badgeText)
                views.setTextColor(R.id.compact_badge_text, Color.parseColor(badgeColor))
                views.setInt(R.id.compact_widget_root, "setBackgroundResource", statusBg)

                // Open App when tapping lesson title area
                val openAppIntent = Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                }
                val openAppPending = PendingIntent.getActivity(
                    context,
                    100,
                    openAppIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.compact_lesson_title, openAppPending)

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
                views.setOnClickPendingIntent(R.id.compact_day_text, refreshPendingIntent)

                appWidgetManager.updateAppWidget(appWidgetId, views)
            } catch (e: Exception) {
                android.util.Log.e("DailyWidget", "Failed to update widget: ${e.message}", e)
                try {
                    val fallbackViews = RemoteViews(context.packageName, R.layout.widget_daily_schedule_compact)
                    fallbackViews.setTextViewText(R.id.compact_day_text, "جدول الحصص اليومي")
                    fallbackViews.setTextViewText(R.id.compact_lesson_title, "الجدول المدرسي")
                    fallbackViews.setTextViewText(R.id.compact_sub_time_text, "المس للتحديث")
                    fallbackViews.setTextViewText(R.id.compact_timer_text, "الدوام")
                    val refreshIntent = Intent(context, DailyScheduleWidgetProvider::class.java).apply {
                        action = ACTION_REFRESH_WIDGET
                        putExtra("reset_day", true)
                        setPackage(context.packageName)
                    }
                    val refreshPending = PendingIntent.getBroadcast(
                        context,
                        appWidgetId,
                        refreshIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                    fallbackViews.setOnClickPendingIntent(R.id.compact_widget_root, refreshPending)
                    appWidgetManager.updateAppWidget(appWidgetId, fallbackViews)
                } catch (_: Exception) {}
            }
        }
    }
}
