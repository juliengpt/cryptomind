@echo off
REM ============================================================
REM  Collecte des leads Meta -> onglet "Meta" de la Sheet CRM.
REM  crm-bridge (deja en service) les pousse ensuite vers Trackbox.
REM  Tourne souvent : un lead qui attend est un lead qui refroidit.
REM  Idempotent — relancer ne duplique rien.
REM ============================================================
setlocal
REM UTF-8 : sans ca, les accents ressortent illisibles dans le log.
chcp 65001 >nul
set ROOT=C:\Users\v2cloud\Documents\Landing-page
set NODE="C:\Program Files\nodejs\node.exe"
set LOG=%ROOT%\campaign-analyzer\leads-collect.log
cd /d "%ROOT%"
set NODE_PATH=%ROOT%\node_modules

echo [%date% %time%] --- collecte --- >> "%LOG%"
%NODE% campaign-analyzer\collect-leads.js >> "%LOG%" 2>&1
if errorlevel 2 echo [%date% %time%] TOKEN INVALIDE — relancer setup-token.js >> "%LOG%"

endlocal
