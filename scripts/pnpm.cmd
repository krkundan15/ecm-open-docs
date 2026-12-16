@echo off
setlocal
set "RUNTIME=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node"
if not exist "%RUNTIME%\bin\node.exe" goto missing
if not exist "%RUNTIME%\node_modules\pnpm\bin\pnpm.cjs" goto missing
set "PATH=%RUNTIME%\bin;%PATH%"
"%RUNTIME%\bin\node.exe" "%RUNTIME%\node_modules\pnpm\bin\pnpm.cjs" %*
exit /b %errorlevel%

:missing
echo Codex runtime unavailable. Install Node 24 and pnpm 11 and run pnpm from PowerShell. 1>&2
exit /b 1
