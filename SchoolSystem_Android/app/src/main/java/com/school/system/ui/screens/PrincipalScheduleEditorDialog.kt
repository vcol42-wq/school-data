package com.school.system.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.school.system.data.network.SharedHttpClient
import com.school.system.ui.theme.LocalAppTheme
import com.school.system.widget.WidgetScheduleHelper

data class PrincipalCellEditTarget(
    val day: String,
    val className: String,
    val lessonNumber: Int,
    val existingSubject: String,
    val existingTeacher: String
)

private val PRINCIPAL_SCHEDULE_DAYS = listOf("الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس")

private val PRINCIPAL_QUICK_SUBJECTS = listOf(
    "الرياضيات",
    "اللغة العربية",
    "اللغة الإنكليزية",
    "التربية الإسلامية",
    "العلوم",
    "الفيزياء",
    "الكيمياء",
    "الأحياء",
    "الاجتماعيات",
    "الحاسوب",
    "النشاط البدني",
    "التربية الفنية",
    "التربية الأخلاقية",
    "التاريخ",
    "الجغرافيا"
)

/**
 * تعديل خلية درس واحدة (أو تفريغها كشاغر) داخل خريطة الجدول JSON مع الحفاظ التام
 * على بنية تطبيق سطح المكتب (Desktop ScheduleView / schedule_map + _timing).
 */
@Suppress("UNCHECKED_CAST")
fun updateScheduleMapCell(
    rawScheduleJson: String,
    day: String,
    className: String,
    lessonNumber: Int,
    newSubject: String,
    newTeacher: String,
    isOff: Boolean
): MutableMap<String, Any> {
    val gson = SharedHttpClient.gson
    val root = try {
        (gson.fromJson(rawScheduleJson, Map::class.java) as? Map<String, Any>)?.toMutableMap()
            ?: mutableMapOf()
    } catch (_: Exception) {
        mutableMapOf()
    }

    // Unwrap if wrapped inside schedule_map key
    val targetMap: MutableMap<String, Any> = if (root["schedule_map"] is Map<*, *>) {
        (root["schedule_map"] as Map<String, Any>).toMutableMap()
    } else {
        root
    }

    val (parsedGrade, parsedSection) = parseGradeAndSection(className)
    val cleanGrade = parsedGrade.trim().ifEmpty { className.trim() }
    val cleanSection = parsedSection.trim()
    val canonicalClassLabel = if (cleanSection.isNotBlank()) "$cleanGrade ($cleanSection)" else cleanGrade
    val targetNorm = normalizeArabicSchedule(canonicalClassLabel)

    val normDay = normalizeArabicSchedule(day)
    val actualDayKey = targetMap.keys.firstOrNull { normalizeArabicSchedule(it) == normDay } ?: day

    val existingDayList = (targetMap[actualDayKey] as? List<*>)
        ?.mapNotNull { (it as? Map<String, Any>)?.toMutableMap() }
        ?.toMutableList()
        ?: mutableListOf()

    var matchedRow: MutableMap<String, Any>? = existingDayList.firstOrNull { row ->
        val rGrade = row["grade"]?.toString()?.trim().orEmpty()
        val rSection = row["section"]?.toString()?.trim().orEmpty()
        val rClassName = row["className"]?.toString()?.trim().orEmpty()
            .ifEmpty { if (rSection.isNotBlank()) "$rGrade ($rSection)" else rGrade }
        normalizeArabicSchedule(rClassName) == targetNorm ||
            normalizeArabicSchedule(WidgetScheduleHelper.formatClassLabelForWidget(rClassName)) ==
            normalizeArabicSchedule(WidgetScheduleHelper.formatClassLabelForWidget(canonicalClassLabel))
    }

    if (matchedRow == null) {
        val emptyLessons = mutableMapOf<String, Any>()
        for (i in 1..6) {
            emptyLessons["lesson$i"] = mutableMapOf<String, Any>(
                "subject" to "",
                "teacherName" to "",
                "isOff" to true
            )
        }
        matchedRow = mutableMapOf(
            "id" to "sec-${cleanGrade}-${cleanSection}",
            "grade" to cleanGrade,
            "section" to cleanSection,
            "className" to canonicalClassLabel,
            "lessons" to emptyLessons
        )
        existingDayList.add(matchedRow)
    }

    val lessonsMap = (matchedRow["lessons"] as? Map<String, Any>)?.toMutableMap() ?: mutableMapOf()
    lessonsMap["lesson$lessonNumber"] = mutableMapOf<String, Any>(
        "subject" to if (isOff) "" else newSubject.trim(),
        "teacherName" to if (isOff) "" else newTeacher.trim(),
        "isOff" to (isOff || newSubject.trim().isEmpty())
    )
    matchedRow["lessons"] = lessonsMap
    targetMap[actualDayKey] = existingDayList

    // Ensure all 5 weekdays exist in map without duplicating Hamza variants
    PRINCIPAL_SCHEDULE_DAYS.forEach { d ->
        val dNorm = normalizeArabicSchedule(d)
        if (targetMap.keys.none { normalizeArabicSchedule(it) == dNorm }) {
            targetMap[d] = mutableListOf<Map<String, Any>>()
        }
    }

    return targetMap
}

