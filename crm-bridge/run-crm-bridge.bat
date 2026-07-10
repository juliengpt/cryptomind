@echo off
REM ============================================================
REM CRM Bridge auto-launcher
REM Runs node index.js --watch and auto-restarts on crash
REM Log rotation: keeps the last 5 log files, one per launch
REM ============================================================

setlocal enabledelayedexpansion

REM Set working directory to the folder of this .bat
cd /d "%~dp0"

REM Create logs directory
if not exist "logs" mkdir "logs"

REM Rotate old logs: keep last 5 files (delete anything older)
for /f "skip=5 delims=" %%F in ('dir /b /o-d "logs\crm-bridge-*.log" 2^>nul') do del "logs\%%F" >nul 2>&1

REM Timestamp for this launch's log
set "TS=%date:~-4%-%date:~-10,2%-%date:~-7,2%_%time:~0,2%-%time:~3,2%-%time:~6,2%"
set "TS=%TS: =0%"
set "LOG=logs\crm-bridge-%TS%.log"

echo [%date% %time%] CRM Bridge launcher started > "%LOG%"

:restart
echo [%date% %time%] Starting node index.js --watch >> "%LOG%"
node index.js --watch >> "%LOG%" 2>&1
echo [%date% %time%] Process exited (code %errorlevel%) — restarting in 10s >> "%LOG%"
timeout /t 10 /nobreak > nul
goto restart
