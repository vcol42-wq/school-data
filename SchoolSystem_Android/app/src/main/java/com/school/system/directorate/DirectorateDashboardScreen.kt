package com.school.system.directorate

import android.content.Intent
import android.widget.Toast
import androidx.compose.animation.animateColor
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.school.system.utils.RoleManager
import kotlinx.coroutines.launch

private enum class DirectorateTab(val title: String) {
    SCHOOLS("🏫 المدارس"),
    URGENT_BALANCE("🚨 الحاجة الماسة"),
    STAFF_QUOTAS("👨‍🏫 الأنصبة"),
    AUTO_SETTLEMENT("⚡ التسوية الآلية"),
    STATISTICS("📊 الإحصاءات")
}

private enum class SubjectFilter(val label: String) {
    ALL("الكل"),
    URGENT("🚨 حاجة ماسة"),
    VACANCY("📉 شاغر"),
    SURPLUS("📈 فائض"),
    BALANCED("✅ مكتفية")
}

private enum class StaffFilter(val label: String) {
    ALL("الكل"),
    TEACHING("تدريسي"),
    SPARE("فائض نصاب"),
    ADMIN_EXCUSED("إدارة / أعذار / إجازات")
}

@Composable
fun DirectorateDashboardScreen(
    onLogoutToRoleSelection: () -> Unit,
    onRequireReLogin: () -> Unit = onLogoutToRoleSelection
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()

    var cloudResult by remember { mutableStateOf(DirectorateCloudRepository.loadCachedResult(context)) }
    var isRefreshing by remember { mutableStateOf(false) }
    var errorBanner by remember { mutableStateOf<String?>(null) }

    var activeTab by remember { mutableStateOf(DirectorateTab.SCHOOLS) }
    var selectedDistrictFilter by remember { mutableStateOf("ALL") }
    var searchQuery by remember { mutableStateOf("") }
    var subjectFilter by remember { mutableStateOf(SubjectFilter.ALL) }
    var staffFilter by remember { mutableStateOf(StaffFilter.ALL) }
    var selectedSchoolForDetail by remember { mutableStateOf<DirectorateSchoolItem?>(null) }
    var showLogoutConfirm by remember { mutableStateOf(false) }
    var approvedProposalIds by remember { mutableStateOf(setOf<String>()) }

    fun refreshFromCloud() {
        val pin = DirectorateCloudRepository.getSavedPin(context)
        if (pin.isBlank()) {
            onLogoutToRoleSelection()
            return
        }
        scope.launch {
            isRefreshing = true
            errorBanner = null
            val res = DirectorateCloudRepository.fetchStaffingFromCloud(context, pin)
            isRefreshing = false
            if (res.authorized) {
                cloudResult = res
            } else if (res.revoked) {
                DirectorateCloudRepository.clearSession(context)
                Toast.makeText(
                    context,
                    res.error ?: "تم تغيير كود فريق الملاك من سطح المكتب — أدخل الكود الجديد.",
                    Toast.LENGTH_LONG
                ).show()
                onRequireReLogin()
            } else {
                errorBanner = res.error ?: "تعذر تحديث البيانات من السحابة."
            }
        }
    }

    LaunchedEffect(Unit) {
        // Guarantee complete isolation: stop any running school SyncService immediately
        try {
            context.stopService(Intent(context, com.school.system.data.SyncService::class.java))
        } catch (_: Exception) {}
        refreshFromCloud()
    }

    val allLoadedSchools = cloudResult?.schools.orEmpty()
    val scopeLevel = cloudResult?.scopeLevel ?: "national"
    val districtChips = remember(allLoadedSchools, scopeLevel) {
        if (scopeLevel == "district") emptyList()
        else allLoadedSchools
            .mapNotNull { sc ->
                val key = sc.districtCode.ifBlank { sc.district.trim() }
                val label = sc.district.ifBlank { sc.districtCode }
                if (key.isNotBlank()) key to label else null
            }
            .distinctBy { it.first }
            .sortedBy { it.second }
    }
    val schools = remember(allLoadedSchools, selectedDistrictFilter, scopeLevel) {
        if (scopeLevel == "district" || selectedDistrictFilter == "ALL") allLoadedSchools
        else allLoadedSchools.filter {
            it.districtCode.equals(selectedDistrictFilter, ignoreCase = true) ||
                it.district.trim() == selectedDistrictFilter
        }
    }
    val poolLabel = cloudResult?.label?.ifBlank {
        DirectorateCloudRepository.getSavedPool(context)?.labelAr ?: "بوابة إدارة الملاك"
    } ?: (DirectorateCloudRepository.getSavedPool(context)?.labelAr ?: "بوابة إدارة الملاك")

    val totalTeachers = remember(schools) { schools.sumOf { it.teachersTotal } }
    val totalSurplusSubjects = remember(schools) { schools.sumOf { it.surplusSubjectsCount } }
    val totalVacancySubjects = remember(schools) { schools.sumOf { it.vacancySubjectsCount } }
    val totalUrgentSchools = remember(schools) { schools.count { it.hasUrgentNeed } }
    val totalUrgentLessons = remember(schools) { schools.sumOf { it.urgentUnassignedLessons } }

    val settlementPlan = remember(schools) {
        DirectorateCloudRepository.generateAutoSettlementPlan(schools)
    }
    val aggregatedStats = remember(schools) {
        DirectorateCloudRepository.aggregateStatistics(schools)
    }

    // Smooth pulsing crimson animation for Urgent-Need cards & schools
    val infiniteTransition = rememberInfiniteTransition(label = "urgentPulse")
    val pulsingBorderColor by infiniteTransition.animateColor(
        initialValue = Color(0xFFEF4444),
        targetValue = Color(0xFF7F1D1D),
        animationSpec = infiniteRepeatable(
            animation = tween(950, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "urgentBorder"
    )
    val pulsingBgColor by infiniteTransition.animateColor(
        initialValue = Color(0xFF2B1118),
        targetValue = Color(0xFF1A0D14),
        animationSpec = infiniteRepeatable(
            animation = tween(950, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "urgentBg"
    )

    val q = searchQuery.trim().lowercase()

    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xFF08111D))
        ) {
            // ==================== EXECUTIVE TOP HEADER ====================
            Surface(
                color = Color(0xFF0E1B2B),
                shadowElevation = 6.dp
            ) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    text = poolLabel,
                                    color = Color.White,
                                    fontSize = 16.sp,
                                    fontWeight = FontWeight.Black,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Spacer(modifier = Modifier.height(2.dp))
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Surface(
                                    color = Color(0x1F22D3EE),
                                    shape = RoundedCornerShape(8.dp),
                                    border = BorderStroke(1.dp, Color(0x4422D3EE))
                                ) {
                                    Text(
                                        text = if (cloudResult?.fromCache == true) "📶 نسخة محفوظة • قراءة فقط 🔒" else "☁️ سحابة مباشرة • قراءة فقط 🔒",
                                        color = Color(0xFF67E8F9),
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                                    )
                                }
                                if (totalUrgentSchools > 0) {
                                    Surface(
                                        color = Color(0x33EF4444),
                                        shape = RoundedCornerShape(8.dp),
                                        border = BorderStroke(1.dp, pulsingBorderColor)
                                    ) {
                                        Text(
                                            text = "🚨 $totalUrgentSchools مدرسة بحاجة ماسة",
                                            color = Color(0xFFFCA5A5),
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                                        )
                                    }
                                }
                            }
                            if (districtChips.size > 1) {
                                Spacer(modifier = Modifier.height(6.dp))
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    val allSelected = selectedDistrictFilter == "ALL"
                                    Surface(
                                        onClick = { selectedDistrictFilter = "ALL" },
                                        shape = RoundedCornerShape(10.dp),
                                        color = if (allSelected) Color(0xFF0284C7) else Color(0xFF1E293B),
                                        border = BorderStroke(1.dp, if (allSelected) Color(0xFF38BDF8) else Color(0xFF334155))
                                    ) {
                                        Text(
                                            text = "كافة الأقسام (${allLoadedSchools.size})",
                                            color = Color.White,
                                            fontSize = 10.5.sp,
                                            fontWeight = FontWeight.Black,
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                        )
                                    }
                                    districtChips.forEach { (code, distName) ->
                                        val isSel = selectedDistrictFilter == code
                                        val cnt = allLoadedSchools.count {
                                            it.districtCode.equals(code, ignoreCase = true) || it.district.trim() == code
                                        }
                                        Surface(
                                            onClick = { selectedDistrictFilter = if (isSel) "ALL" else code },
                                            shape = RoundedCornerShape(10.dp),
                                            color = if (isSel) Color(0xFF059669) else Color(0xFF1E293B),
                                            border = BorderStroke(1.dp, if (isSel) Color(0xFF34D399) else Color(0xFF334155))
                                        ) {
                                            Text(
                                                text = "$distName ($cnt)",
                                                color = Color.White,
                                                fontSize = 10.5.sp,
                                                fontWeight = FontWeight.Bold,
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconButton(
                                onClick = { refreshFromCloud() },
                                enabled = !isRefreshing
                            ) {
                                if (isRefreshing) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(20.dp),
                                        color = Color(0xFF22D3EE),
                                        strokeWidth = 2.dp
                                    )
                                } else {
                                    Icon(
                                        imageVector = Icons.Default.Refresh,
                                        contentDescription = "تحديث",
                                        tint = Color(0xFF38BDF8)
                                    )
                                }
                            }
                            IconButton(onClick = { showLogoutConfirm = true }) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Filled.ExitToApp,
                                    contentDescription = "تبديل البوابة",
                                    tint = Color(0xFFF87171)
                                )
                            }
                        }
                    }

                    // ==================== 5 KPI SUMMARY STRIP ====================
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 12.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        KpiChip("🏫 المدارس", schools.size.toString(), Color(0xFF38BDF8), Color(0xFF13263B))
                        KpiChip("👨‍🏫 الكادر (عدا المدير)", totalTeachers.toString(), Color(0xFFA78BFA), Color(0xFF1E1B3A))
                        KpiChip("📈 مواد فائض", totalSurplusSubjects.toString(), Color(0xFF34D399), Color(0xFF0E2B26))
                        KpiChip("📉 مواد شاغر", totalVacancySubjects.toString(), Color(0xFFFBBF24), Color(0xFF2B2210))
                        KpiChip(
                            title = "🚨 حاجة ماسة",
                            value = if (totalUrgentLessons > 0) "$totalUrgentLessons حصة" else "0",
                            accent = if (totalUrgentLessons > 0) Color(0xFFF87171) else Color(0xFF94A3B8),
                            bg = if (totalUrgentLessons > 0) pulsingBgColor else Color(0xFF162030),
                            borderOverride = if (totalUrgentLessons > 0) pulsingBorderColor else null
                        )
                    }

                    // ==================== 4 MAIN TABS ====================
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        DirectorateTab.values().forEach { tab ->
                            val selected = activeTab == tab
                            val countSuffix = when (tab) {
                                DirectorateTab.SCHOOLS -> " (${schools.size})"
                                DirectorateTab.URGENT_BALANCE -> if (totalUrgentSchools > 0) " ($totalUrgentSchools 🚨)" else ""
                                DirectorateTab.STAFF_QUOTAS -> " ($totalTeachers)"
                                DirectorateTab.AUTO_SETTLEMENT -> " (${settlementPlan.proposals.size})"
                                DirectorateTab.STATISTICS -> if (aggregatedStats.outOfSpecTeachers.isNotEmpty()) " (${aggregatedStats.outOfSpecTeachers.size})" else ""
                            }
                            Surface(
                                onClick = { activeTab = tab },
                                shape = RoundedCornerShape(12.dp),
                                color = if (selected) Color(0xFF0891B2) else Color(0xFF162436),
                                border = BorderStroke(
                                    1.dp,
                                    if (selected) Color(0xFF22D3EE) else Color(0xFF243447)
                                )
                            ) {
                                Text(
                                    text = "${tab.title}$countSuffix",
                                    color = if (selected) Color.White else Color(0xFFCBD5E1),
                                    fontWeight = if (selected) FontWeight.ExtraBold else FontWeight.Bold,
                                    fontSize = 12.sp,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                                )
                            }
                        }
                    }
                }
            }

            // Error notice if offline or refresh failed
            if (!errorBanner.isNullOrBlank()) {
                Surface(
                    color = Color(0x2AEF4444),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, Color(0xFFEF4444))
                ) {
                    Text(
                        text = errorBanner!!,
                        color = Color(0xFFFCA5A5),
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)
                    )
                }
            }

            // Search Bar
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                singleLine = true,
                placeholder = {
                    Text(
                        text = when (activeTab) {
                            DirectorateTab.SCHOOLS -> "ابحث باسم المدرسة أو المدير..."
                            DirectorateTab.URGENT_BALANCE -> "ابحث باسم المادة أو المدرسة..."
                            DirectorateTab.STAFF_QUOTAS -> "ابحث باسم المدرس أو الرمز STF- أو المادة..."
                            DirectorateTab.AUTO_SETTLEMENT -> "ابحث في مقترحات التسوية (مدرسة / مادة / أستاذ)..."
                            DirectorateTab.STATISTICS -> "ابحث في الإحصاءات أو المدرسين خارج اختصاصهم..."
                        },
                        color = Color(0xFF64748B),
                        fontSize = 12.sp
                    )
                },
                leadingIcon = {
                    Icon(Icons.Default.Search, contentDescription = null, tint = Color(0xFF38BDF8), modifier = Modifier.size(18.dp))
                },
                trailingIcon = {
                    if (searchQuery.isNotBlank()) {
                        IconButton(onClick = { searchQuery = "" }) {
                            Icon(Icons.Default.Close, contentDescription = "مسح", tint = Color(0xFF94A3B8), modifier = Modifier.size(18.dp))
                        }
                    }
                },
                textStyle = LocalTextStyle.current.copy(color = Color.White, fontSize = 13.sp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = Color(0xFF22D3EE),
                    unfocusedBorderColor = Color(0xFF1E293B),
                    focusedContainerColor = Color(0xFF0E1A2A),
                    unfocusedContainerColor = Color(0xFF0E1A2A)
                ),
                shape = RoundedCornerShape(14.dp)
            )

            // ==================== MAIN TAB CONTENT ====================
            if (isRefreshing && schools.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        CircularProgressIndicator(color = Color(0xFF22D3EE))
                        Spacer(modifier = Modifier.height(10.dp))
                        Text("جاري جلب بيانات الملاك من السحابة...", color = Color(0xFF94A3B8), fontSize = 13.sp)
                    }
                }
            } else if (schools.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text(
                        text = "لا توجد مدارس مرتبطة بهذا الحوض حالياً.",
                        color = Color(0xFF94A3B8),
                        fontWeight = FontWeight.Bold
                    )
                }
            } else {
                when (activeTab) {
                    DirectorateTab.SCHOOLS -> {
                        val filteredSchools = remember(schools, q) {
                            if (q.isBlank()) schools else schools.filter {
                                it.schoolName.lowercase().contains(q) ||
                                    it.managerName.lowercase().contains(q) ||
                                    it.directorate.lowercase().contains(q)
                            }
                        }
                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            items(filteredSchools, key = { it.schoolId.ifBlank { it.schoolName } }) { school ->
                                SchoolOverviewCard(
                                    school = school,
                                    pulsingBorderColor = pulsingBorderColor,
                                    pulsingBgColor = pulsingBgColor,
                                    onClick = { selectedSchoolForDetail = school }
                                )
                            }
                            item { Spacer(modifier = Modifier.height(18.dp)) }
                        }
                    }

                    DirectorateTab.URGENT_BALANCE -> {
                        val allRows = remember(schools, q, subjectFilter) {
                            schools.flatMap { sch ->
                                sch.subjects.map { sub -> sch to sub }
                            }.filter { (sch, sub) ->
                                val matchesText = q.isBlank() ||
                                    sch.schoolName.lowercase().contains(q) ||
                                    sub.subject.lowercase().contains(q)
                                val matchesFilter = when (subjectFilter) {
                                    SubjectFilter.ALL -> true
                                    SubjectFilter.URGENT -> sub.urgentNeed || sub.unassignedLessons > 0
                                    SubjectFilter.VACANCY -> sub.status == "vacancy"
                                    SubjectFilter.SURPLUS -> sub.status == "surplus"
                                    SubjectFilter.BALANCED -> sub.status == "balanced"
                                }
                                matchesText && matchesFilter
                            }.sortedWith(
                                compareByDescending<Pair<DirectorateSchoolItem, DirectorateSubjectItem>> { it.second.urgentNeed }
                                    .thenByDescending { it.second.unassignedLessons }
                                    .thenBy { if (it.second.status == "vacancy") 0 else if (it.second.status == "surplus") 1 else 2 }
                                    .thenBy { it.first.schoolName }
                            )
                        }

                        Column(modifier = Modifier.fillMaxSize()) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState())
                                    .padding(horizontal = 12.dp, vertical = 4.dp),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                SubjectFilter.values().forEach { f ->
                                    FilterPill(
                                        label = f.label,
                                        selected = subjectFilter == f,
                                        onClick = { subjectFilter = f }
                                    )
                                }
                            }

                            LazyColumn(
                                modifier = Modifier.fillMaxSize(),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                if (allRows.isEmpty()) {
                                    item {
                                        EmptyTabNotice("لا توجد مواد مطابقة للفلتر المحدد حالياً.")
                                    }
                                } else {
                                    items(allRows) { (school, sub) ->
                                        SubjectBalanceRowCard(
                                            school = school,
                                            sub = sub,
                                            pulsingBorderColor = pulsingBorderColor,
                                            pulsingBgColor = pulsingBgColor
                                        )
                                    }
                                }
                                item { Spacer(modifier = Modifier.height(18.dp)) }
                            }
                        }
                    }

                    DirectorateTab.STAFF_QUOTAS -> {
                        val staffRows = remember(schools, q, staffFilter) {
                            schools.flatMap { sch ->
                                sch.staff.map { st -> sch to st }
                            }.filter { (sch, st) ->
                                val matchesText = q.isBlank() ||
                                    st.name.lowercase().contains(q) ||
                                    st.staffCode.lowercase().contains(q) ||
                                    st.actualSubject.lowercase().contains(q) ||
                                    st.specialization.lowercase().contains(q) ||
                                    sch.schoolName.lowercase().contains(q)
                                val matchesFilter = when (staffFilter) {
                                    StaffFilter.ALL -> true
                                    StaffFilter.TEACHING -> st.countsInSubject
                                    StaffFilter.SPARE -> st.countsInSubject && st.diffHours >= 4
                                    StaffFilter.ADMIN_EXCUSED -> !st.countsInSubject
                                }
                                matchesText && matchesFilter
                            }
                        }

                        Column(modifier = Modifier.fillMaxSize()) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState())
                                    .padding(horizontal = 12.dp, vertical = 4.dp),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                StaffFilter.values().forEach { f ->
                                    FilterPill(
                                        label = f.label,
                                        selected = staffFilter == f,
                                        onClick = { staffFilter = f }
                                    )
                                }
                            }

                            LazyColumn(
                                modifier = Modifier.fillMaxSize(),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                if (staffRows.isEmpty()) {
                                    item {
                                        EmptyTabNotice("لا توجد قيود كادر مطابقة للبحث.")
                                    }
                                } else {
                                    items(staffRows) { (school, st) ->
                                        StaffQuotaCard(schoolName = school.schoolName, staff = st)
                                    }
                                }
                                item { Spacer(modifier = Modifier.height(18.dp)) }
                            }
                        }
                    }

                    DirectorateTab.AUTO_SETTLEMENT -> {
                        val filteredProposals = remember(settlementPlan, q) {
                            if (q.isBlank()) settlementPlan.proposals else settlementPlan.proposals.filter { p ->
                                p.teacherName.lowercase().contains(q) ||
                                    p.subject.lowercase().contains(q) ||
                                    p.sourceSchoolName.lowercase().contains(q) ||
                                    p.targetSchoolName.lowercase().contains(q)
                            }
                        }
                        val filteredUnresolved = remember(settlementPlan, q) {
                            if (q.isBlank()) settlementPlan.unresolvedVacancies else settlementPlan.unresolvedVacancies.filter { u ->
                                u.schoolName.lowercase().contains(q) || u.subject.lowercase().contains(q)
                            }
                        }

                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            item {
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = Color(0xFF0E2235),
                                    border = BorderStroke(1.dp, Color(0xFF1D4E6E))
                                ) {
                                    Column(
                                        modifier = Modifier.padding(12.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Text(
                                            text = "⚖️ محرك التسوية الآلية وسدّ الشواغر (حسب الضوابط الوزارية)",
                                            color = Color(0xFF38BDF8),
                                            fontWeight = FontWeight.ExtraBold,
                                            fontSize = 12.5.sp
                                        )
                                        Text(
                                            text = "الأولوية 1: الحاجة الماسة بلا أستاذ ← الأولوية 2: المسدود مؤقتاً من اختصاص آخر ← الأولوية 3: عجز النصاب • الأحدث مباشرة أولاً • حظر الكادر النسوي على المسائي.",
                                            color = Color(0xFFCBD5E1),
                                            fontSize = 11.sp,
                                            lineHeight = 16.sp
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            MiniStatPill("المقترحات: ${settlementPlan.proposals.size}", Color(0xFF22D3EE))
                                            MiniStatPill("حاجات ماسة تُغطى: ${settlementPlan.coveredUrgentCount}", Color(0xFF34D399))
                                            MiniStatPill("الحصص: ${settlementPlan.totalHoursCovered}", Color(0xFFA78BFA))
                                        }
                                    }
                                }
                            }

                            if (filteredProposals.isEmpty()) {
                                item {
                                    EmptyTabNotice("لا توجد مقترحات نقل أو إكمال نصاب متاحة داخل هذا الحوض حالياً.")
                                }
                            } else {
                                items(filteredProposals, key = { it.id }) { proposal ->
                                    val isApproved = approvedProposalIds.contains(proposal.id)
                                    SettlementProposalCard(
                                        proposal = proposal,
                                        isApproved = isApproved,
                                        onToggleApprove = {
                                            approvedProposalIds = if (isApproved) {
                                                approvedProposalIds - proposal.id
                                            } else {
                                                approvedProposalIds + proposal.id
                                            }
                                        },
                                        onCopy = {
                                            val memo = DirectorateCloudRepository.buildProposalShareText(proposal, poolLabel)
                                            clipboard.setText(AnnotatedString(memo))
                                            Toast.makeText(context, "تم نسخ كتاب التسوية المقترح ✓", Toast.LENGTH_SHORT).show()
                                        },
                                        onShare = {
                                            val memo = DirectorateCloudRepository.buildProposalShareText(proposal, poolLabel)
                                            val intent = Intent(Intent.ACTION_SEND).apply {
                                                type = "text/plain"
                                                putExtra(Intent.EXTRA_TEXT, memo)
                                            }
                                            context.startActivity(Intent.createChooser(intent, "مشاركة مقترح التسوية"))
                                        }
                                    )
                                }
                            }

                            if (filteredUnresolved.isNotEmpty()) {
                                item {
                                    Text(
                                        text = "⚠️ شواغر لا يمكن سدّها داخلياً (${filteredUnresolved.size})",
                                        color = Color(0xFFFBBF24),
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 13.5.sp,
                                        modifier = Modifier.padding(top = 6.dp)
                                    )
                                }
                                items(filteredUnresolved) { item ->
                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = Color(0xFF241712),
                                        border = BorderStroke(1.dp, Color(0xFF92400E))
                                    ) {
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(12.dp),
                                            verticalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Text(
                                                text = "${item.schoolName} — ${item.subject}",
                                                color = Color.White,
                                                fontWeight = FontWeight.ExtraBold,
                                                fontSize = 13.sp
                                            )
                                            Text(
                                                text = "${item.priorityLabel} • العجز المتبقي: ${item.shortageHours} حصة",
                                                color = Color(0xFFFCD34D),
                                                fontSize = 11.5.sp,
                                                fontWeight = FontWeight.Bold
                                            )
                                            Text(
                                                text = item.reason,
                                                color = Color(0xFFCBD5E1),
                                                fontSize = 11.sp,
                                                lineHeight = 16.sp
                                            )
                                        }
                                    }
                                }
                            }

                            item { Spacer(modifier = Modifier.height(18.dp)) }
                        }
                    }

                    DirectorateTab.STATISTICS -> {
                        val filteredOutOfSpec = remember(aggregatedStats, q) {
                            if (q.isBlank()) aggregatedStats.outOfSpecTeachers
                            else aggregatedStats.outOfSpecTeachers.filter {
                                it.name.lowercase().contains(q) ||
                                    it.schoolName.lowercase().contains(q) ||
                                    it.originalSpecialization.lowercase().contains(q) ||
                                    it.taughtSubjects.any { s -> s.lowercase().contains(q) }
                            }
                        }

                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            // Top Executive Shareable Summary Card
                            item {
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = Color(0xFF0F2138),
                                    border = BorderStroke(1.2.dp, Color(0xFF38BDF8))
                                ) {
                                    Column(
                                        modifier = Modifier.padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = "📊 الملخص الإحصائي القيادي الشامل",
                                                    color = Color.White,
                                                    fontWeight = FontWeight.Black,
                                                    fontSize = 14.5.sp
                                                )
                                                Text(
                                                    text = "$poolLabel • ${aggregatedStats.schoolsCount} مدرسة",
                                                    color = Color(0xFF7DD3FC),
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                            Surface(
                                                onClick = {
                                                    val reportText = buildString {
                                                        appendLine("📊 التقرير الإحصائي — $poolLabel")
                                                        appendLine("🏫 المدارس: ${aggregatedStats.schoolsCount} | الشعب: ${aggregatedStats.totalSections} | صفوف خالية: ${aggregatedStats.totalVacantClassrooms}")
                                                        appendLine("🎓 إجمالي الطلبة: ${aggregatedStats.totalStudents} (الكثافة: ${aggregatedStats.avgStudentsPerSection} طالب/شعبة)")
                                                        appendLine("👨‍🏫 الكادر التدريسي: ${aggregatedStats.teachingStaffCount} (متوسط النصاب: ${aggregatedStats.avgTeacherQuota} حصة)")
                                                        appendLine("⚠️ يدرّسون خارج اختصاصهم: ${aggregatedStats.outOfSpecTeachers.size} مدرساً (${aggregatedStats.outOfSpecLessonsTotal} حصة)")
                                                        appendLine("📈 النتائج: ناجح ${aggregatedStats.passedStudentsCount} (${aggregatedStats.passRatePct}%) | مكمل ${aggregatedStats.makeupStudentsCount} | راسب ${aggregatedStats.failedStudentsCount}")
                                                        appendLine("📅 الغيابات: ${aggregatedStats.totalAbsencesRecorded} غياب | كثيرو الغياب (≥7 أيام): ${aggregatedStats.highAbsenceStudentsCount}")
                                                    }
                                                    clipboard.setText(AnnotatedString(reportText))
                                                    Toast.makeText(context, "تم نسخ التقرير الإحصائي بنجاح 📋", Toast.LENGTH_SHORT).show()
                                                },
                                                shape = RoundedCornerShape(10.dp),
                                                color = Color(0xFF0284C7)
                                            ) {
                                                Row(
                                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Icon(Icons.Default.ContentCopy, contentDescription = null, tint = Color.White, modifier = Modifier.size(14.dp))
                                                    Spacer(Modifier.width(4.dp))
                                                    Text("نسخ التقرير", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                                }
                                            }
                                        }

                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            KpiChip("إجمالي الطلبة", "${aggregatedStats.totalStudents}", Color(0xFF38BDF8), Color(0xFF0B192B))
                                            KpiChip("الكادر التدريسي", "${aggregatedStats.teachingStaffCount}", Color(0xFF818CF8), Color(0xFF151936))
                                            KpiChip("غير اختصاصهم", "${aggregatedStats.outOfSpecTeachers.size}", Color(0xFFFBBF24), Color(0xFF281E0A))
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            KpiChip(
                                                "نسبة النجاح",
                                                if (aggregatedStats.evaluatedStudentsCount > 0) "${aggregatedStats.passRatePct}%" else "—",
                                                Color(0xFF34D399),
                                                Color(0xFF0A241E)
                                            )
                                            KpiChip("رسوب/إكمال", "${aggregatedStats.failedStudentsCount + aggregatedStats.makeupStudentsCount}", Color(0xFFF87171), Color(0xFF2A1118))
                                            KpiChip("الغيابات", "${aggregatedStats.totalAbsencesRecorded}", Color(0xFFC084FC), Color(0xFF1F1233))
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            MiniStatPill("كثافة: ${aggregatedStats.avgStudentsPerSection}", Color(0xFF38BDF8))
                                            MiniStatPill("تغطية الجدول: ${aggregatedStats.scheduleCoveragePct}%", Color(0xFF34D399))
                                            MiniStatPill("كثيرو الغياب: ${aggregatedStats.highAbsenceStudentsCount}", Color(0xFFF472B6))
                                        }
                                    }
                                }
                            }

                            // Staff Breakdown + Per-Specialization Counts
                            item {
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = Color(0xFF101E2E),
                                    border = BorderStroke(1.dp, Color(0xFF1E3248))
                                ) {
                                    Column(
                                        modifier = Modifier.padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text(
                                            text = "👥 توزيع الملاك العام (${aggregatedStats.totalStaffAll} منتسب) والاختصاصات",
                                            color = Color.White,
                                            fontWeight = FontWeight.Black,
                                            fontSize = 13.5.sp
                                        )
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .horizontalScroll(rememberScrollState()),
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            MiniStatPill("تدريسي: ${aggregatedStats.teachingStaffCount}", Color(0xFF34D399))
                                            MiniStatPill("مديرون: ${aggregatedStats.principalCount}", Color(0xFF818CF8))
                                            MiniStatPill("معاونون: ${aggregatedStats.vicePrincipalCount}", Color(0xFF38BDF8))
                                            MiniStatPill("مرشدون: ${aggregatedStats.counselorCount}", Color(0xFFC084FC))
                                            MiniStatPill("إداريون: ${aggregatedStats.adminStaffCount}", Color(0xFF94A3B8))
                                            MiniStatPill("مجازون: ${aggregatedStats.onLeaveCount}", Color(0xFFF87171))
                                            MiniStatPill("منسبون: ${aggregatedStats.transferredOutCount}", Color(0xFFFB923C))
                                        }

                                        if (aggregatedStats.specializationCounts.isNotEmpty()) {
                                            HorizontalDivider(color = Color(0xFF1E3248))
                                            aggregatedStats.specializationCounts.take(15).forEach { sp ->
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Text(sp.subject, color = Color(0xFFE2E8F0), fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                        MiniStatPill("${sp.teachersCount} مدرس", Color(0xFF38BDF8))
                                                        if (sp.surplusCount > 0) MiniStatPill("فائض ${sp.surplusCount}", Color(0xFF34D399))
                                                        if (sp.vacancyCount > 0) MiniStatPill("شاغر ${sp.vacancyCount}", Color(0xFFFBBF24))
                                                        if (sp.urgentCount > 0) MiniStatPill("🚨 ${sp.urgentCount}", Color(0xFFF87171))
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }

                            // Out-of-Specialization Teaching List
                            item {
                                Text(
                                    text = "⚠️ مدرسون يدرّسون غير اختصاصهم الأصلي (${filteredOutOfSpec.size})",
                                    color = Color(0xFFFDE68A),
                                    fontWeight = FontWeight.Black,
                                    fontSize = 13.5.sp,
                                    modifier = Modifier.padding(top = 4.dp)
                                )
                            }

                            if (filteredOutOfSpec.isEmpty()) {
                                item {
                                    EmptyTabNotice("✓ لا توجد حالات تدريس خارج الاختصاص مسجلة حالياً ضمن هذا النطاق.")
                                }
                            } else {
                                items(filteredOutOfSpec) { item ->
                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = Color(0xFF231A0B),
                                        border = BorderStroke(1.dp, Color(0xFFB45309))
                                    ) {
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(12.dp),
                                            verticalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween
                                            ) {
                                                Text(item.name, color = Color.White, fontWeight = FontWeight.Black, fontSize = 13.sp)
                                                MiniStatPill("${item.outOfSpecLessons} حصة", Color(0xFFFBBF24))
                                            }
                                            Text(item.schoolName, color = Color(0xFF94A3B8), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                            Text(
                                                text = "اختصاصه الأصلي: ${item.originalSpecialization}  ←  يدرّس: ${item.taughtSubjects.joinToString(" ، ")}",
                                                color = Color(0xFFFDE68A),
                                                fontSize = 11.5.sp,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                    }
                                }
                            }

                            // Subject Pass/Fail Breakdown
                            if (aggregatedStats.subjectResults.isNotEmpty()) {
                                item {
                                    Surface(
                                        shape = RoundedCornerShape(16.dp),
                                        color = Color(0xFF101E2E),
                                        border = BorderStroke(1.dp, Color(0xFF1E3248))
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(14.dp),
                                            verticalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Text(
                                                text = "📈 نسب النجاح والرسوب حسب المادة",
                                                color = Color.White,
                                                fontWeight = FontWeight.Black,
                                                fontSize = 13.5.sp
                                            )
                                            aggregatedStats.subjectResults.forEach { sr ->
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Text(sr.subject, color = Color(0xFFE2E8F0), fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                        MiniStatPill("نجاح ${sr.passRatePct}%", if (sr.passRatePct >= 50) Color(0xFF34D399) else Color(0xFFF87171))
                                                        MiniStatPill("راسب ${sr.failedCount}", Color(0xFFFCA5A5))
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }

                            item { Spacer(modifier = Modifier.height(18.dp)) }
                        }
                    }
                }
            }
        }

        // ==================== SCHOOL DETAIL DIALOG ====================
        selectedSchoolForDetail?.let { school ->
            SchoolDetailInspectorDialog(
                school = school,
                onDismiss = { selectedSchoolForDetail = null }
            )
        }

        // ==================== LOGOUT CONFIRM DIALOG ====================
        if (showLogoutConfirm) {
            AlertDialog(
                onDismissRequest = { showLogoutConfirm = false },
                containerColor = Color(0xFF0F172A),
                titleContentColor = Color.White,
                textContentColor = Color(0xFFCBD5E1),
                title = { Text("تبديل البوابة / تسجيل الخروج", fontWeight = FontWeight.Bold) },
                text = {
                    Text("هل تريد الخروج من بوابة إدارة الملاك والعودة إلى شاشة البوابات الرئيسية؟")
                },
                confirmButton = {
                    Button(
                        onClick = {
                            showLogoutConfirm = false
                            DirectorateCloudRepository.clearSession(context)
                            RoleManager.resetToRoleSelection(context)
                            onLogoutToRoleSelection()
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626))
                    ) {
                        Text("خروج وتبديل البوابة", fontWeight = FontWeight.Bold)
                    }
                },
                dismissButton = {
                    TextButton(onClick = { showLogoutConfirm = false }) {
                        Text("إلغاء", color = Color(0xFF94A3B8))
                    }
                }
            )
        }
    }
}

