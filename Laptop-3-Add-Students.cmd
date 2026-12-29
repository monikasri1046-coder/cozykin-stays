@echo off
rem Adds the student accounts listed as DEMO_STUDENTS in Backend\.env.setup. Safe to run again.
cd /d "%~dp0Backend"
docker start cozykin-demo-oracle >nul
if errorlevel 1 echo Open Docker Desktop, wait until it says it is running, then run this again.& goto end
echo Waiting for the database...
set /a tries=0
:loop
node --env-file=.env.laptop scripts/pingOracle.js >nul 2>&1
if not errorlevel 1 goto ready
set /a tries+=1
if %tries% geq 30 echo The database did not start in time.& goto end
timeout /t 5 /nobreak >nul
goto loop
:ready
node --env-file=.env.laptop --env-file=.env.setup scripts/addDemoStudents.js
if errorlevel 1 echo Stopped. Copy the message above into the chat.& goto end
echo.
echo Done. Student password: DEMO_STUDENT_PASSWORD in Backend\.env.setup, or SEED_PASSWORD if that is not set.
:end
pause
