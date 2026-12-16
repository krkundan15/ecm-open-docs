@echo off
setlocal
cd /d "%~dp0.."
rem Smoke test for the prepared Windows machine without Node or pnpm on PATH.
set "PATH=%SystemRoot%\System32"
call scripts\pnpm.cmd --version || exit /b 1
call scripts\pnpm.cmd exec node -e "process.exit(process.versions.node.startsWith('24.') ? 0 : 1)" || exit /b 1
call scripts\pnpm.cmd exec node -e "process.exit(7)"
if not "%errorlevel%"=="7" exit /b 1
exit /b 0
