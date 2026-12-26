package com.theprincipal.keygen.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class CloudSchoolItem(
    val id: String,
    val name: String,
    val managerName: String,
    val schoolStage: String,
    val cloudPaused: Boolean,
    val cloudPauseReason: String,
    val adminNotice: String,
    val subscriptionExpiresAt: String,
    val autoPauseOnExpiry: Boolean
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
                            autoPauseOnExpiry = obj.optBoolean("auto_pause_on_expiry", false)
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
}
