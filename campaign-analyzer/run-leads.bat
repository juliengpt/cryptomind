@echo off
REM ============================================================
REM  Collecte des leads Meta -> onglet "Meta" de la Sheet CRM.
REM  crm-bridge (deja en service) les pousse ensuite vers Trackbox.
REM
REM  /!\ ASCII PUR ET FINS DE LIGNE CRLF OBLIGATOIRES.
REM  Un caractere multi-octets (accent, tiret cadratin) combine a des
REM  fins de ligne LF desynchronise l'analyseur de cmd.exe : il avale
REM  les premiers octets des lignes suivantes, la tache ne fait plus
REM  rien et rapporte quand meme un code de sortie 0. Panne silencieuse
REM  constatee du 25/08 au 07/09/2026.
REM ============================================================
setlocal
chcp 65001 >nul
set ROOT=C:\Users\v2cloud\Documents\Landing-page
set NODE="C:\Program Files\nodejs\node.exe"
set LOG=%ROOT%\campaign-analyzer\leads-collect.log
cd /d "%ROOT%"
set NODE_PATH=%ROOT%\node_modules

echo [%date% %time%] --- collecte --- >> "%LOG%"
%NODE% campaign-analyzer\collect-leads.js >> "%LOG%" 2>&1
if errorlevel 2 echo [%date% %time%] TOKEN INVALIDE - relancer setup-token.js >> "%LOG%"

endlocal
