# Cozykin Stays – Backend API & Oracle Database Documentation

[Project setup](../README.md) · [Frontend](../Frontend/README.md) · [Credentials and deployment](../INTEGRATIONS.md) · [API inventory](.agents/skills/cozykin-stays-api/references/routes.md)

## Switch Oracle databases

From Backend, set ORACLE_PROFILE=local or ORACLE_PROFILE=docker in .env and restart the API. The web and mobile clients keep using the same API address. The profiles use separate schemas. Switching does not copy records, seed or migrate. Use the corresponding file encryption key for any existing private uploads.

| Profile | Credentials                                   | Service                                              |
| ------- | --------------------------------------------- | ---------------------------------------------------- |
| local   | ORACLE_LOCAL_USER and ORACLE_LOCAL_PASSWORD   | ORACLE_LOCAL_CONNECT_STRING=127.0.0.1:1521/XEPDB1    |
| docker  | ORACLE_DOCKER_USER and ORACLE_DOCKER_PASSWORD | ORACLE_DOCKER_CONNECT_STRING=127.0.0.1:1522/FREEPDB1 |

For simultaneous operation, publish Docker port 1521 on host port 1522 using 127.0.0.1:1522:1521. Match the published port and actual PDB name. This project's previous Docker endpoint used 1521, which conflicts with the local listener. Changing the endpoint does not start a container.

Run npm run db:ping -- local or npm run db:ping -- docker to test one profile without changing the default. Confirm the schema and PDB with npm run db:ping before running migrations, seeds or cleanup. Run npm run db:check to validate the selected schema and room endpoints, then npm start.

A PowerShell override such as $env:ORACLE_PROFILE='docker' takes precedence until Remove-Item Env:ORACLE_PROFILE or terminal close. Old deployments without ORACLE_PROFILE still read ORACLE_USER, ORACLE_PASSWORD and ORACLE_CONNECT_STRING.

## Oracle setup

Run commands in Backend unless noted. Install dependencies with `npm ci` and copy [.env.example](.env.example) to .env only if missing. Install frontend dependencies too for the Socket.IO integration test.

