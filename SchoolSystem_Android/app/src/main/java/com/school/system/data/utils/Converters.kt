package com.school.system.data.utils

import androidx.room.TypeConverter
import com.school.system.data.network.SharedHttpClient

class Converters {
    @TypeConverter
    fun fromFloatList(list: List<Float>): String {
        return SharedHttpClient.gson.toJson(list)
    }

    @TypeConverter
    fun toFloatList(value: String): List<Float> {
        return try {
            SharedHttpClient.gson.fromJson(value, Array<Float>::class.java)?.toList() ?: emptyList()
        } catch (_: Exception) {
            emptyList()
        }
    }

    @TypeConverter
    fun fromStringList(list: List<String>): String {
        return SharedHttpClient.gson.toJson(list)
    }

    @TypeConverter
    fun toStringList(value: String): List<String> {
        return try {
            SharedHttpClient.gson.fromJson(value, Array<String>::class.java)?.toList() ?: emptyList()
        } catch (_: Exception) {
            emptyList()
        }
    }
}
