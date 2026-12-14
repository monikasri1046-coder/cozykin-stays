# Cozykin Stays local setup and review

Reviewed 14 December 2026. This covers the tracked application structure, Markdown guides, configuration, migrations, targeted code paths and checks described below. It does not certify every route, screen, device or provider.

## Verified on this PC

- Locked installs completed at the root and in all three apps. The backend lockfile was then updated for Multer 2.
- All 21 backend tests and the frontend age test passed. Vite built successfully. Expo passed TypeScript checks and exported its web bundle.
- Oracle Free 23 ran in Docker on loopback. The full migration succeeded twice. The review seed added three rooms and four users. The schema check and public room endpoints passed.
- Oracle integration tests passed through temporary-file cleanup, including booking, early check-in rejection, private document review and replacements. Concurrent booking and refund tests each produced one winner and one conflict. Test fixtures were removed.
- Both local HTML pages and their JavaScript bundles returned HTTP 200. Readiness and room listing passed. All four review accounts logged in and out successfully. These HTTP checks do not cover visual layout or interactive browser navigation.

## Start on this PC

Open Docker Desktop. Run these commands from the repository root in PowerShell. The database uses a dedicated Docker volume. Starting an existing container preserves the data.

```powershell
docker start cozykin-local-oracle
npm.cmd --prefix Backend run db:check
.\Start-Review.cmd
```

