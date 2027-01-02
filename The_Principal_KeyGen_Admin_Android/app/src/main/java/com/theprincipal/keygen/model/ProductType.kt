package com.theprincipal.keygen.model

enum class ProductType(
    val code: String,
    val titleAr: String,
    val defaultTier: String,
    val downloadUrl: String
) {
    THE_PRINCIPAL_DESKTOP(
        code = "BOSS",
        titleAr = "ترخيص مدرسة حكومية — The Principal (BOSS-L1)",
        defaultTier = "L1",
        downloadUrl = "https://apps.microsoft.com/detail/9P0SWQHDT4H5"
    ),
    INDEPENDENT_SCHOOL(
        code = "BOSS",
        titleAr = "ترخيص مدرسة أهلية / مستقلة سحابية (BOSS-IND)",
        defaultTier = "IND",
        downloadUrl = "https://apps.microsoft.com/detail/9P0SWQHDT4H5"
    ),
    INDEPENDENT_TEACHER_CLOUD(
        code = "TCH",
        titleAr = "كود أستاذ مستقل سحابي — أندرويد وسطح المكتب (TCH-IND)",
        defaultTier = "IND",
        downloadUrl = "https://apps.microsoft.com/detail/9P0SWQHDT4H5"
    ),
    INDEPENDENT_STUDENT_CLOUD(
        code = "STD",
        titleAr = "كود طالب مستقل سحابي — الجدول والشيتات والتذكير (STD-IND)",
        defaultTier = "IND",
        downloadUrl = "https://apps.microsoft.com/detail/9P0SWQHDT4H5"
    ),
    DIRECTORATE_PRIMARY_STAFFING(
        code = "MLK",
        titleAr = "مفتاح بوابة ملاك التعليم الابتدائي (ثابت • معزول MLK-PRI)",
        defaultTier = "PRI",
        downloadUrl = "https://apps.microsoft.com/detail/9P0SWQHDT4H5"
    ),
    DIRECTORATE_SECONDARY_STAFFING(
        code = "MLK",
        titleAr = "مفتاح بوابة ملاك التعليم الثانوي الموحد (ثابت • معزول MLK-SEC)",
        defaultTier = "SEC",
        downloadUrl = "https://apps.microsoft.com/detail/9P0SWQHDT4H5"
    ),
    PRINCIPAL_COMPOSITE_CODE(
        code = "ADM",
        titleAr = "كود بوابة المدير والإشراف المركب (ADM-XXXX-XX)",
        defaultTier = "SUP",
        downloadUrl = "https://apps.microsoft.com/detail/9P0SWQHDT4H5"
    ),
    TEACHER_PAIRING_CODE(
        code = "TCH",
        titleAr = "كود ربط بوابة الأستاذ والمعلم (TCH-XXXX)",
        defaultTier = "EDU",
        downloadUrl = "https://apps.microsoft.com/detail/9P0SWQHDT4H5"
    ),
    STUDENT_PAIRING_CODE(
        code = "STU",
        titleAr = "كود ربط بوابة الطالب وولي الأمر (4 أرقام)",
        defaultTier = "STD",
        downloadUrl = "https://apps.microsoft.com/detail/9P0SWQHDT4H5"
    ),
    SMART_ACCOUNTS(
        code = "ACCT",
        titleAr = "منظومة الحسابات والمالية المدرسية",
        defaultTier = "L1",
        downloadUrl = "https://apps.microsoft.com/detail/9P0SWQHDT4H5"
    ),
    SMART_ATTENDANCE(
        code = "ATND",
        titleAr = "منظومة البصمة والدوام الذكي",
        defaultTier = "L1",
        downloadUrl = "https://apps.microsoft.com/detail/9P0SWQHDT4H5"
    )
}
