package com.school.system.ui.components

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.SupportAgent
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.school.system.data.SyncRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

data class AndroidRemoteAccessStatus(
    val blocked: Boolean = false,
    val scope: String = "active",
    val reason: String = ""
)

object RemoteControlChecker {
    private const val CACHE_PREFS = "the_principal_remote_block_prefs"
    private const val KEY_BLOCKED = "is_blocked"
    private const val KEY_SCOPE = "block_scope"
    private const val KEY_REASON = "block_reason"

    private val client = OkHttpClient.Builder()
        .connectTimeout(6, TimeUnit.SECONDS)
        .readTimeout(6, TimeUnit.SECONDS)
        .build()

    fun getCachedStatus(context: Context): AndroidRemoteAccessStatus {
        val prefs = context.getSharedPreferences(CACHE_PREFS, Context.MODE_PRIVATE)
        val blocked = prefs.getBoolean(KEY_BLOCKED, false)
        if (!blocked) return AndroidRemoteAccessStatus()
        return AndroidRemoteAccessStatus(
            blocked = true,
            scope = prefs.getString(KEY_SCOPE, "school_suspended") ?: "school_suspended",
            reason = prefs.getString(KEY_REASON, "") ?: ""
        )
    }

    private fun saveCache(context: Context, status: AndroidRemoteAccessStatus) {
        val editor = context.getSharedPreferences(CACHE_PREFS, Context.MODE_PRIVATE).edit()
        if (status.blocked) {
            editor.putBoolean(KEY_BLOCKED, true)
                .putString(KEY_SCOPE, status.scope)
                .putString(KEY_REASON, status.reason)
                .apply()
        } else {
            editor.clear().apply()
        }
    }

    private fun resolveSchoolId(context: Context): String {
        val bossPrefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
        val diyalaPrefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
        return (
            bossPrefs.getString("school_id", null)
                ?: diyalaPrefs.getString("diyala_school_id", null)
                ?: diyalaPrefs.getString("school_id", null)
                ?: ""
        ).trim()
    }

    private fun resolveSupabaseUrl(context: Context): String {
        val bossPrefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
        val diyalaPrefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
        val saved = (
            bossPrefs.getString("supabase_url", null)
                ?: diyalaPrefs.getString("supabase_url", null)
                ?: ""
        ).trim()
        val base = if (saved.startsWith("http")) saved else SyncRepository.DEFAULT_SUPABASE_URL
        return if (base.endsWith("/")) base else "$base/"
    }

    private fun resolveSupabaseKey(context: Context): String {
        val bossPrefs = context.getSharedPreferences("the_boss_prefs", Context.MODE_PRIVATE)
        val diyalaPrefs = context.getSharedPreferences("diyala_school_prefs", Context.MODE_PRIVATE)
        val saved = (
            bossPrefs.getString("supabase_key", null)
                ?: diyalaPrefs.getString("supabase_key", null)
                ?: ""
        ).trim()
        return if (saved.length > 20) saved else SyncRepository.DEFAULT_ANON_KEY
    }

    suspend fun checkNow(context: Context): AndroidRemoteAccessStatus = withContext(Dispatchers.IO) {
        val schoolId = resolveSchoolId(context)
        val baseUrl = resolveSupabaseUrl(context)
        val apiKey = resolveSupabaseKey(context)

        try {
            val payload = JSONObject().apply {
                put("p_school_id", schoolId)
                put("p_license_key", "")
            }.toString()

            val reqBuilder = Request.Builder()
                .url("${baseUrl}rest/v1/rpc/check_app_access_status")
                .addHeader("apikey", apiKey)
                .addHeader("Authorization", "Bearer $apiKey")
                .addHeader("Content-Type", "application/json")
                .post(payload.toRequestBody("application/json; charset=utf-8".toMediaType()))

            if (schoolId.isNotBlank()) {
                reqBuilder.addHeader("x-school-id", schoolId)
            }

            client.newCall(reqBuilder.build()).execute().use { resp ->
                val bodyStr = resp.body?.string().orEmpty()
                if (resp.isSuccessful && bodyStr.isNotBlank()) {
                    val json = JSONObject(bodyStr)
                    val result = AndroidRemoteAccessStatus(
                        blocked = json.optBoolean("blocked", false),
                        scope = json.optString("scope", "active"),
                        reason = json.optString("reason", "")
                    )
                    saveCache(context, result)
                    return@withContext result
                }
            }
        } catch (_: Exception) {
            return@withContext getCachedStatus(context)
        }

        return@withContext getCachedStatus(context)
    }
}

