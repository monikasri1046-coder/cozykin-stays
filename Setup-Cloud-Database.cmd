@echo off
rem Creates the tables, the super admin and the demo data in Oracle Cloud. Safe to run again.
cd /d "%~dp0Backend"
findstr /C:"PASTE_ORACLE" .env.render >nul && (echo Paste the Oracle connection string into Backend\.env.render first. & pause & exit /b 1)
echo [1/3] Checking the connection...
node --env-file=.env.render scripts/pingOracle.js || goto failed
echo [2/3] Creating tables and the super admin...
node --env-file=.env.render --env-file=.env.setup migrations/runMigrations.js || goto failed
echo [3/3] Adding demo rooms and accounts...
set NODE_ENV=development
node --env-file=.env.render --env-file=.env.setup scripts/seed.js --review || goto failed
echo Done. Demo passwords are in Backend\.env.setup
pause
exit /b 0
:failed
echo Setup stopped. Copy the message above into the chat.
pause
exit /b 1
