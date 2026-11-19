package com.school.system.utils

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.compose.animation.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.android.play.core.appupdate.AppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability

object AppUpdateHelper {
    private const val TAG = "AppUpdateHelper"
    private const val PREF_NAME = "app_update_prefs"
    private const val KEY_LAST_DISMISSED = "last_dismissed_timestamp"

    var isUpdateAvailableOnPlayStore by mutableStateOf(false)
    var availableVersionCode by mutableStateOf(0)

    /**
     * Opens Google Play Store page directly for the app.
     */
    fun openPlayStore(context: Context) {
        val packageName = context.packageName
        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$packageName")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            val webIntent = Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$packageName")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(webIntent)
        }
    }

    /**
     * Checks Google Play In-App Updates and prompts for Flexible update.
     */
    fun checkPlayStoreUpdate(
        activity: Activity,
        updateLauncher: ActivityResultLauncher<IntentSenderRequest>?,
        onUpdateAvailable: (Boolean, Int) -> Unit = { _, _ -> }
    ) {
        try {
            val appUpdateManager = AppUpdateManagerFactory.create(activity)
            val appUpdateInfoTask = appUpdateManager.appUpdateInfo

            appUpdateInfoTask.addOnSuccessListener { appUpdateInfo ->
                val isAvailable = appUpdateInfo.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
                val availableCode = appUpdateInfo.availableVersionCode()

                isUpdateAvailableOnPlayStore = isAvailable
                availableVersionCode = availableCode

                if (isAvailable && appUpdateInfo.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) {
                    Log.d(TAG, "Flexible update available on Google Play (Code: $availableCode)")
                    onUpdateAvailable(true, availableCode)

                    if (updateLauncher != null) {
                        try {
                            val options = AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build()
                            appUpdateManager.startUpdateFlowForResult(
                                appUpdateInfo,
                                updateLauncher,
                                options
                            )
                        } catch (e: Exception) {
                            Log.w(TAG, "Failed to start update flow: ${e.message}")
                        }
                    }
                } else if (appUpdateInfo.installStatus() == InstallStatus.DOWNLOADED) {
                    // Update is already downloaded in background, can complete
                    appUpdateManager.completeUpdate()
                } else {
                    onUpdateAvailable(false, 0)
                }
            }.addOnFailureListener { e ->
                Log.d(TAG, "Check update failed: ${e.message}")
                isUpdateAvailableOnPlayStore = false
                onUpdateAvailable(false, 0)
            }
        } catch (e: Exception) {
            Log.w(TAG, "checkPlayStoreUpdate exception: ${e.message}")
            onUpdateAvailable(false, 0)
        }
    }

    /**
     * Check if the user dismissed the update notice within the last 24 hours.
     */
    fun shouldShowUpdateNotice(context: Context): Boolean {
        val prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
        val lastDismissed = prefs.getLong(KEY_LAST_DISMISSED, 0L)
        val oneDayMillis = 24 * 60 * 60 * 1000L
        return (System.currentTimeMillis() - lastDismissed) > oneDayMillis
    }

    /**
     * Record that the user chose "Continue / Later" so we don't bother them repeatedly today.
     */
    fun markNoticeDismissed(context: Context) {
        val prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
        prefs.edit().putLong(KEY_LAST_DISMISSED, System.currentTimeMillis()).apply()
    }
}

/**
 * An optional, gentle, and non-blocking update banner displayed at top of Dashboard
 * only when an update is available and user hasn't dismissed it today.
 */
@Composable
fun OptionalUpdateBanner(
    isUpdateAvailable: Boolean = AppUpdateHelper.isUpdateAvailableOnPlayStore,
    onDismiss: () -> Unit = {}
) {
    val context = LocalContext.current
    var isVisible by remember { mutableStateOf(isUpdateAvailable) }

    LaunchedEffect(isUpdateAvailable) {
        if (isUpdateAvailable && AppUpdateHelper.shouldShowUpdateNotice(context)) {
            isVisible = true
        } else if (!isUpdateAvailable) {
            isVisible = false
        }
    }

    AnimatedVisibility(
        visible = isVisible,
        enter = fadeIn() + expandVertically(),
        exit = fadeOut() + shrinkVertically()
    ) {
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 6.dp)
                .border(
                    width = 1.dp,
                    color = Color(0xFF38BDF8),
                    shape = RoundedCornerShape(16.dp)
                ),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(
                containerColor = Color(0xFFF0F9FF)
            ),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(38.dp)
                            .background(
                                Brush.linearGradient(
                                    listOf(Color(0xFF0284C7), Color(0xFF0369A1))
                                ),
                                shape = RoundedCornerShape(10.dp)
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Default.SystemUpdate,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(20.dp)
                        )
                    }

                    Column {
                        Text(
                            text = "يتوفر تحديث جديد في متجر Google Play ✨",
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.5.sp,
                            color = Color(0xFF0C4A6E)
                        )
                        Text(
                            text = "تحسينات في الودجت واستقرار المزامنة مع النظام",
                            fontSize = 10.5.sp,
                            color = Color(0xFF0369A1)
                        )
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Button(
                        onClick = {
                            AppUpdateHelper.openPlayStore(context)
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFF0284C7),
                            contentColor = Color.White
                        ),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text(
                            text = "تحديث",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }

                    IconButton(
                        onClick = {
                            AppUpdateHelper.markNoticeDismissed(context)
                            isVisible = false
                            onDismiss()
                        },
                        modifier = Modifier.size(28.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.Close,
                            contentDescription = "تخطي الآن",
                            tint = Color(0xFF64748B),
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }
            }
        }
    }
}
