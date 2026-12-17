package com.school.system.widget

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * مستقبل إشارات التحديث التلقائي لجميع الودجات (الكبير والمصغر):
 * - ينتقل آلياً إلى الدرس التالي عند بداية/نهاية كل حصة (ACTION_LESSON_BOUNDARY).
 * - يبدّل اليوم آلياً عند منتصف الليل أو تغيّر التاريخ (ACTION_MIDNIGHT_DAY_ROLLOVER / DATE_CHANGED).
 * - يعيد ضبط الجداول والمنبهات بعد إعادة تشغيل الجهاز أو تحديث التطبيق أو فتح الشاشة.
 */
class WidgetAutoUpdateReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        Log.d("WidgetAutoUpdate", "Received action: $action")

        try {
            val shouldResetDay = action == ACTION_MIDNIGHT_DAY_ROLLOVER ||
                action == ACTION_LESSON_BOUNDARY ||
                action == Intent.ACTION_DATE_CHANGED ||
                action == Intent.ACTION_TIME_CHANGED ||
                action == Intent.ACTION_TIMEZONE_CHANGED ||
                action == Intent.ACTION_BOOT_COMPLETED ||
                action == Intent.ACTION_MY_PACKAGE_REPLACED

            if (action == Intent.ACTION_TIME_TICK) {
                // تحديث فوري على رأس كل دقيقة أثناء الدوام أو عند انتهاء مهلة التصفح اليدوي
                val state = WidgetScheduleHelper.getCurrentLessonState(context)
                val isSchoolActiveWindow = state.isOngoing || state.isBreakNow ||
                    (state.isBeforeSchool && state.remainingMinutes in 1..60)
                if (isSchoolActiveWindow) {
                    WidgetScheduleHelper.updateAllWidgets(context, resetDayToToday = false)
                }
                return
            }

            // تحديث كافة الودجات فوراً وإعادة جدولة التحديث القادم تلقائياً
            WidgetScheduleHelper.updateAllWidgets(context, resetDayToToday = shouldResetDay)

            // ضمان استمرار عمل WorkManager الدوري بعد الإقلاع أو تحديث التطبيق
            if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
                WidgetUpdateWorker.schedule(context)
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    companion object {
        const val ACTION_AUTO_UPDATE_WIDGETS = "com.school.system.widget.ACTION_AUTO_UPDATE"
        const val ACTION_LESSON_BOUNDARY = "com.school.system.widget.ACTION_LESSON_BOUNDARY"
        const val ACTION_MIDNIGHT_DAY_ROLLOVER = "com.school.system.widget.ACTION_MIDNIGHT_DAY_ROLLOVER"
    }
}
