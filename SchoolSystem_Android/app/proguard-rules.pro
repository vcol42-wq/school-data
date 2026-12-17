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

# Keep field names on JSON DTO classes (allowing class-name obfuscation & method optimization)
-keep,allowobfuscation,allowoptimization class com.school.system.data.model.** {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.models.** {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.*Dto {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.*Request {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.*Response {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.Supabase* {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.Student* {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.SchoolClassSubjectItem {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.network.AppConfigDto {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.network.GeminiRequest {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.network.GeminiResponse {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.network.Candidate {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.network.Content {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.network.Part {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.school.system.data.network.InlineData {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.example.theboss.data.remote.* {
    <fields>;
}
-keep,allowobfuscation,allowoptimization class com.example.theboss.data.models.** {
    <fields>;
}

# ==================== Retrofit Service Interfaces ====================
# Retrofit inspects interface methods & generic return types at runtime.
-keep,allowoptimization interface com.school.system.data.SupabaseApi { *; }
-keep,allowoptimization interface com.school.system.data.DiyalaSchoolApi { *; }
-keep,allowoptimization interface com.school.system.data.JoinApiService { *; }
-keep,allowoptimization interface com.school.system.data.network.SupabaseService { *; }
-keep,allowoptimization interface com.school.system.data.network.GeminiApi { *; }
-keep,allowoptimization interface com.example.theboss.data.remote.SupabaseApi { *; }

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
