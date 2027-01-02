package com.theprincipal.keygen.logic

object LicenseGeneratorEngine {

    /**
     * Mathematical 2-character hex checksum matching Desktop & Web validation.
     */
    fun computeChecksum(base: String): String {
        val clean = base.replace(Regex("[^0-9A-Z]"), "")
        var hash = 0x55AA
        for (ch in clean) {
            hash = ((hash shl 5) - hash) + ch.code
            hash = hash and 0xFFFF
        }
        val hex = Math.abs(hash).toString(16).uppercase().padStart(4, '0')
        return hex.substring(hex.length - 2)
    }

    /**
     * Generate a unified license key:
     * Format: [PROD]-[TIER]-[P1]-[P2]-[CHECKSUM]
     * Example: BOSS-L1-8492-3310-7B
     */
    fun generateUnifiedLicense(productCode: String, tier: String = "L1"): String {
        val p1 = (1000..9999).random()
        val p2 = (1000..9999).random()
        val base = "$productCode-$tier-$p1-$p2"
        val checksum = computeChecksum(base)
        return "$base-$checksum"
    }

    /**
     * Generate a unified hierarchical provider-stamped license key:
     * Format: [PROD]-[TIER]-[GOV|IQ]-[DIST|ALL]-[P1]-[P2]-[CHECKSUM]
     * Examples:
     * - School in Khales / Diyala:       BOSS-L1-DYL-KHL-4821-9310-A7
     * - Secondary Staffing Khales only:  MLK-SEC-DYL-KHL-6120-8455-3B
     * - Secondary Staffing ALL Diyala:   MLK-SEC-DYL-ALL-7319-5502-9E
     * - Secondary Staffing ALL Iraq:     MLK-SEC-IQ-ALL-9041-2278-C4
     */
    fun generateScopedUnifiedLicense(
        productCode: String,
        tier: String,
        governorateCode: String,
        districtCode: String
    ): String {
        val gov = governorateCode.trim().uppercase().ifBlank { "DYL" }
        val dist = districtCode.trim().uppercase().ifBlank { "ALL" }
        val p1 = (1000..9999).random()
        val p2 = (1000..9999).random()
        val base = "$productCode-$tier-$gov-$dist-$p1-$p2"
        val checksum = computeChecksum(base)
        return "$base-$checksum"
    }

    fun generateCodeForProduct(
        product: com.theprincipal.keygen.model.ProductType,
        governorateCode: String? = null,
        districtCode: String? = null
    ): String {
        val gov = governorateCode?.trim()?.uppercase().orEmpty()
        val dist = districtCode?.trim()?.uppercase().orEmpty()
        return when (product) {
            com.theprincipal.keygen.model.ProductType.THE_PRINCIPAL_DESKTOP -> {
                if (gov.isNotBlank() && dist.isNotBlank() && gov != "IQ" && dist != "ALL") {
                    generateScopedUnifiedLicense("BOSS", "L1", gov, dist)
                } else {
                    generateUnifiedLicense("BOSS", "L1")
                }
            }
            com.theprincipal.keygen.model.ProductType.INDEPENDENT_SCHOOL -> {
                val gdSeg = if (gov.isNotBlank() && gov != "ALL") gov else "IQ"
                val p1 = (1000..9999).random()
                val p2 = (1000..9999).random()
                val base = "BOSS-IND-$gdSeg-$p1-$p2"
                "$base-${computeChecksum(base)}"
            }
            com.theprincipal.keygen.model.ProductType.INDEPENDENT_TEACHER_CLOUD -> {
                generateUnifiedLicense("TCH", "IND")
            }
            com.theprincipal.keygen.model.ProductType.INDEPENDENT_STUDENT_CLOUD -> {
                generateUnifiedLicense("STD", "IND")
            }
            com.theprincipal.keygen.model.ProductType.DIRECTORATE_PRIMARY_STAFFING -> {
                if (gov.isNotBlank() && dist.isNotBlank()) {
                    generateScopedUnifiedLicense("MLK", "PRI", gov, dist)
                } else {
                    generateUnifiedLicense("MLK", "PRI")
                }
            }
            com.theprincipal.keygen.model.ProductType.DIRECTORATE_SECONDARY_STAFFING -> {
                if (gov.isNotBlank() && dist.isNotBlank()) {
                    generateScopedUnifiedLicense("MLK", "SEC", gov, dist)
                } else {
                    generateUnifiedLicense("MLK", "SEC")
                }
            }
            com.theprincipal.keygen.model.ProductType.PRINCIPAL_COMPOSITE_CODE -> {
                val p1 = (1000..9999).random()
                val suffix = ('A'..'Z').random().toString() + (1..9).random()
                "ADM-$p1-$suffix"
            }
            com.theprincipal.keygen.model.ProductType.TEACHER_PAIRING_CODE -> {
                val p1 = (1000..9999).random()
                "TCH-$p1"
            }
            com.theprincipal.keygen.model.ProductType.STUDENT_PAIRING_CODE -> {
                (1000..9999).random().toString()
            }
            else -> {
                generateUnifiedLicense(product.code, product.defaultTier)
            }
        }
    }

    /**
     * Verify whether a given key conforms to the unified algorithm.
     */
    fun verifyLicense(key: String): Boolean {
        val parts = key.trim().uppercase().split("-")
        if (parts.size < 3) return false
        val lastPart = parts.last()
        if (lastPart.length == 2) {
            val base = parts.dropLast(1).joinToString("-")
            return computeChecksum(base) == lastPart
        }
        return key.startsWith("BOSS-") && key.length >= 14
    }
}
