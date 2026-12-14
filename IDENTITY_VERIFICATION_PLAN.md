# Cozykin Stays | Older ID photo and identity review

**Review build and remaining roadmap** · [Project guide](README.md) · [React Native plan](MOBILE_IMPLEMENTATION_PLAN.md)

## Implemented for the college review

[Presentation mode](COLLEGE_REVIEW.md) uses an append-only verification_events table in migration 006. The latest event supplies the review stage and revision. Each resubmission gets a fresh reference. Staff request information, approve or reject with resident-visible notes. Private assistance requires contact consent. Document uploads require consent and a current alternative ID. Direct Aadhaar selection is disabled. This is manual review. Formal scheduling, private case notes, second-review enforcement, expiry jobs, approved Aadhaar mechanisms and case-linked appeals remain future work. The baseline and proposed design below describe the original gap and target architecture.

## Decision for the childhood-photo case

Keep the applicant's registration, OTP progress and account intact. Treat the visual difference as inconclusive. Offer an accepted current photo ID or assisted review. Do not automatically reject, suspend, declare fraud, lower a similarity threshold or assume that a document signature proves the applicant is the holder.

**Example** — A 24-year-old has a childhood Aadhaar photo. After verifying email and mobile they select **My ID photo is old**. They can use a current driving licence instead. If they have no recent ID, they can request a private appointment. A reviewer checks the current evidence and records a decision. Approval unlocks resident actions on both web and mobile. A new registration is never needed.

## Today and the change required

| Existing behavior                                                                                                                                                                            | Required change                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Registration and OTP](Backend/controllers/authController.js) create a pending account. Both contact checks allow activation.                                                                | Keep contact ownership, age eligibility and identity as separate checks. Resume incomplete onboarding after sign-in or interruption.                                                                                                                    |
| [Live verification](Frontend/src/live/Account.jsx) asks for a reference, ID front, optional back and selfie. [App routing](Frontend/src/App.jsx) redirects demo face pages to manual review. | Add a choice before upload and contextual help. A selfie file alone establishes no liveness result. Keep demo scoring out of live decisions.                                                                                                            |
| [Controller](Backend/controllers/verificationController.js) merges a verification row, attaches files and accepts reviewer-provided biometric flags.                                         | Stop treating unchecked flags as failures. Use versioned evidence and named decision methods. Only trusted provider results can populate biometric outcomes.                                                                                            |
| [Admin queue](Frontend/src/live/Dashboard.jsx) allows a decision and notes. The resident can see review notes.                                                                               | Separate private case notes from public instructions. Require reason codes and an evidence trail. Prevent stale decisions.                                                                                                                              |
| [Role checks](Backend/middleware/roleMiddleware.js) protect verified workflows.                                                                                                              | Enforce eligibility server-side for resident-only operations. Audit routes individually, including chat, matching, bookings, payments and replacements. Preserve support, existing stay records and refund access through appropriate ownership checks. |

## 1. Registration and return visits

1. Enter account details and DOB. Preserve the 18–40 inclusive rule. Accept the 18th birthday and reject the 41st. Never infer age from appearance. Where a document shows only a year, request appropriate supporting evidence if needed to resolve eligibility. Never invent a birthday.
2. Register and verify email and mobile through the existing `/api/auth` endpoints. Keep registration completion separate from identity approval. Contact OTPs prove control of the contact channels. They do not authenticate Aadhaar.
3. After activation, sign in using the existing login flow. Fetch `GET /api/users/me` and `GET /api/verification/status`. Route unverified residents to onboarding with **Verify now**, **Get help** and **Continue browsing**. Explain which actions require verification. Do not collect ID documents through an unauthenticated registration form.
4. Offer Passport, Driving Licence or Voter ID as alternatives under the existing document policy. Ask **Does your ID show an older photo?** before camera capture. Make age-related review available later too. For Aadhaar follow the release gate below. Show purpose, evidence needed, access, retention, alternatives and withdrawal/help details before consent.
5. Allow a quality retry for blur, cropping or glare. For a clear childhood photo offer another method immediately. Repeating the same selfie is unlikely to resolve an age gap. Provide an accessible assisted option for camera denial, disability, no compatible device or lack of a current ID.
6. On submission show a case reference and next action. On foreground, session restore, push open or status change refetch the case. Keep draft progress on the server without saving raw documents, passwords or OTPs in browser storage. For an abandoned OTP flow add a rate-limited resume challenge tied to verified account control, with generic responses that avoid revealing registration status.

