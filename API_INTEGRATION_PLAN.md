# Cozykin Stays integration and rollout

The [frontend skill](Frontend/.agents/skills/cozykin-stays-architecture/SKILL.md) describes live and demo routing. The [backend skill](Backend/.agents/skills/cozykin-stays-api/SKILL.md) covers persistence and permissions. The [115-operation inventory](Backend/.agents/skills/cozykin-stays-api/references/routes.md) maps the handlers across 16 routers, excluding duplicate aliases and two probes. Paths below omit /api.

## Current status and next milestone

The live integration includes signed payment reconciliation, sandbox refund dispatch and two-connection Oracle checks. The next milestone is staging verification with independent browsers, devices and provider test accounts.

| Area | Implemented and verified | Remaining evidence |
|---|---|---|
| Project structure | One Git repository at the project root tracks both apps. Each directory keeps its own .gitignore. | Run Git from the project root. Never initialize either application as a separate repository. |
| Inventory and stays | Oracle checks cover room CRUD, amenities, rent and AC filters, approval, cancellation, zero-deposit confirmation, checkout, leave, replacements and reviews. | Two connections verified one winner for the last bed. Check refreshed availability in separate browsers. |
| Identity and privacy | Synthetic files exercise authenticated upload, private download, denied access for another resident and a restricted admin, rejection, resubmission and approval. | Verify provider delivery, device capture and document retention in staging. |
| Communication | Authenticated signaling, reconnect, logout, matched chat, blocking and separate admin inbox state passed the API suite. | Verify cross-network ICE negotiation, and camera and microphone behavior across devices. |
| Payments | Simulated signed events, repeated verification, retry with a stable refund key and competing refund requests passed. | Verify real gateway events, durable reconciliation and actual provider refunds in a sandbox. |

The project uses root ignore rules for shared dependencies, build output and environment files. Frontend and Backend extend these locally. Keep .env.example templates tracked and never commit actual secrets, uploads or database exports.

## 1. Run and verify

Use separate terminals in Backend and Frontend. Run npm ci in each for a new checkout. Copy the respective .env.example values into local configuration without overwriting existing secrets. The server uses Oracle only.

| Backend command | Purpose |
|---|---|
| npm run migrate | New schema setup. Applies 001, 003, 004 and 005, including required roles and optional environment-controlled superadmin bootstrap. Review 002 separately for SQL*Plus triggers and procedures. |
| npm run migrate:workflows | Existing 001 installation. Adds contact_messages, leave_requests and the pending-notice index. Already applied to the current local schema. Oracle commits DDL immediately. |
| npm run migrate:notifications | Existing schema through 003. Adds notification_state and its index for recipient-specific read and dismissal state. Applied locally. Existing alerts are preserved. |
| npm run db:check | Check expected columns, public room list, detail and availability. GET /api/health checks Express and GET /api/ready queries Oracle. |
| npm run migrate:payments | Apply 005 to an existing schema before deploying payment changes. |
| npm run db:clear:check | Read-only local preview. The printed db:clear command deletes all application records including superadmins. See Backend/README.md before use. |
| npm run db:repair-demo-hashes | Local only. Replace numbered demo placeholders with random bcrypt hashes requiring password recovery. |
| npm run seed:check | Simulate two seed runs and roll back. Set SEED_PASSWORD to exercise the linked user fixtures too. |
| npm run test:concurrency | Isolated development Oracle only. Commits temporary records for two connections, races approvals and refund requests, then removes and checks its fixtures. |
| npm run seed | Three development rooms with amenities, including a zero-deposit option. Set SEED_PASSWORD to a unique local password of at least 12 characters to also create manager@example.test, resident@example.test and student@example.test. The account option adds a booking, preferences, roommate match, conversation, notice and complaint. The report distinguishes existing records, new inserts and skipped bookings. Repeating the command skips existing sample identifiers and leaves existing passwords unchanged. Never runs on startup. Disabled in production. |
| npm test | Mock-pool route tests and utility checks. |
| npm run test:oracle | Install dependencies in both apps for Socket.IO client tests. Development database only. Uses disposable users and a single uncommitted connection with rollback. Database sequences may advance. Does not contact email or payment providers. |
| npm run dev or npm start | Start Express. Use FRONTEND_URL=http://localhost:5173 and PORT=5000 locally. |

