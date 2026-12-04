# PROGRESS.md — RFI Workflow with Layer-wise Progress (Assignment 4)

> **For any new AI chat:** read this file, `ASSUMPTIONS.md` and `README.md` before doing anything.
> **At the end of every phase:** update "Current status", tick the phase, and add a Phase log entry.
> Never delete old log entries. Never change a "Decision" without asking the user first.

---

## Current status

- **Current phase:** 26
- **Last updated:** 2026-12-04
- **Next step:** Phase 26 — README, ASSUMPTIONS, DEMO script, slide notes
- **Blockers:** none
- **Variant assigned by Rodic:** none was assigned; built **B — Revoked approval** (main, always on) and **D — Minimum length** (bonus, switch in Admin → Variants, off by default)

---

## Phase checklist

**Setup**
- [x] Phase 1 — Monorepo and tooling
- [x] Phase 2 — API skeleton (Express, errors, validation, clock, health)
- [x] Phase 3 — Web skeleton (Vite, Tailwind, router, query, API client)
- [x] Phase 4 — Docker Compose, one-command start

**Core logic**
- [x] Phase 5 — Shared: chainage + intervals (+ tests)
- [x] Phase 6 — Shared: state machine (+ tests)

**Database**
- [x] Phase 7 — Schema, EXCLUDE constraint, audit trigger, test DB helpers
- [x] Phase 8 — Seed data (panel set-up + realistic data + plans)

**Backend**
- [x] Phase 9 — Auth and users
- [x] Phase 10 — Audit service + RFI drafts and reads
- [x] Phase 11 — Submit: layer rule, overlap rule, numbering
- [x] Phase 12 — Workflow transitions, optimistic locking, resubmit
- [x] Phase 13 — Partial approval + attachments
- [x] Phase 14 — Progress + strip APIs + panel scenario test
- [x] Phase 15 — Planned vs actual, stuck stretches, plan upload
- [x] Phase 16 — Admin APIs, lookups, audit viewer, demo reset (+ API reference)

**Frontend**
- [x] Phase 17 — Auth, layout, shared components
- [x] Phase 18 — Contractor screens
- [x] Phase 19 — Engineer screens and decisions
- [x] Phase 20 — PM dashboard + planned vs actual
- [x] Phase 21 — Strip view
- [x] Phase 22 — Stuck stretches, plan upload, admin, audit log

**Variant + finish**
- [x] Phase 23 — Assigned variant (B, plus D behind a switch)
- [x] Phase 24 — Security and robustness hardening
- [x] Phase 25 — Test completion, CI, fresh-clone check
- [ ] Phase 26 — README, ASSUMPTIONS, DEMO script, slide notes

---

## Decisions (fixed — ask before changing)

- **Stack:** React 18 + Vite (plain JS), TanStack Query, React Router, Tailwind, Recharts | Node 20 + Express 5 (ES modules) | PostgreSQL 16 + Knex + pg | Zod | jsonwebtoken + bcrypt | Jest + Supertest + Testcontainers | Vitest (web) | Docker Compose.
- **Ports:** web 3000, api 4000, db 5432. API base path `/api/v1`.
- **Chainage in the API:** requests use "km+m" strings; responses return metres and labels.
- **Time:** stored UTC (timestamptz), shown IST. All "now" from the injectable clock.
- **Repo:** npm workspaces — `apps/api`, `apps/web`, `packages/shared`.
- **Backend pattern:** routes → controller (HTTP only) → service (rules + transaction) → repo (SQL).
- **Package codes and RFI numbers:** packages are `PKG-1` and `PKG-2`; an RFI number is `<package>/<layer>/<4-digit number>[/R<revision>]`, for example `PKG-1/GSB/0042` and `PKG-1/GSB/0042/R1`.
- **Chainage:** integer metres (`12+300` → `12300`), ranges half-open `[from, to)`.
- **No overlap:** Postgres `EXCLUDE USING gist` on (package, layer, range) for live statuses.
- **Concurrency:** `version` column, `UPDATE … WHERE id = ? AND version = ?` → 0 rows = 409 STALE_RFI.
- **Audit:** `audit_log` is append-only (DB trigger blocks UPDATE/DELETE), written in the same transaction.
- **Error shape:** `{ code, message, details }`.
- **RFI transitions** (`packages/shared/src/stateMachine.js`); anything else is refused, and the last three statuses are final for that row:

  | From | To | Role | Action |
  | --- | --- | --- | --- |
  | DRAFT | SUBMITTED | CONTRACTOR | submit |
  | SUBMITTED | SCHEDULED | ENGINEER | schedule |
  | SCHEDULED | INSPECTED | ENGINEER | inspect |
  | INSPECTED | APPROVED | ENGINEER | approve |
  | INSPECTED | REJECTED | ENGINEER | reject |
  | INSPECTED | PARTLY_APPROVED | ENGINEER | partialApprove |

- **Git:** the user commits and pushes himself. Give plain commands, no AI attribution lines.

---

## How to run

```bash
docker compose up            # app on http://localhost:3000, API on http://127.0.0.1:4000/api/v1 (this machine only), no .env needed
docker compose up --build    # the same, after code changes
docker compose up -d db      # database only, for running API and web on the host
docker compose down -v       # stop and delete all data
npm run dev -w @rfi/api      # API only, needs .env and Postgres
npm run dev -w @rfi/web      # web only, http://localhost:3000, proxies /api to port 4000
npm test                     # unit tests
npm run migrate -w @rfi/api  # migrations from the host, needs .env
npm run seed -w @rfi/api     # demo data from the host; does nothing if it is already there
npm run test:coverage        # coverage of all workspaces (shared 95%, api 85% unit+integration, web 70%; needs Docker)
npm run test:e2e             # integration tests (needs Docker)
npm run test:panel           # only the panel scenario, one line per step (needs Docker)
```

Demo logins (password `demo123`):

| Login | Name | Packages |
| --- | --- | --- |
| contractor1@demo.com | Suresh Patel (Shree Infra) | PKG-1 |
| contractor2@demo.com | Amit Verma (Bharat Roadways) | PKG-2 |
| engineer1@demo.com | Ravi Kumar | PKG-1, PKG-2 |
| engineer2@demo.com | Anita Singh | PKG-1 |
| pm@demo.com | Priya Menon | PKG-1, PKG-2 |
| admin@demo.com | Admin User | none |

---

## API reference

Backend complete; frontend phases must only use endpoints in this list. Base path `/api/v1`. Bodies and answers are JSON unless noted; the exact fields are in the log entry of the phase.

- **Login:** every endpoint except the first four needs `Authorization: Bearer <accessToken>`. "all" = every logged-in user.
- **Scope:** contractors see the packages of their company, engineers and PMs those they are assigned to, admins all. Anything outside is 404.
- **Errors:** always `{ code, message, details }`. Everywhere possible: 400 `VALIDATION_ERROR` (`details.fields: [{ field, message }]`; an unknown body field is `"is not a known field"`), `INVALID_JSON`, `INVALID_TEXT`; 401 `UNAUTHENTICATED`, `TOKEN_EXPIRED`, `ACCOUNT_DISABLED`; 403 `FORBIDDEN_ROLE`; 404 `NOT_FOUND`; 409 `CONCURRENT_CHANGE`, `DUPLICATE`; 413 `PAYLOAD_TOO_LARGE`; 429 `TOO_MANY_REQUESTS` (300 a minute per IP); 500 `INTERNAL_ERROR`.
- **Idempotency (Phase 24):** submit, resubmit, schedule, inspect, approve, reject, partial-approve and revoke take an optional `Idempotency-Key` header; a repeat gets the stored answer with `Idempotent-Replayed: true`. Errors: 400 `INVALID_IDEMPOTENCY_KEY`, 409 `REQUEST_IN_PROGRESS`, 422 `IDEMPOTENCY_KEY_REUSED`.
- **Lists:** `{ items }`; with pages `{ items, page, pageSize, total }` (pageSize 20, at most 100).

| Method | Path | Roles | Purpose | Phase |
| --- | --- | --- | --- | --- |
| GET | /health | public | API and database state | 2 |
| POST | /auth/login | public | `{ email, password }` -> access token, user, refresh cookie; 5 per minute and IP | 9 |
| POST | /auth/refresh | cookie | new access token | 9 |
| POST | /auth/logout | public | ends the refresh token of the cookie and clears it | 9, 24 |
| GET | /me | all | current user with company and packages | 9 |
| GET | /layers | all | layers from the bottom up | 16 |
| GET | /packages | all | visible packages with bounds and contractor | 16 |
| GET | /packages/:id | all | one package | 16 |
| GET | /engineers?packageId= | all | active engineers of a package | 16 |
| GET | /rfis | all | list: packageId, layerCode, status, from, to, q, page, pageSize, sort; assignedTo=me; rows with `actionNeeded` and `overdue`; sort `action_needed:desc` or `overdue:desc` puts them first | 10, 18, 19 |
| GET | /rfis/:id | all | details, revisionChain, parent, allowedActions | 10, 12 |
| GET | /rfis/:id/audit | all | history of one RFI, newest first | 10 |
| POST | /rfis | CONTRACTOR | create a draft | 10 |
| PUT | /rfis/:id | CONTRACTOR | edit a draft | 10 |
| DELETE | /rfis/:id | CONTRACTOR | delete a draft | 10 |
| POST | /rfis/:id/submit | CONTRACTOR | submit; layer and overlap rules | 11 |
| POST | /rfis/:id/resubmit | CONTRACTOR | `{ version }` -> new draft revision of a rejected RFI | 12 |
| POST | /rfis/:id/schedule | ENGINEER | `{ version, scheduledAt, note? }` | 12 |
| POST | /rfis/:id/inspect | assigned ENGINEER | `{ version, notes }` | 12 |
| POST | /rfis/:id/approve | assigned ENGINEER | `{ version, remarks? }` | 12 |
| POST | /rfis/:id/reject | assigned ENGINEER | `{ version, reason }` | 12 |
| POST | /rfis/:id/partial-approve | assigned ENGINEER | `{ version, approvedFrom, approvedTo, reason }` -> approved, remainders | 13 |
| GET | /rfis/:id/attachments | all | list and `canUpload` | 13 |
| POST | /rfis/:id/attachments | CONTRACTOR, assigned ENGINEER | multipart `files`: 5 x 10 MB JPEG, PNG, PDF; at most 20 per RFI (422 `TOO_MANY_FILES`) | 13, 24 |
| GET | /attachments/:attachmentId/download | all | the file; fetch it as a blob | 13 |
| DELETE | /attachments/:attachmentId | uploader | delete a file | 13 |
| GET | /packages/:id/progress?asOn= | all | km done and km at risk per layer | 14, 23 |
| GET | /packages/:id/strip | all | segments with status per layer | 14 |
| GET | /packages/:id/strip/rfis?layer=&from=&to= | all | RFIs on a stretch | 14 |
| GET | /packages/:id/planned-vs-actual?asOn= | PM, ADMIN, ENGINEER | monthly curve and days behind per layer, as on a day (default today) | 15, 20 |
| GET | /packages/:id/stuck | PM, ADMIN, ENGINEER | idle stretches and waiting RFIs | 15 |
| GET | /packages/:id/summary | PM, ADMIN, ENGINEER | open by status, overdue, rejected, approved this week, at risk | 16, 23 |
| GET | /plans?packageId=&month= | PM, ADMIN, ENGINEER | plan values for the grid | 15 |
| POST | /plans/upload | PM, ADMIN | CSV in `file`, or `{ rows }`; all or nothing | 15 |
| GET | /admin/companies | ADMIN | list | 16 |
| POST | /admin/companies | ADMIN | `{ name, type }` | 16 |
| PUT | /admin/companies/:id | ADMIN | `{ name?, type? }` | 16 |
| GET | /admin/packages | ADMIN | list | 16 |
| POST | /admin/packages | ADMIN | `{ code, name, startCh, endCh, contractorCompanyId }` | 16 |
| PUT | /admin/packages/:id | ADMIN | the same fields, all optional | 16 |
| GET | /admin/layers | ADMIN | list | 16 |
| POST | /admin/layers | ADMIN | `{ code, name, curingHours? }`; only without RFIs | 16 |
| PUT | /admin/layers/:id | ADMIN | `{ name?, curingHours?, seq? }`; seq only without RFIs | 16 |
| GET | /admin/users?role=&companyId=&active=&q= | ADMIN | list with companies and packages | 16 |
| POST | /admin/users | ADMIN | `{ name, email, role, companyId }` -> user, temporaryPassword | 16 |
| PUT | /admin/users/:id | ADMIN | `{ name?, role?, companyId?, active? }` | 16 |
| PUT | /admin/users/:id/packages | ADMIN | `{ packageIds }` replaces the assignments | 16 |
| POST | /admin/users/:id/reset-password | ADMIN | temporaryPassword | 16 |
| GET | /admin/audit?entity=&entityId=&actorId=&action=&from=&to=&page=&pageSize= | ADMIN | whole audit log, newest first; IST days | 16 |
| POST | /admin/reset-demo | ADMIN | `{ confirm: "RESET" }`; 404 unless DEMO_MODE=true | 16 |
| GET | /variants | all | switches: `{ items: [{ code, name, description, enabled, updatedAt }] }` | 23 |
| PUT | /admin/variants/:code | ADMIN | `{ enabled }` for B or D; audited | 23 |
| POST | /rfis/check | CONTRACTOR | `{ packageId, layerCode, chFrom, chTo, rfiId? }` -> `{ lengthM, problems, minimumLength }`; the submit rules without saving | 23 |
| POST | /rfis/:id/revoke | ENGINEER of the package | variant B: `{ version, labTestRef, reason, revokedFrom?, revokedTo? }` -> revoked, approved (parts kept), atRisk | 23 |

---

## Phase log

<!-- Copy this block for each phase. Newest at the bottom. -->

### Phase N — <name>

- **Status:** done / in progress / blocked
- **Date:**
- **Built:**
- **Files added / changed:**
- **API endpoints added:**
- **DB changes (migrations):**
- **Tests:** <X> passing, <Y> failing — command used:
- **How to verify manually:**
- **Known issues / TODO carried forward:**
- **Notes for next chat:**

### Phase 1 — Monorepo and tooling

- **Status:** done
- **Date:** 2026-12-01
- **Built:** npm-workspaces monorepo with empty `apps/api`, `apps/web` and `packages/shared`; shared domain constants; ESLint, Prettier and EditorConfig; Jest and Vitest with placeholder tests. No application code yet.
- **Files added / changed:**
  - Root: `package.json`, `package-lock.json`, `.gitignore`, `.gitattributes`, `.editorconfig`, `.prettierrc`, `.prettierignore`, `eslint.config.js`, `.env.example`, `README.md`, `ASSUMPTIONS.md`, `scripts/dev.js`
  - `packages/shared`: `package.json`, `jest.config.js`, `src/constants.js`, `src/index.js`, `tests/constants.test.js`
  - `apps/api`: `package.json`, `jest.config.js`, `jest.integration.config.js`, `tests/unit/placeholder.test.js`, `tests/integration/.gitkeep`
  - `apps/web`: `package.json`, `vite.config.js`, `tests/placeholder.test.jsx`
- **API endpoints added:** none
- **DB changes (migrations):** none
- **Tests:** 3 passing, 0 failing (1 per workspace) — command used: `npm test`. `npm run test:e2e` finds no tests yet and exits 0. Also checked with a clean `npm ci` in a `node:20` container.
- **How to verify manually:** `npm install`, `npm run lint`, `npm test`, then in `apps/api`: `node --input-type=module -e "import { LAYERS } from '@rfi/shared'; process.stdout.write(LAYERS.map((l) => l.code).join(' '))"` prints `EMB SG GSB WMM DBM BC`.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Versions are held to releases that support Node 20: Vite 6, Vitest 4, jsdom 26, ESLint 9. Newer majors of Vitest and jsdom need Node 22+; eslint-plugin-react does not support ESLint 10.
  - `npm run dev` runs `scripts/dev.js` (plain Node, no `concurrently`). It starts each workspace's `dev` script and skips a missing one; `apps/api` has none until Phase 2. Web answers 404 on port 3000 until Phase 3 adds `index.html`.
  - Integration tests run with `--passWithNoTests`; remove that flag when the first one is added.
  - `.gitignore` ignores every folder named `uploads`, so never give a source folder that name.

### Phase 2 — API skeleton