1. Obtain an Oracle database service from your DBA or install [Oracle Database Free](https://www.oracle.com/database/free/). Ask for the listener host, port, pluggable database service and dedicated application schema. On Windows check local services with `Get-Service *Oracle*` and service names with `lsnrctl status` if installed.
2. For an existing schema use the credentials issued by its administrator. On a fresh development database a DBA can run the following in SQL*Plus **inside the intended PDB**. Check the container and default tablespace first. Replace the sample username consistently and adapt the quota to local policy.

```sql
SHOW CON_NAME
ACCEPT app_password CHAR PROMPT 'New application password: ' HIDE
CREATE USER cozykin_stays IDENTIFIED BY "&app_password" DEFAULT TABLESPACE users QUOTA 250M ON users;
UNDEFINE app_password
GRANT CREATE SESSION, CREATE TABLE, CREATE SEQUENCE TO cozykin_stays;
```

3. Select the profile below in Backend/.env. Keep privileged DBA credentials out of the app.
4. Pool defaults for `ORACLE_POOL_MIN`, `ORACLE_POOL_MAX` and `ORACLE_POOL_INCREMENT` are 2, 10 and 1. Leave `ORACLE_CLIENT_LIB_DIR` empty for Thin mode. For Thick mode install compatible Oracle Instant Client libraries and set their directory. See [node-oracledb installation](https://node-oracledb.readthedocs.io/en/latest/user_guide/installation.html).
5. Set [application secrets and first administrator](../INTEGRATIONS.md#application-secrets). On an empty schema run `npm run migrate` then `npm run db:check`. The Node runner applies 001, 003, 004, 005, 006 and 007. Review [optional PL/SQL](migrations/002_plsql_triggers_and_procs.sql) with your DBA separately before enabling triggers or procedures. These may need additional grants. Oracle DDL may commit independently. Back up existing schemas before upgrades.

## Command reference

| Command                         | Purpose and side effects                                                                                                                                       |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                        | Restore locked dependencies. Replaces node_modules.                                                                                                            |
| `npm run dev`                   | Start Express and Socket.IO with nodemon for development.                                                                                                      |
| `npm start`                     | Run server.js once. Set NODE_ENV separately. No automatic migrations or fixtures.                                                                              |
| `npm run db:check`              | Check configured Oracle columns and public room routes.                                                                                                        |
| `npm run migrate`               | Create application objects and roles. Optionally bootstrap the first superadmin. Existing object names are skipped, so check schema drift separately.          |
| `npm run migrate:workflows`     | Apply 003 for contact and leave records on an existing 001 installation.                                                                                       |
| `npm run migrate:notifications` | Apply 004 for per-recipient inbox state.                                                                                                                       |
| `npm run migrate:payments`      | Apply 005 for payment events and refund dispatch.                                                                                                              |
| `npm run migrate:identity`      | Apply 006 to add verification event history on an existing schema.                                                                                             |
| `npm run seed:review`           | Development only. Add applicant@example.test with pending identity status alongside the usual samples. Requires SEED_PASSWORD. Use -- --dry-run for a preview. |
| `npm run review:build`          | Build both clients including the Expo web export. Install dependencies in all three apps first.                                                                |
| `npm run review`                | Serve both builds and the local API for the [college walkthrough](../COLLEGE_REVIEW.md).                                                                       |
| `npm run seed:check`            | Exercise two seed runs and roll back.                                                                                                                          |
| `npm run seed`                  | Persist development fixtures, skipping existing sample identifiers.                                                                                            |
| `npm run db:clear:check`        | Preview application row counts without writes.                                                                                                                 |
| `npm run db:clear`              | Requires the confirmation argument described below. Destructive.                                                                                               |
| `npm run db:repair-demo-hashes` | Replace only legacy numbered demo placeholders. Requires password recovery afterward.                                                                          |
| `npm test`                      | Run Node route and utility tests, including bcrypt.                                                                                                            |
| `npm run test:oracle`           | Development Oracle integration tests with simulated providers, temporary users, private files and rollback. Sequences may advance.                             |
| `npm run test:concurrency`      | Isolated development database only. Uses two connections and commits temporary fixtures to race final-bed and refund requests. Cleans them up after testing.   |

### Optional development fixtures

Run `npm run seed:check` for a rollback preview, then `npm run seed` to persist rooms and amenities. For linked accounts and activity set SEED_PASSWORD in the local environment before both commands (12 characters minimum, 72 bytes maximum). Existing sample passwords are preserved. Startup never runs these commands. See the [integration plan](../API_INTEGRATION_PLAN.md) for tests and the [route inventory](.agents/skills/cozykin-stays-api/references/routes.md) for API coverage.

---

#### Understanding seed counts

Read each row as a count of **sample records**, not the total number of rows in Oracle. The preview labels new rows `would insert`. A real run labels them `inserted`. The `existing` column counts matching fixture keys. The `skipped` column identifies fixtures that could not be added, such as a booking when no bed is available.

With SEED_PASSWORD set, a full sample set contains 3 rooms, 6 amenities, 3 users, 2 preferences and 1 each of booking, roommate match, chat message, notification and complaint. **19 existing and zero new is a successful repeat run.** Without the password only the 9 room and amenity entries are checked. A warning appears when the configured password differs from an existing sample user's login.

If the fixtures are present but the UI looks empty, check the API origin, demo flag, selected filters and signed-in role. An existing room can be inactive. Already matched residents appear in Messages and pending interests appear in Matches. Do not clear the database to resolve zero insert counts.

### Clear local development records

Stop application writes and back up the development schema first. From Backend run `npm run db:clear:check` for counts and the exact confirmation command. Run `npm run db:clear -- --confirm=SCHEMA_NAME` with the uppercase name printed by the preview only when you intend to delete **all application records**, including superadmins, sessions, listings and payments. The command requires explicit NODE_ENV=development and a local Oracle service. It uses one transaction and preserves roles, schema, sequences and files. Use configured superadmin bootstrap via `npm run migrate` if needed and optionally `npm run seed` afterward.

### Account passwords

Use the original password over HTTPS. The API uses utils/password.js for salted bcrypt hashes at cost 12 and compares the exact input. New passwords must fit 72 UTF-8 bytes. In local development `npm run db:repair-demo-hashes` replaces only numbered demo hash labels with unique hashes of discarded random secrets. These legacy accounts require verified password recovery. Existing bcrypt hashes are skipped.

## API navigation

Start with [all HTTP routes and their handlers](.agents/skills/cozykin-stays-api/references/routes.md). Follow a request from [app.js](app.js) through routes, middleware, controllers and services to [Oracle transactions](config/database.js). Use [the workflow guide](../API_INTEGRATION_PLAN.md) for permissions, dependent screens and test scenarios.

The two probes are `GET /api/health` for Express and `GET /api/ready` for database readiness. The [integration guide](../INTEGRATIONS.md) describes the externally reachable payment endpoint, messaging relay and WebSocket requirements.
