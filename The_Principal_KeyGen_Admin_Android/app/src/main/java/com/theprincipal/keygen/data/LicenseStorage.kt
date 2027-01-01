package com.theprincipal.keygen.data

import android.content.Context
import android.content.SharedPreferences
import com.google.gson.Gson
import com.theprincipal.keygen.model.IssuedLicense
import org.json.JSONArray

class LicenseStorage(context: Context) {

    private val prefs: SharedPreferences = context.getSharedPreferences("the_principal_keygen_vault", Context.MODE_PRIVATE)
    private val gson = Gson()
    private val keyListKey = "saved_issued_licenses_v1"

    /**
     * Parses saved licenses with strict null-safety via JSONArray so older records
     * (missing governorateName/districtName/etc.) NEVER produce null non-null Kotlin fields.
     */
    fun getAllLicenses(): List<IssuedLicense> {
        val json = prefs.getString(keyListKey, null) ?: return emptyList()
        return try {
            val arr = JSONArray(json)
            val result = ArrayList<IssuedLicense>(arr.length())
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val id = obj.optString("id", "").ifBlank { "lic_${i}_${obj.optLong("timestamp", System.currentTimeMillis())}" }
                val key = obj.optString("licenseKey", "").trim()
                if (key.isBlank()) continue
                result.add(
                    IssuedLicense(
                        id = id,
                        licenseKey = key,
                        productCode = obj.optString("productCode", "BOSS"),
                        productName = obj.optString("productName", "ترخيص منظومة The Principal"),
                        clientName = obj.optString("clientName", "جهة غير مسماة"),
                        clientPhone = obj.optString("clientPhone", ""),
                        paymentMethod = obj.optString("paymentMethod", ""),
                        notes = obj.optString("notes", ""),
                        governorateCode = obj.optString("governorateCode", ""),
                        governorateName = obj.optString("governorateName", ""),
                        districtCode = obj.optString("districtCode", ""),
                        districtName = obj.optString("districtName", ""),
                        timestamp = obj.optLong("timestamp", System.currentTimeMillis()),
                        formattedDate = obj.optString("formattedDate", "")
                    )
                )
            }
            result
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun saveLicense(license: IssuedLicense) {
        val current = getAllLicenses().toMutableList()
        current.add(0, license)
        val json = gson.toJson(current)
        prefs.edit().putString(keyListKey, json).apply()
    }

    fun deleteLicense(id: String) {
        val current = getAllLicenses().filter { it.id != id }
        val json = gson.toJson(current)
        prefs.edit().putString(keyListKey, json).apply()
    }

    fun clearAll() {
        prefs.edit().remove(keyListKey).apply()
    }

    fun exportAsCsv(): String {
        val list = getAllLicenses()
        val sb = StringBuilder()
        sb.append("المدرسة/المستفيد,البرنامج,كود التفعيل,الهاتف,طريقة الدفع,التاريخ,ملاحظات\n")
        for (item in list) {
            sb.append("\"${item.clientName}\",")
            sb.append("\"${item.productName}\",")
            sb.append("\"${item.licenseKey}\",")
            sb.append("\"${item.clientPhone}\",")
            sb.append("\"${item.paymentMethod}\",")
            sb.append("\"${item.formattedDate}\",")
            sb.append("\"${item.notes}\"\n")
        }
        return sb.toString()
    }
}
