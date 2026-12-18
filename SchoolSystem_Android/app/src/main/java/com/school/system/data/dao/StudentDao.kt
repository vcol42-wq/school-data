package com.school.system.data.dao

import androidx.room.*
import com.school.system.data.model.Student
import kotlinx.coroutines.flow.Flow

@Dao
interface StudentDao {
    @Query("SELECT * FROM students WHERE grade = :grade AND section = :section AND subject = :subject ORDER BY fullName ASC")
    fun getStudentsForClass(grade: String, section: String, subject: String): Flow<List<Student>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertStudent(student: Student)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertStudents(students: List<Student>)

    @Update
    suspend fun updateStudent(student: Student)

    @Delete
    suspend fun deleteStudent(student: Student)

    @Query("DELETE FROM students")
    suspend fun clearAll()

    @Query("SELECT * FROM students WHERE id = :id")
    suspend fun getStudentById(id: Long): Student?

    @Query("SELECT * FROM students WHERE grade = :grade AND section = :section ORDER BY fullName ASC")
    suspend fun getStudentsForGradeAndSection(grade: String, section: String): List<Student>

    @Query("SELECT * FROM students WHERE grade = :grade AND section = :section AND recordNumber = :recordNumber AND subject = :subject LIMIT 1")
    suspend fun getStudentByDetails(grade: String, section: String, recordNumber: String, subject: String): Student?

    @Query("SELECT * FROM students WHERE grade = :grade AND section = :section AND subject = :subject ORDER BY fullName ASC")
    suspend fun getStudentsListForClass(grade: String, section: String, subject: String): List<Student>

    @Query("UPDATE students SET fullName = :newName WHERE grade = :grade AND section = :section AND recordNumber = :recordNumber")
    suspend fun updateStudentNameForAllSubjects(grade: String, section: String, recordNumber: String, newName: String)

    @Query("UPDATE students SET fullName = :newName, grade = :newGrade, section = :newSection WHERE grade = :oldGrade AND section = :oldSection AND recordNumber = :recordNumber")
    suspend fun updateStudentIdentityForAllSubjects(
        oldGrade: String,
        oldSection: String,
        recordNumber: String,
        newName: String,
        newGrade: String,
        newSection: String
    )

    @Query("UPDATE students SET subject = :newSubject WHERE grade = :grade AND section = :section AND subject = :oldSubject")
    suspend fun updateSubjectForClass(grade: String, section: String, oldSubject: String, newSubject: String)

    @Query("SELECT COUNT(DISTINCT recordNumber) FROM students")
    suspend fun getUniqueStudentsCount(): Int

    @Query("SELECT * FROM students ORDER BY fullName ASC")
    suspend fun getAllStudentsList(): List<Student>

    @Query("DELETE FROM students WHERE grade = :grade AND section = :section AND ((recordNumber IS NOT NULL AND recordNumber = :recordNumber AND recordNumber != '' AND recordNumber != '0') OR fullName = :fullName)")
    suspend fun deleteStudentAcrossAllSubjects(grade: String, section: String, recordNumber: String, fullName: String)

    @Query("DELETE FROM students WHERE id IN (:ids)")
    suspend fun deleteStudentsByIds(ids: List<Long>)
}
