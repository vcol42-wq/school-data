package com.school.system.data.network

import com.google.gson.Gson
import okhttp3.ConnectionPool
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

/**
 * Shared singleton HTTP & Retrofit factory to prevent repeated OkHttpClient,
 * thread-pool, connection-pool, and Gson allocations across sync repositories.
 */
object SharedHttpClient {

    val gson: Gson = Gson()

    private val converterFactory: GsonConverterFactory = GsonConverterFactory.create(gson)

    val client: OkHttpClient = OkHttpClient.Builder()
        .connectionPool(ConnectionPool(5, 2, TimeUnit.MINUTES))
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    private val retrofitCache = ConcurrentHashMap<String, Retrofit>()

    fun getRetrofit(baseUrl: String): Retrofit {
        val normalized = normalizeBaseUrl(baseUrl)
        return retrofitCache[normalized] ?: synchronized(retrofitCache) {
            retrofitCache[normalized] ?: run {
                if (retrofitCache.size >= 4) {
                    retrofitCache.clear()
                }
                Retrofit.Builder()
                    .baseUrl(normalized)
                    .client(client)
                    .addConverterFactory(converterFactory)
                    .build()
                    .also { retrofitCache[normalized] = it }
            }
        }
    }

    fun normalizeBaseUrl(url: String): String {
        var formatted = url.trim()
        if (!formatted.startsWith("http://") && !formatted.startsWith("https://")) {
            formatted = "https://$formatted"
        }
        return if (formatted.endsWith("/")) formatted else "$formatted/"
    }

    fun trimMemory() {
        try {
            client.connectionPool.evictAll()
            retrofitCache.clear()
        } catch (_: Exception) {}
    }
}
