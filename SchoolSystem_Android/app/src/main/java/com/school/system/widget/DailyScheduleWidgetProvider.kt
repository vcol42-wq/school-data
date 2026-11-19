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

        private fun formatHourMin(hour: Int, minute: Int): String {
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
                views.setTextViewText(R.id.compact_day_text, "اليوم • $dayName")

                val lessons = WidgetScheduleHelper.getTodayTeacherLessons(context)
                val windows = WidgetScheduleHelper.getLessonWindows(context)
                val nowMinutes = Calendar.getInstance().get(Calendar.HOUR_OF_DAY) * 60 + Calendar.getInstance().get(Calendar.MINUTE)

                var lessonTitle = "الدرس 1"
                var subTimeText = "1:30 - 2:15"
                var timerText = "يبدأ 1:30"
                var badgeText = "الدرس 1 📋"
                var dotsTracker = "⦿ ○ ○ ○ ○ ○"
                var statusBg = R.drawable.widget_compact_normal_bg
                var timerColor = "#38BDF8"

                val realDayArabic = WidgetScheduleHelper.getRealCurrentDayArabic()
                val isViewingRealToday = (realDayArabic.isNotBlank() && dayName == realDayArabic)

                if (!isViewingRealToday) {
                    // استعراض يوم آخر أو عطلة نهاية الأسبوع: إظهار موعد بدء الدرس الأول (الدرس 1)
                    val w1 = windows.firstOrNull()
                    val startH = w1?.startMinuteOfDay?.div(60) ?: 13
                    val startM = w1?.startMinuteOfDay?.rem(60) ?: 30
                    val endH = w1?.endMinuteOfDay?.div(60) ?: 14
                    val endM = w1?.endMinuteOfDay?.rem(60) ?: 15
                    val hasTeachingClass = lessons.any { it.lessonNumber == 1 }

                    lessonTitle = "الدرس 1"
                    subTimeText = "${formatHourMin(startH, startM)} - ${formatHourMin(endH, endM)}"
                    timerText = "يبدأ ${formatHourMin(startH, startM)}"
                    badgeText = if (hasTeachingClass) "حصة تدريس 📚" else "شاغر للأستاذ ☕"
                    dotsTracker = "⦿ ○ ○ ○ ○ ○"
                    statusBg = R.drawable.widget_compact_normal_bg
                    timerColor = "#38BDF8"
                } else {
                    // 1. هل نحن حالياً أثناء وقت أي درس من الدروس الـ 6؟ (يبدأ عداد تنازلي فوري)
                    val activeWindow = windows.firstOrNull { nowMinutes in it.startMinuteOfDay..it.endMinuteOfDay }

                    if (activeWindow != null) {
                        val remaining = activeWindow.endMinuteOfDay - nowMinutes
                        val endH = activeWindow.endMinuteOfDay / 60
                        val endM = activeWindow.endMinuteOfDay % 60
                        val hasTeachingClass = lessons.any { it.lessonNumber == activeWindow.lessonNumber }

                        lessonTitle = "الدرس ${activeWindow.lessonNumber}"
                        subTimeText = "ينتهي ${formatHourMin(endH, endM)}"
                        timerText = if (remaining <= 0) "ينتهي الآن" else "متبقي $remaining د"
                        badgeText = if (hasTeachingClass) "حصة الآن 🟢" else "شاغر للأستاذ ☕"
                        dotsTracker = getDotsTracker(activeWindow.lessonNumber)
                        statusBg = if (remaining <= 5) R.drawable.widget_compact_urgent_bg else R.drawable.widget_compact_ongoing_bg
                        timerColor = if (remaining <= 5) "#F87171" else "#FDE047"
                    } else {
                        // 2. هل هناك درس قادم من الدروس الـ 6 اليوم؟ (إظهار متى يبدأ الدرس التالي)
                        val nextWindow = windows.firstOrNull { it.startMinuteOfDay > nowMinutes }

                        if (nextWindow != null) {
                            val remaining = nextWindow.startMinuteOfDay - nowMinutes
                            val startH = nextWindow.startMinuteOfDay / 60
                            val startM = nextWindow.startMinuteOfDay % 60
                            val endH = nextWindow.endMinuteOfDay / 60
                            val endM = nextWindow.endMinuteOfDay % 60
                            val startTimeStr = formatHourMin(startH, startM)
                            val endTimeStr = formatHourMin(endH, endM)
                            val hasTeachingClass = lessons.any { it.lessonNumber == nextWindow.lessonNumber }

                            // التحقق هل نحن في فرصة/استراحة بين درسين حالياً؟
                            val prevWindow = windows.lastOrNull { it.endMinuteOfDay <= nowMinutes }
                            val isBreakNow = prevWindow != null && nowMinutes < nextWindow.startMinuteOfDay

                            lessonTitle = "الدرس ${nextWindow.lessonNumber}"
                            subTimeText = if (isBreakNow) "استراحة فرصة 🔔" else "$startTimeStr - $endTimeStr"
                            timerText = if (remaining <= 10) "يبدأ $startTimeStr ($remaining د)" else "يبدأ $startTimeStr"
                            badgeText = if (isBreakNow) "فرصة بين الحصص ☕" else if (hasTeachingClass) "حصة قادمة ⏳" else "شاغر للأستاذ ☕"
                            dotsTracker = getDotsTracker(nextWindow.lessonNumber)
                            statusBg = R.drawable.widget_compact_normal_bg
                            timerColor = if (remaining <= 10) "#34D399" else "#38BDF8"
                        } else {
                            // 3. انتهت كافة حصص اليوم الـ 6 (بعد الدرس السادس)
                            lessonTitle = "اكتمل الدوام"
                            subTimeText = "انتهت الحصص الرسمية 🏫"
                            timerText = "تمت الحصص ✓"
                            badgeText = "تم الدوام 🏁"
                            dotsTracker = "● ● ● ● ● ●"
                            statusBg = R.drawable.widget_compact_finished_bg
                            timerColor = "#A7F3D0"
                        }
                    }
                }

                views.setTextViewText(R.id.compact_lesson_title, lessonTitle)
                views.setTextViewText(R.id.compact_sub_time_text, subTimeText)
                views.setTextViewText(R.id.compact_timer_text, timerText)
                views.setTextColor(R.id.compact_timer_text, Color.parseColor(timerColor))
                views.setTextViewText(R.id.compact_dots_tracker, dotsTracker)
                views.setTextViewText(R.id.compact_badge_text, badgeText)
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
