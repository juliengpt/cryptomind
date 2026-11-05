@echo off
REM ============================================================
REM  Veille sur la diffusion du compte publicitaire Capital Nexus.
REM  Alerte Telegram si Meta coupe pour un paiement refuse.
REM
REM  Le jeton Telegram vit dans .env.capital-nexus : le profil
REM  client est donc obligatoire, sinon l'alerte ne part pas.
REM
REM  ASCII PUR ET FINS DE LIGNE CRLF OBLIGATOIRES.
REM  Voir l'avertissement detaille dans run-leads.bat.
REM ============================================================
setlocal
chcp 65001 >nul
set ROOT=C:\Users\v2cloud\Documents\Landing-page
set NODE="C:\Program Files\nodejs\node.exe"
set LOG=%ROOT%\campaign-analyzer\logs\veille-paiement.log
cd /d "%ROOT%"
set NODE_PATH=%ROOT%\node_modules

%NODE% campaign-analyzer\veille-paiement.js --client capital-nexus >> "%LOG%" 2>&1

endlocal
