package com.theprincipal.keygen.model

data class OrgDistrictOption(
    val code: String,      // e.g. "KHL", "MQD", "BLD", "KHQ", "BCQ", or "ALL"
    val nameAr: String
)

data class OrgGovernorateOption(
    val code: String,      // e.g. "DYL", "BSR", "KR1", or "IQ" (National)
    val nameAr: String,
    val shortNameAr: String,
    val districts: List<OrgDistrictOption>
)

/**
 * Canonical Iraqi Educational Hierarchy synchronized with Supabase `org_units` and Desktop `iraqOrgHierarchy.ts`.
 * Mandatory selection by the Key Provider prevents 100% of spelling mismatches between schools and directorates.
 */
object OrgHierarchyRegistry {

    val ALL_DISTRICTS_OPTION = OrgDistrictOption(
        code = "ALL",
        nameAr = "كافة الأقسام (المديرية العامة للمحافظة بالكامل)"
    )

    val NATIONAL_OPTION = OrgGovernorateOption(
        code = "IQ",
        nameAr = "وزارة التربية — جمهورية العراق (البلد بالكامل)",
        shortNameAr = "العراق بالكامل",
        districts = listOf(
            OrgDistrictOption("ALL", "جميع المحافظات والأقسام")
        )
    )

    val GOVERNORATES: List<OrgGovernorateOption> = listOf(
        OrgGovernorateOption(
            code = "DYL",
            nameAr = "المديرية العامة لتربية ديالى",
            shortNameAr = "ديالى",
            districts = listOf(
                OrgDistrictOption("BCQ", "قسم تربية بعقوبة (المركز)"),
                OrgDistrictOption("KHL", "قسم تربية الخالص"),
                OrgDistrictOption("MQD", "قسم تربية المقدادية"),
                OrgDistrictOption("BLD", "قسم تربية بلدروز"),
                OrgDistrictOption("KHQ", "قسم تربية خانقين"),
                OrgDistrictOption("KFR", "قسم تربية كفري"),
                OrgDistrictOption("MND", "قسم تربية مندلي"),
                OrgDistrictOption("QRT", "قسم تربية قرة تبة"),
                OrgDistrictOption("SDY", "قسم تربية جلولاء والسعدية"),
                OrgDistrictOption("BHR", "قسم تربية بهرز وكنعان"),
                OrgDistrictOption("MNZ", "قسم تربية المنصورية"),
                OrgDistrictOption("WJH", "قسم تربية الوجيهية وأبي صيدا"),
                OrgDistrictOption("BNS", "قسم تربية خان بني سعد")
            )
        ),
        OrgGovernorateOption("KR1", "تربية بغداد / الكرخ الأولى", "الكرخ الأولى", listOf(
            OrgDistrictOption("CTR", "قسم المركز"),
            OrgDistrictOption("MNX", "قسم المنصور"),
            OrgDistrictOption("ABG", "قسم أبو غريب")
        )),
        OrgGovernorateOption("KR2", "تربية بغداد / الكرخ الثانية", "الكرخ الثانية", listOf(
            OrgDistrictOption("CTR", "قسم المركز والدورة"),
            OrgDistrictOption("BYA", "قسم البياع"),
            OrgDistrictOption("MHM", "قسم المحمودية")
        )),
        OrgGovernorateOption("KR3", "تربية بغداد / الكرخ الثالثة", "الكرخ الثالثة", listOf(
            OrgDistrictOption("KDM", "قسم الكاظمية"),
            OrgDistrictOption("SHL", "قسم الشعلة"),
            OrgDistrictOption("TRM", "قسم الطارمية")
        )),
        OrgGovernorateOption("RS1", "تربية بغداد / الرصافة الأولى", "الرصافة الأولى", listOf(
            OrgDistrictOption("ADM", "قسم الأعظمية"),
            OrgDistrictOption("SHB", "قسم الشعب"),
            OrgDistrictOption("HSS", "قسم الحسينية")
        )),
        OrgGovernorateOption("RS2", "تربية بغداد / الرصافة الثانية", "الرصافة الثانية", listOf(
            OrgDistrictOption("BGD", "قسم بغداد الجديدة"),
            OrgDistrictOption("MDN", "قسم المدائن"),
            OrgDistrictOption("ZFR", "قسم الزعفرانية")
        )),
        OrgGovernorateOption("RS3", "تربية بغداد / الرصافة الثالثة", "الرصافة الثالثة", listOf(
            OrgDistrictOption("SD1", "قسم مدينة الصدر الأولى"),
            OrgDistrictOption("SD2", "قسم مدينة الصدر الثانية")
        )),
        OrgGovernorateOption("BSR", "المديرية العامة لتربية البصرة", "البصرة", listOf(
            OrgDistrictOption("CTR", "قسم مركز البصرة"),
            OrgDistrictOption("ZBR", "قسم الزبير"),
            OrgDistrictOption("QRN", "قسم القرنة"),
            OrgDistrictOption("SHT", "قسم شط العرب"),
            OrgDistrictOption("ABK", "قسم أبي الخصيب"),
            OrgDistrictOption("FAW", "قسم الفاو")
        )),
        OrgGovernorateOption("NIN", "المديرية العامة لتربية نينوى", "نينوى", listOf(
            OrgDistrictOption("CTR", "قسم مركز الموصل"),
            OrgDistrictOption("TLA", "قسم تلعفر"),
            OrgDistrictOption("HMD", "قسم الحمدانية"),
            OrgDistrictOption("SNJ", "قسم سنجار")
        )),
        OrgGovernorateOption("SLH", "المديرية العامة لتربية صلاح الدين", "صلاح الدين", listOf(
            OrgDistrictOption("TKR", "قسم تكريت"),
            OrgDistrictOption("SMR", "قسم سامراء"),
            OrgDistrictOption("BLD", "قسم بلد"),
            OrgDistrictOption("DJL", "قسم الدجيل"),
            OrgDistrictOption("BJI", "قسم بيجي"),
            OrgDistrictOption("TUZ", "قسم طوزخورماتو")
        )),
        OrgGovernorateOption("ANB", "المديرية العامة لتربية الأنبار", "الأنبار", listOf(
            OrgDistrictOption("RMD", "قسم الرمادي"),
            OrgDistrictOption("FLJ", "قسم الفلوجة"),
            OrgDistrictOption("HIT", "قسم هيت"),
            OrgDistrictOption("HDT", "قسم حديثة")
        )),
        OrgGovernorateOption("KRK", "المديرية العامة لتربية كركوك", "كركوك", listOf(
            OrgDistrictOption("CTR", "قسم مركز كركوك"),
            OrgDistrictOption("HWJ", "قسم الحويجة"),
            OrgDistrictOption("DQQ", "قسم داقوق")
        )),
        OrgGovernorateOption("BBL", "المديرية العامة لتربية بابل", "بابل", listOf(
            OrgDistrictOption("HLL", "قسم مركز الحلة"),
            OrgDistrictOption("MSY", "قسم المسيب"),
            OrgDistrictOption("MHW", "قسم المحاويل"),
            OrgDistrictOption("HSH", "قسم الهاشمية")
        )),
        OrgGovernorateOption("KRB", "المديرية العامة لتربية كربلاء المقدسة", "كربلاء", listOf(
            OrgDistrictOption("CTR", "قسم مركز كربلاء"),
            OrgDistrictOption("HND", "قسم الهندية"),
            OrgDistrictOption("AWT", "قسم عين التمر")
        )),
        OrgGovernorateOption("NJF", "المديرية العامة لتربية النجف الأشرف", "النجف", listOf(
            OrgDistrictOption("CTR", "قسم مركز النجف"),
            OrgDistrictOption("KFA", "قسم الكوفة"),
            OrgDistrictOption("MND", "قسم المناذرة")
        )),
        OrgGovernorateOption("WST", "المديرية العامة لتربية واسط", "واسط", listOf(
            OrgDistrictOption("KUT", "قسم الكوت"),
            OrgDistrictOption("SWY", "قسم الصويرة"),
            OrgDistrictOption("HAY", "قسم الحي"),
            OrgDistrictOption("AZI", "قسم العزيزية")
        )),
        OrgGovernorateOption("QDS", "المديرية العامة لتربية القادسية", "القادسية", listOf(
            OrgDistrictOption("CTR", "قسم مركز الديوانية"),
            OrgDistrictOption("SHM", "قسم الشامية"),
            OrgDistrictOption("AFK", "قسم عفك")
        )),
        OrgGovernorateOption("MTH", "المديرية العامة لتربية المثنى", "المثنى", listOf(
            OrgDistrictOption("SMW", "قسم السماوة"),
            OrgDistrictOption("RMH", "قسم الرميثة"),
            OrgDistrictOption("KHD", "قسم الخضر")
        )),
        OrgGovernorateOption("DQR", "المديرية العامة لتربية ذي قار", "ذي قار", listOf(
            OrgDistrictOption("NSR", "قسم الناصرية"),
            OrgDistrictOption("SHT", "قسم الشطرة"),
            OrgDistrictOption("RFA", "قسم الرفاعي"),
            OrgDistrictOption("SQS", "قسم سوق الشيوخ")
        )),
        OrgGovernorateOption("MYS", "المديرية العامة لتربية ميسان", "ميسان", listOf(
            OrgDistrictOption("AMR", "قسم العمارة"),
            OrgDistrictOption("QSL", "قسم قلعة صالح"),
            OrgDistrictOption("MJR", "قسم المجر الكبير")
        )),
        OrgGovernorateOption("ERB", "المديرية العامة لتربية أربيل", "أربيل", listOf(
            OrgDistrictOption("CTR", "قسم مركز أربيل")
        )),
        OrgGovernorateOption("SLM", "المديرية العامة لتربية السليمانية", "السليمانية", listOf(
            OrgDistrictOption("CTR", "قسم مركز السليمانية")
        )),
        OrgGovernorateOption("DHK", "المديرية العامة لتربية دهوك", "دهوك", listOf(
            OrgDistrictOption("CTR", "قسم مركز دهوك")
        ))
    )

    fun governoratesForProduct(product: ProductType): List<OrgGovernorateOption> {
        return when (product) {
            ProductType.DIRECTORATE_PRIMARY_STAFFING,
            ProductType.DIRECTORATE_SECONDARY_STAFFING -> listOf(NATIONAL_OPTION) + GOVERNORATES
            else -> GOVERNORATES
        }
    }

    fun districtsFor(product: ProductType, governorate: OrgGovernorateOption): List<OrgDistrictOption> {
        if (governorate.code == "IQ") return governorate.districts
        return when (product) {
            ProductType.DIRECTORATE_PRIMARY_STAFFING,
            ProductType.DIRECTORATE_SECONDARY_STAFFING -> listOf(ALL_DISTRICTS_OPTION) + governorate.districts
            else -> governorate.districts
        }
    }
}
