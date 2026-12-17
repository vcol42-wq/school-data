package com.school.system.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.widget.RemoteViews
import com.school.system.R

class FullScheduleWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId)
        }
        appWidgetManager.notifyAppWidgetViewDataChanged(appWidgetIds, R.id.widget_list_view)
        WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(context)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        when (intent.action) {
            ACTION_REFRESH_WIDGET, AppWidgetManager.ACTION_APPWIDGET_UPDATE -> {
                val shouldReset = intent.action == ACTION_REFRESH_WIDGET &&
                    intent.getBooleanExtra("reset_day", true)
                WidgetScheduleHelper.updateAllWidgets(context, resetDayToToday = shouldReset)
            }
            ACTION_SELECT_DAY -> {
                val dayIdx = intent.getIntExtra(EXTRA_DAY_INDEX, WidgetScheduleHelper.getDefaultDayIndex(context))
                WidgetScheduleHelper.saveManualDaySelection(context, dayIdx)
                WidgetScheduleHelper.updateAllWidgets(context, resetDayToToday = false)
            }
        }
    }

    companion object {
        const val ACTION_REFRESH_WIDGET = "com.school.system.widget.ACTION_REFRESH_FULL"
        const val ACTION_SELECT_DAY = "com.school.system.widget.ACTION_SELECT_DAY"
        const val EXTRA_DAY_INDEX = "extra_day_index"

        private fun formatHourMin(minuteOfDay: Int): String {
            val h = minuteOfDay / 60
            val m = minuteOfDay % 60
            val h12 = if (h > 12) h - 12 else if (h == 0) 12 else h
            return String.format(java.util.Locale.US, "%d:%02d", h12, m)
        }

        fun updateAppWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val views = RemoteViews(context.packageName, R.layout.widget_full_schedule)

            val currentDayName = WidgetScheduleHelper.getEffectiveDayArabic(context)
            val realTodayArabic = WidgetScheduleHelper.getRealCurrentDayArabic()
            val isViewingRealToday = (realTodayArabic.isNotBlank() && currentDayName == realTodayArabic)
            val isManualOverride = WidgetScheduleHelper.isUsingManualDayOverride(context)

            val dayButtons = listOf(
                R.id.btn_day_sun,
                R.id.btn_day_mon,
                R.id.btn_day_tue,
                R.id.btn_day_wed,
                R.id.btn_day_thu
            )
            val daysArabic = listOf("الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس")

            for (idx in 0..4) {
                val btnId = dayButtons[idx]
                val isSelected = (daysArabic[idx] == currentDayName)

                if (isSelected) {
                    views.setInt(btnId, "setBackgroundResource", R.drawable.widget_day_selected_bg)
                    views.setTextColor(btnId, Color.parseColor("#090E1A"))
                } else {
                    views.setInt(btnId, "setBackgroundResource", R.drawable.widget_day_unselected_bg)
                    views.setTextColor(btnId, Color.parseColor("#F1F5F9"))
                }

                val dayIntent = Intent(context, FullScheduleWidgetProvider::class.java).apply {
                    action = ACTION_SELECT_DAY
                    putExtra(EXTRA_DAY_INDEX, idx)
                    setPackage(context.packageName)
                }
                val dayPendingIntent = PendingIntent.getBroadcast(
                    context,
                    200 + idx,
                    dayIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(btnId, dayPendingIntent)
            }

            // Live Lesson State & Auto-Status Banner
            val lessonState = WidgetScheduleHelper.getCurrentLessonState(context)
            val teacherLessons = WidgetScheduleHelper.getTeacherLessonsForDay(context, currentDayName)
            val activeLessonNum = if (isViewingRealToday && lessonState.isOngoing) lessonState.activeLessonNumber else 0
            val nextLessonNum = if (isViewingRealToday && !lessonState.isOngoing && lessonState.upcomingLessonNumber > 0) {
                lessonState.upcomingLessonNumber
            } else 0

            val (statusText, statusColor) = when {
                !isViewingRealToday && isManualOverride -> {
                    "📅 استعراض $currentDayName • يعود تلقائياً لليوم الفعلي" to "#FDE68A"
                }
                !isViewingRealToday -> {
                    val firstStart = lessonState.nextWindow?.startMinuteOfDay?.let { formatHourMin(it) } ?: "8:00"
                    "📅 دوام $currentDayName القادم • يبدأ الدرس 1 الساعة $firstStart" to "#BAE6FD"
                }
                lessonState.isOngoing -> {
                    val myLesson = teacherLessons.firstOrNull { it.lessonNumber == lessonState.activeLessonNumber }
                    val myDetail = if (myLesson != null) " • ${myLesson.subject} (${myLesson.className})" else ""
                    val remColor = if (lessonState.remainingMinutes <= 5) "#FCA5A5" else "#6EE7B7"
                    "🟢 الآن: الدرس ${lessonState.activeLessonNumber}$myDetail • متبقي ${lessonState.remainingMinutes} د" to remColor
                }
                lessonState.isBreakNow && lessonState.nextWindow != null -> {
                    val nextNum = lessonState.nextWindow.lessonNumber
                    val startStr = formatHourMin(lessonState.nextWindow.startMinuteOfDay)
                    val myNext = teacherLessons.firstOrNull { it.lessonNumber == nextNum }
                    val myDetail = if (myNext != null) " • ${myNext.subject} (${myNext.className})" else ""
                    "⏳ استراحة • القادم: الدرس $nextNum$myDetail ($startStr - بعد ${lessonState.remainingMinutes} د)" to "#FEF08A"
                }
                lessonState.isBeforeSchool && lessonState.nextWindow != null -> {
                    val nextNum = lessonState.nextWindow.lessonNumber
                    val startStr = formatHourMin(lessonState.nextWindow.startMinuteOfDay)
                    val myNext = teacherLessons.firstOrNull { it.lessonNumber == nextNum }
                    val myDetail = if (myNext != null) " • ${myNext.subject} (${myNext.className})" else ""
                    "🔔 القادم: الدرس $nextNum$myDetail • يبدأ $startStr" to "#7DD3FC"
                }
                lessonState.isFinishedForDay -> {
                    "🏁 اكتمل دوام $currentDayName • التحديث التلقائي جاهز لليوم التالي" to "#C7D2FE"
                }
                else -> {
                    "● اليوم: $currentDayName • تحديث تلقائي نشط" to "#BAE6FD"
                }
            }
            views.setTextViewText(R.id.widget_live_status_text, statusText)
            views.setTextColor(R.id.widget_live_status_text, Color.parseColor(statusColor))

            // Dynamic Lesson Timings for Headers from Cloud Schedule
            val fullTiming = WidgetScheduleHelper.getFullTimingFromScheduleJson(context)
            val headerIds = listOf(
                R.id.header_lesson_1, R.id.header_lesson_2, R.id.header_lesson_3,
                R.id.header_lesson_4, R.id.header_lesson_5, R.id.header_lesson_6
            )

            for (i in 1..6) {
                val timingText = WidgetScheduleHelper.calculateLessonTiming(
                    lessonNumber = i,
                    startHourStr = fullTiming.startHour,
                    lessonDuration = fullTiming.lessonDuration,
                    breakDuration = fullTiming.breakDuration,
                    isShort = true,
                    customLessons = fullTiming.customLessons,
                    customBreaks = fullTiming.customBreaks
                )
                val startTime = timingText.split("-").getOrNull(0)?.trim() ?: ""
                val isMergedWithPrevious = i > 1 &&
                    (fullTiming.customBreaks.getOrNull(i - 2) ?: fullTiming.breakDuration) == 0

                val labelPrefix = when {
                    i == activeLessonNum -> "● $i"
                    i == nextLessonNum -> "▶ $i"
                    isMergedWithPrevious -> "↔ $i"
                    else -> "$i"
                }
                views.setTextViewText(headerIds[i - 1], "$labelPrefix\n$startTime")

                when {
                    i == activeLessonNum -> {
                        views.setTextColor(headerIds[i - 1], Color.parseColor("#FFFFFF"))
                        views.setInt(headerIds[i - 1], "setBackgroundResource", R.drawable.widget_header_active_bg)
                    }
                    i == nextLessonNum -> {
                        views.setTextColor(headerIds[i - 1], Color.parseColor("#FFFBEB"))
                        views.setInt(headerIds[i - 1], "setBackgroundResource", R.drawable.widget_header_next_bg)
                    }
                    else -> {
                        views.setTextColor(headerIds[i - 1], Color.parseColor("#E2E8F0"))
                        views.setInt(headerIds[i - 1], "setBackgroundResource", R.drawable.widget_header_cell_bg)
                    }
                }
            }

            // Service Intent for RemoteViews ListView
            val serviceIntent = Intent(context, FullScheduleWidgetService::class.java).apply {
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                data = Uri.parse(toUri(Intent.URI_INTENT_SCHEME))
            }

            views.setRemoteAdapter(R.id.widget_list_view, serviceIntent)
            views.setEmptyView(R.id.widget_list_view, R.id.widget_empty_view)

            // PendingIntent for Refresh / Reset-to-Today button
            val refreshIntent = Intent(context, FullScheduleWidgetProvider::class.java).apply {
                action = ACTION_REFRESH_WIDGET
                putExtra("reset_day", true)
                setPackage(context.packageName)
            }
            val refreshPendingIntent = PendingIntent.getBroadcast(
                context,
                199,
                refreshIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_btn_refresh, refreshPendingIntent)
            views.setOnClickPendingIntent(R.id.widget_live_status_text, refreshPendingIntent)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
