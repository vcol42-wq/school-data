package com.school.system

import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.widget.Toast
import android.view.WindowManager
import androidx.fragment.app.FragmentActivity
import androidx.activity.enableEdgeToEdge
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.school.system.data.SyncService
import com.school.system.ui.components.AndroidRemoteAccessStatus
import com.school.system.ui.components.AndroidRemoteSuspensionScreen
import com.school.system.ui.components.AppLockDialog
import com.school.system.ui.components.DeveloperDisclaimerScreen
import com.school.system.ui.components.DeveloperDisclaimerStore
import com.school.system.ui.components.RemoteControlChecker
import com.school.system.ui.security.AppLockAuthenticationActivity
import com.school.system.ui.theme.SchoolSystemTheme
import com.school.system.utils.AppLockManager
import com.school.system.widget.WidgetScheduleHelper
import dagger.hilt.android.AndroidEntryPoint

@AndroidEntryPoint
class MainActivity : FragmentActivity() {
    private var isAppLocked by mutableStateOf(false)
    private var isAppLockEnabled by mutableStateOf(false)
    private var isDisclaimerAccepted by mutableStateOf(true)
    private var remoteAccessStatus by mutableStateOf(AndroidRemoteAccessStatus())
    private var appLockError by mutableStateOf<String?>(null)
    private var isAppLockAuthenticationInFlight = false
    private val appLockHandler = Handler(Looper.getMainLooper())
    private val lockAfterBackgroundDelayMs = 5_000L
    private val lockAfterBackground = Runnable {
        if (isAppLockEnabled && !isAppLockAuthenticationInFlight && !isFinishing) {
            AppLockManager.setLocked(this, true)
            isAppLocked = true
            applyAppLockWindowSecurity()
        }
    }

    private val requestPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { _ -> }

    private val appLockLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        isAppLockAuthenticationInFlight = false
        if (result.resultCode == RESULT_OK) {
            AppLockManager.setLocked(this, false)
            isAppLocked = false
            applyAppLockWindowSecurity()
            appLockError = null
        } else {
            appLockError = "لم يتم التحقق. أعد المحاولة بالبصمة أو رمز الهاتف."
        }
    }

    private val appUpdateLauncher = registerForActivityResult(
        ActivityResultContracts.StartIntentSenderForResult()
    ) { result ->
        if (result.resultCode != RESULT_OK) {
            Log.d("SchoolSystem", "Update flow dismissed or finished with code: ${result.resultCode}")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        isAppLockEnabled = AppLockManager.isEnabled(this)
        isAppLocked = isAppLockEnabled || AppLockManager.isLocked(this)
        isDisclaimerAccepted = DeveloperDisclaimerStore.isAccepted(this)
        remoteAccessStatus = RemoteControlChecker.getCachedStatus(this)
        applyAppLockWindowSecurity()
        Log.d("SchoolSystem", "MainActivity onCreate")
        
        // Request Notifications permission on Android 13+ (API 33+)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissionLauncher.launch(
                arrayOf(
                    android.Manifest.permission.POST_NOTIFICATIONS
                )
            )
        }
        
        // Initialize and schedule exact lesson widgets updates
        try {
            WidgetScheduleHelper.updateAllWidgets(this)
            WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(this)
        } catch (e: Exception) {
            e.printStackTrace()
        }

        // Check for flexible Google Play updates quietly in background
        try {
            com.school.system.utils.AppUpdateHelper.checkPlayStoreUpdate(this, appUpdateLauncher)
        } catch (_: Exception) {}

        setContent {
            SchoolSystemTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    LaunchedEffect(Unit) {
                        remoteAccessStatus = RemoteControlChecker.checkNow(this@MainActivity)
                    }

                    Box(modifier = Modifier.fillMaxSize()) {
                        if (remoteAccessStatus.blocked) {
                            AndroidRemoteSuspensionScreen(
                                status = remoteAccessStatus,
                                onRecheck = {
                                    remoteAccessStatus = RemoteControlChecker.checkNow(this@MainActivity)
                                }
                            )
                        } else if (!isDisclaimerAccepted) {
                            DeveloperDisclaimerScreen(
                                onAccepted = { isDisclaimerAccepted = true }
                            )
                        } else {
                            SchoolSystemApp(
                                isAppLockEnabled = isAppLockEnabled,
                                onAppLockEnabledChange = ::updateAppLockEnabled
                            )
                            if (isAppLocked) {
                                AppLockDialog(
                                    errorMessage = appLockError,
                                    onUnlock = ::requestAppUnlock
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        // Run active polling SyncService only while UI is visible (strictly skip in Isolated Directorate Portal)
        if (com.school.system.utils.RoleManager.getSelectedRole(this) != com.school.system.utils.AppRole.DIRECTORATE) {
            try {
                startService(Intent(this, SyncService::class.java))
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    override fun onResume() {
        super.onResume()
        try {
            WidgetScheduleHelper.updateAllWidgets(this)
            WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(this)
        } catch (_: Exception) {}
        appLockHandler.removeCallbacks(lockAfterBackground)
        if (isAppLocked && !isAppLockAuthenticationInFlight) {
            requestAppUnlock()
        }
    }

    override fun onStop() {
        try {
            WidgetScheduleHelper.updateAllWidgets(this)
            WidgetScheduleHelper.scheduleNextLessonWidgetUpdate(this)
        } catch (_: Exception) {}
        if (!isChangingConfigurations) {
            try {
                stopService(Intent(this, SyncService::class.java))
            } catch (_: Exception) {}
        }
        if (isAppLockEnabled && !isAppLockAuthenticationInFlight && !isChangingConfigurations) {
            appLockHandler.postDelayed(lockAfterBackground, lockAfterBackgroundDelayMs)
        }
        super.onStop()
    }

    private fun updateAppLockEnabled(enabled: Boolean) {
        if (enabled && !AppLockAuthenticationActivity.isAvailable(this)) {
            Toast.makeText(
                this,
                "فعّل بصمة أو رمز/نمط قفل الشاشة في الهاتف أولاً",
                Toast.LENGTH_LONG
            ).show()
            return
        }
        AppLockManager.setEnabled(this, enabled)
        isAppLockEnabled = enabled
        AppLockManager.setLocked(this, false)
        isAppLocked = false
        appLockError = null
        appLockHandler.removeCallbacks(lockAfterBackground)
        applyAppLockWindowSecurity()
    }

    override fun onDestroy() {
        appLockHandler.removeCallbacks(lockAfterBackground)
        super.onDestroy()
    }

    private fun requestAppUnlock() {
        if (!isAppLocked || isAppLockAuthenticationInFlight) return
        isAppLockAuthenticationInFlight = true
        appLockLauncher.launch(AppLockAuthenticationActivity.createIntent(this))
    }

    private fun applyAppLockWindowSecurity() {
        if (isAppLocked) {
            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
    }
}
