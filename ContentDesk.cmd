@echo off
setlocal
cd /d "%~dp0"
set "RUNTIME=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin"
if exist "%RUNTIME%\node.exe" set "PATH=%RUNTIME%;%PATH%"
if not exist "node_modules\lucide-static" (
  echo Run pnpm install --frozen-lockfile before starting ContentDesk.
  exit /b 1
)
if /I "%~1"=="--aws" (
  node apps/api/start.js --aws
) else (
  node apps/api/start.js
)
