package com.theprincipal.keygen.ui

import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.theprincipal.keygen.data.CloudSchoolControlClient
import com.theprincipal.keygen.data.CloudSchoolItem
import com.theprincipal.keygen.model.OrgDistrictOption
import com.theprincipal.keygen.model.OrgHierarchyRegistry
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.format.DateTimeFormatter

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CloudControlSection() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var ownerSecret by remember { mutableStateOf(CloudSchoolControlClient.getSavedOwnerSecret(context)) }
    var showSecretEditor by remember { mutableStateOf(false) }

    var schools by remember { mutableStateOf<List<CloudSchoolItem>>(emptyList()) }
    var searchText by remember { mutableStateOf("") }
    var isLoading by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    var selectedSchool by remember { mutableStateOf<CloudSchoolItem?>(null) }
    var quickPauseSchool by remember { mutableStateOf<CloudSchoolItem?>(null) }
    var assignOrgSchool by remember { mutableStateOf<CloudSchoolItem?>(null) }
    var busySchoolId by remember { mutableStateOf<String?>(null) }

    fun loadSchools() {
        isLoading = true
        errorMsg = null
        scope.launch {
            val res = CloudSchoolControlClient.fetchLicensedSchools(ownerSecret)
            isLoading = false
            if (res.isSuccess) {
                schools = res.getOrDefault(emptyList())
            } else {
                errorMsg = res.exceptionOrNull()?.message ?: "تعذر الاتصال بسحابة Supabase"
            }
        }
    }

    fun runDirectSchoolAction(
        school: CloudSchoolItem,
        action: String,
        message: String = ""
    ) {
        busySchoolId = school.id
        scope.launch {
            val res = CloudSchoolControlClient.controlSchool(
                adminSecret = ownerSecret,
                action = action,
                schoolId = school.id,
                message = message
            )
            busySchoolId = null
            Toast.makeText(context, res.message, Toast.LENGTH_LONG).show()
            if (res.ok) loadSchools()
        }
    }

    LaunchedEffect(Unit) {
        loadSchools()
    }

    val filtered = remember(schools, searchText) {
        if (searchText.isBlank()) schools
        else schools.filter {
            it.name.contains(searchText, ignoreCase = true) ||
                it.id.contains(searchText, ignoreCase = true) ||
                it.managerName.contains(searchText, ignoreCase = true)
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Info & Humanitarian Charter Card
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color(0xFF0F172A)),
            border = BorderStroke(1.dp, Color(0xFF10B981).copy(alpha = 0.45f))
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "☁️ إدارة المدارس السحابية (${schools.size})",
                        color = Color(0xFF34D399),
                        fontWeight = FontWeight.Black,
                        fontSize = 14.sp
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        IconButton(
                            onClick = { showSecretEditor = !showSecretEditor },
                            modifier = Modifier.size(32.dp)
                        ) {
                            Icon(Icons.Default.VpnKey, contentDescription = "رمز المالك", tint = Color(0xFFFBBF24), modifier = Modifier.size(18.dp))
                        }
                        IconButton(
                            onClick = { loadSchools() },
                            modifier = Modifier.size(32.dp)
                        ) {
                            Icon(Icons.Default.Refresh, contentDescription = "تحديث", tint = Color(0xFF60A5FA), modifier = Modifier.size(20.dp))
                        }
                    }
                }
                Text(
                    text = "التفعيل المحدود غير إلزامي افتراضياً: يمكنك إرسال تنبيه باقتراب انتهاء التفعيل وإبقاء المدرسة مرتبطة أثناء الامتحانات بلا إرباك، أو إيقاف السحابة فقط عند الضرورة.",
                    color = Color(0xFFCBD5E1),
                    fontSize = 11.5.sp,
                    lineHeight = 17.sp
                )

                if (showSecretEditor) {
                    Spacer(Modifier.height(4.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = ownerSecret,
                            onValueChange = { ownerSecret = it },
                            label = { Text("رمز المالك السري في Supabase", fontSize = 11.sp) },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp)
                        )
                        Button(
                            onClick = {
                                CloudSchoolControlClient.saveOwnerSecret(context, ownerSecret)
                                showSecretEditor = false
                                loadSchools()
                                Toast.makeText(context, "تم حفظ رمز المالك ✓", Toast.LENGTH_SHORT).show()
                            },
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF10B981))
                        ) {
                            Text("حفظ", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        // Search Bar
        OutlinedTextField(
            value = searchText,
            onValueChange = { searchText = it },
            placeholder = { Text("بحث باسم المدرسة أو المدير أو المعرّف...", fontSize = 12.sp) },
            leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = Color(0xFF9CA3AF)) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp)
        )

        if (isLoading) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(24.dp),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator(color = Color(0xFFF59E0B))
            }
        } else if (errorMsg != null) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color(0xFF450A0A)),
                border = BorderStroke(1.dp, Color(0xFFF87171))
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = errorMsg ?: "",
                        color = Color(0xFFFECACA),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Button(
                        onClick = { loadSchools() },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626)),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text("إعادة المحاولة", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }
            }
        } else if (filtered.isEmpty()) {
            Text(
                text = "لا توجد مدارس مرخّصة مطابقة في السحابة حالياً.",
                color = Color(0xFF9CA3AF),
                fontSize = 12.5.sp,
                modifier = Modifier.padding(12.dp)
            )
        } else {
            filtered.forEach { school ->
                val statusColor = when {
                    school.cloudPaused -> Color(0xFFEF4444)
                    school.adminNotice.isNotBlank() -> Color(0xFFF59E0B)
                    else -> Color(0xFF10B981)
                }
                val statusLabel = when {
                    school.cloudPaused -> "⏸️ السحابة متوقفة (محلي فقط)"
                    school.adminNotice.isNotBlank() -> "🔔 نشطة مع رسالة تنبيه"
                    else -> "🟢 السحابة نشطة"
                }

                Card(
                    onClick = { selectedSchool = school },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = Color(0xFF111827)),
                    border = BorderStroke(1.dp, statusColor.copy(alpha = 0.45f))
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = school.name,
                                    color = Color.White,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 14.sp
                                )
                                Text(
                                    text = "المدير: ${school.managerName} • ${school.id}",
                                    color = Color(0xFF9CA3AF),
                                    fontSize = 11.sp
                                )
                            }
                            Surface(
                                color = statusColor.copy(alpha = 0.18f),
                                shape = RoundedCornerShape(8.dp),
                                border = BorderStroke(1.dp, statusColor.copy(alpha = 0.5f))
                            ) {
                                Text(
                                    text = statusLabel,
                                    color = statusColor,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Black,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                )
                            }
                        }

                        if (school.subscriptionExpiresAt.isNotBlank()) {
                            Text(
                                text = "📅 التفعيل حتى: ${school.subscriptionExpiresAt} (${if (school.autoPauseOnExpiry) "إيقاف تلقائي عند الانتهاء" else "تنبيه فقط بدون إيقاف تلقائي ✓"})",
                                color = Color(0xFF93C5FD),
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace
                            )
                        }

                        // Current Organizational Classification Badge
                        val orgBadgeText = when {
                            school.isIndependent || school.districtCode.equals("IND", ignoreCase = true) ->
                                "🏫 مصنّفة: مدرسة أهلية / مستقلة${if (school.governorateName.isNotBlank()) " (${school.governorateName})" else ""}"
                            school.governorateCode.isNotBlank() && school.districtCode.isNotBlank() ->
                                "🏛️ مرتبطة بـ: ${school.governorateName.ifBlank { school.governorateCode }} — ${school.districtName.ifBlank { school.districtCode }}"
                            else ->
                                "⚠️ غير مربوطة بمديرية فرعية بعد (اضغط تحديد المديرية)"
                        }
                        Text(
                            text = orgBadgeText,
                            color = if (school.orgVerified) Color(0xFF67E8F9) else Color(0xFFFBBF24),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )

                        if (school.adminNotice.isNotBlank()) {
                            Text(
                                text = "💬 التنبيه الحالي: ${school.adminNotice}",
                                color = Color(0xFFFDE68A),
                                fontSize = 11.sp
                            )
                        }

                        val isCardBusy = busySchoolId == school.id

                        HorizontalDivider(color = Color(0xFF1F2937), modifier = Modifier.padding(vertical = 2.dp))

                        // Clear, Direct Color-Coded Action Buttons for EVERY State!
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            if (school.cloudPaused) {
                                Button(
                                    onClick = { runDirectSchoolAction(school, "resume_cloud") },
                                    enabled = !isCardBusy,
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(10.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669)),
                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp)
                                ) {
                                    Icon(Icons.Default.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("إعادة إطلاق السحابة", fontWeight = FontWeight.Black, fontSize = 11.5.sp)
                                }
                            } else {
                                Button(
                                    onClick = { quickPauseSchool = school },
                                    enabled = !isCardBusy,
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(10.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626)),
                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp)
                                ) {
                                    Icon(Icons.Default.PauseCircle, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("إيقاف السحابة فقط", fontWeight = FontWeight.Black, fontSize = 11.5.sp)
                                }
                            }

                            Button(
                                onClick = { selectedSchool = school },
                                enabled = !isCardBusy,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp)
                            ) {
                                Icon(Icons.Default.NotificationsActive, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("تنبيه / مدة التفعيل", fontWeight = FontWeight.Black, fontSize = 11.5.sp)
                            }
                        }

                        // One-time Legacy School Org Assignment Button (Zero Code Change Required!)
                        OutlinedButton(
                            onClick = { assignOrgSchool = school },
                            enabled = !isCardBusy,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, Color(0xFF38BDF8).copy(alpha = 0.65f)),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF7DD3FC)),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 7.dp)
                        ) {
                            Icon(Icons.Default.AccountBalance, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = if (school.orgVerified) "تعديل المديرية / تصنيف المدرسة" else "🏛️ تحديد المديرية الفرعية أو تصنيفها أهلية (مرة واحدة)",
                                fontWeight = FontWeight.Black,
                                fontSize = 11.sp
                            )
                        }

                        if (school.adminNotice.isNotBlank()) {
                            OutlinedButton(
                                onClick = { runDirectSchoolAction(school, "clear_notice") },
                                enabled = !isCardBusy,
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, Color(0xFFF59E0B).copy(alpha = 0.6f)),
                                colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFFDE68A)),
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                            ) {
                                Icon(Icons.Default.ClearAll, contentDescription = null, modifier = Modifier.size(15.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("مسح رسالة التنبيه الحالية", fontWeight = FontWeight.Bold, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }
        }
    }

    // One-Time Legacy School Hierarchy Assignment Dialog (No Code Change Needed!)
    assignOrgSchool?.let { school ->
        var isIndSchool by remember(school.id) { mutableStateOf(school.isIndependent || school.districtCode.equals("IND", ignoreCase = true)) }
        var selProv by remember(school.id) {
            mutableStateOf(
                OrgHierarchyRegistry.PROVINCES.firstOrNull { p ->
                    p.generalDirectorates.any { it.code.equals(school.governorateCode, ignoreCase = true) }
                } ?: OrgHierarchyRegistry.PROVINCES.first()
            )
        }
        var selGd by remember(school.id) {
            mutableStateOf(
                selProv.generalDirectorates.firstOrNull { it.code.equals(school.governorateCode, ignoreCase = true) }
                    ?: selProv.generalDirectorates.first()
            )
        }
        var subList by remember(school.id) { mutableStateOf<List<OrgDistrictOption>>(emptyList()) }
        var selSub by remember(school.id) { mutableStateOf<OrgDistrictOption?>(null) }
        var loadingSubs by remember(school.id) { mutableStateOf(false) }
        var savingOrg by remember(school.id) { mutableStateOf(false) }
        var provOpen by remember { mutableStateOf(false) }
        var gdOpen by remember { mutableStateOf(false) }
        var subOpen by remember { mutableStateOf(false) }

        LaunchedEffect(selGd.code, isIndSchool) {
            if (!isIndSchool) {
                loadingSubs = true
                val res = CloudSchoolControlClient.fetchSubDirectorates(selGd.code)
                loadingSubs = false
                res.onSuccess { list ->
                    subList = list
                    selSub = list.firstOrNull { it.code.equals(school.districtCode, ignoreCase = true) }
                }
            }
        }

        AlertDialog(
            onDismissRequest = { if (!savingOrg) assignOrgSchool = null },
            containerColor = Color(0xFF0F172A),
            titleContentColor = Color.White,
            textContentColor = Color(0xFFE2E8F0),
            title = {
                Text("🏛️ تحديد انتماء المدرسة (دون تغيير كودها)", fontWeight = FontWeight.Black, fontSize = 14.5.sp)
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "المدرسة: ${school.name}",
                        color = Color(0xFF7DD3FC),
                        fontWeight = FontWeight.Black,
                        fontSize = 13.sp
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "مدرسة أهلية / مستقلة (معزولة عن الملاك الحكومي)",
                            color = Color.White,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.weight(1f)
                        )
                        Switch(checked = isIndSchool, onCheckedChange = { isIndSchool = it })
                    }

                    // Province Picker
                    ExposedDropdownMenuBox(expanded = provOpen, onExpandedChange = { provOpen = !provOpen }) {
                        OutlinedTextField(
                            value = selProv.nameAr,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("المحافظة", fontSize = 11.sp) },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = provOpen) },
                            modifier = Modifier.menuAnchor().fillMaxWidth(),
                            shape = RoundedCornerShape(10.dp)
                        )
                        ExposedDropdownMenu(expanded = provOpen, onDismissRequest = { provOpen = false }) {
                            OrgHierarchyRegistry.PROVINCES.forEach { p ->
                                DropdownMenuItem(
                                    text = { Text(p.nameAr, fontSize = 12.5.sp, fontWeight = FontWeight.Bold) },
                                    onClick = {
                                        selProv = p
                                        selGd = p.generalDirectorates.first()
                                        selSub = null
                                        provOpen = false
                                    }
                                )
                            }
                        }
                    }

                    if (selProv.generalDirectorates.size > 1) {
                        ExposedDropdownMenuBox(expanded = gdOpen, onExpandedChange = { gdOpen = !gdOpen }) {
                            OutlinedTextField(
                                value = "${selGd.nameAr} [${selGd.code}]",
                                onValueChange = {},
                                readOnly = true,
                                label = { Text("المديرية العامة", fontSize = 11.sp) },
                                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = gdOpen) },
                                modifier = Modifier.menuAnchor().fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp)
                            )
                            ExposedDropdownMenu(expanded = gdOpen, onDismissRequest = { gdOpen = false }) {
                                selProv.generalDirectorates.forEach { g ->
                                    DropdownMenuItem(
                                        text = { Text("${g.nameAr} [${g.code}]", fontSize = 12.sp, fontWeight = FontWeight.Bold) },
                                        onClick = {
                                            selGd = g
                                            selSub = null
                                            gdOpen = false
                                        }
                                    )
                                }
                            }
                        }
                    }

                    if (!isIndSchool) {
                        ExposedDropdownMenuBox(expanded = subOpen, onExpandedChange = { subOpen = !subOpen }) {
                            OutlinedTextField(
                                value = selSub?.let { "${it.nameAr} [${it.code}]" }
                                    ?: if (loadingSubs) "جاري تحميل المديريات الفرعية..." else "اختر المديرية الفرعية...",
                                onValueChange = {},
                                readOnly = true,
                                label = { Text("المديرية الفرعية", fontSize = 11.sp) },
                                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = subOpen) },
                                modifier = Modifier.menuAnchor().fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp)
                            )
                            ExposedDropdownMenu(expanded = subOpen, onDismissRequest = { subOpen = false }) {
                                if (subList.isEmpty()) {
                                    DropdownMenuItem(
                                        text = { Text("لا توجد مديريات فرعية بعد — أضفها من صفحة إصدار كود", fontSize = 11.5.sp) },
                                        onClick = { subOpen = false }
                                    )
                                } else {
                                    subList.forEach { sub ->
                                        DropdownMenuItem(
                                            text = { Text("${sub.nameAr} [${sub.code}]", fontSize = 12.sp, fontWeight = FontWeight.Bold) },
                                            onClick = {
                                                selSub = sub
                                                subOpen = false
                                            }
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    enabled = !savingOrg && (isIndSchool || selSub != null),
                    onClick = {
                        scope.launch {
                            savingOrg = true
                            val res = CloudSchoolControlClient.assignSchoolOrg(
                                adminSecret = ownerSecret,
                                schoolId = school.id,
                                generalDirectorateCode = selGd.code,
                                subDirectorateCode = if (isIndSchool) "IND" else selSub?.code.orEmpty(),
                                isIndependent = isIndSchool
                            )
                            savingOrg = false
                            Toast.makeText(context, res.message, Toast.LENGTH_LONG).show()
                            if (res.ok) {
                                assignOrgSchool = null
                                loadSchools()
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0284C7))
                ) {
                    Text(if (savingOrg) "جاري الحفظ..." else "حفظ التعيين ✓", fontWeight = FontWeight.Black)
                }
            },
            dismissButton = {
                TextButton(enabled = !savingOrg, onClick = { assignOrgSchool = null }) {
                    Text("إلغاء", color = Color(0xFF94A3B8))
                }
            }
        )
    }

    // Fast Dedicated Pause Confirmation Dialog
    quickPauseSchool?.let { school ->
        var pauseReason by remember(school.id) {
            mutableStateOf(
                school.cloudPauseReason.ifBlank {
                    "توقف الربط السحابي بسبب انتهاء التفعيل. جميع بياناتك تعمل محلياً بشكل طبيعي، وبإمكانك إعادة التفعيل بالتواصل عبر قناة الواتساب."
                }
            )
        }
        val isCardBusy = busySchoolId == school.id
        AlertDialog(
            onDismissRequest = { if (!isCardBusy) quickPauseSchool = null },
            containerColor = Color(0xFF111827),
            titleContentColor = Color.White,
            textContentColor = Color(0xFFE2E8F0),
            title = {
                Text("⏸️ تأكيد إيقاف السحابة فقط", fontWeight = FontWeight.Black, fontSize = 15.sp, color = Color(0xFFF87171))
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "المدرسة: ${school.name}\nسيتوقف الربط السحابي فقط ويبقى حاسوب المدرسة يعمل محلياً 100% بدون فقدان أي بيانات.",
                        fontSize = 12.sp,
                        color = Color(0xFFCBD5E1)
                    )
                    OutlinedTextField(
                        value = pauseReason,
                        onValueChange = { pauseReason = it },
                        label = { Text("الرسالة التي ستظهر للمدرسة", fontSize = 11.sp) },
                        modifier = Modifier.fillMaxWidth(),
                        maxLines = 3,
                        shape = RoundedCornerShape(12.dp)
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val target = school
                        quickPauseSchool = null
                        runDirectSchoolAction(target, "pause_cloud", message = pauseReason)
                    },
                    enabled = !isCardBusy,
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626))
                ) {
                    Text("تأكيد الإيقاف ⏸️", fontWeight = FontWeight.Black)
                }
            },
            dismissButton = {
                TextButton(onClick = { quickPauseSchool = null }) {
                    Text("إلغاء", color = Color(0xFF9CA3AF))
                }
            }
        )
    }

    selectedSchool?.let { school ->
        SchoolRemoteControlDialog(
            school = school,
            adminSecret = ownerSecret,
            onDismiss = { selectedSchool = null },
            onUpdated = {
                selectedSchool = null
                loadSchools()
            }
        )
    }
}

