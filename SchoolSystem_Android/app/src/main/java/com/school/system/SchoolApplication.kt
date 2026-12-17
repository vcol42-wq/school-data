package com.school.system

import android.app.Application
import android.content.ComponentCallbacks2
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import com.school.system.data.SyncRepository
import com.school.system.data.network.SharedHttpClient
import com.school.system.widget.WidgetAutoUpdateReceiver
import dagger.hilt.android.HiltAndroidApp
import javax.inject.Inject

@HiltAndroidApp
class SchoolApplication : Application() {

    @Inject
    lateinit var syncRepository: SyncRepository

    private var liveWidgetTickReceiver: WidgetAutoUpdateReceiver? = null

    override fun onCreate() {
        super.onCreate()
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
            registerLiveWidgetReceiver()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN ||
            level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW
        ) {
            releaseTransientMemory()
        }
    }

    override fun onLowMemory() {
        super.onLowMemory()
        releaseTransientMemory()
    }

    private fun releaseTransientMemory() {
        try {
            if (::syncRepository.isInitialized) {
                syncRepository.clearMemoryCache()
            }
        } catch (_: Exception) {}
        SharedHttpClient.trimMemory()
    }

    /**
     * تسجيل مستقبل حي لدقات الساعة وتبدّل التاريخ وفتح القفل أثناء عمل التطبيق بالخلفية
     * لضمان انتقال الودجت آلياً بين الدروس والأيام بالثانية دون أي حاجة لتحديث يدوي.
     */
    private fun registerLiveWidgetReceiver() {
        if (liveWidgetTickReceiver != null) return
        val receiver = WidgetAutoUpdateReceiver()
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_TIME_TICK)
            addAction(Intent.ACTION_DATE_CHANGED)
            addAction(Intent.ACTION_TIME_CHANGED)
            addAction(Intent.ACTION_TIMEZONE_CHANGED)
            addAction(Intent.ACTION_USER_PRESENT)
            addAction(Intent.ACTION_SCREEN_ON)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(receiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(receiver, filter)
        }
        liveWidgetTickReceiver = receiver
    }
}