// ==================== REUSABLE EXECUTIVE CARDS ====================

@Composable
private fun KpiChip(
    title: String,
    value: String,
    accent: Color,
    bg: Color,
    borderOverride: Color? = null
) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = bg,
        border = BorderStroke(1.dp, borderOverride ?: accent.copy(alpha = 0.35f))
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(text = title, color = Color(0xFFCBD5E1), fontSize = 10.sp, fontWeight = FontWeight.Bold)
            Spacer(modifier = Modifier.height(2.dp))
            Text(text = value, color = accent, fontSize = 15.sp, fontWeight = FontWeight.Black)
        }
    }
}

@Composable
private fun FilterPill(label: String, selected: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(10.dp),
        color = if (selected) Color(0xFF0284C7) else Color(0xFF132234),
        border = BorderStroke(1.dp, if (selected) Color(0xFF38BDF8) else Color(0xFF1E334A))
    ) {
        Text(
            text = label,
            color = if (selected) Color.White else Color(0xFFCBD5E1),
            fontSize = 11.5.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
        )
    }
}

@Composable
private fun MiniStatPill(text: String, accent: Color) {
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = accent.copy(alpha = 0.14f),
        border = BorderStroke(1.dp, accent.copy(alpha = 0.4f))
    ) {
        Text(
            text = text,
            color = accent,
            fontSize = 10.5.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
        )
    }
}

