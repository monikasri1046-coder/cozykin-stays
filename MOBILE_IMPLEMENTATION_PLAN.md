# Cozykin Stays | React Native implementation plan

[Project guide](README.md) · [Identity review](IDENTITY_VERIFICATION_PLAN.md) · [API inventory](Backend/.agents/skills/cozykin-stays-api/references/routes.md) · [Integration setup](INTEGRATIONS.md)

**Review build implemented** — [Mobile](Mobile/README.md) now contains a working Expo TypeScript prototype using a compact tab layout. It includes student onboarding, resident login, assisted and alternative ID review, search and booking requests. The resident Dashboard now links 16 screens for stays, payments and refunds, matching, text messages, preferences, profile, notifications, privacy and support. Room details and password recovery are available before login. See [presentation mode](COLLEGE_REVIEW.md). The architecture and setup below describe the longer-term target. Skip scaffolding on this checkout. Native signing, physical-device testing and full feature parity remain open.

## Scope and architecture

Build a React Native TypeScript app using Expo Router and development builds. Use one Android and iOS codebase, start Android testing on the existing Windows workstation and verify iOS during each milestone. Keep the existing React web app for residents and administrative review. The first mobile release targets residents. Add staff tools later only after a separate permissions and managed-device review.

```text
React web ------------------ HTTPS + Socket.IO ----+
React Native --------------- HTTPS + Socket.IO ----+--> Express --> Oracle
                                                       |          private vault
                                                       +--> SMTP / SMS relay
                                                       +--> Razorpay / signed webhooks
                                                       +--> push provider (new)
Mobile peer <------- WebRTC with STUN / TURN --------> web or mobile peer
```

Keep a single Git repository. Give Mobile its own package.json, lockfile, .gitignore and environment template. The root currently has no npm workspace. Keep the existing independent installs initially. Reuse API contracts and tested pure TypeScript logic. Replace DOM forms, browser routing, browser storage, CSS and browser camera APIs with native components. No device connects to Oracle directly.

## Proposed folder structure

```text
mini_project/
├── .git/                         # only repository
├── .gitignore
├── README.md
├── Frontend/                     # existing React web app and admin queue
├── Backend/                      # existing Express, Socket.IO and Oracle
│   ├── migrations/               # add identity cases and mobile device records
│   ├── routes/                   # mobile session and device endpoints
│   ├── services/                 # shared session, verification and notification rules
│   └── tests/
├── contracts/                    # proposed versioned OpenAPI schemas and examples
└── Mobile/
    ├── .env.example
    ├── .gitignore
    ├── README.md
    ├── package.json
    ├── package-lock.json
    ├── app.config.ts             # app IDs, permissions, linking and plugins
    ├── eas.json                  # development, preview and production profiles
    ├── tsconfig.json
    ├── assets/                   # icons, splash, fonts and placeholders
    ├── src/
    │   ├── app/                  # Expo Router pages and layouts only
    │   │   ├── _layout.tsx       # providers, session hydration and guards
    │   │   ├── index.tsx         # onboarding or restored destination
    │   │   ├── (auth)/           # login, register, OTP, recovery
    │   │   ├── (onboarding)/     # consent, ID choice, capture, help, status
    │   │   ├── (tabs)/           # Explore, Stay, Matches, Messages, Account
    │   │   ├── rooms/[roomId].tsx
    │   │   ├── bookings/[bookingId].tsx
    │   │   ├── conversations/[matchId].tsx
    │   │   ├── calls/[matchId].tsx
    │   │   ├── payments/         # history, checkout result and refunds
    │   │   ├── notifications/
    │   │   └── support/          # complaints, contact and appeals
    │   ├── features/
    │   │   ├── auth/
    │   │   ├── verification/
    │   │   ├── rooms/
    │   │   ├── bookings/
    │   │   ├── stays/            # check-in, checkout, leave, replacement
    │   │   ├── matching/         # preferences, requests and blocking
    │   │   ├── chat/
    │   │   ├── calls/
    │   │   ├── payments/
    │   │   ├── notifications/
    │   │   ├── profile/          # privacy, sessions and consent
    │   │   └── support/          # reviews, complaints, appeals
    │   ├── api/                  # HTTP client, errors, token refresh, generated types
    │   ├── components/           # reusable accessible controls and screen states
    │   ├── config/               # public environment validation and feature flags
    │   ├── providers/            # auth, query cache, connectivity, theme
    │   ├── services/             # secure storage, sockets, push, files, native bridges
    │   ├── theme/                # colors, typography and spacing
    │   └── utils/                # calendar dates, INR, phone and validation helpers
    ├── tests/                    # unit, component, contract and fixtures
    └── e2e/                      # device journeys and release smoke tests
```

Each feature owns screens, components, API hooks, validation schemas and tests. Route files render feature screens and parse IDs. Keep business decisions in Express. With Expo native generation, generate android/ and ios/ when needed. Record native changes in config plugins. Decide explicitly whether to commit native projects if custom native code becomes necessary.