**Suggested user copy**

> Your ID photo may have been taken several years ago. We need another way to confirm your identity. You can use a newer photo ID or request a private review. Your account is saved.

## 2. Evidence and review decisions

| Situation                                                                 | Reviewer or system action                                                                                                                                                | Resident result                                           |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Applicant reports an old photo, or reviewer cannot confidently compare it | Record `PHOTO_OUTDATED`. Offer a current accepted document or assisted review.                                                                                           | No fraud label or retry penalty                           |
| Poor capture                                                              | Record `IMAGE_UNCLEAR` and identify the specific page or selfie needed.                                                                                                  | Replace only that item                                    |
| Current alternative ID supplied                                           | Confirm document authenticity by the approved method, compare name and DOB, and establish the link to the presenter. Record limitations and method.                      | Approve if policy is satisfied                            |
| No newer ID                                                               | Offer an accessible in-person review or an approved private attended session. Inspect originals and independent permitted corroboration. Do not record calls by default. | Escalate if evidence remains insufficient                 |
| Name or DOB discrepancy                                                   | Request a correction or approved supporting evidence. Distinguish transliteration and name changes from material inconsistencies.                                        | Explain the next step without disclosing third-party data |
| Suspected duplication or tampering                                        | Privately escalate to a second authorized reviewer. Separate an identity hold from account suspension.                                                                   | Neutral review notice and appeal path                     |
| Clear evidence still insufficient                                         | Require a documented second review before adverse action in an old-photo case.                                                                                           | Specific understandable reason, resubmission or appeal    |

A matching name, mobile OTP, college card, age estimate or valid QR signature alone is insufficient. Do not alter the ID image, generate an aged face or store face embeddings for this feature. Keep automated face matching out of the first release. If introduced later, evaluate false rejections across age gaps, obtain the required approvals and retain human recourse. Distinguish `not_run`, `unavailable`, `inconclusive` and measured outcomes.

## 3. Aadhaar release gate

The current generic upload path accepts Aadhaar and derives a reference hash. Do not assume that encrypting a scan, masking the UI or hashing a number establishes permission to collect it.

