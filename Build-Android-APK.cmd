@echo off
rem Builds the installable Android APK on Expo's servers, using the address in Mobile\eas.json.
cd /d "%~dp0Mobile"
echo Installing app packages...
call npm install --no-audit --no-fund
if errorlevel 1 goto failed
echo Use your own free Expo account from https://expo.dev/signup
call npx --yes eas-cli@latest whoami
if not errorlevel 1 goto link
call npx --yes eas-cli@latest login
if errorlevel 1 goto failed
:link
findstr /C:"projectId" app.json >nul
if not errorlevel 1 goto build
echo Creating the project in your Expo account. Answer yes when asked.
call npx --yes eas-cli@latest init
if errorlevel 1 goto failed
:build
call npx --yes eas-cli@latest build --platform android --profile production-apk
if errorlevel 1 goto failed
echo Open the build link above on your phone to install the APK.
pause
exit /b 0
:failed
echo Build stopped. Copy the message above into the chat, but never your password.
pause
exit /b 1
