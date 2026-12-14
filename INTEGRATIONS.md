# Credentials and integration setup

[Project home](README.md) · [Frontend](Frontend/README.md) · [Backend](Backend/README.md)

Use separate development and production accounts. The examples below are placeholders. Keep secrets in `Backend/.env` locally and use a managed secret store in deployment. Never paste actual values into README files, screenshots or tickets. Restart Express after changes. Restart Vite or rebuild the UI after frontend changes.

| Feature                                     | Who provides the credential                         | Required when                                         |
| ------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------- |
| [Oracle](Backend/README.md#oracle-setup)    | Database administrator or your local PDB setup      | All live data                                         |
| [Application secrets](#application-secrets) | Generate locally                                    | Sessions and private files                            |
| [Razorpay](#razorpay)                       | Merchant dashboard plus a webhook secret you choose | Deposit payments, reconciliation and sandbox refunds  |
| [SMTP](#email-through-smtp)                 | Email provider                                      | Email OTP, contact verification and password recovery |
| [SMS](#direct-twilio-sms)                   | Direct Twilio or your own HTTPS relay               | Mobile OTP, including completion of registration      |
| [Socket.IO and TURN](#video-and-chat)       | Existing app session and optional TURN service      | Chat and video across different networks              |

## Application secrets

1. Generate **three independent values** in a private terminal. Repeat for each deployment. For a webhook or relay token, generate a separate value again. Store the output securely.

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

2. Assign one value each to `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `FILE_ENCRYPTION_KEY`. Production rejects missing, short or obvious placeholder secrets and identical JWT keys. Defaults for `JWT_ACCESS_EXPIRES_IN` and `JWT_REFRESH_EXPIRES_IN` are `15m` and `7d`. Rotating signing secrets invalidates tokens. Keep the file key backed up securely for as long as any encrypted documents or backups exist. Changing it requires a document re-encryption plan.
3. Set `PORT=5000`, `NODE_ENV=development` and `FRONTEND_URL=http://localhost:5173` for local work. The frontend origin must match the browser exactly. Use private HTTPS infrastructure and `NODE_ENV=production` for deployment.
4. To create the first superadmin, set `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_MOBILE` and `SUPER_ADMIN_PASSWORD` to a real administrator's details, including an Indian mobile number and a unique password. Run `npm run migrate` inside Backend. It creates this account only if no superadmin exists. Confirm login and remove the bootstrap password from the environment. Re-running migrations does not reset it.
5. Keep `SEED_PASSWORD` for local fixtures only. The server stores account passwords as salted bcrypt hashes. Users enter the original password. Avoid exceeding 72 UTF-8 bytes. [Development account guide](README.md#explore-the-workflows).

## Razorpay

**What is implemented** — The backend creates orders, verifies checkout signatures, checks the provider payment and handles signed events. React loads Razorpay Checkout when the resident clicks **Pay deposit**. Funds are confirmed on capture. Automated refund dispatch is limited to test mode.

### Obtain keys and configure events

1. Create or sign in to a merchant account in the [Razorpay Dashboard](https://dashboard.razorpay.com/). Select **Test Mode**. Open **Account & Settings → API Keys → Generate Key**. Save both the Key ID and Key Secret immediately. A lost secret requires regeneration. See [Razorpay API keys](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/).
2. Generate an independent webhook signing secret using the command above. Enter the three values in `Backend/.env`. Keep refund dispatch disabled until you are ready to exercise the test flow.

```dotenv
PAYMENT_GATEWAY_KEY=rzp_test_REPLACE_WITH_KEY_ID_SUFFIX
PAYMENT_GATEWAY_SECRET=REPLACE_WITH_KEY_SECRET
PAYMENT_WEBHOOK_SECRET=REPLACE_WITH_SEPARATE_SIGNING_SECRET
ENABLE_SANDBOX_REFUNDS=false
```

3. Deploy the API to a reachable HTTPS staging host. For a local test, use an approved HTTPS tunnel or reverse proxy restricted to the webhook route. Razorpay cannot reach localhost directly. Forward the original body and headers without re-serializing JSON.
4. In the same dashboard mode open **Accounts & Settings → Webhooks → Add New Webhook**. Set the URL to `https://api.example.com/api/payments/webhook` using your real host. Enter the identical `PAYMENT_WEBHOOK_SECRET`, select the events below, save and enable. Follow [setup instructions](https://razorpay.com/docs/webhooks/setup-edit-payments/) and [signature validation](https://razorpay.com/docs/webhooks/validate-test/).
   - `payment.captured` and `payment.failed`
   - `refund.created`, `refund.processed` and `refund.failed`
5. Restart the backend. Confirm the proxy preserves `X-Razorpay-Signature` and `X-Razorpay-Event-Id`. Keep the exact path without a trailing slash. The server verifies the raw request and uses the event ID for replay handling.

### Verify end to end

1. Use a verified resident to request an available room with a positive deposit. Approve the request as an authorized manager. From **Bookings**, choose **Pay deposit** and complete test checkout. An approved zero-deposit room bypasses checkout.
2. Compare the dashboard order and payment IDs with **Payments** and the superadmin **Payment events** tab. Verify the booking and bed count after refreshing. An authorized payment awaiting capture is insufficient. If no bed remains at capture, inspect the resulting refund request.
3. Repeat with failed or abandoned checkout. Confirm there is no extra occupancy. Check webhook delivery history and repeated events.
4. To test refunds, use a nonproduction backend, a `rzp_test_` key pair and `ENABLE_SANDBOX_REFUNDS=true`. Restart. Have the resident request a refund, approve it as superadmin in **Refunds**, then submit it. Approval alone moves no money. The API reuses the same request ID on retry and checks known provider refunds. Verify **Processed** against the provider. See [idempotent refunds](https://razorpay.com/docs/api/refunds/normal-refunds-idempotent/).
5. Disable the flag after testing. Before live collections complete merchant activation, configure separate live keys and a live webhook, and agree on a manual refund and reconciliation process. **The current app cannot dispatch production refunds.** A live key alone does not enable that feature.

Implementation: [checkout](Frontend/src/live/Stays.jsx), [payment controller](Backend/controllers/paymentController.js), [gateway](Backend/services/paymentService.js) and [settlement](Backend/services/settlementService.js).

## Email through SMTP

[The mail service](Backend/services/emailService.js) uses Nodemailer username/password SMTP. For Gmail with an eligible account:

1. Enable **2-Step Verification** on the sending account. Open [Google App Passwords](https://myaccount.google.com/apppasswords), create an entry named Cozykin Stays and save the generated app password. Use that value instead of your normal Google password. If the option is missing, check [Google account restrictions](https://support.google.com/accounts/answer/185833) or request SMTP credentials from your organization.
2. Set these backend keys. Use an authorized sender address. For another SMTP provider obtain its server name, port, SMTP username, SMTP password and verified sender from its mail settings.

```dotenv
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=sender@example.com
EMAIL_PASSWORD=REPLACE_WITH_APP_PASSWORD
EMAIL_FROM="Cozykin Stays <sender@example.com>"
```

3. Restart the backend. Port 587 uses STARTTLS when offered and 465 uses implicit TLS. See [Gmail SMTP settings](https://support.google.com/mail/answer/7104828?hl=en).
4. In registration, request an email OTP for a mailbox you control. Check delivery, spam folder and sender. Enter the code within five minutes. Confirm reuse fails. For password recovery use an existing account with a reachable email. The sample `example.test` addresses cannot receive mail.

SMTP acceptance alone cannot prove inbox delivery. Check app-password revocation, sender authorization, outbound network rules and the provider's mail logs if delivery fails. Leave host, username and password empty when email is intentionally disabled.

## Twilio Verify trial

[Trial limits](https://www.twilio.com/docs/usage/trials) depend on the account. Use `SMS_PROVIDER=verify`. In Verify → Services, use the Cozykin Stays SMS service with Fraud Guard enabled if available. The trial sender may appear as (SAMPLE TEST). If the Console restricts service creation, use the [built-in Verify trial](https://www.twilio.com/docs/usage/trials/try-out-verify) and get the VA service SID from the request example. Save the VA identifier in TWILIO_VERIFY_SERVICE_SID. Save the AC account SID in TWILIO_ACCOUNT_SID. Under API keys & auth tokens create a Restricted key with Create on Verify verification and verification-check. Save the SK identifier as TWILIO_API_KEY and the one-time secret as TWILIO_API_SECRET in Backend/.env. No From number is needed for Verify. Use a verified trial recipient in the supported country.

Restart the API after `npm.cmd --prefix Backend run integrations:check`. Request a mobile code on the registration screen, enter the received code and confirm reuse fails. [Verify](https://www.twilio.com/docs/verify/api/verification-check) checks the code against the verification SID stored in the existing otp_hash column. Keep TURN off until network traversal entitlement is confirmed.

## Direct Twilio SMS

Create an API key in the [Twilio Console](https://console.twilio.com/). Save its secret privately when issued. Check trial recipient verification, sender eligibility, pricing and [India messaging guidelines](https://www.twilio.com/en-us/guidelines/in/sms) before enabling delivery. Use a supported sender number with the [Messaging API](https://www.twilio.com/docs/messaging/api/message-resource). If the destination requires a registered template or sender outside this adapter's capabilities, configure a compliant relay.

Set the following in Backend/.env and restart Express. Replace all examples. Keep the relay setting until the account is ready.

```dotenv
SMS_PROVIDER=twilio
TWILIO_ACCOUNT_SID=AC...
TWILIO_API_KEY=SK...
TWILIO_API_SECRET=replace_privately
TWILIO_FROM_NUMBER=+12025550123
ENABLE_TWILIO_TURN=false
```

A successful SMS response indicates provider acceptance. Check actual arrival on the verified handset. The application invalidates the OTP on submission failure. To revert, select `SMS_PROVIDER=relay` and configure the relay below.

## SMS through an HTTPS relay

**Only the relay option requires an external adapter.** [The OTP controller](Backend/controllers/authController.js) creates the code and calls a custom relay. This repository does not deploy that relay. A native provider messaging endpoint generally has different authentication, payload and response fields.

### Obtain messaging credentials

1. For example, sign up in the [Twilio Console](https://console.twilio.com/). Locate the Account SID, create an API key and save its SID and secret. Provision a messaging-capable sender or messaging service for your destination. Follow [Twilio's SMS setup](https://www.twilio.com/docs/messaging/tutorials/how-to-send-sms-messages).
2. The app currently normalizes recipients to Indian `+91` numbers. Check [India messaging guidelines](https://www.twilio.com/en-us/guidelines/in/sms) for the selected route. Obtain approved sender and content templates, entity identification and DLT registration where required. Verify permitted test recipients and destination settings before testing.
3. Store the provider account, API key, secret and sender **inside the relay's secret store**. Generate a separate bearer token for communication between Express and your relay.

### Implement the relay contract

Deploy a private HTTPS handler reachable by the backend. Set these values in `Backend/.env` and configure the same token at the relay.

```dotenv
SMS_ENDPOINT=https://relay.example.com/otp
SMS_TOKEN=REPLACE_WITH_RELAY_BEARER_TOKEN
```

The backend sends this example request. Values here are illustrative.

```http
POST /otp HTTP/1.1
Authorization: Bearer <relay-token>
Content-Type: application/json

{"to":"+91XXXXXXXXXX","otp":"012345","purpose":"registration"}
```

1. Authenticate the bearer token. Validate the destination, six-digit string including leading zeros, and purpose. Supported purposes are `registration`, `password_reset`, `email_change` and `mobile_change`. Enforce rate limits and avoid logging codes, credentials or full phone numbers.
2. Map the purpose to an approved message template and insert the supplied OTP. Submit through your provider's messaging API using the configured sender. Do not generate a second code. A provider-managed verification product would require a different verification flow.
3. Respond within **10 seconds** with a 2xx status and JSON `{"delivered":true}` for a successful send. Use a failure status or `{"delivered":false}` on failure. Track later delivery receipts separately when provider acceptance is asynchronous. A timeout, malformed response or missing success flag invalidates the code.
4. Restart Express. Request a mobile OTP using a permitted test phone, confirm receipt and finish registration with both codes. Test an invalid token on staging to confirm the failure path. Restore the token afterward.

## Video and chat

Socket.IO uses the application's authenticated session. No separate chat API key is required. Forward the `/socket.io/` path with polling and WebSocket upgrades. The [live client](Frontend/src/live/Connections.jsx) uses Google STUN and optionally one TURN server.

Keep the Verify key restricted. Set `TWILIO_ACCOUNT_SID` and a dedicated pair in `TWILIO_TURN_API_KEY` and `TWILIO_TURN_API_SECRET` in Backend/.env. The local Standard key has broad permissions. Keep it server-side and rotate it separately from Verify. Leaving both dedicated fields empty reuses the primary pair for compatibility. A partial pair fails without falling back. Confirm usage limits and set `ENABLE_TWILIO_TURN=true`. Leave VITE_TURN_URL empty. Restart the backend. Before calling, the web app requests `GET /api/chat/:matchId/ice-servers`. Express checks active membership and requests [temporary Twilio credentials](https://www.twilio.com/docs/stun-turn/api) valid for one hour. Disabled mode returns an empty list and leaves STUN available. An explicit VITE_TURN_URL overrides this for local testing with temporary credentials. Never place provider secrets in Vite.

Sign in as two matched users on separate devices using HTTPS. Allow camera and microphone access. Verify chat, two-way media across Wi-Fi and cellular, hangup, reconnect and blocking. Successful signaling alone does not prove the media path works.

## Implementation plan

Run `npm.cmd --prefix Backend run integrations:check` after editing Backend/.env. This reports missing fields locally. Restart services after changes. Keep test and production accounts separate.

1. **Email and registration** — SMTP settings exist locally. Confirm sender authorization and test delivery to a controlled inbox. Enable one SMS route, then verify registration, wrong and expired codes, resend limits and password recovery. Check provider logs for delivery failures.
2. **Razorpay test mode** — connect the existing web checkout and server verification using [test keys](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/) and the dedicated webhook secret described above. Provide a public HTTPS callback on a test deployment. Verify a successful payment, cancellation, invalid signature, duplicate webhook and refund reconciliation before enabling any live transactions.
3. **Web calls** — enable TURN separately. Test with two matched residents on different networks, check a relay candidate in browser WebRTC diagnostics and confirm an unrelated account receives 403. Set usage alerts before wider access.
4. **Android distribution** — follow [Android setup](Mobile/ANDROID_SETUP.md). Verify the Expo account and link EAS. Confirm the package ID and HTTPS test origin, then smoke-test the internal APK on Wi-Fi and mobile data.
5. **Remaining mobile work** — implement encrypted device session storage and refresh rotation with revocation tests, then authenticated Socket.IO chat with reconnect and deduplication. Add [Expo push and FCM](https://docs.expo.dev/push-notifications/push-notifications-setup/) with per-device registration and logout cleanup. Integrate native Razorpay checkout with existing order verification, then native WebRTC using the same matched-user endpoint. Test these native dependencies in a [development build](https://docs.expo.dev/develop/development-builds/introduction/). Staff workflows stay on the web for now.
6. **Identity review** — retain manual review for outdated childhood photos. Keep private documents behind staff authorization. Treat official Aadhaar verification as a separate integration pending authorized provider access and a reviewed consent and retention process.

## Release checklist

- Use distinct staging and production databases. Back up Oracle, `Backend/uploads` and the file encryption key. Test restoration. Serve only `/uploads/public` directly. Keep `uploads/private_vault` behind authorized API routes.
- Build from Frontend with `npm run build`. Serve `dist` with a fallback to index.html for SPA routes. Proxy `/api`, `/uploads/public` and `/socket.io/` to the backend before that fallback. Use HTTPS and prefer one origin. Session cookies use SameSite=Lax. For a separate same-site API host set `VITE_API_URL` before building and match `FRONTEND_URL` to the UI origin.
- Run backend tests on development Oracle, apply reviewed migrations, run `npm run db:check` and start Express with `npm start`. Verify [both probes](README.md#start-an-existing-installation). Leave seed and bootstrap passwords unset in production.
- Confirm real OTP delivery to controlled contacts, failed delivery, expiration, sign-out, private file authorization, checkout, webhook retries, refunds and cross-network video in staging. Local tests simulate providers.
- Record who owns key rotation and provider alerts. Replace exposed credentials at their source. Rebuild or restart affected services and verify again.

## Troubleshooting

| Symptom                                 | Check first                                                                              |
| --------------------------------------- | ---------------------------------------------------------------------------------------- |
| Health succeeds but readiness fails     | Oracle service, schema credentials, PDB, network access and missing migrations           |
| Browser shows static listings           | VITE_DEMO_MODE, build-time API origin and GET /api/rooms response                        |
| Login succeeds then requests return 401 | Exact localhost hostname, credentials cookies, HTTPS, SameSite policy and token rotation |
| OTP unavailable                         | SMTP app password or relay HTTPS, token, timeout and response format                     |
| Checkout fails or remains pending       | Matching key mode, provider capture status, order ID and signed webhook history          |
| Webhook returns 400                     | Correct mode-specific webhook secret, original body and both provider headers            |
| Calls ring but media fails              | Device permissions, HTTPS, TURN expiration and network restrictions                      |
| Encrypted document cannot open          | Original file key, persistent private volume and authorized user session                 |
