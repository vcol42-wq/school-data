package com.school.system.widget

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

/**
 * عامل دوري في WorkManager لتأمين التحديث التلقائي المستمر للودجات
 * في الخلفية وبفارق زمني دوري، لضمان عدم توقف الودجات حتى في وضع توفير الطاقة.
 */
class WidgetUpdateWorker(
    context: Context,
    params: WorkerParameters
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        return try {
            WidgetScheduleHelper.updateAllWidgets(applicationContext)
            WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(applicationContext)
            Result.success()
        } catch (e: Exception) {
            e.printStackTrace()
            Result.retry()
        }
    }

    companion object {
        const val WORK_NAME = "WidgetPeriodicUpdateWorker"

        fun schedule(context: Context) {
            try {
                val updateRequest = PeriodicWorkRequestBuilder<WidgetUpdateWorker>(
                    15, TimeUnit.MINUTES
                ).build()

                WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                    WORK_NAME,
                    ExistingPeriodicWorkPolicy.KEEP,
                    updateRequest
                )
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }
}
