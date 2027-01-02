package com.school.system.ui.screens

import android.content.Context
import android.widget.Toast
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Security
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.NavController
import com.school.system.R
import com.school.system.data.IndependentWorkspaceCloudClient
import com.school.system.directorate.DirectorateCloudRepository
import com.school.system.utils.AppRole
import com.school.system.utils.RoleManager
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.Locale

data class SmartAndroidCodeDetection(
    val portalType: String, // "directorate" | "student" | "principal" | "teacher" | "auto" | "empty"
    val badgeTitle: String,
    val detailText: String,
    val accentColor: Color
)

fun detectAndroidSmartCode(rawInput: String): SmartAndroidCodeDetection {
    val trimmed = rawInput.trim()
    if (trimmed.isBlank()) {
        return SmartAndroidCodeDetection(
            portalType = "empty",
            badgeTitle = "بوابة ذكية موحّدة بالرمز",
            detailText = "يميز التطبيق تلقائياً: طالب (ST) • أستاذ (TR) • مدير/مشرف (PR/SUP) • ملاك/مديرية/وزارة (DIR/MLK)",
            accentColor = Color(0xFF38BDF8)
        )
    }

    // JSON QR Payload Detection
    if (trimmed.contains("{") && trimmed.contains("}")) {
        try {
            val s = trimmed.indexOf('{')
            val e = trimmed.lastIndexOf('}')
            val obj = JSONObject(trimmed.substring(s, e + 1))
            val type = obj.optString("type", "").lowercase(Locale.US)
            val role = obj.optString("role", "").lowercase(Locale.US)
            val codeField = obj.optString("code", "").uppercase(Locale.US)
            if (type == "directorate_staffing" || codeField.startsWith("DIR-") || codeField.startsWith("MLK-")) {
                return SmartAndroidCodeDetection(
                    portalType = "directorate",
                    badgeTitle = "📊 بوابة الملاك والمديرية والوزارة (قراءة فقط)",
                    detailText = "تم التعرف على باركود الملاك والإشراف الهرمي",
                    accentColor = Color(0xFF22D3EE)
                )
            }
            if (type == "student" || obj.has("studentCode") || obj.has("student_code") || obj.has("studentPairingCode")) {
                return SmartAndroidCodeDetection(
                    portalType = "student",
                    badgeTitle = "🎓 بوابة الطالب وولي الأمر",
                    detailText = "تم التعرف على باركود الطالب / المدرسة",
                    accentColor = Color(0xFF34D399)
                )
            }
            if (role == "supervisor" || role == "principal" || obj.has("principalPairingCode")) {
                return SmartAndroidCodeDetection(
                    portalType = "principal",
                    badgeTitle = "👑 بوابة المدير والمشرف التربوي",
                    detailText = "تم التعرف على باركود الإدارة المدرسية",
                    accentColor = Color(0xFFFBBF24)
                )
            }
            return SmartAndroidCodeDetection(
                portalType = "teacher",
                badgeTitle = "👨‍🏫 بوابة الأستاذ التدريسي",
                detailText = "تم التعرف على باركود ربط المدرسة للأستاذ",
                accentColor = Color(0xFF818CF8)
            )
        } catch (_: Exception) {}
    }

    val upper = trimmed.uppercase(Locale.US)
    return when {
        upper.startsWith("DIR-PRI") || upper.startsWith("MLK-PRI") -> SmartAndroidCodeDetection(
            portalType = "directorate",
            badgeTitle = "📘 بوابة الملاك / المديرية / الوزارة — الابتدائي المعزول",
            detailText = "سيتم فتح بوابة الملاك والإحصاءات الابتدائية ضمن النطاق المختوم في الكود",
            accentColor = Color(0xFFFBBF24)
        )
        upper.startsWith("DIR-SEC") || upper.startsWith("MLK-SEC") -> SmartAndroidCodeDetection(
            portalType = "directorate",
            badgeTitle = "🎓 بوابة الملاك / المديرية / الوزارة — الثانوي الموحد",
            detailText = "سيتم فتح بوابة الملاك والإحصاءات الثانوية ضمن النطاق المختوم في الكود",
            accentColor = Color(0xFF22D3EE)
        )
        upper.startsWith("TCH-IND") -> SmartAndroidCodeDetection(
            portalType = "teacher_independent_cloud",
            badgeTitle = "👨‍🏫 بوابة الأستاذ المستقل السحابية",
            detailText = "إدارة شعبك ودرجاتك وجدولك مع حفظ ومزامنة سحابية خاصة بدون الحاجة لمدرسة",
            accentColor = Color(0xFF34D399)
        )
        upper.startsWith("STD-IND") -> SmartAndroidCodeDetection(
            portalType = "student_independent_cloud",
            badgeTitle = "🎓 بوابة الطالب المستقل السحابية",
            detailText = "جدولك الدراسي، المذاكرة، التذكيرات، والملخصات مع حفظ ومزامنة سحابية",
            accentColor = Color(0xFFF472B6)
        )
        upper.startsWith("ST-") || upper.startsWith("STU-") -> SmartAndroidCodeDetection(
            portalType = "student",
            badgeTitle = "🎓 بوابة الطالب وولي الأمر",
            detailText = "سيتم توجيهك مباشرة لمتابعة الجدول والدرجات والغيابات",
            accentColor = Color(0xFF34D399)
        )
        upper.startsWith("PR-") || upper.startsWith("SUP-") -> SmartAndroidCodeDetection(
            portalType = "principal",
            badgeTitle = "👑 بوابة المدير والمشرف",
            detailText = "سيتم فتح لوحة القيادة والرقابة المدرسية الشاملة",
            accentColor = Color(0xFFF59E0B)
        )
        upper.startsWith("TR-") -> SmartAndroidCodeDetection(
            portalType = "teacher",
            badgeTitle = "👨‍🏫 بوابة الأستاذ التدريسي",
            detailText = "سيتم ربطك بمدرستك وتنزيل شعبك وسجل الدرجات والجدول",
            accentColor = Color(0xFF818CF8)
        )
        else -> SmartAndroidCodeDetection(
            portalType = "auto",
            badgeTitle = "🔑 رمز دخول مدرسي (تعرّف تلقائي)",
            detailText = "سيتحقق التطبيق تلقائياً من نوع الرمز في السحابة ويفتح بوابتك المناسبة",
            accentColor = Color(0xFF38BDF8)
        )
    }
}