@Composable
private fun EmptyTabNotice(message: String) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 24.dp),
        shape = RoundedCornerShape(14.dp),
        color = Color(0xFF0F1D2E),
        border = BorderStroke(1.dp, Color(0xFF1E293B))
    ) {
        Text(
            text = message,
            color = Color(0xFF94A3B8),
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(20.dp)
        )
    }
}

@Composable
private fun SchoolOverviewCard(
    school: DirectorateSchoolItem,
    pulsingBorderColor: Color,
    pulsingBgColor: Color,
    onClick: () -> Unit
) {
    val shiftAr = if (school.shift == "evening") "مسائي" else "صباحي"
    val genderAr = when (school.gender) {
        "girls" -> "بنات"
        "mixed" -> "مختلط"
        else -> "بنين"
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(16.dp),
        color = if (school.hasUrgentNeed) pulsingBgColor else Color(0xFF101E2E),
        border = BorderStroke(
            width = if (school.hasUrgentNeed) 1.6.dp else 1.dp,
            color = if (school.hasUrgentNeed) pulsingBorderColor else Color(0xFF1E3248)
        )
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (school.hasUrgentNeed) {
                        Box(
                            modifier = Modifier
                                .size(10.dp)
                                .clip(CircleShape)
                                .background(pulsingBorderColor)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                    }
                    Text(
                        text = school.schoolName,
                        color = Color.White,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Black,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = Color(0xFF1A2E44)
                ) {
                    Text(
                        text = "$shiftAr • $genderAr",
                        color = Color(0xFF7DD3FC),
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }

            if (school.hasUrgentNeed) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = Color(0x38EF4444),
                    border = BorderStroke(1.dp, pulsingBorderColor)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Default.Warning,
                            contentDescription = null,
                            tint = Color(0xFFFCA5A5),
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = "🚨 حاجة ماسة: ${school.urgentSubjectsCount} مادة • ${school.urgentUnassignedLessons} حصة بلا أستاذ",
                            color = Color(0xFFFECACA),
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }
                }
            }

            if (school.managerName.isNotBlank()) {
                Text(
                    text = "المدير: ${school.managerName}",
                    color = Color(0xFF94A3B8),
                    fontSize = 11.5.sp
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                MiniStatPill("الكادر: ${school.teachersTotal}", Color(0xFFA78BFA))
                MiniStatPill("الشعب: ${school.sectionsCount}", Color(0xFF38BDF8))
                MiniStatPill("صفوف خالية: ${school.vacantClassrooms}", Color(0xFF2DD4BF))
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    MiniStatPill(
                        text = if (school.surplusSubjectsCount > 0) "فائض: ${school.surplusSubjectsCount}" else "لا فائض",
                        accent = if (school.surplusSubjectsCount > 0) Color(0xFF34D399) else Color(0xFF64748B)
                    )
                    MiniStatPill(
                        text = if (school.vacancySubjectsCount > 0) "شاغر: ${school.vacancySubjectsCount}" else "مكتفية ✓",
                        accent = if (school.vacancySubjectsCount > 0) Color(0xFFFBBF24) else Color(0xFF10B981)
                    )
                }

                Text(
                    text = "عرض الكادر والمواد ←",
                    color = Color(0xFF38BDF8),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}

@Composable
private fun SubjectBalanceRowCard(
    school: DirectorateSchoolItem,
    sub: DirectorateSubjectItem,
    pulsingBorderColor: Color,
    pulsingBgColor: Color
) {
    val statusColor = when (sub.status) {
        "vacancy" -> Color(0xFFF87171)
        "surplus" -> Color(0xFF34D399)
        else -> Color(0xFF38BDF8)
    }
    val statusLabel = when (sub.status) {
        "vacancy" -> "شاغر"
        "surplus" -> "فائض"
        else -> "مكتفية ✓"
    }

    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = if (sub.urgentNeed) pulsingBgColor else Color(0xFF101E2E),
        border = BorderStroke(
            width = if (sub.urgentNeed) 1.5.dp else 1.dp,
            color = if (sub.urgentNeed) pulsingBorderColor else Color(0xFF1E3248)
        )
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = sub.subject,
                        color = Color.White,
                        fontWeight = FontWeight.Black,
                        fontSize = 14.sp
                    )
                    Text(
                        text = "${school.schoolName} (${if (school.shift == "evening") "مسائي" else "صباحي"})",
                        color = Color(0xFF94A3B8),
                        fontSize = 11.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = statusColor.copy(alpha = 0.16f),
                    border = BorderStroke(1.dp, statusColor.copy(alpha = 0.5f))
                ) {
                    Text(
                        text = statusLabel,
                        color = statusColor,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 11.sp,
                        modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp)
                    )
                }
            }

            // Dedicated Urgent Need Field
            val urgentBg = when {
                sub.urgentNeed -> Color(0x38EF4444)
                sub.coveredByOtherSpecLessons > 0 -> Color(0x2BF59E0B)
                else -> Color(0x1A10B981)
            }
            val urgentFg = when {
                sub.urgentNeed -> Color(0xFFFECACA)
                sub.coveredByOtherSpecLessons > 0 -> Color(0xFFFDE68A)
                else -> Color(0xFF6EE7B7)
            }
            Surface(
                shape = RoundedCornerShape(8.dp),
                color = urgentBg
            ) {
                Text(
                    text = sub.urgentNeedLabel,
                    color = urgentFg,
                    fontWeight = FontWeight.Bold,
                    fontSize = 11.sp,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("المدرسين: ${sub.teachersCount}", color = Color(0xFFCBD5E1), fontSize = 11.sp)
                Text("المطلوب: ${sub.requiredLessons}", color = Color(0xFFCBD5E1), fontSize = 11.sp)
                Text("المتاح: ${sub.availableQuota}", color = Color(0xFFCBD5E1), fontSize = 11.sp)
                Text(
                    text = "الفارق: ${if (sub.diffHours > 0) "+${sub.diffHours}" else "${sub.diffHours}"}",
                    color = statusColor,
                    fontWeight = FontWeight.Black,
                    fontSize = 11.5.sp
                )
            }
        }
    }
}

