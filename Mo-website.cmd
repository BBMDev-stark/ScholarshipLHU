@echo off
cd /d "%~dp0"
if not exist "node_modules\next\dist\bin\next" (
  call npm ci
  if errorlevel 1 goto failure
)
call npm run demo
if not errorlevel 1 exit /b
:failure
pause
