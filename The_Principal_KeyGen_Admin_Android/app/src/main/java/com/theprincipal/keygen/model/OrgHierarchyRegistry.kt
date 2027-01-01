package com.theprincipal.keygen.model

data class OrgDistrictOption(
    val code: String,      // Dynamic canonical short code: "D01", "D02"... or "ALL"
    val nameAr: String,
    val fullCode: String = ""
)

data class OrgGeneralDirectorateOption(
    val code: String,          // Fixed national code: "KR1".."RS3", "DYL", "BSR", ..., or "IQ"
    val provinceCode: String,  // e.g. "PRV-BGD", "PRV-DYL", or "IQ"
    val provinceNameAr: String,
    val nameAr: String,
    val shortNameAr: String
)

data class OrgProvinceOption(
    val code: String, // "PRV-BGD".."PRV-DHK" or "IQ"
    val nameAr: String,
    val generalDirectorates: List<OrgGeneralDirectorateOption>
)

/**
 * Unbiased Iraqi National Educational Hierarchy Constants.
 * Strictly Fixed National Constants ONLY:
 *   - Country (IQ)
 *   - 18 Provinces (المحافظات الثابتة)
 *   - 23 General Directorates (المديريات العامة الثابتة: 6 في بغداد + 1 لكل محافظة)
 *
 * Sub-Directorates / Districts (المديريات الفرعية) are NEVER hardcoded here:
 * they are managed dynamically in Supabase `org_units` via KeyGen (`+ إضافة مديرية فرعية`).
 */
object OrgHierarchyRegistry {

    val ALL_SUB_DIRECTORATES_OPTION = OrgDistrictOption(
        code = "ALL",
        nameAr = "كافة المديريات الفرعية (المديرية العامة بالكامل)",
        fullCode = "ALL"
    )

    val NATIONAL_ALL_OPTION = OrgDistrictOption(
        code = "ALL",
        nameAr = "جميع المحافظات والمديريات العامة والفرعية",
        fullCode = "IQ-ALL"
    )

    val NATIONAL_GD = OrgGeneralDirectorateOption(
        code = "IQ",
        provinceCode = "IQ",
        provinceNameAr = "وزارة التربية — جمهورية العراق",
        nameAr = "وزارة التربية — جمهورية العراق (البلد بالكامل)",
        shortNameAr = "العراق بالكامل"
    )

    val NATIONAL_PROVINCE = OrgProvinceOption(
        code = "IQ",
        nameAr = "🇮🇶 وزارة التربية — جمهورية العراق (البلد بالكامل)",
        generalDirectorates = listOf(NATIONAL_GD)
    )

