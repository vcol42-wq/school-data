package com.school.system.widget

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * مستقبل إشارات التحديث التلقائي الدوري لجميع الودجات (الصغير والكبير).
 * يعمل بفارق زمني متوسط دوري وعند فتح الشاشة أو تغيير الوقت.
 */
class WidgetAutoUpdateReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        Log.d("WidgetAutoUpdate", "Received action: $action")

        try {
            // تحديث كافة الودجات فوراً (الصغير والكبير وقوائم الصفوف)
            WidgetScheduleHelper.updateAllWidgets(context)

            // إعادة جدولة التحديث القادم بفارق زمني متوسط
            WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(context)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    companion object {
        const val ACTION_AUTO_UPDATE_WIDGETS = "com.school.system.widget.ACTION_AUTO_UPDATE"
    }
}
