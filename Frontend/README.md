# Cozykin Stays frontend

[Project setup](../README.md) · [Backend](../Backend/README.md) · [Integration credentials](../INTEGRATIONS.md)

Run commands in `Frontend`. Use `npm.cmd` in Windows PowerShell if execution policy blocks npm.ps1. Start the API separately for live data.

| Command                                       | Use                                                                                                          |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm ci`                                      | Install the versions in package-lock.json on a fresh checkout. Replaces local node_modules.                  |
| `npm run dev`                                 | Start Vite with hot reload. Default origin is http://localhost:5173.                                         |
| `npm run dev -- --strictPort`                 | Fail if 5173 is occupied to keep the backend origin consistent.                                              |
| `npm run build`                               | Produce deployable static files in dist. Vite reads build-time environment variables.                        |
| `npm run preview -- --port 5173 --strictPort` | After building, stop the dev UI and serve dist locally on the same allowed origin. Keep the backend running. |

Run `node --test tests/ageEligibility.test.js` in Frontend to verify the 18–40 birthday cutoffs. Build and verify the [browser workflows](../README.md#explore-the-workflows). For local preview set the API URL before building, since an omitted production URL sends requests to the page origin.

## Environment

Start with [.env.example](.env.example). Restart Vite after editing `.env`. Rebuild before deploying changed values. Every `VITE_*` value is visible in the browser, as explained in the [Vite environment guide](https://vite.dev/guide/env-and-mode).

| Key                                                           | Meaning                                                                                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `VITE_API_URL`                                                | Express origin without /api. Defaults to localhost port 5000 in development and the current page origin in a production build. |
| `VITE_DEMO_MODE`                                              | Keep false for Oracle. True selects legacy local simulations. Demo records never sync to Oracle.                               |
| `VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL` | Optional short-lived [TURN test settings](../INTEGRATIONS.md#video-and-chat). Leave blank for STUN-only calls.                 |

## Where to make changes

| File under src                                    | Responsibility                                                |
| ------------------------------------------------- | ------------------------------------------------------------- |
| App.jsx and pages/                                | Public pages, navigation, registration and protected routes   |
| services/apiClient.js and context/AuthContext.jsx | API origin, cookies, authenticated user and sign-in           |
| live/Dashboard.jsx                                | Role-based tabs, notifications and administration             |
| live/Rooms.jsx                                    | Listings, room editing, images and amenities                  |
| live/Account.jsx                                  | Profile, privacy, document verification and preferences       |
| live/Stays.jsx                                    | Bookings, payments, refunds, check-in, leave and replacements |
| live/Connections.jsx                              | Matches, chat and browser media                               |
| live/shared.jsx and live/live.css                 | Shared form actions, resource loading and styling             |

Use the [route inventory](../Backend/.agents/skills/cozykin-stays-api/references/routes.md) when adding API calls. Verify permissions on the server. Refresh the affected list after a successful write and show API errors without substituting demo data. Use the browser Network panel to check the URL, status and cookies. Redact authorization data before sharing traces.
