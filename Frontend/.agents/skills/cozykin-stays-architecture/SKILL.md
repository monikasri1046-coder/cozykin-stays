---
name: cozykin-stays-architecture
description: >-
  Complete architectural and module reference for the Cozykin Stays React + Vite
  web application. Use when modifying, extending, debugging, or onboarding onto
  any page, section component, route, dataset, auth/service module, or styling
  token in this repository.
---

# Cozykin Stays – Project & Module Reference

> [!IMPORTANT]
> **Maintenance Rule:** Keep this skill file inside the project (`.agents/skills/cozykin-stays-architecture/SKILL.md`) and **update it on every change** made to the codebase—including new or modified routes, components, services, props/state, datasets, dependencies, or styling tokens—so it always reflects the current state of the application.

**Cozykin Stays** (formerly Dwellora) is a React + Vite web application for smart accommodation search and roommate connectivity, tailored for young adults aged 18–40 (working professionals, students, fresh graduates, and city relocators).

> [!NOTE]
> **Live mode is the default.** React reads the Oracle-backed Express API. The original dashboard and simulated state modules below are retained for explicit VITE_DEMO_MODE=true only. Use the [integration plan](../../../../API_INTEGRATION_PLAN.md) for startup, verification and limitations.

## Live module map

- Onboarding offers a current alternative ID or assisted review with consent. Keep Aadhaar numbers out of the form. Staff actions include the current revision and a resident-visible message. The Mobile Expo prototype shares this API.

- Live booking and roommate views read /verification/status when opened. Discovery omits existing matches and outstanding requests. Check Matches and Messages for those residents. Room edits send changed fields only, including AC and decimal prices.

- App.jsx selects live/Dashboard.jsx for all three protected roles. The tab is stored in the URL. Legacy identity, selfie and status routes direct live users to the authenticated Verification tab. AuthContext restores users/me and handles login and logout. ProtectedRoute waits for bootstrap.
- live/shared.jsx contains the useResource hook, Records, Action, Decision and Field. Use paths relative to /api here. services/apiClient.js takes the complete /api path, returns data and coalesces refresh calls. Development defaults to localhost:5000, production to the page origin. An explicit VITE_API_URL overrides either.
- live/Rooms.jsx handles public search, amenities, details, booking and admin inventory. live/Stays.jsx handles approvals, payments, checkout, emergencies and replacements. live/Connections.jsx handles discovery, requests, chat and WebRTC. live/Account.jsx owns profile, contact verification, documents, preferences and privacy. live/Dashboard.jsx hosts the other queues, notifications, notices, reviews, complaints and administrator controls.
- Rooms.jsx sends inclusive minRent and maxRent filters plus an optional acAvailable flag. On create, split comma-separated amenities and submit the AC checkbox as a boolean.
- Payments shows personal refund history. Superadmins use Refunds and Payment events in src/live/Stays.jsx. Respect canDispatch for sandbox retries and refresh provider state after submission. Approval never implies money was transferred. Notification dismissal is per account and should refresh the current inbox.
- Home and search pages switch components through the FindRoomSection and FindRoommateSection exports. LocationSection aggregates room rows. ContactSection submits to /api/contact. Do not edit a demo service expecting it to change the live dashboard.
- Use live/live.css for shared live styles. Run npm run build and test the affected role against Express. Verify both an empty state and a failed write.

- In src/live/Connections.jsx stop media and cancel pending capture on hangup, revoked access and disconnect. Test two authenticated devices for actual media delivery.

## Tech Stack & Scripts

- **Framework:** React `^18.3.1`, React DOM `^18.3.1`
- **Routing:** `react-router-dom` `^7.1.1` (`BrowserRouter`, `Routes`, `Route`, `Navigate`)
- **Icons:** `lucide-react` `^0.468.0`
- **Real-Time Signaling:** `socket.io-client` (WebRTC signaling client for Module 12)
- **Build Tool:** Vite `^6.0.5` (`@vitejs/plugin-react` `^4.3.4`)
- **Fonts:** `Plus Jakarta Sans` (headings) and `Inter` (body) loaded via Google Fonts in `index.html`
- **Package Name:** `cozykin-stays` (`Frontend/package.json`)

### Commands (run inside `Frontend/`)

```bash
npm run dev      # Start Vite dev server
npm run build    # Production build into dist/
npm run preview  # Preview production build locally
```

---

## Workspace & Directory Structure

