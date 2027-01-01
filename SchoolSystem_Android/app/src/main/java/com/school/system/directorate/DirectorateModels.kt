package com.school.system.directorate

/**
 * Isolated data models for the Read-Only Directorate Staffing Portal (4th Gate).
 * Strictly separated from School Room DB, Grades, Attendance, and Sensitive PII.
 */
enum class DirectoratePool(val key: String, val labelAr: String, val badgeAr: String) {
    PRIMARY(
        key = "primary",
        labelAr = "ملاك التعليم الابتدائي المعزول",
        badgeAr = "حوض الابتدائي المغلق"
    ),
    SECONDARY(
        key = "secondary",
        labelAr = "ملاك التعليم الثانوي الموحد",
        badgeAr = "حوض الثانوي الموحد (متوسط • إعدادي • ثانوي • مسائي)"
    );

    companion object {
        fun fromKey(raw: String?): DirectoratePool =
            if (raw.equals("primary", ignoreCase = true)) PRIMARY else SECONDARY
    }
}

enum class StaffDutyCategory(val key: String) {
    TEACHING("teaching"),
    TRANSFERRED_IN("transferred_in"),
    PRINCIPAL("principal"),
    VICE_PRINCIPAL("vice_principal"),
    COUNSELOR("counselor"),
    ADMIN_STAFF("admin_staff"),
    SPECIAL_DUTY("special_duty"),
    ON_LEAVE("on_leave"),
    TRANSFERRED_OUT("transferred_out");

    companion object {
        fun fromKey(raw: String?): StaffDutyCategory =
            values().firstOrNull { it.key.equals(raw, ignoreCase = true) } ?: TEACHING
    }
}

data class DirectorateStaffItem(
    val staffCode: String = "",
    val name: String,
    val jobTitle: String,
    val specialization: String,
    val actualSubject: String,
    val assignedLessons: Int,
    val legalQuota: Int,
    val diffHours: Int,
    val status: String,
    val gender: String = "",
    val dutyCategory: StaffDutyCategory,
    val dutyLabel: String,
    val countsInSubject: Boolean,
    val schoolDirectYear: String = "",
    val birthYear: String = ""
)

data class DirectorateSubjectItem(
    val subject: String,
    val teachersCount: Int,
    val requiredLessons: Int,
    val availableQuota: Int,
    val assignedLessons: Int,
    val diffHours: Int,
    val status: String, // "balanced" | "surplus" | "vacancy"
    val unassignedLessons: Int = 0,
    val coveredByOtherSpecLessons: Int = 0,
    val urgentNeed: Boolean = false,
    val urgentNeedLabel: String = "لا توجد حاجة ماسة"
)

data class DirectorateSchoolItem(
    val schoolId: String,
    val schoolName: String,
    val pool: DirectoratePool,
    val stage: String,
    val shift: String,  // "morning" | "evening"
    val gender: String, // "boys" | "girls" | "mixed"
    val directorate: String,
    val district: String,
    val governorateCode: String = "",
    val districtCode: String = "",
    val orgVerified: Boolean = false,
    val managerName: String,
    val sectionsCount: Int,
    val studentsCount: Int,
    val vacantClassrooms: Int,
    val totalClassrooms: Int,
    val teachersTotal: Int, // Strictly excludes Principal
    val surplusSubjectsCount: Int,
    val vacancySubjectsCount: Int,
    val urgentSubjectsCount: Int,
    val urgentUnassignedLessons: Int,
    val updatedAt: String,
    val staff: List<DirectorateStaffItem>,
    val subjects: List<DirectorateSubjectItem>
) {
    val hasUrgentNeed: Boolean
        get() = urgentSubjectsCount > 0 || urgentUnassignedLessons > 0
}

data class DirectorateSettlementProposal(
    val id: String,
    val priorityRank: Int, // 1 = حاجة ماسة | 2 = مسدود مؤقتاً من اختصاص آخر | 3 = عجز نصاب
    val priorityLabel: String,
    val movementType: String, // "quota_completion" | "reallocation"
    val movementLabel: String,
    val subject: String,
    val sourceSchoolId: String,
    val sourceSchoolName: String,
    val sourceSchoolShift: String,
    val sourceSchoolGender: String,
    val targetSchoolId: String,
    val targetSchoolName: String,
    val targetSchoolShift: String,
    val targetSchoolGender: String,
    val teacherCode: String,
    val teacherName: String,
    val teacherGender: String,
    val teacherDirectYear: String,
    val teacherAssignedLessons: Int,
    val teacherLegalQuota: Int,
    val lessonsToCover: Int,
    val targetUnassignedLessons: Int,
    val justifications: List<String>
)

data class DirectorateUnresolvedVacancy(
    val schoolId: String,
    val schoolName: String,
    val subject: String,
    val priorityRank: Int,
    val priorityLabel: String,
    val unassignedLessons: Int,
    val shortageHours: Int,
    val reason: String
)

data class DirectorateSettlementPlan(
    val proposals: List<DirectorateSettlementProposal>,
    val unresolvedVacancies: List<DirectorateUnresolvedVacancy>,
    val coveredUrgentCount: Int,
    val totalHoursCovered: Int,
    val generatedAt: String
)

data class DirectorateCloudResult(
    val authorized: Boolean,
    val pool: DirectoratePool?,
    val label: String,
    val schools: List<DirectorateSchoolItem>,
    val fetchedAt: String,
    val error: String? = null,
    val fromCache: Boolean = false,
    val revoked: Boolean = false,
    val accessMode: String = "",
    val scopeLevel: String = "national",
    val countryCode: String = "IQ",
    val governorateCode: String = "ALL",
    val districtCode: String = "ALL"
)
