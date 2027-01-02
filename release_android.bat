@echo off
setlocal enabledelayedexpansion

set "ROOT_DIR=%~dp0"
set "APK_PATH=%ROOT_DIR%telebirding-android-app\app\build\outputs\apk\release\app-release.apk"
set "AAB_PATH=%ROOT_DIR%telebirding-android-app\app\build\outputs\bundle\release\app-release.aab"

:: Use PowerShell for locale-independent date formatting
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "Get-Date -Format 'yyyy'"`) do set "YYYY=%%I"
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "Get-Date -Format 'MM'"`) do set "MM=%%I"
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "Get-Date -Format 'dd'"`) do set "DD=%%I"

set "TAG=%YYYY%.%MM%.%DD%"
set "RELEASE_NAME=telebirding-android-%YYYY%.%MM%.%DD%"
set "ASSET_BASE=telebirding-%YYYY%.%MM%.%DD%"
set "RELEASE_APK=%TEMP%\%ASSET_BASE%.apk"
set "RELEASE_AAB=%TEMP%\%ASSET_BASE%.aab"

echo ===================================================
echo         TELEBIRDING ANDROID GITHUB RELEASE
echo ===================================================
echo Tag:          %TAG%
echo Release Name: %RELEASE_NAME%
echo APK:          %APK_PATH% -^> %ASSET_BASE%.apk
echo AAB:          %AAB_PATH% -^> %ASSET_BASE%.aab
echo ===================================================

:: Verify GitHub CLI is available
where gh >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] GitHub CLI ^(gh^) is not installed or not in PATH.
    exit /b 1
)

:: Verify APK exists
if not exist "%APK_PATH%" (
    echo [ERROR] APK not found at:
    echo         %APK_PATH%
    echo         Build the release APK first.
    exit /b 1
)

:: Verify AAB exists
if not exist "%AAB_PATH%" (
    echo [ERROR] AAB not found at:
    echo         %AAB_PATH%
    echo         Build the release AAB first.
    exit /b 1
)

:: Copy assets to temp with desired release filenames (keeps build outputs untouched)
copy /y "%APK_PATH%" "%RELEASE_APK%" >nul
if %errorlevel% neq 0 (
    echo [ERROR] Failed to copy APK to %RELEASE_APK%.
    exit /b 1
)
copy /y "%AAB_PATH%" "%RELEASE_AAB%" >nul
if %errorlevel% neq 0 (
    del /q "%RELEASE_APK%" 2>nul
    echo [ERROR] Failed to copy AAB to %RELEASE_AAB%.
    exit /b 1
)

echo.
echo Creating GitHub release...
gh release create "%TAG%" "%RELEASE_APK%" "%RELEASE_AAB%" --title "%RELEASE_NAME%" --generate-notes
set "GH_EXIT=%errorlevel%"

:: Clean up temp copies
del /q "%RELEASE_APK%" "%RELEASE_AAB%" 2>nul

if %GH_EXIT% neq 0 (
    echo [ERROR] Failed to create release %TAG%.
    exit /b 1
)

echo.
echo [SUCCESS] Release "%RELEASE_NAME%" (%TAG%) created!
exit /b 0
