# ==============================================================================
# R8 Full-Mode DEX Optimization, Shrinking & Obfuscation Rules
# Compliant with Google Play Product Requirements (>= 25% DEX optimization)
# ==============================================================================

# Repackage obfuscated classes into the root package to shrink DEX string tables
# and maximize obfuscation coverage.
-repackageclasses ''

# Strip debug/verbose/info Logcat calls in release builds to shrink DEX & avoid
# runtime string allocations. Keep Log.w / Log.e for diagnostics.
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
    public static int i(...);
    public static boolean isLoggable(java.lang.String, int);
}

# Preserve generic signatures and runtime annotations required by Retrofit & Gson
# (TypeToken, Response<List<T>>, @SerializedName, @GET/@POST).
-keepattributes Signature,*Annotation*,EnclosingMethod,InnerClasses

# ==================== Gson & Serialization DTOs ====================
# Gson, Retrofit, Room, Hilt, CameraX, ML Kit, Play Services, Play App Update,
# WorkManager, and Firebase all ship their own minimal consumer-rules.pro in AARs.
# Do NOT add broad `-keep class <third-party>.** { *; }` rules, as they disable
# R8 shrinking, optimization, and obfuscation across most of the DEX.

-keep class * extends com.google.gson.reflect.TypeToken
-keepclassmembers class * {
    @com.google.gson.annotations.SerializedName <fields>;
}

# CRITICAL: Use `-keepclassmembers` (NEVER `allowobfuscation`!) on JSON DTO fields.
# `allowobfuscation` renames field names (e.g. `schedule_map` -> `b`), breaking Gson
# deserialization in Release builds. `-keepclassmembers` preserves exact field names
# while STILL letting R8 obfuscate class names and shrink/optimize unused classes.
-keepclassmembers,includedescriptorclasses class com.school.system.data.model.** {
    <fields>;
}
-keepclassmembers,includedescriptorclasses class com.school.system.data.models.** {
    <fields>;
}
-keepclassmembers,includedescriptorclasses class com.school.system.data.*Dto {
    <fields>;
}
-keepclassmembers,includedescriptorclasses class com.school.system.data.*Request {
    <fields>;
}
-keepclassmembers,includedescriptorclasses class com.school.system.data.*Response {
    <fields>;
}
-keepclassmembers,includedescriptorclasses class com.school.system.data.Supabase* {
    <fields>;
}
-keepclassmembers,includedescriptorclasses class com.school.system.data.Student* {
    <fields>;
}
-keepclassmembers,includedescriptorclasses class com.school.system.data.SchoolClassSubjectItem {
    <fields>;
}
-keepclassmembers,includedescriptorclasses class com.school.system.data.network.* {
    <fields>;
}
-keepclassmembers,includedescriptorclasses class com.example.theboss.data.remote.* {
    <fields>;
}
-keepclassmembers,includedescriptorclasses class com.example.theboss.data.models.** {
    <fields>;
}

# ==================== Retrofit Service Interfaces ====================
# Retrofit inspects interface methods, annotations & generic return types at runtime.
-keep,includedescriptorclasses interface com.school.system.data.SupabaseApi { *; }
-keep,includedescriptorclasses interface com.school.system.data.DiyalaSchoolApi { *; }
-keep,includedescriptorclasses interface com.school.system.data.JoinApiService { *; }
-keep,includedescriptorclasses interface com.school.system.data.network.SupabaseService { *; }
-keep,includedescriptorclasses interface com.school.system.data.network.GeminiApi { *; }
-keep,includedescriptorclasses interface com.example.theboss.data.remote.SupabaseApi { *; }

# ==================== Room & WorkManager ====================
-keep class * extends androidx.room.RoomDatabase {
    public <init>();
}
-keep,allowobfuscation @androidx.room.Entity class * {
    <fields>;
}
-keep class * extends androidx.work.ListenableWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}

# ==================== Hilt / Dagger ====================
-keep,allowobfuscation,allowoptimization interface * extends dagger.hilt.internal.GeneratedComponent
-keep,allowobfuscation,allowoptimization interface * extends dagger.hilt.internal.ComponentManager

# ==================== Warnings ====================
-dontwarn org.tensorflow.**
-dontwarn androidx.room.RoomInjectionProcessor
-dontwarn java.lang.invoke.StringConcatFactory
