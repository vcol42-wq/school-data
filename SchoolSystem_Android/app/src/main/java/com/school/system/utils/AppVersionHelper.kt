package com.school.system.utils

import android.content.Context
import androidx.core.content.pm.PackageInfoCompat

object AppVersionHelper {
    fun getVersionName(context: Context): String {
        return try {
            val pInfo = context.packageManager.getPackageInfo(context.packageName, 0)
            pInfo.versionName ?: "8.5.0"
        } catch (_: Exception) {
            "8.5.0"
        }
    }

    fun getVersionCode(context: Context): Long {
        return try {
            val pInfo = context.packageManager.getPackageInfo(context.packageName, 0)
            PackageInfoCompat.getLongVersionCode(pInfo)
        } catch (_: Exception) {
            39L
        }
    }

    fun getFormattedVersion(context: Context): String {
        val name = getVersionName(context)
        val code = getVersionCode(context)
        return "الإصدار $name ($code)"
    }
}