/**
 * Unified Smart-Code Gateway (Single Clean Screen — Zero Cluttered Multi-Door Cards).
 * - Entering ANY code (or scanning QR) automatically identifies the user's exact portal
 *   across the entire national hierarchy: Student -> Teacher -> Principal -> Sub-Directorate -> General Directorate -> Ministry.
 * - Continuing WITHOUT a code immediately enters Standalone Offline Teacher Mode (100% local).
 */
@Composable
fun RoleSelectionScreen(
    onSelectTeacher: () -> Unit,
    onSelectStudent: () -> Unit,
    onSelectPrincipal: () -> Unit = {},
    onSelectDirectorate: () -> Unit = {},
    onDirectDashboard: () -> Unit = onSelectTeacher,
    onDirectDirectorateDashboard: () -> Unit = onSelectDirectorate,
    onDirectStudentJoin: () -> Unit = onSelectStudent,
    onDirectStudentIndependent: () -> Unit = onSelectStudent,
    onScanQr: () -> Unit = {},
    navController: NavController? = null,
    settingsViewModel: SettingsViewModel = hiltViewModel()
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var visible by remember { mutableStateOf(false) }
    var codeInput by remember { mutableStateOf("") }
    var isProcessing by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var showLegacyStudentHint by remember { mutableStateOf(false) }

    val detection = remember(codeInput) { detectAndroidSmartCode(codeInput) }

    fun routeBySmartCode(rawCode: String) {
        val clean = rawCode.trim()
        if (clean.isBlank()) {
            errorMessage = "يرجى إدخال الرمز أو مسح باركود QR، أو اختر «الدخول بدون رمز (أستاذ مستقل)»."
            return
        }
        scope.launch {
            isProcessing = true
            errorMessage = null
            showLegacyStudentHint = false

            val detected = detectAndroidSmartCode(clean)
            try {
                when (detected.portalType) {
                    "teacher_independent_cloud" -> {
                        val res = IndependentWorkspaceCloudClient.syncWorkspace(context, clean, "pull")
                        if (res.ok) {
                            RoleManager.setSelectedRole(context, AppRole.TEACHER)
                            settingsViewModel.setTeacherRole()
                            settingsViewModel.activateStandaloneWithSubject(
                                name = res.displayName.ifBlank { "أستاذ مستقل (سحابي)" },
                                email = "teacher@cloud.local",
                                subject = "اللغة العربية",
                                grade = "الأول المتوسط",
                                section = "أ"
                            ) {
                                Toast.makeText(context, "مرحباً بك في بوابة الأستاذ المستقل السحابية ☁️", Toast.LENGTH_LONG).show()
                                onDirectDashboard()
                            }
                        } else {
                            errorMessage = res.error.ifBlank { "كود الأستاذ المستقل السحابي غير صالح." }
                        }
                    }

                    "student_independent_cloud" -> {
                        val res = IndependentWorkspaceCloudClient.syncWorkspace(context, clean, "pull")
                        if (res.ok) {
                            RoleManager.setSelectedRole(context, AppRole.STUDENT)
                            context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                                .edit()
                                .putBoolean("onboarding_shown", true)
                                .putBoolean("independent_mode", true)
                                .putString("independent_cloud_key", res.workspaceKey)
                                .apply()
                            Toast.makeText(context, "تم تفعيل مساحة الطالب المستقل السحابية 🎓☁️", Toast.LENGTH_LONG).show()
                            onDirectStudentIndependent()
                        } else {
                            errorMessage = res.error.ifBlank { "كود الطالب المستقل السحابي غير صالح." }
                        }
                    }

                    "directorate" -> {
                        val extracted = DirectorateCloudRepository.extractCodeFromQrOrText(clean)
                        val res = DirectorateCloudRepository.fetchStaffingFromCloud(context, extracted)
                        if (res.authorized) {
                            RoleManager.setSelectedRole(context, AppRole.DIRECTORATE)
                            RoleManager.lockRole(context, AppRole.DIRECTORATE)
                            Toast.makeText(context, "مرحباً بك في ${res.label} ✓", Toast.LENGTH_LONG).show()
                            onDirectDirectorateDashboard()
                        } else {
                            errorMessage = res.error ?: "كود بوابة الملاك / المديرية غير صالح."
                        }
                    }

                    "student" -> {
                        RoleManager.setSelectedRole(context, AppRole.STUDENT)
                        context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                            .edit()
                            .putBoolean("onboarding_shown", true)
                            .putBoolean("independent_mode", false)
                            .putString("pending_smart_student_code", clean)
                            .apply()
                        onDirectStudentJoin()
                    }

                    "principal" -> {
                        val ok = settingsViewModel.syncManager.connectAndPairQr(clean, forceRole = "supervisor")
                        if (ok) {
                            RoleManager.setSelectedRole(context, AppRole.PRINCIPAL)
                            RoleManager.lockRole(context, AppRole.PRINCIPAL)
                            Toast.makeText(context, "تم تفعيل بوابة المدير والمشرف بنجاح 👑", Toast.LENGTH_LONG).show()
                            onDirectDashboard()
                        } else {
                            errorMessage = "تعذر التحقق من رمز المدير/المشرف. تأكد من صحة الرمز واتصال الإنترنت."
                        }
                    }

                    "teacher" -> {
                        settingsViewModel.setTeacherRole()
                        val ok = settingsViewModel.syncManager.connectAndPairQr(clean)
                        if (ok) {
                            RoleManager.setSelectedRole(context, AppRole.TEACHER)
                            RoleManager.lockRole(context, AppRole.TEACHER)
                            Toast.makeText(context, "تم ربط بوابة الأستاذ بنجاح ✓", Toast.LENGTH_LONG).show()
                            onDirectDashboard()
                        } else {
                            errorMessage = "تعذر التحقق من رمز الأستاذ. تأكد من صحة الكود الصادر من إدارة المدرسة."
                        }
                    }

                    else -> {
                        // Legacy / prefix-less code: smart auto-probe Teacher -> Principal/Supervisor -> Student fallback hint
                        settingsViewModel.setTeacherRole()
                        val asTeacher = settingsViewModel.syncManager.connectAndPairQr(clean)
                        if (asTeacher) {
                            RoleManager.setSelectedRole(context, AppRole.TEACHER)
                            RoleManager.lockRole(context, AppRole.TEACHER)
                            Toast.makeText(context, "تم التعرف على الرمز وفتح بوابة الأستاذ ✓", Toast.LENGTH_LONG).show()
                            onDirectDashboard()
                        } else {
                            val asPrincipal = settingsViewModel.syncManager.connectAndPairQr(clean, forceRole = "supervisor")
                            if (asPrincipal) {
                                RoleManager.setSelectedRole(context, AppRole.PRINCIPAL)
                                RoleManager.lockRole(context, AppRole.PRINCIPAL)
                                Toast.makeText(context, "تم التعرف على الرمز وفتح بوابة الإدارة ✓", Toast.LENGTH_LONG).show()
                                onDirectDashboard()
                            } else {
                                errorMessage = "الرمز غير مطابق لبوابة الأستاذ أو الإدارة."
                                showLegacyStudentHint = true
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                errorMessage = e.localizedMessage ?: "حدث خطأ أثناء التحقق من الرمز."
            } finally {
                isProcessing = false
            }
        }
    }

    // Receive scanned QR code automatically from QrScannerScreen
    val scannedCode = navController?.currentBackStackEntry
        ?.savedStateHandle
        ?.getStateFlow<String?>("scanned_code", null)
        ?.collectAsState()

    LaunchedEffect(scannedCode?.value) {
        scannedCode?.value?.let { qr ->
            codeInput = qr
            navController?.currentBackStackEntry?.savedStateHandle?.remove<String>("scanned_code")
            routeBySmartCode(qr)
        }
    }

    LaunchedEffect(Unit) {
        visible = true
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(Color(0xFF070C18), Color(0xFF0F172A), Color(0xFF0A1020))
                )
            )
            .padding(horizontal = 18.dp, vertical = 14.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Spacer(modifier = Modifier.height(10.dp))

            // 1. Clean Executive Brand Header
            AnimatedVisibility(
                visible = visible,
                enter = fadeIn(tween(450)) + slideInVertically(tween(450)) { -25 }
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(
                        modifier = Modifier
                            .size(68.dp)
                            .clip(CircleShape)
                            .background(Color(0xFF1E293B))
                            .shadow(10.dp, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Image(
                            painter = painterResource(id = R.drawable.sxs),
                            contentDescription = "App Icon",
                            modifier = Modifier
                                .size(58.dp)
                                .clip(CircleShape)
                        )
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    Text(
                        text = "المنظومة المدرسية الذكية",
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Black,
                        color = Color.White,
                        textAlign = TextAlign.Center
                    )

                    Spacer(modifier = Modifier.height(4.dp))

                    Text(
                        text = "أدخل رمزك الرسمي أو امسح الباركود لفتح بوابتك تلقائياً",
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF94A3B8),
                        textAlign = TextAlign.Center
                    )

                    Spacer(modifier = Modifier.height(6.dp))

                    Surface(
                        color = Color(0xFF1E293B),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, Color(0xFF334155))
                    ) {
                        Text(
                            text = com.school.system.utils.AppVersionHelper.getFormattedVersion(context),
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF38BDF8),
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp)
                        )
                    }
                }
            }

            // 2. Unified Smart-Code Entry Card (All Portals Hidden — Opened Strictly by Code!)
            AnimatedVisibility(
                visible = visible,
                enter = fadeIn(tween(550)) + slideInVertically(tween(550)) { 30 }
            ) {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(24.dp),
                    colors = CardDefaults.cardColors(containerColor = Color(0xFF111C2E)),
                    border = BorderStroke(1.5.dp, detection.accentColor.copy(alpha = 0.65f))
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    imageVector = Icons.Default.Key,
                                    contentDescription = null,
                                    tint = detection.accentColor,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = "رمز الدخول أو الباركود",
                                    color = Color.White,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 14.sp
                                )
                            }

                            Surface(
                                onClick = { if (!isProcessing) onScanQr() },
                                shape = RoundedCornerShape(10.dp),
                                color = Color(0xFF0284C7),
                                border = BorderStroke(1.dp, Color(0xFF38BDF8))
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.QrCodeScanner,
                                        contentDescription = "مسح QR",
                                        tint = Color.White,
                                        modifier = Modifier.size(15.dp)
                                    )
                                    Spacer(modifier = Modifier.width(5.dp))
                                    Text(
                                        text = "مسح QR",
                                        color = Color.White,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 11.5.sp
                                    )
                                }
                            }
                        }

                        OutlinedTextField(
                            value = codeInput,
                            onValueChange = {
                                codeInput = it
                                errorMessage = null
                                showLegacyStudentHint = false
                            },
                            placeholder = {
                                Text(
                                    text = "أدخل الرمز (ST / TR / PR / DIR / MLK...)",
                                    color = Color(0xFF64748B),
                                    fontSize = 12.sp,
                                    textAlign = TextAlign.Center,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            },
                            singleLine = true,
                            textStyle = LocalTextStyle.current.copy(
                                color = Color.White,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Bold,
                                fontSize = 14.sp,
                                textAlign = TextAlign.Center
                            ),
                            shape = RoundedCornerShape(14.dp),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = detection.accentColor,
                                unfocusedBorderColor = Color(0xFF334155),
                                focusedContainerColor = Color(0xFF08101E),
                                unfocusedContainerColor = Color(0xFF08101E)
                            ),
                            modifier = Modifier.fillMaxWidth()
                        )

                        // Live Smart Detection Pill
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = detection.accentColor.copy(alpha = 0.12f),
                            border = BorderStroke(1.dp, detection.accentColor.copy(alpha = 0.4f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                                Text(
                                    text = detection.badgeTitle,
                                    color = detection.accentColor,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 12.sp
                                )
                                Text(
                                    text = detection.detailText,
                                    color = Color(0xFFCBD5E1),
                                    fontSize = 11.sp,
                                    lineHeight = 16.sp
                                )
                            }
                        }

                        if (!errorMessage.isNullOrBlank()) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = Color(0x33EF4444),
                                border = BorderStroke(1.dp, Color(0xFFEF4444)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(10.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = "⚠️ $errorMessage",
                                        color = Color(0xFFFCA5A5),
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                    if (showLegacyStudentHint) {
                                        TextButton(
                                            onClick = {
                                                RoleManager.setSelectedRole(context, AppRole.STUDENT)
                                                context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                                                    .edit()
                                                    .putBoolean("onboarding_shown", true)
                                                    .putString("pending_smart_student_code", codeInput.trim())
                                                    .apply()
                                                onDirectStudentJoin()
                                            },
                                            contentPadding = PaddingValues(0.dp)
                                        ) {
                                            Text(
                                                text = "هل هذا رمز قديم لبوابة الطالب؟ اضغط هنا لفتحه كطالب 🎓",
                                                color = Color(0xFF34D399),
                                                fontSize = 11.5.sp,
                                                fontWeight = FontWeight.Black
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        Button(
                            onClick = { routeBySmartCode(codeInput) },
                            enabled = !isProcessing && codeInput.isNotBlank(),
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(50.dp)
                        ) {
                            if (isProcessing) {
                                CircularProgressIndicator(
                                    color = Color.White,
                                    strokeWidth = 2.dp,
                                    modifier = Modifier.size(20.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("جاري التحقق وتوجيه البوابة...", fontWeight = FontWeight.Black, fontSize = 13.5.sp)
                            } else {
                                Icon(Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("فتح البوابة تلقائياً بالرمز", fontWeight = FontWeight.Black, fontSize = 14.sp)
                            }
                        }
                    }
                }
            }

            // 3. Clean Divider + Standalone Independent Mode Button (No Code Required!)
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                HorizontalDivider(modifier = Modifier.weight(1f), color = Color(0xFF1E293B))
                Text(
                    text = "  أو الدخول بدون رمز  ",
                    color = Color(0xFF64748B),
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Bold
                )
                HorizontalDivider(modifier = Modifier.weight(1f), color = Color(0xFF1E293B))
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(
                    onClick = {
                        if (isProcessing) return@Surface
                        isProcessing = true
                        RoleManager.setSelectedRole(context, AppRole.TEACHER)
                        settingsViewModel.setTeacherRole()
                        settingsViewModel.activateStandaloneWithSubject(
                            name = "أستاذ مستقل",
                            email = "teacher@local.edu",
                            subject = "اللغة العربية",
                            grade = "الأول المتوسط",
                            section = "أ"
                        ) {
                            isProcessing = false
                            Toast.makeText(context, "تم الدخول كأستاذ مستقل (محلي) 👨‍🏫", Toast.LENGTH_SHORT).show()
                            onDirectDashboard()
                        }
                    },
                    shape = RoundedCornerShape(16.dp),
                    color = Color(0xFF0E2923),
                    border = BorderStroke(1.4.dp, Color(0xFF10B981)),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 14.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text("👨‍🏫", fontSize = 22.sp)
                        Text(
                            text = "أستاذ مستقل",
                            color = Color.White,
                            fontWeight = FontWeight.Black,
                            fontSize = 13.5.sp
                        )
                        Text(
                            text = "سجلات ودرجات وجدول",
                            color = Color(0xFFA7F3D0),
                            fontSize = 10.5.sp,
                            textAlign = TextAlign.Center
                        )
                    }
                }

                Surface(
                    onClick = {
                        if (isProcessing) return@Surface
                        RoleManager.setSelectedRole(context, AppRole.STUDENT)
                        context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                            .edit()
                            .putBoolean("onboarding_shown", true)
                            .putBoolean("independent_mode", true)
                            .apply()
                        Toast.makeText(context, "تم الدخول كطالب مستقل (جدول ومذاكرة وتذكير) 🎓", Toast.LENGTH_SHORT).show()
                        onDirectStudentIndependent()
                    },
                    shape = RoundedCornerShape(16.dp),
                    color = Color(0xFF281229),
                    border = BorderStroke(1.4.dp, Color(0xFFEC4899)),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 14.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text("🎓", fontSize = 22.sp)
                        Text(
                            text = "طالب مستقل",
                            color = Color.White,
                            fontWeight = FontWeight.Black,
                            fontSize = 13.5.sp
                        )
                        Text(
                            text = "جدول • شيتات • تذكير",
                            color = Color(0xFFFBCFE8),
                            fontSize = 10.5.sp,
                            textAlign = TextAlign.Center
                        )
                    }
                }
            }

            // 4. Privacy Guarantee Footer
            Surface(
                color = Color(0x1A38BDF8),
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, Color(0x3338BDF8)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Default.Security,
                        contentDescription = null,
                        tint = Color(0xFF38BDF8),
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "🔒 البوابات مخفية ومعزولة تلقائياً — كل رمز يفتح مستواه فقط من الطالب وحتى الوزارة.",
                        fontSize = 11.sp,
                        color = Color(0xFFCBD5E1),
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))
        }
    }
}
