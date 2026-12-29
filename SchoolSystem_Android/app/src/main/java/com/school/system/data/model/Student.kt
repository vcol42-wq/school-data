package com.school.system.data.model

import androidx.room.Embedded
import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "students")
data class Student(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val recordNumber: String,
    val fullName: String,
    val grade: String,
    val section: String,
    val subject: String,
    @Embedded val marks: StudentMarks = StudentMarks(),
    val historicalAbsences: Int = 0
)

data class StudentMarks(
    // الفصل الأول - الشهر الأول
    var m1Daily: List<Float> = List(5) { 0f },
    var m1Written: Float = 0f,
    var m1MonthAvg: Float = 0f, // Sum(m1Daily) + m1Written
    
    // الفصل الأول - الشهر الثاني
    var m2Daily: List<Float> = List(5) { 0f },
    var m2Written: Float = 0f,
    var m2MonthAvg: Float = 0f, // Sum(m2Daily) + m2Written

    // الفصل الأول - الشهر الثالث (اختياري مكتمل: يومي + تحريري + معدل)
    var m1Month3Daily: List<Float> = List(5) { 0f },
    var m1Month3Written: Float = 0f,
    var m1Month3Avg: Float = 0f,

    var term1Avg: Float = 0f, // (m1 + m2) / 2 أو (m1 + m2 + m1Month3) / 3 عند تفعيل الشهر الثالث
    
    // نصف السنة
    var midtermOral: List<Float> = List(5) { 0f },
    var midtermScore: Float = 0f,
    var midtermTotal: Float = 0f, // Sum(midtermOral) + midtermScore
    var midtermFinalGrade: Float = 0f, // Result stored for display in registers

    // الفصل الثاني - الشهر الثالث (الشهر الأول من ف2)
    var m3Daily: List<Float> = List(5) { 0f },
    var m3Written: Float = 0f,
    var m3MonthAvg: Float = 0f, // Sum(m3Daily) + m3Written

    // الفصل الثاني - الشهر الرابع (الشهر الثاني من ف2)
    var m4Daily: List<Float> = List(5) { 0f },
    var m4Written: Float = 0f,
    var m4MonthAvg: Float = 0f, // Sum(m4Daily) + m4Written

    // الفصل الثاني - الشهر الثالث الاختياري (مكتمل: يومي + تحريري + معدل)
    var m2Month3Daily: List<Float> = List(5) { 0f },
    var m2Month3Written: Float = 0f,
    var m2Month3Avg: Float = 0f,

    var term2Avg: Float = 0f, // (m3 + m4) / 2 أو (m3 + m4 + m2Month3) / 3 عند تفعيل الشهر الثالث
    
    var annualAverage: Float = 0f, // (term1Avg + midtermFinalGrade + term2Avg) / 3
    
    // الامتحان النهائي
    var finalOral: List<Float> = List(5) { 0f },
    var finalWrittenD1: Float = 0f,
    var finalWrittenD2: Float? = null,
    
    var finalExamTotal: Float = 0f, // (Sum(finalOral) + (D2 ?: D1)) / 2
    var finalGrade: Float = 0f,     // (annualAverage + finalExamTotal) / 2
    
    var result: String = "مستمر",
    var status: String = "مستمر"
)

// Helper to determine the latest recorded meaningful score for display
fun StudentMarks.latestRecordedScore(): Float {
    if (this.finalGrade > 0f) return this.finalGrade
    if (this.annualAverage > 0f) return this.annualAverage
    if (this.term2Avg > 0f) return this.term2Avg
    if (this.m2Month3Avg > 0f) return this.m2Month3Avg
    if (this.m4MonthAvg > 0f) return this.m4MonthAvg
    if (this.m3MonthAvg > 0f) return this.m3MonthAvg
    if (this.midtermFinalGrade > 0f) return this.midtermFinalGrade
    if (this.term1Avg > 0f) return this.term1Avg
    if (this.m1Month3Avg > 0f) return this.m1Month3Avg
    if (this.m2MonthAvg > 0f) return this.m2MonthAvg
    if (this.m1MonthAvg > 0f) return this.m1MonthAvg
    return 0f
}

fun StudentMarks.latestRecordedScoreInt(): Int = latestRecordedScore().toInt()