/**
 * إضافة صف/شعبة جديدة إلى كافة أيام الأسبوع في الجدول المدرسي.
 */
@Suppress("UNCHECKED_CAST")
fun addClassRowToScheduleMap(
    rawScheduleJson: String,
    grade: String,
    section: String
): MutableMap<String, Any> {
    val gson = SharedHttpClient.gson
    val root = try {
        (gson.fromJson(rawScheduleJson, Map::class.java) as? Map<String, Any>)?.toMutableMap()
            ?: mutableMapOf()
    } catch (_: Exception) {
        mutableMapOf()
    }

    val targetMap: MutableMap<String, Any> = if (root["schedule_map"] is Map<*, *>) {
        (root["schedule_map"] as Map<String, Any>).toMutableMap()
    } else {
        root
    }

    val cleanGrade = grade.trim()
    val cleanSection = section.trim()
    val canonicalClassLabel = if (cleanSection.isNotBlank()) "$cleanGrade ($cleanSection)" else cleanGrade
    val targetNorm = normalizeArabicSchedule(canonicalClassLabel)

    PRINCIPAL_SCHEDULE_DAYS.forEach { day ->
        val normDay = normalizeArabicSchedule(day)
        val actualDayKey = targetMap.keys.firstOrNull { normalizeArabicSchedule(it) == normDay } ?: day
        val dayList = (targetMap[actualDayKey] as? List<*>)
            ?.mapNotNull { (it as? Map<String, Any>)?.toMutableMap() }
            ?.toMutableList()
            ?: mutableListOf()

        val exists = dayList.any { row ->
            val rGrade = row["grade"]?.toString()?.trim().orEmpty()
            val rSection = row["section"]?.toString()?.trim().orEmpty()
            val rClassName = row["className"]?.toString()?.trim().orEmpty()
                .ifEmpty { if (rSection.isNotBlank()) "$rGrade ($rSection)" else rGrade }
            normalizeArabicSchedule(rClassName) == targetNorm
        }
        if (!exists) {
            val emptyLessons = mutableMapOf<String, Any>()
            for (i in 1..6) {
                emptyLessons["lesson$i"] = mutableMapOf<String, Any>(
                    "subject" to "",
                    "teacherName" to "",
                    "isOff" to true
                )
            }
            dayList.add(
                mutableMapOf(
                    "id" to "sec-${cleanGrade}-${cleanSection}",
                    "grade" to cleanGrade,
                    "section" to cleanSection,
                    "className" to canonicalClassLabel,
                    "lessons" to emptyLessons
                )
            )
        }
        targetMap[actualDayKey] = dayList
    }
    return targetMap
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PrincipalLessonEditDialog(
    target: PrincipalCellEditTarget,
    knownTeachers: List<String>,
    sameSlotLessons: List<TeacherLessonInfo>,
    isSaving: Boolean,
    onDismiss: () -> Unit,
    onSave: (subject: String, teacherName: String, isOff: Boolean) -> Unit
) {
    val currentTheme = LocalAppTheme.current
    var subjectInput by remember(target) { mutableStateOf(target.existingSubject) }
    var teacherInput by remember(target) { mutableStateOf(target.existingTeacher) }

    // Detect live teacher collision in the same day + period across other classes
    val collisionClass = remember(teacherInput, sameSlotLessons, target) {
        val normInput = normalizeArabicSchedule(teacherInput)
        if (normInput.length < 2) {
            null
        } else {
            sameSlotLessons.firstOrNull { other ->
                other.lessonNumber == target.lessonNumber &&
                    normalizeArabicSchedule(other.className) != normalizeArabicSchedule(target.className) &&
                    other.teacherName.isNotBlank() &&
                    normalizeArabicSchedule(other.teacherName) == normInput
            }?.className
        }
    }

    val isThursdaySixth = (target.day == "الخميس" && target.lessonNumber == 6)

    AlertDialog(
        onDismissRequest = { if (!isSaving) onDismiss() },
        title = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.EditCalendar, contentDescription = null, tint = Color(0xFF0284C7))
                Spacer(Modifier.width(8.dp))
                Column {
                    Text("تعديل حصة الجدول ✏️", fontWeight = FontWeight.Black, fontSize = 15.sp)
                    Text(
                        text = "${target.day} • الدرس ${target.lessonNumber} • ${target.className}",
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF0284C7)
                    )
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
                if (isThursdaySixth) {
                    Surface(
                        color = Color(0xFFFFFBEB),
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, Color(0xFFF59E0B))
                    ) {
                        Text(
                            text = "ℹ️ تنبيه: الدرس السادس يوم الخميس مخصص للشواغر ونهاية الدوام حسب ضوابط الجدول.",
                            fontSize = 11.sp,
                            color = Color(0xFF92400E),
                            modifier = Modifier.padding(8.dp)
                        )
                    }
                }

                if (collisionClass != null) {
                    Surface(
                        color = Color(0xFFFEF2F2),
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, Color(0xFFEF4444))
                    ) {
                        Text(
                            text = "⚠️ تنبيه تعارض: المدرس «$teacherInput» لديه حصة أخرى في نفس الدرس مع ($collisionClass).",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFFB91C1C),
                            modifier = Modifier.padding(8.dp)
                        )
                    }
                }

                OutlinedTextField(
                    value = subjectInput,
                    onValueChange = { subjectInput = it },
                    label = { Text("اسم المادة الدراسية") },
                    placeholder = { Text("مثال: الرياضيات") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp)
                )

                Text("اختيار سريع للمادة:", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = currentTheme.textSecondaryColor)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    PRINCIPAL_QUICK_SUBJECTS.forEach { subj ->
                        val selected = normalizeArabicSchedule(subjectInput) == normalizeArabicSchedule(subj)
                        FilterChip(
                            selected = selected,
                            onClick = { subjectInput = subj },
                            label = { Text(subj, fontSize = 11.sp) }
                        )
                    }
                }

                OutlinedTextField(
                    value = teacherInput,
                    onValueChange = { teacherInput = it },
                    label = { Text("اسم مدرس المادة (اختياري)") },
                    placeholder = { Text("مثال: أ. محمد علي") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp)
                )

                if (knownTeachers.isNotEmpty()) {
                    Text("اختيار سريع من كادر الجدول:", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = currentTheme.textSecondaryColor)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        knownTeachers.forEach { tName ->
                            val selected = normalizeArabicSchedule(teacherInput) == normalizeArabicSchedule(tName)
                            FilterChip(
                                selected = selected,
                                onClick = { teacherInput = tName },
                                label = { Text(tName, fontSize = 11.sp) }
                            )
                        }
                    }
                }

                OutlinedButton(
                    onClick = { onSave("", "", true) },
                    enabled = !isSaving,
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFDC2626)),
                    border = BorderStroke(1.dp, Color(0xFFDC2626).copy(alpha = 0.5f)),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Default.DeleteOutline, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("جعل الحصة شاغرة (إفراغ الخلية) 🗑️", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (subjectInput.isBlank()) {
                        onSave("", "", true)
                    } else {
                        onSave(subjectInput.trim(), teacherInput.trim(), false)
                    }
                },
                enabled = !isSaving,
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669)),
                shape = RoundedCornerShape(10.dp)
            ) {
                if (isSaving) {
                    CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = Color.White)
                    Spacer(Modifier.width(6.dp))
                    Text("جاري الرفع...", fontWeight = FontWeight.Bold)
                } else {
                    Text("حفظ ورفع للسحابة ☁️✓", fontWeight = FontWeight.Bold)
                }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !isSaving) {
                Text("إلغاء")
            }
        }
    )
}

