@echo off
REM ============================================================
REM  Chaine quotidienne du pilotage automatique (voir README.md)
REM    1. sync-metrics  : insights Meta reels  -> config.js
REM    2. analyze       : rapport CRM + funnel -> reports/
REM    3. autopilot     : DECIDE ET APPLIQUE (budget, pause)
REM  L'ordre compte : autopilot lit ce que les deux premiers ecrivent.
REM  budget-ramp.js est supersede par autopilot.js (il ne faisait que conseiller).
REM ============================================================
setlocal
REM UTF-8 : sans ca, les accents ressortent illisibles dans le log.
chcp 65001 >nul
set ROOT=C:\Users\v2cloud\Documents\Landing-page
set NODE="C:\Program Files\nodejs\node.exe"
set LOG=%ROOT%\campaign-analyzer\analyzer-daily.log
cd /d "%ROOT%"
set NODE_PATH=%ROOT%\node_modules

echo. >> "%LOG%"
echo ===== %date% %time% ===== >> "%LOG%"

echo ----- SYNC METRIQUES ----- >> "%LOG%"
%NODE% campaign-analyzer\sync-metrics.js --preset maximum >> "%LOG%" 2>&1

echo ----- ANALYSE ----- >> "%LOG%"
%NODE% campaign-analyzer\analyze.js >> "%LOG%" 2>&1

echo ----- SURVEILLANCE CREAS ----- >> "%LOG%"
%NODE% campaign-analyzer\creative-watch.js >> "%LOG%" 2>&1

echo ----- AUTOPILOT ----- >> "%LOG%"
%NODE% campaign-analyzer\autopilot.js >> "%LOG%" 2>&1

echo ===== fin ===== >> "%LOG%"
endlocal