## Setup on Windows

1. Install a supported Node LTS, Android Studio, compatible Android SDK and JDK. Prepare an emulator and at least one physical phone. Use macOS with Xcode for local iOS builds or an authorized EAS cloud build. Confirm package compatibility with the selected Expo SDK before pinning dependencies. See [Expo project creation](https://docs.expo.dev/get-started/create-a-project/) and [development builds](https://docs.expo.dev/develop/development-builds/introduction/).
2. From the project root, scaffold only when implementation starts. Run inside the existing Git working tree. Verify the generated directory and stop if a nested repository appears. Keep any existing local changes intact.

```powershell
git rev-parse --show-toplevel
npx.cmd create-expo-app@latest Mobile
git -C Mobile rev-parse --show-toplevel
Test-Path Mobile/.git
Set-Location Mobile
npx.cmd expo install expo-dev-client expo-secure-store expo-camera expo-image-picker expo-document-picker expo-file-system expo-notifications expo-device expo-constants
npm.cmd install @tanstack/react-query react-hook-form zod socket.io-client
npx.cmd expo-doctor
```

Both Git root commands should print the same parent folder and Test-Path should return False. Keep the default Expo Router template and move route files to one `src/app` tree if needed. Remove starter examples. Commit the resulting lockfile. Ignore .expo, environment files other than the template, local build products and signing material. Pick organization-owned Android package and iOS bundle identifiers before push or store registration.

3. Add a public `Mobile/.env.example` with `EXPO_PUBLIC_API_URL=https://staging-api.example.com`. In the HTTP client append `/api` once. Socket.IO uses the origin. Configure a local .env per target. Avoid putting secrets or identity evidence in public variables.

| Target                            | Example API origin                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Android Studio emulator           | `http://10.0.2.2:5000` for the host machine                                                                         |
| iOS simulator on the API host Mac | `http://localhost:5000`                                                                                             |
| Physical device                   | Prefer trusted staging HTTPS. For isolated development use the host's reachable LAN address, never phone localhost. |
| Release                           | Production HTTPS API and secure WebSocket origin                                                                    |

Keep insecure HTTP exceptions confined to development builds if needed. From the device test `GET /api/health` and `GET /api/ready` before debugging login. Keep the Oracle listener private.

4. Start the backend in a separate root terminal using `npm.cmd --prefix Backend run dev`. From Mobile run `npx.cmd expo run:android` for a first local Android build. On subsequent JS-only runs use `npx.cmd expo start --dev-client`. Rebuild after native package or permission changes. For cloud testing, after authorizing an Expo project, run `npx.cmd eas-cli@latest build:configure` and `npx.cmd eas-cli@latest build --platform ios --profile development`. Configure Apple signing and test devices first. Use an Android development build too. Do not rely on Expo Go for custom native modules.

## Backend changes before mobile sign-in

The existing [login and refresh controller](Backend/controllers/authController.js) returns an access token in JSON and sets web cookies. Refresh can read a token from the body but the rotated refresh credential currently goes back in a cookie. The [middleware](Backend/middleware/authMiddleware.js) accepts bearer access tokens. [Socket.IO](Backend/services/realtimeService.js) already accepts a handshake token.

| Proposed change                                                 | Acceptance criteria                                                                                                                                                                                  |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/mobile/sessions`                                     | Reuse password, activation, role, lockout, rate-limit and session logic. Return the resident profile, access and refresh tokens and expiries. Keep web cookie responses unchanged.                   |
| `POST /api/mobile/sessions/refresh`                             | Rotate the refresh token atomically and return both replacements. Validate active session, account and absolute expiry. Do not issue browser cookies on mobile endpoints.                            |
| Logout and device revocation                                    | Reuse `POST /api/auth/logout` and `DELETE /api/auth/sessions/:sessionId` with bearer credentials. Close sockets, remove push bindings and purge client state.                                        |
| `POST /api/mobile/devices` and `DELETE /api/mobile/devices/:id` | Add migration 007 for owned installation ID, platform, push token, session, token status and timestamps. Allow token rotation and remove expired destinations.                                       |
| `GET /api/calls/ice-servers`                                    | Return short-lived TURN credentials after checking an authenticated participant and eligible match. Never ship a permanent TURN secret.                                                              |
| Verification and onboarding                                     | Implement [case APIs and migration 006](IDENTITY_VERIFICATION_PLAN.md#4-state-schema-and-api-changes). Add a safe way to resume incomplete registration.                                             |
| Reliability                                                     | Add request IDs and idempotency to retryable writes. Paginate room search, inbox and chat history. Standardize validation errors, dates and money contracts. Update API inventory and schema checks. |

Use [SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/) for a refresh credential only when persistent sign-in is selected. Keep access credentials in memory. Persist no passwords, OTPs or identity documents in general storage. Serialize refresh requests, retry an eligible request once, and reconnect sockets after rotation. On logout clear sensitive caches, temporary files and listeners. Test account switching, expired credentials, reinstall and offline sign-out. Revalidate server authorization when deep links open.

## Resident workflows

| Mobile feature      | Existing API groups and implementation notes                                                                                                                                                                                                                                                                                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Explore             | `/rooms`, availability, images, approved reviews and contact. Allow guest discovery and return to the requested room after sign-in.                                                                                                                                                                                                                                                      |
| Registration        | `/auth/register`, email/mobile OTP, `/auth/complete-registration` and recovery. Use 18–40 calendar-year validation. Restore onboarding from the server.                                                                                                                                                                                                                                  |
| Verification        | Offer an older-photo path before capture. Use [Expo Camera](https://docs.expo.dev/versions/latest/sdk/camera/) and a file picker. Keep files temporary, remove location metadata if present, avoid public galleries, and delete temporary copies after completion or cancellation. A captured image does not establish liveness.                                                         |
| Bookings            | `/bookings` and `/stay`. Show current availability, zero-deposit confirmation, check-in evidence, leave, emergency, checkout and replacements. Refresh after every decision.                                                                                                                                                                                                             |
| Payments            | Create server orders, use [Razorpay React Native Checkout](https://razorpay.com/docs/payments/payment-gateway/react-native-integration/standard/), send the signed result to `/payments/verify`, then refetch. Confirm SDK compatibility in a development build. Reconcile app termination or interrupted checkout before offering another payment. Maintain INR and paise distinctions. |
| Roommates           | `/preferences` and `/roommates`. Distinguish discovery, pending requests and existing matches. Enforce mutual acceptance, blocking and current verification.                                                                                                                                                                                                                             |
| Chat and calls      | `/chat` for durable history and writes, Socket.IO for refresh signals. Deduplicate by message ID. Use a compatible native WebRTC library and TURN. Handle microphone permission, interruption, backgrounding, blocking and hangup. Limit the initial call release to foreground sessions.                                                                                                |
| Account and support | `/users/me`, consents, sessions, `/reviews`, complaints, privacy and appeals. Keep administrator documents off mobile.                                                                                                                                                                                                                                                                   |
| Notifications       | Use `/notifications` as the source of truth. Configure [Expo push](https://docs.expo.dev/push-notifications/push-notifications-setup/) with FCM and APNs credentials in approved build/service stores. Request consent, register devices and handle receipts. Push generic text and opaque IDs only.                                                                                     |

Use TanStack Query for server data. Scope caches by account. Keep forms and temporary choices local. Allow offline reading of explicitly safe cached public listings with a stale indicator. Require fresh server confirmation for financial, booking and identity actions. Never silently replay a payment or sensitive upload. Provide accessibility labels, large text, non-color status indicators, loading, empty, retry and permission-denied states.

## Delivery order

Indicative estimates assume one mobile engineer, one backend engineer and shared QA. Provider approvals, privacy review and app-store review are separate dependencies.

| Phase                        | Suggested duration | Exit condition                                                                                                                       |
| ---------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| 0. Contracts and feasibility | 1 week             | Confirm resident scope, evidence policy and package compatibility. Build Android and iOS prototypes for camera, Razorpay and WebRTC. |
| 1. Foundation                | 1–2 weeks          | Root-only Git, routing, environment profiles, mobile sessions, secure storage, guest room browsing and automated builds work.        |
| 2. Onboarding                | 2 weeks            | Registration resumes after restart. Both OTP channels, assisted review and old-photo outcomes work against the web reviewer queue.   |
| 3. Accommodation             | 2–3 weeks          | Booking through checkout, interrupted payment recovery, replacement, notices, review and complaint journeys work with Oracle.        |
| 4. Community                 | 2–3 weeks          | Matching, chat, notifications and foreground calls work on two devices across networks. Blocking and revocation take effect.         |
| 5. Pilot and release         | 1–2 weeks          | Physical-device tests, accessibility checks, privacy disclosures, store assets, rollback plan and staged release approved.           |

**First pilot** — Staging sign-in, account recovery, verification assistance, room search and a zero-deposit booking. Use existing npm seed scripts on an isolated development schema. Use synthetic test documents and controlled email/phone recipients. Use separate unverified fixtures for identity tests because seeded residents are already verified.

**Release checks** — Add Mobile scripts for type checking, lint, unit tests and component tests. Run API contract tests and existing Oracle integration tests in CI against dedicated test data. Exercise physical Android and iOS devices for permission denial, upload cancellation, old-photo review, app termination, double taps, expired sessions, logout, cross-account cache isolation and deep links. Test payment cancellation and replay with provider test credentials. Verify push delivery with the app closed and call cleanup after network loss. Roll out through internal testing and TestFlight before a staged public release. Keep web endpoints compatible while older app versions remain installed.
