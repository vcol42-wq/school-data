package com.school.system.ui.screens

import android.content.Context
import android.content.res.Configuration
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.ui.layout.ContentScale
import com.school.system.utils.EmbeddedImageHelper
import androidx.compose.animation.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import com.school.system.data.model.ClassPackage
import com.school.system.data.SchoolClassSubjectItem
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DashboardScreen(
    onNavigateToGrades: (grade: String, section: String, subject: String) -> Unit,
    onNavigateToSettings: () -> Unit,
    onNavigateToSchedule: () -> Unit,
    onNavigateToSmartBell: () -> Unit,
    onNavigateToHomeworkHub: () -> Unit = {},
    viewModel: DashboardViewModel = hiltViewModel()
) {
    val config by viewModel.config.collectAsState()
    val isSupervisorRaw by viewModel.isSupervisor.collectAsState()
    val context = LocalContext.current
    val activeRole = remember { com.school.system.utils.RoleManager.getSelectedRole(context) }
    val isSupervisor = isSupervisorRaw && (activeRole == com.school.system.utils.AppRole.PRINCIPAL)
    val packages by viewModel.packages.collectAsState()
    val directives by viewModel.directives.collectAsState()
    var showSummonDialog by remember { mutableStateOf(false) }
    var showSelectClassesDialog by remember { mutableStateOf(false) }
    var showSupervisorDirectivesDialog by remember { mutableStateOf(false) }
    var showDirectivesArchiveDialog by remember { mutableStateOf(false) }
    var showClearAllClassesConfirmDialog by remember { mutableStateOf(false) }
    var showHelpGuideDialog by remember { mutableStateOf(false) }
    var showThemeDialog by remember { mutableStateOf(false) }
    var showEditTeacherNameDialog by remember { mutableStateOf(false) }
    var packageToDelete by remember { mutableStateOf<ClassPackage?>(null) }
    var packageToSetup by remember { mutableStateOf<ClassPackage?>(null) }
    var packageToEdit by remember { mutableStateOf<ClassPackage?>(null) }

    var showExcelImportDialog by remember { mutableStateOf(false) }
    var showPrincipalStudentManagerDialog by remember { mutableStateOf(false) }
    var showSchoolPairingQrDialog by remember { mutableStateOf(false) }
    var schoolPairingData by remember { mutableStateOf<com.school.system.data.SchoolPairingQrData?>(null) }
    var isGeneratingPairingQr by remember { mutableStateOf(false) }

    fun releasePairingQrBitmap(data: com.school.system.data.SchoolPairingQrData?) {
        try {
            val bmp = data?.qrBitmap
            if (bmp != null && !bmp.isRecycled) {
                bmp.recycle()
            }
        } catch (_: Exception) {}
    }

    DisposableEffect(Unit) {
        onDispose {
            releasePairingQrBitmap(schoolPairingData)
            schoolPairingData = null
        }
    }

    val prefs = remember { context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE) }
    var teacherNameState by remember { mutableStateOf(prefs.getString("teacher_name", "") ?: "") }
    var isDirectivesDismissed by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        val saved = prefs.getString("teacher_name", "")?.takeIf { it.isNotBlank() }
            ?: context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE).getString("teacher_name", "")?.takeIf { it.isNotBlank() }
        if (!saved.isNullOrBlank() && teacherNameState != saved) {
            teacherNameState = saved
        }
    }

    val isOnlinePaired = (!config?.schoolId.isNullOrEmpty() && config?.schoolId != "school_01") ||
                         config?.isVerified == true
    val currentTheme = com.school.system.ui.theme.LocalAppTheme.current

    Scaffold(
        containerColor = currentTheme.backgroundColor,
        topBar = {
            TopAppBar(
                title = { 
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Surface(
                            color = currentTheme.primaryColor.copy(alpha = 0.15f),
                            shape = CircleShape,
                            modifier = Modifier.size(38.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    Icons.Default.School,
                                    contentDescription = "أيقونة التطبيق",
                                    modifier = Modifier.size(22.dp),
                                    tint = currentTheme.primaryColor
                                )
                            }
                        }
                        Spacer(Modifier.width(8.dp))
                        Surface(
                            color = currentTheme.primaryColor.copy(alpha = 0.08f),
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Text(
                                text = "v${com.school.system.utils.AppVersionHelper.getVersionName(context)}",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = currentTheme.primaryColor,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                },
                actions = {
                    Icon(
                        imageVector = Icons.Default.Cloud,
                        contentDescription = if (isOnlinePaired) "متصل" else "غير متصل",
                        tint = if (isOnlinePaired) Color(0xFF16A34A) else Color(0xFFDC2626),
                        modifier = Modifier.padding(horizontal = 8.dp).size(18.dp)
                    )
                    // Archive of Directives (أرشيف توجيهات ورسائل الإدارة) - أيقونة كتاب صغيرة في الأعلى 📖
                    Box(contentAlignment = Alignment.TopEnd) {
                        IconButton(onClick = { showDirectivesArchiveDialog = true }) {
                            Icon(
                                Icons.Default.MenuBook,
                                contentDescription = "أرشيف توجيهات ورسائل الإدارة 📖",
                                tint = currentTheme.primaryColor
                            )
                        }
                        if (directives.isNotEmpty()) {
                            val hasUnread = remember(directives) {
                                directives.any { d ->
                                    com.school.system.data.DirectiveDisplayManager.getViewCount(context, d.id) < 3
                                }
                            }
                            if (hasUnread) {
                                Box(
                                    modifier = Modifier
                                        .padding(top = 8.dp, end = 8.dp)
                                        .size(7.dp)
                                        .background(Color(0xFFEF4444), CircleShape)
                                        .border(1.dp, Color.White, CircleShape)
                                )
                            }
                        }
                    }
                    // Theme Selector 🎨
                    IconButton(onClick = { showThemeDialog = true }) {
                        Icon(Icons.Default.Palette, contentDescription = "تغيير الثيم والمظهر 🎨", tint = currentTheme.primaryColor)
                    }
                    // Help Guide Button 📖
                    IconButton(onClick = { showHelpGuideDialog = true }) {
                        Icon(
                            Icons.Default.Info,
                            contentDescription = "دليل الاستخدام والتعليمات",
                            tint = currentTheme.primaryColor
                        )
                    }
                    // Schedule (Calendar)
                    IconButton(onClick = onNavigateToSchedule) {
                        Icon(Icons.Default.DateRange, contentDescription = "جدول الدروس الأسبوعي", tint = currentTheme.primaryColor)
                    }
                    // Smart Bell (Alarm)
                    IconButton(onClick = onNavigateToSmartBell) {
                        Icon(Icons.Default.NotificationsActive, contentDescription = "منبه الجرس الذكي", tint = currentTheme.primaryColor)
                    }
                    // Settings (Gear)
                    IconButton(onClick = onNavigateToSettings) {
                        Icon(Icons.Default.Settings, contentDescription = "الإعدادات", tint = currentTheme.textSecondaryColor)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = currentTheme.surfaceColor)
            )
        }
    ) { padding ->
        val configuration = LocalConfiguration.current
        val isLandscape = configuration.orientation == Configuration.ORIENTATION_LANDSCAPE

        Column(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
        ) {
            if (isLandscape) {
                // Ultra-compact Landscape Action Row (3 Icon Chips + Teacher Badge)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 2.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Spacer(Modifier.weight(1f))

                    // Teacher Name Badge
                    val activeTeacherName = teacherNameState.takeIf { it.isNotBlank() }
                        ?: prefs.getString("teacher_name", "")?.takeIf { it.isNotBlank() }
                        ?: context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE).getString("teacher_name", "")?.takeIf { it.isNotBlank() }
                    val activeName = if (isSupervisor) {
                        activeTeacherName ?: config?.managerName?.takeIf { it.isNotBlank() } ?: "مدير المدرسة"
                    } else {
                        activeTeacherName ?: "أستاذ المادة"
                    }
                    val roleLabel = if (isSupervisor) "المدير/المشرف: " else "الأستاذ: "
                    Column(horizontalAlignment = Alignment.End) {
                        Text("$roleLabel$activeName", fontSize = 11.sp, fontWeight = FontWeight.Black, color = currentTheme.primaryColor)
                        TextButton(
                            onClick = { if (isOnlinePaired) showSelectClassesDialog = true else showSummonDialog = true },
                            contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp)
                        ) {
                            Icon(if (isOnlinePaired) Icons.Default.CloudDownload else Icons.Default.AddCircleOutline, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(3.dp))
                            Text(if (isOnlinePaired) "استدعاء شعبة" else "إضافة شعبة محلية", fontSize = 10.sp)
                        }
                    }
                }
            } else {
                Spacer(Modifier.height(8.dp))

                Spacer(Modifier.height(4.dp))

                // 2. مستطيل محدد ومضلل ثلاثي الأبعاد لاسم الأستاذ
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 4.dp)
                        .padding(bottom = 8.dp),
                    shape = RoundedCornerShape(20.dp),
                    color = currentTheme.surfaceColor,
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color.White.copy(alpha = 0.75f)),
                    shadowElevation = 14.dp
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(
                                Brush.horizontalGradient(currentTheme.ribbonGradient),
                                RoundedCornerShape(20.dp)
                            )
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.weight(1f)
                            ) {
                                Surface(
                                    color = Color.White.copy(alpha = 0.2f),
                                    shape = CircleShape,
                                    modifier = Modifier.size(38.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Text("👨‍🏫", fontSize = 18.sp)
                                    }
                                }
                                Spacer(Modifier.width(12.dp))
                                Column {
                                    val activeTeacherName = teacherNameState.takeIf { it.isNotBlank() }
                                        ?: prefs.getString("teacher_name", "")?.takeIf { it.isNotBlank() }
                                        ?: context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE).getString("teacher_name", "")?.takeIf { it.isNotBlank() }
                                    val activeName = if (isSupervisor) {
                                        activeTeacherName ?: config?.managerName?.takeIf { it.isNotBlank() } ?: "مدير المدرسة"
                                    } else {
                                        activeTeacherName ?: "أستاذ المادة"
                                    }
                                    val roleLabel = if (isSupervisor) "المدير/المشرف: " else "الأستاذ: "
                                    Text(
                                        text = "$roleLabel$activeName",
                                        color = Color.White,
                                        fontSize = 15.sp,
                                        fontWeight = FontWeight.Black,
                                        maxLines = 1
                                    )
                                    val displaySchoolName = if (isOnlinePaired) {
                                        val sName = config?.schoolName?.trim()
                                        if (!sName.isNullOrEmpty() && sName != "سجل مستقل (أوفلاين)") sName else "مدرسة متصلة بالسحاب ☁️"
                                    } else {
                                        "سجل محلي مستقل (أوفلاين)"
                                    }
                                    Text(
                                        text = displaySchoolName,
                                        color = Color.White.copy(alpha = 0.85f),
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Medium
                                    )
                                }
                            }

                            IconButton(
                                onClick = { showEditTeacherNameDialog = true },
                                modifier = Modifier.size(36.dp)
                            ) {
                                Icon(
                                    Icons.Default.Edit,
                                    contentDescription = "تعديل اسم الأستاذ",
                                    tint = Color.White,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                        Surface(
                            modifier = Modifier
                                .align(Alignment.End)
                                .padding(horizontal = 14.dp, vertical = 0.dp)
                                .clickable {
                                    if (isOnlinePaired) showSelectClassesDialog = true else showSummonDialog = true
                                },
                            shape = RoundedCornerShape(16.dp),
                            color = Color.White.copy(alpha = 0.16f),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color.White.copy(alpha = 0.35f)),
                            shadowElevation = 2.dp
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(if (isOnlinePaired) Icons.Default.CloudDownload else Icons.Default.Add, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(5.dp))
                                Text(if (isOnlinePaired) "استدعاء شعبة" else "إضافة شعبة محلية", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(4.dp))

            // شريط التنبيه بوجود تحديث جديد في متجر Google Play (اختياري ولطيف ولا يعطل عمل المدرس)
            com.school.system.utils.OptionalUpdateBanner()

            Spacer(Modifier.height(4.dp))

            // كارت لوحة المشرف التربوي (يظهر حصراً عند تفعيل وضع المشرف)
            if (isSupervisor) {
                SupervisorHubCard(
                    schoolName = config?.schoolName ?: "",
                    onOpenDirectives = { showSupervisorDirectivesDialog = true },
                    onSyncAllClasses = {
                        viewModel.syncAllSchoolClasses { success, msg ->
                            Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                        }
                    },
                    onClearAllClasses = { showClearAllClassesConfirmDialog = true },
                    onOpenPairingQr = {
                        showSchoolPairingQrDialog = true
                        isGeneratingPairingQr = true
                        viewModel.fetchSchoolPairingQr(forceNew = false) { success, msg, data ->
                            isGeneratingPairingQr = false
                            if (success && data != null) {
                                val previous = schoolPairingData
                                schoolPairingData = data
                                if (previous !== data) releasePairingQrBitmap(previous)
                            } else {
                                Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                            }
                        }
                    },
                    onOpenStudentManager = { showPrincipalStudentManagerDialog = true },
                    onOpenScheduleEditor = { onNavigateToSchedule() }
                )
                Spacer(Modifier.height(6.dp))
            }

            val autoDisplayDirectives = remember(directives) {
                com.school.system.data.DirectiveDisplayManager.filterForAutoDisplay(context, directives)
            }

            // 3. قائمة السجلات (مستطيلات محددة ومضللة بلون مختلف عن الأرضية)
            if (packages.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f),
                    contentAlignment = Alignment.Center
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .fillMaxSize()
                            .verticalScroll(rememberScrollState())
                            .padding(horizontal = 14.dp, vertical = 8.dp)
                    ) {
                        if (autoDisplayDirectives.isNotEmpty() && !isDirectivesDismissed) {
                            TeacherDirectivesCard(
                                directives = autoDisplayDirectives,
                                onDismiss = { isDirectivesDismissed = true },
                                onOpenArchive = { showDirectivesArchiveDialog = true }
                            )
                            Spacer(Modifier.height(14.dp))
                        }

                        Surface(
                            color = Color(0xFFEFF6FF),
                            shape = CircleShape,
                            modifier = Modifier.size(64.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    Icons.Default.MenuBook,
                                    contentDescription = null,
                                    modifier = Modifier.size(32.dp),
                                    tint = Color(0xFF2563EB)
                                )
                            }
                        }
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(
                            "لا توجد سجلات أو شعب مضافة حتى الآن",
                            color = Color(0xFF1E293B),
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Black
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            "اضغط على غيمة (استدعاء شعبة 📥) لإضافة صفك ومادتك وتنزيل أو إضافة الطلاب",
                            color = Color.Gray,
                            fontSize = 12.sp,
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center
                        )
                        Spacer(modifier = Modifier.height(14.dp))
                        Button(
                            onClick = {
                                if (isOnlinePaired) {
                                    showSelectClassesDialog = true
                                } else {
                                    showSummonDialog = true
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Default.Add, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("إضافة / استدعاء شعبة الآن 📥", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .padding(horizontal = 14.dp, vertical = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (autoDisplayDirectives.isNotEmpty() && !isDirectivesDismissed) {
                        item {
                            TeacherDirectivesCard(
                                directives = autoDisplayDirectives,
                                onDismiss = { isDirectivesDismissed = true },
                                onOpenArchive = { showDirectivesArchiveDialog = true }
                            )
                        }
                    }
                    items(packages) { pkg ->
                        RegisterCardItem(
                            pkg = pkg,
                            onClick = {
                                if (pkg.subject.isBlank() || pkg.subject == "المادة" || pkg.subject == "عام" || pkg.subject == "درس مقرر") {
                                    packageToSetup = pkg
                                } else {
                                    onNavigateToGrades(pkg.grade, pkg.section, pkg.subject)
                                }
                            },
                            onEdit = {
                                packageToEdit = pkg
                            },
                            onDelete = {
                                packageToDelete = pkg
                            }
                        )
                    }
                }
            }
        }

        // Dialog 1: حوار تأكيد الحذف
        if (packageToDelete != null) {
            val target = packageToDelete!!
            AlertDialog(
                onDismissRequest = { packageToDelete = null },
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.WarningAmber, contentDescription = null, tint = Color(0xFFDC2626))
                        Spacer(Modifier.width(8.dp))
                        Text("تأكيد حذف السجل 🗑️", fontWeight = FontWeight.Black, fontSize = 16.sp, color = Color(0xFF991B1B))
                    }
                },
                text = {
                    Text(
                        text = "هل أنت متأكد من حذف سجل مادة (${target.subject}) لشعبة ${target.grade} (${target.section})؟\n\nسيتم مسح هذا السجل من هاتفك، ويمكنك استدعاؤه لاحقاً.",
                        fontSize = 13.sp,
                        color = Color(0xFF334155),
                        lineHeight = 18.sp
                    )
                },
                confirmButton = {
                    Button(
                        onClick = {
                            viewModel.deletePackage(target)
                            packageToDelete = null
                            Toast.makeText(context, "تم حذف السجل بنجاح 🗑️", Toast.LENGTH_SHORT).show()
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626)),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text("تأكيد الحذف 🗑️", fontWeight = FontWeight.Black)
                    }
                },
                dismissButton = {
                    TextButton(onClick = { packageToDelete = null }) {
                        Text("إلغاء")
                    }
                }
            )
        }

        // Dialog 2: حوار استدعاء الشعبة
        if (showSummonDialog) {
            SummonSectionDialog(
                onDismiss = { showSummonDialog = false },
                onConfirm = { grade, section, subject ->
                    val standardized = viewModel.syncRepository.standardizeSubjectName(subject)
                    viewModel.summonSectionDetailed(grade, section, standardized) { result ->
                        Toast.makeText(context, result.message, Toast.LENGTH_LONG).show()
                    }
                    showSummonDialog = false
                }
            )
        }

        // Dialog 2.1: حوار اختيار وتنزيل شعب ومواد الأستاذ المحددة من السحابة 📥
        if (showSelectClassesDialog) {
            SelectTeacherClassesDialog(
                viewModel = viewModel,
                schoolName = config?.schoolName ?: "المدرسة",
                currentTeacherName = teacherNameState,
                onDismiss = { showSelectClassesDialog = false },
                onOpenManual = {
                    showSelectClassesDialog = false
                    showSummonDialog = true
                }
            )
        }

        // Dialog 3: حوار تعديل المادة والشعبة للسجل المحدد ✎
        if (packageToEdit != null) {
            val targetPkg = packageToEdit!!
            EditClassSubjectDialog(
                pkg = targetPkg,
                syncRepository = viewModel.syncRepository,
                onDismiss = { packageToEdit = null },
                onConfirm = { newGrade, newSection, newSubject ->
                    viewModel.updatePackage(targetPkg, newGrade, newSection, newSubject)
                    packageToEdit = null
                    Toast.makeText(context, "تم تعديل المادة والشعبة بنجاح ✓", Toast.LENGTH_SHORT).show()
                }
            )
        }

        // Dialog 4: حوار إعداد المادة للشعب غير المعينة
        if (packageToSetup != null) {
            val targetPkg = packageToSetup!!
            SetupClassSubjectDialog(
                pkg = targetPkg,
                syncRepository = viewModel.syncRepository,
                onDismiss = { packageToSetup = null },
                onConfirm = { updatedSubject, teacherName ->
                    viewModel.addPackage(targetPkg.grade, targetPkg.section, updatedSubject, "")
                    packageToSetup = null
                    onNavigateToGrades(targetPkg.grade, targetPkg.section, updatedSubject)
                }
            )
        }

        // Dialog 4: تعديل اسم الأستاذ
        if (showEditTeacherNameDialog) {
            var inputName by remember { mutableStateOf(teacherNameState) }
            AlertDialog(
                onDismissRequest = { showEditTeacherNameDialog = false },
                title = { Text("تعديل اسم الأستاذ 👨‍🏫", fontWeight = FontWeight.Black, fontSize = 16.sp) },
                text = {
                    OutlinedTextField(
                        value = inputName,
                        onValueChange = { inputName = it },
                        label = { Text("اسم الأستاذ الكامل") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp)
                    )
                },
                confirmButton = {
                    Button(
                        onClick = {
                            val cleanName = inputName.trim()
                            teacherNameState = cleanName
                            prefs.edit().putString("teacher_name", cleanName).apply()
                            try {
                                context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                                    .edit().putString("teacher_name", cleanName).apply()
                            } catch (_: Exception) {}
                            showEditTeacherNameDialog = false
                            Toast.makeText(context, "تم حفظ الاسم بنجاح ✓", Toast.LENGTH_SHORT).show()
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text("حفظ", fontWeight = FontWeight.Bold)
                    }
                },
                dismissButton = {
                    TextButton(onClick = { showEditTeacherNameDialog = false }) { Text("إلغاء") }
                }
            )
        }

        // Dialog 5: دليل التعليمات
        if (showHelpGuideDialog) {
            com.school.system.ui.components.HelpGuideDialog(
                onDismiss = { showHelpGuideDialog = false }
            )
        }

        // Dialog: Confirm Clear All Classes & Rosters (مسح كافة الشعب والصفوف)
        if (showClearAllClassesConfirmDialog) {
            AlertDialog(
                onDismissRequest = { showClearAllClassesConfirmDialog = false },
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.DeleteSweep, contentDescription = null, tint = Color(0xFFDC2626))
                        Spacer(Modifier.width(8.dp))
                        Text("تأكيد مسح كل الشعب والسجلات 🗑️", fontWeight = FontWeight.Black, fontSize = 16.sp, color = Color(0xFF991B1B))
                    }
                },
                text = {
                    Text(
                        text = "هل أنت متأكد من مسح وحذف كافة الشعب والصفوف المحفوظة على الهاتف؟\n\nيمكنك إعادة سحبها وتنزيلها مجدداً من السحابة في أي وقت.",
                        fontSize = 13.sp,
                        color = Color(0xFF334155),
                        lineHeight = 18.sp
                    )
                },
                confirmButton = {
                    Button(
                        onClick = {
                            viewModel.clearAllPackagesAndStudents()
                            showClearAllClassesConfirmDialog = false
                            Toast.makeText(context, "تم مسح كافة الشعب والسجلات بنجاح 🗑️", Toast.LENGTH_SHORT).show()
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626)),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text("تأكيد المسح الشامل 🗑️", fontWeight = FontWeight.Black)
                    }
                },
                dismissButton = {
                    TextButton(onClick = { showClearAllClassesConfirmDialog = false }) {
                        Text("إلغاء")
                    }
                }
            )
        }

        // Dialog 6: تخصيص الثيم والمظهر
        if (showThemeDialog) {
            com.school.system.ui.theme.ThemeSelectionDialog(
                onDismiss = { showThemeDialog = false }
            )
        }

        // Dialog 7: إدارة وبث توجيهات المشرف التربوي
        if (showSupervisorDirectivesDialog) {
            SupervisorDirectivesDialog(
                directives = directives,
                onDismiss = { showSupervisorDirectivesDialog = false },
                onSendDirective = { title, content, targetRole ->
                    viewModel.sendSupervisorDirective(title, content, targetRole) { success, msg ->
                        Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                    }
                },
                onDeleteDirective = { directiveId ->
                    viewModel.deleteSupervisorDirective(directiveId) { success, msg ->
                        Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                    }
                }
            )
        }

        // Dialog 7.1: أرشيف توجيهات ورسائل الإدارة المدرسية لكافة الكادر
        if (showDirectivesArchiveDialog) {
            DirectivesArchiveDialog(
                directives = directives,
                onDismiss = { showDirectivesArchiveDialog = false },
                onDismissAll = { isDirectivesDismissed = true }
            )
        }

        // Dialog 8: استيراد قوائم الطلاب الذكي من ملف إكسل
        if (showExcelImportDialog) {
            ExcelImportDialog(
                onDismiss = { showExcelImportDialog = false },
                onUploadClasses = { classes, onProgress, onResult ->
                    viewModel.uploadImportedExcelClasses(classes, onProgress, onResult)
                }
            )
        }

        // Dialog 8.5: إدارة أسماء الطلبة السحابية (إضافة / تعديل / حذف من بوابة الإدارة)
        if (showPrincipalStudentManagerDialog) {
            PrincipalStudentManagerDialog(
                viewModel = viewModel,
                onDismiss = { showPrincipalStudentManagerDialog = false }
            )
        }

        // Dialog 9: رمز اقتران المدرسة والمدرسين السحابي (QR Code)
        if (showSchoolPairingQrDialog) {
            SchoolPairingQrDialog(
                data = schoolPairingData,
                isLoading = isGeneratingPairingQr,
                onDismiss = {
                    showSchoolPairingQrDialog = false
                    val previous = schoolPairingData
                    schoolPairingData = null
                    releasePairingQrBitmap(previous)
                },
                onGenerateNewCode = {
                    isGeneratingPairingQr = true
                    viewModel.fetchSchoolPairingQr(forceNew = true) { success, msg, data ->
                        isGeneratingPairingQr = false
                        if (success && data != null) {
                            val previous = schoolPairingData
                            schoolPairingData = data
                            if (previous !== data) releasePairingQrBitmap(previous)
                            Toast.makeText(context, "تم توليد رمز اقتران جديد للمدرسة 🔄", Toast.LENGTH_SHORT).show()
                        } else {
                            Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                        }
                    }
                }
            )
        }
    }
}

