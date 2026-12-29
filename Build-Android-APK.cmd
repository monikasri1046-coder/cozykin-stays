@echo off
rem Builds the installable Android APK on Expo's servers, using the live Render address.
cd /d "%~dp0Mobile"
call npx --yes eas-cli@latest whoami || call npx --yes eas-cli@latest login || goto failed
call npx --yes eas-cli@latest build --platform android --profile production-apk || goto failed
echo Open the build link above on your phone to install the APK.
pause
exit /b 0
:failed
echo Build stopped. Copy the message above into the chat.
pause
exit /b 1
