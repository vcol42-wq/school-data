package com.school.system.data.network

import android.graphics.Bitmap
import android.util.Base64
import com.school.system.data.dao.ConfigDao
import kotlinx.coroutines.flow.first
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.io.ByteArrayOutputStream
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class GeminiAssistantService @Inject constructor(
    private val configDao: ConfigDao
) {
    private val geminiApi: GeminiApi by lazy {
        SharedHttpClient
            .getRetrofit("https://generativelanguage.googleapis.com/")
            .create(GeminiApi::class.java)
    }

    suspend fun getEffectiveApiKey(): String {
        val config = configDao.getConfig().first()
        val key = config?.geminiApiKey?.ifEmpty { config.cloudGeminiKey }?.ifEmpty { null }
        return key.orEmpty()
    }

    suspend fun extractArabicNamesFromImage(bitmap: Bitmap): String {
        val apiKey = getEffectiveApiKey()
        if (apiKey.isBlank()) return ""
        var scaledBitmap: Bitmap? = null
        return try {
            val maxDim = 1600
            val uploadBitmap = if (bitmap.width > maxDim || bitmap.height > maxDim) {
                val ratio = minOf(maxDim.toFloat() / bitmap.width, maxDim.toFloat() / bitmap.height)
                val targetW = (bitmap.width * ratio).toInt().coerceAtLeast(1)
                val targetH = (bitmap.height * ratio).toInt().coerceAtLeast(1)
                Bitmap.createScaledBitmap(bitmap, targetW, targetH, true).also {
                    if (it !== bitmap) scaledBitmap = it
                }
            } else {
                bitmap
            }
            val byteArrayOutputStream = ByteArrayOutputStream()
            uploadBitmap.compress(Bitmap.CompressFormat.JPEG, 82, byteArrayOutputStream)
            val base64Image = Base64.encodeToString(byteArrayOutputStream.toByteArray(), Base64.NO_WRAP)

            val prompt = "اقرأ أسماء الطلاب المكتوبة باللغة العربية بوضوح في هذه الصورة المرفقة (سواء كانت ورقة مطبوعة أو بخط اليد). اكتب كل اسم طالب رباعي أو ثلاثي في سطر مستقل فقط بدون أرقام تسلسلية وبدون كلمات إضافية."

            val request = GeminiRequest(
                contents = listOf(
                    Content(
                        parts = listOf(
                            Part(text = prompt),
                            Part(inlineData = InlineData(data = base64Image))
                        )
                    )
                )
            )

            val response = geminiApi.generateContent(apiKey, request)
            if (response.isSuccessful) {
                val answer = response.body()?.candidates?.firstOrNull()?.content?.parts?.firstOrNull()?.text
                if (!answer.isNullOrBlank()) return answer
            }
            ""
        } catch (e: Exception) {
            e.printStackTrace()
            ""
        } finally {
            try {
                scaledBitmap?.let { if (!it.isRecycled) it.recycle() }
            } catch (_: Exception) {}
        }
    }

    suspend fun askGemini(prompt: String): String {
        val apiKey = getEffectiveApiKey()
        if (apiKey.isBlank()) return generateTeacherSmartAssistant(prompt)

        return try {
            val request = GeminiRequest(
                contents = listOf(Content(parts = listOf(Part(text = prompt))))
            )
            val response = geminiApi.generateContent(apiKey, request)
            if (response.isSuccessful) {
                val answer = response.body()?.candidates?.firstOrNull()?.content?.parts?.firstOrNull()?.text
                if (!answer.isNullOrBlank()) return answer
            }
            generateTeacherSmartAssistant(prompt)
        } catch (e: Exception) {
            // Regional block or network error fallback
            generateTeacherSmartAssistant(prompt)
        }
    }

    private fun generateTeacherSmartAssistant(prompt: String): String {
        val p = prompt.trim().lowercase()

        return when {
            p.contains("امتحان") || p.contains("اسئلة") || p.contains("أسئلة") || p.contains("اختبار") -> {
                """
                📝 **نموذج أسئلة امتحانية مقترحة من المساعد الذكي:**
                
                **السؤال الأول (تعاريف وقواعد أساسية - 20 درجة):**
                عرّف المصطلحات المركزية في الموضوع مع ذكر مثال توضيحي لكل منها.
                
                **السؤال الثاني (تطبيق ومسائل - 30 درجة):**
                أجب عن مسألتين تطبيقيتين من تمارين الكتاب المقررة.
                
                **السؤال الثالث (علل أو قارن - 25 درجة):**
                بيّن السبب العلمي أو قارن بين المفاهيم المتقاربة في الدرس.
                
                **السؤال الرابع (اختيارات وصح/خطأ - 25 درجة):**
                اختر الإجابة الصحيحة مع تصحيح الخطأ إن وجد.
                
                💡 **ملاحظة تربوية:** تم توزيع الدرجات حسب التعليمات الوزارية لضمان الشمولية والتدرج في الصعوبة.
                """.trimIndent()
            }
            p.contains("خطة") || p.contains("تحضير") || p.contains("درس") -> {
                """
                📋 **خطة درس نموذجية مقترحة:**
                • **الموضوع:** ${prompt.take(30)}
                • **الهدف العام:** إكساب الطلاب المفاهيم الأساسية والمهارات التطبيقية للدرس.
                • **التهيئة والتمهيد (5 دقائق):** مراجعة الدرس السابق وطرح سؤال استثارة ذهنية.
                • **العرض والشرح (25 دقيقة):** استخدام السبورة والأمثلة التوضيحية مع إشراك الطلاب.
                • **التقويم والتطبيق (10 دقائق):** حل تمرين نموذجي للتأكد من استيعاب الصف.
                • **الواجب البيتي (5 دقائق):** تحديد تمارين الكتاب للمتابعة المنزلية.
                """.trimIndent()
            }
            p.contains("ضعيف") || p.contains("راسب") || p.contains("درجات") || p.contains("غياب") -> {
                """
                📊 **توجيه إداري وتربوي لمعالجة مستويات الطلاب:**
                1. حصر الطلاب الحاصلين على درجات أقل من 50 وتحديد نقاط الضعف لكل طالب.
                2. جدولة حصص تقوية مكثفة أو مجموعات تعلم تعاوني بين الطلاب المتميزين والضعاف.
                3. التواصل مع ولي الأمر فور تكرار الغياب أو انخفاض المستوى الشهري.
                """.trimIndent()
            }
            else -> {
                """
                ✨ **مساعد المعلم الذكي (م.كعب بن مالك):**
                تم استلام طلبك: "$prompt".
                أنا جاهز لمساعدتك في إعداد الخطط الدراسية، صياغة نماذج الأسئلة الامتحانية، تحليل درجات الطلاب، وتوزيع المنهج الدراسي بدقة واحترافية.
                """.trimIndent()
            }
        }
    }
}
