@echo off
chcp 65001 >nul
title تشغيل تطبيق الإدارة المدرسية الذكية (The Principal v8.0.0 Super Edition)

echo ========================================================
echo  جاري تشغيل تطبيق سطح المكتب (The Principal v8.0.0) ...
echo ========================================================

:: 1. تشغيل النسخة المحمولة المستقلة مباشرة
if exist "%~dp0The_Principal_Portable_v8.0.0.exe" (
    start "" "%~dp0The_Principal_Portable_v8.0.0.exe"
    exit /b
)

:: 2. تشغيل النسخة المفرغة من مجلد البناء
if exist "%~dp0extracted_school_system\dist_electron\win-unpacked\The Principal v8.0.0 Super Edition.exe" (
    start "" "%~dp0extracted_school_system\dist_electron\win-unpacked\The Principal v8.0.0 Super Edition.exe"
    exit /b
)

echo [!] لم يتم العثور على مشغل التطبيق.
pause
