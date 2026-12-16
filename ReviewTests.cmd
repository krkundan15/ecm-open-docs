@echo off
setlocal
cd /d "%~dp0"
set "RUNTIME=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin"
if exist "%RUNTIME%\node.exe" set "PATH=%RUNTIME%;%PATH%"
if /i "%~1"=="--phase10" (
  node scripts\review\start.js --phase10
) else if /i "%~1"=="--phase9" (
  node scripts\review\start.js --phase9
) else if /i "%~1"=="--phase8" (
  node scripts\review\start.js --phase8
) else if /i "%~1"=="--phase7" (
  node scripts\review\start.js --phase7
) else if /i "%~1"=="--phase6" (
  node scripts\review\start.js --phase6
) else if /i "%~1"=="--phase5" (
  node scripts\review\start.js --phase5
) else if /i "%~1"=="--phase4" (
  node scripts\review\start.js --phase4
) else if /i "%~1"=="--phase3" (
  node scripts\review\start.js --phase3
) else (
  node scripts\review\start.js
)
if errorlevel 1 pause
