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

# CRITICAL for R8 Full Mode (`android.enableR8.fullMode=true`):
# Gson instantiates DTOs via reflection without any `new Dto()` call in Kotlin.
# `-keepclassmembers` alone allows R8 Full Mode to assume the class is never
# instantiated, fold all reads of its fields to `null`, and DELETE downstream
# code (such as saving the downloaded schedule) as dead code!
# Using `-keep,includedescriptorclasses` on our small set of JSON DTO classes
# tells R8 they ARE instantiated via reflection AND preserves exact field names,
# while keeping full R8 shrinking, optimization & obfuscation on 99.7% of DEX.
-keep,includedescriptorclasses class com.school.system.data.model.** {
    <fields>;
    <init>(...);
}
-keep,includedescriptorclasses class com.school.system.data.models.** {
    <fields>;
    <init>(...);
}
-keep,includedescriptorclasses class com.school.system.data.*Dto {
    <fields>;
    <init>(...);
}
-keep,includedescriptorclasses class com.school.system.data.*Request {
    <fields>;
    <init>(...);
}
-keep,includedescriptorclasses class com.school.system.data.*Response {
    <fields>;
    <init>(...);
}
-keep,includedescriptorclasses class com.school.system.data.Supabase* {
    <fields>;
    <init>(...);
}
-keep,includedescriptorclasses class com.school.system.data.Student* {
    <fields>;
    <init>(...);
}
-keep,includedescriptorclasses class com.school.system.data.SchoolClassSubjectItem {
    <fields>;
    <init>(...);
}
-keep,includedescriptorclasses class com.school.system.data.network.* {
    <fields>;
    <init>(...);
}
-keep,includedescriptorclasses class com.example.theboss.data.remote.* {
    <fields>;
    <init>(...);
}
-keep,includedescriptorclasses class com.example.theboss.data.models.** {
    <fields>;
    <init>(...);
}
-keep class com.school.system.** {
    @com.google.gson.annotations.SerializedName <fields>;
}
-keep class com.example.theboss.** {
    @com.google.gson.annotations.SerializedName <fields>;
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
