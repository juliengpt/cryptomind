@echo off
chcp 65001 >nul
cd /d "%~dp0"
node pub-review.js --ecouter --client capital-nexus >> logs\pub-review.log 2>&1
