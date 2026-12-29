# Deploy to Render, Oracle Cloud and Android

> **Laptop demo (current setup):** Oracle Cloud had no capacity, so the database, API and website run on the laptop and are published at https://typological-fustily-gwyneth.ngrok-free.dev. Open Docker Desktop and run `Laptop-2-Start-Demo.cmd`. The Razorpay webhook and the APK use this address.

One Render service serves the website and the API at one address. Login cookies would not work between two separate `onrender.com` addresses.

Private files already created in `Backend/` (git-ignored, never commit or share them):

| File | Use |
| --- | --- |
| `.env.oracle.sql` | Creates the database user |
| `.env.render` | Paste into Render |
| `.env.setup` | Super admin and demo passwords, used only from the laptop |

## 1. Push the code

```powershell
cd D:\personal_projects\cozykin-stays
git add Backend/demoServer.js Backend/config/environment.js Backend/services/emailService.js Backend/tests/email.test.js Backend/.env.example Setup-Cloud-Database.cmd docs/COLLEGE_DEPLOYMENT.md docs/RENDER_DEPLOYMENT.md
git commit -m "feat: Render deployment with HTTPS email"
git push origin feature/demo1
```

## 2. Oracle database

1. In https://cloud.oracle.com create an **Autonomous Database**: workload Transaction Processing, **Always Free** on, and your own ADMIN password.
2. Network access: **Secure access from allowed IPs and VCNs only**. Add your current IP address. Clear **Require mutual TLS (mTLS)**.
3. Open Database Actions > SQL, paste `Backend/.env.oracle.sql` and choose Run Script.
4. Open Database connection, set TLS authentication to **TLS**, and copy the `_low` connection string. In `Backend/.env.render` replace `PASTE_ORACLE_TLS_CONNECTION_STRING` with it, on one line.
5. Double-click `Setup-Cloud-Database.cmd`. It creates the tables, super admin and demo data.

## 3. Email key

Render's free plan blocks Gmail SMTP. Create a free https://www.brevo.com account, verify the sender address used in `EMAIL_FROM`, create an **API key** (not an SMTP key) and replace `PASTE_BREVO_API_KEY` in `.env.render`. If sending later returns 401, check the key and Brevo's authorised IP setting.

## 4. Render

New > Web Service > the `cozykin-stays` repository.

| Setting | Value |
| --- | --- |
| Branch | `feature/demo1` |
| Region | Singapore |
| Root directory | leave empty |
| Build command | `npm --prefix Backend ci && npm --prefix Frontend ci --include=dev && npm --prefix Frontend run build` |
| Start command | `cd Backend && node demoServer.js` |
| Instance type | Free |
| Health check path | `/api/health` |

1. Replace both `PASTE_RENDER_URL` entries in `.env.render` with the expected host, such as `cozykin-stays.onrender.com`. Then choose **Add from .env** and paste the whole file.
2. Create the service. The first deploy fails until Oracle allows Render. Open **Connect > Outbound**, and add every listed range to the Oracle access control list as CIDR blocks.
3. If Render assigned a different host, correct `FRONTEND_URL` and `VITE_API_URL`.
4. Choose Manual Deploy > Deploy latest commit. `https://HOST/api/ready` must show `"ready":true`.

## 5. Razorpay and Twilio

- Razorpay, Test Mode > Webhooks: URL `https://HOST/api/payments/webhook`, secret equal to `PAYMENT_WEBHOOK_SECRET`, events `payment.captured`, `payment.failed`, `refund.created`, `refund.processed`, `refund.failed`.
- A Twilio trial sends only to numbers added under Verified Caller IDs. Add every phone used in the demo.

## 6. Android APK

Double-click `Build-Android-APK.cmd` and sign in with your own Expo account. Accept the offer to generate an Android keystore on the first build. Open the finished build link on the phone to install.

The backend address is set in `Mobile/eas.json`. If it changes, edit it there and rebuild.

## 7. Demo day

- Open the site a few minutes early. The free service sleeps after 15 minutes without traffic and takes about a minute to wake.
- Uploaded photos and ID documents are lost whenever the service sleeps or restarts. Show an upload and its review in one sitting.
- The APK cannot take payments. Pay the deposit on the website.
- Payment demo: `student@example.test` requests Maple Studio, `manager@example.test` approves it, the student pays with a Razorpay test method. Passwords are in `.env.setup`.
- Refund requests and approvals work. Sending refunds to Razorpay is disabled in production.
