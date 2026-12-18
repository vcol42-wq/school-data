package com.school.system.ui.screens

import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.school.system.data.SupabaseStudentDto
import com.school.system.ui.theme.LocalAppTheme

/**
 * نافذة إدارة أسماء الطلبة السحابية لبوابة الإدارة (المدير):
 * - استعراض جميع طلبة المدرسة من Supabase مصنفين حسب الصف والشعبة
 * - إضافة طالب مفرد أو قائمة أسماء دفعة واحدة مع الرفع الفوري للسحابة
 * - تعديل اسم الطالب أو نقله لصف/شعبة أخرى مع التحديث الفوري في السحابة
 * - حذف طالب نهائياً من المدرسة والسحابة
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PrincipalStudentManagerDialog(
    viewModel: DashboardViewModel,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val currentTheme = LocalAppTheme.current

    var students by remember { mutableStateOf<List<SupabaseStudentDto>>(emptyList()) }
    var isLoading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var searchQuery by remember { mutableStateOf("") }
    var selectedClassFilter by remember { mutableStateOf("الكل") }

    var showAddDialog by remember { mutableStateOf(false) }
    var studentToEdit by remember { mutableStateOf<SupabaseStudentDto?>(null) }
    var studentToDelete by remember { mutableStateOf<SupabaseStudentDto?>(null) }
    var isBusyAction by remember { mutableStateOf(false) }

    fun reloadFromCloud() {
        isLoading = true
        errorMessage = null
        viewModel.fetchCloudStudentsForPrincipal { ok, list, err ->
            isLoading = false
            if (ok) {
                students = list
            } else {
                errorMessage = err ?: "تعذر تحميل قائمة الطلبة من السحابة"
            }
        }
    }

    LaunchedEffect(Unit) {
        reloadFromCloud()
    }

    val classFilters = remember(students) {
        val pairs = students
            .map {
                val g = viewModel.syncRepository.standardizeGradeName(it.current_grade ?: "")
                val s = viewModel.syncRepository.standardizeSectionName(it.section ?: "")
                "$g ($s)"
            }
            .filter { it.isNotBlank() && it != " ()" }
            .distinct()
            .sorted()
        listOf("الكل") + pairs
    }

    val filteredStudents = remember(students, selectedClassFilter, searchQuery) {
        val q = searchQuery.trim()
        students.filter { dto ->
            val g = viewModel.syncRepository.standardizeGradeName(dto.current_grade ?: "")
            val s = viewModel.syncRepository.standardizeSectionName(dto.section ?: "")
            val clsLabel = "$g ($s)"
            val matchClass = (selectedClassFilter == "الكل" || clsLabel == selectedClassFilter)
            val fullName = viewModel.syncRepository.resolveCloudStudentFullName(dto)
            val matchSearch = q.isBlank() ||
                fullName.contains(q, ignoreCase = true) ||
                (dto.record_number ?: "").contains(q, ignoreCase = true) ||
                clsLabel.contains(q, ignoreCase = true)
            matchClass && matchSearch
        }.sortedWith(
            compareBy<SupabaseStudentDto>(
                { viewModel.syncRepository.standardizeGradeName(it.current_grade ?: "") },
                { viewModel.syncRepository.standardizeSectionName(it.section ?: "") },
                { viewModel.syncRepository.resolveCloudStudentFullName(it) }
            )
        )
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth(0.95f)
                .fillMaxHeight(0.9f),
            shape = RoundedCornerShape(20.dp),
            color = currentTheme.backgroundColor,
            border = BorderStroke(1.2.dp, currentTheme.tableBorderColor),
            shadowElevation = 10.dp
        ) {
            Column(modifier = Modifier.fillMaxSize().padding(14.dp)) {
                // Header
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                        Surface(
                            shape = CircleShape,
                            color = Color(0xFF0284C7).copy(alpha = 0.14f),
                            modifier = Modifier.size(38.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Default.ManageAccounts, contentDescription = null, tint = Color(0xFF0284C7), modifier = Modifier.size(22.dp))
                            }
                        }
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text(
                                text = "إدارة أسماء الطلبة السحابية 👥",
                                fontWeight = FontWeight.Black,
                                fontSize = 15.sp,
                                color = currentTheme.textPrimaryColor
                            )
                            Text(
                                text = "الإجمالي: ${students.size} طالب • المعروض: ${filteredStudents.size}",
                                fontSize = 11.sp,
                                color = currentTheme.textSecondaryColor
                            )
                        }
                    }

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(
                            onClick = { reloadFromCloud() },
                            enabled = !isLoading && !isBusyAction
                        ) {
                            Icon(Icons.Default.Refresh, contentDescription = "تحديث من السحابة", tint = currentTheme.primaryColor)
                        }
                        IconButton(onClick = onDismiss) {
                            Icon(Icons.Default.Close, contentDescription = "إغلاق", tint = currentTheme.textSecondaryColor)
                        }
                    }
                }

                Spacer(Modifier.height(8.dp))

                // Action Bar: Search + Add Button
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        placeholder = { Text("بحث بالاسم أو رقم القيد...", fontSize = 12.sp) },
                        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(18.dp)) },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp)
                    )
                    Button(
                        onClick = { showAddDialog = true },
                        enabled = !isBusyAction,
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669)),
                        shape = RoundedCornerShape(12.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp)
                    ) {
                        Icon(Icons.Default.PersonAdd, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("إضافة", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }

                Spacer(Modifier.height(8.dp))

                // Grade/Section Filter Chips
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    classFilters.forEach { cls ->
                        val selected = (cls == selectedClassFilter)
                        FilterChip(
                            selected = selected,
                            onClick = { selectedClassFilter = cls },
                            label = {
                                Text(
                                    text = cls,
                                    fontSize = 11.sp,
                                    fontWeight = if (selected) FontWeight.Black else FontWeight.Medium
                                )
                            }
                        )
                    }
                }

                Spacer(Modifier.height(6.dp))

                if (isBusyAction) {
                    LinearProgressIndicator(modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp))
                }

                // Body List
                when {
                    isLoading -> {
                        Box(modifier = Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                CircularProgressIndicator()
                                Spacer(Modifier.height(8.dp))
                                Text("جاري جلب قائمة الطلبة من السحابة...", fontSize = 12.sp, color = currentTheme.textSecondaryColor)
                            }
                        }
                    }
                    errorMessage != null -> {
                        Box(modifier = Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(errorMessage ?: "", color = Color(0xFFDC2626), fontSize = 12.5.sp, fontWeight = FontWeight.Bold)
                                OutlinedButton(onClick = { reloadFromCloud() }) {
                                    Text("إعادة المحاولة")
                                }
                            }
                        }
                    }
                    filteredStudents.isEmpty() -> {
                        Box(modifier = Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                            Text("لا يوجد طلبة مطابقون حالياً — اضغط «إضافة» لإضافة طلبة جدد", fontSize = 12.5.sp, color = currentTheme.textSecondaryColor)
                        }
                    }
                    else -> {
                        LazyColumn(
                            modifier = Modifier.fillMaxWidth().weight(1f),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            itemsIndexed(
                                items = filteredStudents,
                                key = { idx, item -> "${item.record_number ?: ""}_${item.full_name ?: ""}_$idx" }
                            ) { index, dto ->
                                val resolvedName = viewModel.syncRepository.resolveCloudStudentFullName(dto)
                                val stdGrade = viewModel.syncRepository.standardizeGradeName(dto.current_grade ?: "")
                                val stdSection = viewModel.syncRepository.standardizeSectionName(dto.section ?: "")

                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = currentTheme.surfaceColor,
                                    border = BorderStroke(1.dp, currentTheme.tableBorderColor),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(horizontal = 10.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Surface(
                                            shape = CircleShape,
                                            color = currentTheme.primaryColor.copy(alpha = 0.12f),
                                            modifier = Modifier.size(28.dp)
                                        ) {
                                            Box(contentAlignment = Alignment.Center) {
                                                Text(
                                                    text = "${index + 1}",
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Black,
                                                    color = currentTheme.primaryColor
                                                )
                                            }
                                        }
                                        Spacer(Modifier.width(8.dp))
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = resolvedName,
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 13.sp,
                                                color = currentTheme.textPrimaryColor,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                text = "$stdGrade ($stdSection) • قيد: ${dto.record_number ?: "-"}",
                                                fontSize = 10.5.sp,
                                                color = currentTheme.textSecondaryColor
                                            )
                                        }
                                        IconButton(
                                            onClick = { studentToEdit = dto },
                                            enabled = !isBusyAction,
                                            modifier = Modifier.size(34.dp)
                                        ) {
                                            Icon(Icons.Default.Edit, contentDescription = "تعديل", tint = Color(0xFF2563EB), modifier = Modifier.size(18.dp))
                                        }
                                        IconButton(
                                            onClick = { studentToDelete = dto },
                                            enabled = !isBusyAction,
                                            modifier = Modifier.size(34.dp)
                                        ) {
                                            Icon(Icons.Default.Delete, contentDescription = "حذف", tint = Color(0xFFDC2626), modifier = Modifier.size(18.dp))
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

    // Add Student(s) Dialog
    if (showAddDialog) {
        val defaultGrade = remember(selectedClassFilter) {
            if (selectedClassFilter != "الكل" && selectedClassFilter.contains("(")) {
                selectedClassFilter.substringBefore("(").trim()
            } else {
                "الأول المتوسط"
            }
        }
        val defaultSection = remember(selectedClassFilter) {
            if (selectedClassFilter != "الكل" && selectedClassFilter.contains("(")) {
                selectedClassFilter.substringAfter("(").substringBefore(")").trim()
            } else {
                "أ"
            }
        }
        var gradeInput by remember { mutableStateOf(defaultGrade) }
        var sectionInput by remember { mutableStateOf(defaultSection) }
        var namesInput by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showAddDialog = false },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.PersonAdd, contentDescription = null, tint = Color(0xFF059669))
                    Spacer(Modifier.width(8.dp))
                    Text("إضافة طلبة جدد للسحابة ☁️", fontWeight = FontWeight.Black, fontSize = 15.sp)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = gradeInput,
                            onValueChange = { gradeInput = it },
                            label = { Text("الصف", fontSize = 11.sp) },
                            singleLine = true,
                            modifier = Modifier.weight(1.4f),
                            shape = RoundedCornerShape(10.dp)
                        )
                        OutlinedTextField(
                            value = sectionInput,
                            onValueChange = { sectionInput = it },
                            label = { Text("الشعبة", fontSize = 11.sp) },
                            singleLine = true,
                            modifier = Modifier.weight(0.7f),
                            shape = RoundedCornerShape(10.dp)
                        )
                    }
                    OutlinedTextField(
                        value = namesInput,
                        onValueChange = { namesInput = it },
                        label = { Text("اسم الطالب أو قائمة أسماء (اسم في كل سطر)") },
                        placeholder = { Text("أحمد علي حسن\nمحمد كريم جاسم") },
                        modifier = Modifier.fillMaxWidth().height(130.dp),
                        maxLines = 10,
                        shape = RoundedCornerShape(10.dp)
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val lines = namesInput.split(Regex("[\r\n;,|]+")).map { it.trim() }.filter { it.isNotBlank() }
                        if (gradeInput.isBlank() || sectionInput.isBlank() || lines.isEmpty()) {
                            Toast.makeText(context, "يرجى إدخال الصف والشعبة واسم طالب واحد على الأقل", Toast.LENGTH_SHORT).show()
                            return@Button
                        }
                        showAddDialog = false
                        isBusyAction = true
                        viewModel.addStudentsAsPrincipal(gradeInput.trim(), sectionInput.trim(), lines) { ok, msg ->
                            isBusyAction = false
                            Toast.makeText(context, msg, Toast.LENGTH_LONG).show()
                            if (ok) reloadFromCloud()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669)),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("حفظ ورفع للسحابة ☁️", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showAddDialog = false }) {
                    Text("إلغاء")
                }
            }
        )
    }

    // Edit Student Dialog (Name + optional Grade/Section transfer)
    studentToEdit?.let { target ->
        val oldGrade = viewModel.syncRepository.standardizeGradeName(target.current_grade ?: "")
        val oldSection = viewModel.syncRepository.standardizeSectionName(target.section ?: "")
        val oldName = viewModel.syncRepository.resolveCloudStudentFullName(target)
        var editName by remember(target) { mutableStateOf(oldName) }
        var editGrade by remember(target) { mutableStateOf(oldGrade) }
        var editSection by remember(target) { mutableStateOf(oldSection) }

        AlertDialog(
            onDismissRequest = { studentToEdit = null },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Edit, contentDescription = null, tint = Color(0xFF2563EB))
                    Spacer(Modifier.width(8.dp))
                    Text("تعديل بيانات الطالب ✏️", fontWeight = FontWeight.Black, fontSize = 15.sp)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = editName,
                        onValueChange = { editName = it },
                        label = { Text("الاسم الكامل للطالب") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp)
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = editGrade,
                            onValueChange = { editGrade = it },
                            label = { Text("الصف", fontSize = 11.sp) },
                            singleLine = true,
                            modifier = Modifier.weight(1.4f),
                            shape = RoundedCornerShape(10.dp)
                        )
                        OutlinedTextField(
                            value = editSection,
                            onValueChange = { editSection = it },
                            label = { Text("الشعبة", fontSize = 11.sp) },
                            singleLine = true,
                            modifier = Modifier.weight(0.7f),
                            shape = RoundedCornerShape(10.dp)
                        )
                    }
                    Text(
                        text = "سيتم التحديث فوراً في السحابة وتطبيق سطح المكتب وجميع سجلات المدرسين.",
                        fontSize = 11.sp,
                        color = currentTheme.textSecondaryColor
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (editName.isBlank()) {
                            Toast.makeText(context, "يرجى كتابة اسم الطالب", Toast.LENGTH_SHORT).show()
                            return@Button
                        }
                        val rec = target.record_number?.trim().orEmpty()
                        studentToEdit = null
                        isBusyAction = true
                        viewModel.updateStudentAsPrincipal(
                            recordNumber = rec,
                            oldGrade = oldGrade,
                            oldSection = oldSection,
                            newFullName = editName.trim(),
                            newGrade = editGrade.trim().ifBlank { oldGrade },
                            newSection = editSection.trim().ifBlank { oldSection }
                        ) { ok, msg ->
                            isBusyAction = false
                            Toast.makeText(context, msg, Toast.LENGTH_LONG).show()
                            if (ok) reloadFromCloud()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("حفظ التعديل ☁️✓", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { studentToEdit = null }) {
                    Text("إلغاء")
                }
            }
        )
    }

    // Delete Student Confirmation Dialog
    studentToDelete?.let { target ->
        val nameToDelete = viewModel.syncRepository.resolveCloudStudentFullName(target)
        val gToDelete = viewModel.syncRepository.standardizeGradeName(target.current_grade ?: "")
        val sToDelete = viewModel.syncRepository.standardizeSectionName(target.section ?: "")

        AlertDialog(
            onDismissRequest = { studentToDelete = null },
            title = { Text("حذف طالب نهائياً ⚠️", fontWeight = FontWeight.Black, color = Color(0xFFDC2626), fontSize = 15.sp) },
            text = {
                Text(
                    text = "هل أنت متأكد من حذف الطالب:\n«$nameToDelete»\nمن الصف $gToDelete ($sToDelete) نهائياً من السحابة وجميع السجلات؟",
                    fontSize = 12.5.sp,
                    lineHeight = 19.sp
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        val rec = target.record_number?.trim().orEmpty()
                        studentToDelete = null
                        isBusyAction = true
                        viewModel.deleteStudentAsPrincipal(rec, nameToDelete, gToDelete, sToDelete) { ok, msg ->
                            isBusyAction = false
                            Toast.makeText(context, msg, Toast.LENGTH_LONG).show()
                            if (ok) reloadFromCloud()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626)),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("نعم، حذف نهائي 🗑️", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { studentToDelete = null }) {
                    Text("تراجع")
                }
            }
        )
    }
}
