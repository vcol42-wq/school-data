package com.school.system.utils

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import java.io.ByteArrayOutputStream

/**
 * أداة خفيفة وآمنة لضغط وتضمين الصور داخل التوجيهات والتحضيرات اليومية
 * بصيغة موحّدة متوافقة مع تطبيق سطح المكتب وتطبيق الطالب وخطط Supabase المجانية.
 */
object EmbeddedImageHelper {
    const val IMG_START = "[IMG_DATA]"
    const val IMG_END = "[/IMG_DATA]"

    /**
     * يضغط صورة مختارة من الهاتف بدقة مناسبة لقراءة الجداول والتحاضير (~80 - 200 KB)
     * مع مراعاة حدود الذاكرة في سياسة Google Play P90.
     */
    fun compressUriToDataUrl(context: Context, uri: Uri): Pair<String, Int>? {
        return try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.contentResolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, bounds)
            }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null

            var sampleSize = 1
            val maxDim = 1100
            val longest = maxOf(bounds.outWidth, bounds.outHeight)
            while (longest / sampleSize > maxDim) {
                sampleSize *= 2
            }

            val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
            val decoded = context.contentResolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, decodeOpts)
            } ?: return null

            val scaled: Bitmap = if (maxOf(decoded.width, decoded.height) > maxDim) {
                val ratio = maxDim.toFloat() / maxOf(decoded.width, decoded.height).toFloat()
                val w = (decoded.width * ratio).toInt().coerceAtLeast(1)
                val h = (decoded.height * ratio).toInt().coerceAtLeast(1)
                Bitmap.createScaledBitmap(decoded, w, h, true).also {
                    if (it !== decoded) decoded.recycle()
                }
            } else {
                decoded
            }

            val baos = ByteArrayOutputStream()
            var quality = 78
            scaled.compress(Bitmap.CompressFormat.JPEG, quality, baos)
            while (baos.size() > 240_000 && quality > 45) {
                baos.reset()
                quality -= 10
                scaled.compress(Bitmap.CompressFormat.JPEG, quality, baos)
            }
            scaled.recycle()

            val bytes = baos.toByteArray()
            val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
            val dataUrl = "data:image/jpeg;base64,$base64"
            val sizeKb = (bytes.size / 1024).coerceAtLeast(1)
            dataUrl to sizeKb
        } catch (_: Throwable) {
            null
        }
    }

    fun packTextWithImage(text: String, imageDataUrl: String?): String {
        val cleanText = text.trim()
        if (imageDataUrl.isNullOrBlank()) return cleanText
        val fallbackText = cleanText.ifBlank { "مرفق صورة رسمية (جدول / تحضير)" }
        return "$fallbackText\n$IMG_START${imageDataUrl.trim()}$IMG_END"
    }

    fun splitTextAndImageBase64(raw: String?): Pair<String, String?> {
        if (raw.isNullOrBlank()) return "" to null
        val start = raw.indexOf(IMG_START)
        val end = raw.indexOf(IMG_END)
        if (start == -1 || end <= start) return raw.trim() to null
        val rawImg = raw.substring(start + IMG_START.length, end).trim()
        val before = raw.substring(0, start).trim()
        val after = raw.substring(end + IMG_END.length).trim()
        val text = listOf(before, after).filter { it.isNotBlank() }.joinToString("\n").trim()
        if (rawImg.isBlank()) return text to null
        val commaIdx = rawImg.indexOf("base64,")
        val pureBase64 = if (commaIdx != -1) rawImg.substring(commaIdx + 7).trim() else rawImg
        return text to pureBase64
    }

    fun decodeBase64ToImageBitmap(base64Str: String?): ImageBitmap? {
        if (base64Str.isNullOrBlank()) return null
        return try {
            val bytes = Base64.decode(base64Str, Base64.DEFAULT)
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            var sampleSize = 1
            val longest = maxOf(bounds.outWidth, bounds.outHeight)
            while (longest / sampleSize > 1200) {
                sampleSize *= 2
            }
            val opts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)?.asImageBitmap()
        } catch (_: Throwable) {
            null
        }
    }
}
