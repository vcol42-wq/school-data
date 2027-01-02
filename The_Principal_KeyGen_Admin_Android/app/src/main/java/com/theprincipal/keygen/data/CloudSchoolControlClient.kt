package com.theprincipal.keygen.data

import android.content.Context
import com.theprincipal.keygen.model.OrgDistrictOption
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

data class CloudSchoolItem(
    val id: String,
    val name: String,
    val managerName: String,
    val schoolStage: String,
    val cloudPaused: Boolean,
    val cloudPauseReason: String,
    val adminNotice: String,
    val subscriptionExpiresAt: String,
    val autoPauseOnExpiry: Boolean,
    val governorateCode: String = "",
    val districtCode: String = "",
    val governorateName: String = "",
    val districtName: String = "",
    val orgVerified: Boolean = false,
    val isIndependent: Boolean = false
)

data class CloudActionResult(
    val ok: Boolean,
    val message: String
)

object CloudSchoolControlClient {
    private const val SUPABASE_URL = "https://pexehlvkpdhmpukjydwd.supabase.co"
    private const val SUPABASE_ANON_KEY =
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBleGVobHZrcGRobXB1a2p5ZHdkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4Njk4NDUsImV4cCI6MjEwMjQ0NTg0NX0.YFDRTLJnB56uD-rGtknex_NhycexP57WHhhTRVas5EY"

    private const val PREFS_NAME = "keygen_owner_cloud_prefs"
    private const val KEY_OWNER_SECRET = "owner_control_pin"
    const val DEFAULT_OWNER_SECRET = "TP-OWNER-2026"