- Before enabling a new Aadhaar flow, have the privacy and compliance owner confirm the permitted use, required registration for the selected mode, consent, alternatives, vendor terms, permissible fields, retention and deletion. Review [Aadhaar Act, particularly section 8A](https://uidai.gov.in/en/aadhaar-act), [UIDAI regulations](https://www.uidai.gov.in/en/about-uidai/legal-framework/regulations.html) and [the December 2025 amendment](https://uidai.gov.in/images/Gazette_dated_9_dec_2025.pdf).
- Until that review is complete, disable generic Aadhaar uploads on **both** clients and the API. Offer other documents and assisted review. Inventory existing Aadhaar material separately, restrict access and plan lawful remediation without silently deleting active evidence.
- If authorized, use the approved verification mechanism with purpose-specific consent and data minimization. A signed QR can establish the integrity of the signed data. The photo may still be old. See [UIDAI's offline verification handbook](https://www.uidai.gov.in/images/OVSE_Playbook.pdf). Do not use an ordinary scanner or store a raw QR payload, Aadhaar number, biometric template or reusable number hash as a shortcut.
- Offer an optional link to [UIDAI appointment services](https://uidai.gov.in/en/my-aadhaar/get-aadhaar.html) for people who want a photo update. [UIDAI lists photograph changes as biometric updates](https://uidai.gov.in/images/Amended_Citizen_Charter_July_2023.pdf#page=22). Do not make an update the sole route to accommodation.

## 4. State, schema and API changes

Keep existing Oracle status constraints compatible. Use `users.verification_status` as the access decision and a separate case stage for workflow. Only an authorized final approval sets Verified. An old-photo reason never changes account_status.

| Case stage                                      | Existing verification status | Next action                                                     |
| ----------------------------------------------- | ---------------------------- | --------------------------------------------------------------- |
| No submission                                   | Pending                      | Choose method                                                   |
| Submitted, assigned, assisted review, escalated | Under Review                 | Wait, schedule or review                                        |
| Information requested                           | Under Review                 | Upload only requested evidence or request assistance            |
| Approved                                        | Verified                     | Unlock authorized functions                                     |
| Declined                                        | Rejected                     | Appeal or approved resubmission                                 |
| Appeal open                                     | Rejected                     | Independent reviewer reassesses. Grant access only on approval. |

**Proposed migration 006** — Add `verification_cases` with UUID, user, stage, reason, selected method, version, assigned reviewer and timestamps. Keep one open case per resident using an Oracle function-based unique index. Add `verification_events` for actor, previous/next stage, public message code, restricted note, method and timestamp. Link evidence to case and revision in `user_documents`. Add superseded and purge dates. Link existing appeals to the case. Store consent version and timestamp separately. Preserve prior decisions. Backfill without reclassifying historical zero flags as failed checks. Add the migration to the runner and schema check. Update the development cleanup allowlist in child-first order.

**Proposed contracts** — Paths include `/api`. Keep existing clients working during rollout.

| Endpoint                                       | Behavior                                                                                                                                                                |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/verification/submit`                | Extend multipart submission with method, old-photo reason, consent version and idempotency key. Validate files by method. Reject prohibited evidence before writing it. |
| `POST /api/verification/assistance`            | Open or reuse a case without requiring an upload. Record preferred channel and availability. Return the case ID and next step.                                          |
| `GET /api/verification/status`                 | Return stage, version, public reason, requested evidence, allowed actions and latest public update. Never return internal notes.                                        |
| `POST /api/verification/cases/:id/evidence`    | Check owner, version, stage and requested evidence types. Create a new revision and return to review.                                                                   |
| `GET /api/verification/admin/queue`            | Add filters for stage, reason, assignee and waiting time. Limit evidence access to authorized reviewers.                                                                |
| `PATCH /api/verification/admin/:userId/review` | Accept case ID, expected version, decision, method, reason and separate messages. Reject stale decisions with 409.                                                      |
| `POST /api/users/me/appeals`                   | Reuse the appeal workflow with a case ID, one open appeal and a different reviewer. Resolve the identity decision with the appeal outcome.                              |

Lock the case and user in a consistent order. Validate the transition, update the case and both existing status fields, and append the event in one transaction. Use a transactional notification outbox for retries. An upload failure must clean up new temporary files without removing the last good revision. Restrict old revisions, audit views and downloads, and run a monitored retention job covering expired files, metadata and backups. Keep sensitive details out of logs, push notifications, analytics and email.

## 5. Delivery and acceptance

1. **Policy and containment** — Approve evidence types, reviewers, escalation ownership, review target and retention. Gate the existing Aadhaar path. Ship clear alternate-document instructions.
2. **Backend** — Implement migration, transition service, upload validation, access checks and notifications. Verify old and new clients against an isolated Oracle schema.
3. **Web** — Add onboarding, status and action cards, assisted scheduling, reason-specific requests and queue filters. Show the last public decision and who acts next.
4. **Mobile** — Reuse the same API and reason codes. Follow [mobile phases](MOBILE_IMPLEMENTATION_PLAN.md#delivery-order). Keep privileged document review on the web initially.
5. **Pilot** — Use synthetic evidence. Track resolution time, repeat uploads, escalations and overturned decisions by method without collecting photo analytics. Pause new submissions through feature flags if necessary while keeping existing cases available to reviewers.

**Release tests** — Old photo plus current licence succeeds without duplicate registration. No alternative ID opens assistance. Camera denial preserves progress. A stale reviewer cannot override new evidence. Duplicate uploads create one revision. Unverified residents cannot book directly through the API. An unrelated resident or unauthorized admin cannot fetch files. An appeal cannot be decided by the original reviewer. Approval refreshes both clients. Decline does not leak notes. Expired evidence disappears according to the approved retention policy.
