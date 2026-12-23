@echo off
rem Double-click to deploy the new UI to www.inkdapper.com/new/ (asks the server password once).
cd /d "%~dp0"
"C:\Program Files\Git\bin\bash.exe" scripts/deploy-newui.sh
echo.
echo Log saved to frontend-new\newui-v2\.deploy-last.log
pause
