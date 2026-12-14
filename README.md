# Cozykin Stays

[Local startup and code review](LOCAL_AUDIT.md)

[Android phone setup](Mobile/ANDROID_SETUP.md) · [Integration rollout](INTEGRATIONS.md#implementation-plan)

## Formatting

From the root, run `npm.cmd ci` once to install the pinned Prettier tool. Each application has separate dependencies. Run `npm.cmd run format` to rewrite supported sources and `npm.cmd run format:check` to verify. See [.prettierignore](.prettierignore) for exclusions. Oracle scripts, shell launchers and environment files stay in their original format.

## Project overview

**College review** — [Start here](COLLEGE_REVIEW.md) for the local launcher and resident-to-manager walkthrough. [Mobile setup](Mobile/README.md) covers Expo and TypeScript.

Cozykin Stays manages student accommodation, roommate matching and stays. Residents can register from their 18th birthday through the day before their 41st birthday. React displays listings and dashboards. Express checks permissions and writes to Oracle. Socket.IO carries notifications and call signaling. Browser-to-browser media uses WebRTC.

| Start here                                                                     | What it covers                                                                        |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| [Frontend guide](Frontend/README.md)                                           | UI modules, live and demo modes, build and preview                                    |
| [Backend guide](Backend/README.md)                                             | Oracle setup, every npm script, migrations, seeds and cleanup                         |
| [Integration guide](INTEGRATIONS.md)                                           | Getting credentials, payments, email, SMS, video, deployment and troubleshooting      |
| [API inventory](Backend/.agents/skills/cozykin-stays-api/references/routes.md) | HTTP methods, paths and handlers                                                      |
| [Implementation plan](API_INTEGRATION_PLAN.md)                                 | Workflow coverage, validation and remaining release work                              |
| [Identity review plan](IDENTITY_VERIFICATION_PLAN.md)                          | Older Aadhaar photos, registration, alternative evidence, assisted review and appeals |
| [React Native plan](MOBILE_IMPLEMENTATION_PLAN.md)                             | Proposed mobile folder structure, setup, API changes, testing and rollout             |

## Start an existing installation

Use PowerShell at the repository root. The commands assume both apps already have dependencies and local environment files, and the Oracle listener and database are running. For a new checkout, follow [first installation](#first-installation) first.

**Terminal 1** — check Oracle and start the API.

```powershell
npm.cmd --prefix Backend run db:check
npm.cmd --prefix Backend run dev
```

**Terminal 2** — start the UI.

```powershell
npm.cmd --prefix Frontend run dev -- --strictPort
```

Open [Cozykin Stays](http://localhost:5173). Use Ctrl+C in each terminal to stop. If a port is occupied, check whether the app is already running before starting another instance.

| Check                                                 | Expected result                                      |
| ----------------------------------------------------- | ---------------------------------------------------- |
| [API health](http://localhost:5000/api/health)        | Express responds with success                        |
| [Database readiness](http://localhost:5000/api/ready) | `ready: true` after querying the rooms table         |
| [Public rooms](http://localhost:5000/api/rooms)       | Live listings or an empty result on a fresh database |

## First installation

1. Install [Node.js with npm](https://nodejs.org/en/download) and Git. Use a supported Node release such as Node 24 LTS. This workspace was checked with Node 26 and npm 11. Oracle is the only database used here.
2. From the project root install both locked dependency sets. These guarded copies preserve existing configuration.

```powershell
node --version
npm.cmd --version
npm.cmd --prefix Backend ci
npm.cmd --prefix Frontend ci
if (!(Test-Path Backend/.env)) { Copy-Item Backend/.env.example Backend/.env }
if (!(Test-Path Frontend/.env)) { Copy-Item Frontend/.env.example Frontend/.env }
```

3. [Provision the Oracle schema](Backend/README.md#oracle-setup) and enter its credentials in `Backend/.env`. [Generate independent application secrets](INTEGRATIONS.md#application-secrets). Clear unused provider placeholders. Configure `SUPER_ADMIN_*` **before migrating** if you need a first superadmin.
4. Check `Frontend/.env` uses `VITE_API_URL=http://localhost:5000` and `VITE_DEMO_MODE=false`. Set `FRONTEND_URL=http://localhost:5173` in `Backend/.env`.
5. For a new schema run `npm.cmd --prefix Backend run migrate` once. For an existing installation check the [migration list](Backend/README.md#command-reference) before applying changes.
6. Optionally set `SEED_PASSWORD` and use the development seed commands below. Follow [start an existing installation](#start-an-existing-installation).

## Explore the workflows

You can browse rooms and try zero-deposit bookings with development fixtures before configuring external providers. Registration needs both OTP channels. Positive deposits require Razorpay. The seed script never runs during server startup.

```powershell
npm.cmd --prefix Backend run seed:check
npm.cmd --prefix Backend run seed
```

A blank `SEED_PASSWORD` creates only rooms and amenities. For linked accounts use a unique local password of at least 12 characters and at most 72 UTF-8 bytes. Sign in with the value used **when the account was created**. Changing the environment variable later leaves existing credentials unchanged.

| User                    | Try this                                                                         |
| ----------------------- | -------------------------------------------------------------------------------- |
| Visitor                 | Filter by city and rent, inspect availability and submit an enquiry              |
| `manager@example.test`  | Manage rooms and amenities, review booking requests and resolve complaints       |
| `resident@example.test` | Inspect the pending booking, update preferences and open the sample conversation |
| `student@example.test`  | Reply from a separate browser profile and check the match and complaint          |
| Configured superadmin   | Manage administrators, inspect audit logs, review refunds and payment events     |

For a CRUD check, create a uniquely named room as manager. Refresh the public listing in another browser profile, edit the rent, verify the new amount, then remove that unused test listing. For the booking flow, approve the sample zero-deposit request and verify the resident sees the confirmation and availability changes. The positive-deposit flow requires provider confirmation. Test sign-out and private document access in separate browser sessions.

## Repository conventions

There is one Git repository at the project root and a `.gitignore` in Frontend, Backend and Mobile plus the root. Keep local environment files, uploads, dependencies and generated output outside Git. Run `git status --short` from the root. Review [frontend conventions](Frontend/.agents/skills/cozykin-stays-architecture/SKILL.md) and [backend conventions](Backend/.agents/skills/cozykin-stays-api/SKILL.md) when extending modules.

**Release status** — Provider sandbox transactions, actual OTP delivery and two-device media still need staging verification. The [release checklist](INTEGRATIONS.md#release-checklist) covers those checks.

## Engineering handbook

[Open the project handbook](docs/Cozykin-Stays-Handbook.pdf) for architecture, workflows, local setup, integrations, Oracle definitions, HTTP routes and source file responsibilities. To regenerate it from the repository root, install ReportLab in a Python environment and run `python docs/handbook.py`. Review the narrative sections manually when business rules change.
