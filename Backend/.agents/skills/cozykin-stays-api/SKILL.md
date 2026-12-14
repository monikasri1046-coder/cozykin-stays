---
name: cozykin-stays-api
description: Use when implementing, testing or debugging Cozykin Stays Express routes, Oracle persistence, role checks, uploads, Socket.IO or API contracts consumed by the React frontend.
---

# Cozykin Stays backend

Work from Backend. Start with the [route inventory](references/routes.md) and confirm the mount in app.js, middleware order in routes and SQL in controllers. server.js adds the HTTP listener and Socket.IO. Import app.js for Supertest. See the [integration plan](../../../../API_INTEGRATION_PLAN.md) for React consumers and missing operations.

## Trace a change

- Check migrations/001_initial_schema_oracle.sql for constraints, role values, flags and foreign keys. npm run migrate applies 001, 003, 004, 005, 006 and 007, then optionally bootstraps the configured superadmin. For an existing 001 installation use npm run migrate:workflows for the contact and leave tables only. Use npm run migrate:notifications to add the recipient state table on an existing schema. Use npm run migrate:payments for payment events and refund dispatches. Inspect 002_plsql_triggers_and_procs.sql separately for timestamp triggers, OTP cleanup and availability logic. Verify the target schema before applying DDL. Use config/environment.js for configuration and keep secrets out of frontend variables.
- config/database.js uses Oracle binds such as :1. query returns lowercased rows and auto-commits writes. Within withTransaction use the supplied connection and destructure const [rows] = await conn.execute(...). Throw to roll back. Use executeWrite for standalone DML returning rowsAffected. For updates that must detect missing records, extend the wrapper or check existence under lock.
- Follow utils/apiResponse.js and asyncHandler. Validate inputs with the route schema where present and read req.validatedBody there. Other controllers read req.body. Parse numeric flags and multipart booleans explicitly. Return only fields the caller may see. Keep binary downloads separate from JSON.
- Authenticate before role, permission and ownership checks. requireVerifiedUser checks both OTP flags and Verified for ordinary users. requirePermission currently grants admins with an empty permission list full access, as well as wildcard admins and superadmins. Test this explicitly when changing permissions. The client cannot enforce access.

## Module boundaries

| Area                                    | Implementation checks                                                                                                                                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| auth, users, verification               | Trace sessions through authMiddleware and refresh. Check emailService delivery independently of OTP creation. Keep identity files in the encrypted private vault via uploadMiddleware and utils/encryption.js. Use authorized document streaming. |
| rooms, bookings, payments, stay         | Preserve room deactivation, booking ownership and status transitions. Test capacity under concurrent payment confirmations, cancellation and checkout. Inspect services/paymentService.js before assuming provider availability.                  |
| preferences, roommates, replacements    | Reuse utils/compatibility.js. Preserve blocks, mutual acceptance and membership changes. Verify candidate visibility and finalize within a transaction.                                                                                           |
| chat, notifications                     | Persist messages through REST. Check match membership on every signal and broadcast. Use services/notificationService.js for stored notifications and notification:new.                                                                           |
| reviews, complaints, admin, super-admin | Check completed stays, moderation permissions and admin scope. Use services/auditService.js for privileged actions. Keep audit records distinct from user notifications.                                                                          |

## Integration invariants

- Use migrate:identity for verification events. Direct Aadhaar submissions are disabled. The user lock serializes assisted requests and review decisions. Require the latest event revision and explicit evidence confirmation to approve. Never describe manual review as biometric authentication.

- Registration accepts ages 18 through 40 inclusive. Check calendar birthdays and invalid dates against the frontend age helper.

- Keep notification read and dismissal state in notification_state keyed by recipient and notification. Scope the source query before merging. Do not change a shared alert for all admins.
- Refund requests reserve the original payment balance under a row lock. Only a superadmin can review them. An Approved request is distinct from provider-confirmed completion.
- Optional numeric Oracle binds need explicit numeric conversion when used with COALESCE. Test omitted verification flags and CLOB edits on Oracle.
- The Oracle suite creates an isolated temporary upload directory for synthetic documents. Keep provider calls disabled and preserve the final rollback.

- Route signed provider events through services/settlementService.js. Match payment IDs, amounts and currency before mutating bookings. Preserve the refund ID across sandbox retries and check provider status before marking completion.
- Keep session and match checks in services/realtimeService.js. Revoke sockets when access ends.

- Use utils/password.js for all account writes and comparisons. Never accept a stored hash as login input or log credentials. The local db:repair-demo-hashes command targets numbered demo placeholders only.
- Use npm run db:clear:check for a read-only preview. The confirmed db:clear command removes all app records including administrators in one transaction. Keep the allowlist aligned with new migrations.

## Verify

The seed report separates existing fixtures, new rows and skipped bookings. A fully populated run with SEED_PASSWORD can report 19 existing and zero inserts. Never clear Oracle to force a nonzero insert count. Check refresh cookie persistence, maintenance room counts and duplicate match prevention in scripts/testOracle.js.

Install dependencies in both applications for the Socket.IO integration tests. Run npm test. Use npm run db:check for the configured schema and public room routes. On a development schema, npm run test:oracle exercises the application through Supertest on one connection with a final rollback. Provider responses are simulated. Run npm run test:concurrency only on isolated development Oracle with two connections. It commits and cleans up temporary booking and refund fixtures. Use npm run seed:check to preview two runs with rollback. Only npm run seed persists samples and SEED_PASSWORD additionally enables test users. Keep sample data outside startup and migrations. tests/apiRoutes.test.js uses setCustomPool and tests/compatibilityAndSecurity.test.js covers utilities. Add success, malformed input, unauthorized, forbidden and conflict cases for changed routes. Verify Oracle-specific SQL, rollback and cross-session persistence on an isolated schema. GET /api/health only confirms Express responds. GET /api/ready also queries rooms. workflowRoutes is mounted directly at /api before the admin router. Refresh the inventory and affected React mappings when contracts change.
