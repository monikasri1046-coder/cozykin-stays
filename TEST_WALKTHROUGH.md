# Cozykin Stays | End-to-end test sheet

Run this on a development database. Use fictional evidence, a disposable listing and Razorpay test mode. Record the case and booking references privately. Never record passwords, OTPs or document numbers in test notes.

## Start and choose a scenario

From the project root, run these commands in separate PowerShell terminals. Keep them open. The last command is optional and requires a connected Android phone with Expo Go and USB debugging.

1. `npm.cmd --prefix Backend start`
2. `npm.cmd --prefix Frontend run dev`
3. `npm.cmd run phone:usb`

Open http://localhost:5000/api/ready and check that ready is true. Use the Vite URL printed in the second terminal. Use one browser profile for the manager and another for the student. Separate tabs share cookies. On narrow screens scroll the dashboard tabs horizontally.

- For registration use a unique accessible email and an eligible unused phone number. Trial SMS recipients must be approved by Twilio.
- To start at identity review use applicant@example.test if still Pending. Sample .test addresses cannot receive email codes.
- For approved workflows use resident@example.test or student@example.test. Check Bookings before starting. The sample resident may have an existing request.
- For manager actions use manager@example.test on the web. Use the original seed password. The manager cannot test superadmin-only actions.

## Main path

| Done | Actor and operation | Expected result |
| --- | --- | --- |
| [ ] | Guest opens Register, completes required details and consents, aged 18 to 40 | OTP screen opens. Duplicate contacts are refused. |
| [ ] | Student requests email and mobile codes, enters each in its own field and selects Continue | Both show Verified and live web returns to Login. |
| [ ] | Student signs in, opens Verification and tries booking before approval | Identity is pending. Booking is blocked. |
| [ ] | Student chooses Voter ID, enters a synthetic reference, attaches a sample front image, optional back and test selfie, consents and submits | Under Review and a case reference. |
| [ ] | Alternative on another pending account: choose Private review, consent to contact and request assistance | Manager sees an Assisted case. No upload is expected. |
| [ ] | Manager opens Verification, Refresh queue and Review case. Choose Information requested, explain the next step and Save review | Waiting for resident. Student sees the message after Refresh status. |
| [ ] | Student resubmits. Manager refreshes and checks evidence privately. Simulate the inspection only on fictional fixtures | Manager can confirm checked evidence and save Verified. Student sees Verified after refreshing. |
| [ ] | Manager creates an available test room with zero deposit. Student opens Rooms and checks its price | Listing appears for the student. Edit it and verify persistence. |
| [ ] | Student chooses today in India, one month and accepts rules. Click Request booking | Pending appears in both Bookings views. A second active booking is blocked. |
| [ ] | Manager approves the pending booking | Zero deposit becomes Confirmed. A positive deposit becomes Payment Pending. |
| [ ] | For a positive deposit use web Bookings, Pay deposit and test checkout | After successful verification one payment is recorded and the booking is Confirmed. Cancelling checkout must leave it unpaid. |
| [ ] | On or after joining day student opens Bookings, accepts the agreement and selects Check in | My stay shows an active membership. Duplicate check-in fails. |
| [ ] | Student submits a complaint. Manager updates it under Complaints | Updated status persists in the student view. Check Notifications and mark a message read. |
| [ ] | Student opens My stay, enters leaving date and reason, optionally attaches final photos and selects Request checkout | Manager sees the request under Checkouts. |
| [ ] | Manager enters actual departure date, zero test charges and inspection remarks, selects Completed and clicks Review checkout | Membership ends, booking becomes Completed and availability updates. |
| [ ] | Student opens completed booking and submits written feedback and four ratings from 1 to 5. Manager reviews under Reviews | Review is recorded once. Check publication after approval. |

## Separate tests

- Use the seeded pair in Messages to send a conversation both ways. Reload to confirm stored history. Use two other eligible unmatched students for a new request, acceptance and Matches. Check Preferences before discovery.
- Before checkout, use a separate active stay to test Give notice, manager review under Notices, information requests and withdrawal. Test emergency requests under Emergencies and replacement invitations under Replacements separately.
- Use an eligible sandbox payment under Payments to request a refund. Check the superadmin Refunds queue, payment events and audit history. Approval and gateway settlement are separate checks.
- Test contact form delivery in Inbox, appeals from Privacy, session revocation under Security, profile edits, password recovery with a controlled inbox and logout. Avoid suspending shared accounts.
- Re-run with an invalid OTP, future check-in, unavailable room and a rejected fictional case. Check that the UI explains the refusal and no unauthorized state change occurs.

## Check the result

In DBeaver connect to the same Oracle service as Backend/.env. Use the COZYKIN schema for local XE. Substitute the test email below. Refresh query results after each change.

```sql
SELECT u.verification_status, u.email_verified, u.mobile_verified,
       b.id AS booking_id, b.status AS booking_status
FROM users u LEFT JOIN bookings b ON b.user_id = u.id
WHERE u.normalized_email = 'applicant@example.test'
ORDER BY b.created_at DESC;
```

From the root run `npm.cmd --prefix Backend run db:check`, `npm.cmd --prefix Backend test`, `npm.cmd --prefix Frontend run build` and `npm.cmd --prefix Mobile run typecheck`. Use a disposable test schema for test:oracle and test:concurrency. These checks complement the manual steps. Reseeding preserves existing decisions. Do not clear shared data to repeat a test.