@Composable
fun AndroidRemoteSuspensionScreen(
    status: AndroidRemoteAccessStatus,
    onRecheck: suspend () -> Unit
) {
    val context = LocalContext.current
    var isRechecking by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    val titleText = when (status.scope) {
        "global_emergency" -> "إيقاف طارئ للخدمة (صيانة / أمان)"
        "license_revoked" -> "تم إيقاف الترخيص مؤقتاً"
        else -> "تم تعليق خدمة المدرسة مؤقتاً"
    }

    fun openEmail() {
        try {
            val intent = Intent(Intent.ACTION_SENDTO).apply {
                data = Uri.parse("mailto:$DEVELOPER_CONTACT_EMAIL")
                putExtra(Intent.EXTRA_SUBJECT, "طلب إعادة تفعيل خدمة — The Principal")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            Toast.makeText(context, "البريد الإلكتروني: $DEVELOPER_CONTACT_EMAIL", Toast.LENGTH_LONG).show()
        }
    }

    fun openWhatsApp() {
        try {
            val encoded = URLEncoder.encode("السلام عليكم، أرجو المساعدة بخصوص إعادة تفعيل الخدمة في تطبيق The Principal.", "UTF-8")
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://api.whatsapp.com/send?text=$encoded")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            Toast.makeText(context, "يرجى التأكد من تثبيت واتساب", Toast.LENGTH_SHORT).show()
        }
    }

    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        listOf(Color(0xFF0F172A), Color(0xFF4C0519), Color(0xFF0F172A))
                    )
                )
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(18.dp),
            contentAlignment = Alignment.Center
        ) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(24.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 14.dp)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(
                                Brush.horizontalGradient(
                                    listOf(Color(0xFF9F1239), Color(0xFF881337), Color(0xFF0F172A))
                                )
                            )
                            .padding(20.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.Warning,
                                contentDescription = null,
                                tint = Color(0xFFFDE047),
                                modifier = Modifier.size(34.dp)
                            )
                            Column {
                                Text(
                                    text = titleText,
                                    color = Color.White,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 17.sp
                                )
                                Text(
                                    text = "بياناتك محفوظة بأمان ولم تُحذف — تواصل مع الإدارة الفنية للتسوية",
                                    color = Color(0xFFFECDD3),
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 11.5.sp
                                )
                            }
                        }
                    }

                    Column(
                        modifier = Modifier.padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Surface(
                            color = Color(0xFFFFF1F2),
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(1.5.dp, Color(0xFFFDA4AF))
                        ) {
                            Text(
                                text = status.reason.ifBlank {
                                    "تم إيقاف الوصول إلى التطبيق مؤقتاً من قبل الإدارة الفنية. يرجى التواصل مع المطوّر لإعادة التفعيل."
                                },
                                color = Color(0xFF881337),
                                fontWeight = FontWeight.Black,
                                fontSize = 14.sp,
                                lineHeight = 22.sp,
                                modifier = Modifier.padding(16.dp)
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Button(
                                onClick = { openEmail() },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB))
                            ) {
                                Icon(Icons.Default.Email, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("البريد", fontWeight = FontWeight.Black, fontSize = 12.sp)
                            }
                            Button(
                                onClick = { openWhatsApp() },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669))
                            ) {
                                Icon(Icons.Default.SupportAgent, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("واتساب", fontWeight = FontWeight.Black, fontSize = 12.sp)
                            }
                        }

                        Button(
                            onClick = {
                                if (!isRechecking) {
                                    isRechecking = true
                                    scope.launch {
                                        try {
                                            onRecheck()
                                        } finally {
                                            isRechecking = false
                                        }
                                    }
                                }
                            },
                            enabled = !isRechecking,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(50.dp),
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0F172A))
                        ) {
                            Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(
                                text = if (isRechecking) "جاري التحقق..." else "إعادة الفحص والتشغيل بعد التسوية",
                                fontWeight = FontWeight.Black,
                                fontSize = 14.sp
                            )
                        }
                    }
                }
            }
        }
    }
}