/**
 * غيمة / كبسولة أنيقة للتحكم السريع في رأس الشاشة
 */
@Composable
fun CloudBadge(
    title: String,
    subtitle: String,
    backgroundColor: Color,
    borderColor: Color,
    contentColor: Color,
    icon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        color = backgroundColor,
        shape = RoundedCornerShape(16.dp),
        border = androidx.compose.foundation.BorderStroke(1.2.dp, borderColor),
        shadowElevation = 2.dp,
        modifier = modifier.clickable(onClick = onClick)
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = contentColor,
                modifier = Modifier.size(20.dp)
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = title,
                color = contentColor,
                fontSize = 11.sp,
                fontWeight = FontWeight.Black,
                maxLines = 1
            )
            Text(
                text = subtitle,
                color = contentColor.copy(alpha = 0.75f),
                fontSize = 9.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 1
            )
        }
    }
}

/**
 * مستطيل السجل المحدد والمضلل بشكل جميل بلون مختلف عن الأرضية
 */
@Composable
fun RegisterCardItem(
    pkg: ClassPackage,
    onClick: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    val currentTheme = com.school.system.ui.theme.LocalAppTheme.current

    Surface(
        color = currentTheme.surfaceColor,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.5.dp, currentTheme.primaryColor.copy(alpha = 0.35f)),
        shadowElevation = 12.dp,
        tonalElevation = 6.dp,
        modifier = Modifier
            .fillMaxWidth()
            .shadow(
                elevation = 12.dp,
                shape = RoundedCornerShape(16.dp),
                clip = false,
                spotColor = Color.Black.copy(alpha = 0.35f),
                ambientColor = Color.Black.copy(alpha = 0.25f)
            )
            .clickable(onClick = onClick)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp)
        ) {
            // Top Row: Edit Icon (Right) | Grade & Section Badge (Center) | Delete Icon (Left)
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                // Right Corner: Edit Button ✏️
                IconButton(
                    onClick = onEdit,
                    modifier = Modifier.size(28.dp)
                ) {
                    Surface(
                        color = currentTheme.primaryColor.copy(alpha = 0.12f),
                        border = BorderStroke(0.8.dp, currentTheme.primaryColor.copy(alpha = 0.3f)),
                        shape = CircleShape,
                        modifier = Modifier.size(26.dp)
                    ) {
                        Box(
                            modifier = Modifier.fillMaxSize(),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.Edit,
                                contentDescription = "تعديل المادة والشعبة",
                                tint = currentTheme.primaryColor,
                                modifier = Modifier.size(14.dp)
                            )
                        }
                    }
                }

                // Center/Front: Grade & Section Badge (الصف الثالث شعبة ب)
                Surface(
                    color = currentTheme.primaryColor.copy(alpha = 0.12f),
                    border = androidx.compose.foundation.BorderStroke(1.dp, currentTheme.primaryColor.copy(alpha = 0.3f)),
                    shape = RoundedCornerShape(20.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "الصف ${pkg.grade} (شعبة ${pkg.section})",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Black,
                            color = currentTheme.primaryColor
                        )
                    }
                }

                // Left Corner: Delete / Close Button 🗑️ / ✖️
                IconButton(
                    onClick = onDelete,
                    modifier = Modifier.size(28.dp)
                ) {
                    val deleteBg = if (currentTheme.isDark) Color(0xFF451A1A) else Color(0xFFFEE2E2)
                    val deleteBorder = if (currentTheme.isDark) Color(0xFF7F1D1D) else Color(0xFFFCA5A5)
                    val deleteTint = if (currentTheme.isDark) Color(0xFFF87171) else Color(0xFFDC2626)

                    Surface(
                        color = deleteBg,
                        border = BorderStroke(0.8.dp, deleteBorder),
                        shape = CircleShape,
                        modifier = Modifier.size(26.dp)
                    ) {
                        Box(
                            modifier = Modifier.fillMaxSize(),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.Close,
                                contentDescription = "حذف السجل",
                                tint = deleteTint,
                                modifier = Modifier.size(14.dp)
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(8.dp))

            // Main Prominent Subject / Lesson Name Row
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    // Section Avatar Circle - Letter shifted UP (-2.5dp) for exact visual vertical centering
                    Surface(
                        color = currentTheme.primaryColor,
                        shape = CircleShape,
                        modifier = Modifier.size(38.dp)
                    ) {
                        Box(
                            modifier = Modifier.fillMaxSize(),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = pkg.section,
                                color = Color.White,
                                fontWeight = FontWeight.Black,
                                fontSize = 17.sp,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.offset(y = (-2.5).dp)
                            )
                        }
                    }

                    Spacer(Modifier.width(12.dp))

                    Column {
                        // Prominent Lesson / Subject Name
                        val isUnnamed = pkg.subject.isBlank() || pkg.subject == "المادة" || pkg.subject == "عام" || pkg.subject == "درس مقرر"
                        Text(
                            text = if (isUnnamed) "انقر لتحديد اسم الدرس ✎" else "درس ${pkg.subject} 📖",
                            color = if (isUnnamed) Color(0xFFD97706) else currentTheme.textPrimaryColor,
                            fontWeight = FontWeight.Black,
                            fontSize = 16.sp,
                            maxLines = 1
                        )
                    }
                }

                Icon(
                    Icons.Default.ArrowBack,
                    contentDescription = "فتح السجل",
                    tint = currentTheme.primaryColor.copy(alpha = 0.7f),
                    modifier = Modifier.size(20.dp)
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SummonSectionDialog(
    onDismiss: () -> Unit,
    onConfirm: (grade: String, section: String, subject: String) -> Unit
) {
    // 1. Grade Level (الأول إلى السادس)
    val gradesList = listOf("الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس")
    var selectedGradeLevel by remember { mutableStateOf("الأول") }

    // 2. Stage / Track / Type (ابتدائي، متوسط، علمي، أدبي، صناعة، تجارة، أخرى)
    val stagesList = listOf("ابتدائي", "متوسط", "علمي", "أدبي", "صناعة", "تجارة", "أخرى")
    var selectedStageType by remember { mutableStateOf("ابتدائي") }
    var customStageType by remember { mutableStateOf("") }

    // 3. Section (أ، ب، ج، د، هـ، و، ز، ح، أخرى)
    val sectionsList = listOf("أ", "ب", "ج", "د", "هـ", "و", "ز", "ح", "أخرى")
    var selectedSection by remember { mutableStateOf("أ") }
    var customSection by remember { mutableStateOf("") }

    // 4. Subjects (التسميات المعروفة + لغة أخرى + أخرى)
    val standardSubjects = listOf(
        "تربية إسلامية",
        "اللغة العربية",
        "اللغة الإنكليزية",
        "لغة أخرى",
        "فيزياء",
        "كيمياء",
        "أحياء",
        "اجتماعيات",
        "رياضيات",
        "أخرى"
    )
    var selectedSubjectCategory by remember { mutableStateOf("اللغة العربية") }
    var customSubjectName by remember { mutableStateOf("") }
    var customLanguageName by remember { mutableStateOf("") }

    // Helper: compute unified grade name
    fun getUnifiedGradeName(): String {
        val branch = when (selectedStageType) {
            "ابتدائي" -> "الابتدائي"
            "متوسط" -> "المتوسط"
            "علمي" -> "العلمي"
            "أدبي" -> "الأدبي"
            "صناعة" -> "الصناعي"
            "تجارة" -> "التجاري"
            "أخرى" -> customStageType.trim().ifEmpty { "العام" }
            else -> selectedStageType
        }
        return "$selectedGradeLevel $branch".trim()
    }

    // Helper: compute unified section
    fun getUnifiedSectionName(): String {
        return if (selectedSection == "أخرى") customSection.trim().ifEmpty { "أ" } else selectedSection
    }

    // Helper: compute unified subject name
    fun getUnifiedSubjectName(): String {
        return when (selectedSubjectCategory) {
            "لغة أخرى" -> {
                val lang = customLanguageName.trim()
                if (lang.isNotEmpty()) (if (lang.startsWith("لغة") || lang.startsWith("اللغة")) lang else "لغة $lang") else "لغة أجنبية"
            }
            "أخرى" -> customSubjectName.trim().ifEmpty { "المادة العامة" }
            else -> selectedSubjectCategory
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.AddCircleOutline, contentDescription = null, tint = Color(0xFF2563EB), modifier = Modifier.size(24.dp))
                Spacer(Modifier.width(8.dp))
                Text("استدعاء أو إنشاء شعبة (التحديد الثلاثي) 📥", fontWeight = FontWeight.Black, fontSize = 16.sp, color = Color(0xFF1E3A8A))
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Info banner
                Surface(
                    color = Color(0xFFEFF6FF),
                    shape = RoundedCornerShape(10.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFBFDBFE)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = "💡 نظام التحديد الثلاثي الموحد: يضمن مزامنة الصف والشعبة والمادة بدقة تامة مع السحابة والحاسبة بدون أي تداخل.",
                        color = Color(0xFF1E40AF),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier.padding(10.dp)
                    )
                }

                // --- Part 1: Subject Selection (المادة الدراسية) ---
                Text("1. المادة الدراسية المقررة:", fontSize = 12.sp, fontWeight = FontWeight.Black, color = Color(0xFF1E293B))
                androidx.compose.foundation.lazy.LazyRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    contentPadding = PaddingValues(vertical = 2.dp)
                ) {
                    items(standardSubjects) { s ->
                        val isSelected = selectedSubjectCategory == s
                        Surface(
                            color = if (isSelected) Color(0xFF2563EB) else Color(0xFFF1F5F9),
                            shape = RoundedCornerShape(10.dp),
                            border = androidx.compose.foundation.BorderStroke(
                                1.dp, 
                                if (isSelected) Color(0xFF1D4ED8) else Color(0xFFCBD5E1)
                            ),
                            modifier = Modifier.clickable { selectedSubjectCategory = s }
                        ) {
                            Text(
                                text = s,
                                color = if (isSelected) Color.White else Color(0xFF1E293B),
                                fontSize = 12.sp,
                                fontWeight = if (isSelected) FontWeight.Black else FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)
                            )
                        }
                    }
                }

                // If "لغة أخرى" selected -> input name
                if (selectedSubjectCategory == "لغة أخرى") {
                    OutlinedTextField(
                        value = customLanguageName,
                        onValueChange = { customLanguageName = it },
                        label = { Text("اسم اللغة (مثل: فرنسي، كردي، تركماني، ألماني...)") },
                        placeholder = { Text("اكتب اسم اللغة...") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp)
                    )
                    Text(
                        text = "ℹ️ ستُعامل هذه اللغة معاملة سجل اللغات والعربي والإسلامية (شفهي + تحريري).",
                        fontSize = 10.5.sp,
                        color = Color(0xFF0D9488),
                        fontWeight = FontWeight.Bold
                    )
                }

                // If "أخرى" selected -> input name
                if (selectedSubjectCategory == "أخرى") {
                    OutlinedTextField(
                        value = customSubjectName,
                        onValueChange = { customSubjectName = it },
                        label = { Text("اسم المادة المخصصة (مثل: حاسوب، علوم عامة...)") },
                        placeholder = { Text("اكتب اسم المادة...") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp)
                    )
                }

                HorizontalDivider(color = Color(0xFFE2E8F0), thickness = 1.dp)

                // --- Part 2: Grade Level (الصف من الأول إلى السادس) ---
                Text("2. الصف الدراسي (من الأول إلى السادس):", fontSize = 12.sp, fontWeight = FontWeight.Black, color = Color(0xFF1E293B))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    gradesList.forEach { g ->
                        val isSelected = selectedGradeLevel == g
                        Surface(
                            color = if (isSelected) Color(0xFF0284C7) else Color(0xFFF1F5F9),
                            shape = RoundedCornerShape(8.dp),
                            border = androidx.compose.foundation.BorderStroke(
                                1.dp,
                                if (isSelected) Color(0xFF0369A1) else Color(0xFFCBD5E1)
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .clickable { selectedGradeLevel = g }
                        ) {
                            Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 7.dp)) {
                                Text(
                                    text = g,
                                    color = if (isSelected) Color.White else Color(0xFF1E293B),
                                    fontWeight = if (isSelected) FontWeight.Black else FontWeight.Bold,
                                    fontSize = 11.5.sp
                                )
                            }
                        }
                    }
                }

                HorizontalDivider(color = Color(0xFFE2E8F0), thickness = 1.dp)

                // --- Part 3: Type / Stage (النوع: ابتدائي، متوسط، علمي، أدبي، صناعة، تجارة، أخرى) ---
                Text("3. النوع / المرحلة / الفرع:", fontSize = 12.sp, fontWeight = FontWeight.Black, color = Color(0xFF1E293B))
                androidx.compose.foundation.lazy.LazyRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    contentPadding = PaddingValues(vertical = 2.dp)
                ) {
                    items(stagesList) { st ->
                        val isSelected = selectedStageType == st
                        Surface(
                            color = if (isSelected) Color(0xFF7C3AED) else Color(0xFFF1F5F9),
                            shape = RoundedCornerShape(8.dp),
                            border = androidx.compose.foundation.BorderStroke(
                                1.dp,
                                if (isSelected) Color(0xFF6D28D9) else Color(0xFFCBD5E1)
                            ),
                            modifier = Modifier.clickable { selectedStageType = st }
                        ) {
                            Text(
                                text = st,
                                color = if (isSelected) Color.White else Color(0xFF1E293B),
                                fontSize = 11.5.sp,
                                fontWeight = if (isSelected) FontWeight.Black else FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                            )
                        }
                    }
                }

                if (selectedStageType == "أخرى") {
                    OutlinedTextField(
                        value = customStageType,
                        onValueChange = { customStageType = it },
                        label = { Text("اكتب نوع المرحلة أو الفرع (مثل: مهني، زراعي، تطبيقي...)") },
                        placeholder = { Text("مثال: مهني") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp)
                    )
                }

                HorizontalDivider(color = Color(0xFFE2E8F0), thickness = 1.dp)

                // --- Part 4: Section (الشعبة: أ، ب، ج، ح، خ، أخرى) ---
                Text("4. الشعبة (أ، ب، ج، ح، خ، أخرى):", fontSize = 12.sp, fontWeight = FontWeight.Black, color = Color(0xFF1E293B))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    sectionsList.forEach { sec ->
                        val isSelected = selectedSection == sec
                        Surface(
                            color = if (isSelected) Color(0xFF16A34A) else Color(0xFFF1F5F9),
                            shape = RoundedCornerShape(8.dp),
                            border = androidx.compose.foundation.BorderStroke(
                                1.dp,
                                if (isSelected) Color(0xFF15803D) else Color(0xFFCBD5E1)
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .clickable { selectedSection = sec }
                        ) {
                            Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 7.dp)) {
                                Text(
                                    text = sec,
                                    color = if (isSelected) Color.White else Color(0xFF1E293B),
                                    fontWeight = if (isSelected) FontWeight.Black else FontWeight.Bold,
                                    fontSize = 12.sp
                                )
                            }
                        }
                    }
                }

                if (selectedSection == "أخرى") {
                    OutlinedTextField(
                        value = customSection,
                        onValueChange = { customSection = it },
                        label = { Text("رمز أو اسم الشعبة المخصصة (مثل: د، هـ، 1...)") },
                        placeholder = { Text("مثال: د") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp)
                    )
                }

                // Preview Box for Final Standardized String
                Surface(
                    color = Color(0xFFFEF3C7),
                    shape = RoundedCornerShape(10.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFFDE68A)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(8.dp)) {
                        Text(
                            text = "📌 معاينة السجل الموحد:",
                            color = Color(0xFF92400E),
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "الصف: ${getUnifiedGradeName()} | الشعبة: (${getUnifiedSectionName()}) | المادة: ${getUnifiedSubjectName()}",
                            color = Color(0xFF78350F),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Black
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { 
                    val finalGrade = getUnifiedGradeName()
                    val finalSection = getUnifiedSectionName()
                    val finalSubject = getUnifiedSubjectName()
                    if (finalSubject.isNotBlank()) {
                        onConfirm(finalGrade, finalSection, finalSubject)
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
                shape = RoundedCornerShape(12.dp)
            ) {
                Icon(Icons.Default.CloudDownload, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text("تأكيد وتنزيل/إضافة الشعبة ✓", fontWeight = FontWeight.Black)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("إلغاء") }
        }
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DropdownSelector(label: String, options: List<String>, selected: String, onSelect: (String) -> Unit, modifier: Modifier = Modifier) {
    var expanded by remember { mutableStateOf(false) }
    ExposedDropdownMenuBox(
        expanded = expanded,
        onExpandedChange = { expanded = !expanded },
        modifier = modifier
    ) {
        OutlinedTextField(
            value = selected,
            onValueChange = {},
            readOnly = true,
            label = { Text(label) },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
            modifier = Modifier
                .menuAnchor()
                .fillMaxWidth(),
            shape = RoundedCornerShape(12.dp)
        )
        ExposedDropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false }
        ) {
            options.forEach { option ->
                DropdownMenuItem(
                    text = { Text(option) },
                    onClick = {
                        onSelect(option)
                        expanded = false
                    }
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SetupClassSubjectDialog(
    pkg: ClassPackage,
    syncRepository: com.school.system.data.SyncRepository,
    onDismiss: () -> Unit,
    onConfirm: (subject: String, teacherName: String) -> Unit
) {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE) }
    var teacherName by remember { mutableStateOf(prefs.getString("teacher_name", "") ?: "") }
    var subject by remember { mutableStateOf(if (pkg.subject == "المادة" || pkg.subject == "عام" || pkg.subject == "درس مقرر") "" else pkg.subject) }

    val standardized = remember(subject) {
        syncRepository.standardizeSubjectName(subject)
    }
    val isApproved = remember(subject) {
        syncRepository.isApprovedStandardSubject(standardized)
    }

    val quickSubjects = listOf(
        "التربية الإسلامية", "اللغة العربية", "اللغة الإنكليزية", "الرياضيات",
        "العلوم", "الفيزياء", "الكيمياء", "الأحياء", "الاجتماعيات",
        "الحاسوب", "النشاط البدني", "التربية الفنية", "التربية الأخلاقية",
        "التاريخ", "الجغرافيا", "الاقتصاد", "الفلسفة وعلم النفس", "اللغة الفرنسية"
    )

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text(
                    text = "إعداد المادة والمعلم 📝",
                    fontWeight = FontWeight.Black,
                    fontSize = 17.sp,
                    color = Color(0xFF1E3A8A)
                )
                Text(
                    text = "الشعبة: ${pkg.grade} - شعبة (${pkg.section})",
                    fontSize = 12.sp,
                    color = Color.Gray,
                    fontWeight = FontWeight.Bold
                )
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(
                    value = teacherName,
                    onValueChange = { 
                        teacherName = it
                        prefs.edit().putString("teacher_name", it).apply()
                    },
                    label = { Text("اسم الأستاذ") },
                    placeholder = { Text("اكتب اسمك الكامل") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                )

                OutlinedTextField(
                    value = subject,
                    onValueChange = { subject = it },
                    label = { Text("المادة التي تدرّسها لهذه الشعبة") },
                    placeholder = { Text("اكتب اسم المادة المقررة أو مادة جديدة") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                )

                // Live Indicator Badge
                if (subject.isNotBlank()) {
                    if (isApproved) {
                        Surface(
                            color = Color(0xFFF0FDF4),
                            shape = RoundedCornerShape(10.dp),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFBBF7D0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Default.CheckCircle, contentDescription = null, tint = Color(0xFF16A34A), modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Column {
                                    Text(
                                        text = "مادة منهجية موحدة (يُضبط الإملاء تلقائياً)",
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 11.sp,
                                        color = Color(0xFF15803D)
                                    )
                                    Text(
                                        text = standardized,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 13.sp,
                                        color = Color(0xFF166534)
                                    )
                                }
                            }
                        }
                    } else {
                        Surface(
                            color = Color(0xFFFAF5FF),
                            shape = RoundedCornerShape(10.dp),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE9D5FF)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = Color(0xFF9333EA), modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Column {
                                    Text(
                                        text = "مادة دراسية جديدة / مخصصة (مسموح بها خارج المعتمد)",
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 11.sp,
                                        color = Color(0xFF7E22CE)
                                    )
                                    Text(
                                        text = standardized,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 13.sp,
                                        color = Color(0xFF581C87)
                                    )
                                }
                            }
                        }
                    }
                }

                Text(
                    text = "اختيار سريع للمادة (انقر للاختيار):",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF1E293B)
                )

                androidx.compose.foundation.lazy.LazyRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    contentPadding = PaddingValues(horizontal = 2.dp, vertical = 4.dp)
                ) {
                    items(quickSubjects) { s ->
                        val isSelected = standardized == s
                        Surface(
                            color = if (isSelected) Color(0xFF2563EB) else Color(0xFFF1F5F9),
                            shape = RoundedCornerShape(10.dp),
                            border = androidx.compose.foundation.BorderStroke(
                                1.dp, 
                                if (isSelected) Color(0xFF1D4ED8) else Color(0xFFCBD5E1)
                            ),
                            modifier = Modifier.clickable { subject = s }
                        ) {
                            Text(
                                text = s,
                                color = if (isSelected) Color.White else Color(0xFF1E293B),
                                fontSize = 12.sp,
                                fontWeight = if (isSelected) FontWeight.Black else FontWeight.Medium,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                            )
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (standardized.isNotBlank()) {
                        onConfirm(standardized, teacherName.trim())
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("تأكيد وفتح السجل ✓", fontWeight = FontWeight.Black)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("إلغاء")
            }
        }
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EditClassSubjectDialog(
    pkg: ClassPackage,
    syncRepository: com.school.system.data.SyncRepository,
    onDismiss: () -> Unit,
    onConfirm: (grade: String, section: String, subject: String) -> Unit
) {
    var grade by remember { mutableStateOf(pkg.grade) }
    var section by remember { mutableStateOf(pkg.section) }
    var subject by remember { mutableStateOf(pkg.subject) }

    val standardized = remember(subject) {
        syncRepository.standardizeSubjectName(subject)
    }
    val isApproved = remember(subject) {
        syncRepository.isApprovedStandardSubject(standardized)
    }

    val quickSubjects = listOf(
        "التربية الإسلامية", "اللغة العربية", "اللغة الإنكليزية", "الرياضيات",
        "العلوم", "الفيزياء", "الكيمياء", "الأحياء", "الاجتماعيات",
        "الحاسوب", "النشاط البدني", "التربية الفنية", "التربية الأخلاقية",
        "التاريخ", "الجغرافيا", "الاقتصاد", "الفلسفة وعلم النفس", "اللغة الفرنسية"
    )

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(
                    color = Color(0xFFEFF6FF),
                    shape = CircleShape,
                    modifier = Modifier.size(36.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(Icons.Default.Edit, contentDescription = null, tint = Color(0xFF2563EB), modifier = Modifier.size(20.dp))
                    }
                }
                Spacer(Modifier.width(10.dp))
                Column {
                    Text("تعديل بيانات السجل والمادة ✎", fontWeight = FontWeight.Black, fontSize = 16.sp, color = Color(0xFF1E3A8A))
                    Text("الشعبة الحالية: ${pkg.grade} (${pkg.section})", fontSize = 11.sp, color = Color.Gray)
                }
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // 1. Grade & Section
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = grade,
                        onValueChange = { grade = it },
                        label = { Text("الصف الدراسي") },
                        singleLine = true,
                        modifier = Modifier.weight(1.3f),
                        shape = RoundedCornerShape(10.dp)
                    )
                    OutlinedTextField(
                        value = section,
                        onValueChange = { section = it },
                        label = { Text("الشعبة") },
                        singleLine = true,
                        modifier = Modifier.weight(0.7f),
                        shape = RoundedCornerShape(10.dp)
                    )
                }

                // 2. Subject Name Input
                OutlinedTextField(
                    value = subject,
                    onValueChange = { subject = it },
                    label = { Text("المادة التي يدرّسها") },
                    placeholder = { Text("اكتب اسم المادة المقررة أو مادة جديدة") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp)
                )

                // 3. Live Standardization Indicator Badge
                if (subject.isNotBlank()) {
                    if (isApproved) {
                        Surface(
                            color = Color(0xFFF0FDF4),
                            shape = RoundedCornerShape(10.dp),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFBBF7D0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Default.CheckCircle, contentDescription = null, tint = Color(0xFF16A34A), modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Column {
                                    Text(
                                        text = "مادة منهجية موحدة (تم ضبط الإملاء تلقائياً)",
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 11.sp,
                                        color = Color(0xFF15803D)
                                    )
                                    Text(
                                        text = standardized,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 13.sp,
                                        color = Color(0xFF166534)
                                    )
                                }
                            }
                        }
                    } else {
                        Surface(
                            color = Color(0xFFFAF5FF),
                            shape = RoundedCornerShape(10.dp),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE9D5FF)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = Color(0xFF9333EA), modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Column {
                                    Text(
                                        text = "مادة دراسية جديدة / مخصصة (مسموح بها خارج المعتمد)",
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 11.sp,
                                        color = Color(0xFF7E22CE)
                                    )
                                    Text(
                                        text = standardized,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 13.sp,
                                        color = Color(0xFF581C87)
                                    )
                                }
                            }
                        }
                    }
                }

                // 4. Quick Selection Chips
                Text(
                    text = "اختيار سريع من المواد المعتمدة:",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF475569)
                )
                androidx.compose.foundation.lazy.LazyRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    items(quickSubjects) { s ->
                        val isSelected = standardized == s
                        Surface(
                            color = if (isSelected) Color(0xFF2563EB) else Color(0xFFF1F5F9),
                            shape = RoundedCornerShape(8.dp),
                            border = androidx.compose.foundation.BorderStroke(
                                1.dp,
                                if (isSelected) Color(0xFF1D4ED8) else Color(0xFFCBD5E1)
                            ),
                            modifier = Modifier.clickable { subject = s }
                        ) {
                            Text(
                                text = s,
                                color = if (isSelected) Color.White else Color(0xFF1E293B),
                                fontSize = 11.sp,
                                fontWeight = if (isSelected) FontWeight.Black else FontWeight.Medium,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                            )
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (grade.isNotBlank() && section.isNotBlank() && standardized.isNotBlank()) {
                        onConfirm(grade.trim(), section.trim(), standardized)
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
                shape = RoundedCornerShape(10.dp)
            ) {
                Text("حفظ التعديلات ✓", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("إلغاء") }
        }
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SelectTeacherClassesDialog(
    viewModel: DashboardViewModel,
    schoolName: String,
    currentTeacherName: String,
    onDismiss: () -> Unit,
    onOpenManual: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var isLoading by remember { mutableStateOf(true) }
    var isDownloading by remember { mutableStateOf(false) }
    var searchQuery by remember { mutableStateOf("") }
    val availableClasses = remember { mutableStateListOf<SchoolClassSubjectItem>() }
    val selectedItems = remember { mutableStateMapOf<String, Boolean>() }
    val currentLocalPackages = remember { viewModel.packages.value }

    LaunchedEffect(Unit) {
        isLoading = true
        try {
            val classes = viewModel.getAvailableSchoolClasses()
            availableClasses.clear()
            availableClasses.addAll(classes)

            // 1. Pre-select classes that already exist locally on device
            currentLocalPackages.forEach { localPkg ->
                classes.find { item ->
                    viewModel.syncRepository.isGradeMatch(item.grade, localPkg.grade) &&
                    viewModel.syncRepository.standardizeSectionName(item.section) == viewModel.syncRepository.standardizeSectionName(localPkg.section) &&
                    viewModel.syncRepository.standardizeSubjectName(item.subject) == viewModel.syncRepository.standardizeSubjectName(localPkg.subject)
                }?.let { matched ->
                    selectedItems["${matched.grade}-${matched.section}-${matched.subject}"] = true
                }
            }

            // 2. Auto-select classes assigned to this teacher if name matches
            val normCurrentTeacher = viewModel.syncRepository.normalizeArabic(currentTeacherName.replace("^(أ\\.|أستاذ\\s*)\\s*".toRegex(), "").trim())
            classes.forEach { item ->
                val key = "${item.grade}-${item.section}-${item.subject}"
                val normItemTeacher = viewModel.syncRepository.normalizeArabic((item.teacherName ?: "").replace("^(أ\\.|أستاذ\\s*)\\s*".toRegex(), "").trim())
                if (normCurrentTeacher.isNotBlank() && normItemTeacher.isNotBlank() && 
                    (normCurrentTeacher == normItemTeacher || 
                     (normCurrentTeacher.length >= 3 && normItemTeacher.contains(normCurrentTeacher)) ||
                     (normItemTeacher.length >= 3 && normCurrentTeacher.contains(normItemTeacher)))) {
                    selectedItems[key] = true
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
        } finally {
            isLoading = false
        }
    }

    val filteredClasses = availableClasses.filter { item ->
        if (searchQuery.isBlank()) true
        else {
            val q = searchQuery.trim().lowercase()
            item.grade.lowercase().contains(q) ||
            item.section.lowercase().contains(q) ||
            item.subject.lowercase().contains(q) ||
            (item.teacherName ?: "").lowercase().contains(q)
        }
    }

    val selectedCount = selectedItems.values.count { it }

    AlertDialog(
        onDismissRequest = { if (!isDownloading) onDismiss() },
        title = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    Icons.Default.CloudDownload,
                    contentDescription = null,
                    tint = Color(0xFF2563EB),
                    modifier = Modifier.size(24.dp)
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    "اختيار وتنزيل شعب ومواد الأستاذ 👨‍🏫",
                    fontWeight = FontWeight.Black,
                    fontSize = 16.sp,
                    color = Color(0xFF0F172A)
                )
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Surface(
                    color = Color(0xFFEFF6FF),
                    shape = RoundedCornerShape(10.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFBFDBFE)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = "المدرسة: $schoolName\nحدد الشعب والمواد التي ترغب في إضافتها وتنزيلها إلى هاتفك (لن يتم مسح أي شعب حالية مسجلة لديك):",
                        fontSize = 11.5.sp,
                        color = Color(0xFF1E40AF),
                        lineHeight = 16.sp,
                        modifier = Modifier.padding(10.dp)
                    )
                }

                // Quick Action Buttons
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    if (currentTeacherName.isNotBlank()) {
                        OutlinedButton(
                            onClick = {
                                val normCurrent = viewModel.syncRepository.normalizeArabic(currentTeacherName.replace("^(أ\\.|أستاذ\\s*)\\s*".toRegex(), "").trim())
                                availableClasses.forEach { item ->
                                    val key = "${item.grade}-${item.section}-${item.subject}"
                                    val normT = viewModel.syncRepository.normalizeArabic((item.teacherName ?: "").replace("^(أ\\.|أستاذ\\s*)\\s*".toRegex(), "").trim())
                                    val isMatch = normCurrent.isNotBlank() && normT.isNotBlank() && 
                                        (normCurrent == normT || (normCurrent.length >= 3 && normT.contains(normCurrent)))
                                    selectedItems[key] = isMatch
                                }
                            },
                            modifier = Modifier.weight(1.2f).height(36.dp),
                            shape = RoundedCornerShape(8.dp),
                            contentPadding = PaddingValues(horizontal = 4.dp)
                        ) {
                            Text("موادي فقط 👨‍🏫", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }

                    OutlinedButton(
                        onClick = {
                            filteredClasses.forEach { item ->
                                selectedItems["${item.grade}-${item.section}-${item.subject}"] = true
                            }
                        },
                        modifier = Modifier.weight(1f).height(36.dp),
                        shape = RoundedCornerShape(8.dp),
                        contentPadding = PaddingValues(horizontal = 4.dp)
                    ) {
                        Text("تحديد الكل", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }

                    OutlinedButton(
                        onClick = { selectedItems.clear() },
                        modifier = Modifier.weight(1f).height(36.dp),
                        shape = RoundedCornerShape(8.dp),
                        contentPadding = PaddingValues(horizontal = 4.dp)
                    ) {
                        Text("إلغاء الكل", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }

                // Search field if list is large
                if (availableClasses.size > 5) {
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        placeholder = { Text("بحث بالصف، الشعبة، أو المادة...", fontSize = 11.sp) },
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                        singleLine = true,
                        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        shape = RoundedCornerShape(10.dp)
                    )
                }

                // Main List
                if (isLoading) {
                    Box(
                        modifier = Modifier.fillMaxWidth().height(160.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            CircularProgressIndicator(modifier = Modifier.size(32.dp), color = Color(0xFF2563EB))
                            Text("جاري استيراد جدول الشعب من السحابة...", fontSize = 12.sp, color = Color(0xFF64748B))
                        }
                    }
                } else if (availableClasses.isEmpty()) {
                    Surface(
                        color = Color(0xFFFFFBEB),
                        shape = RoundedCornerShape(10.dp),
                        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFFDE68A)),
                        modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp)
                    ) {
                        Column(modifier = Modifier.padding(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(
                                "لم يتم العثور على حصص مجدولة للمدرسة في السحابة حالياً.",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFFB45309),
                                textAlign = androidx.compose.ui.text.style.TextAlign.Center
                            )
                            Spacer(Modifier.height(6.dp))
                            Text(
                                "يمكنك استخدام زر (إنشاء يدوي ➕) أدناه لإضافة صفك ومادتك مباشرة.",
                                fontSize = 11.sp,
                                color = Color(0xFF92400E),
                                textAlign = androidx.compose.ui.text.style.TextAlign.Center
                            )
                        }
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = 280.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        items(filteredClasses) { item ->
                            val key = "${item.grade}-${item.section}-${item.subject}"
                            val isChecked = selectedItems[key] == true

                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (isChecked) Color(0xFFF0FDF4) else Color(0xFFF8FAFC),
                                border = androidx.compose.foundation.BorderStroke(
                                    1.dp,
                                    if (isChecked) Color(0xFF86EFAC) else Color(0xFFE2E8F0)
                                ),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { selectedItems[key] = !isChecked }
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Checkbox(
                                        checked = isChecked,
                                        onCheckedChange = { selectedItems[key] = it },
                                        colors = CheckboxDefaults.colors(checkedColor = Color(0xFF16A34A))
                                    )
                                    Spacer(Modifier.width(6.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Surface(
                                                color = Color(0xFF2563EB).copy(alpha = 0.12f),
                                                shape = RoundedCornerShape(4.dp)
                                            ) {
                                                Text(
                                                    "${item.grade} (${item.section})",
                                                    fontSize = 11.5.sp,
                                                    fontWeight = FontWeight.Black,
                                                    color = Color(0xFF1D4ED8),
                                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                                )
                                            }
                                            Text(
                                                item.subject,
                                                fontSize = 12.5.sp,
                                                fontWeight = FontWeight.Black,
                                                color = Color(0xFF0F172A)
                                            )
                                        }
                                        if (!item.teacherName.isNullOrBlank() && !item.teacherName.startsWith("tch_")) {
                                            Text(
                                                "الأستاذ: ${item.teacherName}",
                                                fontSize = 10.5.sp,
                                                color = Color(0xFF64748B),
                                                fontWeight = FontWeight.Medium
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val toDownload = availableClasses.filter { selectedItems["${it.grade}-${it.section}-${it.subject}"] == true }
                    if (toDownload.isEmpty()) {
                        Toast.makeText(context, "يرجى تحديد شعبة واحدة على الأقل للتنزيل", Toast.LENGTH_SHORT).show()
                        return@Button
                    }
                    scope.launch {
                        isDownloading = true
                        val ok = viewModel.downloadSelectedClasses(toDownload)
                        isDownloading = false
                        if (ok) {
                            Toast.makeText(context, "تم تنزيل وإضافة ${toDownload.size} شعبة بنجاح دون التأثير على الشعب الحالية ✓", Toast.LENGTH_LONG).show()
                            onDismiss()
                        } else {
                            Toast.makeText(context, "فشل تنزيل الشعب، يرجى التأكد من اتصال الإنترنت والمحاولة مجدداً.", Toast.LENGTH_LONG).show()
                        }
                    }
                },
                enabled = selectedCount > 0 && !isDownloading,
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
                shape = RoundedCornerShape(10.dp)
            ) {
                if (isDownloading) {
                    CircularProgressIndicator(modifier = Modifier.size(16.dp), color = Color.White, strokeWidth = 2.dp)
                    Spacer(Modifier.width(6.dp))
                    Text("جاري التنزيل...", fontSize = 12.sp)
                } else {
                    Icon(Icons.Default.CloudDownload, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(
                        if (selectedCount > 0) "إضافة وتنزيل الشعب المحددة 📥 ($selectedCount)" else "اختر الشعب للتنزيل",
                        fontWeight = FontWeight.Black,
                        fontSize = 12.sp
                    )
                }
            }
        },
        dismissButton = {
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                TextButton(onClick = onOpenManual, enabled = !isDownloading) {
                    Text("إنشاء يدوي ➕", fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = Color(0xFF0284C7))
                }
                TextButton(onClick = onDismiss, enabled = !isDownloading) {
                    Text("إلغاء", fontSize = 11.5.sp)
                }
            }
        }
    )
}

@Composable
fun TeacherDirectivesCard(
    directives: List<com.school.system.data.SupabaseDirectiveDto>,
    onDismiss: () -> Unit = {},
    onOpenArchive: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val currentTheme = com.school.system.ui.theme.LocalAppTheme.current
    var expanded by remember { mutableStateOf(false) }
    val latest = directives.firstOrNull() ?: return

    // تسجيل ظهور الرسالة وحساب عدد المرات (بحد أقصى 3 مرات تلقائياً)
    LaunchedEffect(latest.id) {
        com.school.system.data.DirectiveDisplayManager.incrementViewCount(context, latest.id)
    }

    val displayCount = remember(latest.id) {
        com.school.system.data.DirectiveDisplayManager.getViewCount(context, latest.id)
    }

    val cardBg = if (currentTheme.isDark) Color(0xFF2D2305) else Color(0xFFFFFBEB)
    val cardBorder = if (currentTheme.isDark) Color(0xFF78350F) else Color(0xFFFDE68A)
    val textTitle = if (currentTheme.isDark) Color(0xFFFDE047) else Color(0xFF92400E)
    val textContent = if (currentTheme.isDark) Color(0xFFFEF08A) else Color(0xFF451A03)
    val badgeBg = if (currentTheme.isDark) Color(0xFF423207) else Color(0xFFFEF3C7)

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 2.dp)
            .clickable { expanded = !expanded },
        shape = RoundedCornerShape(14.dp),
        color = cardBg,
        border = BorderStroke(1.2.dp, cardBorder),
        shadowElevation = 4.dp
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("📢", fontSize = 16.sp)
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = if (directives.size == 1) "توجيه إداري عاجل" else "توجيهات الإدارة (${directives.size})",
                        fontWeight = FontWeight.Black,
                        fontSize = 13.sp,
                        color = textTitle,
                        maxLines = 1,
                        overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis
                    )
                    Spacer(Modifier.width(6.dp))
                    Surface(
                        color = badgeBg,
                        shape = RoundedCornerShape(6.dp)
                    ) {
                        Text(
                            text = "ظهور $displayCount/3",
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Bold,
                            color = textTitle.copy(alpha = 0.9f),
                            modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp),
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Surface(
                        color = badgeBg,
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier.clickable { expanded = !expanded }
                    ) {
                        Text(
                            text = if (expanded) "طي ▲" else "عرض ▼",
                            fontSize = 11.sp,
                            color = textTitle,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                    Spacer(Modifier.width(4.dp))
                    IconButton(
                        onClick = {
                            com.school.system.data.DirectiveDisplayManager.setDismissed(context, latest.id, true)
                            onDismiss()
                        },
                        modifier = Modifier.size(26.dp)
                    ) {
                        Icon(
                            Icons.Default.Close,
                            contentDescription = "إخفاء التوجيه",
                            tint = textTitle,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }
            }

            Spacer(Modifier.height(4.dp))
            Text(
                text = latest.title,
                fontWeight = FontWeight.Bold,
                fontSize = 12.5.sp,
                color = textTitle
            )
            Text(
                text = latest.content,
                fontSize = 11.5.sp,
                color = textContent,
                maxLines = if (expanded) Int.MAX_VALUE else 2,
                overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis
            )

            if (directives.size > 1 && expanded) {
                Spacer(Modifier.height(8.dp))
                HorizontalDivider(color = cardBorder, thickness = 1.dp)
                Spacer(Modifier.height(6.dp))
                directives.drop(1).forEach { dir ->
                    Column(modifier = Modifier.padding(vertical = 4.dp)) {
                        Text(dir.title, fontWeight = FontWeight.SemiBold, fontSize = 12.sp, color = textTitle)
                        Text(dir.content, fontSize = 11.sp, color = textContent)
                    }
                    HorizontalDivider(color = badgeBg, thickness = 0.5.dp)
                }
            }
        }
    }
}

@Composable
fun DirectivesArchiveDialog(
    directives: List<com.school.system.data.SupabaseDirectiveDto>,
    onDismiss: () -> Unit,
    onDismissAll: () -> Unit = {}
) {
    val context = LocalContext.current
    val clipboardManager = androidx.compose.ui.platform.LocalClipboardManager.current
    var searchQuery by remember { mutableStateOf("") }

    val filteredDirectives = remember(directives, searchQuery) {
        if (searchQuery.isBlank()) directives
        else directives.filter { it.title.contains(searchQuery, true) || it.content.contains(searchQuery, true) }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            Button(
                onClick = onDismiss,
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
                shape = RoundedCornerShape(10.dp)
            ) {
                Text("إغلاق الأرشيف", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            if (directives.isNotEmpty()) {
                TextButton(
                    onClick = {
                        com.school.system.data.DirectiveDisplayManager.dismissAll(context, directives.map { it.id })
                        onDismissAll()
                        Toast.makeText(context, "تم تعليم جميع الرسائل كمقروءة ومؤرشفة ✓", Toast.LENGTH_SHORT).show()
                    }
                ) {
                    Text("أرشفة الكل كمقروء ✓", color = Color(0xFF64748B), fontWeight = FontWeight.Bold)
                }
            }
        },
        title = {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Surface(
                        color = Color(0xFFFEF3C7),
                        shape = CircleShape,
                        modifier = Modifier.size(36.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text("📬", fontSize = 18.sp)
                        }
                    }
                    Spacer(Modifier.width(8.dp))
                    Column {
                        Text(
                            text = "أرشيف توجيهات ورسائل الإدارة",
                            fontWeight = FontWeight.Black,
                            fontSize = 15.sp,
                            color = Color(0xFF1E293B)
                        )
                        Text(
                            text = "${directives.size} رسالة وتعميم رسمي",
                            fontSize = 11.sp,
                            color = Color(0xFF64748B)
                        )
                    }
                }
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 440.dp)
            ) {
                if (directives.size > 3) {
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 8.dp),
                        placeholder = { Text("بحث في الرسائل والتعاميم...", fontSize = 11.5.sp) },
                        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(18.dp)) },
                        singleLine = true,
                        shape = RoundedCornerShape(10.dp)
                    )
                }

                if (filteredDirectives.isEmpty()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 32.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("📭", fontSize = 36.sp)
                            Spacer(Modifier.height(8.dp))
                            Text(
                                if (searchQuery.isNotEmpty()) "لا توجد نتائج مطابقة للبحث" else "لا توجد رسائل أو توجيهات إدارية مؤرشفة",
                                fontSize = 13.sp,
                                color = Color(0xFF64748B),
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                } else {
                    LazyColumn(
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        items(filteredDirectives) { dir ->
                            val viewCount = com.school.system.data.DirectiveDisplayManager.getViewCount(context, dir.id)
                            val isDismissed = com.school.system.data.DirectiveDisplayManager.isDismissed(context, dir.id)
                            val isFresh = viewCount < 3 && !isDismissed

                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = if (isFresh) Color(0xFFFFFBEB) else Color(0xFFF8FAFC),
                                border = BorderStroke(1.dp, if (isFresh) Color(0xFFFDE68A) else Color(0xFFE2E8F0)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(10.dp)) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(
                                            text = dir.title,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 13.sp,
                                            color = if (isFresh) Color(0xFF92400E) else Color(0xFF1E293B),
                                            modifier = Modifier.weight(1f)
                                        )
                                        Spacer(Modifier.width(6.dp))
                                        Surface(
                                            color = if (isFresh) Color(0xFFF59E0B) else Color(0xFFE2E8F0),
                                            shape = RoundedCornerShape(6.dp)
                                        ) {
                                            Text(
                                                text = if (isFresh) "جديد ✨" else "مقروء ✓",
                                                fontSize = 9.5.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = if (isFresh) Color.White else Color(0xFF475569),
                                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                            )
                                        }
                                    }
                                    Spacer(Modifier.height(4.dp))
                                    Text(
                                        text = dir.content,
                                        fontSize = 11.5.sp,
                                        color = if (isFresh) Color(0xFF451A03) else Color(0xFF334155),
                                        lineHeight = 16.sp
                                    )
                                    Spacer(Modifier.height(6.dp))
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(
                                            text = if (dir.target_role == "student") "موجه للطلبة وأولياء الأمور" else "موجه للكادر التدريسي",
                                            fontSize = 10.sp,
                                            color = Color(0xFF94A3B8)
                                        )
                                        IconButton(
                                            onClick = {
                                                clipboardManager.setText(androidx.compose.ui.text.AnnotatedString("${dir.title}\n${dir.content}"))
                                                Toast.makeText(context, "تم نسخ نص التوجيه ✓", Toast.LENGTH_SHORT).show()
                                            },
                                            modifier = Modifier.size(24.dp)
                                        ) {
                                            Icon(
                                                Icons.Default.ContentCopy,
                                                contentDescription = "نسخ",
                                                tint = Color(0xFF64748B),
                                                modifier = Modifier.size(14.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    )
}

@Composable
fun SupervisorHubCard(
    schoolName: String,
    onOpenDirectives: () -> Unit,
    onSyncAllClasses: () -> Unit,
    onClearAllClasses: () -> Unit,
    onOpenPairingQr: () -> Unit,
    onOpenStudentManager: () -> Unit,
    onOpenScheduleEditor: () -> Unit,
    modifier: Modifier = Modifier
) {
    val currentTheme = com.school.system.ui.theme.LocalAppTheme.current
    var isMinimized by remember { mutableStateOf(true) }

    val cardBg = if (currentTheme.isDark) Color(0xFF2D2305) else Color(0xFFFFFBEB)
    val cardBorder = if (currentTheme.isDark) Color(0xFF92400E) else Color(0xFFF59E0B)
    val textTitle = if (currentTheme.isDark) Color(0xFFFDE047) else Color(0xFF92400E)
    val badgeBg = if (currentTheme.isDark) Color(0xFF423207) else Color(0xFFFEF3C7)

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 2.dp),
        shape = RoundedCornerShape(12.dp),
        color = cardBg,
        border = BorderStroke(1.2.dp, cardBorder),
        shadowElevation = 4.dp
    ) {
        Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { isMinimized = !isMinimized }
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    Surface(
                        color = cardBorder.copy(alpha = 0.2f),
                        shape = CircleShape,
                        modifier = Modifier.size(28.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text("🛡️", fontSize = 14.sp)
                        }
                    }
                    Spacer(Modifier.width(8.dp))
                    Column {
                        Text(
                            text = "لوحة إدارة ومتابعة المدرسة 🛡️ (صلاحيات المدير)",
                            fontWeight = FontWeight.Black,
                            fontSize = 12.5.sp,
                            color = textTitle
                        )
                        if (!isMinimized && schoolName.isNotBlank()) {
                            Text(
                                text = "مدرسة: $schoolName",
                                fontSize = 10.5.sp,
                                color = textTitle.copy(alpha = 0.85f),
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Surface(
                        color = badgeBg,
                        shape = RoundedCornerShape(6.dp)
                    ) {
                        Text(
                            text = if (isMinimized) "توسيع 🔽" else "تصغير 🔼",
                            color = textTitle,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp)
                        )
                    }
                }
            }

            AnimatedVisibility(visible = !isMinimized) {
                Column {
                    Spacer(Modifier.height(8.dp))
                    // Row 0: إدارة أسماء الطلبة السحابية + تعديل الجدول السحابي (الإدارة)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = onOpenStudentManager,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669)),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 6.dp)
                        ) {
                            Icon(Icons.Default.ManageAccounts, contentDescription = null, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("إدارة الأسماء 👥✏️", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                        }

                        Button(
                            onClick = onOpenScheduleEditor,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0284C7)),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 6.dp)
                        ) {
                            Icon(Icons.Default.EditCalendar, contentDescription = null, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("تعديل الجدول 📅✏️", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                        }
                    }

                    Spacer(Modifier.height(6.dp))
                    // Row 1: مسح كل الشعب + رمز اقتران المدرسة
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = onClearAllClasses,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626)),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 6.dp)
                        ) {
                            Icon(Icons.Default.DeleteSweep, contentDescription = null, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("مسح كل الشعب 🗑️", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                        }

                        Button(
                            onClick = onOpenPairingQr,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4F46E5)),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 6.dp)
                        ) {
                            Icon(Icons.Default.QrCode, contentDescription = null, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("اقتران الكادر 📱🔗", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                        }
                    }

                    Spacer(Modifier.height(6.dp))

                    // Row 2: بث التوجيهات + سحب كافة الشعب
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedButton(
                            onClick = onOpenDirectives,
                            border = BorderStroke(1.2.dp, Color(0xFFD97706)),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF92400E)),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 6.dp)
                        ) {
                            Icon(Icons.Default.Notifications, contentDescription = null, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("بث توجيهات 📢", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                        }

                        OutlinedButton(
                            onClick = onSyncAllClasses,
                            border = BorderStroke(1.2.dp, Color(0xFF64748B)),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF334155)),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 6.dp)
                        ) {
                            Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("سحب الشعب 🏫", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun SchoolPairingQrDialog(
    data: com.school.system.data.SchoolPairingQrData?,
    isLoading: Boolean,
    onDismiss: () -> Unit,
    onGenerateNewCode: () -> Unit
) {
    val context = LocalContext.current
    val clipboardManager = LocalClipboardManager.current

    AlertDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            Button(
                onClick = onDismiss,
                shape = RoundedCornerShape(10.dp)
            ) {
                Text("إغلاق", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            OutlinedButton(
                onClick = onGenerateNewCode,
                shape = RoundedCornerShape(10.dp)
            ) {
                Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(4.dp))
                Text("توليد كود جديد 🔄", fontSize = 11.5.sp)
            }
        },
        title = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(
                    color = Color(0xFF4F46E5).copy(alpha = 0.15f),
                    shape = CircleShape,
                    modifier = Modifier.size(36.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            Icons.Default.QrCode,
                            contentDescription = null,
                            tint = Color(0xFF4F46E5),
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }
                Spacer(Modifier.width(10.dp))
                Column {
                    Text(
                        text = "اقتران المدرسة والكادر 📱🔗",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Black
                    )
                    Text(
                        text = "ربط هواتف الأساتذة والطلاب بالسحابة فورياً",
                        fontSize = 10.5.sp,
                        color = Color.Gray
                    )
                }
            }
        },
        text = {
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                if (isLoading) {
                    Spacer(Modifier.height(20.dp))
                    CircularProgressIndicator(color = Color(0xFF4F46E5), modifier = Modifier.size(36.dp))
                    Spacer(Modifier.height(14.dp))
                    Text("جاري تحضير رمز الاقتران السحابي...", fontSize = 12.sp, color = Color.Gray)
                    Spacer(Modifier.height(20.dp))
                } else if (data != null) {
                    // School Tag
                    Surface(
                        color = Color(0xFFEEF2FF),
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, Color(0xFFC7D2FE)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "مدرسة: ${data.schoolName}",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF3730A3)
                            )
                            Text(
                                text = "ID: ${data.schoolId}",
                                fontSize = 10.sp,
                                color = Color(0xFF6366F1)
                            )
                        }
                    }

                    Spacer(Modifier.height(14.dp))

                    // QR Code Image
                    val qrBmp = data.qrBitmap
                    if (qrBmp != null && !qrBmp.isRecycled) {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(2.dp, Color(0xFFE2E8F0)),
                            shadowElevation = 6.dp,
                            color = Color.White
                        ) {
                            Image(
                                bitmap = qrBmp.asImageBitmap(),
                                contentDescription = "باركود اقتران المدرسة",
                                modifier = Modifier
                                    .size(190.dp)
                                    .padding(8.dp)
                            )
                        }
                    }

                    Spacer(Modifier.height(14.dp))

                    // 6-digit Code Box
                    Surface(
                        color = Color(0xFFF8FAFC),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.5.dp, Color(0xFFCBD5E1)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column {
                                Text("رمز الاقتران المباشر:", fontSize = 10.5.sp, color = Color.Gray)
                                Text(
                                    text = data.pairingCode,
                                    fontSize = 24.sp,
                                    fontWeight = FontWeight.Black,
                                    letterSpacing = 4.sp,
                                    color = Color(0xFF1E1B4B)
                                )
                            }

                            IconButton(
                                onClick = {
                                    clipboardManager.setText(AnnotatedString(data.pairingCode))
                                    Toast.makeText(context, "تم نسخ رمز الاقتران 📋", Toast.LENGTH_SHORT).show()
                                }
                            ) {
                                Icon(
                                    Icons.Default.ContentCopy,
                                    contentDescription = "نسخ الرمز",
                                    tint = Color(0xFF4F46E5)
                                )
                            }
                        }
                    }

                    Spacer(Modifier.height(8.dp))

                    Text(
                        text = "امسح هذا الرمز من كاميرا هاتف الأستاذ أو أدخل الرمز السداسي في شاشة الربط للاتصال المباشر بالمدرسة.",
                        fontSize = 10.5.sp,
                        color = Color.Gray,
                        textAlign = TextAlign.Center
                    )
                } else {
                    Text("تعذر جلب رمز الاقتران. يرجى التأكد من اتصال الإنترنت.", color = Color.Red, fontSize = 12.sp)
                }
            }
        }
    )
}