```text
d:\mini_project\
├── .gitignore                  # Common root gitignore (OS, IDE, .env, logs, coverage)
├── Backend/
│   └── app.js                  # Express mounts. See also server.js, routes, controllers and migrations
└── Frontend/
    ├── .gitignore              # Frontend gitignore (node_modules, dist, .vite, .env*.local)
    ├── index.html              # HTML entry, Google Fonts, page title
    ├── package.json            # Dependencies and npm scripts
    ├── vite.config.js          # Vite configuration with React plugin
    ├── public/images/
    │   └── hero-apartment.jpg  # Hero background image asset
    └── src/
        ├── main.jsx            # React root mount
        ├── App.jsx             # AuthProvider, BrowserRouter, ScrollToTop, Navbar, Routes, Footer
        ├── index.css           # Global CSS design tokens, typography, buttons, banners
        ├── context/
        │   └── AuthContext.jsx # React auth state (user, isAuthenticated, login, logout)
        ├── services/
        │   ├── apiClient.js                   # Credentialed JSON and multipart transport
        |   |-- securityPrivacyService.js      # Local security and privacy workflows
        |   |-- authService.js                 # Login/logout/password-reset + demo fallback & session storage
        │   ├── otpService.js                  # OTP challenge state, SHA-256 dev hashing, & API contract
        │   ├── verificationService.js         # Identity/Face DEMO mode, Admin review queue, & API contract
        │   ├── roommatePreferencesService.js  # 15-field roommate preferences & weighted compatibility score
        │   ├── matchRequestService.js         # Module 10: two-way match requests, mutual match & lock state
        │   ├── chatService.js                 # Module 11: chat history, images, voice, read status, block & report
        │   └── videoCallService.js            # Module 12: WebRTC RTCPeerConnection + Socket.IO call signaling
        │   ├── roomBookingService.js          # Module 13 & 14: room inventory, availability, bookings & admin approval
        │   ├── checkinService.js              # Module 15: check-in eligibility, condition photos & check-out
        │   ├── leaveRequestService.js         # Module 17: notice period, leave approval, replacement & check-out
        │   ├── emergencyLeaveService.js       # Module 18: separate emergency leave, more-info, urgent replacement & notifications
        │   ├── smartReplacementService.js     # Module 19: continuous 16-step smart replacement matching & membership
        │   ├── checkoutService.js             # Module 20: check-out, stay duration, rent/deposit & stay history
        │   ├── notificationService.js         # Module 21: Email/SMS/Push templates, preferences, logs & retry
        │   ├── reviewService.js               # Module 22: completed-stay review eligibility, ratings & moderation
        │   └── adminControlService.js         # Part 4: dynamic overview stats, user/room/category CRUD, complaints & audit logs
        ├── data/               # Static mock datasets
        │   ├── roomsData.js
        │   ├── roommatesData.js
        │   └── locationsData.js
        ├── components/         # Reusable UI & section modules (each with paired .css where needed)
        │   ├── Navbar/
        │   ├── Hero/
        │   ├── AboutSection/
        │   ├── FindRoomSection/
        │   ├── FindRoommateSection/
        │   ├── HowItWorksSection/
        │   ├── SafetySection/
        │   ├── LocationSection/
        │   ├── ContactSection/
        │   ├── Footer/
        │   ├── ChatSystem/             # Module 11 & 12: matched roommate chat, voice, image, WebRTC video call
        │   ├── BookingManagement/      # Module 14: joining date, duration, rent/deposit summary, agreement & submit
        │   ├── CheckInManagement/      # Module 15: room/bed allocation, check-in date, condition photos & history
        │   ├── MyRoomDashboard/        # Module 16: active room, roommates, rent/deposit, stay duration & leave triggers
        │   ├── EmergencyLeave/         # Module 18: separate emergency leave user & admin review components
        │   ├── SmartReplacement/       # Module 19: continuous smart replacement matching user & admin workflow
        │   ├── CheckOutManagement/     # Module 20: check-out request, 7-area inspection, settlement & stay history
        │   ├── Notifications/          # Module 21: NotificationCenter, NotificationPreferences & AdminNotifications
        │   ├── Reviews/                # Module 22: ReviewFeedbackUser, ReviewFeedbackAdmin & star ratings
        │   ├── AdminPanels/            # Part 4: AdminOperationsPanels for 21-section centralized AdminDashboard
        │   └── ProtectedRoute/
        │       └── ProtectedRoute.jsx
        └── pages/              # Route-level page views & styles
            ├── HomePage.jsx
            ├── AboutPage.jsx
            ├── FindRoomPage.jsx
            ├── FindRoommatePage.jsx
            ├── HowItWorksPage.jsx
            ├── SafetyPage.jsx
            ├── LocationPage.jsx
            ├── ContactPage.jsx
            ├── LoginPage.jsx
            ├── Login.css
            ├── RegisterPage.jsx
            ├── Register.css
            ├── OTPVerificationPage.jsx
            ├── OTPVerification.css
            ├── IdentityVerificationPage.jsx
            ├── IdentityVerification.css
            ├── FaceVerificationPage.jsx
            ├── FaceVerification.css
            ├── VerificationStatusPage.jsx
            ├── VerificationStatus.css
            ├── RegistrationSuccessPage.jsx
            ├── RegistrationSuccess.css
            ├── ForgotPasswordPage.jsx
            ├── ForgotPassword.css
            ├── LegalPage.jsx
            ├── AuthPages.css   # Shared base styles for auth and legal views
            └── dashboards/
                ├── Dashboard.css
                ├── UserDashboard.jsx
                ├── AdminDashboard.jsx
                └── SuperAdminDashboard.jsx
```

