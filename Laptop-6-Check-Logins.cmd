@echo off
rem Checks every demo login and repairs the student accounts from Backend\.env.setup.
cd /d "%~dp0Backend"
node --env-file=.env.laptop --env-file=.env.setup scripts/checkLogins.js
echo.
pause
