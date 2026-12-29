@echo off
rem Runs the website and API on this laptop and publishes them at your ngrok address.
cd /d "%~dp0Backend"
findstr /C:"PASTE_NGROK" .env.laptop >nul
if not errorlevel 1 echo The ngrok address is not set yet in Backend\.env.laptop& goto failed
where ngrok >nul 2>&1
if errorlevel 1 echo Install ngrok first: winget install ngrok.ngrok& goto failed
docker start cozykin-demo-oracle >nul
if errorlevel 1 echo Open Docker Desktop and run Laptop-1-Setup-Database.cmd first.& goto failed
docker update --restart unless-stopped cozykin-demo-oracle >nul
echo Waiting for the database...
set /a tries=0
:loop
node --env-file=.env.laptop scripts/pingOracle.js >nul 2>&1
if not errorlevel 1 goto ready
set /a tries+=1
if %tries% geq 30 echo The database did not start in time.& goto failed
timeout /t 5 /nobreak >nul
goto loop
:ready
echo Building the website...
cd ..\Frontend
node --env-file=..\Backend\.env.laptop node_modules\vite\bin\vite.js build
if errorlevel 1 goto failed
cd ..\Backend
start "Cozykin API - keep open" "%~dp0scripts-laptop-api.cmd"
echo Keep this window and the API window open during the demo.
for /f "tokens=1,* delims==" %%A in ('findstr /B "FRONTEND_URL=" .env.laptop') do set "ORIGIN=%%B"
set "NGFLAG=--domain=%ORIGIN:https://=%"
ngrok http --help | findstr /C:"--url" >nul
if not errorlevel 1 set "NGFLAG=--url=%ORIGIN%"
echo Demo address: %ORIGIN%
:tunnel
ngrok http 5080 %NGFLAG%
echo ngrok stopped. Restarting in 5 seconds. Close this window to stop it for good.
timeout /t 5 /nobreak >nul
goto tunnel
:failed
echo.
echo Stopped. Copy any message above into the chat.
pause
