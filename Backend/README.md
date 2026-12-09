# Cozykin Stays – Backend API & Oracle Database Documentation

## 1. Installation & Setup

```bash
cd Backend
npm install
cp .env.example .env
```

Configure `Backend/.env` with your Oracle Database credentials (`ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_CONNECT_STRING`, e.g., `localhost:1521/XEPDB1` or `localhost:1521/FREEPDB1`), JWT secrets, `FILE_ENCRYPTION_KEY`, and optional `SUPER_ADMIN_*` bootstrap credentials.

> **Thin vs Thick Mode:** `node-oracledb` runs in **Thin mode** out of the box (no Oracle Instant Client required). If your Oracle server requires Thick mode, set `ORACLE_CLIENT_LIB_DIR` in `.env`.

---

## 2. Oracle Database Setup (SQL*Plus)

### Option A: Run directly in SQL*Plus (Recommended)

1. Connect to Oracle as `SYSDBA` (or privileged user) and create the schema user:
   ```sql
   sqlplus sys/your_sys_password@localhost:1521/XEPDB1 as sysdba

   CREATE USER cozykin_stays IDENTIFIED BY your_oracle_password;
   GRANT CONNECT, RESOURCE, CREATE SESSION, CREATE TABLE, CREATE SEQUENCE, CREATE TRIGGER, CREATE PROCEDURE, UNLIMITED TABLESPACE TO cozykin_stays;
   EXIT;
   ```
2. Connect as `cozykin_stays` in SQL*Plus and execute both schema & PL/SQL scripts:
   ```sql
   cd d:\mini_project\Backend
   sqlplus cozykin_stays/your_oracle_password@localhost:1521/XEPDB1

   @migrations/001_initial_schema_oracle.sql
   @migrations/002_plsql_triggers_and_procs.sql
   EXIT;
   ```
3. *(Optional)* Bootstrap your initial Super Admin account from `Backend/.env` (`SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_MOBILE`, `SUPER_ADMIN_PASSWORD`):
   ```bash
   npm run migrate
   ```

### Option B: Run via Node.js Migration Runner

```bash
npm run migrate
```

This applies `migrations/001_initial_schema_oracle.sql` (34 normalized tables, `GENERATED ALWAYS AS IDENTITY` primary keys, foreign keys, `CHECK` constraints, indexes, and `MERGE` role seeding) and seeds the Super Admin if configured.

---

## 3. Running Backend & Tests

```bash
# Development
npm run dev

# Production
npm start

# Run automated unit & API tests
npm test
```

---

## 4. Frontend Integration

Copy `Frontend/.env.example` to `Frontend/.env` and set `VITE_API_URL=http://localhost:5000`, then run `npm run dev` inside `Frontend/`.

---

## 5. REST API Endpoints

- **Auth (`/api/auth`)**: `POST /register`, `POST /send-email-otp`, `POST /send-mobile-otp`, `POST /verify-email-otp`, `POST /verify-mobile-otp`, `POST /complete-registration`, `POST /login`, `POST /refresh`, `POST /logout`, `POST /forgot-password`, `POST /reset-password`, `POST /change-password`, `GET /sessions`, `DELETE /sessions/:sessionId`
- **User & Privacy (`/api/users` | `/api/profile`)**: `GET /me`, `PUT /me`, `POST /me/photo`, `PUT /me/contact`, `GET /me/history`, `GET /me/consents`, `PUT /me/consents`, `POST /me/data-requests`, `POST /me/appeals`
- **Verification (`/api/verification`)**: `POST /submit`, `GET /status`, `GET /documents/:docId`, `GET /admin/queue`, `PATCH /admin/:userId/review`
- **Preferences (`/api/preferences`)**: `GET /`, `PUT /`
- **Rooms (`/api/rooms`)**: `GET /`, `GET /:roomId`, `GET /:roomId/availability`, `POST /`, `PUT /:roomId`, `POST /:roomId/images`, `DELETE /:roomId`
- **Bookings (`/api/bookings`)**: `GET /my`, `POST /`, `POST /:bookingId/cancel`, `PATCH /admin/:bookingId/review`
- **Roommates & Matches (`/api/roommates` | `/api/matches`)**: `GET /find`, `GET /requests`, `POST /requests`, `PATCH /requests/:requestId/respond`, `POST /block`
- **Chat (`/api/chat`)**: `GET /conversations`, `GET /:matchId/messages`, `POST /:matchId/messages`
- **Smart Replacement (`/api/replacements`)**: `POST /`, `GET /my-workflow`, `PATCH /admin/:replacementId/review`, `GET /:replacementId/candidates`, `POST /:replacementId/invite`, `PATCH /:replacementId/candidate-respond`, `POST /admin/:replacementId/finalize`
- **Check-in, Check-out & Emergency (`/api/stay`)**: `POST /check-in`, `POST /check-out`, `PATCH /admin/check-out/:checkOutId/complete`, `POST /emergency-leave`
- **Payments & Refunds (`/api/payments`)**: `POST /orders`, `POST /verify`, `POST /webhook`, `GET /my`, `POST /refunds`
- **Notifications (`/api/notifications`)**: `GET /`, `PATCH /read-all`, `PATCH /:id/read`, `DELETE /:id`
- **Reviews & Complaints (`/api/reviews`)**: `GET /room/:roomId`, `POST /`, `GET /my`, `POST /:reviewId/report`, `PATCH /admin/:reviewId/moderate`, `POST /complaints`, `GET /complaints/my`
- **Admin (`/api/admin`)**: `GET /overview`, `GET /users`, `PATCH /users/:userId/status`, `GET /appeals`, `PATCH /appeals/:appealId/review`, `GET /bookings`, `GET /replacements`, `GET /emergency-requests`, `GET /complaints`
- **Super Admin (`/api/super-admin`)**: `GET /admins`, `POST /admins`, `PATCH /admins/:adminId`, `GET /audit-logs`
