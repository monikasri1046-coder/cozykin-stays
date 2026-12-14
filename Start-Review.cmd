@echo off
setlocal
cd /d "%~dp0"
title Cozykin Stays - College Review
echo Start Oracle first. Close other Cozykin dev servers if the ports are occupied.
if not exist "Frontend\dist\index.html" goto build
if not exist "Mobile\dist\index.html" goto build
goto launch
:build
echo Building both browser interfaces. This may take a minute.
set EXPO_OFFLINE=1
call npm.cmd --prefix Backend run review:build
if errorlevel 1 goto failed
:launch
call npm.cmd --prefix Backend run review
if not errorlevel 1 exit /b 0
:failed
echo See COLLEGE_REVIEW.md for setup and troubleshooting.
pause
exit /b 1