@Composable
private fun StaffQuotaCard(schoolName: String, staff: DirectorateStaffItem) {
    val dutyColor = when (staff.dutyCategory) {
        StaffDutyCategory.TEACHING, StaffDutyCategory.TRANSFERRED_IN -> Color(0xFF34D399)
        StaffDutyCategory.PRINCIPAL, StaffDutyCategory.VICE_PRINCIPAL -> Color(0xFFFBBF24)
        StaffDutyCategory.ON_LEAVE, StaffDutyCategory.TRANSFERRED_OUT -> Color(0xFFF87171)
        else -> Color(0xFFA78BFA)
    }

    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = Color(0xFF101E2E),
        border = BorderStroke(1.dp, Color(0xFF1E3248))
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    if (staff.staffCode.isNotBlank()) {
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = Color(0x2622D3EE),
                            border = BorderStroke(1.dp, Color(0x5522D3EE))
                        ) {
                            Text(
                                text = staff.staffCode,
                                color = Color(0xFF67E8F9),
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Black,
                                fontSize = 10.sp,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                    Text(
                        text = staff.name,
                        color = Color.White,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 13.5.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Text(
                    text = "${staff.assignedLessons} / ${staff.legalQuota} حصة",
                    color = if (staff.assignedLessons < staff.legalQuota && staff.countsInSubject) Color(0xFF34D399) else Color(0xFF38BDF8),
                    fontWeight = FontWeight.Black,
                    fontSize = 12.sp
                )
            }

            Text(
                text = "$schoolName • ${staff.actualSubject.ifBlank { staff.specialization }}",
                color = Color(0xFF94A3B8),
                fontSize = 11.5.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = dutyColor.copy(alpha = 0.14f)
                ) {
                    Text(
                        text = staff.dutyLabel,
                        color = dutyColor,
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }

                if (staff.schoolDirectYear.isNotBlank() && staff.schoolDirectYear != "لا يوجد") {
                    Text(
                        text = "مباشرة: ${staff.schoolDirectYear}",
                        color = Color(0xFF64748B),
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}

@Composable
private fun SettlementProposalCard(
    proposal: DirectorateSettlementProposal,
    isApproved: Boolean,
    onToggleApprove: () -> Unit,
    onCopy: () -> Unit,
    onShare: () -> Unit
) {
    val priorityColor = when (proposal.priorityRank) {
        1 -> Color(0xFFEF4444)
        2 -> Color(0xFFF59E0B)
        else -> Color(0xFF38BDF8)
    }

    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = if (isApproved) Color(0xFF0E2924) else Color(0xFF101F30),
        border = BorderStroke(
            width = if (isApproved) 1.5.dp else 1.dp,
            color = if (isApproved) Color(0xFF10B981) else priorityColor.copy(alpha = 0.55f)
        )
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = priorityColor.copy(alpha = 0.18f),
                    border = BorderStroke(1.dp, priorityColor.copy(alpha = 0.6f))
                ) {
                    Text(
                        text = proposal.priorityLabel,
                        color = priorityColor,
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }

                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = Color(0xFF1E293B)
                ) {
                    Text(
                        text = "${proposal.lessonsToCover} حصة",
                        color = Color(0xFF67E8F9),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Black,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
            }

            Text(
                text = proposal.movementLabel,
                color = Color(0xFFFDE68A),
                fontWeight = FontWeight.Bold,
                fontSize = 12.sp
            )

            // Candidate Info
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = Color(0xFF0B1522)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (proposal.teacherCode.isNotBlank()) {
                            Text(
                                text = "[${proposal.teacherCode}] ",
                                color = Color(0xFF22D3EE),
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Bold,
                                fontSize = 11.sp
                            )
                        }
                        Text(
                            text = "👨‍🏫 ${proposal.teacherName}",
                            color = Color.White,
                            fontWeight = FontWeight.Black,
                            fontSize = 13.5.sp
                        )
                    }
                    Text(
                        text = "المادة: ${proposal.subject} • المباشرة: ${proposal.teacherDirectYear} • النصاب: ${proposal.teacherAssignedLessons}/${proposal.teacherLegalQuota}",
                        color = Color(0xFF94A3B8),
                        fontSize = 11.sp
                    )
                    Text(
                        text = "🏫 من: ${proposal.sourceSchoolName}",
                        color = Color(0xFFCBD5E1),
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "🎯 إلى: ${proposal.targetSchoolName}",
                        color = Color(0xFF34D399),
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }
            }

            // Ministerial Justifications
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                proposal.justifications.forEach { reason ->
                    Text(
                        text = "• $reason",
                        color = Color(0xFFCBD5E1),
                        fontSize = 11.sp,
                        lineHeight = 16.sp
                    )
                }
            }

            // Action Buttons
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onToggleApprove,
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, if (isApproved) Color(0xFF10B981) else Color(0xFF334155)),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = if (isApproved) Color(0x2210B981) else Color.Transparent,
                        contentColor = if (isApproved) Color(0xFF34D399) else Color(0xFFCBD5E1)
                    ),
                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                ) {
                    Icon(Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(if (isApproved) "معتمد ✓" else "اعتماد", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                }

                OutlinedButton(
                    onClick = onCopy,
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, Color(0xFF334155)),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF38BDF8)),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Icon(Icons.Default.ContentCopy, contentDescription = "نسخ", modifier = Modifier.size(15.dp))
                }

                Button(
                    onClick = onShare,
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669)),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                ) {
                    Icon(Icons.Default.Share, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("مشاركة", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun SchoolDetailInspectorDialog(
    school: DirectorateSchoolItem,
    onDismiss: () -> Unit
) {
    var innerTab by remember { mutableStateOf(0) } // 0 = Staff, 1 = Subjects

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth(0.95f)
                    .fillMaxHeight(0.86f),
                shape = RoundedCornerShape(20.dp),
                color = Color(0xFF0B1624),
                border = BorderStroke(1.dp, Color(0xFF1E3A5F))
            ) {
                Column(modifier = Modifier.fillMaxSize()) {
                    // Header
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color(0xFF102236))
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = school.schoolName,
                                color = Color.White,
                                fontWeight = FontWeight.Black,
                                fontSize = 15.sp
                            )
                            Text(
                                text = "الكادر: ${school.teachersTotal} • الشعب: ${school.sectionsCount} • الصفوف الخالية: ${school.vacantClassrooms}",
                                color = Color(0xFF94A3B8),
                                fontSize = 11.sp
                            )
                        }
                        IconButton(onClick = onDismiss) {
                            Icon(Icons.Default.Close, contentDescription = "إغلاق", tint = Color(0xFF94A3B8))
                        }
                    }

                    // Inner tabs
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilterPill(
                            label = "👨‍🏫 الكادر والأنصبة (${school.staff.size})",
                            selected = innerTab == 0,
                            onClick = { innerTab = 0 }
                        )
                        FilterPill(
                            label = "📚 ميزان المواد (${school.subjects.size})",
                            selected = innerTab == 1,
                            onClick = { innerTab = 1 }
                        )
                    }

                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (innerTab == 0) {
                            if (school.staff.isEmpty()) {
                                item { EmptyTabNotice("لم يتم رفع سجل الكادر لهذه المدرسة بعد.") }
                            } else {
                                items(school.staff) { st ->
                                    StaffQuotaCard(schoolName = school.schoolName, staff = st)
                                }
                            }
                        } else {
                            if (school.subjects.isEmpty()) {
                                item { EmptyTabNotice("لم يتم رفع جدول أو ميزان مواد لهذه المدرسة بعد.") }
                            } else {
                                items(school.subjects) { sub ->
                                    SubjectBalanceRowCard(
                                        school = school,
                                        sub = sub,
                                        pulsingBorderColor = Color(0xFFEF4444),
                                        pulsingBgColor = Color(0xFF281118)
                                    )
                                }
                            }
                        }
                        item { Spacer(modifier = Modifier.height(14.dp)) }
                    }
                }
            }
        }
    }
}
