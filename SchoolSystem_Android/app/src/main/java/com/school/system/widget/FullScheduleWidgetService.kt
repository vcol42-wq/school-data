package com.school.system.widget

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import com.school.system.R
import com.school.system.data.network.SharedHttpClient

class FullScheduleWidgetService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory {
        return FullScheduleWidgetFactory(this.applicationContext)
    }
}

data class GridClassRow(
    val className: String,
    val lessons: Map<Int, Pair<String, String>>, // lessonNumber -> (subject, teacher)
    val grade: String = "",
    val section: String = ""
)

class FullScheduleWidgetFactory(private val context: Context) : RemoteViewsService.RemoteViewsFactory {

    private val gridRows = mutableListOf<GridClassRow>()
    private var activeLessonNumber: Int = 0
    private var nextLessonNumber: Int = 0
    private var teacherName: String = ""

    override fun onCreate() {
        loadData()
    }

    override fun onDataSetChanged() {
        loadData()
    }

    override fun onDestroy() {
        gridRows.clear()
    }

    override fun getCount(): Int = gridRows.size

    override fun getViewAt(position: Int): RemoteViews {
        if (position < 0 || position >= gridRows.size) {
            return RemoteViews(context.packageName, R.layout.widget_grid_row)
        }

        val item = gridRows[position]
        val views = RemoteViews(context.packageName, R.layout.widget_grid_row)

        val (formattedRowTitle, rowTitleMaxLines) = formatAutoFitCellText(item.className)
        views.setTextViewText(R.id.row_title_text, formattedRowTitle)
        views.setInt(R.id.row_title_text, "setMaxLines", rowTitleMaxLines)
        views.setInt(R.id.row_title_text, "setBackgroundResource", R.drawable.widget_row_title_bg)
        views.setTextColor(R.id.row_title_text, Color.parseColor("#E0F2FE"))

        val cellIds = listOf(
            R.id.cell_lesson_1,
            R.id.cell_lesson_2,
            R.id.cell_lesson_3,
            R.id.cell_lesson_4,
            R.id.cell_lesson_5,
            R.id.cell_lesson_6
        )

        val normalCellDrawable = if (position % 2 == 0) {
            R.drawable.widget_full_cell_normal_bg
        } else {
            R.drawable.widget_full_cell_normal_alt_bg
        }

        var rowHasTeacherNowOrNext = false

        for (i in 1..6) {
            val cellViewId = cellIds[i - 1]
            val lessonPair = item.lessons[i]
            val subj = lessonPair?.first ?: "-"
            val teacher = lessonPair?.second ?: ""
            val isEmptySlot = (subj == "-" || subj.isBlank())

            if (isEmptySlot) {
                views.setTextViewText(cellViewId, "-")
                views.setInt(cellViewId, "setMaxLines", 1)
            } else {
                val (fittedText, fittedMaxLines) = formatAutoFitCellText(subj)
                views.setTextViewText(cellViewId, fittedText)
                views.setInt(cellViewId, "setMaxLines", fittedMaxLines)
            }

            // مطابقة دقيقة محصورة بشعب الأستاذ المحددة والاسم الثنائي
            val isTeacherLesson = if (teacherName.isNotEmpty() && !isEmptySlot) {
                WidgetScheduleHelper.isLessonMatchingTeacherStrict(
                    context = context,
                    rawGrade = item.grade.ifEmpty { item.className },
                    rawSection = item.section,
                    rawSubject = subj,
                    rawTeacher = teacher,
                    teacherConfigName = teacherName
                )
            } else false

            val isCurrentActive = (i == activeLessonNumber && activeLessonNumber > 0)
            val isUpcomingNext = (i == nextLessonNumber && nextLessonNumber > 0)

            if (isTeacherLesson && (isCurrentActive || isUpcomingNext)) {
                rowHasTeacherNowOrNext = true
            }

            when {
                // 1. الدرس الجاري الآن وهو حصة هذا الأستاذ -> برتقالي فاقع بإطار ذهبي ونص أبيض صافي
                isCurrentActive && isTeacherLesson -> {
                    views.setTextColor(cellViewId, Color.parseColor("#FFFFFF"))
                    views.setInt(cellViewId, "setBackgroundResource", R.drawable.widget_active_teacher_cell_bg)
                }
                // 2. الدرس الجاري الآن لباقي الشعب -> زمردي شفاف بحدود نعناعية بارزة ونص أبيض صافي
                isCurrentActive && !isEmptySlot -> {
                    views.setTextColor(cellViewId, Color.parseColor("#FFFFFF"))
                    views.setInt(cellViewId, "setBackgroundResource", R.drawable.widget_active_cell_bg)
                }
                // 3. الدرس القادم (أثناء الاستراحة أو قبل الدوام) وهو حصة هذا الأستاذ -> سماوي بإطار ذهبي
                isUpcomingNext && isTeacherLesson -> {
                    views.setTextColor(cellViewId, Color.parseColor("#FEF9C3"))
                    views.setInt(cellViewId, "setBackgroundResource", R.drawable.widget_next_teacher_cell_bg)
                }
                // 4. الدرس القادم (أثناء الاستراحة أو قبل الدوام) لباقي الشعب -> بنفسجي ملكي بحدود واضحة
                isUpcomingNext && !isEmptySlot -> {
                    views.setTextColor(cellViewId, Color.parseColor("#FFFFFF"))
                    views.setInt(cellViewId, "setBackgroundResource", R.drawable.widget_next_cell_bg)
                }
                // 5. حصة للأستاذ في وقت آخر من اليوم -> أزرق ياقوتي واضح بحدود سماوية مضيئة
                isTeacherLesson -> {
                    views.setTextColor(cellViewId, Color.parseColor("#FFFFFF"))
                    views.setInt(cellViewId, "setBackgroundResource", R.drawable.widget_teacher_card_bg)
                }
                // 6. خانة فارغة / شاغر -> زجاج شفاف هادئ بحدود ناعمة
                isEmptySlot -> {
                    views.setTextColor(cellViewId, Color.parseColor("#94A3B8"))
                    views.setInt(cellViewId, "setBackgroundResource", R.drawable.widget_empty_cell_bg)
                }
                // 7. درس اعتيادي لمدرس آخر -> زجاج كحلي/بنفسجي متناوب بحدود سماوية بارزة ونص أبيض ناصع
                else -> {
                    views.setTextColor(cellViewId, Color.parseColor("#FFFFFF"))
                    views.setInt(cellViewId, "setBackgroundResource", normalCellDrawable)
                }
            }
        }

        if (rowHasTeacherNowOrNext) {
            views.setInt(R.id.row_title_text, "setBackgroundResource", R.drawable.widget_row_title_active_bg)
            views.setTextColor(R.id.row_title_text, Color.parseColor("#FEF08A"))
        }

        val fillInIntent = Intent()
        views.setOnClickFillInIntent(R.id.row_title_text, fillInIntent)

        return views
    }