Wait for Oracle to be ready before running the check. The launcher serves [React](http://localhost:5173), [Expo web](http://localhost:8081) and [API readiness](http://localhost:5000/api/ready). Stop it with Ctrl+C. Run `npm.cmd --prefix Backend run review:build` after client changes because the launcher reuses existing output.

For development, stop the launcher first. Run each command in a separate terminal.

```powershell
npm.cmd --prefix Backend run dev
npm.cmd --prefix Frontend run dev
npm.cmd --prefix Mobile run web
```

For a phone, replace the last command with `npm.cmd --prefix Mobile run phone` and follow [Android setup](Mobile/ANDROID_SETUP.md). Use the development API on a trusted network. The review launcher listens only on localhost.

## Local configuration

| File          | Purpose                                                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Backend/.env  | Development API on 5000, Oracle user cozykin_stays at 127.0.0.1:1521/FREEPDB1, separate JWT keys, file encryption key and seed password |
| Frontend/.env | Live API on localhost:5000 with demo mode disabled                                                                                      |
| Mobile/.env   | Empty EXPO_PUBLIC_API_URL selects localhost for web and the Expo host for native                                                        |
| package.json  | Root formatting tools only. No root environment file is read.                                                                           |

Keep these files private. Back up the file encryption key with the development data. Changing it can make existing vault files unreadable. Replacing the Oracle password in the file alone will not update the database.

For the review seed, use manager@example.test on web or resident@example.test, student@example.test and applicant@example.test with SEED_PASSWORD from Backend/.env. The local superadmin uses SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD. On this PC the four fixture accounts and superadmin share the requested development password. Existing sessions were revoked. Never publish the password or expose this setup to the internet. Use separate credentials before sharing access. Changing bootstrap values after provisioning does not reset an existing account. See [walkthrough](COLLEGE_REVIEW.md) and [provider setup](INTEGRATIONS.md).

The local server accepted superadmin login and admin listing, then rejected the same session after logout. A signed local probe with PAYMENT_WEBHOOK_SECRET returned 200 and a modified body returned 400. Gmail SMTP authentication passed. Gmail inbox delivery remains unverified. Razorpay sandbox checkout passed.

## What changed

- The booking API rejects past dates, unsafe integers, booleans and array durations. Both clients validate dates against the India calendar. Same-day requests are allowed. Opening another room resets the mobile booking fields and consent.
- The check-in endpoint rejects future arrivals. New sample bookings start today. Existing seeded bookings keep their original date.
- Migration 007 requires a positive whole capacity and whole available beds between zero and capacity. The database check verifies the constraint is enabled and validated. On an older installation, review invalid room rows before applying the full migration. Oracle DDL can commit independently. Optional PL/SQL script 002 stays separate.
- The backend now uses Multer 2. The mobile-device migration proposed in the plans moves to 008.

## Remaining work by priority

| Priority | Finding and user impact                                                                                                                             | Next check or implementation                                                                                        |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| High     | Twilio Verify works with the local superadmin number. The trial limits recipients. Gmail authentication passed.                                     | Test real email delivery, recovery, contact changes and new-account activation.                                     |
| High     | Razorpay sandbox capture passed. Incoming provider webhooks and provider refunds are unverified.                                                    | Use an approved public HTTPS webhook endpoint and test cancellation, replay and refund reconciliation in Test Mode. |
| High     | Assisted identity review is available. Direct Aadhaar submission is disabled. Production evidence retention, cleanup and review policy remain open. | Follow [identity plan](IDENTITY_VERIFICATION_PLAN.md) and use synthetic records.                                    |
| High     | Mobile keeps the bearer token in memory and omits cookies. A reload or expiry requires sign-in.                                                     | Implement secure device storage, refresh rotation and device revocation tests.                                      |
| Medium   | Mobile chat uses REST with Socket.IO updates. Native checkout, push, calls and device registration are unfinished. Staff workflows use web.         | See [mobile roadmap](MOBILE_IMPLEMENTATION_PLAN.md). Verify native builds on actual devices.                        |
| Medium   | TURN relay allocation passed locally. Two-device media remains untested.                                                                            | Test two devices, reconnects, blocking, revocation and temporary TURN credentials.                                  |
| Medium   | Legacy web dashboards simulate data locally. Their privacy, security and administration controls cannot be assumed to exist in live mode.           | Verify live workflows using separate roles, refreshes and failed writes. Keep demo mode off for API testing.        |
| Medium   | Test coverage is uneven. The frontend has an age boundary test and mobile relies on typechecking and export.                                        | Add browser and device tests for sign-in, booking, inventory changes, errors, accessibility and narrow screens.     |

See [API plan](API_INTEGRATION_PLAN.md) for workflow scope. Provider and hardware checks require separate verification even when local builds pass.

## Twilio Verify live check

The Cozykin Stays service uses SMS and Fraud Guard. The restricted API key allows only creating verifications and checking codes. Two approved SMS requests were accepted. After two unsuccessful code checks, the retry verified successfully through the running API (HTTP 200). Reusing the accepted code returned HTTP 400. This exercised the registration OTP endpoints with an existing account.

## TURN live check

The separate Cozykin Stays TURN key obtained temporary credentials lasting 3600 seconds. Anonymous requests returned 401, an unmatched account returned 403 and a matched resident received three relay URLs with no-store caching. A browser gathered relay-only ICE candidates, including TCP. No camera, microphone or two-device call was tested.

## Razorpay sandbox and local checks

The backend loaded test-mode credentials and converted a simulated INR 10 order to 1,000 paise. Local signature checks accepted matching payment and webhook payloads and rejected tampered inputs. These initial checks used no provider requests. Sandbox refund dispatch remains disabled. The test key has no IP whitelist. Keep it private.

On 14 December 2026, the backend payment service created a ₹10 Razorpay Test Mode order. A temporary localhost checkout used Razorpay’s demo netbanking success flow. The backend verified the checkout signature, fetched the payment and confirmed the order ID, 1,000 paise, INR and captured status. No real money moved. The first checkout used no resident booking. The repeatable Oracle suite uses simulated provider responses. The restarted API readiness check and both preview sites returned HTTP 200.

## Follow-up verification and remaining gaps

All five local logins returned their expected roles after restart. In fresh browser tabs, the sample resident signed in to React and Expo web. Both showed the same pending Garden View booking, joining day, ₹8,500 monthly rent and zero deposit. Both sessions signed out. The sample booking was left unchanged.

A second ₹10 sandbox checkout used a synthetic resident, temporary room, staff approval and the real booking and payment API handlers. A retry reused the same order. Razorpay captured the test payment. Verifying the receipt twice left the booking confirmed with exactly one bed allocated. The isolated Oracle transaction rolled back. The test order remains in Razorpay Test Mode. The checkout used a temporary page, so the client buttons still need a manual walkthrough.

| Area      | Fixed in this pass                                                                                                                                     | Remaining work                                                                                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React web | Show the server-provided joining day and check-in opening date. Avoid offering unavailable early check-in.                                             | Browser automation for booking, failed checkout and retry. Verify keyboard navigation, small screens and actual calls on two networks.                                        |
| Expo      | Web deposit checkout, deposit display, early check-in message, and awaited refresh after cancellation.                                                 | Native checkout, secure session persistence and rotation, device chat verification, calling and push. Exercise both native builds on devices.                                 |
| Backend   | Password changes revoke other sessions and disconnect their sockets. Booking locks serialize deposit retries. Validate amounts and provider responses. | Public HTTPS webhook delivery, sandbox provider refund testing and inbox delivery. Enforce server-calculated dues for future non-deposit checkout flows before exposing them. |

The local preview uses real SMTP and Twilio credentials and test payment keys. Do not share it through a public tunnel. Publish only the webhook route through an approved HTTPS endpoint for provider delivery tests.

## Checkout and chat follow-up

React and Expo web time out checkout script loading after 15 seconds and reject mismatched receipt order IDs. New payment orders require an owned booking with a matching pending deposit. Other charge types need a server-side billing ledger before they can be enabled.

Expo listens for chat notifications, connection and blocking events while viewing conversations or a thread. REST loads the actual records. Local Node clients connected with a synthetic resident over both Socket.IO transports. Physical device delivery and end-to-end checkout retry still need testing.
