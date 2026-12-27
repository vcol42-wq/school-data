package com.school.system.directorate

import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.livedata.observeAsState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import com.school.system.utils.AppRole
import com.school.system.utils.RoleManager
import kotlinx.coroutines.launch
import java.util.Locale

@Composable
fun DirectorateLoginScreen(
    onLoginSuccess: () -> Unit,
    onBackToRoleSelection: () -> Unit,
    onNavigateToQrScanner: () -> Unit = {},
    navController: NavHostController? = null
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()

    var keyInput by remember { mutableStateOf(DirectorateCloudRepository.getSavedPin(context)) }
    var isLoading by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    val cleanKey = DirectorateCloudRepository.extractCodeFromQrOrText(keyInput)
    val detectedPool = remember(cleanKey) { DirectorateCloudRepository.parseDirectoratePoolFromKey(cleanKey) }
    val isTeamCode = remember(cleanKey) { DirectorateCloudRepository.isTeamMobileCode(cleanKey) }

    fun submitCode(codeToTry: String) {
        val clean = DirectorateCloudRepository.extractCodeFromQrOrText(codeToTry)
        if (clean.isBlank()) {
            errorMessage = "يرجى إدخال كود ربط الهواتف من بوابة الملاك بسطح المكتب أو مسح الباركود."
            return
        }
        val pool = DirectorateCloudRepository.parseDirectoratePoolFromKey(clean)
        if (pool == null) {
            errorMessage = "الرمز غير صالح. يجب أن يبدأ بـ DIR-PRI / DIR-SEC (من بوابة الملاك بسطح المكتب) أو MLK-PRI / MLK-SEC."
            return
        }
        scope.launch {
            isLoading = true
            errorMessage = null
            val result = DirectorateCloudRepository.fetchStaffingFromCloud(context, clean)
            isLoading = false
            if (result.authorized) {
                RoleManager.lockRole(context, AppRole.DIRECTORATE)
                Toast.makeText(
                    context,
                    "تم الدخول إلى ${result.label} (${result.schools.size} مدرسة) ✓",
                    Toast.LENGTH_SHORT
                ).show()
                onLoginSuccess()
            } else {
                errorMessage = result.error ?: "تعذر التحقق من كود بوابة الملاك."
            }
        }
    }

    // Receive scanned QR code automatically from `qr_scanner`
    val scannedCodeState = navController?.currentBackStackEntry
        ?.savedStateHandle
        ?.getLiveData<String>("scanned_code")
        ?.observeAsState()

    LaunchedEffect(scannedCodeState?.value) {
        val rawScanned = scannedCodeState?.value
        if (!rawScanned.isNullOrBlank()) {
            navController.currentBackStackEntry?.savedStateHandle?.remove<String>("scanned_code")
            val extracted = DirectorateCloudRepository.extractCodeFromQrOrText(rawScanned)
            keyInput = extracted
            errorMessage = null
            submitCode(extracted)
        }
    }

    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        colors = listOf(
                            Color(0xFF07131E),
                            Color(0xFF0C1D2E),
                            Color(0xFF071019)
                        )
                    )
                )
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 18.dp, vertical = 14.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                // Top Back Row
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.Start,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TextButton(
                        onClick = {
                            RoleManager.resetToRoleSelection(context)
                            onBackToRoleSelection()
                        },
                        colors = ButtonDefaults.textButtonColors(contentColor = Color(0xFF94A3B8))
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "رجوع",
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("العودة لشاشة البوابات", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                }

                Spacer(modifier = Modifier.height(10.dp))

                // Emblem
                Box(
                    modifier = Modifier
                        .size(72.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.linearGradient(
                                listOf(Color(0xFF0891B2), Color(0xFF0D9488))
                            )
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Default.Shield,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(38.dp)
                    )
                }

                Spacer(modifier = Modifier.height(14.dp))

                Text(
                    text = "بوابة إدارة الملاك (المديرية)",
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Black,
                    color = Color.White,
                    textAlign = TextAlign.Center
                )

                Spacer(modifier = Modifier.height(4.dp))

                Text(
                    text = "متابعة الشواغر والفائض والحاجة الماسة والتسوية الآلية • قراءة وتحليل معزول 100%",
                    fontSize = 12.5.sp,
                    color = Color(0xFF94A3B8),
                    textAlign = TextAlign.Center,
                    lineHeight = 18.sp
                )

                Spacer(modifier = Modifier.height(18.dp))

                // Login Card
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(20.dp),
                    color = Color(0xFF102033),
                    border = BorderStroke(1.dp, Color(0xFF1E3A5F))
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Default.Key,
                                contentDescription = null,
                                tint = Color(0xFF22D3EE),
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "كود ربط الهواتف (من بوابة الملاك في سطح المكتب)",
                                fontSize = 13.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                        }

                        // Quick QR Scanner CTA
                        OutlinedButton(
                            onClick = onNavigateToQrScanner,
                            enabled = !isLoading,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(46.dp),
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.2.dp, Color(0xFF22D3EE)),
                            colors = ButtonDefaults.outlinedButtonColors(
                                containerColor = Color(0x1A22D3EE),
                                contentColor = Color(0xFF67E8F9)
                            )
                        ) {
                            Icon(Icons.Default.QrCodeScanner, contentDescription = null, modifier = Modifier.size(20.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("📷 مسح باركود الملاك من حاسوب المديرية", fontWeight = FontWeight.ExtraBold, fontSize = 13.5.sp)
                        }

                        OutlinedTextField(
                            value = keyInput,
                            onValueChange = {
                                keyInput = it.uppercase(Locale.US)
                                errorMessage = null
                            },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            placeholder = {
                                Text(
                                    "DIR-SEC-XXXX-XXXX-CC  أو  DIR-PRI-...",
                                    fontSize = 12.sp,
                                    color = Color(0xFF64748B),
                                    fontFamily = FontFamily.Monospace
                                )
                            },
                            textStyle = LocalTextStyle.current.copy(
                                color = Color.White,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace,
                                fontSize = 14.sp
                            ),
                            trailingIcon = {
                                IconButton(
                                    onClick = {
                                        val pasted = clipboard.getText()?.text?.trim().orEmpty()
                                        if (pasted.isNotBlank()) {
                                            keyInput = pasted.uppercase(Locale.US)
                                            errorMessage = null
                                        } else {
                                            Toast.makeText(context, "الحافظة فارغة", Toast.LENGTH_SHORT).show()
                                        }
                                    }
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.ContentPaste,
                                        contentDescription = "لصق المفتاح",
                                        tint = Color(0xFF38BDF8)
                                    )
                                }
                            },
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = Color(0xFF22D3EE),
                                unfocusedBorderColor = Color(0xFF334155),
                                focusedContainerColor = Color(0xFF0A1624),
                                unfocusedContainerColor = Color(0xFF0A1624),
                                cursorColor = Color(0xFF22D3EE)
                            ),
                            shape = RoundedCornerShape(14.dp)
                        )

                        // Live detected pool indicator
                        if (detectedPool != null) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = if (detectedPool == DirectoratePool.PRIMARY) {
                                    Color(0x1F10B981)
                                } else {
                                    Color(0x1F06B6D4)
                                },
                                border = BorderStroke(
                                    1.dp,
                                    if (detectedPool == DirectoratePool.PRIMARY) Color(0xFF10B981) else Color(0xFF22D3EE)
                                )
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 12.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.VerifiedUser,
                                        contentDescription = null,
                                        tint = if (detectedPool == DirectoratePool.PRIMARY) Color(0xFF34D399) else Color(0xFF22D3EE),
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        text = if (isTeamCode) {
                                            "✓ كود فريق الملاك المعتمد: ${detectedPool.labelAr}"
                                        } else {
                                            "✓ مفتاح الملاك الرئيسي المعتمد: ${detectedPool.labelAr}"
                                        },
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color.White
                                    )
                                }
                            }
                        }

                        if (!errorMessage.isNullOrBlank()) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = Color(0x26EF4444),
                                border = BorderStroke(1.dp, Color(0xFFEF4444))
                            ) {
                                Text(
                                    text = errorMessage!!,
                                    color = Color(0xFFFCA5A5),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(10.dp)
                                )
                            }
                        }

                        Button(
                            onClick = { submitCode(keyInput) },
                            enabled = !isLoading,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(50.dp),
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFF0891B2),
                                contentColor = Color.White
                            )
                        ) {
                            if (isLoading) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = Color.White,
                                    strokeWidth = 2.5.dp
                                )
                                Spacer(modifier = Modifier.width(10.dp))
                                Text("جاري التحقق وجلب بيانات الملاك...", fontWeight = FontWeight.Bold)
                            } else {
                                Icon(Icons.Default.Lock, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("فتح بوابة إدارة الملاك", fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                // Strict Isolation & Privacy Charter Card
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    color = Color(0xFF0D1B2A),
                    border = BorderStroke(1.dp, Color(0xFF1E293B))
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "🛡️ ميثاق العزل والأمان لبوابة الملاك",
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 13.sp,
                            color = Color(0xFF38BDF8)
                        )
                        CharterBullet("عزل تام 100%: هذه البوابة مستقلة كلياً ولا تتداخل مع بوابات المدير أو الأستاذ أو الطالب ولا تقرأ بياناتها.")
                        CharterBullet("دخول متعدد لفريق الملاك والمشرفين: يولّد مسؤول الملاك في سطح المكتب كود وباركوداً واحداً (DIR-PRI / DIR-SEC) يفتح على عدة هواتف مع إمكانية تغييره أو إيقافه بأي لحظة.")
                        CharterBullet("قراءة وتحليل فقط (Read-Only): تستعرض الملاك والأنصبة والشواغر دون أي صلاحية تعديل أو حذف في المدارس.")
                        CharterBullet("خصوصية تامة: لا تُعرض أو تُخزّن أي أرقام هواتف أو هويات أو بيانات حساسة للكادر أو الطلبة.")
                    }
                }
            }
        }
    }
}

@Composable
private fun CharterBullet(text: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.Top
    ) {
        Text("•", color = Color(0xFF22D3EE), fontWeight = FontWeight.Black, fontSize = 13.sp)
        Spacer(modifier = Modifier.width(6.dp))
        Text(
            text = text,
            color = Color(0xFFCBD5E1),
            fontSize = 11.5.sp,
            lineHeight = 17.sp
        )
    }
}
