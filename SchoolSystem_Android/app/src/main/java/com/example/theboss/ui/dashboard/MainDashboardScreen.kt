package com.example.theboss.ui.dashboard

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.theboss.data.local.AppDao
import com.example.theboss.data.local.AssignmentEntity
import com.example.theboss.data.local.AttendanceEntity
import com.example.theboss.data.local.GradeEntity
import com.example.theboss.data.local.SubjectEntity
import com.example.theboss.data.repository.StudentRepository
import android.content.Context
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.theboss.data.remote.DirectiveDto
import com.example.theboss.data.remote.TodayAttendanceSnapshot
import com.example.theboss.data.remote.StudentReportCardRow
import com.example.theboss.ui.workspace.WorkspaceToolsScreen
import com.example.theboss.utils.NotificationHelper
import com.google.gson.Gson
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.*
import javax.inject.Inject

@HiltViewModel
class DashboardViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val dao: AppDao,
    private val repository: StudentRepository
) : ViewModel() {
    val subjects: StateFlow<List<SubjectEntity>> = dao.getAllSubjects()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val assignments: StateFlow<List<AssignmentEntity>> = dao.getAllAssignments()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val attendance: StateFlow<List<AttendanceEntity>> = dao.getAllAttendance()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val grades: StateFlow<List<GradeEntity>> = dao.getAllGrades()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val directives: StateFlow<List<DirectiveDto>> = repository.directives
    val syncedSchedule: StateFlow<String> = repository.syncedSchedule
    val todayAttendance: StateFlow<TodayAttendanceSnapshot> = repository.todayAttendance
    val reportCardRows: StateFlow<List<StudentReportCardRow>> = repository.reportCardRows
    val totalCumulativeAbsences: StateFlow<Int> = repository.totalCumulativeAbsences
    val requirePersonalCode: StateFlow<Boolean> = repository.requirePersonalCode
    val verifiedStudentCode: StateFlow<String?> = repository.verifiedStudentCode

    fun verifyPersonalCode(enteredCode: String, onDone: (Boolean, String) -> Unit) {
        viewModelScope.launch {
            val res = repository.verifyAndBindStudentPersonalCode(enteredCode)
            if (res.isSuccess) {
                onDone(true, res.getOrNull() ?: "تم التفعيل بنجاح ✓")
                refreshData()
            } else {
                onDone(false, res.exceptionOrNull()?.message ?: "كود الطالب غير صحيح")
            }
        }
    }

    val schoolName = repository.getSchoolName() ?: "ثانوية كعب بن مالك المسائية"

    private val _isRefreshing = MutableStateFlow(false)
    val isRefreshing: StateFlow<Boolean> = _isRefreshing

    init {
        refreshData()
        startPeriodicDirectivesSync()
    }

    private fun startPeriodicDirectivesSync() {
        viewModelScope.launch {
            var tick = 0
            while (true) {
                kotlinx.coroutines.delay(15000L)
                tick++
                val schoolId = repository.getSchoolId()
                if (!schoolId.isNullOrBlank() && repository.isSchoolConfigured()) {
                    try {
                        repository.syncDirectives(schoolId)
                        if (tick % 2 == 0) {
                            repository.syncRollCallAndPublishSettings(schoolId)
                            repository.syncAttendance(schoolId, repository.getStudentRecordNumber())
                        }
                    } catch (e: Exception) {
                        // ignore background network issues
                    }
                }
            }
        }
    }

    fun refreshData() {
        val schoolId = repository.getSchoolId()
        if (schoolId.isNullOrBlank() || !repository.isSchoolConfigured()) {
            repository.refreshTodayAttendanceSnapshot()
            return
        }
        viewModelScope.launch {
            _isRefreshing.value = true
            try {
                // مزامنة الجدول والتعاميم وختم التفقّد وإعدادات نشر الدرجات والواجبات والدرجات والغياب الفعلي
                repository.syncSchedule(schoolId)
                repository.syncRollCallAndPublishSettings(schoolId)
                repository.syncDirectives(schoolId)
                repository.syncDailyAssignments(schoolId)
                repository.syncTimetableAndInstructions(schoolId)
                val recordNumber = repository.getStudentRecordNumber()
                repository.syncStudentGrades(schoolId, recordNumber)
                repository.syncAttendance(schoolId, recordNumber)
            } catch (e: Exception) {
                e.printStackTrace()
            } finally {
                _isRefreshing.value = false
            }
        }
    }

    fun updateStudentAndSchool(
        name: String,
        grade: String,
        section: String,
        schoolCode: String,
        onComplete: (Boolean) -> Unit = {}
    ) {
        viewModelScope.launch {
            _isRefreshing.value = true
            try {
                var verified = true
                if (schoolCode.isNotBlank()) {
                    val verifyRes = repository.verifySchoolCode(schoolCode)
                    verified = verifyRes.isSuccess
                }
                if (verified) {
                    val finalSchoolId = repository.getSchoolId()
                    if (!finalSchoolId.isNullOrBlank() && repository.isSchoolConfigured()) {
                        repository.matchAndBindStudentByName(finalSchoolId, name, grade, section)
                        val boundRecord = repository.getStudentRecordNumber()
                        repository.syncSchedule(finalSchoolId)
                        repository.syncRollCallAndPublishSettings(finalSchoolId)
                        repository.syncDirectives(finalSchoolId)
                        repository.syncDailyAssignments(finalSchoolId)
                        repository.syncStudentGrades(finalSchoolId, boundRecord)
                        repository.syncAttendance(finalSchoolId, boundRecord)
                    }
                    onComplete(true)
                } else {
                    onComplete(false)
                }
            } catch (e: Exception) {
                e.printStackTrace()
                onComplete(false)
            } finally {
                _isRefreshing.value = false
            }
        }
    }

    fun syncScheduleManual(onComplete: (Boolean) -> Unit = {}) {
        val schoolId = repository.getSchoolId()
        if (schoolId.isNullOrBlank() || !repository.isSchoolConfigured()) {
            onComplete(false)
            return
        }
        viewModelScope.launch {
            _isRefreshing.value = true
            try {
                val res = repository.syncSchedule(schoolId)
                repository.syncDirectives(schoolId)
                onComplete(res.isSuccess)
            } catch (e: Exception) {
                e.printStackTrace()
                onComplete(false)
            } finally {
                _isRefreshing.value = false
            }
        }
    }

    fun toggleAssignment(assignment: AssignmentEntity) {
        viewModelScope.launch {
            val newStatus = !assignment.isCompleted
            dao.updateAssignmentStatus(assignment.id, newStatus)
            if (newStatus) {
                val notifId = (assignment.subjectName + assignment.title).hashCode()
                NotificationHelper.cancelNotification(context, notifId)
            }
            try {
                val allActive = dao.getAllAssignments().firstOrNull()?.filter { !it.isCompleted }?.map { it.subjectName }?.toSet() ?: emptySet()
                val prefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
                prefs.edit().putString("active_homework_subjects", Gson().toJson(allActive)).apply()
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainDashboardScreen(
    viewModel: DashboardViewModel = hiltViewModel(),
    onSubjectClick: (String) -> Unit,
    onScheduleClick: () -> Unit,
    onExamsClick: () -> Unit,
    onTutoringClick: () -> Unit = {},
    onParentAttendanceClick: () -> Unit = {},
    onSettingsClick: () -> Unit = {},
) {
    val subjects by viewModel.subjects.collectAsState()
    val assignments by viewModel.assignments.collectAsState()
    val attendance by viewModel.attendance.collectAsState()
    val directives by viewModel.directives.collectAsState()
    val todayAttendance by viewModel.todayAttendance.collectAsState()
    val reportCardRows by viewModel.reportCardRows.collectAsState()
    val totalCumulativeAbsences by viewModel.totalCumulativeAbsences.collectAsState()
    val requirePersonalCode by viewModel.requirePersonalCode.collectAsState()
    val verifiedStudentCode by viewModel.verifiedStudentCode.collectAsState()
    val isRefreshing by viewModel.isRefreshing.collectAsState()

    val isPersonalDataLocked = requirePersonalCode && verifiedStudentCode.isNullOrBlank()
    var showPersonalCodeDialog by remember { mutableStateOf(false) }
    var personalCodeInput by remember { mutableStateOf("") }
    var isVerifyingCode by remember { mutableStateOf(false) }
    var personalCodeFeedback by remember { mutableStateOf<String?>(null) }
    val dashContext = androidx.compose.ui.platform.LocalContext.current

    var currentTab by remember { mutableIntStateOf(0) }
    var compactAttendanceWidget by rememberSaveable { mutableStateOf(false) }
    var compactScheduleWidget by rememberSaveable { mutableStateOf(false) }
    val todayDateStr = remember { SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()) }

    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            Icons.Default.School,
                            contentDescription = null,
                            tint = Color(0xFF059669),
                            modifier = Modifier.size(24.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = when (currentTab) {
                                0 -> viewModel.schoolName
                                else -> "مساحة الأدوات المدرسية"
                            },
                            fontWeight = FontWeight.Black,
                            fontSize = 17.sp
                        )
                    }
                },
                actions = {
                    if (currentTab == 0) {
                        IconButton(onClick = { viewModel.refreshData() }) {
                            if (isRefreshing) {
                                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                            } else {
                                Icon(Icons.Default.Sync, contentDescription = "تحديث البيانات", tint = Color(0xFF059669))
                            }
                        }
                    }
                    IconButton(onClick = onSettingsClick) {
                        Icon(Icons.Default.Settings, contentDescription = "الإعدادات والربط", tint = Color(0xFF475569))
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = currentTab == 0,
                    onClick = { currentTab = 0 },
                    icon = { Icon(Icons.Default.Home, contentDescription = "الرئيسية") },
                    label = { Text("الرئيسية") }
                )
                NavigationBarItem(
                    selected = currentTab == 1,
                    onClick = { currentTab = 1 },
                    icon = { Icon(Icons.Default.Apps, contentDescription = "أدواتي") },
                    label = { Text("أدواتي") }
                )
            }
        }
    ) { padding ->
        Box(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
        ) {
            when (currentTab) {
                0 -> {
                    val pendingAssignments = assignments.filter { !it.isCompleted }

                    LazyVerticalGrid(
                        columns = GridCells.Fixed(2),
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        // 0. بطاقة حالة الدوام المباشرة لولي الأمر (تُقفل فقط عند تفعيل قفل الكود الفريد وعدم التوثيق)
                        if (!isPersonalDataLocked) {
                            item(span = { GridItemSpan(2) }) {
                                LiveTodayAttendanceBannerCard(
                                    snapshot = todayAttendance,
                                    attendanceList = attendance,
                                    cumulativeAbsencesCount = totalCumulativeAbsences,
                                    onOpenAttendanceLog = onParentAttendanceClick
                                )
                            }
                        }

                        // 1. Class Timetable & Schedule Hub (جدول دروس الشعبة الأسبوعي مفتوح دائماً للجميع)
                        item(span = { GridItemSpan(2) }) {
                            StudentScheduleViewerCard(
                                onClick = onScheduleClick,
                                compact = compactScheduleWidget,
                                onToggleCompact = { compactScheduleWidget = !compactScheduleWidget }
                            )
                        }

                        // 1.5. بطاقة الدرجات التراكمية الشاملة أو بطاقة قفل الكود الشخصي
                        item(span = { GridItemSpan(2) }) {
                            if (isPersonalDataLocked) {
                                Card(
                                    shape = RoundedCornerShape(20.dp),
                                    colors = CardDefaults.cardColors(containerColor = Color(0xFFFFFBEB)),
                                    border = BorderStroke(1.5.dp, Color(0xFFF59E0B)),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().padding(18.dp),
                                        verticalArrangement = Arrangement.spacedBy(10.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally
                                    ) {
                                        Surface(
                                            color = Color(0xFFFEF3C7),
                                            shape = CircleShape,
                                            modifier = Modifier.size(48.dp)
                                        ) {
                                            Box(contentAlignment = Alignment.Center) {
                                                Icon(Icons.Default.Lock, contentDescription = null, tint = Color(0xFFB45309), modifier = Modifier.size(26.dp))
                                            }
                                        }
                                        Text(
                                            text = "الدرجات والغيابات الشخصية محمية بالكود الفريد 🔒",
                                            fontWeight = FontWeight.Black,
                                            fontSize = 14.sp,
                                            color = Color(0xFF78350F),
                                            textAlign = TextAlign.Center
                                        )
                                        Text(
                                            text = "الجدول الأسبوعي والتوجيهات والتحضيرات مفتوحة لك، ولعرض درجاتك وسجل غياباتك أدخل الكود الشخصي المطبوع على بطاقتك المدرسية (أو امسح الباركود من الإعدادات).",
                                            fontSize = 11.5.sp,
                                            color = Color(0xFF92400E),
                                            textAlign = TextAlign.Center,
                                            lineHeight = 17.sp
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Button(
                                                onClick = {
                                                    personalCodeFeedback = null
                                                    showPersonalCodeDialog = true
                                                },
                                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF047857)),
                                                shape = RoundedCornerShape(12.dp),
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Icon(Icons.Default.Key, contentDescription = null, modifier = Modifier.size(16.dp))
                                                Spacer(Modifier.width(6.dp))
                                                Text("إدخال الكود الشخصي", fontWeight = FontWeight.Black, fontSize = 12.sp)
                                            }
                                            OutlinedButton(
                                                onClick = onSettingsClick,
                                                shape = RoundedCornerShape(12.dp),
                                                border = BorderStroke(1.dp, Color(0xFFD97706))
                                            ) {
                                                Icon(Icons.Default.QrCodeScanner, contentDescription = null, tint = Color(0xFFB45309), modifier = Modifier.size(16.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text("مسح QR", color = Color(0xFFB45309), fontWeight = FontWeight.Black, fontSize = 12.sp)
                                            }
                                        }
                                    }
                                }
                            } else {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    // شريط التوثيق الشخصي المختصر
                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = if (!verifiedStudentCode.isNullOrBlank()) Color(0xFFECFDF5) else Color(0xFFEFF6FF),
                                        border = BorderStroke(1.dp, if (!verifiedStudentCode.isNullOrBlank()) Color(0xFF6EE7B7) else Color(0xFFBFDBFE)),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                                Icon(
                                                    if (!verifiedStudentCode.isNullOrBlank()) Icons.Default.Verified else Icons.Default.Key,
                                                    contentDescription = null,
                                                    tint = if (!verifiedStudentCode.isNullOrBlank()) Color(0xFF059669) else Color(0xFF2563EB),
                                                    modifier = Modifier.size(18.dp)
                                                )
                                                Spacer(Modifier.width(8.dp))
                                                Text(
                                                    text = if (!verifiedStudentCode.isNullOrBlank())
                                                        "حساب الطالب موثّق بالكود: $verifiedStudentCode ✓"
                                                    else
                                                        "هل استلمت بطاقة الكود الشخصي من المدرسة؟",
                                                    fontSize = 11.5.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = if (!verifiedStudentCode.isNullOrBlank()) Color(0xFF065F46) else Color(0xFF1E40AF)
                                                )
                                            }
                                            if (verifiedStudentCode.isNullOrBlank()) {
                                                TextButton(
                                                    onClick = {
                                                        personalCodeFeedback = null
                                                        showPersonalCodeDialog = true
                                                    },
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                                ) {
                                                    Text("تفعيل الكود", fontSize = 11.5.sp, fontWeight = FontWeight.Black, color = Color(0xFF1D4ED8))
                                                }
                                            }
                                        }
                                    }

                                    UnifiedStudentReportCard(
                                        rows = reportCardRows,
                                        attendanceList = attendance,
                                        cumulativeAbsencesCount = totalCumulativeAbsences,
                                        isRefreshing = isRefreshing,
                                        onRefresh = { viewModel.refreshData() }
                                    )
                                }
                            }
                        }

                        // 2. Directives & Instructions (بطاقة توجيهات الإدارة المدرسية تحت الجدول مباشرة)
                        if (directives.isNotEmpty()) {
                            item(span = { GridItemSpan(2) }) {
                                StudentDirectivesCard(directives = directives)
                            }
                        }

                        // 3. Urgent Homework Banner (الواجبات والمهام العاجلة)
                        if (pendingAssignments.isNotEmpty()) {
                            item(span = { GridItemSpan(2) }) {
                                UrgentHomeworkCenter(
                                    assignments = pendingAssignments,
                                    onToggleComplete = { viewModel.toggleAssignment(it) }
                                )
                            }
                        }

                        // 4. Parent Guardian Attendance Hub (متابعة ولي أمر الطالب)
                        if (!isPersonalDataLocked) {
                            item(span = { GridItemSpan(2) }) {
                                ParentGuardianAttendanceHubCard(
                                    attendanceList = attendance,
                                    onClick = onParentAttendanceClick,
                                    compact = compactAttendanceWidget,
                                    onToggleCompact = { compactAttendanceWidget = !compactAttendanceWidget }
                                )
                            }
                        }

                        // Smart Study Priority Advisor (المستشار الذكي ومؤشر التفوق)
                        item(span = { GridItemSpan(2) }) {
                            val nextUrgent = pendingAssignments.firstOrNull()
                            Card(
                                shape = RoundedCornerShape(20.dp),
                                colors = CardDefaults.cardColors(containerColor = Color(0xFFF1F5F9)),
                                border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFCBD5E1)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(16.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Surface(
                                                color = Color(0xFF0284C7).copy(alpha = 0.15f),
                                                shape = CircleShape,
                                                modifier = Modifier.size(34.dp)
                                            ) {
                                                Box(contentAlignment = Alignment.Center) {
                                                    Icon(Icons.Default.TrendingUp, contentDescription = null, tint = Color(0xFF0284C7), modifier = Modifier.size(18.dp))
                                                }
                                            }
                                            Spacer(Modifier.width(10.dp))
                                            Text("مؤشر إنجاز الواجبات والتفوق 🎯", fontWeight = FontWeight.Black, fontSize = 14.sp)
                                        }
                                        Surface(
                                            color = Color(0xFFEDE9FE),
                                            shape = RoundedCornerShape(6.dp)
                                        ) {
                                            Text("مؤشر الأداء", color = Color(0xFF6D28D9), fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                                        }
                                    }

                                    Spacer(Modifier.height(10.dp))

                                    Text(
                                        text = if (nextUrgent != null) {
                                            "أولوية المذاكرة المقترحة لك اليوم هي مادة (${nextUrgent.subjectName}) لإنجاز واجب: ${nextUrgent.title}."
                                        } else {
                                            "أحسنت! جميع واجباتك مكتملة حتى الآن. يمكنك استثمار الوقت بمراجعة الدروس القادمة أو طرح استفسار في قناة التقوية."
                                        },
                                        fontSize = 11.5.sp,
                                        color = Color(0xFF334155),
                                        lineHeight = 18.sp
                                    )
                                }
                            }
                        }

                        // 4. Motivational Card
                        item(span = { GridItemSpan(2) }) {
                            MotivationalCard()
                        }

                        // 5. Section Header for Subjects
                        item(span = { GridItemSpan(2) }) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "المواد الدراسية المقررة",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 15.sp,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "${subjects.size} مواد",
                                    fontSize = 12.sp,
                                    color = MaterialTheme.colorScheme.primary,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }

                        if (subjects.isEmpty()) {
                            item(span = { GridItemSpan(2) }) {
                                Surface(
                                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f),
                                    shape = RoundedCornerShape(16.dp),
                                    modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp)
                                ) {
                                    Column(
                                        modifier = Modifier.padding(20.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally
                                    ) {
                                        Icon(Icons.Default.MenuBook, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(32.dp))
                                        Spacer(Modifier.height(8.dp))
                                        Text("لا توجد مواد مسجلة حالياً في حساب المدرسة", color = Color.Gray, fontSize = 12.sp)
                                        Spacer(Modifier.height(8.dp))
                                        Button(onClick = { viewModel.refreshData() }) {
                                            Text("تحديث ومزامنة المواد من المدرسة")
                                        }
                                    }
                                }
                            }
                        }

                        // 6. Subjects Cards
                        items(subjects) { subject ->
                            SubjectCard(subject = subject, onClick = { onSubjectClick(subject.id) })
                        }
                    }
                }
                1 -> {
                    WorkspaceToolsScreen()
                }
            }
        }
    }

    if (showPersonalCodeDialog) {
        AlertDialog(
            onDismissRequest = { if (!isVerifyingCode) showPersonalCodeDialog = false },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Key, contentDescription = null, tint = Color(0xFF059669), modifier = Modifier.size(22.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("تفعيل الكود الشخصي للطالب 🔑", fontWeight = FontWeight.Black, fontSize = 15.sp)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "أدخل الرمز الفريد المطبوع على بطاقة الطالب الصادرة من إدارة المدرسة (مثال: K7M-492):",
                        fontSize = 12.sp,
                        color = Color(0xFF475569)
                    )
                    OutlinedTextField(
                        value = personalCodeInput,
                        onValueChange = { personalCodeInput = it.uppercase() },
                        label = { Text("الكود الشخصي للطالب") },
                        placeholder = { Text("K7M-492") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp)
                    )
                    if (!personalCodeFeedback.isNullOrBlank()) {
                        Text(
                            text = personalCodeFeedback!!,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (personalCodeFeedback!!.contains("✓")) Color(0xFF047857) else Color(0xFFDC2626)
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    enabled = !isVerifyingCode && personalCodeInput.trim().length >= 4,
                    onClick = {
                        isVerifyingCode = true
                        personalCodeFeedback = null
                        viewModel.verifyPersonalCode(personalCodeInput) { ok, msg ->
                            isVerifyingCode = false
                            personalCodeFeedback = msg
                            if (ok) {
                                android.widget.Toast.makeText(dashContext, msg, android.widget.Toast.LENGTH_LONG).show()
                                personalCodeInput = ""
                                showPersonalCodeDialog = false
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669))
                ) {
                    Text(if (isVerifyingCode) "جاري التحقق..." else "تفعيل وفتح الدرجات ✓", fontWeight = FontWeight.Black, fontSize = 12.sp)
                }
            },
            dismissButton = {
                TextButton(
                    enabled = !isVerifyingCode,
                    onClick = { showPersonalCodeDialog = false }
                ) {
                    Text("إلغاء", fontWeight = FontWeight.Bold)
                }
            }
        )
    }
}

