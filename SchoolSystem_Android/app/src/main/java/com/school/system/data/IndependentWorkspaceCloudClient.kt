package com.school.system.data

import android.content.Context
import com.school.system.data.network.SharedHttpClient
import com.school.system.directorate.DirectorateCloudRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.Locale

data class IndependentWorkspaceSyncResult(
    val ok: Boolean,
    val role: String = "",
    val workspaceKey: String = "",
    val displayName: String = "",
    val payload: JSONObject = JSONObject(),
    val message: String = "",
    val error: String = ""
)

/**
 * Cloud sync client for Independent Teachers (`TCH-IND-...`) and Independent Students (`STD-IND-...`).
 * Shares the exact same `sync_independent_workspace` Supabase RPC with Desktop so independent
 * users can seamlessly sync their personal schedules, study sheets, tasks, and registers.
 */
object IndependentWorkspaceCloudClient {

    private const val PREFS_NAME = "independent_cloud_workspace_prefs"
    private const val KEY_LICENSE = "independent_cloud_key"
    private const val KEY_ROLE = "independent_cloud_role"
    private const val KEY_NAME = "independent_cloud_name"
    private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()

    fun isValidIndependentTeacherKey(raw: String): Boolean {
        val clean = raw.trim().uppercase(Locale.US)
        return clean.startsWith("TCH-IND-") && DirectorateCloudRepository.isValidUnifiedLicenseKey(clean)
    }

    fun isValidIndependentStudentKey(raw: String): Boolean {
        val clean = raw.trim().uppercase(Locale.US)
        return clean.startsWith("STD-IND-") && DirectorateCloudRepository.isValidUnifiedLicenseKey(clean)
    }

    fun getSavedKey(context: Context): String {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_LICENSE, "")?.trim().orEmpty()
    }

    fun saveVerifiedKey(context: Context, key: String, role: String, displayName: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_LICENSE, key.trim().uppercase(Locale.US))
            .putString(KEY_ROLE, role)
            .putString(KEY_NAME, displayName)
            .apply()
    }

    fun clearSavedKey(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().clear().apply()
    }

    suspend fun syncWorkspace(
        context: Context,
        licenseKey: String,
        action: String = "pull",
        displayName: String = "",
        payload: JSONObject? = null
    ): IndependentWorkspaceSyncResult = withContext(Dispatchers.IO) {
        val cleanKey = licenseKey.trim().uppercase(Locale.US)
        val isTeacher = isValidIndependentTeacherKey(cleanKey)
        val isStudent = isValidIndependentStudentKey(cleanKey)
        if (!isTeacher && !isStudent) {
            return@withContext IndependentWorkspaceSyncResult(
                ok = false,
                error = "الكود غير صالح. يلزم كود أستاذ مستقل (TCH-IND-...) أو طالب مستقل (STD-IND-...)."
            )
        }

        val roleStr = if (isTeacher) "teacher" else "student"
        val fallbackName = displayName.ifBlank { if (isTeacher) "أستاذ مستقل (سحابي)" else "طالب مستقل (سحابي)" }

        try {
            val baseUrl = SharedHttpClient.normalizeBaseUrl(SyncRepository.DEFAULT_SUPABASE_URL)
            val endpoint = "${baseUrl}rest/v1/rpc/sync_independent_workspace"
            val reqBody = JSONObject().apply {
                put("p_license_key", cleanKey)
                put("p_action", action)
                put("p_display_name", fallbackName)
                if (action == "push" && payload != null) {
                    put("p_payload", payload)
                } else {
                    put("p_payload", JSONObject.NULL)
                }
            }.toString()

            val request = Request.Builder()
                .url(endpoint)
                .post(reqBody.toRequestBody(JSON_MEDIA_TYPE))
                .addHeader("apikey", SyncRepository.DEFAULT_ANON_KEY)
                .addHeader("Authorization", "Bearer ${SyncRepository.DEFAULT_ANON_KEY}")
                .addHeader("Content-Type", "application/json")
                .addHeader("Accept", "application/json")
                .build()

            SharedHttpClient.client.newCall(request).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    // Save valid cryptographic key locally even if RPC not yet applied so user isn't blocked!
                    saveVerifiedKey(context, cleanKey, roleStr, fallbackName)
                    return@withContext IndependentWorkspaceSyncResult(
                        ok = true,
                        role = roleStr,
                        workspaceKey = cleanKey,
                        displayName = fallbackName,
                        message = "تم تفعيل الكود محلياً (سيُزامن فور تفعيل ملحق السحابة)."
                    )
                }
                val json = JSONObject(raw)
                if (!json.optBoolean("ok", false)) {
                    return@withContext IndependentWorkspaceSyncResult(
                        ok = false,
                        error = json.optString("error", "تعذر التحقق من الكود السحابي.")
                    )
                }
                val resolvedName = json.optString("display_name", fallbackName).ifBlank { fallbackName }
                saveVerifiedKey(context, cleanKey, roleStr, resolvedName)
                IndependentWorkspaceSyncResult(
                    ok = true,
                    role = json.optString("role", roleStr),
                    workspaceKey = json.optString("workspace_key", cleanKey),
                    displayName = resolvedName,
                    payload = json.optJSONObject("payload") ?: JSONObject(),
                    message = json.optString("message", "تمت المزامنة السحابية بنجاح ✓")
                )
            }
        } catch (_: Exception) {
            // Cryptographically valid key works offline too!
            saveVerifiedKey(context, cleanKey, roleStr, fallbackName)
            IndependentWorkspaceSyncResult(
                ok = true,
                role = roleStr,
                workspaceKey = cleanKey,
                displayName = fallbackName,
                message = "تم التفعيل محلياً — ستتم المزامنة السحابية فور توفر الإنترنت."
            )
        }
    }
}
