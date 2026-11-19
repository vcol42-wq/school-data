# Preserve generic signatures and runtime annotations used by Gson, Retrofit,
# Room, and Hilt without retaining entire implementation packages.
-keepattributes Signature,*Annotation*,EnclosingMethod,InnerClasses

-keepclassmembers class * {
    @com.google.gson.annotations.SerializedName <fields>;
}

# ==================== Gson & TypeToken Protection ====================
-keep class com.google.gson.** { *; }
-keep class com.google.gson.reflect.TypeToken { *; }
-keep class * extends com.google.gson.reflect.TypeToken
-keepclassmembers class * extends com.google.gson.reflect.TypeToken { *; }
-dontwarn com.google.gson.**

-keep class * implements com.google.gson.TypeAdapterFactory
-keep class * implements com.google.gson.JsonSerializer
-keep class * implements com.google.gson.JsonDeserializer

# ==================== Retrofit & APIs ====================
-keep class retrofit2.** { *; }
-keepclasseswithmembers class * {
    @retrofit2.http.* <methods>;
}
-keep interface retrofit2.** { *; }
-keep interface com.school.system.data.SupabaseApi { *; }
-keep interface com.school.system.data.DiyalaSchoolApi { *; }
-keep interface com.school.system.data.network.SupabaseService { *; }
-keep interface com.example.theboss.data.remote.SupabaseApi { *; }

# ==================== DTOs and Data Models ====================
-keep class com.school.system.data.model.** { *; }
-keep class com.school.system.data.*Dto { *; }
-keep class com.school.system.data.*Request { *; }
-keep class com.school.system.data.*Response { *; }
-keep class com.school.system.data.Supabase* { *; }
-keep class com.school.system.data.Student* { *; }
-keep class com.school.system.data.SchoolClassSubjectItem { *; }
-keep class com.example.theboss.data.** { *; }

# Room loads generated database implementations by convention and accesses
# entity fields through generated adapters.
-keep class * extends androidx.room.RoomDatabase { *; }
-keep @androidx.room.Entity class * { *; }
-keep @androidx.room.Dao interface * { *; }

# WorkManager instantiates worker subclasses reflectively.
-keep class * extends androidx.work.ListenableWorker { <init>(...); }

-keep,allowobfuscation,allowoptimization interface * extends dagger.hilt.internal.GeneratedComponent
-keep,allowobfuscation,allowoptimization interface * extends dagger.hilt.internal.ComponentManager

# ==================== CameraX ====================
-keep class androidx.camera.** { *; }
-keep class androidx.camera.core.impl.** { *; }
-keep class androidx.camera.camera2.** { *; }
-keepattributes *Annotation*
-keepclassmembers class * {
    @androidx.camera.core.ExperimentalGetImage *;
}

# ==================== ML Kit Barcode Scanning ====================
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.** { *; }
-keep class com.google.android.gms.common.** { *; }
-keep class com.google.android.gms.vision.** { *; }
-dontwarn com.google.mlkit.**
-dontwarn com.google.android.gms.**
-dontwarn org.tensorflow.**

# ==================== Google Play Services ====================
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.gms.common.** { *; }
-keep class com.google.android.gms.tasks.** { *; }

# ==================== ZXing ====================
-keep class com.google.zxing.** { *; }
-keep class com.google.zxing.client.android.** { *; }

# ==================== TensorFlow (used by ML Kit) ====================
-keep class org.tensorflow.** { *; }
-dontwarn org.tensorflow.**

# ==================== App Components & Widgets ====================
-keep public class * extends android.app.Activity
-keep public class * extends android.app.Application
-keep public class * extends android.app.Service
-keep public class * extends android.content.BroadcastReceiver
-keep public class * extends android.content.ContentProvider
-keep public class * extends android.appwidget.AppWidgetProvider { *; }
-keep public class * extends android.widget.RemoteViewsService { *; }
-keep class com.school.system.widget.** { *; }
-keep class com.school.system.receiver.** { *; }

# ==================== Compose Runtime ====================
-keepclassmembers class * {
    @org.jetbrains.compose.resources.DrawableRes *;
    @org.jetbrains.compose.resources.StringRes *;
}

# ==================== Gson ====================
-keepattributes Signature
-keepattributes *Annotation*
-keepclassmembers class * {
    @com.google.gson.annotations.SerializedName <fields>;
}

# ==================== Room ====================
-keepclassmembers class * extends androidx.room.RoomDatabase {
    public <methods>;
}
-keepclassmembers class * {
    @androidx.room.* <methods>;
}
-dontwarn androidx.room.RoomInjectionProcessor

# ==================== Google Play In-App Updates ====================
-keep class com.google.android.play.core.appupdate.** { *; }
-keep class com.google.android.play.core.install.** { *; }
-keep interface com.google.android.play.core.appupdate.** { *; }
-keep interface com.google.android.play.core.install.** { *; }