Start React with npm run dev in Frontend and VITE_API_URL=http://localhost:5000. Keep VITE_DEMO_MODE=false. Build with npm run build. Production defaults to the page origin when VITE_API_URL is omitted. Proxy /api, /uploads/public and /socket.io or configure the correct API origin. Use HTTPS, dedicated JWT secrets, a stable file encryption key and explicit Oracle credentials.

**Implemented** The live dashboard is a separate React surface under src/live. The old dashboards, demo accounts and browser-storage simulations remain available in explicit demo mode. AuthContext restores cookies with GET /users/me and the API client shares one refresh operation. Writes await the server, show errors and refresh the relevant records. Verify persistence across separate sessions and roles before release.

## 2. Room CRUD

Live Rooms.jsx serves both FindRoomSection and the administrator inventory. Bookings and check-in use Stays.jsx. Verify that a room created by an administrator appears in a separate visitor session, that an edit survives a reload, and that deactivation preserves history.

| Action | Contract | UI behavior |
|---|---|---|
| List | GET /rooms with location, minRent, maxRent, roomType, acAvailable, onlyAvailable | Preserve the location query from LocationSection. Omit unset filters. Oracle applies both budget limits inclusively. Reversed limits return 400. The AC filter accepts true or false. |
| Detail | GET /rooms/:roomId | Load images and amenities on open. Restrict public occupant and owner details at the server before exposing the view. |
| Availability | GET /rooms/:roomId/availability | Use isAvailable, available_beds and total_beds. Check again before booking. Avoid one request per list card. |
| Create | POST /rooms with roomNumber, roomName, location, address, monthlyRent, securityDeposit, roomType and totalBeds | Validate required fields, charges and bed counts on both sides. Send amenities as an array and AC availability as a boolean on create. Use returned id for subsequent uploads. |
| Images | POST /rooms/:roomId/images with up to eight images under images | If upload fails, retry just the upload against the saved ID. Refresh detail and list. |
| Update | PUT /rooms/:roomId | Send changed fields only. Supported fields are roomName, location, monthlyRent, securityDeposit, availableBeds, availabilityStatus, acAvailable and description. Restrict editing other fields until supported. Preserve zero values. |
| Delete | DELETE /rooms/:roomId | Confirm deactivation. The server sets Inactive. Remove from list and selection, refetch admin overview and preserve history. Add an admin-only inactive list if restoration is needed. |

The live UI reads room_name, monthly_rent, room_type, primary_image and amenities directly. Resolve relative uploads against the API origin and preserve string IDs and zero values. Location counts use the exact stored location labels.

**Exit check** Use a unique room number, test the milestone in two sessions and repeat with an empty schema, malformed input, forbidden write, stale ID and failed upload. Update and deactivation check for missing IDs. Active bookings block deactivation.

## 3. Identity and access

RegisterPage posts to /auth/register before staging OTP progress. Working Professional maps to Employee. Verify both channels, complete registration and log in before using the Verification tab. The form sends documentType, documentReference, idFront, optional idBack and liveSelfie as multipart data. Reviewers fetch private documents with credentials. Review is manual.

Configure SMTP plus an HTTPS SMS relay using SMS_ENDPOINT and SMS_TOKEN. The relay must accept a bearer-authenticated POST with to, otp and purpose and return JSON with delivered true. Without delivery, new users cannot complete both verifications. Do not bypass this in production. Profile supports verified contact changes, password changes, photo uploads and profile fields. Privacy lists devices, consents, appeals and requests and can download account data.

## 4. Booking and occupancy