---

## Routing & Pages (`src/App.jsx`, `src/pages/`)

`App.jsx` wraps the application in `<AuthProvider>` and `<BrowserRouter>` with `ScrollToTop`, persistent `<Navbar />`, `<main>` routes, and `<Footer />`.

| Route                    | Component                      | Access / Notes                                                                                                                                                                            |
| :----------------------- | :----------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                      | `HomePage`                     | Public landing flow: `Hero`, `AboutSection`, `FindRoomSection`, `FindRoommateSection`, `HowItWorksSection`, `SafetySection` (`showLearnMore={true}`), `LocationSection`, `ContactSection` |
| `/about`                 | `AboutPage`                    | Public: Page banner + `AboutSection` + `HowItWorksSection`                                                                                                                                |
| `/find-room`             | `FindRoomPage`                 | Public: Reads `?location=` query param via `useSearchParams()` and passes `initialLocation` to `FindRoomSection`                                                                          |
| `/find-roommate`         | `FindRoommatePage`             | Public: Page banner + `FindRoommateSection`                                                                                                                                               |
| `/how-it-works`          | `HowItWorksPage`               | Public: Page banner + `HowItWorksSection`                                                                                                                                                 |
| `/safety`                | `SafetyPage`                   | Public: Page banner + `SafetySection` (`showLearnMore={false}`)                                                                                                                           |
| `/location`              | `LocationPage`                 | Public: Page banner + `LocationSection`                                                                                                                                                   |
| `/contact`               | `ContactPage`                  | Public: Page banner + `ContactSection`                                                                                                                                                    |
| `/login`                 | `LoginPage`                    | Public (auto-redirects to role dashboard if already authenticated)                                                                                                                        |
| `/register`              | `RegisterPage`                 | Public: Full 12-field registration form with automatic 18–40 age eligibility validation; redirects valid submissions to `/otp-verification`                                               |
| `/otp-verification`      | `OTPVerificationPage`          | Guarded (`sessionStorage` pending registration): Independent Email & Mobile 6-digit OTP verification; redirects to `/identity-verification`                                               |
| `/identity-verification` | `IdentityVerificationPage`     | Guarded: Government ID selection, front/back upload preview, read-only user info, 18–40 age eligibility check (demo and partial API bindings)                                             |
| `/face-verification`     | `FaceVerificationPage`         | Guarded (requires Identity step): Camera consent, `getUserMedia()` front camera, selfie capture/retake, simulated liveness & face match                                                   |
| `/verification-status`   | `VerificationStatusPage`       | Guarded: Separate Identity, Face & Overall statuses (`Not Started`, `Pending`, `Verified`, `Rejected`, `Manual Review Required`), history, retry, and manual review request               |
| `/registration-success`  | `RegistrationSuccessPage`      | Guarded (completed verification): Displays verified email/mobile status and **Go to Login** CTA (`/login`)                                                                                |
| `/forgot-password`       | `ForgotPasswordPage`           | Public: Email/mobile password recovery request form                                                                                                                                       |
| `/user-dashboard`        | `UserDashboard`                | Protected (`allowedRoles={['user']}` via `ProtectedRoute`)                                                                                                                                |
| `/admin-dashboard`       | `AdminDashboard`               | Protected (`allowedRoles={['admin']}` via `ProtectedRoute`)                                                                                                                               |
| `/super-admin-dashboard` | `SuperAdminDashboard`          | Protected (`allowedRoles={['superadmin']}` via `ProtectedRoute`)                                                                                                                          |
| `/privacy-policy`        | `LegalPage` (`type="privacy"`) | Public: Privacy policy sections                                                                                                                                                           |
| `/terms`                 | `LegalPage` (`type="terms"`)   | Public: Terms and conditions sections                                                                                                                                                     |

