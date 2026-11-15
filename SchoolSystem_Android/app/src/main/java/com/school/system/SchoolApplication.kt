package com.school.system

import android.app.Application
import dagger.hilt.android.HiltAndroidApp

@HiltAndroidApp
class SchoolApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        try {
            android.webkit.WebView.enableSlowWholeDocumentDraw()
        } catch (ignored: Exception) {}
        try {
            com.school.system.data.worker.TeacherSyncWorker.schedule(this)
        } catch (e: Exception) {
            e.printStackTrace()
        }
        try {
            com.example.theboss.data.worker.StudentSyncWorker.schedule(this)
        } catch (e: Exception) {
            e.printStackTrace()
        }
        try {
            com.school.system.widget.WidgetUpdateWorker.schedule(this)
            com.school.system.widget.WidgetScheduleHelper.updateAllWidgets(this)
            com.school.system.widget.WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(this)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
}
