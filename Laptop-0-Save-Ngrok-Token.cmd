@echo off
rem Saves your ngrok token on this laptop. Needed once only.
where ngrok >nul 2>&1
if errorlevel 1 echo ngrok was not found. Close and reopen the folder, or install it with: winget install ngrok.ngrok& goto end
echo Copy your token from https://dashboard.ngrok.com/get-started/your-authtoken
start "" https://dashboard.ngrok.com/get-started/your-authtoken
:ask
set "NGTOKEN="
set /p "NGTOKEN=Paste only the token here (right-click pastes) and press Enter: "
if not defined NGTOKEN echo Nothing was pasted. Copy the token first, then try again.& goto ask
ngrok config add-authtoken "%NGTOKEN%"
if errorlevel 1 goto end
set "NGTOKEN="
ngrok config check
echo.
echo Copy your fixed domain from https://dashboard.ngrok.com/domains
start "" https://dashboard.ngrok.com/domains
:askdomain
set "NGDOMAIN="
set /p "NGDOMAIN=Paste the domain here and press Enter: "
if not defined NGDOMAIN goto askdomain
cd /d "%~dp0Backend"
node scripts/setNgrokDomain.js "%NGDOMAIN%"
if errorlevel 1 goto askdomain
:end
pause