@Composable
fun SupervisorDirectivesDialog(
    directives: List<com.school.system.data.SupabaseDirectiveDto>,
    onDismiss: () -> Unit,
    onSendDirective: (title: String, content: String, targetRole: String) -> Unit,
    onDeleteDirective: (directiveId: String) -> Unit
) {
    val context = LocalContext.current
    var title by remember { mutableStateOf("") }
    var content by remember { mutableStateOf("") }
    var targetRole by remember { mutableStateOf("all") }
    var isSending by remember { mutableStateOf(false) }
    var attachedImageDataUrl by remember { mutableStateOf<String?>(null) }
    var attachedImageKb by remember { mutableStateOf(0) }
    val attachedBitmap = remember(attachedImageDataUrl) {
        val base64 = attachedImageDataUrl?.substringAfter("base64,", "")
        EmbeddedImageHelper.decodeBase64ToImageBitmap(base64)
    }
    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            val res = EmbeddedImageHelper.compressUriToDataUrl(context, uri)
            if (res != null) {
                attachedImageDataUrl = res.first
                attachedImageKb = res.second
            } else {
                Toast.makeText(context, "تعذر تجهيز الصورة المختارة", Toast.LENGTH_SHORT).show()
            }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        confirmButton = {},
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("إغلاق", fontWeight = FontWeight.Bold)
            }
        },
        title = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(
                    color = Color(0xFFF59E0B).copy(alpha = 0.2f),
                    shape = CircleShape,
                    modifier = Modifier.size(36.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text("📢", fontSize = 18.sp)
                    }
                }
                Spacer(Modifier.width(8.dp))
                Column {
                    Text("بث وإدارة التوجيهات والتعليمات", fontWeight = FontWeight.Black, fontSize = 15.sp)
                    Text("إرسال التوجيهات لكافة كادر المدرسة فورياً", fontSize = 11.sp, color = Color.Gray)
                }
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // Form card
                Surface(
                    color = Color(0xFFFFFBEB),
                    shape = RoundedCornerShape(12.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFFDE68A)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("إنشاء توجيه جديد ✍️", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color(0xFF92400E))

                        OutlinedTextField(
                            value = title,
                            onValueChange = { title = it },
                            label = { Text("عنوان التوجيه (مثال: موعد رصد الدرجات)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(8.dp)
                        )

                        OutlinedTextField(
                            value = content,
                            onValueChange = { content = it },
                            label = { Text("نص التوجيه والتعليمات التفصيلية") },
                            modifier = Modifier.fillMaxWidth(),
                            minLines = 3,
                            maxLines = 5,
                            shape = RoundedCornerShape(8.dp)
                        )

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("الفئة:", fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = Color(0xFF78350F))
                            Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                listOf(
                                    "students" to "الطلاب 🎓",
                                    "teacher" to "الأساتذة",
                                    "all" to "الجميع"
                                ).forEach { (roleKey, label) ->
                                    Surface(
                                        color = if (targetRole == roleKey) Color(0xFFD97706) else Color(0xFFFEF3C7),
                                        shape = RoundedCornerShape(8.dp),
                                        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFF59E0B)),
                                        modifier = Modifier.clickable { targetRole = roleKey }
                                    ) {
                                        Text(
                                            text = label,
                                            color = if (targetRole == roleKey) Color.White else Color(0xFF92400E),
                                            fontSize = 10.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp)
                                        )
                                    }
                                }
                            }
                        }

                        // إرفاق صورة (جدول / تحضير)
                        OutlinedButton(
                            onClick = { imagePicker.launch("image/*") },
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, Color(0xFF059669)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Image, contentDescription = null, tint = Color(0xFF047857), modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = if (attachedImageDataUrl != null) "تغيير الصورة المرفقة (${attachedImageKb} KB) 📷" else "إرفاق صورة جدول أو تحضير 📷",
                                color = Color(0xFF047857),
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                        }

                        if (attachedBitmap != null) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .border(1.dp, Color(0xFF10B981), RoundedCornerShape(10.dp))
                                    .background(Color.White)
                            ) {
                                Image(
                                    bitmap = attachedBitmap,
                                    contentDescription = "معاينة الصورة المرفقة",
                                    contentScale = ContentScale.FillWidth,
                                    modifier = Modifier.fillMaxWidth().heightIn(max = 160.dp)
                                )
                                Surface(
                                    color = Color(0xDDDC2626),
                                    shape = CircleShape,
                                    modifier = Modifier
                                        .align(Alignment.TopEnd)
                                        .padding(6.dp)
                                        .clickable { attachedImageDataUrl = null; attachedImageKb = 0 }
                                ) {
                                    Text("✕", color = Color.White, fontWeight = FontWeight.Black, fontSize = 11.sp, modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp))
                                }
                            }
                        }

                        Button(
                            onClick = {
                                isSending = true
                                val packedContent = EmbeddedImageHelper.packTextWithImage(content, attachedImageDataUrl)
                                onSendDirective(title, packedContent, targetRole)
                                title = ""
                                content = ""
                                attachedImageDataUrl = null
                                attachedImageKb = 0
                                isSending = false
                            },
                            enabled = !isSending && title.isNotBlank() && (content.isNotBlank() || attachedImageDataUrl != null),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFD97706)),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Send, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                if (isSending) "جاري البث..." else "بث التوجيه السحابي فوراً 🚀",
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.sp
                            )
                        }
                    }
                }

                // Directives List
                if (directives.isNotEmpty()) {
                    Text(
                        "التوجيهات النشطة حالياً بالمدرسة (${directives.size}) 📋",
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp,
                        color = Color(0xFF1E293B)
                    )

                    directives.forEach { dir ->
                        Surface(
                            color = Color(0xFFF8FAFC),
                            shape = RoundedCornerShape(10.dp),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = dir.title,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 12.sp,
                                        color = Color(0xFF0F172A)
                                    )
                                    Spacer(Modifier.height(2.dp))
                                    Text(
                                        text = dir.content,
                                        fontSize = 11.sp,
                                        color = Color(0xFF475569),
                                        maxLines = 3
                                    )
                                }
                                IconButton(
                                    onClick = { onDeleteDirective(dir.id) },
                                    modifier = Modifier.size(32.dp)
                                ) {
                                    Icon(
                                        Icons.Default.Delete,
                                        contentDescription = "حذف التوجيه",
                                        tint = Color(0xFFEF4444),
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    )
}

@Composable
fun TeacherPromotionCard() {
    val context = LocalContext.current
    val desktopDownloadUrl = "https://apps.microsoft.com/detail/9P0SWQHDT4H5"
    val prefs = remember { context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE) }
    var isDismissed by remember { mutableStateOf(prefs.getBoolean("teacher_promo_card_dismissed", false)) }
    if (isDismissed) return

    val dismissPromo = {
        isDismissed = true
        prefs.edit().putBoolean("teacher_promo_card_dismissed", true).apply()
    }

    Surface(
        color = Color(0xFFF0FDF4),
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, Color(0xFF86EFAC)),
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f)
                ) {
                    Surface(
                        color = Color(0xFF16A34A).copy(alpha = 0.15f),
                        shape = CircleShape,
                        modifier = Modifier.size(32.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(Icons.Default.Share, contentDescription = null, tint = Color(0xFF16A34A), modifier = Modifier.size(16.dp))
                        }
                    }
                    Spacer(Modifier.width(8.dp))
                    Text("📢 اقترح المنظومة لإدارة مدرستك", fontWeight = FontWeight.Black, fontSize = 13.sp, color = Color(0xFF14532D))
                }

                Surface(
                    onClick = dismissPromo,
                    shape = RoundedCornerShape(8.dp),
                    color = Color(0xFFFEE2E2),
                    border = BorderStroke(1.dp, Color(0xFFFCA5A5)),
                    modifier = Modifier.padding(start = 4.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            Icons.Default.Close,
                            contentDescription = "إغلاق الإعلان",
                            tint = Color(0xFFDC2626),
                            modifier = Modifier.size(13.dp)
                        )
                        Spacer(Modifier.width(3.dp))
                        Text(
                            "إغلاق الإعلان ✕",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFFDC2626)
                        )
                    }
                }
            }

            Spacer(Modifier.height(6.dp))
            Text(
                text = "هل أعجبك التطبيق؟ اقترح على مدير مدرستك تنزيل نظام (The Principal) للكمبيوتر من متجر مايكروسوفت لربط كادر المدرسة وتوليد الجداول سحابياً.",
                fontSize = 11.sp,
                color = Color(0xFF166534),
                lineHeight = 16.sp
            )

            Spacer(Modifier.height(10.dp))
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = {
                        try {
                            val sendIntent = android.content.Intent().apply {
                                action = android.content.Intent.ACTION_SEND
                                putExtra(
                                    android.content.Intent.EXTRA_TEXT,
                                    "حضرة مدير المدرسة المحترم،\nنقترح عليكم تجربة منظومة (The Principal) لإدارة الجداول وسجلات الدرجات.\nرابط التنزيل المباشر من متجر مايكروسوفت:\n$desktopDownloadUrl"
                                )
                                type = "text/plain"
                            }
                            val shareIntent = android.content.Intent.createChooser(sendIntent, "مشاركة رابط المنظومة")
                            shareIntent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
                            context.startActivity(shareIntent)
                        } catch (_: Exception) {}
                    },
                    modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = 44.dp),
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF16A34A)),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                ) {
                    Icon(Icons.Default.Share, null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("مشاركة رابط المنظومة عبر واتساب 📲", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }

                OutlinedButton(
                    onClick = {
                        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                        val clip = android.content.ClipData.newPlainText("رابط مايكروسوفت", desktopDownloadUrl)
                        clipboard.setPrimaryClip(clip)
                        Toast.makeText(context, "تم نسخ رابط برنامج الحاسوب بنجاح ✓", Toast.LENGTH_SHORT).show()
                    },
                    modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = 40.dp),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, Color(0xFF16A34A)),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                ) {
                    Text("نسخ رابط متجر مايكروسوفت 📋", fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = Color(0xFF16A34A))
                }
            }
        }
    }
}
