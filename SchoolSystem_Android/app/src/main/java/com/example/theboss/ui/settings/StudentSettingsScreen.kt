package com.example.theboss.ui.settings

import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.*
import androidx.compose.ui.draw.clip
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import android.content.Intent
import android.net.Uri
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.theboss.data.local.SessionManager
import com.example.theboss.data.repository.StudentRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class StudentSettingsViewModel @Inject constructor(
    private val repository: StudentRepository,
    private val sessionManager: SessionManager,
    @param:ApplicationContext private val context: Context
) : ViewModel() {

    var schoolId by mutableStateOf(sessionManager.getSchoolId() ?: "")
        private set
    var schoolCode by mutableStateOf(sessionManager.getSchoolCode() ?: "")
        private set
    var schoolName by mutableStateOf(sessionManager.getSchoolName() ?: "المدرسة الذكية")
        private set

    private val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)

    var studentGrade by mutableStateOf(prefs.getString("student_grade", "الصف الأول المتوسط") ?: "الصف الأول المتوسط")
        private set
    var studentSection by mutableStateOf(prefs.getString("student_section", "أ") ?: "أ")
        private set
    var studentName by mutableStateOf(prefs.getString("student_name", "الطالب") ?: "الطالب")
        private set

    fun pairWithQrData(
        schoolId: String,
        schoolCode: String,
        schoolName: String,
        url: String,
        apiKey: String,
        studentCode: String = "",
        studentName: String = "",
        recordNumber: String = "",
        grade: String = "",
        section: String = ""
    ) {
        viewModelScope.launch {
            _isLoading.value = true
            try {
                val res = repository.pairSchoolDirectly(
                    schoolId = schoolId,
                    schoolCode = schoolCode,
                    schoolName = schoolName,
                    url = url.ifBlank { null },
                    apiKey = apiKey.ifBlank { null }
                )
                if (studentCode.isNotBlank() || studentName.isNotBlank()) {
                    repository.bindStudentFromPersonalQr(
                        studentCode = studentCode,
                        studentName = studentName,
                        recordNumber = recordNumber,
                        grade = grade,
                        section = section
                    )
                    if (studentName.isNotBlank()) this@StudentSettingsViewModel.studentName = studentName
                    if (grade.isNotBlank()) this@StudentSettingsViewModel.studentGrade = grade
                    if (section.isNotBlank()) this@StudentSettingsViewModel.studentSection = section
                }
                if (res.isSuccess) {
                    this@StudentSettingsViewModel.schoolId = schoolId
                    this@StudentSettingsViewModel.schoolCode = schoolCode
                    this@StudentSettingsViewModel.schoolName = schoolName
                    _testStatus.value = if (studentCode.isNotBlank() && studentName.isNotBlank()) {
                        "تم تفعيل بطاقة الطالب ($studentName) وربط مدرسة ($schoolName) بنجاح ✓"
                    } else {
                        "تم الاقتران بمدرسة ($schoolName) وتحديث الجداول بنجاح ✓"
                    }
                    syncDataNow()
                } else {
                    _testStatus.value = "فشل في حفظ بيانات الربط السحابي ❌"
                }
            } catch (e: Exception) {
                _testStatus.value = "خطأ في الربط: ${e.localizedMessage}"
            } finally {
                _isLoading.value = false
            }
        }
    }

    fun updateStudentInfo(name: String, grade: String, section: String) {
        studentName = name.trim()
        studentGrade = grade.trim()
        studentSection = section.trim()

        prefs.edit()
            .putString("student_name", studentName)
            .putString("student_grade", studentGrade)
            .putString("student_section", studentSection)
            .apply()

        try {
            context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE).edit()
                .putString("selected_grade", studentGrade)
                .putString("selected_section", studentSection)
                .apply()
        } catch (e: Exception) {
            e.printStackTrace()
        }

        syncDataNow()
    }

    fun updateStudentAndSchool(name: String, grade: String, section: String, newCode: String) {
        updateStudentInfo(name, grade, section)
        if (newCode.isNotBlank()) {
            viewModelScope.launch {
                _isLoading.value = true
                try {
                    val res = repository.verifySchoolCode(newCode)
                    if (res.isSuccess) {
                        this@StudentSettingsViewModel.schoolId = sessionManager.getSchoolId() ?: ""
                        this@StudentSettingsViewModel.schoolCode = sessionManager.getSchoolCode() ?: newCode
                        this@StudentSettingsViewModel.schoolName = sessionManager.getSchoolName() ?: "المدرسة الذكية"
                        _testStatus.value = "تم التحقق والاقتران بمدرسة (${this@StudentSettingsViewModel.schoolName}) بنجاح ✓"
                    } else {
                        _testStatus.value = res.exceptionOrNull()?.message ?: "كود المدرسة غير صحيح ❌"
                    }
                } catch (e: Exception) {
                    _testStatus.value = "خطأ في التحقق: ${e.localizedMessage}"
                } finally {
                    _isLoading.value = false
                }
            }
        }
    }

    // Previously stored school code for fast 1-tap re-pairing without barcode!
    val savedSchoolCode: String = prefs.getString("last_saved_school_code", "") ?: ""

    private val _testStatus = MutableStateFlow<String?>(null)
    val testStatus: StateFlow<String?> = _testStatus

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading

    val maskedSchoolCode: String
        get() = if (schoolCode.length >= 4) {
            "SCH-••••-" + schoolCode.takeLast(4)
        } else if (savedSchoolCode.length >= 4) {
            "SCH-••••-" + savedSchoolCode.takeLast(4)
        } else {
            "غير مقترن"
        }

    fun testConnection(onComplete: (Boolean) -> Unit = {}) {
        viewModelScope.launch {
            val currentSchoolId = sessionManager.getSchoolId()
            if (currentSchoolId.isNullOrBlank() || !sessionManager.isSchoolConfigured()) {
                _testStatus.value = "التطبيق غير مقترن بمدرسة سحابية حالياً ❌"
                onComplete(false)
                return@launch
            }
            _isLoading.value = true
            _testStatus.value = "جاري التحقق من الربط السحابي..."
            try {
                val success = repository.testCloudConnection()
                if (success) {
                    _testStatus.value = "تم تفعيل والتحقق من الربط السحابي بنجاح ✓"
                    repository.syncSchedule(currentSchoolId)
                    repository.syncDailyAssignments(currentSchoolId)
                    repository.syncDirectives(currentSchoolId)
                    onComplete(true)
                } else {
                    _testStatus.value = "فشل التحقق من السحابة، يرجى فحص الشبكة ❌"
                    onComplete(false)
                }
            } catch (e: Exception) {
                _testStatus.value = "خطأ في الاتصال: ${e.localizedMessage}"
                onComplete(false)
            } finally {
                _isLoading.value = false
            }
        }
    }

    fun syncDataNow(onComplete: (Boolean) -> Unit = {}) {
        viewModelScope.launch {
            val currentSchoolId = sessionManager.getSchoolId()
            if (currentSchoolId.isNullOrBlank() || !sessionManager.isSchoolConfigured()) {
                onComplete(false)
                return@launch
            }
            _isLoading.value = true
            _testStatus.value = "جاري تحديث كافة البيانات والجدول..."
            try {
                val recordNumber = repository.getStudentRecordNumber()
                repository.syncSchedule(currentSchoolId)
                repository.syncDailyAssignments(currentSchoolId)
                repository.syncDirectives(currentSchoolId)
                repository.syncStudentGrades(currentSchoolId, recordNumber)
                repository.syncAttendance(currentSchoolId, recordNumber)
                _testStatus.value = "تم تحديث كافة البيانات والدرجات بنجاح 🔄"
                onComplete(true)
            } catch (e: Exception) {
                _testStatus.value = "خطأ أثناء التحديث: ${e.localizedMessage}"
                onComplete(false)
            } finally {
                _isLoading.value = false
            }
        }
    }

    fun resetSchoolSession() {
        sessionManager.clearSchoolSession()
        prefs.edit()
            .remove("last_saved_school_code")
            .remove("school_id")
            .remove("school_code")
            .remove("school_name")
            .remove("synced_schedule")
            .remove("independent_mode")
            .apply()
        this.schoolId = ""
        this.schoolCode = ""
        this.schoolName = "غير مقترن"
        _testStatus.value = "تم إلغاء الارتباط بالمدرسة بنجاح"
    }

    fun switchToIndependent() {
        sessionManager.saveSchoolSession(
            schoolId = "independent_student",
            schoolCode = "INDEPENDENT",
            schoolName = "طالب مستقل"
        )
        prefs.edit()
            .putBoolean("independent_mode", true)
            .putString("student_name", if (studentName != "الطالب" && studentName.isNotBlank()) studentName else "طالب مستقل")
            .apply()
        this.schoolId = "independent_student"
        this.schoolCode = "INDEPENDENT"
        this.schoolName = "طالب مستقل"
        _testStatus.value = "أنت الآن في وضع الطالب المستقل (بدون ربط مدرسي) 👤"
    }

    fun isIndependent(): Boolean = schoolId == "independent_student" || sessionManager.isIndependentStudent()

    fun restoreStoredCode(onComplete: (Boolean) -> Unit) {
        val stored = prefs.getString("last_saved_school_code", "") ?: ""
        if (stored.isNotEmpty()) {
            viewModelScope.launch {
                val res = repository.verifySchoolCode(stored)
                if (res.isSuccess) {
                    schoolId = sessionManager.getSchoolId() ?: ""
                    schoolCode = sessionManager.getSchoolCode() ?: stored
                    schoolName = sessionManager.getSchoolName() ?: "المدرسة الذكية"
                    onComplete(true)
                } else {
                    onComplete(false)
                }
            }
        } else {
            onComplete(false)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StudentSettingsScreen(
    viewModel: StudentSettingsViewModel = hiltViewModel(),
    onBack: () -> Unit,
    onNavigateToLogin: () -> Unit,
    isAppLockEnabled: Boolean = false,
    onAppLockEnabledChange: (Boolean) -> Unit = {},
    onNavigateToQrScanner: () -> Unit = {},
    navController: androidx.navigation.NavController? = null
) {
    val context = LocalContext.current
    val currentTheme = com.school.system.ui.theme.LocalAppTheme.current
    val testStatus by viewModel.testStatus.collectAsState()
    val isLoading by viewModel.isLoading.collectAsState()

    var showUnpairConfirmDialog by remember { mutableStateOf(false) }
    var showHelpGuideDialog by remember { mutableStateOf(false) }
    var showEditStudentDialog by remember { mutableStateOf(false) }
    var showManualCodeDialog by remember { mutableStateOf(false) }

    // Listen to barcode scanned from QrScannerScreen
    val scannedCode = navController?.currentBackStackEntry
        ?.savedStateHandle
        ?.getStateFlow<String?>("scanned_code", null)
        ?.collectAsState()

    LaunchedEffect(scannedCode?.value) {
        scannedCode?.value?.let { code ->
            try {
                val clean = code.trim()
                if (clean.startsWith("{") && clean.endsWith("}")) {
                    val gson = com.google.gson.Gson()
                    @Suppress("UNCHECKED_CAST")
                    val data: Map<String, Any> = (gson.fromJson(clean, Map::class.java) as? Map<String, Any>) ?: emptyMap()
                    
                    val url = data["url"]?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    val apiKey = data["apiKey"]?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    val sCode = (data["schoolId"] ?: data["id"])?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    val pCode = (data["studentPairingCode"] ?: data["student_pairing_code"] ?: data["pairingCode"])
                        ?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    val sName = (data["schoolName"] ?: data["name"])?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    val personalCode = (data["studentCode"] ?: data["student_code"])?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    val personalName = (data["studentName"] ?: data["student_name"])?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    val personalRec = (data["recordNumber"] ?: data["record_number"])?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    val personalGrade = (data["grade"] ?: data["current_grade"])?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    val personalSection = (data["section"])?.toString()?.trim()?.removeSurrounding("\"") ?: ""
                    
                    val targetCode = if (pCode.isNotBlank()) pCode else sCode
                    val targetName = if (sName.isNotBlank()) sName else "المدرسة الذكية"
                    viewModel.pairWithQrData(
                        schoolId = sCode,
                        schoolCode = targetCode,
                        schoolName = targetName,
                        url = url,
                        apiKey = apiKey,
                        studentCode = personalCode,
                        studentName = personalName,
                        recordNumber = personalRec,
                        grade = personalGrade,
                        section = personalSection
                    )
                    val msg = if (personalCode.isNotBlank() && personalName.isNotBlank()) {
                        "تم تفعيل بطاقة الطالب: $personalName ($personalGrade - $personalSection) ✓"
                    } else {
                        val nameMsg = if (sName.isNotBlank()) " ($sName)" else ""
                        "تم مسح باركود المدرسة وتحديث الربط بنجاح$nameMsg ✓"
                    }
                    Toast.makeText(context, msg, Toast.LENGTH_LONG).show()
                } else {
                    viewModel.updateStudentAndSchool(viewModel.studentName, viewModel.studentGrade, viewModel.studentSection, clean)
                    Toast.makeText(context, "تم مسح كود المدرسة بنجاح: $clean ✓", Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                viewModel.updateStudentAndSchool(viewModel.studentName, viewModel.studentGrade, viewModel.studentSection, code.trim())
                Toast.makeText(context, "تم مسح الكود: ${code.trim()}", Toast.LENGTH_SHORT).show()
            }
            navController?.currentBackStackEntry?.savedStateHandle?.remove<String>("scanned_code")
        }
    }

    Scaffold(
        containerColor = currentTheme.backgroundColor,
        topBar = {
            TopAppBar(
                title = { Text("إعدادات بوابة الطالب ⚙️", fontWeight = FontWeight.Bold, color = currentTheme.textPrimaryColor) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "رجوع")
                    }
                },
                actions = {
                    IconButton(onClick = { showHelpGuideDialog = true }) {
                        Icon(Icons.Default.MenuBook, contentDescription = "دليل الاستخدام", tint = Color(0xFF059669))
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = currentTheme.surfaceColor)
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
                .padding(horizontal = 12.dp, vertical = 8.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // بطاقة التبديل والعودة لشاشة البوابات الثلاث (طالب • أستاذ • مدير)
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = if (currentTheme.isDark) currentTheme.surfaceColor else Color(0xFFFEF3C7)),
                border = BorderStroke(1.2.dp, Color(0xFFF59E0B)),
                elevation = CardDefaults.cardElevation(defaultElevation = 3.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(12.dp).fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("تغيير بوابة الدخول 🔄", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = if (currentTheme.isDark) currentTheme.textPrimaryColor else Color(0xFF92400E))
                        Text(
                            text = "العودة لاختيار بوابة (طالب • أستاذ • مدير)",
                            fontSize = 11.sp,
                            lineHeight = 16.sp,
                            color = currentTheme.textSecondaryColor,
                            modifier = Modifier.padding(bottom = 2.dp)
                        )
                    }
                    Button(
                        onClick = {
                            com.school.system.utils.RoleManager.resetToRoleSelection(context)
                            navController?.navigate("role_selection") {
                                popUpTo(0) { inclusive = true }
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFD97706)),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                        modifier = Modifier.defaultMinSize(minHeight = 40.dp)
                    ) {
                        Text(
                            text = "تغيير البوابة 🚪",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(bottom = 2.dp)
                        )
                    }
                }
            }

            Card(
                shape = RoundedCornerShape(15.dp),
                colors = CardDefaults.cardColors(containerColor = if (currentTheme.isDark) currentTheme.surfaceColor else Color(0xFFEEF2FF)),
                border = BorderStroke(1.dp, if (currentTheme.isDark) currentTheme.tableBorderColor else Color(0xFFC7D2FE)),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Surface(
                        shape = RoundedCornerShape(9.dp),
                        color = Color(0xFFDBEAFE),
                        modifier = Modifier.size(32.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(Icons.Default.Lock, contentDescription = null, tint = Color(0xFF2563EB), modifier = Modifier.size(18.dp))
                        }
                    }
                    Spacer(Modifier.width(9.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text("قفل التطبيق 🔒", fontWeight = FontWeight.Black, fontSize = 13.sp)
                        Text(
                            if (isAppLockEnabled) "سيطلب البصمة أو رمز الهاتف عند كل فتح"
                            else "بالبصمة أو رمز الهاتف",
                            fontSize = 10.5.sp,
                            color = currentTheme.textSecondaryColor
                        )
                    }
                    Switch(
                        checked = isAppLockEnabled,
                        onCheckedChange = onAppLockEnabledChange
                    )
                }
            }

            // Card 1: Student & School Profile
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = if (currentTheme.isDark) currentTheme.surfaceColor else Color(0xFFF0F9FF)),
                border = BorderStroke(1.dp, if (currentTheme.isDark) currentTheme.tableBorderColor else Color(0xFFBAE6FD)),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.School, contentDescription = null, tint = Color(0xFF059669), modifier = Modifier.size(24.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("بيانات الطالب والمدرسة", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    }
                    HorizontalDivider(color = Color(0xFFE2E8F0))
                    Text("اسم الطالب: ${viewModel.studentName}", fontSize = 13.5.sp, fontWeight = FontWeight.Black, color = currentTheme.textPrimaryColor)
                    Text("المدرسة: ${viewModel.schoolName}", fontSize = 13.sp, color = currentTheme.textPrimaryColor, fontWeight = FontWeight.Bold)
                    Text("الصف والشعبة: ${viewModel.studentGrade} - (${viewModel.studentSection})", fontSize = 12.5.sp, color = if (currentTheme.isDark) currentTheme.textSecondaryColor else Color(0xFF0284C7), fontWeight = FontWeight.Bold)

                    Button(
                        onClick = { showEditStudentDialog = true },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0284C7)),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Default.Edit, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("تعديل بيانات الطالب والشعبة ✏️", fontSize = 12.5.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }

            // Card 2: Barcode Scanner & Cloud Sync (Super Clean & Direct)
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = if (currentTheme.isDark) currentTheme.surfaceColor else Color(0xFFF0FDF4)),
                border = BorderStroke(1.5.dp, if (currentTheme.isDark) currentTheme.tableBorderColor else Color(0xFF86EFAC)),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.QrCodeScanner, contentDescription = null, tint = Color(0xFF16A34A), modifier = Modifier.size(24.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("قارئ الباركود والمزامنة السحابية 📷", fontWeight = FontWeight.Black, fontSize = 15.sp, color = currentTheme.textPrimaryColor)
                    }

                    Text(
                        "امسح باركود المدرسة أو أدخل رمز المدرسة المعتمد لتحديث الجداول وربط التطبيق فورياً.",
                        fontSize = 11.5.sp,
                        color = currentTheme.textSecondaryColor
                    )

                    // Buttons: QR Scanner & Manual School Code Entry
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = onNavigateToQrScanner,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF16A34A)),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f).height(46.dp)
                        ) {
                            Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("مسح الباركود 📸", fontWeight = FontWeight.Black, fontSize = 12.sp)
                        }

                        Button(
                            onClick = { showManualCodeDialog = true },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0284C7)),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f).height(46.dp)
                        ) {
                            Icon(Icons.Default.Key, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("إدخال الرمز 🔢", fontWeight = FontWeight.Black, fontSize = 12.sp)
                        }
                    }

                    // Sync & Update Now Button
                    OutlinedButton(
                        onClick = {
                            viewModel.syncDataNow { success ->
                                Toast.makeText(
                                    context,
                                    if (success) "تم تحديث البيانات والجدول بنجاح 🔄" else "تعذر التحديث، تحقق من الاتصال",
                                    Toast.LENGTH_SHORT
                                ).show()
                            }
                        },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth().height(46.dp),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF0284C7)),
                        border = BorderStroke(1.2.dp, Color(0xFF0284C7)),
                        enabled = !isLoading
                    ) {
                        if (isLoading) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), color = Color(0xFF0284C7), strokeWidth = 2.dp)
                        } else {
                            Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("تحديث ومزامنة البيانات والجدول الآن 🔄", fontWeight = FontWeight.Bold, fontSize = 12.5.sp)
                        }
                    }

                    if (testStatus != null) {
                        val isSuccess = testStatus!!.contains("✓") || testStatus!!.contains("🔄")
                        Surface(
                            color = if (isSuccess) Color(0xFFDCFCE7) else Color(0xFFFEE2E2),
                            border = BorderStroke(1.dp, if (isSuccess) Color(0xFF86EFAC) else Color(0xFFFECACA)),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth().padding(top = 4.dp)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.Center
                            ) {
                                Icon(
                                    imageVector = if (isSuccess) Icons.Default.CheckCircle else Icons.Default.Info,
                                    contentDescription = null,
                                    tint = if (isSuccess) Color(0xFF16A34A) else Color(0xFFDC2626),
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    text = testStatus!!,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 12.sp,
                                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                                    softWrap = true,
                                    lineHeight = 18.sp,
                                    color = if (isSuccess) Color(0xFF166534) else Color(0xFF991B1B),
                                    modifier = Modifier.weight(1f, fill = false)
                                )
                            }
                        }
                    }
                }
            }

            // Card 3: Notifications
            val prefs = remember { context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE) }
            var notificationsEnabled by remember {
                mutableStateOf(prefs.getBoolean("notifications_enabled", true))
            }

            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = if (currentTheme.isDark) currentTheme.surfaceColor else Color(0xFFFFFBEB)),
                border = BorderStroke(1.dp, Color(0xFFFDE68A)),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(12.dp).fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            Icons.Default.Notifications,
                            contentDescription = null,
                            tint = if (notificationsEnabled) Color(0xFF059669) else Color.Gray,
                            modifier = Modifier.size(24.dp)
                        )
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text("إشعارات الحصص والواجبات 🔔", fontWeight = FontWeight.Bold, fontSize = 13.5.sp)
                            Text(
                                if (notificationsEnabled) "الإشعارات الفورية مفعّلة" else "الإشعارات الفورية متوقفة",
                                fontSize = 11.sp,
                                color = Color.Gray
                            )
                        }
                    }

                    Switch(
                        checked = notificationsEnabled,
                        onCheckedChange = { isChecked ->
                            notificationsEnabled = isChecked
                            prefs.edit().putBoolean("notifications_enabled", isChecked).apply()
                            Toast.makeText(
                                context,
                                if (isChecked) "تم تفعيل الإشعارات الفورية 🔔" else "تم إيقاف الإشعارات 🔕",
                                Toast.LENGTH_SHORT
                            ).show()
                        }
                    )
                }
            }

            // Card 4: Student User Guide
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = if (currentTheme.isDark) currentTheme.surfaceColor else Color(0xFFF5F3FF)),
                border = BorderStroke(1.dp, Color(0xFFDDD6FE)),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { showHelpGuideDialog = true }
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(38.dp)
                            .clip(CircleShape)
                            .background(Color(0xFFDCFCE7)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Default.MenuBook,
                            contentDescription = null,
                            tint = Color(0xFF16A34A),
                            modifier = Modifier.size(20.dp)
                        )
                    }
                    Spacer(modifier = Modifier.width(12.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "دليل استخدام منصة الطالب 📖",
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.5.sp,
                            color = Color(0xFF166534)
                        )
                        Text(
                            text = "الجدول والواجبات",
                            fontSize = 11.sp,
                            color = Color(0xFF15803D)
                        )
                    }
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                        contentDescription = null,
                        tint = Color(0xFF16A34A),
                        modifier = Modifier.size(16.dp)
                    )
                }
            }

            // Card: Independent Student Mode
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(
                containerColor = if (currentTheme.isDark) currentTheme.surfaceColor else if (viewModel.isIndependent()) Color(0xFFECFDF5) else Color(0xFFF0FDFA)
                ),
                border = BorderStroke(1.2.dp, if (currentTheme.isDark) currentTheme.tableBorderColor else if (viewModel.isIndependent()) Color(0xFF16A34A) else Color(0xFF99F6E4)),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                Icons.Default.Person,
                                contentDescription = null,
                                tint = if (viewModel.isIndependent()) Color(0xFF16A34A) else Color(0xFF0F766E),
                                modifier = Modifier.size(24.dp)
                            )
                            Spacer(Modifier.width(8.dp))
                            Column {
                                Text(
                                    "وضع الطالب المستقل 👤",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.5.sp,
                                    color = currentTheme.textPrimaryColor
                                )
                                Text(
                                    if (viewModel.isIndependent()) "مفعّل" else "استخدمه دون ربط مدرسي",
                                    fontSize = 11.sp,
                                    color = if (viewModel.isIndependent() && !currentTheme.isDark) Color(0xFF15803D) else currentTheme.textSecondaryColor
                                )
                            }
                        }
                    }

                    if (!viewModel.isIndependent()) {
                        Button(
                            onClick = {
                                viewModel.switchToIndependent()
                                Toast.makeText(context, "تم التحويل إلى وضع الطالب المستقل 👤", Toast.LENGTH_SHORT).show()
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0D9488)),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("التحويل إلى طالب مستقل 👤", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    } else {
                        Surface(
                            color = if (currentTheme.isDark) currentTheme.tableAltCellBg else Color(0xFFDCFCE7),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                "✓ وضع الطالب المستقل نشط حالياً. يمكنك مسح باركود المدرسة في أي وقت للارتباط.",
                                modifier = Modifier.padding(8.dp),
                                fontSize = 11.sp,
                                color = currentTheme.textPrimaryColor,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }
            }

            // Card 5: Unlink School
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = if (currentTheme.isDark) currentTheme.surfaceColor else Color(0xFFFFF1F2)),
                border = BorderStroke(1.dp, if (currentTheme.isDark) currentTheme.tableBorderColor else Color(0xFFFECDD3)),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(12.dp).fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("إلغاء الارتباط مع المدرسة", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = if (currentTheme.isDark) currentTheme.textPrimaryColor else Color(0xFFBE123C))
                        Text("يمكنك إعادة الربط لاحقاً", fontSize = 11.sp, color = currentTheme.textSecondaryColor)
                    }
                    Button(
                        onClick = { showUnpairConfirmDialog = true },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFE11D48)),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text("إلغاء الربط ⚠️", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }

            // بطاقة العودة لشاشة البوابات الثلاثة (طالب • أستاذ • مدير)
            Surface(
                onClick = {
                    com.school.system.utils.RoleManager.resetToRoleSelection(context)
                    navController?.navigate("role_selection") {
                        popUpTo(0) { inclusive = true }
                    }
                },
                shape = RoundedCornerShape(16.dp),
                color = if (currentTheme.isDark) currentTheme.surfaceColor else Color(0xFFFEF2F2),
                border = BorderStroke(1.dp, if (currentTheme.isDark) currentTheme.tableBorderColor else Color(0xFFFECACA)),
                shadowElevation = 4.dp,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = Color(0xFFFEE2E2),
                        modifier = Modifier.size(36.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Default.MeetingRoom,
                                contentDescription = null,
                                tint = Color(0xFFDC2626),
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .offset(y = (-1).dp)
                    ) {
                        Text(
                            text = "العودة لشاشة البوابات الثلاثة 🚪",
                            fontWeight = FontWeight.Black,
                            fontSize = 14.sp,
                            color = if (currentTheme.isDark) Color(0xFFFCA5A5) else Color(0xFF991B1B)
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = "تبديل البوابة بين طالب، أستاذ، أو مدير المدرسة",
                            fontSize = 11.sp,
                            color = if (currentTheme.isDark) Color(0xFFF87171) else Color(0xFFB91C1C)
                        )
                    }
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                        contentDescription = "انتقال",
                        tint = if (currentTheme.isDark) Color(0xFFFCA5A5) else Color(0xFFDC2626),
                        modifier = Modifier.size(20.dp)
                    )
                }
            }

            // Footer Version Info
            Box(
                modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = "المنظومة المدرسية الموحدة • ${com.school.system.utils.AppVersionHelper.getFormattedVersion(context)}",
                        color = currentTheme.textSecondaryColor,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "بوابة الطالب وأولياء الأمور 🎓",
                        color = currentTheme.textSecondaryColor.copy(alpha = 0.7f),
                        fontSize = 10.sp
                    )
                    Text(
                        text = "تطبيق تعليمي مستقل — غير تابع لأي جهة حكومية أو رسمية",
                        color = currentTheme.textSecondaryColor.copy(alpha = 0.6f),
                        fontSize = 9.5.sp
                    )
                }
            }
        }
    }

    // Student Help Guide Dialog
    if (showHelpGuideDialog) {
        com.example.theboss.ui.dialogs.StudentHelpGuideDialog(
            onDismiss = { showHelpGuideDialog = false }
        )
    }

    // Single Clean Unpair Confirmation Dialog
    if (showUnpairConfirmDialog) {
        AlertDialog(
            onDismissRequest = { showUnpairConfirmDialog = false },
            title = { Text("إلغاء الارتباط مع المدرسة ⚠️", fontWeight = FontWeight.Black, fontSize = 15.sp, color = Color(0xFFBE123C)) },
            text = {
                Text(
                    "هل أنت متأكد من إلغاء الارتباط بالمدرسة الحالية؟ ستتمكن من مسح باركود مدرسة جديدة أو إعادة الانضمام في أي وقت.",
                    fontSize = 12.5.sp,
                    color = currentTheme.textPrimaryColor,
                    lineHeight = 18.sp
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showUnpairConfirmDialog = false
                        viewModel.resetSchoolSession()
                        Toast.makeText(context, "تم إلغاء الارتباط بنجاح", Toast.LENGTH_SHORT).show()
                        onNavigateToLogin()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFBE123C)),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("نعم، إلغاء الارتباط", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showUnpairConfirmDialog = false }) {
                    Text("تراجع", fontWeight = FontWeight.Bold, color = currentTheme.textSecondaryColor)
                }
            }
        )
    }

    if (showEditStudentDialog) {
        com.example.theboss.ui.dashboard.StudentInfoEditDialog(
            initialName = viewModel.studentName,
            initialGrade = viewModel.studentGrade,
            initialSection = viewModel.studentSection,
            initialSchoolCode = viewModel.schoolCode,
            onDismiss = { showEditStudentDialog = false },
            onSave = { newName, newGrade, newSection, _ ->
                viewModel.updateStudentInfo(newName, newGrade, newSection)
                showEditStudentDialog = false
                Toast.makeText(context, "تم حفظ بيانات الطالب بنجاح 🎓", Toast.LENGTH_SHORT).show()
            }
        )
    }

    if (showManualCodeDialog) {
        var manualCodeInput by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showManualCodeDialog = false },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Key, contentDescription = null, tint = Color(0xFF0284C7), modifier = Modifier.size(24.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("ربط المدرسة بواسطة الرمز 🔢", fontWeight = FontWeight.Black, fontSize = 16.sp)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "أدخل رمز المدرسة المعتمد الممنوح لك من قبل الإدارة لربط التطبيق وتحميل الجداول والبيانات:",
                        fontSize = 12.5.sp,
                        color = currentTheme.textSecondaryColor,
                        lineHeight = 18.sp
                    )
                    OutlinedTextField(
                        value = manualCodeInput,
                        onValueChange = { manualCodeInput = it },
                        label = { Text("رمز أو كود المدرسة") },
                        placeholder = { Text("أدخل رمز المدرسة...") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp)
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val clean = manualCodeInput.trim()
                        if (clean.isNotBlank()) {
                            viewModel.updateStudentAndSchool(
                                viewModel.studentName,
                                viewModel.studentGrade,
                                viewModel.studentSection,
                                clean
                            )
                            showManualCodeDialog = false
                            Toast.makeText(context, "جاري التحقق من رمز المدرسة والربط... ⚡", Toast.LENGTH_SHORT).show()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0284C7)),
                    shape = RoundedCornerShape(10.dp),
                    enabled = manualCodeInput.isNotBlank() && !isLoading
                ) {
                    Text("ربط ومزامنة ⚡", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showManualCodeDialog = false }) {
                    Text("إلغاء", fontWeight = FontWeight.Bold, color = currentTheme.textSecondaryColor)
                }
            }
        )
    }
}
