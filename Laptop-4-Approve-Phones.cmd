@echo off
rem Approves the DEMO_STUDENTS phone numbers in Twilio. Each phone gets a call and needs a code typed in.
cd /d "%~dp0Backend"
node --env-file=.env.laptop --env-file=.env.setup scripts/approvePhones.js
echo.
pause
