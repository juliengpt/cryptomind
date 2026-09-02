@echo off
REM ============================================================
REM Watchdog for CRM Bridge task
REM Runs hourly. If "CRM Bridge" task is not Running, starts it.
REM ============================================================

setlocal
cd /d "%~dp0"

REM Check the current status of the CRM Bridge task
for /f "tokens=2 delims=:" %%A in ('schtasks /Query /TN "CRM Bridge" /FO LIST /V ^| findstr /R "^Status"') do (
    set "TASK_STATUS=%%A"
)

REM Trim whitespace
for /f "tokens=* delims= " %%A in ("%TASK_STATUS%") do set "TASK_STATUS=%%A"

REM Log the check (append to watchdog.log)
if not exist "logs" mkdir "logs"
echo [%date% %time%] Watchdog check — CRM Bridge status: %TASK_STATUS% >> "logs\watchdog.log"

REM If not Running, start it
if /I "%TASK_STATUS%" NEQ "Running" (
    echo [%date% %time%] CRM Bridge not running — starting it >> "logs\watchdog.log"
    schtasks /Run /TN "CRM Bridge" >> "logs\watchdog.log" 2>&1
)

exit /b 0
