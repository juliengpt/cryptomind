# Installs a Windows scheduled task for SEO audit (Mon + Thu at 09:00).
# Auto-elevates if needed.

$ErrorActionPreference = 'Stop'
if (-not ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host 'Re-launching as admin...'
    Start-Process powershell.exe -Verb RunAs -ArgumentList '-ExecutionPolicy Bypass -File', $MyInvocation.MyCommand.Path
    exit
}

$TaskName  = 'CryptoMind-SEOAudit'
$ScriptDir = 'C:\Users\v2cloud\Documents\Landing-page\seo-engine'
$NodePath  = (Get-Command node).Source
$BatPath   = Join-Path $ScriptDir 'run-audit.bat'
$LogPath   = Join-Path $ScriptDir 'data\audit-scheduler.log'
$User      = "$env:USERDOMAIN\$env:USERNAME"

Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue

# Wrapper batch
$batLines = @(
    '@echo off',
    'setlocal',
    "cd /d `"$ScriptDir`"",
    "echo [%date% %time%] === SEO audit start ===",
    "`"$NodePath`" seo-audit.js",
    "echo [%date% %time%] === SEO audit done ==="
)
$batLines -join "`r`n" | Out-File -FilePath $BatPath -Encoding ASCII -Force

$Action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"`"$BatPath`" >> `"$LogPath`" 2>&1`"" -WorkingDirectory $ScriptDir

# Trigger: Monday + Thursday at 09:00
$Trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Thursday -At 9am

$Settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 15) `
    -RestartCount 1 `
    -RestartInterval (New-TimeSpan -Minutes 5) `
    -MultipleInstances IgnoreNew

$Principal = New-ScheduledTaskPrincipal -UserId $User -LogonType S4U -RunLevel Highest
$Task = New-ScheduledTask -Action $Action -Trigger $Trigger -Settings $Settings -Principal $Principal -Description 'CryptoMind bi-weekly SEO audit'

Register-ScheduledTask -TaskName $TaskName -InputObject $Task | Out-Null
Write-Host "[OK] Task '$TaskName' registered for Mondays and Thursdays at 09:00."
Write-Host "Next run: $((Get-ScheduledTask -TaskName $TaskName | Get-ScheduledTaskInfo).NextRunTime)"
