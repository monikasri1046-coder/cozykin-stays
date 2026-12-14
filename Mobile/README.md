# Cozykin Stays mobile

[Install and run on Android with Expo Go or a preview APK](ANDROID_SETUP.md)

[College walkthrough](../COLLEGE_REVIEW.md) · [Full roadmap](../MOBILE_IMPLEMENTATION_PLAN.md)

React Native and Expo TypeScript resident prototype. App.tsx handles tab navigation, live listings and bookings. src/features contains Auth and Verification. src/api/client.ts implements in-memory bearer authentication. src/components/ui.tsx supplies the shared components.

## Resident dashboard

Sign in as resident@example.test using your development seed password, then tap Dashboard. Account also opens the dashboard. The dedicated review applicant starts unverified and may not access matching or booking yet.

| Group           | Screens and actions                                                                                                                                                                                                                                |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stay & payments | My stay, Notices, Replacements, Payments, Reviews. Use Bookings to check in or review a completed stay. Open My stay to request checkout, give notice or request emergency leave. Payments shows transactions, refund requests and refund history. |
| Community       | Roommates, Preferences, Matches, Messages. Confirmed partners appear in Messages. Socket.IO events refresh chat via REST. Open threads also poll every ten seconds in the foreground.                                                              |
| Personal        | Profile, Notifications, Security, Privacy. Edit the profile, manage inbox items, change passwords, revoke sessions, view consent and submit data requests.                                                                                         |
| Help            | Complaints, Appeals, Contact. Submit issues and see previous requests.                                                                                                                                                                             |

Explore includes room details and published reviews. Guests can open Contact or choose Account → Forgot password. Password recovery needs a working email service and deliverable address. On Dashboard screens, Refresh reloads server data and discards unsaved edits. Empty results mean this account has no records in that section.

## Development

Run from Mobile. Install locked dependencies with `npm ci`. Use `npm run typecheck` and `npm run build:web` to check and export. For the presentation use the project-root launcher. It serves the browser preview on localhost:8081. Stop it before starting Metro.

For device development start the normal API separately and use `npm start` for Metro, `npm run android` with a compatible Android setup or `npm run ios` on macOS. Web development uses `npm run web` on port 8081. The API URL defaults to the Expo host on native devices and localhost on web. Override with EXPO_PUBLIC_API_URL in Mobile/.env for a reachable test host. The loopback-only presentation launcher cannot be reached from a phone. Prefer HTTPS and never put private keys in this environment.

Test with synthetic records. Mobile sign-in lasts until reload, logout or token expiry. Staff review happens on web. Registration supports student accounts and requires real configured OTP providers. The preview is for development. It does not implement secure persistent sessions, native payment checkout, calls or push notifications yet. Text chat uses the existing REST endpoints. For staff review, contact changes and video calls use the React web application. Expo web supports Razorpay deposits from Bookings. On Android and iOS, sign in through a browser to pay a deposit. Native checkout remains pending.