/**
 * بطاقة حالة الدوام اللحظية لولي الأمر:
 * 1) العلامة العامة للدوام اليوم (🟢 حاضر / 🔴 غائب / 🔵 معتمد نهاية الدوام / 🟡 بانتظار التفقّد)
 * 2) علامة الحضور في الدرس الحالي الآن + شريط دروس اليوم (1..6)
 * 3) ملخص إجمالي الغيابات المحفوظة محلياً في الهاتف (تحفظ الغياب فقط وليس الحضور)
 */
@Composable
private fun LiveTodayAttendanceBannerCard(
    snapshot: TodayAttendanceSnapshot,
    attendanceList: List<AttendanceEntity>,
    cumulativeAbsencesCount: Int,
    onOpenAttendanceLog: () -> Unit
) {
    val absentDaysCount = remember(attendanceList, cumulativeAbsencesCount) {
        val localDays = attendanceList
            .filter { it.status.equals("absent", ignoreCase = true) || it.status == "غياب" }
            .map { it.dateString }
            .distinct()
            .count { it.isNotBlank() }
        maxOf(cumulativeAbsencesCount, localDays)
    }

    val (bgColor, borderColor, badgeColor, badgeEmoji) = when (snapshot.generalState) {
        "present" -> listOf(Color(0xFFECFDF5), Color(0xFF10B981), Color(0xFF059669), "🟢")
        "finalized_present" -> listOf(Color(0xFFEFF6FF), Color(0xFF3B82F6), Color(0xFF1D4ED8), "🔵")
        "absent" -> listOf(Color(0xFFFEF2F2), Color(0xFFEF4444), Color(0xFFDC2626), "🔴")
        "weekend" -> listOf(Color(0xFFF8FAFC), Color(0xFFCBD5E1), Color(0xFF475569), "⚪")
        else -> listOf(Color(0xFFFFFBEB), Color(0xFFF59E0B), Color(0xFFB45309), "🟡")
    }

    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = bgColor as Color),
        border = BorderStroke(1.5.dp, borderColor as Color),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onOpenAttendanceLog() }
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // 1. العلامة العامة للدوام اليوم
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
                        color = (badgeColor as Color).copy(alpha = 0.14f),
                        shape = CircleShape,
                        modifier = Modifier.size(38.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(text = badgeEmoji as String, fontSize = 18.sp)
                        }
                    }
                    Spacer(Modifier.width(10.dp))
                    Column {
                        Text(
                            text = snapshot.generalLabel,
                            fontWeight = FontWeight.Black,
                            fontSize = 14.sp,
                            color = badgeColor
                        )
                        Text(
                            text = snapshot.generalDetail,
                            fontSize = 11.sp,
                            color = Color(0xFF334155),
                            lineHeight = 15.sp
                        )
                    }
                }
            }

            // 2. علامة الحضور في الدرس الحالي الآن
            if (snapshot.currentLessonDetail.isNotBlank()) {
                val (curBg, curTextColor, curDot) = when (snapshot.currentLessonState) {
                    "present" -> Triple(Color(0xFFD1FAE5), Color(0xFF065F46), "🟢")
                    "absent" -> Triple(Color(0xFFFEE2E2), Color(0xFF991B1B), "🔴")
                    "pending" -> Triple(Color(0xFFFEF3C7), Color(0xFF92400E), "⏳")
                    else -> Triple(Color(0xFFF1F5F9), Color(0xFF475569), "🕒")
                }
                Surface(
                    color = curBg,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(text = curDot, fontSize = 13.sp)
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = snapshot.currentLessonDetail,
                            fontWeight = FontWeight.Bold,
                            fontSize = 11.5.sp,
                            color = curTextColor
                        )
                    }
                }
            }

            // 3. شريط دروس اليوم (1..6) بنقاط ملونة
            if (snapshot.periodStatuses.isNotEmpty()) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    snapshot.periodStatuses.forEach { ps ->
                        val (chipBg, chipTxt, icon) = when (ps.state) {
                            "present" -> Triple(Color(0xFF059669), Color.White, "✓")
                            "absent" -> Triple(Color(0xFFDC2626), Color.White, "✕")
                            "pending" -> Triple(Color(0xFFF59E0B), Color.White, "…")
                            else -> Triple(Color.White.copy(alpha = 0.85f), Color(0xFF64748B), "·")
                        }
                        Surface(
                            color = chipBg,
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(0.5.dp, Color(0xFFCBD5E1).copy(alpha = 0.6f)),
                            modifier = Modifier.weight(1f)
                        ) {
                            Column(
                                modifier = Modifier.padding(vertical = 4.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Text("د${ps.periodNumber}", fontSize = 9.5.sp, fontWeight = FontWeight.Black, color = chipTxt)
                                Text(icon, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = chipTxt)
                            }
                        }
                    }
                }
            }

            // 4. شريط العداد التراكمي الدائم لإجمالي الغيابات (منفصل عن علامة اليوم)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    color = if (absentDaysCount == 0) Color(0xFFD1FAE5) else Color(0xFFFEE2E2),
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Text(
                        text = "العدد الكلي التراكمي للغيابات: $absentDaysCount ${if (absentDaysCount == 1) "يوم" else "أيام"}",
                        fontWeight = FontWeight.Black,
                        fontSize = 11.5.sp,
                        color = if (absentDaysCount == 0) Color(0xFF065F46) else Color(0xFF991B1B),
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
                Text(
                    text = "سجل الغيابات ◀",
                    fontWeight = FontWeight.Black,
                    fontSize = 11.sp,
                    color = Color(0xFF0284C7)
                )
            }
        }
    }
}

