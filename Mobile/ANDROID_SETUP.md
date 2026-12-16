# Run Cozykin Stays on your Android phone

## USB fallback for failed downloads

Keep the backend running on port 5000. The USB launcher starts Expo on 8081 automatically if needed. Keep its terminal open. Leave EXPO_PUBLIC_API_URL blank. Install Expo Go. Connect one Android phone with a data cable, enable Developer options and USB debugging, then allow this trusted computer. From the project root or Mobile run `npm run phone:usb`. This forwards the two ports and opens Expo Go directly. Keep the cable connected. Disable USB debugging after testing. On another laptop install [Android Platform Tools](https://developer.android.com/tools/releases/platform-tools) with adb on PATH. See [React Native USB instructions](https://reactnative.dev/docs/running-on-device).

## Install once

- Phone — install [Expo Go for Android](https://expo.dev/go) and use Chrome for the API check. This project targets Expo SDK 58. Check the supported SDK on the download page. If the store app reports an incompatible version, select the matching official Android download or use the preview APK below.
- Windows PC — install [Node.js with npm](https://nodejs.org/en/download) and follow [Backend installation](../Backend/README.md) for Oracle, environment settings and migrations. The existing development machine already has dependencies installed. A physical phone with Expo Go needs no Android Studio, USB debugging or Java setup.
- On a fresh checkout only, from PowerShell at the project root, install the two dependency sets with `npm.cmd --prefix Backend ci` and `npm.cmd --prefix Mobile ci`. Keep all Oracle and provider secrets on the server.

## Start quickly on the configured laptop

Stop Start-Review with Ctrl+C. Open two PowerShell terminals in D:\mini_project. In the first run `npm.cmd --prefix Backend run start`. In the second run `npm.cmd --prefix Mobile run phone`. Scan the terminal QR with Expo Go. The app automatically discovers the laptop address from Metro unless EXPO_PUBLIC_API_URL overrides it. Keep both terminals open. There is no need to create a new Expo app.

If the review launcher needs to stay open, start the regular backend on port 5001 from the root in a separate PowerShell terminal with `$env:PORT='5001'` followed by `npm.cmd --prefix Backend run start`. In a second terminal at the root use `$env:EXPO_PUBLIC_API_URL='http://192.168.1.24:5001'` with your own Wi-Fi IPv4 and run `npm.cmd --prefix Mobile run phone -- --port 8082`. Check /api/ready on port 5001. Close these terminals after use to clear the overrides.

Use Explore and an existing resident login while Twilio setup is pending. [Registration OTP setup](../INTEGRATIONS.md#twilio-verify-trial) is separate from Expo login.

## Connect the phone

1. Put the PC and phone on the same trusted private Wi-Fi. Stop the college review launcher with Ctrl+C in its terminal. It occupies ports 5000 and 8081 and only accepts laptop connections.
2. In PowerShell on the PC run the following. Find the active Wi-Fi adapter's IPv4 address in the output, for example `192.168.1.24`. Leave this terminal running.

```powershell
Set-Location D:\mini_project
ipconfig
npm.cmd --prefix Backend run db:check
npm.cmd --prefix Backend run start
```

3. On Android open `http://192.168.1.24:5000/api/ready` in Chrome using your PC address. Expect a successful JSON response. If this fails, first try `http://localhost:5000/api/ready` on the PC. A database error means check the Oracle service and Backend/.env. If only the phone fails, check Wi-Fi client isolation, VPN and Windows Firewall. Allow Node on trusted private networks only. Keep Oracle port 1521 private.
4. Open a second PowerShell window. Substitute the same address. The variable lasts only for this terminal. The app adds `/api` itself.

```powershell
Set-Location D:\mini_project\Mobile
$env:EXPO_PUBLIC_API_URL = 'http://192.168.1.24:5000'
npx.cmd expo start --go --lan --clear
```

5. Open Expo Go, choose Scan QR code and scan the terminal QR. Allow camera access. [Expo startup instructions](https://docs.expo.dev/get-started/start-developing/) cover connecting to Metro. If QR loading fails check port 8081. A Metro tunnel alone cannot make the backend reachable.
6. Open Explore and a room. With review data installed, sign in as `resident@example.test` with the configured seed password and open Dashboard, Bookings and Messages. Use `npm.cmd --prefix Backend run seed:review` from the root only when you want sample data in a development database. Registration requires email and phone OTP delivery. Use synthetic data for HTTP testing. Use HTTPS for actual accounts, documents and payments.
7. Stop both terminals with Ctrl+C when finished. Restart Metro with the updated address if Wi-Fi changes. For a laptop-only demonstration use [the review launcher](../COLLEGE_REVIEW.md).

## Install a standalone preview APK

Use this when you want a standalone icon without Metro. The checked-in [EAS profile](eas.json) builds an internal Android APK with package ID `com.cozykinstays.resident`. Confirm ownership of this ID before publishing. Use a reachable HTTPS backend. The default emulator address will fail on a physical device.

1. The app is configured for [the existing Expo project](https://expo.dev/accounts/monikasrips-team/projects/monika-sri). The installed name remains Cozykin Stays. Sign in using that account from Mobile and confirm project information before building.

```powershell
npx.cmd eas-cli@latest login
npx.cmd eas-cli@latest project:info
npx.cmd eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://your-api.example.com --visibility plaintext
npx.cmd eas-cli@latest build --platform android --profile preview
```

2. Replace the example origin before running the commands. Update the existing preview variable in the Expo dashboard on subsequent builds. Review cloud upload contents, signing key ownership and any costs before proceeding. Use only public values in EXPO_PUBLIC variables.
3. Open your own [EAS APK build link](https://docs.expo.dev/build-reference/apk/) on Android. Install the APK, allowing installation from that browser temporarily if prompted, then revoke that permission. Repeat the room and sign-in checks. Rebuild after changing the API URL. See [current screen coverage](README.md).