    /**
     * تنسيق نص الخلية للاحتواء التلقائي (autoSizeTextType="uniform") مع الحفاظ على الاختصارات المعتمدة:
     * - الكلمات المفردة والمختصرة (مثل: اجتماعيات، رياضيات، E، إسلامية، اول أ، ثاني ب) تبقى
     *   على سطر واحد (maxLines=1) فيُصغّر النظام الخط تلقائياً عند الحاجة دون كسر أو قصّ الكلمة.
     * - فقط إذا وردت عبارة مخصّصة طويلة متعدّدة الكلمات (> 10 أحرف) تُقسّم عند فراغ الكلمات
     *   إلى سطرين متوازنين دون كسر أي كلمة.
     */
    private fun formatAutoFitCellText(rawText: String): Pair<String, Int> {
        val clean = rawText.trim().replace(Regex("\\s+"), " ")
        if (clean.isEmpty()) return "-" to 1
        val words = clean.split(" ")
        if (words.size == 1 || clean.length <= 10) {
            return clean to 1
        }
        var bestSplitIdx = 1
        var bestMaxLen = Int.MAX_VALUE
        for (splitIdx in 1 until words.size) {
            val line1Len = words.subList(0, splitIdx).joinToString(" ").length
            val line2Len = words.subList(splitIdx, words.size).joinToString(" ").length
            val maxLen = maxOf(line1Len, line2Len)
            if (maxLen < bestMaxLen) {
                bestMaxLen = maxLen
                bestSplitIdx = splitIdx
            }
        }
        val firstLine = words.subList(0, bestSplitIdx).joinToString(" ")
        val secondLine = words.subList(bestSplitIdx, words.size).joinToString(" ")
        return "$firstLine\n$secondLine" to 2
    }

    override fun getLoadingView(): RemoteViews? = null

    override fun getViewTypeCount(): Int = 1

    override fun getItemId(position: Int): Long = position.toLong()

    override fun hasStableIds(): Boolean = true