    val PROVINCES: List<OrgProvinceOption> = listOf(
        OrgProvinceOption(
            code = "PRV-BGD",
            nameAr = "محافظة بغداد",
            generalDirectorates = listOf(
                OrgGeneralDirectorateOption("KR1", "PRV-BGD", "محافظة بغداد", "المديرية العامة لتربية بغداد / الكرخ الأولى", "الكرخ الأولى"),
                OrgGeneralDirectorateOption("KR2", "PRV-BGD", "محافظة بغداد", "المديرية العامة لتربية بغداد / الكرخ الثانية", "الكرخ الثانية"),
                OrgGeneralDirectorateOption("KR3", "PRV-BGD", "محافظة بغداد", "المديرية العامة لتربية بغداد / الكرخ الثالثة", "الكرخ الثالثة"),
                OrgGeneralDirectorateOption("RS1", "PRV-BGD", "محافظة بغداد", "المديرية العامة لتربية بغداد / الرصافة الأولى", "الرصافة الأولى"),
                OrgGeneralDirectorateOption("RS2", "PRV-BGD", "محافظة بغداد", "المديرية العامة لتربية بغداد / الرصافة الثانية", "الرصافة الثانية"),
                OrgGeneralDirectorateOption("RS3", "PRV-BGD", "محافظة بغداد", "المديرية العامة لتربية بغداد / الرصافة الثالثة", "الرصافة الثالثة")
            )
        ),
        singleGdProvince("PRV-BSR", "محافظة البصرة", "BSR", "المديرية العامة لتربية البصرة", "البصرة"),
        singleGdProvince("PRV-NIN", "محافظة نينوى", "NIN", "المديرية العامة لتربية نينوى", "نينوى"),
        singleGdProvince("PRV-DYL", "محافظة ديالى", "DYL", "المديرية العامة لتربية ديالى", "ديالى"),
        singleGdProvince("PRV-SLH", "محافظة صلاح الدين", "SLH", "المديرية العامة لتربية صلاح الدين", "صلاح الدين"),
        singleGdProvince("PRV-ANB", "محافظة الأنبار", "ANB", "المديرية العامة لتربية الأنبار", "الأنبار"),
        singleGdProvince("PRV-KRK", "محافظة كركوك", "KRK", "المديرية العامة لتربية كركوك", "كركوك"),
        singleGdProvince("PRV-BBL", "محافظة بابل", "BBL", "المديرية العامة لتربية بابل", "بابل"),
        singleGdProvince("PRV-KRB", "محافظة كربلاء المقدسة", "KRB", "المديرية العامة لتربية كربلاء المقدسة", "كربلاء"),
        singleGdProvince("PRV-NJF", "محافظة النجف الأشرف", "NJF", "المديرية العامة لتربية النجف الأشرف", "النجف"),
        singleGdProvince("PRV-WST", "محافظة واسط", "WST", "المديرية العامة لتربية واسط", "واسط"),
        singleGdProvince("PRV-QDS", "محافظة القادسية", "QDS", "المديرية العامة لتربية القادسية", "القادسية"),
        singleGdProvince("PRV-MTH", "محافظة المثنى", "MTH", "المديرية العامة لتربية المثنى", "المثنى"),
        singleGdProvince("PRV-DQR", "محافظة ذي قار", "DQR", "المديرية العامة لتربية ذي قار", "ذي قار"),
        singleGdProvince("PRV-MYS", "محافظة ميسان", "MYS", "المديرية العامة لتربية ميسان", "ميسان"),
        singleGdProvince("PRV-ERB", "محافظة أربيل", "ERB", "المديرية العامة لتربية أربيل", "أربيل"),
        singleGdProvince("PRV-SLM", "محافظة السليمانية", "SLM", "المديرية العامة لتربية السليمانية", "السليمانية"),
        singleGdProvince("PRV-DHK", "محافظة دهوك", "DHK", "المديرية العامة لتربية دهوك", "دهوك")
    )

    private fun singleGdProvince(
        provinceCode: String,
        provinceNameAr: String,
        gdCode: String,
        gdNameAr: String,
        shortNameAr: String
    ): OrgProvinceOption {
        return OrgProvinceOption(
            code = provinceCode,
            nameAr = provinceNameAr,
            generalDirectorates = listOf(
                OrgGeneralDirectorateOption(
                    code = gdCode,
                    provinceCode = provinceCode,
                    provinceNameAr = provinceNameAr,
                    nameAr = gdNameAr,
                    shortNameAr = shortNameAr
                )
            )
        )
    }

    fun provincesForProduct(product: ProductType): List<OrgProvinceOption> {
        return when (product) {
            ProductType.DIRECTORATE_PRIMARY_STAFFING,
            ProductType.DIRECTORATE_SECONDARY_STAFFING -> listOf(NATIONAL_PROVINCE) + PROVINCES
            else -> PROVINCES
        }
    }

    fun buildSubDirectorateOptions(
        product: ProductType,
        gd: OrgGeneralDirectorateOption,
        dynamicSubs: List<OrgDistrictOption>
    ): List<OrgDistrictOption> {
        if (gd.code == "IQ") return listOf(NATIONAL_ALL_OPTION)
        return when (product) {
            ProductType.DIRECTORATE_PRIMARY_STAFFING,
            ProductType.DIRECTORATE_SECONDARY_STAFFING -> listOf(ALL_SUB_DIRECTORATES_OPTION) + dynamicSubs
            else -> dynamicSubs
        }
    }
}
