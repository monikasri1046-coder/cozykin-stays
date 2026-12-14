# Cozykin Stays | Five-minute college review

## Start on this laptop

The development database already has migration 006 and the review applicant. If the three links work, use the running instance. Otherwise start local Oracle, double-click **Start-Review.cmd** in the project root and leave the terminal open. Alternatively run the following from the project root.

```powershell
npm.cmd --prefix Backend run review
```

| Open in separate windows                     | Purpose                                                                           |
| -------------------------------------------- | --------------------------------------------------------------------------------- |
| [Mobile preview](http://localhost:8081)      | Expo React Native app rendered for web. Narrow the window to phone width.         |
| [Web login](http://localhost:5173/login)     | Manager review. Use a separate browser profile if you already have a web session. |
| [Readiness](http://localhost:5000/api/ready) | Oracle connectivity. Expect ready to be true.                                     |

Use **applicant@example.test** on mobile and **manager@example.test** on web with the development password used by the seed script. Keep the password, .env file and real documents off the projector. `resident@example.test` is already verified and can demonstrate a booking independently. The sample .test addresses cannot receive OTPs.

## Suggested walkthrough

1. **0:00 — Problem.** A resident is now 24, but their Aadhaar shows a childhood photo. Explain that visual change is inconclusive. Show the registration help at [Register](http://localhost:5173/register). Age eligibility is 18 through 40. Email and mobile OTPs establish contact control. Start the live demonstration with the pre-created applicant to avoid depending on external delivery.
2. **0:45 — Resident.** On mobile, search for Pune, then open Account and sign in as the applicant. Show Pending status, Current ID and the outdated-photo option. Switch to Private review, consent to contact and choose Request assisted review. Show the case reference. This writes a real development record. No camera or Aadhaar number is required.
3. **1:45 — Manager.** On web sign in as manager, choose Verification, then Refresh queue and Review case for Review Applicant. Select Information requested and enter a public message such as “Please arrange an in-person check or provide a current driving licence.” Save. No sensitive identifiers in the notes.
4. **2:45 — Resident.** On mobile choose Refresh status. Show the message and explain that the same account continues. Request an assisted check again. For a classroom exercise only, describe a simulated in-person inspection of synthetic evidence. Do not use a real identity document.
5. **3:30 — Manager.** Refresh the queue and open the new case. After the simulated check, select Verified, enter “Classroom demonstration using synthetic evidence”, tick the evidence confirmation and save. Do this only for the fictional applicant. A real case requires genuine review by an authorized person.
6. **4:15 — Result.** On mobile refresh status. Show Verified and use Explore → Garden View → Request a stay. Enter a future date in YYYY-MM-DD format and a positive whole number of months. Submitting creates a real pending development booking. Use Bookings to view or cancel a pending request. On web use Bookings to review it.
7. **5:00 — Architecture.** Both clients use Express and the same Oracle schema. Show [the event migration](Backend/migrations/006_verification_events.sql). Explain how version checks prevent two reviewers from silently overwriting each other.

**Rehearsal tip** — Stop before final approval if you want to demonstrate the entire flow tomorrow. Information requested lets the same person resubmit. Approval persists across restarts. Re-running the seeder preserves decisions. Never clear the database for a rehearsal. If already approved, show the status, another booking and the recorded automated test results.

## Show the other mobile screens

1. Sign out of the applicant account. Sign in as **resident@example.test** in the [mobile preview](http://localhost:8081). Use the same development seed password. Choose **Dashboard** in the top bar or **Account → Your dashboard**.
2. Show **Messages** for the conversation with Sample Student, **Preferences** for saved roommate criteria, and **Notifications** for the inbox. The seeded residents are matched, so their conversation is under Messages. Roommates lists only new candidates.
3. Show **Bookings** for the pending sample request. Open **Explore → Room details & reviews**. Open **Dashboard → My stay** to explain the check-in requirement. Use the verified workflow only with synthetic data.
4. Payments and refund history reflect real records. No payments or completed stays are required for the review. Leave empty sections empty rather than creating artificial charges. Native checkout, push and video calling are still outside the mobile demo.

## Recovery

- Use the exact localhost URLs. Stop duplicate Vite, Metro or API processes with Ctrl+C in their own terminals if the launcher reports a busy port. The launcher uses local builds and binds to localhost. It does not start an emulator.
- If Oracle is down, start the database and listener services and run `npm.cmd --prefix Backend run db:check`. Existing data survives a server restart.
- If the mobile page reloads or the access token expires, sign in again. The case is on the server. If the manager sees stale data, refresh the queue before submitting.
- After source changes, stop the launcher and run `npm.cmd --prefix Backend run review:build` once. The launcher can reuse dist folders without Metro. On a fresh checkout install dependencies in all three apps with npm ci, configure .env and run migrations before seeding. See [setup](README.md).
- To prepare the sample applicant on another development installation, run `npm.cmd --prefix Backend run seed:review -- --dry-run` and then `npm.cmd --prefix Backend run seed:review`. Use the same SEED_PASSWORD for both. These scripts never run on startup.

## What to claim

Demonstrated features cover live Oracle data, an older-photo exception, manual evidence review, alternative encrypted uploads, case history and booking requests. This is a React Native web preview. Android and iOS JavaScript bundles were generated. A signed APK, physical-device validation, live SMS and email tests, UIDAI authentication, automated biometric matching, mobile checkout, push and native calling are outside this demonstration. Use the existing web dashboard for payments and staff functions.
