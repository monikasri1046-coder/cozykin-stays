@echo off
rem Repairs the super admin sign-in, adds the test rooms and rebuilds the website. Safe to run again.
cd /d "%~dp0Frontend"
node --env-file=..\Backend\.env.laptop node_modules\vite\bin\vite.js build
if errorlevel 1 echo The website build failed.
cd ..\Backend
node --env-file=.env.laptop --env-file=.env.setup scripts/prepareDemo.js
echo.
pause