---

## Legacy demo authentication, registration and dashboards

### Auth Flow (`src/services/authService.js`, `src/context/AuthContext.jsx`, `src/components/ProtectedRoute/ProtectedRoute.jsx`)

- **Session Persistence:** Non-sensitive session payload (`user`, `rememberMe`, `authenticatedAt`) is stored in `localStorage` when **Remember Me** is checked, or `sessionStorage` otherwise. Plain-text passwords are never stored.
- **Role Redirection (`ROLE_ROUTES`):**
  - `user` → `/user-dashboard`
  - `admin` → `/admin-dashboard`
  - `superadmin` → `/super-admin-dashboard`
- **Route Protection (`ProtectedRoute`):** Unauthenticated users are redirected to `/login`; authenticated users visiting a route outside their `allowedRoles` are redirected to their own role dashboard.
- **Development Demo Accounts (in explicit demo mode):**
  - `user@cozykin.com` / `9876543210` (`User@1234`) → `user`
  - `admin@cozykin.com` / `9876543211` (`Admin@1234`) → `admin`
  - `superadmin@cozykin.com` / `9876543212` (`Super@1234`) → `superadmin`

### Registration (`src/pages/RegisterPage.jsx`, `src/pages/Register.css`)

- **Fields:** Full Name, Date of Birth (`type="date"`, `max={today}`), Email Address, 10-digit Indian Mobile Number (`/^[6-9]\d{9}$/`), Password (8+ chars, upper, lower, digit, special char, show/hide toggle), Confirm Password (show/hide toggle), User Category (`Student`, `Working Professional`, `Fresh Graduate`, `Self-Employed`, `Other`), Occupation Details, Gender (`Male`, `Female`, `Other`, `Prefer not to say`), Profile Photo (JPG/JPEG/PNG with preview/change/remove), Terms and Conditions checkbox (`/terms`), Privacy Policy checkbox (`/privacy-policy`).
- **Age Eligibility (`calculateExactAge`):** Computes exact age from year, month, and day (rejects future/invalid dates). Eligible range is **18–40 inclusive**; displays green `"You are eligible to register."` or red `"Sorry, you are not eligible to register. Age must be between 18 and 40 years."`
- **Controls:** Real-time validation, **Register** button disabled until all fields and age eligibility pass, **Reset** button clears all state/photo/messages, and `"Already have an account? Login"` links to `/login`.

### Login & Forgot Password (`LoginPage.jsx`, `ForgotPasswordPage.jsx`)

- **`LoginPage.jsx`:** Single **Email Address / Mobile Number** input (`validateIdentifier`), **Password** input with visibility toggle, **Remember Me** checkbox, **Forgot Password?** link (`/forgot-password`), **Create New Account** link (`/register`), and collapsible demo credentials helper. No user-selectable role dropdown.
- **`ForgotPasswordPage.jsx`:** Accepts registered email or 10-digit Indian mobile number and calls `requestPasswordReset(identifier)`.

### Dashboards (`src/pages/dashboards/`)

- **`UserDashboard.jsx`:** 14-item sidebar navigation, improved Dashboard Home, **My Preferences** (all 15 preference fields + mandatory flags + Save/Edit/Update/Reset), **Find Roommates** (`<FindRoommateSection embedded />`), **My Matches & Requests** (Module 10: Pending, Accepted / Mutual Match Confirmed, Rejected filters; two-way Accept/Reject/Confirm Mutual Match/Cancel Request), and **Messages & Video Calls** (`<ChatSystem />`, locked until `Mutual Match Confirmed`, supporting text, image upload, voice recording, timestamps, read status, optional WebRTC + Socket.IO video calling with mute/camera/end controls, block, and report).
- **`AdminDashboard.jsx`:** Summary metrics (Total Registered Users, Total Accommodation Listings, Pending Room Verification, Verified Rooms, Reported Listings) + panels for Admin Overview, Manage Users, Manage Accommodation Listings, Manage Roommate Profiles, Review Verification Requests, Manage Reports & Complaints, and Logout.
- **`SuperAdminDashboard.jsx`:** Summary metrics (Total Users, Total Admins, Total Accommodation Listings, Total Verified Listings, Pending Approvals) + panels for Platform Overview, Create/Manage Admin Accounts, Manage User Accounts, Assign & Manage Roles, Manage Permissions, System Settings, Platform Activity Logs, View Reports & Analytics, and Logout.