@Composable
fun PrincipalAddScheduleClassDialog(
    onDismiss: () -> Unit,
    onAddClass: (grade: String, section: String) -> Unit
) {
    var gradeInput by remember { mutableStateOf("الأول المتوسط") }
    var sectionInput by remember { mutableStateOf("أ") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.AddBox, contentDescription = null, tint = Color(0xFF0284C7))
                Spacer(Modifier.width(8.dp))
                Text("إضافة صف وشعبة للجدول 🏫", fontWeight = FontWeight.Black, fontSize = 15.sp)
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "سيتم إضافة صف جديد لكافة أيام الأسبوع في الجدول ورفعه للسحابة لتتمكن من تعبئة دروسه مباشرة:",
                    fontSize = 11.5.sp,
                    color = Color(0xFF64748B)
                )
                OutlinedTextField(
                    value = gradeInput,
                    onValueChange = { gradeInput = it },
                    label = { Text("الصف") },
                    placeholder = { Text("مثال: الأول المتوسط") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp)
                )
                OutlinedTextField(
                    value = sectionInput,
                    onValueChange = { sectionInput = it },
                    label = { Text("الشعبة") },
                    placeholder = { Text("مثال: أ") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp)
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (gradeInput.isNotBlank()) {
                        onAddClass(gradeInput.trim(), sectionInput.trim().ifBlank { "أ" })
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0284C7)),
                shape = RoundedCornerShape(10.dp)
            ) {
                Text("إضافة وحفظ للسحابة ☁️", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("إلغاء")
            }
        }
    )
}
