# Cozykin Stays – Backend API & Database Documentation

## 1. Installation & Setup

```bash
cd Backend
npm install
cp .env.example .env
```

Configure `Backend/.env` with your MySQL credentials (`DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=cozykin_stays`), JWT secrets, `FILE_ENCRYPTION_KEY`, and optional `SUPER_ADMIN_*` bootstrap credentials.

## 2. Database Setup (MySQL)

```bash
npm run migrate
```

This executes `migrations/001_initial_schema.sql` to create `cozykin_stays` (34 normalized tables including `users`, `roles`, `user_verifications`, `user_documents`, `user_sessions`, `user_preferences`, `rooms`, `bookings`, `room_memberships`, `check_in_records`, `check_out_records`, `match_requests`, `match_acceptances`, `roommate_matches`, `roommate_chats`, `replacement_requests`, `replacement_candidates`, `replacement_approvals`, `replacement_confirmations`, `payments`, `refunds`, `notifications`, `reviews`, `complaints`, `blocked_users`, `appeals`, `admin_actions`, `audit_logs`, `otp_verifications`, `emergency_requests`, `user_consents`, `data_requests`) and seeds `roles` + initial Super Admin (when `SUPER_ADMIN_*` env vars are set).

## 3. Running Backend & Tests

```bash
# Development
npm run dev

# Production
npm start

# Run automated unit & API tests
npm test
```

## 4. Frontend Integration

Copy `Frontend/.env.example` to `Frontend/.env` and set `VITE_API_URL=http://localhost:5000`, then run `npm run dev` inside `Frontend/`.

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

## 6. External Credentials Required for Live Providers

- **SMTP Email Delivery**: Configure `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD` in `Backend/.env`.
- **SMS OTP Delivery**: Integrate an authorized SMS provider (e.g., MSG91 / Twilio) in `authController.js` (`createAndSendOtp`).
- **Razorpay Payments**: Configure `PAYMENT_GATEWAY_KEY`, `PAYMENT_GATEWAY_SECRET`, and `PAYMENT_WEBHOOK_SECRET` in `Backend/.env`.
- **Face Liveness Provider**: Integrate an authorized liveness API in `verificationController.js` (`submitVerification`); currently routes to human Admin review (`ManualAdminReview`).