### OTP Verification & Registration Success (`src/services/otpService.js`, `OTPVerificationPage.jsx`, `RegistrationSuccessPage.jsx`)

- **Flow:** Valid `RegisterPage` submission calls `savePendingRegistration(formData)` (excluding plain-text password) and navigates to `/otp-verification`. Direct visits to `/otp-verification` or `/registration-success` without valid `sessionStorage` state redirect to `/register`.
- **OTP Verification (`OTPVerificationPage.jsx`):**
  - Separate **Email OTP Verification** (`maskEmail`) and **Mobile OTP Verification** (`maskMobile`) cards with 6-digit numeric input boxes (auto-advance, backspace navigation, paste support).
  - Independent 5-minute (`MM:SS`) expiry timers, 30-second resend cooldowns, and 5-attempt lockouts persisted in `sessionStorage` across page refreshes.
  - **Continue** button stays disabled until both email and mobile are verified, then calls `completeRegistration()` and navigates to `/registration-success`.
  - Clearly displays a **Development Testing Mode** banner and simulated local test OTP in explicit demo mode.
- **Registration Success (`RegistrationSuccessPage.jsx`):** Displays `"Registration Successful!"`, verified email/mobile badges, and a **Go to Login** button (`/login`).

---

## Component Modules (`src/components/`)

- **`Navbar/Navbar.jsx`**: Sticky/responsive header with SVG house logo + `Cozykin Stays` brand, 8 `NavLink` items, mobile hamburger toggle (`menuOpen`), and auth-aware action buttons (`Login` + `Register` when logged out; `Dashboard` + `Logout` when logged in).
- **`Footer/Footer.jsx`**: 4-column footer with brand summary, social placeholders, Quick Links, Explore, Legal & Support links, and dynamic copyright year.
- **`Hero/Hero.jsx`**: Hero banner targeting ages 18–40 with CTAs to `/find-room` and `/find-roommate`.
- **`AboutSection/AboutSection.jsx`**: Platform overview + 4 highlight cards.
- **`FindRoomSection/FindRoomSection.jsx`**: Filterable `roomsData` grid (`initialLocation`, `embedded`, `onBookingSuccess` props), Room ID/charges/capacity/available beds/house rules/current occupants/photos modal, live **Check Availability**, and **Book Room** synced to `My Bookings`.
- **`FindRoommateSection/FindRoommateSection.jsx`**: Combinable 15-preference filters, rule-based weighted **Compatibility Calculation Engine** (`calculateCompatibilityReport` in `roommatePreferencesService.js`: Budget 20%, Sleep 15%, Cleanliness 15%, Food 10%, Smoking 10%, Work/Study 10%, Noise 10%, Other 10% = 100%, with mandatory rejection rules & category badges `Excellent Match` / `Good Match` / `Average Match` / `Low Compatibility`), **View Profile** modal with full **Compatibility Breakdown** + **Roommate Preferences** grid, and **Express Interest** action (supports `embedded` mode inside `UserDashboard`).
- **`HowItWorksSection/HowItWorksSection.jsx`**: 4-step process grid (`01 Register`, `02 Explore`, `03 Connect`, `04 Settle In`).
- **`SafetySection/SafetySection.jsx`**: 6 safety feature cards (`showLearnMore` prop).
- **`LocationSection/LocationSection.jsx`**: Search form + clickable `popularLocations` cards navigating to `/find-room?location=...`.
- **`ContactSection/ContactSection.jsx`**: Support contact info card + controlled contact form.

---

## Connecting a module to Oracle-backed APIs