- **Status:** done
- **Date:** 2026-12-01
- **Built:** Express 5 app with Zod-checked config, pino logging, request ids, JSON errors, validation middleware, injectable clock, Knex and a DB-backed health check. Graceful shutdown on SIGTERM/SIGINT. No business features.
- **Files added / changed:**
  - `apps/api/src`: `app.js`, `server.js`, `config.js`, `db/knex.js`, `db/migrations/.gitkeep`, `db/seeds/.gitkeep`, `modules/health/health.routes.js`
  - `apps/api/src/common`: `errors.js`, `errorHandler.js`, `notFound.js`, `validate.js`, `requestId.js`, `logger.js`, `clock.js`
  - `apps/api`: `knexfile.js`, `package.json` (dependencies and scripts), `jest.config.js` (loads `tests/setupEnv.js`)
  - `apps/api/tests`: `setupEnv.js`, `unit/{app,clock,config,errorHandler,validate}.test.js`; removed `unit/placeholder.test.js`
  - Root: `package.json` (`test:e2e` now calls the API's `test:e2e`, renamed from `test:integration`), `package-lock.json`
- **API endpoints added:** `GET /api/v1/health` — 200 `{ status: "ok", db: "up", time }` or 503 `{ status: "degraded", db: "down" }`
- **Error codes defined:** `VALIDATION_ERROR` 400 (`details.fields: [{ field, message }]`), `INVALID_JSON` 400, `BAD_REQUEST` 4xx, `NOT_FOUND` 404, `OVERLAP` 409 (pg 23P01), `DUPLICATE` 409 (pg 23505), `PAYLOAD_TOO_LARGE` 413, `INTERNAL_ERROR` 500
- **DB changes (migrations):** none
- **Tests:** 31 passing, 0 failing (API 29, web 1, shared 1) — command used: `npm test`. Also clean `npm ci`, lint and tests in a `node:20` container. `npm run test:e2e` still has no tests and exits 0.
- **How to verify manually:** copy `.env.example` to `.env`, start Postgres, `npm run dev -w @rfi/api`, then open `http://localhost:4000/api/v1/health`. Checked against Postgres 16: DB up, down at start, lost and back while running; missing config; port in use; migrate and seed; SIGTERM and SIGINT (Linux) exit 0.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Throw errors with the helpers: `conflict('STALE_RFI', 'message', details)`. Async routes need no wrapper in Express 5.
  - `createApp()` returns the app; mount new features in `createApiRouter()` in `app.js`.
  - Put `validate()` on the route itself, not on a router: Express resets `req.params` per router level.
  - The Knex instance is exported as `db`. Its methods are read-only, so unit tests mock `src/db/knex.js` with `jest.unstable_mockModule` and import the app afterwards.
  - `config.js` reads the root `.env`; real environment variables win. `tests/setupEnv.js` fixes the test values, and its DB URL points nowhere: integration tests must set their own before importing the app.
  - Each `clock.now()` call returns a new Date; never call `new Date()` for "now".

### Phase 3 — Web skeleton

- **Status:** done
- **Date:** 2026-12-01
- **Built:** React app shell: Vite dev server with API proxy, Tailwind with status colours, route table, TanStack Query, API client with in-memory token, format helpers, Home page showing API health, NotFound page. No business screens.
- **Files added / changed:**
  - `apps/web`: `index.html`, `postcss.config.js`, `tailwind.config.js`, `vite.config.js` (proxy, test setup file), `package.json` (dependencies, `build` script)
  - `apps/web/src`: `main.jsx`, `App.jsx`, `index.css`, `api/{client,queryClient,tokenStore}.js`, `lib/{chainage,format}.js`, `pages/{Home,NotFound,Placeholder}.jsx`, `components/.gitkeep`
  - `apps/web/tests`: `setup.js`, `App.test.jsx`, `api/{client,queryClient}.test.js`, `lib/format.test.js`; removed `placeholder.test.jsx`
  - Root: `package-lock.json`
- **Routes defined:** `/` (Home), `/login`, `/rfis`, `/rfis/new`, `/rfis/:id`, `/queue`, `/dashboard`, `/strip`, `/stuck`, `/plans`, `/admin/*` (all placeholders), anything else is NotFound
- **API endpoints added:** none
- **DB changes (migrations):** none
- **Tests:** 74 passing, 0 failing (API 29, web 44, shared 1) — command used: `npm test`. Also clean `npm ci`, lint, tests and web build in a `node:20` container.
- **How to verify manually:** `npm run dev -w @rfi/web`, open `http://localhost:3000`. Checked in a browser: "API: ok" with API and database up; "API: down" with the API stopped and with only the database stopped (503); `/no-such-page` shows NotFound.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Versions: Tailwind 3 (uses `tailwind.config.js`; Tailwind 4 does not need it), jest-dom 6 (8 needs Node 22), React Router 7 in declarative mode, Recharts 3.
  - `apiFetch` sends JSON only; file upload (FormData) needs an addition when attachments get a UI. It does not take an AbortSignal yet.
  - Client-only error codes: `NETWORK_ERROR` (status 0) and `UNEXPECTED_RESPONSE` (reply without our error shape, for example the Vite proxy's empty 500 when the API is stopped).
  - Status colours are classes such as `bg-status-approved`, `bg-status-atRisk`; opacity works (`bg-status-approved/10`). Write class names in full, Tailwind cannot see names built from strings.
  - Pass `now` to `formatAge` in tests. The date helpers throw on an invalid date; callers handle missing values.
  - `lib/chainage.js` is a stub that throws; Phase 5 replaces it with a re-export from `@rfi/shared`.
  - Web tests live in `apps/web/tests`, mirroring `src`. Component tests stub `fetch` and render `App` in a `MemoryRouter`.
  - Failing queries retry once, so "API: down" appears about a second after the first failure.

### Phase 4 — Docker Compose, one-command start

- **Status:** done
- **Date:** 2026-12-01
- **Built:** `docker compose up` starts db, api and web from a fresh clone with no `.env`. No business features.
- **Services and ports:** db (`postgres:16-alpine`, 5432, volume `pgdata`), api (`node:20-alpine`, user `node`, 4000, volume `uploads`), web (`nginx:alpine` serving the Vite build, 3000 -> 80). Host ports change with `DB_PORT`, `API_PORT`, `WEB_PORT`. Each service waits until the one before it is healthy.
- **Entrypoint behaviour:** (a) ping the database, up to 30 times, 2 s apart; (b) `npx knex migrate:latest`; (c) with `DEMO_MODE=true` run the seeds only if the users table exists and is empty; (d) `exec node src/server.js`. A failing migration or seed stops the container with exit code 1 and `docker compose up` reports it.
- **Files added / changed:**
  - Root: `docker-compose.yml`, `.dockerignore`, `.env.example` (host ports), `README.md` ("Run it")
  - `apps/api`: `Dockerfile`, `docker-entrypoint.sh`, `src/db/ping.js`, `src/db/usersState.js`
  - `apps/web`: `Dockerfile`, `nginx.conf`
- **API endpoints added:** none
- **DB changes (migrations):** none
- **Tests:** 74 passing, 0 failing (API 29, web 44, shared 1) — command used: `npm test`. No automated tests for the Docker files; checked by hand, see below.
- **How to verify manually:** `docker compose down -v && docker compose up --build`, then `http://localhost:3000` shows "API: ok" and `http://localhost:4000/api/v1/health` returns `{ status: "ok", db: "up" }`. Checked in a fresh clone without `.env`. With temporary migrations and seeds: no users table, empty table without seed files, `DEMO_MODE=false`, seeded once, not seeded again after `down` + `up`. Also: `.env` copied from `.env.example`, custom ports, database down while the API starts, failing migration, upload limit (11 MB passes, 13 MB gets 413), SPA fallback, gzip, uploads writable by `node`, SIGTERM stops the API in under 2 s.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Compose does not use `DATABASE_URL`, `PORT` or `UPLOAD_DIR` from `.env`: those are for running on the host (`localhost`). Inside the network they are fixed; the database URL is built from `POSTGRES_*`.
  - A new environment variable must be added to `config.js`, `.env.example` and the `api` service in `docker-compose.yml`.
  - Phase 8: seed inside one transaction. If a seed fails half-way and users already exist, the entrypoint will not seed again.
  - `usersState.js` reads `users.id`; keep that column.
  - nginx uses a variable in `proxy_pass` with Docker's DNS on purpose: with a plain name, a new API container address gave 502 until web was restarted.
  - The API image copies only `src`, `knexfile.js` and the entrypoint of `apps/api`, and only `src` of `packages/shared`. Anything else needed at run time must be added to the Dockerfile.
  - After changing code, use `docker compose up --build`.

### Phase 5 — Shared: chainage + intervals

- **Status:** done
- **Date:** 2026-12-01
- **Built:** pure chainage and interval functions in `packages/shared`, exported from `@rfi/shared`. No DB, Express or React.
- **Exported functions:**
  - `parseChainage(text)` — km+m text to integer metres; throws `ChainageError`
  - `formatChainage(metres)` — metres to km+m text; throws `RangeError` on a negative or non-integer value
  - `formatRange({ from, to })` — "10+500 to 10+700"
  - `isValidChainage(text)` — true/false without throwing, for inputs
  - `ChainageError` — error class, code `INVALID_CHAINAGE`
  - `normalize(ranges)` — copies without empty or invalid ranges
  - `merge(ranges)` — sorted, overlapping and touching ranges joined
  - `clip(range, bounds)` — the shared part, or null
  - `gaps(covered, target)` — parts of the target not covered, in order
  - `subtract(ranges, removeRanges)` — parts of the ranges not removed
  - `totalLength(ranges)` — metres, overlaps counted once
  - `intersects(a, b)` — share any metre (touching does not)
  - `contains(outer, inner)` — inner fully inside outer
  - `splitAt(range, points)` — pieces of a range cut at the points inside it
- **Files added / changed:**
  - `packages/shared`: `src/{chainage,intervals,index}.js`, `tests/{chainage,intervals}.test.js`, `jest.config.js` (coverage files and 95% threshold), `package.json` (`test:coverage`)
  - `apps/web`: `src/lib/chainage.js` (re-exports instead of the stub), `tests/lib/chainage.test.js`
  - Root: `package.json` (`test:coverage`)
- **API endpoints added:** none
- **DB changes (migrations):** none
- **Tests:** 227 passing, 0 failing (API 29, web 45, shared 153) — command used: `npm test`. Coverage of `chainage.js` and `intervals.js`: 100% statements, branches, functions and lines — command used: `npm run test:coverage` (fails below 95%). Also clean `npm ci`, lint, tests, coverage and web build in a `node:20` container, both Docker images, and 200,000 random rounds against a metre-by-metre brute force (one-off script, not in the repo).
- **How to verify manually:** in `packages/shared`: `node --input-type=module -e "import { gaps, formatRange } from '@rfi/shared'; process.stdout.write(gaps([{ from: 10000, to: 10500 }, { from: 10700, to: 11000 }], { from: 10000, to: 11000 }).map(formatRange).join())"` prints `10+500 to 10+700`.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Ranges are `{ from, to }`. Database rows have other names: map them first (`{ from: row.ch_from, to: row.ch_to }`). Extra fields are dropped.
  - `gaps` is `subtract([target], covered)`; `subtract` merges both lists, so touching input ranges come back as one.
  - Results never share objects with the input, and inputs are never changed.
  - `ChainageError` is not known to the API error handler yet. Parse chainage in the Zod schemas so it becomes a `VALIDATION_ERROR` per field.
  - `parseChainage` knows nothing about packages: check 0+000 to 20+000 and from < to in the API.

### Phase 6 — Shared: RFI state machine

- **Status:** done
- **Date:** 2026-12-01
- **Built:** one pure module that decides which status changes are allowed and by which role, exported from `@rfi/shared`. No DB, Express or React.
- **Transition table:** see "RFI transitions" in Decisions (6 transitions; APPROVED, REJECTED and PARTLY_APPROVED are final).
- **Exported:**
  - `TRANSITIONS` — deep-frozen map from status to `[{ to, role, action }]`
  - `canTransition(from, to, role)` — `{ ok: true }` or `{ ok: false, code, reason }`
  - `allowedActions(status, role)` — action names for buttons; `[]` for a final or unknown status
  - `isLive(status)`, `isApprovedLike(status)` — true/false
- **Error codes:** `UNKNOWN_STATUS` (checked first), `INVALID_TRANSITION` (not in the table), `FORBIDDEN_ROLE` (in the table, other role)
- **Files added / changed:** `packages/shared`: `src/stateMachine.js`, `src/index.js`, `tests/stateMachine.test.js`, `jest.config.js` (coverage includes `stateMachine.js`, must stay 100%)
- **API endpoints added:** none
- **DB changes (migrations):** none
- **Tests:** 494 passing, 0 failing (API 29, web 45, shared 420) — command used: `npm test`. All 196 from x to x role combinations are tested; exactly 6 pass. Coverage of `stateMachine.js`: 100% — command used: `npm run test:coverage`. Also clean `npm ci`, lint, tests, coverage and web build in a `node:20` container, and six deliberate bugs in the module were all caught by the tests.
- **How to verify manually:** in `packages/shared`: `node --input-type=module -e "import { canTransition } from '@rfi/shared'; process.stdout.write(canTransition('SUBMITTED', 'APPROVED', 'ENGINEER').reason)"` prints `Cannot move an RFI from SUBMITTED to APPROVED. Allowed next: SCHEDULED.`
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - The module checks status and role only. Package membership, the version (409 STALE_RFI), the layer rule and the overlap rule are the service's job.
  - It returns a result and does not throw; the service maps the code to an HTTP error. Suggested: `FORBIDDEN_ROLE` 403, `INVALID_TRANSITION` 409, `UNKNOWN_STATUS` 400.
  - Rows created as REJECTED (leftovers) and resubmissions are new rows, not transitions: do not send them through `canTransition`.
  - PM and ADMIN have no actions.

### Phase 7 — Schema, constraints, audit protection, test database

- **Status:** done
- **Date:** 2026-12-01
- **Built:** the full Postgres schema in 11 Knex migrations, each with a working `down()`; integration tests on a real Postgres 16; test data factories. No API endpoints.
- **API endpoints added:** none
- **DB changes (migrations):** every id is `bigserial`; every foreign key refuses the delete (no cascade).
  - `001_extensions` — btree_gist
  - `002_companies` — name (unique), type CONTRACTOR | CLIENT
  - `003_users` — email (unique, must be lowercase), password_hash, role, company_id, active
  - `004_packages` — code (unique), start_ch, end_ch (end > start), contractor_company_id
  - `005_user_packages` — primary key (user_id, package_id)
  - `006_layers` — code (unique), seq (unique), curing_hours. Empty until Phase 8
  - `007_rfis` — rfi_no (null for drafts), revision, package_id, layer_id, ch_from, ch_to, ch_range (generated), status, the dates and people of the workflow, parent_rfi_id, version. `rfis_range_check` (to > from), unique (rfi_no, revision), `rfis_no_overlap_live` (EXCLUDE on package, layer, range for live statuses); indexes on (package, layer, status), (assigned_engineer, status), rfi_no, ch_range
  - `008_rfi_number_seq` — primary key (package_id, layer_id), next_no
  - `009_rfi_attachments` — rfi_id (indexed), original_name, stored_name, mime, size_bytes, uploaded_by
  - `010_monthly_plans` — month (first of month), planned_km numeric(8,3) >= 0, unique (package, layer, month)
  - `011_audit_log` — entity, entity_id, action, field, old_value, new_value, actor_id, request_id, at. Triggers refuse UPDATE, DELETE and TRUNCATE with "audit_log is append-only"
- **Test DB strategy:** `globalSetup` starts one `postgres:16-alpine` container and migrates a template database. Each Jest worker has its own database; `resetDb()` replaces it with a fresh copy of the template (nothing is truncated, so the audit triggers stay untouched). A test file starts with `beforeAll(resetDb)` (or `beforeEach`) and ends with `afterAll(closeDb)`. Details in the header of `tests/helpers/testDb.js`.
- **Factories** (`tests/helpers/factories.js`): `makeCompany`, `makeUser({ role })`, `makePackage({ start, end })`, `assignUserToPackage(user, pkg)`, `getLayer(code)`, `makeRfi({ pkg, layer, from, to, status, raisedBy })`. All return full rows; chainage as metres or "10+000"; extra fields are column names.
- **Files added / changed:**
  - `apps/api/src/db`: `migrations/001` to `011`, `knex.js` (type parsers); removed `migrations/.gitkeep`
  - `apps/api/tests`: `helpers/{dbNames,factories,globalSetup,globalTeardown,testDb,useTestDb}.js`, `integration/schema.test.js`
  - `apps/api`: `jest.integration.config.js`, `package.json` (`@testcontainers/postgresql` 11, `--passWithNoTests` removed)
  - Root: `package-lock.json`
- **Tests:** 51 integration tests passing, 0 failing — command used: `npm run test:e2e` (needs Docker, about 1 minute the first time). Unit tests unchanged: 494 passing — `npm test`. Both also in a `node:20` container. Seven deliberate breaks of the migrations were all caught. Four test files in parallel stay isolated (temporary files, not in the repo).
- **How to verify manually:** `docker compose down -v && docker compose up --build`, then `docker compose exec db psql -U rfi -c "\dt"` lists 10 tables plus 2 of Knex. From the host: `npm run migrate -w @rfi/api` (needs `.env`; on the dev machine port 5434, see open issues).
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - `knex.js` returns bigint and numeric as numbers and `date` as "YYYY-MM-DD" text. `ch_range` comes back as text; use `ch_from` and `ch_to`.
  - `ch_range` is NULL instead of an error for a reversed range, so `rfis_range_check` reports it. Stored rows always have a range.
  - jsonb columns need `JSON.stringify` for strings and arrays (plain objects work without).
  - The roles, statuses and company types are written out in the migrations on purpose: migrations must not change when the shared constants do. The tests compare both.
  - Postgres codes: overlap 23P01, unique 23505, check 23514, foreign key 23503. Only the first two are mapped to HTTP errors so far.
  - testcontainers stays on 11: version 12 needs Node 22.
  - Factory RFI numbers start above 9000 and packages are PKG-1, PKG-2, ...; pass `code` when a test needs a fixed one.

### Phase 8 — Seed data

- **Status:** done
- **Date:** 2026-12-01
- **Built:** demo data that loads on the first `docker compose up`: 68 RFIs (59 on PKG-1, 9 on PKG-2), plans and audit rows. All dates are relative to the moment of seeding.
- **Seed files** (`apps/api/src/db/seeds`), each in a transaction and only when the table it fills is empty:
  - `01_companies_users` — 3 companies, 6 users
  - `02_packages_layers` — PKG-1, PKG-2, 6 layers, 7 package memberships
  - `03_rfis_panel` — the panel set-up (4 RFIs on PKG-1)
  - `04_rfis_realistic` — 64 RFIs on PKG-1 and PKG-2, then the numbers of all RFIs and `rfi_number_seq`
  - `05_monthly_plans` — 120 rows: 2 packages x 6 layers x 10 months (last 6, current, next 3)
  - `06_audit_seed` — one CREATE row (entity `rfi`) per RFI, by the person who raised it
- **Demo logins:** password `demo123` — contractor1@demo.com (Suresh Patel, PKG-1), contractor2@demo.com (Amit Verma, PKG-2), engineer1@demo.com (Ravi Kumar, PKG-1 + PKG-2), engineer2@demo.com (Anita Singh, PKG-1), pm@demo.com (Priya Menon, PKG-1 + PKG-2), admin@demo.com (Admin User)
- **Panel set-up (PKG-1):** EMB and SG approved 8+000 to 12+000; GSB approved 10+000 to 10+500 and 10+700 to 11+000, 5 days ago by engineer1; no WMM in 10+000 to 11+000.
- **Examples on PKG-1:**
  - Idle over 30 days: SG 5+000 to 6+000 (40 days, no GSB); GSB 2+000 to 2+500 (35 days, no WMM)
  - Waiting over 48 h: EMB 12+000 to 12+500 and GSB 6+000 to 6+500 (SUBMITTED), GSB 4+500 to 5+000 (SCHEDULED, visit overdue)
  - Rejected: EMB 14+000 to 14+500 (open); GSB 4+000 to 4+500 (R1 approved); WMM 3+000 to 3+500 (R1 submitted)
  - Partly approved: GSB 3+500 to 3+800 (PKG-1/GSB/0009), leftover 3+800 to 4+000 is its rejected R1
  - Km done: EMB 12.0, SG 12.0, GSB 5.1, WMM 2.5, DBM 1.5, BC 0.5
- **Files added / changed:**
  - `apps/api/src/db`: `seeds/01` to `06`, `seedHelpers.js`, `seed.js`; removed `seeds/.gitkeep`
  - `apps/api`: `package.json` (`bcrypt`, `seed` script), `docker-entrypoint.sh` (runs `seed.js`), `tests/integration/seed.test.js`
  - Root: `package-lock.json`
- **API endpoints added:** none
- **DB changes (migrations):** none
- **Tests:** 65 integration tests passing (schema 51, seed 14) — `npm run test:e2e`; 494 unit tests passing — `npm test`. Both also in a `node:20` container. Seven deliberate mistakes in the seeds were all caught.
- **How to verify manually:** `docker compose down -v && docker compose up --build -d`, then `docker compose exec db psql -U rfi -c "select status, count(*) from rfis group by 1"` (68 in total). Starting again logs "Seeds skipped: users table is filled".
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - The entrypoint runs `node src/db/seed.js` instead of `npx knex seed:run`: it puts all seed files in one transaction, so a failing seed leaves no users behind and the next start tries again. `npx knex seed:run` also works.
  - Idle examples and "approved less than 30 days ago" hold when seeding. A database that stays up for days gets more idle and waiting stretches: reset it with `docker compose down -v`.
  - `rfi_no` holds the base number (`PKG-1/GSB/0007`); the revision is its own column and "/R1" is added for display.
  - Seeded rows follow assumptions (a) and (b) in the open issues. If those change, `insertPartlyApproved` in `04_rfis_realistic.js` changes too.
  - `scheduled_at` is the date and time of the site visit; `assigned_engineer_id` is set from SCHEDULED on. `version` is 1 plus one per status change.
  - Seed dates use the clock, so a test that freezes it gets stable data.
  - Changed later (see "Reseed"): PKG-1 = panel package (WMM/DBM/BC empty), PKG-2 = realistic data. The counts and WMM, DBM and BC examples above describe the first version.

### Phase 9 — Auth and users

- **Status:** done
- **Date:** 2026-12-01
- **Built:** login, refresh, logout, `/me`, and the middleware and scope helpers for every later route.
- **API endpoints added:**
  - `POST /api/v1/auth/login` `{ email, password }` — `{ accessToken, user: { id, name, email, role, company: { id, name, type }, packages: [{ id, code, name }] } }` and the refresh cookie; writes a LOGIN audit row (entity `user`)
  - `POST /api/v1/auth/refresh` — `{ accessToken }` from the cookie
  - `POST /api/v1/auth/logout` — clears the cookie, 204
  - `GET /api/v1/me` — the user as in the login response
- **Tokens:** access token 15 minutes (`{ sub, role, companyId }`), sent as `Authorization: Bearer`. Refresh token 7 days (`{ sub, type: "refresh" }`), cookie `rfi_refresh`: httpOnly, path `/api/v1/auth`, sameSite lax, secure by `COOKIE_SECURE`.
- **Error codes:** 401 `INVALID_CREDENTIALS`, `ACCOUNT_DISABLED`, `UNAUTHENTICATED`, `TOKEN_EXPIRED`, `INVALID_REFRESH`; 403 `FORBIDDEN_ROLE`; 404 `NOT_FOUND` (package not visible); 429 `TOO_MANY_ATTEMPTS`
- **Middleware and helpers:**
  - `requireAuth` (`common/auth.js`) — sets `req.user = { id, name, role, companyId, packageIds }` from the database
  - `requireRole('ENGINEER', ...)` (`common/auth.js`) — after `requireAuth`
  - `visiblePackageIds(user, trx)`, `listVisiblePackages(user, trx)`, `assertPackageVisible(user, packageId, trx)` (`common/scope.js`)
  - Route order: `router.post('/', requireAuth, requireRole('CONTRACTOR'), validate({ body }), controller)`
- **Files added / changed:**
  - `apps/api/src/common`: `auth.js`, `scope.js`, `tokens.js`
  - `apps/api/src/modules`: `auth/{routes,controller,service,schemas}`, `users/{routes,controller,service,repo}`, `audit/audit.repo.js`
  - `apps/api/src`: `app.js` (routes, trust proxy), `config.js` (`COOKIE_SECURE`)
  - `apps/api/tests`: `integration/{auth,scope}.test.js`, `helpers/auth.js`, `unit/config.test.js`
  - Root: `docker-compose.yml`, `.env.example` (`COOKIE_SECURE`), `package-lock.json`; `apps/api/package.json` (`jsonwebtoken`, `express-rate-limit`)
- **DB changes (migrations):** none
- **Tests:** 122 integration tests passing (schema 51, seed 14, auth and scope 57) — `npm run test:e2e`; 498 unit tests passing (API 33, web 45, shared 420) — `npm test`. Both also in a `node:20` container. Ten deliberate security mistakes were all caught. Login, refresh and logout also checked through nginx and in a browser.
- **How to verify manually:** with Docker running, `POST /api/v1/auth/login` as contractor1@demo.com / demo123 and `GET /api/v1/me` with the token (commands in the phase's chat message).
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Tests: `bearer(user)` from `tests/helpers/auth.js` gives the Authorization header without a login. Call `createApp()` per test file or test; each app has its own login counter (5 per minute and IP, successful logins count too).
  - Role and packages come from the database on every request, never from the token.
  - A contractor's packages come from their company; rows in `user_packages` do not widen it. Use `visiblePackageIds`, not `req.user.packageIds`.
  - `insertAudit` (`modules/audit/audit.repo.js`) has no old and new values yet; Phase 10 builds the audit service on it.
  - Token times use the injectable clock; the login limiter uses the real time.
  - Express trusts one proxy (nginx), so `req.ip` is the address nginx saw.

### Phase 10 — Audit service + RFI drafts and reads

- **Status:** done
- **Date:** 2026-12-01
- **Built:** the audit service, contractor drafts (create, edit, delete), and scoped list, detail and audit endpoints.
- **API endpoints added** (all need a login; anything outside the user's packages is 404):
  - `POST /api/v1/rfis` (CONTRACTOR) — `{ packageId, layerCode, chFrom, chTo, description }`, 201 dto
  - `PUT /api/v1/rfis/:id` (CONTRACTOR) — the same fields, at least one, drafts only
  - `DELETE /api/v1/rfis/:id` (CONTRACTOR) — drafts only, 204
  - `GET /api/v1/rfis` (all) — `packageId, layerCode, status` (comma list)`, from, to, q, page, pageSize` (20, max 100)`, sort` (`submitted_at:desc`; also created_at, updated_at, ch_from, rfi_no, status) -> `{ items, page, pageSize, total }`
  - `GET /api/v1/rfis/:id` (all) — dto plus `revisionChain` and `parent` (short dtos)
  - `GET /api/v1/rfis/:id/audit` (all) — `{ items: [{ id, action, field, oldValue, newValue, actor: { id, name }, requestId, at }] }`, newest first
- **DTO:** id, rfiNo, revision, displayNo, status, chFrom, chTo, chFromLabel, chToLabel, lengthM, package { id, code }, layer { code, name, seq }, description, raisedBy, assignedEngineer, decidedBy ({ id, name } or null), createdAt, updatedAt, submittedAt, scheduledAt, inspectedAt, decidedAt, inspectionNotes, rejectReason, parentRfiId, version. The short dto has the fields from id to lengthM.
- **Error codes:** 400 `VALIDATION_ERROR`, `UNKNOWN_LAYER`, `INVALID_TEXT` (NUL character); 403 `FORBIDDEN_ROLE`; 404 `NOT_FOUND`; 409 `NOT_EDITABLE`; 422 `OUT_OF_PACKAGE`
- **Audit helper usage** (`modules/audit/audit.service.js`), always with the transaction of the change:
  - `record(trx, { entity, entityId, action, field, oldValue, newValue, actorId, requestId })`, or an array
  - `recordChanges(trx, { entity, entityId, before, after, fields, actorId, requestId })` — one UPDATE row per changed field; returns the changed fields
  - `listAudit(trx, entity, entityId)`
- **Files added / changed:**
  - `apps/api/src/modules`: `rfi/{routes,controller,service,repo,schemas,mapper}`, `audit/{service,repo}`, `packages/packages.repo.js`, `layers/layers.repo.js`, `auth/auth.service.js` (uses `record`)
  - `apps/api/src`: `common/schemas.js` (chainage and id schemas), `common/errorHandler.js`, `app.js`
  - `apps/api/tests/integration`: `rfi.test.js`, `audit.test.js`
- **DB changes (migrations):** none
- **Tests:** 217 integration tests passing (95 new for RFIs and audit) — `npm run test:e2e`; 498 unit tests passing — `npm test`. Both also in a `node:20` container. Deliberate mistakes: all caught; one survived at first (audit row outside the transaction) and led to the tests that fail the commit.
- **How to verify manually:** with Docker and the seed data, `GET /api/v1/rfis` as contractor1 gives 59 RFIs, all PKG-1; as contractor2 9, all PKG-2.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - The repo returns rows joined with package, layer and people (`findById` etc.); `toDto(row)` and `toShortDto(row)` in `rfi.mapper.js` need nothing else. `insert`, `update` and `deleteById` return plain rows: read the row again before mapping.
  - `display_no` is built in SQL (one place, also used by the search).
  - `lockDraft` and `findVisible(trx, user, id, { forUpdate: true })` in `rfi.service.js` are the pattern for later writes. Every edit adds 1 to `version`.
  - Audit field names are column names (`layer_id`, `ch_from`); CREATE and DELETE hold the whole row. The seeded CREATE rows hold fewer fields (rfiNo, revision, chFrom, chTo). Phase 22 must show both.
  - Chainage in JSON: `chainageSchema`; in URLs: `chainageQuerySchema` (a "+" that was not encoded arrives as a space and is accepted).
  - Attachments (Phase 13) refer to RFIs: deleting a draft must then remove them first.
  - Tests that need a failing transaction: see `failOnAudit` and `failOnCommit` in `rfi.test.js`.

### Phase 11 — Submit: layer rule, overlap rule, numbering

- **Status:** done
- **Date:** 2026-12-01
- **Built:** submitting a draft, with the layer rule along the chainage, the overlap rule and race-safe RFI numbers.
- **API endpoints added:** `POST /api/v1/rfis/:id/submit` (CONTRACTOR of the package's company) — returns the dto
- **Algorithm** (`rfi.service.submit`, one transaction): lock the RFI row and check that it is visible; `assertTransition` (state machine); `checkLayerBelowApproved`; `checkNoOverlap`; take a number if `rfi_no` is null; update status, submitted_at, version, updated_at; audit STATUS_CHANGE `status` and UPDATE `rfi_no`.
  - Layer rule (`rules/layerRule.js`): ranges of the layer with seq - 1 that are APPROVED or PARTLY_APPROVED and reach into the stretch, then `gaps()`. EMB needs nothing below.
  - Overlap rule (`rules/overlapRule.js`): live RFIs of the same package and layer on the stretch, without this RFI. `rfis_no_overlap_live` is the safety net for races.
- **Messages:**
  - 422 `LAYER_NOT_READY` "GSB not approved on 10+500 to 10+700" (several gaps joined with ", "); `details: { layer, missing: [{ from, to, fromLabel, toLabel }] }`
  - 409 `OVERLAP` "WMM already requested on 10+200 to 10+400 by PKG-1/WMM/0007 (SUBMITTED)" (several joined with ", "); `details: { conflicts: [{ id, displayNo, from, to, fromLabel, toLabel, status }] }`
  - 409 `OVERLAP` "Another RFI on this stretch was submitted at the same time. Refresh and check." (from the constraint, no details)
  - 409 `INVALID_TRANSITION`, 403 `FORBIDDEN_ROLE`, 404 `NOT_FOUND`; 409 `CONCURRENT_CHANGE` for a database deadlock
- **Numbering** (`numbering.js`): one upsert on `rfi_number_seq` inside the transaction. The sequence row stays locked until the end, so concurrent submits wait and a refused one leaves no gap. Revisions keep their number.
- **Files added / changed:**
  - `apps/api/src/modules/rfi`: `rules/{layerRule,overlapRule,transitionRule}.js`, `numbering.js`, `rfi.{service,repo,controller,routes}.js`
  - `apps/api/src`: `modules/layers/layers.repo.js`, `common/errorHandler.js`, `db/seedHelpers.js` (uses `formatRfiNo`)
  - `apps/api/tests`: `integration/rfi.submit.test.js`, `unit/errorHandler.test.js`
- **DB changes (migrations):** none
- **Tests:** 271 integration tests passing (54 new) — `npm run test:e2e`; 499 unit tests passing (API 34, web 45, shared 420) — `npm test`. Both also in a `node:20` container. Race tests: two overlapping drafts, two overlapping revisions, the same draft twice, 10 submits for 10 numbers, and a submit blocked until the other transaction commits. A one-off stress run (120 rounds of 4 overlapping revisions) had exactly one winner each time and no deadlock.
- **How to verify manually:** with Docker and the seed data, contractor1 creates WMM 10+000 to 11+000 on PKG-1 and submits it: 422 "GSB not approved on 10+500 to 10+700".
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - For the next transitions reuse `findVisible(trx, user, id, { forUpdate: true })`, `assertTransition(from, to, role)` (throws the right error) and `auditContext`.
  - Partial approval and resubmission must also expect the OVERLAP error of the constraint.
  - The layer rule is checked once, on submit. Approved ranges are never taken back, so it stays true.
  - `formatRfiNo` is the only place that formats numbers.
  - Tests that submit need all layers: `Promise.all(LAYERS.map(({ code }) => getLayer(code)))`.

### Phase 12 — Workflow transitions, optimistic locking, resubmit

- **Status:** done
- **Date:** 2026-12-01
- **Built:** schedule, inspect, approve, reject and resubmit; one `applyTransition` for every status change (also submit); `allowedActions` on the detail endpoint.
- **API endpoints added** (all return the dto; `version` is the one the user saw):
  - `POST /api/v1/rfis/:id/schedule` (any ENGINEER of the package, becomes the assigned engineer) — `{ version, scheduledAt (ISO with Z or offset), note? }`
  - `POST /api/v1/rfis/:id/inspect` (assigned engineer) — `{ version, notes (5 to 2000) }`
  - `POST /api/v1/rfis/:id/approve` (assigned engineer) — `{ version, remarks? }`
  - `POST /api/v1/rfis/:id/reject` (assigned engineer) — `{ version, reason (5 to 2000) }`
  - `POST /api/v1/rfis/:id/resubmit` (CONTRACTOR of the company) — `{ version }`, 201 with the new draft
  - `GET /api/v1/rfis/:id` now has `allowedActions`; every dto has `scheduleNote` and `decisionRemarks`
- **applyTransition** (`rfi.service.js`): version check, state machine, extra checks, `UPDATE ... WHERE id AND version`, 0 rows = stale, audit STATUS_CHANGE plus one UPDATE per patched column that changed. The first version check makes the answer the same whether the other action finished long ago or is still running; the WHERE is what decides a real race.
- **STALE_RFI:** 409 "This RFI was already approved by Ravi Kumar at 01 Dec 2026, 14:02 IST. Refresh to see the latest."; `details: { currentStatus, currentVersion }`. Verbs: scheduled, inspected (by the assigned engineer), approved, rejected, partly approved (by who decided), otherwise "changed by someone else".
- **Resubmit rules:** the source must be REJECTED (409 `NOT_REJECTED`) and have no revision made from it (409 `ALREADY_RESUBMITTED`, names it). The new row has the same number, package, layer, range and description, the highest revision + 1, status DRAFT and `parent_rfi_id`; audit action RESUBMIT with the whole new row. The source is not changed. Deleting the draft makes the source free again.
- **allowedActions:** `allowedActions()` of the state machine, but nothing for engineers who are not assigned (SCHEDULED, INSPECTED); contractors also get `edit` and `delete` (DRAFT) and `resubmit` (REJECTED and not resubmitted yet).
- **Error codes added:** 400 `SCHEDULE_IN_PAST`; 403 `NOT_ASSIGNED`; 409 `STALE_RFI`, `NOT_REJECTED`, `ALREADY_RESUBMITTED`; 422 `REVISION_TARGET_FIXED` (a revision must keep its package and layer)
- **Files added / changed:**
  - `apps/api/src/modules/rfi`: `rfi.{service,repo,schemas,mapper,controller,routes,actions}.js`, `rules/{staleRule,assignmentRule}.js`
  - `packages/shared`: `src/time.js` (IST formatting, moved from the web app), `tests/time.test.js`; `apps/web/src/lib/format.js` re-exports it
  - `apps/api/tests`: `integration/rfi.workflow.test.js`, `rfi.submit.test.js`, `rfi.test.js`, `helpers/testDb.js` (`waitForBlockedQueries`)
- **DB changes (migrations):** `012_rfi_notes` — `rfis.schedule_note`, `rfis.decision_remarks`
- **Tests:** 352 integration tests passing (81 new) — `npm run test:e2e`; 503 unit tests passing (API 34, web 45, shared 424) — `npm test`. Both also in a `node:20` container. Deliberate mistakes in the locking and rules were caught; removing the role check of a route alone is not noticed, because the state machine refuses the role with the same 403.
- **How to verify manually:** with Docker and the seed data, log in twice as engineer1 and approve one INSPECTED RFI from both: one 200, one 409 STALE_RFI (commands in the phase's chat message).
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - New status changes: use `act(...)` or `applyTransition(...)`; never update `status` in another way. `repo.update` is gone, use `repo.updateVersion`.
  - Partial approval: patch `ch_to`/`ch_from` in the same `applyTransition`, so the range shrinks and the status changes in one UPDATE. Leftovers need `lockRevisions` before taking revision numbers, as in `nextRevision`.
  - Leftover rows have the original as parent; "already resubmitted" therefore looks for a row whose parent is the rejected row, not for any newer revision.
  - Submit has no version in its body (it locks the row). Its audit now also has `submitted_at`.
  - `allowedActions` already lists `partialApprove` for the assigned engineer; the endpoint comes in Phase 13.

### Phase 13 — Partial approval + attachments

- **Status:** done
- **Date:** 2026-12-01
- **Built:** partial approval that splits an RFI, and file attachments with access checks.
- **API endpoints added:**
  - `POST /api/v1/rfis/:id/partial-approve` (assigned ENGINEER) — `{ version, approvedFrom, approvedTo, reason (5 to 2000) }` -> `{ approved: dto, remainders: [dto] }`
  - `GET /api/v1/rfis/:id/attachments` — `{ items: [{ id, originalName, mime, sizeBytes, uploadedBy, uploadedAt }], canUpload }`
  - `POST /api/v1/rfis/:id/attachments` — multipart, field `files`, 201 `{ items }`
  - `GET /api/v1/attachments/:attachmentId/download` — the file, inline
  - `DELETE /api/v1/attachments/:attachmentId` — 204
- **Split algorithm** (`rfi.partial.service.js`, one transaction): lock all revisions of the number; `applyTransition` to PARTLY_APPROVED with the smaller range (stale version, role, assignment and range are checked there); `subtract([whole], [approved])` gives 1 or 2 pieces; insert one REJECTED revision per piece in chainage order; audit. The original keeps its id, number and revision and stands for the approved part.
- **Revision numbering of remainders:** highest revision of the number + 1, then + 1 per piece (`nextRevisionNo`). `parent_rfi_id` is the split RFI. A remainder inherits number, package, layer, description, raiser, assigned engineer, submitted, scheduled and inspected times and the inspection notes; its reason is the one given. It is resubmitted like any rejected RFI.
- **Audit:** on the original STATUS_CHANGE, UPDATE `ch_from`/`ch_to`/`decided_at`/`decided_by` and SPLIT (old range, approved range, remainders); on each remainder SPLIT_REMAINDER with the whole row. Attachments: CREATE and DELETE with field `attachment` in the trail of the RFI.
- **Attachment rules:** up to 5 files per upload, 10 MB each, JPEG, PNG or PDF. Type, extension and first bytes must all fit. Contractor of the company while DRAFT or SUBMITTED; assigned engineer while SCHEDULED or INSPECTED; PM and ADMIN never. Deleting: only the uploader, only while they may still upload. Stored in `UPLOAD_DIR` as UUID + extension; the folder is not served. A failed upload removes its files; deleting a draft deletes its attachments.
- **Error codes added:** 422 `INVALID_PARTIAL`; 400 `FILE_TYPE`, `INVALID_UPLOAD` (too many files, other field, broken body), `NO_FILES`; 413 `FILE_TOO_LARGE`; 409 `ATTACHMENTS_CLOSED`; 403 `NOT_UPLOADER`; 404 `FILE_MISSING`
- **Files added / changed:**
  - `apps/api/src/modules/rfi`: `rfi.partial.service.js`, `rfi.access.js` (`findVisible`, `auditContext`), `rules/partialRule.js`, `numbering.js`, `rfi.{service,schemas,controller,routes}.js`
  - `apps/api/src/modules/attachments`: `attachments.{routes,controller,service,repo}.js`, `attachmentRule.js`, `fileTypes.js`, `storage.js`, `upload.js`
  - `apps/api`: `src/app.js`, `package.json` (`multer`), `tests/setupEnv.js` (`UPLOAD_DIR`), `tests/integration/{rfi.partial,attachments}.test.js`
  - `apps/web/nginx.conf` (upload limit 55 MB, was 12 MB), `package-lock.json`
- **DB changes (migrations):** none
- **Tests:** 434 integration tests passing (82 new) — `npm run test:e2e`; 503 unit tests passing — `npm test`. Both also in a `node:20` container. Deliberate mistakes were caught; one survived at first (no lock when two revisions of one number are split at once) and led to a new test.
- **How to verify manually:** with Docker and the seed data, take an INSPECTED RFI as engineer1 and approve a part of it (commands in the phase's chat message).
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Progress counts `ch_from` to `ch_to` of APPROVED and PARTLY_APPROVED rows; a PARTLY_APPROVED row already has the smaller range. Do not subtract remainders.
  - Panel example (API level): WMM 10+000 to 10+500 partly approved on 10+000 to 10+300 gives 300 m; the km figure itself comes in Phase 14.
  - Downloads need the Authorization header: the web app must fetch them as a blob, a plain link does not work.
  - `attachmentRoutes` is mounted before `/rfis` and has its own full paths.
  - Attachments do not change the RFI's version.
  - Lock order when several revisions matter: `lockRevisions` first, then single rows.
  - Deliberate-mistake runs: use a copy outside the repo with a time limit. One run that hung left a broken line in the working tree for a while (restored and verified).

### Fix — package code format

- **Status:** done
- **Date:** 2026-12-01
- **Built:** package codes and RFI numbers follow the assignment (`PKG-1`, `PKG-1/GSB/0042/R1`). Before, they had no hyphen. The older entries of this file now show the new codes too.
- **Files added / changed:**
  - `apps/api/src/db`: `migrations/013_package_codes.js`, `seeds/02` to `05`
  - `apps/api/src/modules/rfi`: comments in `numbering.js` and `rfi.repo.js`. No other code needed a change: numbers are built from the package code, nothing parses or splits them, and URLs use ids
  - `apps/api/tests`: `helpers/factories.js`, the codes in all integration tests, `integration/packageCodes.test.js` (migration), a numbering test in `rfi.workflow.test.js`, a format check in `seed.test.js`
- **DB changes (migrations):** `013_package_codes` — renames the two package codes and the prefix of their RFI numbers, only as a whole prefix before "/"; does nothing on an empty database; `down()` reverses it. The audit log is append-only and keeps the old numbers in old entries.
- **API endpoints added:** none
- **Tests:** 437 integration tests passing (3 new) — `npm run test:e2e`; 503 unit tests passing — `npm test`. Both also in a `node:20` container. Also upgraded a seeded database of the previous commit in Docker: codes and numbers renamed, all else unchanged.
- **How to verify manually:** `docker compose up --build -d`, then `docker compose exec db psql -U rfi -c "select code from packages"`.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Package codes contain a hyphen. Do not split on "-" and use `[A-Z0-9-]+` in patterns: strip image names such as `PKG-1-strip-<date>.png` (Phase 21) and the CSV plan upload (Phase 15).
  - In a seed or object literal the code needs quotes as a key: `'PKG-1': ...`.

### Phase 14 — Progress + strip APIs + panel scenario test

- **Status:** done
- **Date:** 2026-12-01
- **Built:** km done per layer, strip-view data, and the panel scenario as one test through the HTTP API.
- **API endpoints added** (every role, for packages they can see; otherwise 404):
  - `GET /api/v1/packages/:id/progress?asOn=YYYY-MM-DD` — `{ packageId, asOn, layers: [{ layer: { code, name, seq }, doneM, doneKm, percent }] }`
  - `GET /api/v1/packages/:id/strip` — `{ packageId, layers: [{ layer, segments: [{ from, to, fromLabel, toLabel, status, rfiIds }] }] }`
  - `GET /api/v1/packages/:id/strip/rfis?layer=GSB&from=10+000&to=10+500` — `{ items: [dto] }`, all RFIs on the stretch except drafts, newest first
- **Progress:** `totalLength` of the APPROVED and PARTLY_APPROVED ranges per layer. `asOn` is an IST day, included (`decided_at` before its end). `doneKm` has up to 3 decimals, `percent` (of the package length) 1.
- **Strip algorithm** (`modules/progress/segments.js`, pure): cut the package at every end of every RFI of the layer (`splitAt`), choose one status per piece, merge neighbours with the same status and collect their RFI ids. The segments always cover the whole package.
- **Priority order:** APPROVED (also PARTLY_APPROVED) > UNDER_INSPECTION (SUBMITTED, SCHEDULED, INSPECTED) > REJECTED > NOT_STARTED. Drafts never show. `STRIP_STATUS` is in `@rfi/shared`.
- **Performance:** one query for all layers (plus package and layers); 20 km x 6 layers is small, no caching needed. With the seed data both endpoints answer in under 30 ms.
- **Panel test** (`tests/integration/panelScenario.e2e.test.js`), run just it with `npm run test:panel`; it prints one `[PASS] Step n` line each:
  1. GSB approved on 10+000-10+500 and 10+700-11+000, hole between (strip)
  2. WMM 10+000-11+000 -> 422 "GSB not approved on 10+500 to 10+700"
  3. WMM 10+000-10+500 -> submitted as PKG-1/WMM/0001, scheduled, inspected
  4. Partly approved 10+000-10+300; R1 rejected on the rest
  5. WMM km done = 0.3
  6. Two approvals of one inspected RFI at once -> one 200, one 409 STALE_RFI
- **Files added / changed:**
  - `apps/api/src/modules`: `progress/{progress.routes,progress.controller,progress.service,progress.repo,progress.schemas,strip.service,segments}.js`, `layers/{layers.service,layers.repo}.js`, `rfi/{rfi.repo,rfi.service}.js`
  - `apps/api/src/app.js`; `packages/shared/src/{constants,time}.js` (`STRIP_STATUS`, `endOfDayIST`)
  - Tests: `apps/api/tests/unit/segments.test.js`, `apps/api/tests/integration/{progress,panelScenario.e2e}.test.js`, `packages/shared/tests/time.test.js`
  - Root and `apps/api`: `package.json` (`test:panel`)
- **DB changes (migrations):** none
- **Tests:** 484 integration tests passing (47 new) — `npm run test:e2e`; 525 unit tests passing (API 53, web 45, shared 427) — `npm test`. All also in a `node:20` container. Nine deliberate mistakes (in an isolated copy) were all caught.
- **How to verify manually:** with Docker and the seed data, `GET /api/v1/packages/1/strip` shows GSB 10+500 to 10+700 as NOT_STARTED.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - `kmDone(trx, { packageId, asOn })` is the one source of progress; planned vs actual (Phase 15) should call it or `findApprovedRanges` with `decidedBefore`.
  - `rfiIds` of a segment lists every RFI on it, also those that did not decide its status.
  - Knex: pass column lists as `...columns` when mixed with single columns in `select`; a nested array is an SQL error.
  - PKG-1 = panel package (WMM/DBM/BC empty), PKG-2 = realistic data. The panel test runs on the full demo data, like the live demo.

### Reseed — PKG-1 for the panel, PKG-2 realistic

- **Status:** done
- **Date:** 2026-12-01
- **Built:** PKG-1 = panel package (WMM/DBM/BC empty), PKG-2 = realistic data. The live demo now shows WMM 0 -> 0.3 on PKG-1, the same as the panel test.
- **Seed data now:** 82 RFIs (46 on PKG-1, 36 on PKG-2)
  - PKG-1: EMB 12, SG 12, GSB 5.1 km done; EMB, SG and GSB data, panel set-up, idle, waiting, rejected, resubmitted and partly approved examples as before
  - PKG-2: EMB 9, SG 7, GSB 5, WMM 3, DBM 1.5, BC 0.5 km done; the WMM rejected and resubmitted example (3+000 to 3+500), a scheduled DBM and a BC draft moved here. All by engineer1, the only engineer of PKG-2
- **Plans:** PKG-1 on track for EMB and SG, behind for GSB, upper layers planned from next month on. PKG-2 has all six layers: on track for EMB, behind for GSB, ahead for BC.
- **Idle:** PKG-1 SG 5+000 to 6+000 and GSB 0+000 to 3+000 (all its older GSB, because there is no WMM; 2+000 to 2+500 at 35 days is part of it). PKG-2 none.
- **Files added / changed:** `apps/api/src/db/seeds/{04_rfis_realistic,05_monthly_plans}.js`, `apps/api/tests/integration/{seed,panelScenario.e2e}.test.js`
- **API endpoints added:** none
- **DB changes (migrations):** none. Seeds only fill an empty database: use `docker compose down -v` to get the new data.
- **Tests:** 490 integration tests passing (6 new) — `npm run test:e2e`; 525 unit tests passing — `npm test`. Both also in a `node:20` container. The seed test checks that PKG-1 has no WMM, DBM or BC, and that every live RFI of both packages lies on ground the layer below has approved. Five of six deliberate seed mistakes were caught; the sixth was still valid data.
- **How to verify manually:** `docker compose down -v && docker compose up --build -d`, then the progress of PKG-1 before and after the panel steps.
- **Known issues / TODO carried forward:** once, `npm test` reported "no tests" for the web app on the dev machine while it was busy; it passed on every later run and in the container.
- **Notes for next chat:** the panel numbers start at PKG-1/WMM/0001.

### Phase 15 — Planned vs actual, stuck stretches, plan upload

- **Status:** done
- **Date:** 2026-12-01
- **Built:** the PM's management view: planned vs actual with days behind, idle stretches and waiting RFIs, and the monthly plan upload. Also removed a rare deadlock between submits (Phase 11).
- **API endpoints added:**
  - `GET /api/v1/packages/:id/planned-vs-actual` (PM, ADMIN, ENGINEER) — `{ packageId, today, layers: [{ layer, points: [{ month, plannedKm, plannedCumKm, actualCumKm }], todayPlannedKm, todayActualKm, daysBehind, status }] }`
  - `GET /api/v1/packages/:id/stuck` (PM, ADMIN, ENGINEER) — `{ packageId, idleDays, waitingHours, idle: [{ layer, nextLayer, from, to, fromLabel, toLabel, approvedOn, daysIdle }], waiting: [{ id, displayNo, layer, from, to, fromLabel, toLabel, status, submittedAt, scheduledAt, hoursWaiting, assignedEngineer }] }`
  - `POST /api/v1/plans/upload` (PM, ADMIN) — multipart CSV in the field `file` (1 MB), or JSON `{ rows: [{ package, layer, month, plannedKm }] }` -> `{ inserted, updated, unchanged }`
  - `GET /api/v1/plans?packageId=&month=YYYY-MM` (PM, ADMIN, ENGINEER) — `{ items: [{ id, package, layer, month, plannedKm, uploadedBy, uploadedAt }] }`
- **Formulas** (`modules/progress/planMath.js`, pure, in metres and IST days):
  - Cumulative plan: running sum of the months; months without a row count 0. Actual at a month: merged approved length decided before the end of that month in IST; null for future months.
  - Plan inside a month: grows evenly; planned at a day = sum before + month x (day / days of the month).
  - `daysBehind` = today - D, D = the day the plan reaches today's actual, rounded up to a whole day. Positive = behind, 0 = on track, negative = ahead.
  - Flat parts of a plan (months with 0): equal to today's plan is on track; when behind, D is the end of the flat part; when ahead, D is the first day the plan gets there.
  - Status: BEHIND, ON_TRACK, AHEAD; AHEAD_OF_PLAN (more done than the whole plan) and NO_PLAN (no rows) with `daysBehind` null.
  - Months: from the first plan month or approval of the package to the last plan month, the same for all layers; without a plan until the current month.
- **Stuck:** idle = approved at least `STUCK_IDLE_DAYS` ago, minus every range of the next layer with any RFI except drafts; neighbouring pieces are joined and dated by their latest approval; BC is never idle. Waiting = SUBMITTED or SCHEDULED and submitted at least `WAITING_HOURS` ago.
- **Config keys:** `STUCK_IDLE_DAYS` (30), `WAITING_HOURS` (48)
- **CSV format:** header exactly `package,layer,month,planned_km`; month `YYYY-MM` (2000 to 2099); planned_km 0 to 99999.999 with at most 3 decimals, plain digits; no quotes; cells trimmed, blank lines skipped, CRLF and the byte order mark of Excel are fine; at most 5000 rows.
- **Error codes added:** 422 `PLAN_INVALID` with `details.rows = [{ line, errors }]`, nothing saved (a package that is not visible looks like one that does not exist); 413 `FILE_TOO_LARGE`, 400 `INVALID_UPLOAD`
- **Audit:** entity `plan`, id of the plan row; CREATE with package, layer, month and km, UPDATE `planned_km` old -> new. Unchanged values write nothing.
- **Submit fix:** submits of the same package and layer now wait for each other (`repo.lockSubmits`, an advisory lock). Before, two overlapping revisions could deadlock (3 of 1000 races under load): still one winner, but the loser waited a second and got CONCURRENT_CHANGE. Now it gets the OVERLAP message with the RFI in the way; 1000 races without a deadlock.
- **Files added / changed:**
  - `apps/api/src/modules/progress`: `planMath.js`, `plannedVsActual.service.js`, `stuck.service.js`, `progress.{repo,controller,routes}.js`
  - `apps/api/src/modules/plans`: `plans.{routes,controller,service,repo,schemas}.js`, `planCsv.js`, `planRules.js`
  - `apps/api/src`: `common/uploadErrors.js` (shared by both uploads), `modules/attachments/upload.js`, `modules/rfi/{rfi.repo,rfi.service}.js`, `modules/rfi/rules/overlapRule.js`, `app.js`, `db/seeds/05_monthly_plans.js`
  - `packages/shared/src`: `months.js`, `time.js` (`toDateIST`)
  - Tests: `apps/api/tests/unit/{planMath,planCsv}.test.js`, `apps/api/tests/integration/{plans,management,rfi.submit}.test.js`, `packages/shared/tests/months.test.js`
- **DB changes (migrations):** none
- **Seeds:** the EMB plans now equal what is approved and plan nothing in the current month, so EMB shows ON_TRACK on every day of it.
- **Tests:** 557 integration tests passing (67 new) — `npm run test:e2e`; 626 unit tests passing (API 135, web 45, shared 446) — `npm test`. Both also in a `node:20` container. Deliberate mistakes (isolated copy): all caught; two survived at first and led to new tests.
- **How to verify manually:** with Docker and the seed data as pm@demo.com: PKG-1 GSB BEHIND, PKG-2 BC AHEAD; `/stuck` of PKG-1 lists SG 5+000 to 6+000 and GSB 0+000 to 3+000 (idle) and three waiting RFIs.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - JSON rows use `plannedKm`, the CSV column is `planned_km`. `line` counts JSON rows from 1.
  - `@rfi/shared` has month helpers (`monthOf`, `addMonths`, `listMonths`, `daysInMonth`, `endOfMonthIST`) for the charts.
  - For another upload use `withUploadErrors(multer(...), { maxMb, hint })`.
  - `findApprovedRanges` also returns `decidedAt`; `decidedBy` includes the moment, `decidedBefore` does not.

### Phase 16 — Admin APIs, lookups, audit viewer, demo reset

- **Status:** done
- **Date:** 2026-12-01
- **Built:** lookups, the dashboard summary, the admin APIs with audit, the audit viewer and the demo reset. The backend is complete; see "API reference".
- **API endpoints added:** 4 lookups, `GET /packages/:id/summary`, 16 admin endpoints (all in "API reference")
- **Answers:**
  - layer `{ id, code, name, seq, curingHours }`; package `{ id, code, name, startCh, endCh, startChLabel, endChLabel, lengthM, contractorCompany }`; engineer `{ id, name }`; company `{ id, name, type }`
  - admin user `{ id, name, email, role, active, company, packages: [{ id, code }] }`; creating one gives `{ user, temporaryPassword }`
  - audit row `{ entity, entityId, id, action, field, oldValue, newValue, actor, requestId, at }`
  - summary `{ packageId, openRfis: { SUBMITTED, SCHEDULED, INSPECTED }, overdueCount, rejectedAwaitingResubmit, approvedThisWeek }`
- **Error codes added:** 409 `COMPANY_IN_USE` (type fixed), `PACKAGE_HAS_RFIS` (code and contractor fixed), `RFIS_OUTSIDE` (`details: { count, rfis }`), `LAYERS_FIXED`, `CANNOT_DEACTIVATE_SELF`, `CANNOT_CHANGE_OWN_ROLE`; 422 `NOT_A_CONTRACTOR`, `COMPANY_ROLE_MISMATCH`; 400 `UNKNOWN_COMPANY`, `UNKNOWN_PACKAGE`. `DUPLICATE` now says what is taken.
- **Audit:** entities `company`, `package`, `layer`, `user` (next to `rfi`, `plan`); assignments are one UPDATE of `packages` with codes; RESET_PASSWORD has no values. Passwords and hashes are never logged.
- **Demo reset** (`modules/admin/demo.service.js`), for demos only: in one transaction lock all tables, `DROP SCHEMA public CASCADE`, migrate, seed; then remove the uploaded files. Other requests wait and go on with the new data; if it fails the old data stays. About 2 s. Ids are the same again, so logged-in demo users stay logged in. The audit log of before is gone.
- **Files added / changed:**
  - `apps/api/src/modules`: `admin/*`, `lookups/*`, `companies/*`, `packages/packages.service.js`, `layers/layers.service.js`, `users/users.admin.service.js`, `progress/summary.service.js`, `audit/auditedWrites.js`, and the repos of packages, layers, users, rfi and audit
  - `apps/api/src/common`: `passwords.js`, `sql.js`, `schemas.js`, `errors.js` (`validationError`), `errorHandler.js`; `app.js`; `db/seeds/01_companies_users.js`
  - `packages/shared/src/time.js` (`startOfDayIST`, `startOfWeekIST`)
  - Tests: `apps/api/tests/integration/{lookups,admin,resetDemo}.test.js`
- **DB changes (migrations):** none
- **Tests:** 658 integration tests passing (101 new) — `npm run test:e2e` (about 2 minutes); 632 unit tests passing (API 136, web 45, shared 451) — `npm test`. Both also in a `node:20` container. Thirteen deliberate mistakes (isolated copy) were all caught. A stress run showed that the first version of the reset could deadlock with reads (2 of 24 resets, 23 of 113 reads got 409); now all tables are locked at once without waiting: 24 resets and 219 reads without an error.
- **How to verify manually:** with Docker as admin@demo.com: create a user, log in with the temporary password, then `POST /admin/reset-demo` with `{ "confirm": "RESET" }`.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Backend complete; frontend phases must only use endpoints in API reference.
  - `insertAudited` and `updateAudited` (`audit/auditedWrites.js`) are the way to write simple tables with audit.
  - The web app cannot see whether DEMO_MODE is on; the reset answers 404 when it is off.
  - Integration tests that need another config set `process.env` before importing the app dynamically, as in `resetDemo.test.js`.

### Phase 17 — Auth, layout, shared components

- **Status:** done
- **Date:** 2026-12-02
- **Built:** login and session, the app shell with navigation per role and package switcher, and the shared UI and chainage components. The pages themselves are still placeholders.
- **Endpoints used:** `/auth/login`, `/auth/refresh`, `/auth/logout`, `/me`, `/packages`, `/layers`
- **Routes** (`src/routes.js`, with roles): `/login` (public); all roles `/rfis`, `/rfis/:id`, `/strip`; CONTRACTOR `/rfis/new`; ENGINEER `/queue`; PM, ADMIN `/dashboard`, `/plans`; ENGINEER, PM, ADMIN `/stuck`; ADMIN `/admin/users`, `/admin/packages`, `/admin/layers`, `/admin/audit`. `/` and `/admin` lead to the home page of the role; anything else is NotFound.
- **Session behaviour:**
  - The access token is only in memory. On start `/auth/refresh` restores the session from the cookie, behind a full-page loader; if the server cannot be reached there is a "Try again" page.
  - On TOKEN_EXPIRED the client refreshes once (shared by requests at the same time) and repeats the request once. If there is no valid cookie the session ends with "Session expired. Please log in again." on the login page. UNAUTHENTICATED and ACCOUNT_DISABLED end it with the message of the API.
  - After the login the user gets the page that was asked for, if the role may open it, otherwise the home page of the role; after a logout always the home page. All cached data is dropped when the user changes.
  - `?pkg=PKG-1` holds the selected package; links of the sidebar keep it, a package that is not visible is replaced by the first one.
- **Demo accounts:** shown when `VITE_DEMO_MODE` is "true" at build time: on with `npm run dev` (`apps/web/.env.development`), in Docker it follows `DEMO_MODE`. A build without it does not contain them.
- **Hooks and providers:** `useAuth()` (user, notice, login, logout, hasRole), `usePackage()` (packages, selected, select), `useToast()` (success, error, info), `useMe`, `usePackages`, `useLayers`, `ProtectedRoute({ roles })`
- **Components** (`src/components`):
  - ui: Button (primary, secondary, danger, ghost, loading); Input, Select, Textarea (`inputs.jsx`); Field (label, hint, error around one control); Modal (focus trap, Esc); ConfirmDialog; ToastProvider; Alert (error, warning, success, info); ErrorBanner (message, Refresh for STALE_RFI); Badge; StatusChip (RFI status); LayerBadge; DataTable (sortable headers, row click, loading, empty); Pagination; EmptyState; SkeletonRows; PageHeader; Icon; Spinner; FullPageLoader; FullPageError
  - chainage: ChainageInput (km+m text, metres in and out); ChainageRangeInput (two of them, order, length)
  - layout: AppLayout, Sidebar, TopBar, `navigation.js`
- **Files added / changed:**
  - `apps/web/src`: `api/{client,session}.js`, `api/hooks/*`, `auth/*`, `packages/*`, `components/*`, `pages/login/*`, `pages/{Forbidden,NotFound,Placeholder}.jsx`, `routes.js`, `lib/roles.js`, `App.jsx`, `main.jsx`, `index.css`; removed `pages/Home.jsx`
  - `apps/web`: `.env.development`, `tailwind.config.js` (brand colour), `Dockerfile` (`VITE_DEMO_MODE`); root: `docker-compose.yml`, `eslint.config.js`
  - `apps/web/tests`: `App`, `api/refresh`, `auth/ProtectedRoute`, `components/{chainage,ui}`, `helpers/renderApp.jsx`
- **API endpoints added:** none
- **DB changes (migrations):** none
- **Tests:** 175 web tests passing (130 more than before), 762 unit tests in all — `npm test`; 658 integration tests unchanged — `npm run test:e2e`. All in a `node:20` container. Ten deliberate mistakes (isolated copy): nine caught, the tenth led to a new test. Also checked in a browser with Docker: all five demo accounts, reload, package switcher, 403, login limit, phone width.
- **How to verify manually:** `docker compose up --build -d`, open http://localhost:3000 and use the demo accounts (at most 5 logins per minute).
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Replace a page in `PAGES` in `App.jsx`; roles stay in `routes.js`, sidebar items in `components/layout/navigation.js`.
  - Use `usePackage().selected` for the package of a page (null while loading and for users without one).
  - `apiFetch` sends JSON only. Attachments need FormData and blobs (Phase 18).
  - ChainageInput cannot be emptied by setting the value to null from outside (null also means "not valid yet"); to reset a form give it a new `key`.
  - Tests render the whole app with `renderApp(path)` and answer the API with `mockApi({ 'GET /me': [200, user] })`; `sessionOf(user)` is the minimum.
  - The old "API: ok" page is gone; `/health` still exists.

### Phase 18 — Contractor screens

- **Status:** done
- **Date:** 2026-12-02
- **Built:** a contractor can do the whole job in the UI: list, create, edit, submit, see why a submit was refused, attach files, delete drafts, resubmit rejected RFIs, read the history.
- **Pages and routes:**
  - `/rfis` — "My RFIs" for contractors, "All RFIs" for everyone else (same page, to be reused)
  - `/rfis/new` and `/rfis/:id/edit` (new route) — CONTRACTOR
  - `/rfis/:id` — all roles; this phase has the contractor's actions only
- **List:** filters, order and page are in the address (`layer`, `status` comma list, `from`, `to`, `q`, `page`, `sort`), next to `pkg`. Filters replace the address; "Clear filters" and the sidebar link are new history entries and reset the inputs. Default order: action needed first, then newest submit.
- **Form:** "Save & submit" on a new RFI is create -> upload -> submit. If something fails after the create, the user goes on with the edit page of that draft, which shows the error (via the navigation state), so a second draft cannot be created by accident. On the edit page it is PUT -> upload -> submit. Package and layer are fixed for revisions. The warning about unsaved changes covers links of the app and closing the tab.
- **Refusals:** LAYER_NOT_READY = message and MiniStrip; OVERLAP = message and links; OUT_OF_PACKAGE at From or To; VALIDATION_ERROR and UNKNOWN_LAYER at their field; anything else above the form. Also shown when Submit on the detail page is refused.
- **Components added:**
  - ui: Card (titled section), ButtonLink (link that looks like a Button), `buttonClass.js`; Badge tone `danger`; Icon `file`
  - chainage: MiniStrip (`range`, `missing`, `layer` code)
  - files: FilePicker (previews, checks of `lib/files.js`: 5 files, 10 MB, JPEG/PNG/PDF)
  - pages/rfis: `list/*` (RfiFilters, rfiColumns, useRfiFilters), `form/*` (RfiForm, StretchRefusal, UnsavedChanges, formErrors), `detail/*` (RfiActions, DetailsCard, AttachmentsCard, RevisionChain, AuditTimeline, RfiNotFound)
  - lib: `rfiStatus.js` (STATUS_LABELS, isOpen), `files.js`, `auditText.js` (describeAudit)
- **API of the web app:** `api/rfis.js` (calls), `api/hooks/useRfis.js` (`useRfiList`, `useRfi`, `useRfiAudit`, `useAttachments`, `useRfiMutation`, `rfiKeys`). `apiFetch` now also sends FormData and returns a Blob with `asBlob`.
- **Router:** the app now uses a data router (`createBrowserRouter` with one `*` route around the old `<Routes>`), because `useBlocker` needs it.
- **API endpoints added:** none. `GET /rfis` was extended: field `actionNeeded` (rejected and no revision made from it yet; also in `GET /rfis/:id`) and sort column `action_needed`.
- **DB changes (migrations):** none
- **Tests:** 275 web tests (100 more than before), 862 unit tests in all (API 136, web 275, shared 451) — `npm test`; 659 integration tests (1 new) — `npm run test:e2e`. Also in a `node:20` container. 32 deliberate mistakes (isolated copy): 30 caught, the other two led to better tests and are caught now. Walked through in a browser with Docker, also at phone width.
- **How to verify manually:** with Docker as contractor1: New RFI, WMM 10+000 to 11+000, "Save & submit" -> "GSB not approved on 10+500 to 10+700" and a bar that is red there; change To to 10+500 -> "Submitted as PKG-1/WMM/0001". Open PKG-1/EMB/0015 (first in the list) -> Resubmit -> banner with the reason -> edit -> "Save & submit" -> Revisions shows R0 and R1. Add a photo and a PDF, click their names.
- **Known UI issues:**
  - On phones the table scrolls sideways inside its frame.
  - Seeded RFIs have only a "created" entry in their history, because the seed writes no more.
  - Files are only checked by name, type and size before the upload; if the API refuses the content of a file on a new RFI, the draft is saved and the files must be chosen again on the edit page.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Engineer actions: add entries to `ACTIONS` in `pages/rfis/detail/RfiActions.jsx` (key = action of `allowedActions`); `onError` shows the error, STALE_RFI gets Refresh.
  - Use `useRfiMutation({ mutationFn, onSuccess, onError })` and give the callbacks to the hook, not to `mutate`: after the refetch the button may be gone, and then callbacks of `mutate` are not called.
  - The list needs no change for other roles; link to it with filters, for example `/rfis?status=SUBMITTED`.
  - `AttachmentsCard` with children shows them instead of its own upload.
  - Tests: `tests/helpers/rfis.js` (`makeRfi`, `makeDraft`, `answersFor`, `writesOf`, `bodyOf`, `makeFile`). Waiting is allowed 5 s per query and 20 s per test, for slow machines.

### Phase 19 — Engineer screens and decisions

- **Status:** done
- **Date:** 2026-12-02
- **Built:** the engineer's inspection queue, and dialogs to schedule, inspect, approve, reject and partly approve, shared by the queue and the RFI page. When another person changed the RFI first, the dialog closes and a friendly message says who did what and when.
- **Screens:**
  - `/queue` (ENGINEER), tabs with counts: "To schedule" (SUBMITTED of the package), "Scheduled" (SCHEDULED assigned to me; parts Overdue / Today / Upcoming by the IST day of the visit), "To decide" (INSPECTED assigned to me). Columns: RFI no, layer, chainage, contractor (company and person), submitted, waiting time, site visit (Scheduled only), and a button: Schedule / Inspect / Decide. Overdue rows have a red line on the left and an "Overdue" badge and come first. Tab and page are in the address (`?tab=scheduled&page=2`).
  - `/rfis/:id`: the engineer buttons of `allowedActions` next to the contractor ones; "Assigned engineer", site visit, note and inspection notes in Details.
- **Dialogs** (`src/components/rfi/`): ActionDialog (form, Cancel, submit with loading, errors of the API inside), ScheduleDialog (date and time in IST, default tomorrow 10:00, past times refused), InspectDialog (notes of at least 5 characters, photos uploaded after the inspection), ApproveDialog (summary, remarks), RejectDialog (reason of at least 5 characters), PartialApproveDialog (bar with two handles that snap to 10 m and move with the arrow keys, From and To inputs kept in sync, live preview "10+000 to 10+300 will be approved. 10+300 to 10+500 becomes R1 for the contractor.", submit disabled with the reason for a whole, reversed or outside selection), DecideDialog (the queue's "Decide": Approve, Partly approve or Reject). All send the version the user saw.
- **Stale handling:** `useEngineerActions()` opens the dialogs and runs them. 409 (STALE_RFI and other conflicts), 403 (NOT_ASSIGNED) and 404 close the dialog, show the server message in an ErrorBanner (Refresh for STALE_RFI) and reload the RFI and the queue. Other errors stay in the dialog. After a success: toast, reload, and after a partial approval the new revisions as links.
- **Components added:** chainage/RangeSelector; DataTable `rowClassName`; lib `istTime.js` (IST input text), `partial.js` (findPartProblem, describePartial).
- **API endpoints added:** none. `GET /rfis` was extended: `assignedTo=me`, field `overdue` (SUBMITTED or SCHEDULED, submitted at least WAITING_HOURS ago; also in `GET /rfis/:id`) and sort `overdue:desc` (overdue first, then oldest submit).
- **DB changes (migrations):** none
- **Tests:** 327 web tests (52 new), 914 unit tests in all (API 136, web 327, shared 451) — `npm test`; 662 integration tests (3 new) — `npm run test:e2e`. Also in a `node:20` container. 30 deliberate mistakes (copy outside OneDrive): 28 caught, the other two led to new tests and are caught now. Walked through in a browser with Docker: schedule, inspect with a photo, partial approval by dragging, and two engineer1 sessions approving the same RFI 18 ms apart.
- **How to verify manually:** with Docker and the seed data: as contractor1 create and submit WMM 10+000 to 10+500 on PKG-1. As engineer1, "Inspection queue" -> Schedule (tomorrow is suggested) -> tab "Scheduled" -> Inspect -> open the RFI -> Partly approve -> drag or type To 10+300 -> reason -> "Approve part": the page shows the link PKG-1/WMM/0001/R1 for 10+300 to 10+500. For two sessions use two browsers (or a normal and a private window) as engineer1, open PKG-1/EMB/0017 in both, open Approve in both, confirm in both: one gets "approved", the other "This RFI was already approved by Ravi Kumar at … Refresh to see the latest."
- **Known UI issues:**
  - The queue does not reload by itself; changes by others appear after an action, a reload or when the window gets the focus again.
  - Closing a dialog by clicking beside it drops what was typed.
  - On phones the queue table scrolls sideways inside its frame.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Any page can offer the engineer actions with `const actions = useEngineerActions()`: call `actions.open('approve', rfi)` and render `actions.dialog` and `actions.notices`.
  - Queue lists come from `useQueries` with `rfiListQuery(query)` (exported from `api/hooks/useRfis.js`).
  - A dialog's `onSubmit` returns the request, or nothing when the dialog shows a problem of its own.
  - Tests: `tests/pages/engineerActions.test.jsx` and `queue.test.jsx`; jsdom has no PointerEvent, `tests/setup.js` adds a stand-in.
  - Dev machine: run the integration tests with `TESTCONTAINERS_HOST_OVERRIDE=127.0.0.1` (see Open issues).

### Phase 20 — PM dashboard + planned vs actual

- **Status:** done
- **Date:** 2026-12-02
- **Built:** the dashboard of a package for PM and admin: km done per layer against the plan, RFIs that need attention, and planned vs actual charts, all as on a chosen day.
- **Dashboard sections** (`/dashboard`, `src/pages/dashboard/`):
  - Header: "Dashboard", package code and name, "Updated <IST time>" (when the figures were loaded), an "As on" date picker (default today, no later day; `?asOn=YYYY-MM-DD` in the address, left out for today) with a "Today" button.
  - Six layer cards, EMB to BC, one row from 1280 px (three per row on tablets, two on phones): km done ("3.250 km"), % of the package with a thin bar, a badge with text ("On track", "4 days ahead", "21 days behind", "Plan done", "No plan"; green when on track or ahead, amber 1 to 15 days behind, red over 15), "Planned to date: 4.100 km".
  - Four tiles, right now (not as on the day): open RFIs (to the RFI list filtered by open statuses), overdue over 48 h (to /stuck), rejected awaiting resubmission (to the list of rejected ones, those that need action first), approved this week.
  - Planned vs actual: layer tabs (the layer most behind first) and one chart, or "Show all layers": six small charts on one km scale. Skeletons while loading; "No plan yet — upload one" with a link to /plans when no layer has a plan.
- **Chart behaviour** (Recharts, `PlanChart.jsx`, data from `lib/chartData.js`): x = months, month i from i to i+1, cumulative values at the end of each month, a start at 0 and a point on the "as on" day; planned = dashed slate line, actual = solid brand line that ends on the day (later months only planned), a dotted vertical line at the day with its date; tooltip with planned, actual and the gap ("0.500 km behind plan"); a legend that names dashed and solid; a text summary for screen readers.
- **Formatting:** km with 3 decimals (`formatKmValue`), percentages with 1, dates in IST.
- **API change:** `GET /packages/:id/planned-vs-actual?asOn=YYYY-MM-DD` (optional, at most today, else 400 `AS_ON_IN_FUTURE`): approvals until the end of that IST day; days behind and planned to date for that day; the months stay the same. The answer has `asOn` next to `today`. No new endpoint.
- **Bundle:** the dashboard is loaded when first opened (`React.lazy`), because Recharts is large: main bundle 366 kB, dashboard 445 kB.
- **Files added / changed:**
  - `apps/web/src`: `pages/dashboard/{DashboardPage,LayerCard,PlanBadge,SummaryTiles,PlanChart,PlanSection}.jsx`, `api/hooks/useDashboard.js`, `lib/{planStatus,chartData}.js`, `lib/format.js` (`formatKmValue`), `App.jsx` (lazy page, Suspense)
  - `apps/api/src/modules/progress`: `plannedVsActual.service.js`, `progress.{routes,controller}.js`
  - Tests: `apps/web/tests/pages/{dashboard,planSection}.test.jsx`, `apps/web/tests/lib/{planStatus,chartData}.test.js`, `apps/web/tests/{setup.js,App.test.jsx}`, `apps/api/tests/integration/management.test.js`
- **DB changes (migrations):** none
- **Tests:** 364 web tests (37 new), 951 unit tests in all (API 136, web 364, shared 451) — `npm test`; 668 integration tests (6 new) — `npm run test:e2e`. Also in a `node:20` container (the integration tests and the final web tests in separate runs). 22 deliberate mistakes (copy outside OneDrive): 20 caught; of the other two, one was dead code in `maxKm` (removed) and one led to a test of the shared scale, both now caught. Checked in a browser with Docker as pm@demo.com, also at phone width.
- **How to verify manually:** with Docker and the seed data as pm@demo.com, `/dashboard`: PKG-1 shows EMB 12.000 km On track, SG 12.000 km 40 days ahead, GSB 5.100 km 60 days behind (red), 6 open, 3 overdue, 2 rejected; the same as `GET /packages/1/progress` and `/planned-vs-actual`. As on two months earlier (for example 2026-10-02): EMB 8, SG 6, GSB 2 km. PKG-2: GSB 32 days behind, BC 42 days ahead. (Checked on 2026-12-02; the days change with the date.)
- **Known UI issues:**
  - The summary tiles are always "right now"; the API has no "as on" for them.
  - PKG-1 shows WMM, DBM and BC "On track" with 0 km, because their plans start next month; BC "ahead" is on PKG-2.
  - The tests wait up to 15 s for an element, because the first test that opens the dashboard also loads its split-off code.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Strip view (Phase 21) can be split off the same way: `lazy(() => import(...))` in `App.jsx`; the routes are wrapped in Suspense.
  - `formatKm` takes metres, `formatKmValue` takes km.
  - `toChartData`, `dayPosition` and `maxKm` (`lib/chartData.js`) are pure and tested; charts only draw them.
  - jsdom has no ResizeObserver; `tests/setup.js` adds a stand-in, so chart pages render in tests (the charts themselves stay empty there).

### Phase 21 — Strip view

- **Status:** done
- **Date:** 2026-12-02
- **Built:** the whole road of a package on one picture, layers down and chainage across, coloured by status; a segment opens its RFIs, and contractors can raise an RFI where the layer below is approved. Export as PNG.
- **Component API** (`src/components/strip/`):
  - `<StripView layers bounds highlight onSelect />` — `layers` as `GET /packages/:id/strip` gives them (build order), `bounds = { from, to }` of the package in metres, `highlight` a strip status or null (others faded to 15 %), `onSelect(layerCode, segment)` on click or Enter/Space. Draws BC on top and EMB at the bottom; layer codes in a column on the left that does not scroll; zoom buttons, a window slider (5 km and 1 km), "Showing 10+000 – 11+000", and a legend with km per status in the visible window over all layers. Hover and focus show the tooltip "GSB · 10+000 – 10+500 · APPROVED · 500 m · 1 RFI".
  - `<StripSvg rows scale width ticks every highlight labelWidth interactive />` — pure SVG drawing, memoised; also used for the export. Segments are `rect`s with white 1 px separators; with `interactive` they are focusable buttons with the tooltip as name and `data-row`/`data-segment`. Hover state lives in `StripTooltip` (its own state, set through a ref), so hovering never re-renders the strip.
  - `<SegmentPanel pkg layers layerCode segment canRaise onClose />` — drawer on the right: "GSB · 10+000 – 10+500", status chip, length, RFIs from `GET /packages/:id/strip/rfis` (number as link, status, range, decided date, engineer; newest first). For NOT_STARTED: where the layer below is approved inside the stretch (`approvedBelow`), each part with "Raise RFI here" for contractors, which opens `/rfis/new?pkg=&layer=&from=&to=` prefilled. Esc and × close it.
  - `stripScale.js` (pure): `ZOOM_LEVELS`, `contentWidth`, `makeScale` (with `invert`), `makeTicks`, `labelEvery`, `windowAt`, `lengthByStatus`.
  - `exportPng.jsx`: `buildExportSvg` (title, layer codes, 1 km ticks, legend; 1600 px wide), `svgToPng` (canvas at 2x), `exportStripPng` -> "PKG-1-strip-2026-12-02.png". Loaded on the first click of "Export PNG", because it needs React's server renderer.
- **Zoom levels:** whole package (1 km ticks), 5 km window (500 m ticks), 1 km window (100 m ticks). One window fills the visible width; the rest scrolls sideways. Tick labels are thinned so that they are at least 56 px apart.
- **Status style map:** `src/components/strip/stripStatus.js` (`STRIP_STYLES`: label, fill colour, legend and chip classes). Add a status of a variant (for example AT_RISK) there; an unknown status is drawn grey with its own name until then.
- **Page** (`/strip`, all roles): package from the switcher, "Highlight" (one status), "Export PNG".
- **New RFI form:** takes `?layer=WMM&from=10+700&to=11+000` as its start values.
- **API endpoints added:** none. **DB changes:** none.
- **Tests:** 405 web tests (41 new), 992 unit tests in all (API 136, web 405, shared 451) — `npm test`; 668 integration tests unchanged — `npm run test:e2e`. Also in a `node:20` container (400 web tests there; the last 5 were added after it). 30 deliberate mistakes (copy outside OneDrive): 27 caught; the other three (legend sum at the window edge, the red colour, the 2x canvas) led to new tests and are caught now. Checked in a browser with Docker as PM and contractor, also at phone width.
- **How to verify manually:** with Docker and the seed data: `/strip` of PKG-1, zoom "1 km", window to 9+900: GSB is green 10+000 to 10+500, grey 10+500 to 10+700, green 10+700 to 11+000. After the Phase 19 flow (WMM 10+000 to 10+500, partly approved to 10+300), WMM is green 10+000 to 10+300 and red 10+300 to 10+500; clicking the red part lists PKG-1/WMM/0001/R1. As contractor1, click WMM 10+500 to 20+000: "GSB is approved on: 10+700 – 11+000" -> "Raise RFI here" opens the form with WMM 10+700 to 11+000. "Export PNG" downloads PKG-1-strip-<today>.png (3200 x 720).
- **Known UI issues:**
  - The first and last tick label can be cut at the edge of a zoomed window.
  - The panel covers the right part of the top bar while it is open.
  - An error during rendering still shows React Router's default error page; there is no error page of our own yet.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - jsdom does not scroll or measure: StripView uses 960 px when the width is unknown, and tests set `scrollLeft` by hand. A bug only seen in the browser (scrolling gave fractional metres and crashed `formatChainage`) is now covered by a test.
  - `App.test.jsx` and `dashboard.test.jsx` load the dashboard in `beforeAll`, because the split-off code with Recharts takes longer than a test waits during a full parallel run.

### Phase 22 — Stuck stretches, plan upload, admin, audit log

- **Status:** done
- **Date:** 2026-12-02
- **Built:** the remaining management and admin screens. **Frontend feature complete:** every endpoint of the API reference has a UI.
- **Screens:**
  - `/stuck` (ENGINEER, PM, ADMIN): the rules used as subtitle (from `idleDays` and `waitingHours` of the API). "Idle stretches (n)": layer → next layer, stretch, length, approved on (IST), days idle (red over 60, amber over 30, with the number as text); a row opens `/strip?pkg=PKG-1&focus=GSB:0+000-3+000`. "Waiting for inspection over 48 h (n)": RFI number as link, layer, stretch, status, engineer, hours. "Export CSV" for each table (`PKG-1-idle.csv`, `PKG-1-waiting.csv`, made in the browser).
  - Strip focus: `StripView` takes `focus = { layer, from, to }` (`stripFocus.js`: `readFocus`, `focusParam`, `zoomTo`): it starts at the closest zoom that shows the whole stretch, with the stretch in the middle of the window, and frames it with a dashed line.
  - `/plans` (PM, ADMIN): upload card (drop or choose a CSV, "Download template" with the header and one row per layer for the chosen month, a preview of the rows with their line numbers; on PLAN_INVALID the bad lines are marked with the messages of the API and nothing is saved; on success "x inserted, y updated, z unchanged"). Edit card: a month, the planned km of each layer, Save sends the filled rows as JSON to the same endpoint; errors appear at their layer. Empty inputs are left out, because the API never deletes plan values.
  - `/admin/users`: filters (search, role, company, active); table with "You" for the admin, packages ("by company" for contractors), an active switch (not for the admin's own row), Edit / Packages / Reset password. Create user and reset password show the temporary password once, with Copy. Edit sends only changed fields; role and active are disabled for the own account; companies offered fit the role.
  - `/admin/packages`: table and create/edit dialog (code, name, contractor, bounds as ChainageInputs); edits send only changed fields; the API's 409s (RFIS_OUTSIDE, PACKAGE_HAS_RFIS) are shown in the dialog.
  - `/admin/layers`: order, code, name with Rename in place. Curing hours only when `src/variant.js` says variant A (`SHOW_CURING_HOURS`).
  - `/admin/audit`: filters (record, record id, actor, action, IST from/to), 25 per page; time IST, actor (or System), record (RFIs link to `/rfis/:id`), action, field, old → new (statuses as chips, other values as compact JSON with the whole value as tooltip). Danger zone with the demo reset when the build has `VITE_DEMO_MODE=true`: the button stays disabled until RESET is typed.
- **Shared parts:** `components/ui/FormDialog.jsx` (moved from `components/rfi/ActionDialog.jsx`, used by the RFI and admin dialogs), `lib/csv.js` (`toCsv`, `downloadCsv`), `lib/planCsv.js` (preview parser and template), `lib/files.js` `readText` (jsdom files have no `text()`), `api/hooks/{useAdmin,usePlans,useStuck}.js`. The placeholder page is gone.
- **API endpoints added:** none. **DB changes:** none.
- **Tests:** 448 web tests (43 new), 1035 unit tests in all (API 136, web 448, shared 451) — `npm test`; 668 integration tests unchanged — `npm run test:e2e`. In a `node:20` container lint, all tests (unit 1034, integration 668) and the build passed; the last small changes (one test, the colour code of days idle, a removed dead line) came after it, and Docker Desktop was stopped then, so they ran only locally. Under heavy load (lint, Prettier and Docker at once) App.test and dashboard.test once failed to load: their 60 s preload of the dashboard timed out; alone and in a quiet full run they pass. 30 deliberate mistakes (copy outside OneDrive): 26 caught, 2 could not be applied (the lines had been reformatted); the other 2 led to changes: the byte order mark handling of the plan preview was dead code (trimming already removes it) and is gone, and the colours of days idle are now one either/or choice with a test of 30, 31, 60 and 61 days; both boundaries are caught now.
- **How to verify manually** (done with Docker on 2026-12-02):
  1. pm@demo.com, `/stuck` of PKG-1: idle SG 5+000 to 6+000 (40 days) and GSB 0+000 to 3+000 (35 days); waiting PKG-1/GSB/0012 (120 h), /0013, EMB/0016. Clicking the GSB row opens the strip at 5 km, GSB 0+000 to 3+000 framed.
  2. `/plans`: a CSV with layer XYZ on line 3 shows "layer 'XYZ' does not exist" on that line and saves nothing (checked with GET /plans); the fixed file says "0 inserted, 3 updated, 0 unchanged".
  3. admin@demo.com (in a second browser): New user (Engineer, client company) shows the temporary password once; Packages: PKG-1; the new user logs in with it in the other browser and sees only PKG-1.
  4. `/admin/audit` lists the plan updates by the PM, the user CREATE, the package UPDATE, RESET_PASSWORD and both LOGINs.
- **Known UI issues:**
  - Admin and audit filters are not kept in the address.
  - The user search asks the API at every key press.
  - A plan value cannot be deleted from the UI (the API has no delete); set it to 0 instead.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - Phase 23: set `VARIANT` in `apps/web/src/variant.js`; the strip style map (`components/strip/stripStatus.js`) takes new statuses.
  - Admin lists come from `useAdminList(path, query)` and changes go through `useAdminMutation`, which reloads the admin lists and the lookups (packages, layers, me).
  - Tests that log in as admin use `makeUser('ADMIN')` (id 7), so the admin's own row is user 7.

### Phase 23 — Variants B (revoked approval) and D (minimum length)

- **Status:** done
- **Date:** 2026-12-02
- **Built:** no variant was assigned, so the user chose **B — Revoked approval** as the main variant (always on) and **D — Minimum length** as a bonus behind a switch (off by default). Both live in `apps/api/src/modules/variant/` with small hooks into the existing services.
- **Switches:** table `variant_settings (code 'B' | 'D', enabled, updated_by, updated_at)`, seeded B on, D off. `isVariantEnabled(trx, code)` in `variantSettings.js`; admin page `/admin/variants` with one switch per variant, each change audited (entity `variant`, field `enabled`). The web reads them with `useVariants()` (`apps/web/src/variant.js`), which replaced the `VARIANT` constant; the curing-hours column is gone.
- **Variant B rules:**
  - Status REVOKED: APPROVED or PARTLY_APPROVED → REVOKED by any engineer of the package, with a lab test reference and a reason (≥ 5 characters). Optional part (`revokedFrom`, `revokedTo`): the original row shrinks to the revoked part and becomes REVOKED first, then the parts still approved are inserted as new revisions (approved, same decision), audited as REVOKE_SPLIT and SPLIT_REMAINDER.
  - **Effective approved** (`effectiveApproval.js`, used inside `findApprovedRanges`): status approved-like and not at risk, at a moment: an RFI revoked later, or at risk only later (`at_risk_since`) or cleared before (`at_risk_cleared_at`), still counts "as on" an earlier day. Used for progress, the layer rule, planned vs actual, stuck stretches and the strip.
  - Revoking flags every live RFI of a higher layer that overlaps the revoked part: `at_risk`, `at_risk_reason` (names the layer, stretch and lab test), `at_risk_since`; audited FLAG_AT_RISK. At-risk RFIs cannot be approved or partly approved (422 RFI_AT_RISK naming the reason); reject stays allowed.
  - A new RFI of the revoked layer can be raised on the stretch again. Each approval (also partial) re-checks the at-risk RFIs above, bottom-up by layer, in the same transaction: an RFI is cleared when every layer below is effectively approved over its whole range (CLEAR_AT_RISK), so a cleared WMM counts for the DBM above it.
  - Strip: AT_RISK (hatched red on yellow, `<pattern id="strip-at-risk">`, also in the PNG) wins over APPROVED; REVOKED is dark red with a dashed border. Order: AT_RISK > APPROVED > UNDER_INSPECTION > REVOKED > REJECTED > NOT_STARTED.
- **Variant D rules** (`minLengthRule.js`, only when switched on): inside `validateSubmission` (layer rule → D → lock → overlap), so submit and `POST /rfis/check` give the same answer. An RFI shorter than `MIN_RFI_LENGTH_M` (config, default 100) is refused with 422 RFI_TOO_SHORT "RFI must cover at least 100 m (this one is 60 m)", unless it exactly fills a gap between effectively approved stretches of its own layer, or it is a revision that keeps the range of its parent (the 50 m remainder of a partial approval can be resubmitted).
- **Screens:** "Revoke approval" (danger) in the engineer actions with lab test, reason and an optional part (range selector and inputs); afterwards a notice lists the parts still approved and the RFIs now at risk, as links. RFI page: "At risk" badge, warning banner with the reason, revoke details (revoked at/by, lab test, reason). "At risk" badge in the RFI list and the queue. Dashboard: "x km done · y km at risk" on layer cards, tile "At risk (layer below revoked)". RFI form: live check while typing (`StretchCheck.jsx`, 400 ms after the last change): what would be refused, or "This stretch can be submitted."; with D on also the minimum length, or "Fills a 60 m gap … — allowed". Audit sentences for REVOKE_SPLIT, FLAG_AT_RISK, CLEAR_AT_RISK; the audit filter knows the new actions and the `variant` entity.
- **Files added:** `apps/api/src/db/migrations/014_variants.js`; `apps/api/src/modules/variant/` (`variantSettings.js`, `effectiveApproval.js`, `atRisk.js`, `minLengthRule.js`, `submission.js`, `revoke.service.js`, `variant.schemas.js`, `variant.controller.js`, `variant.routes.js`); `apps/api/tests/integration/variantB.test.js`, `variantD.test.js`; web `components/rfi/RevokeDialog.jsx`, `RevokeResult.jsx`, `components/ui/AtRiskBadge.jsx`, `pages/admin/VariantsAdminPage.jsx`, `pages/rfis/form/StretchCheck.jsx`, `tests/pages/variants.test.jsx`.
- **Files changed:** shared `constants.js` (REVOKED, STRIP_STATUS AT_RISK/REVOKED), `stateMachine.js` (revoke edges); API `app.js`, `config.js`, `progress/*` (effective approval, `atRiskKm`, strip status), `rfi.repo.js`, `rfi.service.js` (submit through `validateSubmission`, approve refuses at risk and clears above), `rfi.partial.service.js`, `rfi.actions.js`, `rfi.mapper.js`, seed `04_rfis_realistic.js`; web `variant.js`, `rfiStatus.js`, `StatusChip.jsx`, `stripStatus.js`, `StripSvg.jsx`, `useEngineerActions.jsx`, `api/rfis.js`, `useAdmin.js`, RFI page, list and queue columns, dashboard `LayerCard` and `SummaryTiles`, `RfiForm`, `formErrors.js`, `auditText.js`, `auditValue.js`, routes, navigation, `App.jsx`, `LayersAdminPage.jsx`; `.env.example`, `docker-compose.yml` (`MIN_RFI_LENGTH_M`).
- **API endpoints added:** `GET /variants`, `PUT /admin/variants/:code`, `POST /rfis/check`, `POST /rfis/:id/revoke` (see API reference). RFI rows also carry `atRisk`, `atRiskReason`, `atRiskSince`, `revokedAt`, `revokedBy`, `revokeReason`, `labTestRef`; progress layers `atRiskM`, `atRiskKm`; summary `atRiskCount`. `allowedActions` has `revoke` for APPROVED and PARTLY_APPROVED (engineers, while B is on) and leaves out approve/partialApprove while at risk.
- **DB changes (migrations):** `014_variants.js`: status check with REVOKED; rfis columns `at_risk` (default false), `at_risk_reason`, `at_risk_since`, `at_risk_cleared_at`, `revoked_at`, `revoked_by` (users), `revoke_reason`, `lab_test_ref`, index (package_id, at_risk); table `variant_settings` with B on and D off. Seed: PKG-2 WMM 4+000–4+500 approved and 4+500–5+000 submitted on top of the approved GSB 4+000–5+000 (84 RFIs).
- **Tests:** 1118 unit tests (API 136, web 464 with 16 new, shared 518 with the revoke edges) — `npm test`; 710 integration tests (42 new in `variantB.test.js` and `variantD.test.js`; the panel scenario now runs twice, with the default switches and with D on) — `npm run test:e2e`. In a `node:20` container: lint, Prettier, all unit and integration tests passed; the web build (`npm run build -w apps/web`) passed. 11 deliberate mistakes (copy outside OneDrive), all caught: at-risk work counted, revoked counted after the revoke, clearing top-down, approve on an at-risk RFI, revoke keeping the whole range, revoke offered with B off, no exemption for a remainder, whole part sent with ends, live check without the draft id, revoked without dashed border, km at risk shown for every layer.
- **How to verify manually** (done with Docker on 2026-12-02; the 30-second demo):
  1. engineer1@demo.com, PKG-2, All RFIs → PKG-2/GSB/0006 (4+000–5+000) → "Revoke approval", lab test LAB-2026-117, a reason → the notice names PKG-2/WMM/0007 (4+000–4+500) and /0009 (4+500–5+000) as now at risk.
  2. Open PKG-2/WMM/0007: "At risk" badge and banner with "GSB approval revoked on 4+000 to 5+000 (lab test LAB-2026-117)"; no Approve button.
  3. Strip view of PKG-2: GSB 4+000–5+000 dark red (Revoked), WMM 4+000–5+000 hatched (At risk).
  4. pm@demo.com, dashboard of PKG-2: GSB 4.000 km (was 5.000), WMM "3.000 km · done · 0.500 km at risk" (was 3.500), tile "At risk (layer below revoked)" 2. "As on" yesterday shows the old figures.
  5. admin@demo.com, Admin → Variants: switch D on (toast, audit entry). contractor2@demo.com, New RFI on PKG-2, GSB 4+000–4+060: "This stretch would be refused — RFI must cover at least 100 m (this one is 60 m). Short RFIs are only allowed when they exactly fill a gap between approved stretches." before saving.
- **Known issues / TODO carried forward:** no notifications module exists, so nobody is told when work becomes at risk (see "What I'd do next"). The live check asks the API 400 ms after each change of package, layer or chainage.
- **Notes for next chat:**
  - Variant code: `apps/api/src/modules/variant/`; the one meaning of "approved" is `whereEffectivelyApproved` — use it for anything new that counts approved work.
  - Switches: `isVariantEnabled(trx, 'B' | 'D')` on the API, `useVariants()` on the web. The panel scenario runs twice, with the defaults and with D on.
  - Decisions 1–3 and fixes 4–6 of the variant are in ASSUMPTIONS.md (119–130).

### Phase 24 — Security and robustness hardening

- **Status:** done
- **Date:** 2026-12-04
- **Built:** fixes of the open issues that were bugs, a route audit, strict input, Idempotency-Key on decisions, a general rate limit, a CSP for the web, graceful shutdown and a database retry at startup, an isolation test over every GET route.
- **Route audit** (every route; "scope" is the check that turns data of other packages into 404):

  | Method | Path | Middleware | Scope check |
  | --- | --- | --- | --- |
  | GET | /health | none; not rate limited, not in the request log | – |
  | POST | /auth/login | login limiter (5/min/IP), strict body | – |
  | POST | /auth/refresh | refresh cookie (not revoked, user active) | own user |
  | POST | /auth/logout | refresh cookie, optional | own token |
  | GET | /me | requireAuth | own user |
  | GET | /layers | requireAuth | – (not package data) |
  | GET | /variants | requireAuth | – (global switches) |
  | GET | /packages | requireAuth | visiblePackageIds |
  | GET | /packages/:id | requireAuth | assertPackageVisible |
  | GET | /engineers?packageId= | requireAuth | assertPackageVisible |
  | GET | /rfis | requireAuth | visiblePackageIds |
  | GET | /rfis/:id, /rfis/:id/audit | requireAuth | findVisible |
  | POST | /rfis | requireAuth, CONTRACTOR, strict body | assertPackageVisible |
  | PUT, DELETE | /rfis/:id | requireAuth, CONTRACTOR, strict body (DELETE: none allowed) | findVisible (draft only) |
  | POST | /rfis/:id/submit | requireAuth, CONTRACTOR, no body, idempotent | findVisible |
  | POST | /rfis/:id/resubmit | requireAuth, CONTRACTOR, strict body, idempotent | findVisible |
  | POST | /rfis/:id/schedule | requireAuth, ENGINEER, strict body, idempotent | findVisible |
  | POST | /rfis/:id/inspect, approve, reject, partial-approve | requireAuth, ENGINEER, strict body, idempotent | findVisible + assigned engineer |
  | POST | /rfis/:id/revoke | requireAuth, ENGINEER, strict body, idempotent | findVisible |
  | POST | /rfis/check | requireAuth, CONTRACTOR, strict body | assertPackageVisible (+ findVisible of rfiId) |
  | GET, POST | /rfis/:id/attachments | requireAuth; upload: CONTRACTOR or assigned ENGINEER, multer limits | findVisible |
  | GET | /attachments/:id/download | requireAuth | findVisible of its RFI |
  | DELETE | /attachments/:id | requireAuth, uploader only, no body | findVisible of its RFI |
  | GET | /packages/:id/progress, /strip, /strip/rfis | requireAuth | assertPackageVisible |
  | GET | /packages/:id/planned-vs-actual, /stuck, /summary | requireAuth, PM/ADMIN/ENGINEER | assertPackageVisible |
  | GET | /plans | requireAuth, PM/ADMIN/ENGINEER | visiblePackageIds |
  | POST | /plans/upload | requireAuth, PM/ADMIN, strict rows (≤ 1000) or CSV ≤ 1 MB | rows of invisible packages refused |
  | all | /admin/* (companies, packages, layers, users, audit) | requireAuth, ADMIN, strict bodies | admins see all |
  | PUT | /admin/variants/:code | requireAuth, ADMIN, strict body | – |
  | POST | /admin/reset-demo | requireAuth, ADMIN, 404 unless DEMO_MODE, `{ confirm: "RESET" }` | – |

  Every route under /api/v1 also has the general limiter (300 requests a minute per IP, `API_RATE_LIMIT`), helmet, the 1 MB JSON limit and X-Request-Id. No route was missing login, role or scope; the gaps found were in the bodies (unknown fields were ignored, see below).
- **Fixes of open issues:**
  - Logout now ends the refresh token: refresh tokens carry a `jti`; `POST /auth/logout` stores it in `revoked_refresh_tokens` until it would expire, and `/auth/refresh` refuses it. Other devices of the user stay logged in. Tokens without `jti` (from before this phase) are refused, so users log in once more.
  - Logging out tells the other tabs (BroadcastChannel `rfi-auth`, `auth/logoutChannel.js`); they go to the login with "You logged out in another tab." A tab ignores its own message.
  - A deactivated assigned engineer no longer blocks their SCHEDULED and INSPECTED RFIs: any engineer of the package may inspect, approve, partly approve or reject them and becomes the assigned engineer (audited as an UPDATE of `assigned_engineer_id`).
  - An RFI has at most `MAX_FILES_PER_RFI` (20) files; more is 422 TOO_MANY_FILES and the files are not kept.
  - The API refuses to start with the public JWT secrets of docker-compose.yml when `NODE_ENV=production` and `DEMO_MODE` is off.
  - Port 4000 is published on 127.0.0.1 only; from outside, the API is reached through nginx, which appends the real address to X-Forwarded-For (and `trust proxy` is 1 hop).
  - `/health` is left out of the request log; Knex warnings go into the JSON log.
- **Input hardening:** every body schema is a `z.strictObject`, so unknown fields are 400 VALIDATION_ERROR with `{ field: "status", message: "is not a known field" }` (also nested, e.g. `rows.0.extra`); routes without a body (submit, DELETE draft, DELETE attachment, reset password) refuse any. Max lengths: codes 20, search texts 100, emails 254, texts 2000, plan cells 100, lab test 100; plan rows ≤ 1000, packages per user ≤ 100; page ≤ 10000, pageSize ≤ 100; chainage stays 0+000 to 999+999. Query strings stay lenient (unknown parameters are ignored).
- **Idempotency design** (`common/idempotency.js`, table `idempotency_keys`): optional header `Idempotency-Key` (8–100 of letters, digits, - and _) on submit, resubmit, schedule, inspect, approve, reject, partial-approve and revoke. The middleware runs after login and validation: it deletes keys older than 24 h, then claims (key, user) with an insert. A new key runs the request; its answer (status and body, 2xx and 4xx) is stored before it is sent. A repeat with the same key and route gets the stored answer with `Idempotent-Replayed: true`. The same key on another route is 422 IDEMPOTENCY_KEY_REUSED; while the first is still running, 409 REQUEST_IN_PROGRESS; a claim without an answer for over a minute counts as abandoned and the next request runs. A 5xx answer frees the key. Keys are per user. The web sends a new key per click (`lib/idempotencyKey.js`: `crypto.randomUUID`, or random hex where it is missing); the automatic retry after a token refresh resends the same key.
- **Headers and limits:** helmet on the API (CSP, HSTS, nosniff, no X-Powered-By). nginx sets for the web app: `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`, X-Content-Type-Options, X-Frame-Options DENY, Referrer-Policy no-referrer, Permissions-Policy. Checked in Docker: dashboard charts, strip and the PNG export path run without CSP errors. Rate limits: login 5/min/IP, everything else 300/min/IP (429 TOO_MANY_REQUESTS), health not counted. JSON 1 MB (413); uploads 5 files × 10 MB per request, 20 per RFI; plan CSV 1 MB; nginx 55 MB.
- **Errors:** every error is `{ code, message, details }`; a 500 is always "Something went wrong. Please try again later." without stack or SQL (tested by renaming a table), logged with `reqId`; every response has X-Request-Id (a safe incoming one is kept).
- **Robustness:**
  - Graceful shutdown (`common/lifecycle.js` `createShutdown`): on SIGTERM/SIGINT the server stops taking connections, requests in progress finish, then the pool is closed and the process exits 0; after 10 s it exits 1. Tested with a slow request, and in Docker (`docker compose stop api` logs "Shutting down: finishing open requests", then "Requests finished, database pool closed").
  - Database at startup: `docker-entrypoint.sh` waits up to 30 × 2 s before migrating; the API itself (`waitForDatabase`) tries `DB_CONNECT_ATTEMPTS` (10) times 2 s apart with a log line per try, then keeps running with /health at 503.
  - **Transactions:** every write of business data runs in one transaction with its audit rows: draft create/update/delete (rfi.service), submit (with the advisory lock and the number), schedule/inspect/approve/reject (`act`, with the variant B clearing), resubmit, partial approval (split, remainders, clearing), revoke (shrink, kept parts, flags above), attachment upload and delete (rows; files removed if the transaction fails), plan upload, company/package/layer create and update, user create/update/packages/reset password, variant switch, demo reset (one transaction for drop, migrate and seed). Outside transactions on purpose: the LOGIN audit row (one statement), the idempotency rows and revoked tokens (bookkeeping, not business data).
  - **Audit check:** grep of every `insert`/`update`/`del` in `src/modules`: each business write is followed by `record(trx, …)`, `recordChanges(trx, …)` or `auditedWrites` with the same `trx` (atRisk.js runs inside the callers' transactions). Result: no write without its audit row; tests already prove that a failing audit insert rolls the change back (attachments, workflow).
- **Frontend:** the access token lives in memory only (`api/tokenStore.js`), the refresh token in an httpOnly cookie; no `localStorage`/`sessionStorage`, no `dangerouslySetInnerHTML` (all user text is rendered as text); downloads go through `GET /attachments/:id/download` with the token, as a blob. Double clicks: every mutating button is disabled while its request runs (Button `loading`, FormDialog, ConfirmDialog); added for the user active switch and the layer rename. Decisions also send an Idempotency-Key, and the version check stops a second click with another key.
- **npm audit:** 0 high or critical; production dependencies 0. 26 moderate, all in development tools (`minimatch`/`glob` under Jest and nodemon, `uuid` under dockerode/testcontainers). `npm audit fix` changes nothing; the only fixes are major upgrades of Jest, nodemon and testcontainers (`--force`), left for later.
- **Files added:** `apps/api/src/db/migrations/015_hardening.js`, `apps/api/src/common/idempotency.js`, `apps/api/src/common/lifecycle.js`, `apps/api/tests/integration/{security,idempotency,isolation}.test.js`, `apps/api/tests/unit/lifecycle.test.js`, `apps/web/src/auth/logoutChannel.js`, `apps/web/src/lib/idempotencyKey.js`.
- **Files changed:** API `app.js` (limiter, health log), `server.js`, `config.js` (MAX_FILES_PER_RFI, API_RATE_LIMIT, DB_CONNECT_ATTEMPTS, secret guard), `knexfile.js` (log), `common/{schemas,errorHandler,tokens}.js`, all `*.schemas.js`, rfi/variant/admin/attachments routes, `auth.service.js`/`auth.controller.js`, `rfi.repo.js`, `rfi.service.js`, `rfi.partial.service.js`, `rules/assignmentRule.js`, `attachments.service.js`; web `AuthProvider.jsx`, `api/rfis.js`, `UsersPage.jsx`, `LayersAdminPage.jsx`, `nginx.conf`; `docker-compose.yml`, `.env.example`; tests auth, attachments, rfi, rfi.workflow, schema, resetDemo, config, App, engineerActions.
- **API endpoints added:** none. Header `Idempotency-Key` on the decision endpoints.
- **DB changes (migrations):** `015_hardening.js`: `idempotency_keys` (key, user_id, route, status_code, response_body jsonb, created_at; unique key+user; index created_at) and `revoked_refresh_tokens` (jti primary key, expires_at).
- **Tests:** 1129 unit tests (API 144, web 467, shared 518) — `npm test`; 772 integration tests (new: `security.test.js`, `idempotency.test.js`, `isolation.test.js`, and tests in auth, attachments, rfi.workflow; `rfi.test.js` now expects unknown fields to be refused) — `npm run test:e2e`. In a `node:20` container: lint, Prettier, all unit tests, the web build and 771 integration tests passed (the 5xx idempotency test was added after it and passed locally). 18 deliberate mistakes (copy outside OneDrive), all caught: replay off, key reuse across routes, 5xx stored, abandoned rows never taken over, approve and admin update bodies not strict, unknown fields not named, logout not ending the token, no take-over, take-over without reassigning, one file over the cap, health counted by the limiter, scope check removed from RFIs, public secrets accepted, sleep after the last try, pool closed before requests finish, own logout heard in the same tab, no key sent with decisions.
- **How to verify manually** (done with Docker on 2026-12-04):
  1. `curl -sI http://127.0.0.1:3000/` shows the CSP and the other headers; the API port answers only on 127.0.0.1.
  2. As engineer1, approve an INSPECTED RFI twice with `Idempotency-Key: live-check-0001`: both 200, the second with `Idempotent-Replayed: true`; with another key 409 STALE_RFI; with `"status": "X"` in the body 400 "status is not a known field".
  3. Log in as pm in two tabs and log out in one: the other shows "You logged out in another tab."
  4. `docker compose stop api`: the log shows the shutdown lines; `docker compose logs api` has no request lines for /health.
- **Known issues / TODO carried forward:** see "Open issues / TODO".
- **Notes for next chat:**
  - New decision endpoints must get `idempotent` after their validation, and new body schemas must be `z.strictObject`.
  - Tests set `API_RATE_LIMIT` to 1000000 (`tests/setupEnv.js`); `createApp({ apiRateLimit })` sets it per app.
  - `isolation.test.js` lists the GET routes with ids; add new ones there.

### Phase 25 — Test completion, coverage, CI, fresh-clone check

- **Status:** done (CI green to be confirmed after the push)
- **Date:** 2026-12-04
- **Coverage** (`npm run test:coverage`; each workspace fails below its target):
  - packages/shared: 100 % statements, branches, functions and lines (target 95 %, state machine 100 %).
  - apps/api, unit + integration merged (`jest.coverage.config.js`, both projects, v8): 99.66 % statements, 98.78 % branches, 99.77 % functions (target 85 % for `src/modules` and `src/common`). Below 85 % per file: `common/logger.js` (pretty printing only in development) and the branch of `variantSettings.js` without stored rows, now tested.
  - apps/web (Vitest, `@vitest/coverage-v8`, approved by the user): 97.28 % statements, 93.55 % branches (target 70 %). Files that were below 70 % and what was added: `lib/idempotencyKey.js` (fallback without randomUUID), `PlanChart.jsx` (tooltip text, exported `ChartTooltip`), `DemoAccounts.jsx`/`Login.jsx` (one-click demo login; the flag is now read at render), `App.jsx` (home redirect of / and /admin), `RfiNotFound.jsx` (a 500 is not "not found"), `LayersAdminPage.jsx` (refused rename). Dead code removed: `useVariants().isEnabled`.
- **Test hygiene:** web tests run on a fixed date (`tests/setup.js`, 2 Dec 2026 10:00 IST, only Date faked); the 400 ms sleep in the RFI list test became controlled timers; shutdown tests wait on events, not timers; the variant D tests pin the clock. Order: web passes with `--sequence.shuffle`, API with `--randomize` after fixes: `seed.test.js` blocks each start from their own database, the migrations test starts from a fresh one, the panel scenario is one test per run whose steps run in order, and the demo-reset race test sends 6 reads + 2 resets (fits the pool of 10). Seed-based tests (seed, panel, isolation, reset) use the real day on purpose, because the demo data is dated relative to today. `waitForBlockedQueries` polls for a condition, it is not a sleep.
- **Speed:** integration tests 96 s (Jest), 1 min 48 s with the container start (target 2 min).
- **CI** (`.github/workflows/ci.yml`, push and pull_request, Node 20, npm cache, a newer push cancels the old run): `lint` (ESLint and Prettier), `test-unit` (shared and web coverage with targets, API unit tests with coverage; coverage uploaded as artifact `coverage-unit`), `test-integration` (API unit + integration with merged coverage and target, Testcontainers on the runner's Docker; artifact `coverage-api`), `docker` (`docker compose build`, no push). README has the badge with `<owner>/<repo>` — replace it with `AYUSHSAHU2004/road-rfi-workflow`.
- **Fresh-clone check** (2026-12-04, copy of the git files without node_modules, .env or volumes): `docker compose down -v`, then `docker compose up --build` with the default ports: all three containers healthy in 57 s (cached layers). Web loads, demo account buttons work, panel by hand: WMM 10+000–11+000 refused live and on submit with "GSB not approved on 10+500 to 10+700"; 10+000–10+500 submitted as PKG-1/WMM/0001, scheduled, inspected, partly approved 10+000–10+300 with R1 10+300–10+500; WMM km done 0.3. Logs: no warnings or errors (only Postgres' first-start notes and the migration/seed lines). No manual step was needed.
- **Panel test alone:** `npm run test:panel` runs only `tests/integration/panelScenario.e2e.test.js` with the summary reporter: a title line and six `[PASS] Step n` lines per run (default switches, and variant D on), then the summary.
- **Tests:** unit 1143 (shared 518, API 144, web 481), integration 763 (the 12 panel step tests became 2 ordered tests; +1 variant default test).
- **Notes for next chat:**
  - Run `npm run test:coverage` before a commit that adds code; the targets fail the CI.
  - Web tests: dates come from `TEST_NOW` in `tests/setup.js`; use `useTestClock()` after faking timers in a test.
  - A Node 20 run of all CI commands was started at the end of the phase; check its result if CI is not green.

---

## Open issues / TODO (running list)

- Dev machine: a Windows Postgres service also listens on 5432. Docker starts without an error, but `localhost:5432` then reaches the Windows server. The containers are not affected. To reach our database from the host, set `DB_PORT=5434` and port 5434 in `DATABASE_URL` in `.env`.
- Dev machine: the repo is inside OneDrive, which can lock files in `node_modules`. It also turns files into placeholders (reparse points), and then `docker compose up --build` fails with "failed to read dockerfile: invalid file request Dockerfile" (seen in Phase 18). Build from a clone outside OneDrive, or move the repo. With Node 24 the placeholders are not listed as files either: Jest found 1 of 18 integration test files and the migrations could not be read (Phase 19). The `node:20` container and a copy outside OneDrive are fine.
- Dev machine: Docker Desktop does not forward IPv6 at the moment: `localhost` (::1) to a published port hangs or resets, 127.0.0.1 works. The integration tests then fail with "Timeout acquiring a connection"; run them with `TESTCONTAINERS_HOST_OVERRIDE=127.0.0.1`, and open the app at http://127.0.0.1:3000.
- `npm audit`: 0 high or critical; 26 moderate findings, all in development packages (through `glob`, `minimatch` and `uuid` in Jest, nodemon and testcontainers), fixable only by major upgrades. Production dependencies: 0.
- Deployment: the JWT secrets have public default values in `docker-compose.yml` for the demo; with `NODE_ENV=production` and `DEMO_MODE=false` the API refuses to start until real ones are set.
- Deployment: the API connects as the database owner, who could drop the audit triggers. For a real deployment use a second role without ownership.
- Deployment: Docker Compose sets `COOKIE_SECURE=false` because it serves plain http; set it to true behind https.
- Uploaded files are checked by type, extension and first bytes, not scanned for viruses.
- DEMO notes (for DEMO.md, Phase 26): PKG-1 = panel package (WMM/DBM/BC empty), PKG-2 = realistic data. Reset with `docker compose down -v` shortly before the demo, so the dates are fresh. Use PKG-2 for dashboard, strip view and planned vs actual. The stuck list of PKG-1 shows GSB 0+000 to 3+000, because the package has no WMM yet.
- Deployment: `POST /admin/reset-demo` deletes everything, also the audit log, when DEMO_MODE is true, which Docker Compose sets by default. A real deployment must set `DEMO_MODE=false`.
- Demo reset under heavy load: requests that wait more than 5 s for a database connection (pool of 10) get 500 while a reset runs. Demo only.
- Users cannot change their own password yet; a temporary password stays valid (feature, not done).
- An access token stays valid for up to 15 minutes after a logout or a deactivation of another session; requests check the account on every call, so a deactivated user is stopped at once.
- PHASE_PROMPTS.md (named in the original template) is not in the repo.
- Assumptions proposed in chat, to confirm and copy to ASSUMPTIONS.md in their phases: (a) partial approval shrinks the RFI's range to the approved part, the original stays in the audit log; (b) one revision counter per base number, leftovers R1 and R2, then resubmitting R1 gives R3; (c) the layer-below check uses merged approved ranges, EMB has no layer below; (d) overlap and layer rules are checked on submit, not for drafts.

---

## What I'd do next

- Notifications for variant B: tell the contractor and the engineers of the layers above when their work becomes at risk, and when the risk is cleared. There is no notifications module yet, so today they see it only in the app (badge, banner, dashboard tile).

---

## Panel scenario checklist (must stay green)

- [x] GSB approved on 10+000–10+500 and 10+700–11+000 (seeded)
- [x] WMM 10+000–11+000 refused with "GSB not approved on 10+500 to 10+700" (API level and UI with red part)
- [x] WMM 10+000–10+500, partly approved 10+000–10+300 → WMM km done = 0.3 (API level; `npm run test:panel`)
- [x] Approve one RFI from two browsers at once → one succeeds, other sees clear message (API level and UI, two sessions)
- [x] Assigned variant works and is tested (B always on, D behind a switch; panel test runs with D off and on)
