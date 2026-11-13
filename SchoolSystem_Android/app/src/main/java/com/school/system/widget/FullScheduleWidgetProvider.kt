package com.school.system.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import com.school.system.MainActivity
import com.school.system.R
import java.util.Calendar

class FullScheduleWidgetProvider : AppWidgetProvider() {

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

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_REFRESH_WIDGET || intent.action == AppWidgetManager.ACTION_APPWIDGET_UPDATE) {
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val componentName = ComponentName(context, FullScheduleWidgetProvider::class.java)
            val appWidgetIds = appWidgetManager.getAppWidgetIds(componentName)

            appWidgetManager.notifyAppWidgetViewDataChanged(appWidgetIds, R.id.widget_list_view)
            for (appWidgetId in appWidgetIds) {
                updateAppWidget(context, appWidgetManager, appWidgetId)
            }
            WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(context)

            // تحديث الودجت الأفقي اليومي معاً
            try {
                val dailyIntent = Intent(context, DailyScheduleWidgetProvider::class.java).apply {
                    action = DailyScheduleWidgetProvider.ACTION_REFRESH_WIDGET
                }
                context.sendBroadcast(dailyIntent)
            } catch (_: Exception) {}
        } else if (intent.action == ACTION_SELECT_DAY) {
            val dayIdx = intent.getIntExtra(EXTRA_DAY_INDEX, 0)
            val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
            val bossPrefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
            prefs.edit().putInt("widget_selected_day_idx", dayIdx).apply()
            bossPrefs.edit().putInt("widget_selected_day_idx", dayIdx).apply()

            val appWidgetManager = AppWidgetManager.getInstance(context)
            val componentName = ComponentName(context, FullScheduleWidgetProvider::class.java)
            val appWidgetIds = appWidgetManager.getAppWidgetIds(componentName)

            appWidgetManager.notifyAppWidgetViewDataChanged(appWidgetIds, R.id.widget_list_view)
            for (appWidgetId in appWidgetIds) {
                updateAppWidget(context, appWidgetManager, appWidgetId)
            }
            WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(context)

            // مزامنة الودجت اليومي مع اليوم المختار
            try {
                val dailyIntent = Intent(context, DailyScheduleWidgetProvider::class.java).apply {
                    action = DailyScheduleWidgetProvider.ACTION_REFRESH_WIDGET
                }
                context.sendBroadcast(dailyIntent)
            } catch (_: Exception) {}
        }
    }

    companion object {
        const val ACTION_REFRESH_WIDGET = "com.school.system.widget.ACTION_REFRESH_FULL"
        const val ACTION_SELECT_DAY = "com.school.system.widget.ACTION_SELECT_DAY"
        const val EXTRA_DAY_INDEX = "extra_day_index"

        fun updateAppWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val views = RemoteViews(context.packageName, R.layout.widget_full_schedule)

            val currentDayName = WidgetScheduleHelper.getEffectiveDayArabic(context)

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
                    views.setInt(btnId, "setBackgroundResource", R.drawable.widget_teacher_card_bg)
                    views.setTextColor(btnId, Color.parseColor("#FEF08A"))
                } else {
                    views.setInt(btnId, "setBackgroundResource", R.drawable.widget_item_bg)
                    views.setTextColor(btnId, Color.parseColor("#E2E8F0"))
                }

                val dayIntent = Intent(context, FullScheduleWidgetProvider::class.java).apply {
                    action = ACTION_SELECT_DAY
                    putExtra(EXTRA_DAY_INDEX, idx)
                }
                val dayPendingIntent = PendingIntent.getBroadcast(
                    context,
                    200 + idx,
                    dayIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(btnId, dayPendingIntent)
            }

            // Dynamic Lesson Timings for Headers from Cloud Schedule
            val fullTiming = WidgetScheduleHelper.getFullTimingFromScheduleJson(context)
            val headerIds = listOf(
                R.id.header_lesson_1, R.id.header_lesson_2, R.id.header_lesson_3,
                R.id.header_lesson_4, R.id.header_lesson_5, R.id.header_lesson_6
            )

            val currentActiveLesson = WidgetScheduleHelper.getCurrentActiveLessonNumber(context)
            val isViewingRealToday = (currentDayName == WidgetScheduleHelper.getRealCurrentDayArabic())
            val activeLessonNum = if (isViewingRealToday) currentActiveLesson else 0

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
                views.setTextViewText(
                    headerIds[i - 1],
                    if (isMergedWithPrevious) "↔ $i\n$startTime" else "$i\n$startTime"
                )
                if (i == activeLessonNum) {
                    views.setTextColor(headerIds[i - 1], Color.parseColor("#FEF08A"))
                    views.setInt(headerIds[i - 1], "setBackgroundColor", Color.parseColor("#065F46"))
                } else {
                    views.setTextColor(headerIds[i - 1], Color.WHITE)
                    views.setInt(headerIds[i - 1], "setBackgroundColor", Color.TRANSPARENT)
                }
            }

            // Service Intent for RemoteViews ListView
            val serviceIntent = Intent(context, FullScheduleWidgetService::class.java).apply {
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                data = Uri.parse(toUri(Intent.URI_INTENT_SCHEME))
            }

            views.setRemoteAdapter(R.id.widget_list_view, serviceIntent)
            views.setEmptyView(R.id.widget_list_view, R.id.widget_empty_view)

            // PendingIntent for Refresh button
            val refreshIntent = Intent(context, FullScheduleWidgetProvider::class.java).apply {
                action = ACTION_REFRESH_WIDGET
            }
            val refreshPendingIntent = PendingIntent.getBroadcast(
                context,
                0,
                refreshIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_btn_refresh, refreshPendingIntent)

            // PendingIntent for clicking widget header / container -> Opens MainActivity
            val mainIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val mainPendingIntent = PendingIntent.getActivity(
                context,
                102,
                mainIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_title, mainPendingIntent)
            views.setPendingIntentTemplate(R.id.widget_list_view, mainPendingIntent)

            appWidgetManager.updateAppWidget(appWidgetId, views)
            appWidgetManager.notifyAppWidgetViewDataChanged(appWidgetId, R.id.widget_list_view)
        }
    }
}