1. Trace the page in src/App.jsx through its dashboard tab or section and every caller of the service. Check the [route inventory](../../../../Backend/.agents/skills/cozykin-stays-api/references/routes.md) and controller before relying on a service comment. VITE_API_URL takes an origin such as http://localhost:5000. Paths include /api.
2. Use apiClient.js for JSON or FormData with isFormData. It sends cookies and returns payload.data. Map snake_case database rows and explicit camelCase responses per endpoint. Preserve string IDs, zero amounts and false flags. Resolve public media against the API origin. Private document reads need a credentialed binary response.
3. Replace synchronous storage initializers with async reads and explicit loading, empty, error and retry states. Ignore stale responses on filter or user changes. Await writes before closing forms and refresh all affected views. Never seed fixtures, simulate success or dispatch duplicate local notifications after an API error.
4. Restore AuthContext from /api/users/me before ProtectedRoute redirects. Login returns data.user but profile returns data.full_name and data.verification_status. Keep roles user, admin and superadmin distinct. Registration calls the register endpoint before OTP. Complete OTP and log in before authenticated verification.
5. Migrate shared data together. Live room search and inventory share Rooms.jsx. Legacy FindRoommateSection and SmartReplacement use roommatesData for different queries. Replace dashboard demo summaries as well as lists. Keep editorial copy separate from live counts.
6. Run npm run build in Frontend. Check the affected role, hard reload, a second session, failed writes and an empty response. Demo credentials and browser-only security features below describe local behavior only.

---

## Data Modules (`src/data/`)

- **`roomsData.js`** (`roomsData`): 6 room/apartment objects (`id`, `title`, `location`, `city`, `area`, `nearLandmark`, `rent`, `type`, `apartmentSize`, `furnishing`, `sharingOption`, `facilities[]`, `verifiedStatus`, `availableFrom`, `description`, `image`).
- **`roommatesData.js`** (`roommatesData`): 6 roommate profile objects (`id`, `name`, `age`, `occupation`, `role`, `preferredLocation`, `city`, `budget`, `lifestyle[]`, `verifiedStatus`, `bio`, `moveIn`, `image`).
- **`locationsData.js`** (`popularLocations`): 6 city summaries (`Bengaluru`, `Pune`, `Mumbai`, `Hyderabad`, `Noida`, `Delhi NCR`).

---

## Styling & Design System (`src/index.css`)

- **Palette:** Navy scale (`--navy-900: #0b1f33` to `--navy-600: #1e4b7a`), Teal accents (`--teal-600: #0d9488` to `--teal-50: #f0fdfa`), Slate neutrals, Amber badges.
- **Shared Utility Classes:** `.container` (`max-width: 1220px`), `.section`, `.section-alt`, `.section-header`, `.section-badge`, `.section-title`, `.section-subtitle`, `.btn`, `.btn-primary`, `.btn-navy`, `.btn-outline`, `.btn-outline-white`, `.page-banner`.
- **Auth & Dashboard Styles:** `src/pages/AuthPages.css`, `src/pages/Login.css`, `src/pages/Register.css`, `src/pages/ForgotPassword.css`, `src/pages/dashboards/Dashboard.css`, `src/components/SecurityPrivacy/SecurityPrivacy.css`.

---

## Local simulations in Part 5 — Privacy, Anti-Fake Security & Data Protection (`securityPrivacyService.js`)

- **Authentication & OTP (`otpService.js` + `authService.js`):**
  - `OTP_EXPIRY_SECONDS` updated to `300` (5 minutes), 30s resend cooldown, 5 max OTP attempts.
  - Login rate limiting & brute-force lockout (`MAX_LOGIN_ATTEMPTS = 5`, `LOCKOUT_DURATION_MS = 15 minutes`), risk-scored incident logging (`Low Risk`, `Medium Risk`, `High Risk`), and blocked/suspended account enforcement on login.
  - New device login detection dispatching Module 21 (`SECURITY_ALERT`) notifications.
- **Duplicate Detection (`RegisterPage.jsx` + `securityPrivacyService.js`):**
  - `normalizeEmail` and `normalizeIndianMobile` duplicate checks during registration; `checkAndRegisterIdentityDuplicate` SHA-256 reference hashing for identity documents.
- **User Security & Privacy Center (`src/components/SecurityPrivacy/UserSecurityPrivacyCenter.jsx`):**
  - Integrated into `UserDashboard.jsx` (`settings` tab): **Device & Session Management** (view active devices, logout individual or all other sessions), **DPDP Act 2023 / Rules 2025 Privacy & Consent Center** (granular non-preselected optional consent toggles, Aadhaar masking & private signed media notice), **Data Access, Correction & Account Deletion Requests** (with JSON export and legal/financial record retention notice), and **Account Standing & Appeals**.
- **Admin Security Management (`src/components/SecurityPrivacy/AdminSecurityManagement.jsx`):**
  - Integrated into `AdminDashboard.jsx` (`security-management` tab): Security Overview & Incident History, Failed Logins & OTP Failure Reports, Duplicate Account Alerts, Account Blocking/Suspension & Appeals Review, Active Device Sessions revocation, and DPDP Compliance Settings (Super Admin-gated policy thresholds).
