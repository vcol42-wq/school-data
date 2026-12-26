package com.theprincipal.keygen

import android.os.Bundle
import android.os.SystemClock
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.compose.setContent
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.theprincipal.keygen.ui.KeyGenApp

class MainActivity : FragmentActivity() {

    private var isUnlocked by mutableStateOf(false)
    private var authErrorText by mutableStateOf<String?>(null)
    private var isPromptInFlight = false
    private var lastBackgroundMs = 0L

    private val allowedAuthenticators =
        BiometricManager.Authenticators.BIOMETRIC_STRONG or
            BiometricManager.Authenticators.BIOMETRIC_WEAK or
            BiometricManager.Authenticators.DEVICE_CREDENTIAL

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        applySecurityWindowFlag()

        setContent {
            val luxuryDarkColors = darkColorScheme(
                primary = Color(0xFFF59E0B),
                secondary = Color(0xFF10B981),
                background = Color(0xFF0B0F19),
                surface = Color(0xFF111827)
            )

            MaterialTheme(colorScheme = luxuryDarkColors) {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                    if (isUnlocked) {
                        KeyGenApp()
                    } else {
                        OwnerLockScreen(
                            errorText = authErrorText,
                            onUnlockClick = { triggerDeviceAuth() }
                        )
                    }
                }
            }
        }

        triggerDeviceAuth()
    }

    override fun onStop() {
        super.onStop()
        if (!isChangingConfigurations) {
            lastBackgroundMs = SystemClock.elapsedRealtime()
        }
    }

    override fun onResume() {
        super.onResume()
        if (isUnlocked && lastBackgroundMs > 0L) {
            val elapsed = SystemClock.elapsedRealtime() - lastBackgroundMs
            if (elapsed > 15_000L) {
                isUnlocked = false
                applySecurityWindowFlag()
                triggerDeviceAuth()
            }
        }
    }

    private fun applySecurityWindowFlag() {
        if (isUnlocked) {
            window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        } else {
            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
    }

    private fun triggerDeviceAuth() {
        if (isPromptInFlight || isUnlocked) return

        val bm = BiometricManager.from(this)
        val canAuth = bm.canAuthenticate(allowedAuthenticators)
        if (canAuth != BiometricManager.BIOMETRIC_SUCCESS) {
            // If user has no phone PIN/pattern/biometric configured, allow entry with a clear warning
            isUnlocked = true
            applySecurityWindowFlag()
            Toast.makeText(
                this,
                "تنبيه: يُنصح بتفعيل قفل الشاشة أو البصمة في إعدادات الهاتف لحماية مولّد الأكواد",
                Toast.LENGTH_LONG
            ).show()
            return
        }

        isPromptInFlight = true
        authErrorText = null

        val executor = ContextCompat.getMainExecutor(this)
        val prompt = BiometricPrompt(
            this,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    super.onAuthenticationSucceeded(result)
                    isPromptInFlight = false
                    isUnlocked = true
                    authErrorText = null
                    lastBackgroundMs = 0L
                    applySecurityWindowFlag()
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    super.onAuthenticationError(errorCode, errString)
                    isPromptInFlight = false
                    authErrorText = "لم يتم التحقق ($errString). اضغط الزر أدناه للمحاولة مجدداً."
                }

                override fun onAuthenticationFailed() {
                    super.onAuthenticationFailed()
                    authErrorText = "البصمة غير مطابقة، حاول مرة أخرى أو استخدم رمز الهاتف."
                }
            }
        )

        val promptInfo = BiometricPrompt.PromptInfo.Builder()
            .setTitle("قفل المالك — The Principal KeyGen")
            .setSubtitle("افتح التطبيق بالبصمة أو رمز/نمط الهاتف")
            .setAllowedAuthenticators(allowedAuthenticators)
            .build()

        prompt.authenticate(promptInfo)
    }
}

@Composable
private fun OwnerLockScreen(
    errorText: String?,
    onUnlockClick: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(Color(0xFF060913), Color(0xFF0F172A), Color(0xFF1E1B4B))
                )
            )
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(26.dp),
            colors = CardDefaults.cardColors(containerColor = Color(0xFF111827)),
            border = BorderStroke(1.5.dp, Color(0xFFF59E0B).copy(alpha = 0.55f))
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(26.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Surface(
                    shape = CircleShape,
                    color = Color(0xFFF59E0B).copy(alpha = 0.16f),
                    border = BorderStroke(1.5.dp, Color(0xFFF59E0B)),
                    modifier = Modifier.size(72.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.Default.Lock,
                            contentDescription = null,
                            tint = Color(0xFFFBBF24),
                            modifier = Modifier.size(34.dp)
                        )
                    }
                }

                Text(
                    text = "قفل المالك — مولّد الأكواد 🔒",
                    color = Color.White,
                    fontWeight = FontWeight.Black,
                    fontSize = 19.sp,
                    textAlign = TextAlign.Center
                )

                Text(
                    text = "هذا التطبيق محمي بالبصمة أو رمز قفل الهاتف لحماية أكواد التراخيص ولوحة إدارة المدارس السحابية.",
                    color = Color(0xFFCBD5E1),
                    fontSize = 13.sp,
                    textAlign = TextAlign.Center,
                    lineHeight = 20.sp
                )

                if (!errorText.isNullOrBlank()) {
                    Surface(
                        color = Color(0xFF450A0A),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, Color(0xFFF87171))
                    ) {
                        Text(
                            text = errorText,
                            color = Color(0xFFFECACA),
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.padding(10.dp)
                        )
                    }
                }

                Button(
                    onClick = onUnlockClick,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(52.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFF59E0B))
                ) {
                    Icon(
                        imageVector = Icons.Default.Fingerprint,
                        contentDescription = null,
                        tint = Color(0xFF0F172A),
                        modifier = Modifier.size(22.dp)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = "فتح بالبصمة أو رمز الهاتف 🔓",
                        color = Color(0xFF0F172A),
                        fontWeight = FontWeight.Black,
                        fontSize = 14.5.sp
                    )
                }
            }
        }
    }
}
