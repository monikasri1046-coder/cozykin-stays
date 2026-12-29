@echo off
rem Used by Laptop-2-Start-Demo.cmd. Restarts the API if it ever stops.
cd /d "%~dp0Backend"
:run
node --env-file=.env.laptop demoServer.js
echo The API stopped. Restarting in 5 seconds. Close this window to stop it for good.
timeout /t 5 /nobreak >nul
goto run
