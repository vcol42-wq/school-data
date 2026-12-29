package com.school.system.data

import androidx.room.Database
import androidx.room.RoomDatabase
import androidx.room.TypeConverters
import androidx.room.SkipQueryVerification
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import com.school.system.data.dao.*
import com.school.system.data.model.*
import com.school.system.data.utils.Converters

@Database(
    entities = [
        Student::class, 
        SchoolConfig::class, 
        ColumnSetting::class, 
        DailyColumnSetting::class, 
        ClassPackage::class, 
        AbsenceRecord::class,
        LessonAlarm::class
    ], 
    version = 17, 
    exportSchema = false
)
@TypeConverters(Converters::class)
@SkipQueryVerification
abstract class SchoolDatabase : RoomDatabase() {
    abstract fun studentDao(): StudentDao
    abstract fun configDao(): ConfigDao
    abstract fun columnSettingDao(): ColumnSettingDao
    abstract fun dailyColumnDao(): DailyColumnDao
    abstract fun classPackageDao(): ClassPackageDao
    abstract fun absenceDao(): AbsenceDao
    abstract fun lessonAlarmDao(): LessonAlarmDao

    companion object {
        @Volatile
        private var INSTANCE: SchoolDatabase? = null

        private val MIGRATION_16_17 = object : Migration(16, 17) {
            override fun migrate(db: SupportSQLiteDatabase) {
                fun safeAddColumn(sql: String) {
                    try {
                        db.execSQL(sql)
                    } catch (_: Exception) {
                        // Column already exists
                    }
                }
                safeAddColumn("ALTER TABLE students ADD COLUMN m1Month3Daily TEXT NOT NULL DEFAULT '[0.0,0.0,0.0,0.0,0.0]'")
                safeAddColumn("ALTER TABLE students ADD COLUMN m1Month3Written REAL NOT NULL DEFAULT 0.0")
                safeAddColumn("ALTER TABLE students ADD COLUMN m1Month3Avg REAL NOT NULL DEFAULT 0.0")
                safeAddColumn("ALTER TABLE students ADD COLUMN m2Month3Daily TEXT NOT NULL DEFAULT '[0.0,0.0,0.0,0.0,0.0]'")
                safeAddColumn("ALTER TABLE students ADD COLUMN m2Month3Written REAL NOT NULL DEFAULT 0.0")
                safeAddColumn("ALTER TABLE students ADD COLUMN m2Month3Avg REAL NOT NULL DEFAULT 0.0")
            }
        }

        fun getInstance(context: android.content.Context): SchoolDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = androidx.room.Room.databaseBuilder(
                    context.applicationContext,
                    SchoolDatabase::class.java,
                    "school_db"
                )
                    .addMigrations(MIGRATION_16_17)
                    .fallbackToDestructiveMigrationOnDowngrade(true)
                    .build()
                INSTANCE = instance
                instance
            }
        }
    }
}