/**
 * بطاقة الدرجات الموحدة الدائمة في هاتف الطالب:
 * تجمع كل المواد في جدول واحد مرتب، وتعرض فقط الأشهر/المراحل التي فعّل الأستاذ نشرها.
 */
@Composable
private fun UnifiedStudentReportCard(
    rows: List<StudentReportCardRow>,
    attendanceList: List<AttendanceEntity>,
    cumulativeAbsencesCount: Int,
    isRefreshing: Boolean,
    onRefresh: () -> Unit
) {
    var isExpanded by rememberSaveable { mutableStateOf(true) }
    val absentDaysCount = remember(attendanceList, cumulativeAbsencesCount) {
        val localDays = attendanceList
            .filter { it.status.equals("absent", ignoreCase = true) || it.status == "غياب" }
            .map { it.dateString }
            .distinct()
            .count { it.isNotBlank() }
        maxOf(cumulativeAbsencesCount, localDays)
    }

    val publishedScores = remember(rows) {
        rows.mapNotNull { r ->
            r.finalGrade ?: r.annual ?: r.term2 ?: r.midterm ?: r.term1 ?: r.m4 ?: r.m3 ?: r.m2 ?: r.m1
        }
    }
    val overallAvg = remember(publishedScores) {
        if (publishedScores.isEmpty()) null else (publishedScores.sum() / publishedScores.size)
    }

    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFCBD5E1)),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { isExpanded = !isExpanded },
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    Surface(
                        color = Color(0xFF4F46E5).copy(alpha = 0.12f),
                        shape = CircleShape,
                        modifier = Modifier.size(34.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(Icons.Default.Assessment, contentDescription = null, tint = Color(0xFF4F46E5), modifier = Modifier.size(18.dp))
                        }
                    }
                    Spacer(Modifier.width(8.dp))
                    Column {
                        Text("بطاقة الدرجات التراكمية الشاملة 📊", fontWeight = FontWeight.Black, fontSize = 14.sp, color = Color(0xFF0F172A))
                        Text(
                            text = if (overallAvg != null) {
                                "المعدل المعلن: $overallAvg% • الأشهر السابقة محفوظة دائماً"
                            } else {
                                "تُحفظ درجات الأشهر المنشورة هنا تراكمياً ولا تُمحى 🔒"
                            },
                            fontSize = 10.5.sp,
                            color = Color(0xFF475569)
                        )
                    }
                }
                IconButton(onClick = onRefresh, modifier = Modifier.size(32.dp)) {
                    if (isRefreshing) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                    } else {
                        Icon(Icons.Default.Refresh, contentDescription = "تحديث الدرجات", tint = Color(0xFF4F46E5), modifier = Modifier.size(18.dp))
                    }
                }
            }

            // شريط ثابت داخل البطاقة التراكمية للدرجات يعرض العدد الكلي التراكمي للغيابات والمعدل العام
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Surface(
                    color = if (absentDaysCount == 0) Color(0xFFECFDF5) else Color(0xFFFEF2F2),
                    border = BorderStroke(1.dp, if (absentDaysCount == 0) Color(0xFF10B981) else Color(0xFFEF4444)),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("إجمالي الغيابات:", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF334155))
                        Text(
                            text = "$absentDaysCount ${if (absentDaysCount == 1) "يوم" else "أيام"}",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Black,
                            color = if (absentDaysCount == 0) Color(0xFF047857) else Color(0xFFDC2626)
                        )
                    }
                }
                Surface(
                    color = Color(0xFFEEF2FF),
                    border = BorderStroke(1.dp, Color(0xFF6366F1).copy(alpha = 0.5f)),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("المعدل المعلن:", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF334155))
                        Text(
                            text = if (overallAvg != null) "$overallAvg%" else "—",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Black,
                            color = Color(0xFF4338CA)
                        )
                    }
                }
            }

            if (isExpanded) {
                if (rows.isEmpty()) {
                    Surface(
                        color = Color(0xFFF8FAFC),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = "لا توجد درجات منشورة بعد. عندما يفعّل أستاذ المادة زر نشر الشهر ستُحفظ درجاتك هنا بشكل دائم للمراجعة في أي وقت.",
                            fontSize = 11.5.sp,
                            color = Color(0xFF64748B),
                            textAlign = TextAlign.Center,
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                } else {
                    val hScroll = rememberScrollState()
                    val showT1M3Col = rows.any { it.m1_3 != null || "m1_3" in it.publishedStages }
                    val showT2M3Col = rows.any { it.m2_3 != null || "m2_3" in it.publishedStages }
                    val cols = buildList {
                        add("ش1" to "m1")
                        add("ش2" to "m2")
                        if (showT1M3Col) add("ش3 ف1" to "m1_3")
                        add("ف1" to "term1")
                        add("نصف" to "midterm")
                        add("ش3" to "m3")
                        add("ش4" to "m4")
                        if (showT2M3Col) add("ش3 ف2" to "m2_3")
                        add("ف2" to "term2")
                        add("السعي" to "annual")
                        add("النهائي" to "final")
                    }
                    val subjW = 92.dp
                    val cellW = 46.dp

                    val tileShape = RoundedCornerShape(8.dp)

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(Color(0xFFE6F4F1))
                            .border(1.2.dp, Color(0xFF7DD3FC), RoundedCornerShape(14.dp))
                            .padding(5.dp),
                        verticalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        // Header row (Rounded rectangular tiles matching schedule grid)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Box(
                                modifier = Modifier
                                    .width(subjW)
                                    .padding(1.5.dp)
                                    .clip(tileShape)
                                    .background(Color(0xFF0C4A6E), tileShape)
                                    .border(1.dp, Color(0xFF38BDF8), tileShape)
                                    .padding(vertical = 8.dp, horizontal = 6.dp),
                                contentAlignment = Alignment.CenterStart
                            ) {
                                Text("المادة", color = Color(0xFFFDE047), fontWeight = FontWeight.Black, fontSize = 11.sp)
                            }
                            Row(modifier = Modifier.weight(1f).horizontalScroll(hScroll)) {
                                cols.forEach { (title, _) ->
                                    Box(
                                        modifier = Modifier
                                            .width(cellW)
                                            .padding(1.5.dp)
                                            .clip(tileShape)
                                            .background(Color(0xFF1E293B), tileShape)
                                            .border(1.dp, Color(0xFF475569), tileShape)
                                            .padding(vertical = 8.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(title, color = Color(0xFFFDE047), fontWeight = FontWeight.Bold, fontSize = 10.sp, maxLines = 1)
                                    }
                                }
                            }
                        }

                        // Data rows (Each score in its own 4-sided rounded tile)
                        rows.forEachIndexed { idx, row ->
                            val rowBg = if (idx % 2 == 0) Color.White else Color(0xFFF8FAFC)
                            val valuesByKey = mapOf(
                                "m1" to row.m1,
                                "m2" to row.m2,
                                "m1_3" to row.m1_3,
                                "term1" to row.term1,
                                "midterm" to row.midterm,
                                "m3" to row.m3,
                                "m4" to row.m4,
                                "m2_3" to row.m2_3,
                                "term2" to row.term2,
                                "annual" to row.annual,
                                "final" to row.finalGrade
                            )
                            val pubSet = row.publishedStages.toSet()

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(
                                    modifier = Modifier
                                        .width(subjW)
                                        .padding(1.5.dp)
                                        .clip(tileShape)
                                        .background(Color.White, tileShape)
                                        .border(1.1.dp, Color(0xFF7DD3FC), tileShape)
                                        .padding(vertical = 8.dp, horizontal = 6.dp),
                                    contentAlignment = Alignment.CenterStart
                                ) {
                                    Text(
                                        text = row.subject,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 11.sp,
                                        color = Color(0xFF0F172A),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Row(modifier = Modifier.weight(1f).horizontalScroll(hScroll)) {
                                    cols.forEach { (_, key) ->
                                        val isPublished = key in pubSet
                                        val score = valuesByKey[key]
                                        val txt = when {
                                            !isPublished -> "🔒"
                                            score == null -> "—"
                                            else -> "$score"
                                        }
                                        val txtColor = when {
                                            !isPublished || score == null -> Color(0xFF94A3B8)
                                            score >= 50 -> Color(0xFF065F46)
                                            else -> Color(0xFF991B1B)
                                        }
                                        val tileBg = when {
                                            !isPublished -> Color(0xFFF1F5F9)
                                            score == null -> rowBg
                                            score >= 50 -> Color(0xFFECFDF5)
                                            else -> Color(0xFFFEF2F2)
                                        }
                                        val tileBorder = when {
                                            !isPublished || score == null -> Color(0xFFCBD5E1)
                                            score >= 50 -> Color(0xFF6EE7B7)
                                            else -> Color(0xFFFCA5A5)
                                        }
                                        Box(
                                            modifier = Modifier
                                                .width(cellW)
                                                .padding(1.5.dp)
                                                .clip(tileShape)
                                                .background(tileBg, tileShape)
                                                .border(1.1.dp, tileBorder, tileShape)
                                                .padding(vertical = 7.dp, horizontal = 2.dp),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Text(
                                                text = txt,
                                                fontSize = if (isPublished && score != null) 11.sp else 10.sp,
                                                fontWeight = if (isPublished && score != null) FontWeight.Black else FontWeight.Normal,
                                                color = txtColor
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
    }
}

private fun decodeDirectiveImageBitmap(base64Str: String?): ImageBitmap? {
    if (base64Str.isNullOrBlank()) return null
    return try {
        val bytes = Base64.decode(base64Str, Base64.DEFAULT)
        val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, boundsOpts)
        var sampleSize = 1
        val maxSide = maxOf(boundsOpts.outWidth, boundsOpts.outHeight)
        while (maxSide / sampleSize > 1200) {
            sampleSize *= 2
        }
        val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts)?.asImageBitmap()
    } catch (_: Throwable) {
        null
    }
}

/**
 * Directives & Instructions Card (توجيهات الإدارة المدرسية المعتمدة المبنية حديثاً تحت الجدول)
 */
@Composable
private fun StudentDirectivesCard(directives: List<DirectiveDto>) {
    if (directives.isEmpty()) return
    val context = androidx.compose.ui.platform.LocalContext.current
    var isExpanded by remember { mutableStateOf(false) }
    var zoomedBitmap by remember { mutableStateOf<ImageBitmap?>(null) }
    var zoomedTitle by remember { mutableStateOf("") }

    val eligibleDirectives = remember(directives) {
        com.example.theboss.data.DirectiveDisplayManager.filterForAutoDisplay(context, directives)
    }
    val directivesFingerprint = remember(directives) {
        directives.map { it.id }.sorted().joinToString(",")
    }
    LaunchedEffect(directivesFingerprint) {
        if (eligibleDirectives.isNotEmpty()) {
            isExpanded = true
            eligibleDirectives.forEach {
                com.example.theboss.data.DirectiveDisplayManager.incrementViewCount(context, it.id.toString())
            }
        }
    }

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = Color(0xFF0F172A),
        border = BorderStroke(1.5.dp, Color(0xFF38BDF8).copy(alpha = 0.6f)),
        modifier = Modifier
            .fillMaxWidth()
            .shadow(6.dp, RoundedCornerShape(18.dp))
            .animateContentSize(animationSpec = spring(stiffness = Spring.StiffnessLow))
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp)
        ) {
            // Header Bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .clickable { isExpanded = !isExpanded },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f)
                ) {
                    Surface(
                        color = Color(0xFF0284C7),
                        shape = CircleShape,
                        modifier = Modifier.size(36.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(Icons.Default.Campaign, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
                        }
                    }

                    Spacer(Modifier.width(10.dp))

                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = "توجيهات الإدارة المدرسية 📢",
                                fontWeight = FontWeight.Black,
                                fontSize = 14.sp,
                                color = Color.White
                            )
                            Spacer(Modifier.width(6.dp))
                            Surface(
                                color = Color(0xFF10B981).copy(alpha = 0.2f),
                                shape = RoundedCornerShape(8.dp),
                                border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFF34D399))
                            ) {
                                Text(
                                    text = "${directives.size}",
                                    color = Color(0xFF34D399),
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Black,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                                )
                            }
                        }
                        Text(
                            text = if (directives.size == 1) "تعميم جديد اعتماد رسمي" else "${directives.size} تعاميم إدارية رسمية",
                            fontSize = 11.sp,
                            color = Color(0xFF94A3B8)
                        )
                    }
                }

                Icon(
                    imageVector = if (isExpanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                    contentDescription = if (isExpanded) "طي" else "توسيع",
                    tint = Color(0xFF38BDF8),
                    modifier = Modifier.size(24.dp)
                )
            }

            // Expandable Content
            AnimatedVisibility(
                visible = isExpanded,
                enter = fadeIn() + expandVertically(),
                exit = fadeOut() + shrinkVertically()
            ) {
                Column(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.padding(top = 12.dp)
                ) {
                    HorizontalDivider(color = Color(0xFF334155))

                    directives.forEachIndexed { idx, directive ->
                        val cleanText = remember(directive.id, directive.content) { directive.cleanTextForDisplay() }
                        val imageBitmap = remember(directive.id, directive.content) {
                            decodeDirectiveImageBitmap(directive.extractImageBase64())
                        }
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFF1E293B),
                            border = androidx.compose.foundation.BorderStroke(1.dp, if (idx == 0) Color(0xFF38BDF8) else Color(0xFF334155)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Surface(
                                        color = if (idx == 0) Color(0xFF0284C7).copy(alpha = 0.25f) else Color(0xFF475569).copy(alpha = 0.3f),
                                        shape = RoundedCornerShape(6.dp),
                                        border = androidx.compose.foundation.BorderStroke(0.8.dp, if (idx == 0) Color(0xFF38BDF8) else Color(0xFF64748B))
                                    ) {
                                        Text(
                                            text = if (imageBitmap != null) "📷 صورة مرفقة" else if (idx == 0) "⭐ أحدث تعميم" else "تعميم مدرسي",
                                            color = if (imageBitmap != null) Color(0xFF34D399) else if (idx == 0) Color(0xFF38BDF8) else Color(0xFF94A3B8),
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                        )
                                    }

                                    Text(
                                        text = directive.title,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 13.5.sp,
                                        color = Color.White
                                    )
                                }

                                if (cleanText.isNotBlank()) {
                                    Text(
                                        text = cleanText,
                                        fontSize = 12.sp,
                                        color = Color(0xFFCBD5E1),
                                        lineHeight = 18.sp
                                    )
                                }

                                if (imageBitmap != null) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(top = 4.dp)
                                            .clip(RoundedCornerShape(12.dp))
                                            .border(1.5.dp, Color(0xFF38BDF8).copy(alpha = 0.7f), RoundedCornerShape(12.dp))
                                            .background(Color.White)
                                            .clickable {
                                                zoomedBitmap = imageBitmap
                                                zoomedTitle = directive.title
                                            }
                                    ) {
                                        Image(
                                            bitmap = imageBitmap,
                                            contentDescription = directive.title,
                                            contentScale = ContentScale.FillWidth,
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .heightIn(max = 260.dp)
                                        )
                                        Surface(
                                            color = Color(0xCC0F172A),
                                            shape = RoundedCornerShape(8.dp),
                                            modifier = Modifier
                                                .align(Alignment.BottomStart)
                                                .padding(8.dp)
                                        ) {
                                            Text(
                                                text = "🔍 اضغط لتكبير الصورة",
                                                color = Color(0xFF38BDF8),
                                                fontSize = 10.5.sp,
                                                fontWeight = FontWeight.Black,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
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
    }

    if (zoomedBitmap != null) {
        Dialog(
            onDismissRequest = { zoomedBitmap = null },
            properties = DialogProperties(usePlatformDefaultWidth = false)
        ) {
            Surface(
                color = Color(0xF2020617),
                modifier = Modifier
                    .fillMaxSize()
                    .clickable { zoomedBitmap = null }
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(16.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = zoomedTitle.ifBlank { "معاينة الصورة المرفقة" },
                            color = Color.White,
                            fontWeight = FontWeight.Black,
                            fontSize = 15.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        Button(
                            onClick = { zoomedBitmap = null },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEF4444)),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Text("إغلاق ✕", color = Color.White, fontWeight = FontWeight.Black, fontSize = 12.sp)
                        }
                    }
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = Color.White,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Image(
                            bitmap = zoomedBitmap!!,
                            contentDescription = zoomedTitle,
                            contentScale = ContentScale.Fit,
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(max = 560.dp)
                                .padding(4.dp)
                        )
                    }
                }
            }
        }
    }
}

