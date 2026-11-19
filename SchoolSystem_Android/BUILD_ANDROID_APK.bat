@echo off
chcp 65001 > nul
echo ====================================================
echo   جاري بناء نسخة الأندرويد التجريبية (Debug APK)
echo ====================================================
cd /d "%~dp0"
call gradlew.bat assembleDebug
echo.
echo تم الانتهاء! ستجد ملف الـ APK في مجلد: app\build\outputs\apk\debug\
pause