@Composable
private fun SchoolRemoteControlDialog(
    school: CloudSchoolItem,
    adminSecret: String,
    onDismiss: () -> Unit,
    onUpdated: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var noticeInput by remember {
        mutableStateOf(
            school.adminNotice.ifBlank {
                "تنبيه: اقترب موعد انتهاء التفعيل السحابي، يرجى التواصل عبر قناة الواتساب لتجديد التفعيل."
            }
        )
    }
    var expiryInput by remember { mutableStateOf(school.subscriptionExpiresAt) }
    var autoPauseOnExpiry by remember { mutableStateOf(school.autoPauseOnExpiry) }
    var isBusy by remember { mutableStateOf(false) }

    fun executeAction(
        action: String,
        msg: String = "",
        exp: String = "",
        autoPause: Boolean = false
    ) {
        isBusy = true
        scope.launch {
            val res = CloudSchoolControlClient.controlSchool(
                adminSecret = adminSecret,
                action = action,
                schoolId = school.id,
                message = msg,
                expiresAt = exp,
                autoPause = autoPause
            )
            isBusy = false
            Toast.makeText(context, res.message, Toast.LENGTH_LONG).show()
            if (res.ok) onUpdated()
        }
    }

    AlertDialog(
        onDismissRequest = { if (!isBusy) onDismiss() },
        containerColor = Color(0xFF111827),
        titleContentColor = Color.White,
        textContentColor = Color(0xFFE2E8F0),
        title = {
            Column {
                Text(text = school.name, fontWeight = FontWeight.Black, fontSize = 15.sp, color = Color.White)
                Text(text = "المعرّف: ${school.id}", fontSize = 11.sp, color = Color(0xFFFBBF24), fontFamily = FontFamily.Monospace)
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Top Direct Pause / Resume Buttons (always visible first!)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    if (school.cloudPaused) {
                        Button(
                            onClick = { executeAction("resume_cloud") },
                            enabled = !isBusy,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669))
                        ) {
                            Text("▶️ إعادة إطلاق السحابة", fontWeight = FontWeight.Black, fontSize = 12.sp)
                        }
                    } else {
                        Button(
                            onClick = { executeAction("pause_cloud", msg = noticeInput) },
                            enabled = !isBusy,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626))
                        ) {
                            Text("⏸️ إيقاف السحابة فقط", fontWeight = FontWeight.Black, fontSize = 12.sp)
                        }
                    }
                }

                HorizontalDivider(color = Color(0xFF1F2937))

                // Quick Notice Presets
                Text("1️⃣ رسالة التنبيه (تظهر في الشاشة الرئيسية لسطح المكتب):", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = Color(0xFF93C5FD))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(
                        onClick = {
                            noticeInput = "تنبيه: اقترب موعد انتهاء التفعيل السحابي، يرجى التواصل عبر قناة الواتساب للتجديد."
                        },
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 4.dp)
                    ) {
                        Text("تذكير تجديد", fontSize = 10.5.sp)
                    }
                    OutlinedButton(
                        onClick = {
                            noticeInput = "تقديراً لفترة الامتحانات، أبقينا الربط السحابي مفتوحاً لمدرستكم دون إيقاف — نتمنى لطلبتكم التوفيق والنجاح."
                        },
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 4.dp)
                    ) {
                        Text("تمديد للامتحانات 🎓", fontSize = 10.5.sp)
                    }
                }

                OutlinedTextField(
                    value = noticeInput,
                    onValueChange = { noticeInput = it },
                    label = { Text("نص الرسالة للمدرسة", fontSize = 11.sp) },
                    modifier = Modifier.fillMaxWidth(),
                    maxLines = 3,
                    shape = RoundedCornerShape(12.dp)
                )

                Button(
                    onClick = { executeAction("send_notice", msg = noticeInput) },
                    enabled = !isBusy && noticeInput.isNotBlank(),
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB))
                ) {
                    Icon(Icons.Default.NotificationsActive, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("إرسال رسالة التنبيه فقط (السحابة مستمرة)", fontWeight = FontWeight.Black, fontSize = 12.sp)
                }

                HorizontalDivider(color = Color(0xFF1F2937))

                // Limited Activation Date (Non-mandatory by default!)
                Text("2️⃣ التفعيل المحدود (اختياري — غير إلزامي افتراضياً):", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = Color(0xFFFBBF24))
                val fmt = DateTimeFormatter.ISO_LOCAL_DATE
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(
                        onClick = { expiryInput = LocalDate.now().plusDays(30).format(fmt) },
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(4.dp)
                    ) { Text("+30 يوم", fontSize = 10.5.sp) }
                    OutlinedButton(
                        onClick = { expiryInput = LocalDate.now().plusDays(90).format(fmt) },
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(4.dp)
                    ) { Text("+3 أشهر", fontSize = 10.5.sp) }
                    OutlinedButton(
                        onClick = { expiryInput = LocalDate.now().plusYears(1).format(fmt) },
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(4.dp)
                    ) { Text("+سنة", fontSize = 10.5.sp) }
                }

                OutlinedTextField(
                    value = expiryInput,
                    onValueChange = { expiryInput = it },
                    label = { Text("تاريخ الانتهاء (YYYY-MM-DD)", fontSize = 11.sp) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                )

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Switch(
                        checked = !autoPauseOnExpiry,
                        onCheckedChange = { keepOpen -> autoPauseOnExpiry = !keepOpen }
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = if (!autoPauseOnExpiry)
                            "تنبيه فقط بدون إيقاف تلقائي (آمن للامتحانات ✓)"
                        else
                            "إيقاف السحابة تلقائياً بعد انتهاء التاريخ",
                        fontSize = 11.sp,
                        color = if (!autoPauseOnExpiry) Color(0xFF34D399) else Color(0xFFFCA5A5),
                        fontWeight = FontWeight.Bold
                    )
                }

                Button(
                    onClick = {
                        executeAction(
                            action = "set_expiry",
                            exp = expiryInput,
                            autoPause = autoPauseOnExpiry
                        )
                    },
                    enabled = !isBusy && expiryInput.isNotBlank(),
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFD97706))
                ) {
                    Text("حفظ تاريخ التفعيل المحدود 📅", fontWeight = FontWeight.Black, fontSize = 12.sp)
                }

                HorizontalDivider(color = Color(0xFF1F2937))

                // Pause / Resume Cloud Buttons
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = { executeAction("resume_cloud") },
                        enabled = !isBusy,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669))
                    ) {
                        Text("▶️ إطلاق ومسح التنبيه", fontWeight = FontWeight.Black, fontSize = 11.sp)
                    }
                    Button(
                        onClick = { executeAction("pause_cloud", msg = noticeInput) },
                        enabled = !isBusy,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626))
                    ) {
                        Text("⏸️ إيقاف السحابة فقط", fontWeight = FontWeight.Black, fontSize = 11.sp)
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { if (!isBusy) onDismiss() }) {
                Text("إغلاق", color = Color(0xFF9CA3AF), fontWeight = FontWeight.Bold)
            }
        }
    )
}