/**
 * Urgent Homework Banner with Interactive Emerald Glow Border & Hot Badge 🔥
 */
@Composable
fun UrgentHomeworkCenter(
    assignments: List<AssignmentEntity>,
    onToggleComplete: (AssignmentEntity) -> Unit
) {
    // Infinite glow pulse transition
    val infiniteTransition = rememberInfiniteTransition(label = "emerald_glow")
    val glowAlpha by infiniteTransition.animateFloat(
        initialValue = 0.5f,
        targetValue = 1.0f,
        animationSpec = infiniteRepeatable(
            animation = tween(1400, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "glow_alpha"
    )

    val emeraldBrush = Brush.linearGradient(
        colors = listOf(
            Color(0xFF10B981).copy(alpha = glowAlpha),
            Color(0xFF059669),
            Color(0xFF34D399).copy(alpha = glowAlpha),
            Color(0xFF10B981)
        )
    )

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(12.dp, shape = RoundedCornerShape(20.dp), spotColor = Color(0xFF10B981).copy(alpha = 0.4f))
            .border(width = 2.dp, brush = emeraldBrush, shape = RoundedCornerShape(20.dp)),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(
            containerColor = Color(0xFFF0FDF4) // Light emerald surface
        )
    ) {
        Column(modifier = Modifier.padding(18.dp)) {
            // Header: Hot Badge and Counter
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    color = Color(0xFFDC2626),
                    shape = RoundedCornerShape(12.dp),
                    shadowElevation = 4.dp
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "واجب جديد عاجل 🔥",
                            color = Color.White,
                            fontWeight = FontWeight.Black,
                            fontSize = 11.sp
                        )
                    }
                }

                Surface(
                    color = Color(0xFF10B981).copy(alpha = 0.15f),
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Text(
                        text = "${assignments.size} مهام مطلوبة",
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF065F46)
                    )
                }
            }

            Spacer(Modifier.height(12.dp))

            // Carousel or List of Hot Assignments
            var zoomedHwBitmap by remember { mutableStateOf<ImageBitmap?>(null) }
            var zoomedHwTitle by remember { mutableStateOf("") }

            assignments.take(3).forEach { assignment ->
                val (cleanDesc, hwImgBase64) = remember(assignment.id, assignment.description) {
                    com.school.system.utils.EmbeddedImageHelper.splitTextAndImageBase64(assignment.description)
                }
                val hwBitmap = remember(assignment.id, hwImgBase64) {
                    com.school.system.utils.EmbeddedImageHelper.decodeBase64ToImageBitmap(hwImgBase64)
                }
                Surface(
                    color = Color.White,
                    shape = RoundedCornerShape(14.dp),
                    shadowElevation = 2.dp,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp)
                ) {
                    Column(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Surface(
                                        color = if (assignment.isPrivateTutoring) Color(0xFF8B5CF6) else Color(0xFF059669),
                                        shape = RoundedCornerShape(6.dp)
                                    ) {
                                        Text(
                                            text = if (assignment.isPrivateTutoring) "تقوية خاصة ⭐" else assignment.subjectName.ifEmpty { "واجب مدرسي" },
                                            color = Color.White,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                        )
                                    }
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        text = "تسليم: ${assignment.dueDateString.ifEmpty { "اليوم" }}",
                                        fontSize = 11.sp,
                                        color = Color(0xFFD97706),
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    text = assignment.title,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 14.sp,
                                    color = Color(0xFF0F172A),
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                                if (cleanDesc.isNotBlank()) {
                                    Text(
                                        text = cleanDesc,
                                        fontSize = 11.5.sp,
                                        color = Color(0xFF475569),
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }

                            IconButton(
                                onClick = { onToggleComplete(assignment) },
                                colors = IconButtonDefaults.iconButtonColors(contentColor = Color(0xFF10B981))
                            ) {
                                Icon(
                                    Icons.Default.CheckCircleOutline,
                                    contentDescription = "إنجاز الواجب",
                                    modifier = Modifier.size(26.dp)
                                )
                            }
                        }

                        if (hwBitmap != null) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 8.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .border(1.dp, Color(0xFF10B981).copy(alpha = 0.5f), RoundedCornerShape(10.dp))
                                    .clickable {
                                        zoomedHwBitmap = hwBitmap
                                        zoomedHwTitle = assignment.title
                                    }
                            ) {
                                Image(
                                    bitmap = hwBitmap,
                                    contentDescription = assignment.title,
                                    contentScale = ContentScale.FillWidth,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .heightIn(max = 200.dp)
                                )
                                Surface(
                                    color = Color(0xCC064E3B),
                                    shape = RoundedCornerShape(8.dp),
                                    modifier = Modifier
                                        .align(Alignment.BottomStart)
                                        .padding(6.dp)
                                ) {
                                    Text(
                                        text = "🔍 اضغط لتكبير صورة التحضير",
                                        color = Color.White,
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Black,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (zoomedHwBitmap != null) {
                Dialog(
                    onDismissRequest = { zoomedHwBitmap = null },
                    properties = DialogProperties(usePlatformDefaultWidth = false)
                ) {
                    Surface(
                        color = Color(0xF2020617),
                        modifier = Modifier
                            .fillMaxSize()
                            .clickable { zoomedHwBitmap = null }
                    ) {
                        Column(
                            modifier = Modifier.fillMaxSize().padding(16.dp),
                            verticalArrangement = Arrangement.Center,
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = zoomedHwTitle.ifBlank { "صورة التحضير" },
                                    color = Color.White,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 15.sp,
                                    modifier = Modifier.weight(1f)
                                )
                                Button(
                                    onClick = { zoomedHwBitmap = null },
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEF4444)),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Text("إغلاق ✕", color = Color.White, fontWeight = FontWeight.Black, fontSize = 12.sp)
                                }
                            }
                            Surface(shape = RoundedCornerShape(14.dp), color = Color.White, modifier = Modifier.fillMaxWidth()) {
                                Image(
                                    bitmap = zoomedHwBitmap!!,
                                    contentDescription = zoomedHwTitle,
                                    contentScale = ContentScale.Fit,
                                    modifier = Modifier.fillMaxWidth().heightIn(max = 560.dp).padding(4.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Parent Guardian Attendance Hub Card (متابعة ولي أمر الطالب 👨‍👩‍👧‍👦)
 */
@Composable
fun ParentGuardianAttendanceHubCard(
    attendanceList: List<AttendanceEntity>,
    onClick: () -> Unit,
    compact: Boolean = false,
    onToggleCompact: () -> Unit = {}
) {
    val absentRecords = attendanceList.filter { it.status.equals("absent", ignoreCase = true) || it.status == "غياب" }
    val totalAbsentDays = absentRecords.map { it.dateString }.distinct().filter { it.isNotBlank() }.size
    val totalAbsentPeriods = absentRecords.size

    Card(
        onClick = onClick,
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = androidx.compose.foundation.BorderStroke(1.dp, if (totalAbsentDays > 0) Color(0xFFFCA5A5) else Color(0xFFE2E8F0)),
        elevation = CardDefaults.cardElevation(defaultElevation = 3.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        if (compact) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 9.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(
                    color = Color(0xFF0284C7).copy(alpha = 0.15f),
                    shape = CircleShape,
                    modifier = Modifier.size(34.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(Icons.Default.FamilyRestroom, contentDescription = null, tint = Color(0xFF0284C7), modifier = Modifier.size(19.dp))
                    }
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text("متابعة ولي الأمر", fontWeight = FontWeight.Black, fontSize = 13.sp)
                    Text(if (totalAbsentDays == 0) "السجل منضبط" else "$totalAbsentDays أيام غياب • $totalAbsentPeriods حصص", fontSize = 10.sp, color = Color.Gray)
                }
                IconButton(onClick = onToggleCompact, modifier = Modifier.size(34.dp)) {
                    Icon(Icons.Default.UnfoldMore, contentDescription = "توسيع الودجت", tint = Color(0xFF0284C7))
                }
            }
        } else Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Surface(
                        color = Color(0xFF0284C7).copy(alpha = 0.15f),
                        shape = CircleShape,
                        modifier = Modifier.size(38.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Default.FamilyRestroom,
                                contentDescription = null,
                                tint = Color(0xFF0284C7),
                                modifier = Modifier.size(22.dp)
                            )
                        }
                    }
                    Spacer(Modifier.width(10.dp))
                    Column {
                        Text("متابعة ولي أمر الطالب 👨‍👩‍👧‍👦", fontWeight = FontWeight.Black, fontSize = 14.sp)
                        Text("سجل غيابات الحصص والانضباط الدراسي", fontSize = 11.sp, color = Color.Gray)
                    }
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(
                    color = if (totalAbsentDays == 0) Color(0xFFD1FAE5) else Color(0xFFFEE2E2),
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Text(
                        text = if (totalAbsentDays == 0) "ملتزم وممتاز 🌟" else "$totalAbsentDays أيام غياب ⚠️",
                        color = if (totalAbsentDays == 0) Color(0xFF065F46) else Color(0xFF991B1B),
                        fontWeight = FontWeight.Bold,
                        fontSize = 11.sp,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
                IconButton(onClick = onToggleCompact, modifier = Modifier.size(34.dp)) {
                    Icon(Icons.Default.UnfoldLess, contentDescription = "تصغير الودجت", tint = Color(0xFF0284C7))
                }
                }
            }

            Spacer(Modifier.height(12.dp))

            // Quick Info Strip
            Surface(
                color = Color(0xFFF8FAFC),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "مجموع الحصص الفائتة: $totalAbsentPeriods حصة",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF334155)
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("عرض تفاصيل الحصص", fontSize = 11.sp, color = Color(0xFF0284C7), fontWeight = FontWeight.Bold)
                        Spacer(Modifier.width(4.dp))
                        Icon(Icons.Default.ChevronRight, contentDescription = null, tint = Color(0xFF0284C7), modifier = Modifier.size(16.dp))
                    }
                }
            }
        }
    }
}

/**
 * Class Timetable & Lessons Viewer Hub Card (جدول دروس الشعبة الأسبوعي والتوقيتات 📅)
 */
@Composable
fun StudentScheduleViewerCard(
    onClick: () -> Unit,
    compact: Boolean = false,
    onToggleCompact: () -> Unit = {}
) {
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFF1E293B)), // Modern dark slate
        modifier = Modifier.fillMaxWidth(),
        elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
    ) {
        Row(
            modifier = Modifier.padding(18.dp).fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            if (compact) {
                Icon(Icons.Default.CalendarMonth, contentDescription = null, tint = Color(0xFF38BDF8), modifier = Modifier.size(25.dp))
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text("الجدول اليومي", color = Color.White, fontWeight = FontWeight.Black, fontSize = 13.sp)
                    Text("الحصص والتوقيتات الأسبوعية", color = Color(0xFF94A3B8), fontSize = 10.sp)
                }
                IconButton(onClick = onToggleCompact, modifier = Modifier.size(34.dp)) {
                    Icon(Icons.Default.UnfoldMore, contentDescription = "توسيع الودجت", tint = Color(0xFF38BDF8))
                }
                return@Card
            }
            Column(modifier = Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Surface(
                        color = Color(0xFF38BDF8),
                        shape = RoundedCornerShape(6.dp)
                    ) {
                        Text(
                            text = "الجدول اليومي 📅",
                            color = Color(0xFF0F172A),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Black,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                    Spacer(Modifier.width(8.dp))
                    Text(
                        "جدول دروس الشعبة والتوقيتات",
                        color = Color.White,
                        fontWeight = FontWeight.Black,
                        fontSize = 14.sp
                    )
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    "استعراض جدول الحصص اليومية والأسبوعية وتوزيع المواد والتوقيتات المعتمدة",
                    color = Color(0xFF94A3B8),
                    fontSize = 11.sp
                )
            }
            Spacer(Modifier.width(12.dp))
            Surface(
                color = Color(0xFF0284C7),
                shape = CircleShape,
                modifier = Modifier.size(42.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        Icons.Default.CalendarMonth,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
            IconButton(onClick = onToggleCompact, modifier = Modifier.size(34.dp)) {
                Icon(Icons.Default.UnfoldLess, contentDescription = "تصغير الودجت", tint = Color(0xFF38BDF8))
            }
        }
    }
}

@Composable
fun SubjectCard(subject: SubjectEntity, onClick: () -> Unit) {
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        border = androidx.compose.foundation.BorderStroke(0.5.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(subject.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
            Text(subject.teacherName, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.secondary)
            Spacer(modifier = Modifier.height(12.dp))
            Text(
                text = "المهمة القادمة:",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.primary
            )
            Text(
                text = subject.lastAssignment ?: "لا توجد مهام",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(modifier = Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    Icons.Default.Star,
                    contentDescription = null,
                    modifier = Modifier.size(12.dp),
                    tint = Color(0xFFFFB300)
                )
                Spacer(modifier = Modifier.width(4.dp))
                Text("الدرجة: ${subject.lastGrade ?: "N/A"}", style = MaterialTheme.typography.labelSmall)
            }
        }
    }
}

@Composable
fun MotivationalCard() {
    val quotes = listOf(
        "النجاح هو مجموع جهود صغيرة تتكرر يوماً بعد يوم.",
        "ابدأ من حيث أنت، واستخدم ما لديك، وافعل ما تستطيع.",
        "كلما اجتهدت أكثر، كلما شعرت بسعادة أكبر عند النجاح.",
        "لا تتوقف عندما تتعب، توقف عندما تنتهي.",
        "آمن بنفسك وبكل ما أنت عليه، واعلم أن هناك شيئاً بداخلك أعظم من أي عائق."
    )
    val quote = remember { quotes.random() }

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primary),
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    Icons.Default.FormatQuote,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.8f),
                    modifier = Modifier.size(20.dp)
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "بطاقة التحفيز اليومية",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.85f),
                    fontWeight = FontWeight.Bold
                )
            }
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = quote,
                style = MaterialTheme.typography.bodyLarge,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onPrimary,
                lineHeight = 26.sp
            )
        }
    }
}
