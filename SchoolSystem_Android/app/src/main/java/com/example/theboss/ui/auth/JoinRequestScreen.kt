package com.example.theboss.ui.auth

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.font.FontWeight
import androidx.hilt.navigation.compose.hiltViewModel

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.shape.RoundedCornerShape
import com.school.system.utils.RoleManager

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JoinRequestScreen(
    viewModel: JoinRequestViewModel = hiltViewModel(),
    onNavigateToPending: () -> Unit,
    onNavigateToQrScanner: () -> Unit = {},
    onNavigateToRoleSelection: () -> Unit = {},
    navController: androidx.navigation.NavController? = null
) {
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var schoolCode by remember { mutableStateOf("") }
    var stage by remember { mutableStateOf("") }
    var grade by remember { mutableStateOf("") }
    var section by remember { mutableStateOf("") }

    var pairedSchoolName by remember { mutableStateOf("") }

    val scannedCode = navController?.currentBackStackEntry
        ?.savedStateHandle
        ?.getStateFlow<String?>("scanned_code", null)
        ?.collectAsState()

    val context = androidx.compose.ui.platform.LocalContext.current

    // Auto-fill code forwarded from Unified Smart-Code Entrance or Settings
    LaunchedEffect(Unit) {
        val prefs = context.getSharedPreferences("the_boss_prefs", android.content.Context.MODE_PRIVATE)
        val pending = prefs.getString("pending_smart_student_code", null)?.trim()
        if (!pending.isNullOrBlank()) {
            prefs.edit().remove("pending_smart_student_code").apply()
            if (pending.contains("{") && pending.contains("}")) {
                navController?.currentBackStackEntry?.savedStateHandle?.set("scanned_code", pending)
            } else {
                schoolCode = pending
            }
        }
    }

    LaunchedEffect(scannedCode?.value) {
        scannedCode?.value?.let { code ->
            try {
                val clean = code.trim()
                val jsonStart = clean.indexOf('{')
                val jsonEnd = clean.lastIndexOf('}')
                if (jsonStart != -1 && jsonEnd > jsonStart) {
                    val jsonStr = clean.substring(jsonStart, jsonEnd + 1)
                    val jsonObj = org.json.JSONObject(jsonStr)
                    
                    val url = jsonObj.optString("url", jsonObj.optString("cloudUrl", jsonObj.optString("supabaseUrl", ""))).trim()
                    val apiKey = jsonObj.optString("apiKey", jsonObj.optString("cloudKey", jsonObj.optString("anonKey", ""))).trim()
                    val sCode = jsonObj.optString("schoolId", jsonObj.optString("school_id", jsonObj.optString("id", ""))).trim()
                    val pCode = jsonObj.optString("studentPairingCode", jsonObj.optString("student_pairing_code", jsonObj.optString("pairingCode", jsonObj.optString("pairing_code", "")))).trim()
                    val sName = jsonObj.optString("schoolName", jsonObj.optString("school_name", jsonObj.optString("name", ""))).trim()
                    val personalCode = jsonObj.optString("studentCode", jsonObj.optString("student_code", "")).trim()
                    val personalName = jsonObj.optString("studentName", jsonObj.optString("student_name", "")).trim()
                    val personalRec = jsonObj.optString("recordNumber", jsonObj.optString("record_number", "")).trim()
                    val personalGrade = jsonObj.optString("grade", jsonObj.optString("current_grade", "")).trim()
                    val personalSection = jsonObj.optString("section", "").trim()
                    
                    val cleanCode = when {
                        pCode.isNotBlank() && !pCode.contains("{") -> pCode
                        sCode.isNotBlank() && !sCode.contains("{") -> sCode
                        else -> ""
                    }
                    schoolCode = cleanCode
                    pairedSchoolName = sName
                    if (personalName.isNotBlank()) name = personalName
                    if (personalGrade.isNotBlank()) grade = personalGrade
                    if (personalSection.isNotBlank()) section = personalSection
                    
                    // ربط مباشر بالسحابة وحفظ الجلسة وهوية الطالب فوراً
                    viewModel.pairDirectlyFromQr(
                        schoolId = sCode,
                        schoolCode = cleanCode,
                        schoolName = if (sName.isNotBlank()) sName else "المدرسة الذكية",
                        url = url,
                        apiKey = apiKey,
                        studentCode = personalCode,
                        studentName = personalName,
                        recordNumber = personalRec,
                        grade = personalGrade,
                        section = personalSection
                    )
                    
                    val toastMsg = if (personalCode.isNotBlank() && personalName.isNotBlank()) {
                        "تم تفعيل بطاقة الطالب: $personalName ($personalGrade - $personalSection) بمسحة واحدة ✓"
                    } else {
                        val nameMsg = if (sName.isNotBlank()) " ($sName)" else ""
                        "تم مسح باركود المدرسة وربطها بنجاح$nameMsg ✓"
                    }
                    android.widget.Toast.makeText(context, toastMsg, android.widget.Toast.LENGTH_LONG).show()
                } else {
                    val rawClean = clean.takeWhile { it != '\n' && it != '\r' }.trim()
                    if (!rawClean.contains("{")) {
                        schoolCode = rawClean
                        android.widget.Toast.makeText(context, "تم مسح الرمز بنجاح: $schoolCode ✓", android.widget.Toast.LENGTH_SHORT).show()
                    }
                }
            } catch (e: Exception) {
                // Ensure raw JSON is NEVER set into schoolCode
                val raw = code.trim()
                if (raw.contains("{")) {
                    val fallbackMatch = "\"studentPairingCode\"\\s*:\\s*\"([^\"]+)\"".toRegex().find(raw)
                        ?: "\"student_pairing_code\"\\s*:\\s*\"([^\"]+)\"".toRegex().find(raw)
                        ?: "\"pairingCode\"\\s*:\\s*\"([^\"]+)\"".toRegex().find(raw)
                        ?: "\"pairing_code\"\\s*:\\s*\"([^\"]+)\"".toRegex().find(raw)
                        ?: "\"schoolId\"\\s*:\\s*\"([^\"]+)\"".toRegex().find(raw)
                        ?: "\"id\"\\s*:\\s*\"([^\"]+)\"".toRegex().find(raw)
                    val extracted = fallbackMatch?.groupValues?.get(1)?.trim() ?: ""
                    if (extracted.isNotBlank() && !extracted.contains("{")) {
                        schoolCode = extracted
                    }
                } else {
                    val rawClean = raw.takeWhile { it != '\n' && it != '\r' }.trim()
                    if (!rawClean.contains("{")) {
                        schoolCode = rawClean
                    }
                }
                android.widget.Toast.makeText(context, "تم قراءة الرمز: $schoolCode", android.widget.Toast.LENGTH_SHORT).show()
            } finally {
                navController?.currentBackStackEntry?.savedStateHandle?.remove<String>("scanned_code")
            }
        }
    }

    LaunchedEffect(viewModel.isSuccess.value) {
        if (viewModel.isSuccess.value) {
            onNavigateToPending()
        }
    }

    LaunchedEffect(viewModel.error.value) {
        viewModel.error.value?.let { err ->
            android.widget.Toast.makeText(context, err, android.widget.Toast.LENGTH_LONG).show()
        }
    }

    androidx.activity.compose.BackHandler {
        RoleManager.resetRoleBeforeLock(context)
        if (navController != null && navController.previousBackStackEntry != null) {
            navController.popBackStack()
        } else {
            onNavigateToRoleSelection()
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("بوابة الطالب - تسجيل وانضمام 🎓", fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    IconButton(onClick = {
                        RoleManager.resetRoleBeforeLock(context)
                        if (navController != null && navController.previousBackStackEntry != null) {
                            navController.popBackStack()
                        } else {
                            onNavigateToRoleSelection()
                        }
                    }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "رجوع")
                    }
                },
                actions = {
                    TextButton(
                        onClick = {
                            RoleManager.resetRoleBeforeLock(context)
                            onNavigateToRoleSelection()
                        }
                    ) {
                        Text("تغيير البوابة ↩️", fontWeight = FontWeight.Bold, fontSize = 12.5.sp)
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
                .padding(16.dp)
                .verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // PROMINENT QR BARCODE SCANNER CARD FOR STUDENTS
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = androidx.compose.ui.graphics.Color(0xFFF0FDF4)),
                border = androidx.compose.foundation.BorderStroke(1.5.dp, androidx.compose.ui.graphics.Color(0xFF86EFAC)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(
                            Icons.Default.QrCodeScanner,
                            contentDescription = null,
                            tint = androidx.compose.ui.graphics.Color(0xFF16A34A),
                            modifier = Modifier.size(26.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            "قارئ الباركود السريع للطالب 📷",
                            fontWeight = FontWeight.Black,
                            fontSize = 14.5.sp,
                            color = androidx.compose.ui.graphics.Color(0xFF166534)
                        )
                    }

                    Text(
                        "وجّه الكاميرا نحو باركود الإدارة المدرسية المطبوع أو المعروض في شاشة الكمبيوتر ليتم ربطك تلقائياً.",
                        fontSize = 11.5.sp,
                        color = androidx.compose.ui.graphics.Color(0xFF15803D),
                        textAlign = TextAlign.Center
                    )

                    Button(
                        onClick = onNavigateToQrScanner,
                        colors = ButtonDefaults.buttonColors(containerColor = androidx.compose.ui.graphics.Color(0xFF16A34A)),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth().height(48.dp)
                    ) {
                        Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(20.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("فتح الكاميرا ومسح الباركود الآن 📸", fontWeight = FontWeight.Black, fontSize = 13.sp)
                    }
                }
            }

            HorizontalDivider(color = androidx.compose.ui.graphics.Color(0xFFE2E8F0))

            if (pairedSchoolName.isNotBlank()) {
                Surface(
                    color = androidx.compose.ui.graphics.Color(0xFFDCFCE7),
                    shape = RoundedCornerShape(14.dp),
                    border = androidx.compose.foundation.BorderStroke(1.5.dp, androidx.compose.ui.graphics.Color(0xFF22C55E)),
                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center
                    ) {
                        Icon(
                            Icons.Default.CheckCircle,
                            contentDescription = null,
                            tint = androidx.compose.ui.graphics.Color(0xFF16A34A),
                            modifier = Modifier.size(22.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "تم الاقتران بنجاح مع: $pairedSchoolName ✓",
                            fontWeight = FontWeight.Black,
                            fontSize = 13.5.sp,
                            color = androidx.compose.ui.graphics.Color(0xFF14532D),
                            textAlign = TextAlign.Center,
                            softWrap = true,
                            lineHeight = 19.sp,
                            modifier = Modifier.weight(1f, fill = false)
                        )
                    }
                }
            }

            // 2. كود أو رمز المدرسة
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = androidx.compose.ui.graphics.Color.White),
                border = androidx.compose.foundation.BorderStroke(1.dp, androidx.compose.ui.graphics.Color(0xFFCBD5E1)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Key, contentDescription = null, tint = androidx.compose.ui.graphics.Color(0xFF2563EB), modifier = Modifier.size(20.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("الربط بواسطة رمز المدرسة (الرمز) 🔢", fontWeight = FontWeight.Bold, fontSize = 13.5.sp, color = androidx.compose.ui.graphics.Color(0xFF1E293B))
                    }

                    OutlinedTextField(
                        value = schoolCode,
                        onValueChange = { schoolCode = it },
                        label = { Text("رمز أو كود المدرسة") },
                        placeholder = { Text("أدخل رمز المدرسة المعتمد...") },
                        trailingIcon = {
                            IconButton(onClick = onNavigateToQrScanner) {
                                Icon(Icons.Default.QrCodeScanner, contentDescription = "مسح باركود", tint = androidx.compose.ui.graphics.Color(0xFF16A34A))
                            }
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp)
                    )

                    Button(
                        onClick = {
                            val finalName = name.ifBlank { "طالب جديد" }
                            val finalEmail = email.ifEmpty { "student_${System.currentTimeMillis()}@school.edu" }
                            val finalSchoolCode = schoolCode.trim()
                            viewModel.sendRequest(finalName, finalEmail, finalSchoolCode, stage.ifEmpty { "الصف الأول" }, grade.ifEmpty { "الأول" }, section.ifEmpty { "أ" })
                        },
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = androidx.compose.ui.graphics.Color(0xFF2563EB)),
                        enabled = schoolCode.isNotBlank() && !viewModel.isLoading.value
                    ) {
                        if (viewModel.isLoading.value) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                                color = MaterialTheme.colorScheme.onPrimary,
                                strokeWidth = 2.dp
                            )
                        } else {
                            Text("انضمام مباشر للجدول بواسطة الرمز 🚀", fontWeight = FontWeight.Black, fontSize = 13.sp)
                        }
                    }
                }
            }

            // 3. العمل مستقل بدون ربط
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = androidx.compose.ui.graphics.Color.White),
                border = androidx.compose.foundation.BorderStroke(1.dp, androidx.compose.ui.graphics.Color(0xFF0D9488).copy(alpha = 0.5f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Person, contentDescription = null, tint = androidx.compose.ui.graphics.Color(0xFF0D9488), modifier = Modifier.size(20.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("العمل مستقل (أوفلاين) 👤", fontWeight = FontWeight.Bold, fontSize = 13.5.sp, color = androidx.compose.ui.graphics.Color(0xFF1E293B))
                    }

                    Text(
                        "استخدام جدول الحصص ومتابعة المواد كطالب مستقل مباشرة بدون ربط سحابي:",
                        fontSize = 11.5.sp,
                        color = androidx.compose.ui.graphics.Color(0xFF64748B)
                    )

                    Button(
                        onClick = {
                            viewModel.continueAsIndependentStudent(
                                name = name.ifBlank { "طالب مستقل" },
                                grade = grade.ifBlank { "الأول المتوسط" },
                                section = section.ifBlank { "أ" }
                            )
                        },
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = androidx.compose.ui.graphics.Color(0xFF0D9488))
                    ) {
                        Icon(Icons.Default.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("دخول كطالب مستقل مباشرة 🚀", fontWeight = FontWeight.Black, fontSize = 13.sp)
                    }
                }
            }

            // Information Note for Settings
            Surface(
                color = androidx.compose.ui.graphics.Color(0xFFEFF6FF),
                shape = RoundedCornerShape(12.dp),
                border = androidx.compose.foundation.BorderStroke(1.dp, androidx.compose.ui.graphics.Color(0xFFBFDBFE)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        Icons.Default.Settings,
                        contentDescription = null,
                        tint = androidx.compose.ui.graphics.Color(0xFF2563EB),
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        "💡 ملاحظة: يمكنك في أي وقت إضافة اسمك وتعديل الصف والشعبة والمواد من شاشة (الضبط ⚙️).",
                        fontSize = 11.5.sp,
                        color = androidx.compose.ui.graphics.Color(0xFF1E40AF),
                        lineHeight = 16.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            viewModel.error.value?.let {
                Text(it, color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }

            // Footer Version Info
            Box(
                modifier = Modifier.fillMaxWidth().padding(top = 4.dp, bottom = 12.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "المنظومة المدرسية الموحدة • ${com.school.system.utils.AppVersionHelper.getFormattedVersion(context)}",
                    color = androidx.compose.ui.graphics.Color(0xFF64748B),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}