    private fun loadData() {
        gridRows.clear()
        try {
            val prefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
            val bossPrefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
            val legacyPrefs = context.getSharedPreferences("com.example.theboss_preferences", Context.MODE_PRIVATE)

            val rawScheduleJson = prefs.getString("synced_schedule", null)?.takeIf { it.isNotBlank() && it != "{}" }
                ?: bossPrefs.getString("synced_schedule", null)?.takeIf { it.isNotBlank() && it != "{}" }
                ?: legacyPrefs.getString("synced_schedule", null)?.takeIf { it.isNotBlank() && it != "{}" }
                ?: "{}"

            teacherName = (prefs.getString("teacher_name", null)?.takeIf { it.isNotBlank() }
                ?: bossPrefs.getString("teacher_name", null)?.takeIf { it.isNotBlank() }
                ?: legacyPrefs.getString("teacher_name", null)?.takeIf { it.isNotBlank() }
                ?: "").trim().lowercase()

            val currentDayArabic = WidgetScheduleHelper.getEffectiveDayArabic(context)
            val realTodayArabic = WidgetScheduleHelper.getRealCurrentDayArabic()
            val isViewingRealToday = (realTodayArabic.isNotBlank() && currentDayArabic == realTodayArabic)

            val lessonState = WidgetScheduleHelper.getCurrentLessonState(context)
            activeLessonNumber = if (isViewingRealToday && lessonState.isOngoing) lessonState.activeLessonNumber else 0
            nextLessonNumber = if (isViewingRealToday && !lessonState.isOngoing && lessonState.upcomingLessonNumber > 0) {
                lessonState.upcomingLessonNumber
            } else 0

            @Suppress("UNCHECKED_CAST")
            val rootObj = try {
                SharedHttpClient.gson.fromJson(rawScheduleJson, Map::class.java) as? Map<String, Any>
            } catch (_: Exception) {
                null
            }

            if (rootObj != null) {
                @Suppress("UNCHECKED_CAST")
                val actualMap = (rootObj["schedule_map"] as? Map<String, Any>) ?: rootObj
                val targetDayNorm = WidgetScheduleHelper.normArabic(currentDayArabic)
                val dayData = actualMap[currentDayArabic]
                    ?: actualMap.entries.firstOrNull { WidgetScheduleHelper.normArabic(it.key.toString()) == targetDayNorm }?.value

                if (dayData is List<*>) {
                    for (row in dayData) {
                        if (row is Map<*, *>) {
                            val grade = row["grade"]?.toString() ?: ""
                            val section = row["section"]?.toString() ?: ""
                            val rawClassName = if (grade.isNotBlank()) "$grade ($section)" else section
                            val className = WidgetScheduleHelper.formatClassLabelForWidget(rawClassName)
                            val lessons = row["lessons"] as? Map<*, *>
                            val lessonMap = mutableMapOf<Int, Pair<String, String>>()

                            if (lessons != null) {
                                for (i in 1..6) {
                                    val lessonObj = lessons["lesson$i"] as? Map<*, *>
                                    val subj = lessonObj?.get("subject")?.toString() ?: ""
                                    val teacher = lessonObj?.get("teacherName")?.toString() ?: ""
                                    val isOff = lessonObj?.get("isOff") == true || lessonObj?.get("isOff")?.toString() == "true"

                                    if (!isOff && (subj.isNotEmpty() || teacher.isNotEmpty())) {
                                        val cleanSubj = WidgetScheduleHelper.cleanSubjectName(subj)
                                        val cleanTeacher = WidgetScheduleHelper.cleanTeacherTwoPartName(teacher)
                                        lessonMap[i] = cleanSubj to cleanTeacher
                                    }
                                }
                            }
                            if (className.isNotEmpty()) {
                                gridRows.add(GridClassRow(className, lessonMap, grade, section))
                            }
                        }
                    }
                } else if (dayData is Map<*, *>) {
                    for ((clsKey, lessonsList) in dayData) {
                        val className = WidgetScheduleHelper.formatClassLabelForWidget(clsKey.toString())
                        val lessonMap = mutableMapOf<Int, Pair<String, String>>()
                        if (lessonsList is List<*>) {
                            lessonsList.forEachIndexed { idx, item ->
                                val itemStr = item?.toString() ?: ""
                                if (itemStr.isNotEmpty() && itemStr != "-") {
                                    val cleanSubj = WidgetScheduleHelper.cleanSubjectName(itemStr)
                                    lessonMap[idx + 1] = cleanSubj to ""
                                }
                            }
                        }
                        if (className.isNotEmpty()) {
                            gridRows.add(GridClassRow(className, lessonMap))
                        }
                    }
                }
            }

            gridRows.sortWith { r1, r2 -> WidgetScheduleHelper.compareClassNames(r1.className, r2.className) }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
}
