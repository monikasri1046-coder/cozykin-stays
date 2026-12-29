You are setting up an existing project, Cozykin Stays, on this Windows laptop so it can be demonstrated live. Work in the project folder that is open. Docker, ngrok and possibly Node.js are not installed yet.

## Goal

The website, API and Oracle database run on this laptop and are reachable at https://typological-fustily-gwyneth.ngrok-free.dev. The Android APK and the Razorpay webhook already use that address, so it must not change.

## Rules

- Never print, log, commit or upload values from any `.env*` file. Check only that a file or variable name exists.
- Never ask me to paste passwords or tokens into this chat. Tell me when to type them into a terminal window myself.
- Do not regenerate secrets, rename env files, change application code, push to Git, or delete Docker volumes unless I agree first.
- Ask before anything that needs administrator rights or a restart. Before a restart, tell me exactly how to continue.
- If a step fails, show the error, explain the cause, fix it and re-run that step before moving on.

## Step 1: Understand the project

Read these first, then give me a summary of at most 15 lines covering the parts, how they connect, and anything that looks wrong:

- `README.md`, `Backend/README.md`, `INTEGRATIONS.md`, `docs/RENDER_DEPLOYMENT.md`
- `Backend/demoServer.js`, `Backend/app.js`, `Backend/config/`, `Backend/migrations/runMigrations.js`, `Backend/scripts/seed.js`
- `Laptop-0-Save-Ngrok-Token.cmd`, `Laptop-1-Setup-Database.cmd`, `Laptop-2-Start-Demo.cmd`, `scripts-laptop-api.cmd`
- `Mobile/eas.json`, `Mobile/src/api/client.ts`

Known facts:

- Frontend: React and Vite. Backend: Express and Socket.IO. Mobile: Expo. Database: Oracle Database Free in Docker.
- `Backend/demoServer.js` serves the built website and the API together on port 5080.
- The database container is `cozykin-demo-oracle`, on 127.0.0.1:1522, service `FREEPDB1`, data volume `cozykin-demo-data`.
- `docs/COLLEGE_DEPLOYMENT.md` and the Render steps describe older plans. The laptop setup is the current one.

## Step 2: Check the private files

These are ignored by Git, so a clone does not contain them. Confirm that each exists without showing its contents:

- `Backend/.env.laptop`
- `Backend/.env.docker`
- `Backend/.env.setup`

If any is missing, stop and tell me to copy the whole project folder from the original laptop by USB drive.

## Step 3: Install the tools

Check each one first and install only what is missing. Use winget where possible.

1. Node.js 22 or newer LTS: `winget install OpenJS.NodeJS.LTS`
2. WSL 2, needed by Docker: check `wsl --status`. If missing, run `wsl --install --no-distribution` as administrator. Check that virtualization is enabled; if not, tell me how to turn it on in the BIOS.
3. Docker Desktop: `winget install Docker.DockerDesktop`. A restart may be needed. Then ask me to open it, accept its terms and wait until it is running. Confirm with `docker info`.
4. ngrok: `winget install Ngrok.Ngrok`. Confirm with `ngrok version`. Open a new terminal if the command is not found.

Also check for at least 8 GB RAM, 15 GB free disk space, and that ports 1522 and 5080 are free.

## Step 4: Install the project packages

From the project folder:

    npm.cmd --prefix Backend ci
    npm.cmd --prefix Frontend ci
    npm.cmd --prefix Backend test

Report the test result before continuing.

## Step 5: Connect ngrok

Ask me to run `Laptop-0-Save-Ngrok-Token.cmd` myself. I will paste the token from the same ngrok account as the original laptop, then this domain:

    typological-fustily-gwyneth.ngrok-free.dev

Afterwards check that `FRONTEND_URL` and `VITE_API_URL` in `Backend/.env.laptop` use that domain. These two values are safe to read.

## Step 6: Create the database

Run `Laptop-1-Setup-Database.cmd`. The first run downloads the Oracle image and can be slow. It must end with "Database ready". It creates fresh demo data; bookings and payments from the original laptop are not copied. If I say I need them, give me a backup and restore plan for the Docker volume before running this step.

## Step 7: Start and verify

First remind me to close the API and ngrok windows on the original laptop. Only one laptop may use the address at a time.

Run `Laptop-2-Start-Demo.cmd` in its own window. It opens a second window for the API. Both must stay open. Then check:

1. http://127.0.0.1:5080/api/ready returns `"ready":true`
2. The same path on the public address returns `"ready":true`. Send the header `ngrok-skip-browser-warning: 1`.
3. `/api/rooms` on the public address lists the demo rooms
4. `/find-room` and `/login` load on the public address

Then ask me to log in as `student@example.test` on a phone using mobile data. The password is `SEED_PASSWORD` in `Backend/.env.setup`; I will open that file myself.

## Step 8: Prepare for the demo

Tell me how to stop the laptop sleeping while plugged in, start Docker Desktop at sign-in, and pause Windows Update.

Finish with a short table of each step and its result, anything still not working, and the exact steps to start the demo again after a restart.