1. A verified resident requests a room. The server snapshots rent and deposit. A pending request can be approved or rejected.
2. Approval with zero deposit reserves one bed and confirms the booking. A positive deposit requires Razorpay credentials and moves to Payment Pending. The server checks ownership, deposit, status and capacity on confirmation. The UI stops if the gateway is unavailable.
3. Use Bookings for check-in. My stay reads /stay/current and supports checkout, regular notice and emergency leave. Notices support withdrawal, requests for more information and review. Completion updates occupancy, history and review eligibility.
4. Use Replacements for approval, matching, invitation, acceptance and finalization. Finalization transfers the membership. Check that an existing active booking prevents a duplicate assignment.

Residents submit refund requests and view their own history in Payments. The API locks the payment before totaling outstanding and processed refunds. Rejected requests release the reserved amount. Superadmins use Refunds to approve or reject a pending request once. Approval records the decision only. It does not move funds or set Processed.

Checkout verification fetches the provider payment. Signed POST /payments/webhook handles payment.captured, payment.failed, refund.created, refund.processed and refund.failed. Check the superadmin Payment events tab for duplicate captures or capacity conflicts. A capture without an available bed opens a refund request.

For sandbox dispatch, configure test credentials, the webhook secret and ENABLE_SANDBOX_REFUNDS=true outside production. Use POST /payments/admin/refunds/:refundId/dispatch after approval. Retries reuse the refund ID and query a known provider refund. Only confirmed completion marks it Processed. Inspect GET /payments/admin/events for outcomes.

## 5. Communication and administration

- Connections.jsx loads verified profiles, requests, mutual matches and persisted chat. Socket.IO uses cookies for the live client. Open the same conversation at both ends for video calls. Test call setup, reconnect and block behavior on separate devices.
- Dashboard.jsx includes notifications, reviews, complaints, contacts, bookings, security, user status, notices, checkouts and emergency requests. Superadmins manage administrators and view audit logs. Account.jsx and Stays.jsx handle related forms. Live contact submissions reach the admin Inbox.
- Active listings drive location counts. Public descriptions and editorial pages still use static copy. Live mode does not seed browser storage from fixture arrays.

Each admin can read or dismiss an alert independently. GET /notifications returns the newest 100 visible records and counts unread records across the entire inbox. Dismissal hides the message only for the current account. Previously deleted shared alerts cannot be restored by migration 004.

## 6. Ordered implementation backlog

Coordinate [identity review and registration](IDENTITY_VERIFICATION_PLAN.md) with [React Native delivery](MOBILE_IMPLEMENTATION_PLAN.md). Reserve migration 006 for verification cases and 007 for mobile devices. Both are proposals. Keep existing web clients compatible during rollout.

| Priority | Work | Completion check |
|---|---|---|
| P0 | Verify sandbox checkout, abandonment, replay and refund completion using actual provider test credentials. | Match provider references, event outcomes, booking occupancy and refund totals after reload. |
| P0 | Run separate resident, visitor and admin browsers on staging. | Verify CRUD visibility, revocation, private document access and refresh after concurrent approvals. |
| P1 | Verify SMTP and SMS delivery, expiry, resend, recovery and changed-contact confirmation. Review identity document retention and cleanup. | Successful and failed deliveries have distinct UI states. Expired and reused codes fail. Old documents follow a documented retention policy. |
| P1 | Exercise two-device chat and video with TURN, reconnect, block and session revocation. | Both participants see persisted chat exactly once. Revoked and blocked sessions lose access. |
| P2 | Decide which legacy demo controls to support in live mode. | Define permissions, APIs and tests before enabling any new control. |

## 7. Release limitations

- Run real provider sandbox tests for SMTP, SMS and Razorpay, including abandonment, refunds and payment reconciliation when the last bed is taken. Local tests simulate provider responses and OTP delivery.
- Test independent browser sessions, private uploads, rejected verification resubmission, cross-network video and device permissions. The rollback suite uses savepoints and a synthetic signed payment. It does not demonstrate these external behaviors.
- The live UI covers the principal workflows. Legacy category configuration, arbitrary account CRUD, configurable security policies, voice notes, notification delivery templates, provider retries, bulk broadcasts and automated face verification are outside the implemented controls. Review role grants, upload access and retention before deploying.
