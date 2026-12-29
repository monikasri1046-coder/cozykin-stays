@echo off
rem Starts a separate Oracle database in Docker for the demo and fills it. Safe to run again.
cd /d "%~dp0Backend"
docker info >nul 2>&1
if errorlevel 1 echo Open Docker Desktop, wait until it says it is running, then run this again.& goto failed
docker container inspect cozykin-demo-oracle >nul 2>&1
if not errorlevel 1 goto start
echo [1/4] Downloading and creating the Oracle database. The first time can be slow.
docker run -d --name cozykin-demo-oracle -p 127.0.0.1:1522:1521 --env-file .env.docker -v cozykin-demo-data:/opt/oracle/oradata gvenzl/oracle-free:slim-faststart
if errorlevel 1 goto failed
goto waitdb
:start
docker start cozykin-demo-oracle >nul
if errorlevel 1 goto failed
:waitdb
echo [2/4] Waiting for the database...
set /a tries=0
:loop
node --env-file=.env.laptop scripts/pingOracle.js >nul 2>&1
if not errorlevel 1 goto ready
set /a tries+=1
if %tries% geq 60 echo The database did not start in time.& docker logs --tail 20 cozykin-demo-oracle & goto failed
timeout /t 10 /nobreak >nul
goto loop
:ready
echo [3/4] Creating tables and the super admin...
node --env-file=.env.laptop --env-file=.env.setup migrations/runMigrations.js
if errorlevel 1 goto failed
echo [4/4] Adding demo rooms and accounts...
set NODE_ENV=development
node --env-file=.env.laptop --env-file=.env.setup scripts/seed.js --review
if errorlevel 1 goto failed
echo.
echo Database ready. Demo passwords are in Backend\.env.setup
pause
exit /b 0
:failed
echo.
echo Setup stopped. Copy the message above into the chat.
pause
exit /b 1
