@echo off
setlocal
cd /d "C:\Users\v2cloud\Documents\Landing-page\seo-engine"
echo [%date% %time%] === SEO audit start ===
"C:\Program Files\nodejs\node.exe" seo-audit.js
echo [%date% %time%] === SEO audit done ===