    fun getSavedOwnerSecret(context: Context): String {
        val saved = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_OWNER_SECRET, null)
            ?.trim()
        return if (!saved.isNullOrBlank()) saved else DEFAULT_OWNER_SECRET
    }

    fun saveOwnerSecret(context: Context, secret: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_OWNER_SECRET, secret.trim())
            .apply()
    }

    private fun postRpc(rpcName: String, payload: JSONObject): JSONObject {
        val url = URL("$SUPABASE_URL/rest/v1/rpc/$rpcName")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 10_000
            readTimeout = 12_000
            doOutput = true
            setRequestProperty("apikey", SUPABASE_ANON_KEY)
            setRequestProperty("Authorization", "Bearer $SUPABASE_ANON_KEY")
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("Accept", "application/json")
        }

        OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
            writer.write(payload.toString())
            writer.flush()
        }

        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val body = if (stream != null) {
            BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { it.readText() }
        } else ""

        conn.disconnect()

        if (code !in 200..299) {
            val detail = try {
                JSONObject(body).optString("message", body)
            } catch (_: Exception) {
                body
            }
            throw IllegalStateException("خطأ السحابة ($code): ${detail.ifBlank { "تأكد من تنفيذ ملف supabase_remote_killswitch.sql في Supabase" }}")
        }

        return JSONObject(body)
    }

    suspend fun fetchLicensedSchools(adminSecret: String): Result<List<CloudSchoolItem>> =
        withContext(Dispatchers.IO) {
            try {
                val payload = JSONObject().apply {
                    put("p_admin_secret", adminSecret.trim())
                }
                val json = postRpc("admin_list_licensed_schools", payload)
                if (!json.optBoolean("ok", false)) {
                    return@withContext Result.failure(
                        IllegalStateException(json.optString("error", "تعذر جلب قائمة المدارس"))
                    )
                }

                val arr = json.optJSONArray("schools") ?: JSONArray()
                val list = mutableListOf<CloudSchoolItem>()
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    list.add(
                        CloudSchoolItem(
                            id = obj.optString("id", ""),
                            name = obj.optString("name", obj.optString("id", "")),
                            managerName = obj.optString("manager_name", "غير محدد"),
                            schoolStage = obj.optString("school_stage", ""),
                            cloudPaused = obj.optBoolean("cloud_paused", false),
                            cloudPauseReason = obj.optString("cloud_pause_reason", ""),
                            adminNotice = obj.optString("admin_notice", ""),
                            subscriptionExpiresAt = obj.optString("subscription_expires_at", ""),
                            autoPauseOnExpiry = obj.optBoolean("auto_pause_on_expiry", false),
                            governorateCode = obj.optString("governorate_code", ""),
                            districtCode = obj.optString("district_code", ""),
                            governorateName = obj.optString("governorate_name", ""),
                            districtName = obj.optString("district_name", ""),
                            orgVerified = obj.optBoolean("org_verified", false),
                            isIndependent = obj.optBoolean("is_independent", false)
                        )
                    )
                }
                Result.success(list)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun controlSchool(
        adminSecret: String,
        action: String,
        schoolId: String,
        message: String = "",
        expiresAt: String = "",
        autoPause: Boolean = false
    ): CloudActionResult = withContext(Dispatchers.IO) {
        try {
            val payload = JSONObject().apply {
                put("p_admin_secret", adminSecret.trim())
                put("p_action", action)
                put("p_school_id", schoolId)
                put("p_message", message)
                put("p_expires_at", expiresAt)
                put("p_auto_pause", autoPause)
            }
            val json = postRpc("admin_control_school_cloud", payload)
            val ok = json.optBoolean("ok", false)
            val msg = if (ok) {
                json.optString("message", "تم التحديث بنجاح ✓")
            } else {
                json.optString("error", "تعذر تنفيذ الأمر")
            }
            CloudActionResult(ok = ok, message = msg)
        } catch (e: Exception) {
            CloudActionResult(ok = false, message = e.message ?: "تعذر الاتصال بالسحابة")
        }
    }

    suspend fun assignSchoolOrg(
        adminSecret: String,
        schoolId: String,
        generalDirectorateCode: String,
        subDirectorateCode: String,
        isIndependent: Boolean
    ): CloudActionResult = withContext(Dispatchers.IO) {
        try {
            val payload = JSONObject().apply {
                put("p_admin_secret", adminSecret.trim())
                put("p_school_id", schoolId)
                put("p_general_directorate_code", generalDirectorateCode.trim().uppercase())
                put("p_sub_directorate_code", subDirectorateCode.trim().uppercase())
                put("p_is_independent", isIndependent)
            }
            val json = postRpc("admin_assign_school_org", payload)
            val ok = json.optBoolean("ok", false)
            val msg = if (ok) {
                json.optString("message", "تم ربط المدرسة بنجاح ✓")
            } else {
                json.optString("error", "تعذر تحديث انتماء المدرسة")
            }
            CloudActionResult(ok = ok, message = msg)
        } catch (e: Exception) {
            CloudActionResult(ok = false, message = e.message ?: "تعذر الاتصال بالسحابة")
        }
    }

    suspend fun fetchSubDirectorates(gdCode: String): Result<List<OrgDistrictOption>> =
        withContext(Dispatchers.IO) {
            try {
                val cleanGd = gdCode.trim().uppercase()
                if (cleanGd.isBlank() || cleanGd == "IQ" || cleanGd == "ALL") {
                    return@withContext Result.success(emptyList())
                }
                val encodedGd = URLEncoder.encode(cleanGd, "UTF-8")
                val url = URL(
                    "$SUPABASE_URL/rest/v1/org_units?parent_code=eq.$encodedGd&level=in.(sub_directorate,district)&is_active=eq.true&select=code,short_code,name_ar&order=sort_order.asc"
                )
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 10_000
                    readTimeout = 12_000
                    setRequestProperty("apikey", SUPABASE_ANON_KEY)
                    setRequestProperty("Authorization", "Bearer $SUPABASE_ANON_KEY")
                    setRequestProperty("Accept", "application/json")
                }

                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                val body = if (stream != null) {
                    BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { it.readText() }
                } else ""
                conn.disconnect()

                if (code !in 200..299) {
                    val detail = try {
                        JSONObject(body).optString("message", body)
                    } catch (_: Exception) {
                        body
                    }
                    return@withContext Result.failure(
                        IllegalStateException("تعذر جلب المديريات الفرعية ($code): ${detail.ifBlank { "تأكد من تنفيذ ملف supabase_national_hierarchy_v2.sql في Supabase" }}")
                    )
                }

                val arr = JSONArray(body)
                val list = mutableListOf<OrgDistrictOption>()
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val shortCode = obj.optString("short_code", "").trim().uppercase()
                    val nameAr = obj.optString("name_ar", "").trim()
                    val fullCode = obj.optString("code", "").trim().uppercase()
                    if (shortCode.isNotBlank() && nameAr.isNotBlank()) {
                        list.add(OrgDistrictOption(code = shortCode, nameAr = nameAr, fullCode = fullCode))
                    }
                }
                Result.success(list)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun createSubDirectorate(gdCode: String, nameAr: String): Result<OrgDistrictOption> =
        withContext(Dispatchers.IO) {
            try {
                val payload = JSONObject().apply {
                    put("p_general_directorate_code", gdCode.trim().uppercase())
                    put("p_name_ar", nameAr.trim())
                }
                val json = postRpc("create_sub_directorate", payload)
                val succeeded = json.optBoolean("success", json.optBoolean("ok", false))
                if (!succeeded) {
                    val errMsg = json.optString("message", json.optString("error", "تعذر إضافة المديرية الفرعية"))
                    return@withContext Result.failure(IllegalStateException(errMsg))
                }
                val shortCode = json.optString("short_code", "").trim().uppercase()
                val resolvedName = json.optString("name_ar", nameAr.trim()).trim()
                val fullCode = json.optString("code", "").trim().uppercase()
                if (shortCode.isBlank()) {
                    return@withContext Result.failure(IllegalStateException("استجابة غير مكتملة من السحابة"))
                }
                Result.success(OrgDistrictOption(code = shortCode, nameAr = resolvedName, fullCode = fullCode))
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
}
