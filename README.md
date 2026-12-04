# RFI Workflow with Layer-wise Progress

[![CI](https://github.com/AYUSHSAHU2004/road-rfi-workflow/actions/workflows/ci.yml/badge.svg)](https://github.com/AYUSHSAHU2004/road-rfi-workflow/actions/workflows/ci.yml)

A web app for road construction in which **approved inspections are the only source of progress**.
Contractors raise a Request for Inspection (RFI) for a stretch of one layer (EMB → SG → GSB → WMM →
DBM → BC), engineers schedule, inspect and approve, reject or partly approve it, and project managers
see km done per layer, a strip view of the road, planned vs actual and stuck stretches. The rules
that keep the numbers honest — the layer below must be approved, live RFIs never overlap, two
engineers cannot both decide the same RFI — are enforced in the API **and** by PostgreSQL itself.

![Strip view of PKG-2](docs/images/strip-view.png)

**Contents:** [Quick start](#quick-start) · [Screenshots](#screenshots) ·
[Panel scenario](#the-panel-scenario) ·
[Architecture](#architecture) · [Data model](#data-model) · [Business rules](#business-rules) ·
[Our variant](#our-variant-b--revoked-approval-plus-d--minimum-length) · [API](#api) ·
[Security](#security) · [Testing](#testing) · [Stack](#stack-choice-and-why) ·
[Assumptions](#assumptions) · [Next](#what-id-do-next)

## Quick start

Needs Docker only — no `.env`, no Node on the host.

```bash
docker compose up
```

 DEMO VEDIO:  [[http://127.0.0.1:4000/api/v1/health](https://drive.google.com/file/d/1dvUdmjnHrzDwvqhrOYKXU9ASfWLDfA3X/view?usp=sharing)](https://drive.google.com/file/d/1dvUdmjnHrzDwvqhrOYKXU9ASfWLDfA3X/view?usp=sharing)

| What | Where |
| --- | --- |
| Web app | http://localhost:3000 (on Windows with Docker IPv6 issues: http://127.0.0.1:3000) |
| API | http://127.0.0.1:4000/api/v1 (published on this machine only; the web app reaches it through nginx) |
| Health | http://127.0.0.1:4000/api/v1/health |

The first start builds the images (a few minutes), migrates and seeds the database. If a port is
taken, set `DB_PORT`, `API_PORT` or `WEB_PORT` in a `.env` file (with `WEB_PORT` also `WEB_ORIGIN`).

**Demo logins** — password `demo123` for all; the login page also has one-click buttons.

| Email | Role | Packages | Can do |
| --- | --- | --- | --- |
| contractor1@demo.com | Contractor (Shree Infra) | PKG-1 | raise, edit, submit and resubmit RFIs; upload files |
| contractor2@demo.com | Contractor (Bharat Roadways) | PKG-2 | the same on PKG-2 |
| engineer1@demo.com | Engineer | PKG-1, PKG-2 | inspection queue: schedule, inspect, approve, reject, partly approve, revoke |
| engineer2@demo.com | Engineer | PKG-1 | the same on PKG-1 (use for "two engineers at once") |
| pm@demo.com | Project manager | PKG-1, PKG-2 | dashboard, strip, planned vs actual, stuck stretches, monthly plan upload |
| admin@demo.com | Admin | all | users, packages, layers, variant switches, audit log, demo reset, everything a PM sees |

**PKG-1** is the panel package (WMM, DBM and BC empty); **PKG-2** holds realistic data of all six layers.

**Developing on the host** (Node 20; copy `.env.example` to `.env`, every setting is explained there):

```bash
npm ci
docker compose up -d db          # only the database
npm run migrate -w @rfi/api      # migrations; npm run seed -w @rfi/api for the demo data
npm run dev                      # API on :4000 and web on :3000 with reload
npm run format                   # Prettier
```

**Reset demo data:** Admin → Audit log → *Reset demo* (type `RESET`), or from the shell
`docker compose down -v && docker compose up`. Do it shortly before a demo so the dates are fresh.

## Screenshots

All taken from the running app with the demo data (1440 × 900).

| | |
| --- | --- |
| ![New RFI refused live: GSB not approved on 10+500 to 10+700](docs/images/new-rfi-refused.png) | ![Partial approval dialog of PKG-1/WMM/0001](docs/images/partial-approve.png) |
| **Contractor — new RFI.** WMM 10+000–11+000 is refused while typing: GSB below is missing on 10+500–10+700 (red in the mini strip). | **Engineer — partial approval.** 10+000–10+300 is approved; 10+300–10+500 goes back to the contractor as R1. |
| ![Partly approved RFI with the new revision R1](docs/images/partly-approved.png) | ![Inspection queue of engineer1](docs/images/inspection-queue.png) |
| **After the partial approval.** PKG-1/WMM/0001 is partly approved and the new revision is linked; the history shows every step. | **Engineer — inspection queue.** To schedule, scheduled and to decide; RFIs waiting over 48 h are marked overdue. |
| ![PM dashboard of PKG-2](docs/images/dashboard.png) | ![Stuck stretches of PKG-1](docs/images/stuck-stretches.png) |
| **Project manager — dashboard.** Km done and % per layer, days behind or ahead of the monthly plan, summary tiles and the planned vs actual chart. | **Stuck stretches.** Approved stretches idle for over 30 days with no RFI of the next layer, and RFIs waiting for inspection. |
| ![RFI at risk after a revoked approval](docs/images/rfi-at-risk.png) | ![Strip view with a revoked GSB stretch and WMM at risk](docs/images/strip-at-risk.png) |
| **Variant B — at risk.** GSB 4+000–5+000 was revoked after a failed lab test; the WMM on top is at risk and cannot be approved. | **Variant B — strip view.** The revoked GSB stretch is dark red, the WMM above it hatched. |

## The panel scenario

**In the UI** (about 2 minutes):

1. Log in as **Contractor**. New RFI on PKG-1: layer WMM, 10+000 to 11+000. While you type, the form
   says *"This stretch would be refused — GSB not approved on 10+500 to 10+700"* with a mini strip
   showing the red gap. *Save & submit* is refused with the same message; the draft stays.
2. Change *To* to 10+500 and *Save & submit*: accepted as `PKG-1/WMM/0001`.
3. Log in as **Engineer 1** → open the RFI → *Schedule* → *Inspect* (notes) → *Partly approve*
   10+000 to 10+300 with a reason. The page names the new revision `PKG-1/WMM/0001/R1`
   (10+300 to 10+500, back to the contractor).
4. Log in as **Project manager** → Dashboard PKG-1: **WMM 0.300 km**.
5. Two browsers as Engineer 1 and Engineer 2 (or the same engineer twice) on one inspected RFI, click
   *Approve* in both: one wins, the other sees *"This RFI was already approved by Ravi Kumar at
   04 Dec 2026, 16:03 IST. Refresh to see the latest."*

**With one command** (needs Docker for the test database):

```bash
npm ci
npm run test:panel
```

```
PANEL SCENARIO (PKG-1, through the HTTP API), default switches (B on, D off)
  [PASS] Step 1: GSB approved on 10+000-10+500 and 10+700-11+000, hole between; WMM km done = 0
  [PASS] Step 2: WMM 10+000-11+000 -> 422 "GSB not approved on 10+500 to 10+700"
  [PASS] Step 3: WMM 10+000-10+500 -> 200, submitted as PKG-1/WMM/0001, scheduled and inspected
  [PASS] Step 4: PKG-1/WMM/0001 10+000-10+300 PARTLY_APPROVED; PKG-1/WMM/0001/R1 10+300-10+500 REJECTED
  [PASS] Step 5: WMM km done 0 -> 0.3 (1.5% of 20 km)
  [PASS] Step 6: two approvals at once -> 200 APPROVED and 409 "This RFI was already approved by ..."
```

It runs twice: with the default switches and with variant D (minimum length) on.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    W["React app<br/>TanStack Query, React Router"]
  end
  subgraph web["web container (nginx)"]
    N["static files + CSP<br/>/api proxy"]
  end
  subgraph api["api container (Express 5)"]
    direction TB
    MW["middleware: request id, helmet,<br/>rate limit, auth, validation (Zod)"]
    M["modules: auth · rfi · attachments · progress<br/>plans · admin · variant · audit · lookups"]
    S["shared rules (packages/shared):<br/>chainage, intervals, state machine"]
    MW --> M --> S
  end
  DB[("PostgreSQL 16<br/>btree_gist, EXCLUDE,<br/>audit trigger")]
  F[("uploads volume")]
  W -->|HTTPS/JSON| N --> MW
  M -->|Knex + raw SQL| DB
  M --> F
```

Every module follows **routes → controller → service → repo**:

| Layer | Does | Example |
| --- | --- | --- |
| routes | URL, role, Zod schema, idempotency | `rfiRoutes.post('/:id/approve', engineerOnly, withIdAnd(approveSchema), idempotent, controller.approve)` |
| controller | HTTP only: read the request, send the answer | `res.json(await service.approve(req.user, req.params.id, req.body, req.id))` |
| service | the rules and the transaction; audit rows in the same transaction | `approve()` → `applyTransition()` → `record()` |
| repo | SQL | `updateVersion(trx, { id, version }, values)` |

```
apps/
  api/                Express 5 API (ES modules)
    src/
      app.js          middleware and routers;  server.js  start and graceful shutdown
      config.js       every setting, validated with Zod (see .env.example)
      common/         auth, errors, validation, scope, idempotency, clock, logger, lifecycle
      db/             knex, migrations 001–015, seeds (PKG-1 panel set-up, PKG-2 realistic)
      modules/        admin, attachments, audit, auth, companies, health, layers, lookups,
                      packages, plans, progress, rfi (+ rules/), users, variant
    tests/            unit/ and integration/ (Jest + Supertest + Testcontainers)
  web/                React 18 + Vite
    src/
      api/            fetch client, token in memory, query hooks
      components/     ui, chainage inputs, strip, rfi dialogs, layout
      pages/          rfis, queue, dashboard, strip, stuck, plans, admin, login
      lib/            formatting, IST time, audit sentences, idempotency keys
    nginx.conf        static files, CSP and other headers, /api proxy
packages/
  shared/             chainage, intervals, months, IST time, constants, RFI state machine
docs/                 API.md, images/
.github/workflows/    ci.yml
```

## Data model

```mermaid
erDiagram
  companies ||--o{ users : employs
  companies ||--o{ packages : "contractor of"
  users }o--o{ packages : "user_packages"
  packages ||--o{ rfis : has
  layers ||--o{ rfis : "layer of"
  rfis ||--o{ rfis : "parent_rfi_id (revision)"
  rfis ||--o{ rfi_attachments : has
  packages ||--o{ monthly_plans : planned
  layers ||--o{ monthly_plans : planned
  packages ||--o{ rfi_number_seq : numbers
  users ||--o{ audit_log : "actor"
  users ||--o{ idempotency_keys : sends

  companies {
    bigint id PK
    text name UK
    text type "CONTRACTOR | CLIENT"
  }
  users {
    bigint id PK
    text email UK
    text password_hash
    text role "CONTRACTOR | ENGINEER | PM | ADMIN"
    bigint company_id FK
    boolean active
  }
  packages {
    bigint id PK
    text code UK "PKG-1"
    int start_ch "metres"
    int end_ch
    bigint contractor_company_id FK
  }
  layers {
    bigint id PK
    text code UK "EMB..BC"
    int seq UK "1 = bottom"
  }
  rfis {
    bigint id PK
    text rfi_no "PKG-1/WMM/0001"
    int revision "0, 1, 2"
    bigint package_id FK
    bigint layer_id FK
    int ch_from "metres"
    int ch_to
    int4range ch_range "generated [from,to)"
    text status
    bigint assigned_engineer_id FK
    bigint parent_rfi_id FK
    int version "optimistic lock"
    boolean at_risk "variant B"
    timestamptz revoked_at "variant B"
  }
  rfi_number_seq {
    bigint package_id FK
    bigint layer_id FK
    int next_no
  }
  rfi_attachments {
    bigint id PK
    bigint rfi_id FK
    text stored_name "uuid file name"
    text mime
  }
  monthly_plans {
    bigint package_id FK
    bigint layer_id FK
    date month
    numeric planned_km
  }
  audit_log {
    bigint id PK
    text entity
    text entity_id
    text action
    text field
    jsonb old_value
    jsonb new_value
    bigint actor_id FK
    text request_id
    timestamptz at
  }
  variant_settings {
    text code PK "B | D"
    boolean enabled
  }
  idempotency_keys {
    text key
    bigint user_id FK
    text route
    int status_code
    jsonb response_body
  }
  revoked_refresh_tokens {
    text jti PK
    timestamptz expires_at
  }
```

**Chainage is integer metres** (`12+300` → `12300`): no floating-point errors, exact comparisons,
and lengths are plain subtraction. **Ranges are half-open `[from, to)`**: 10+000–10+500 and
10+500–10+700 touch but do not overlap, the length is `to − from`, and splitting a range at a
point loses no metre and counts none twice. Postgres `int4range` uses the same convention.

**No overlap, guarded by the database** (migration 007): a generated range column and an exclusion
constraint over live statuses. Even if two submits race past the service check, the second insert
fails and the API answers 409 `OVERLAP`.

```sql
ch_range int4range GENERATED ALWAYS AS (int4range(ch_from, ch_to)) STORED;

ALTER TABLE rfis ADD CONSTRAINT rfis_no_overlap_live
EXCLUDE USING gist (package_id WITH =, layer_id WITH =, ch_range WITH &&)
WHERE (status IN ('SUBMITTED', 'SCHEDULED', 'INSPECTED', 'APPROVED', 'PARTLY_APPROVED'));
```

**Append-only audit log** (migration 011): every change is written to `audit_log` in the same
transaction as the change; triggers refuse to change or remove a row, also in sessions that turn
normal triggers off.

```sql
CREATE TRIGGER audit_log_no_update BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_readonly();   -- RAISE EXCEPTION 'audit_log is append-only'
CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON audit_log
  EXECUTE FUNCTION audit_log_readonly();
ALTER TABLE audit_log ENABLE ALWAYS TRIGGER audit_log_no_update;
ALTER TABLE audit_log ENABLE ALWAYS TRIGGER audit_log_no_truncate;
```

## Business rules

**State machine** (`packages/shared/src/stateMachine.js`, used by API and web). Anything else is
409 `INVALID_TRANSITION`; final statuses never change on that row.

| From | To | Who | Action |
| --- | --- | --- | --- |
| DRAFT | SUBMITTED | contractor | submit (layer rule, overlap rule, number) |
| SUBMITTED | SCHEDULED | any engineer of the package | schedule (becomes the assigned engineer) |
| SCHEDULED | INSPECTED | assigned engineer | inspect |
| INSPECTED | APPROVED / REJECTED / PARTLY_APPROVED | assigned engineer | approve / reject / partly approve |
| APPROVED, PARTLY_APPROVED | REVOKED | any engineer of the package | revoke (variant B) |
| REJECTED | – (new row DRAFT …/R*n*) | contractor | resubmit |

**Layer rule** (`rfi/rules/layerRule.js`): on submit, take the approved ranges of the layer directly
below (approved and partly approved, not revoked, not at risk), merge them, and subtract them from
the requested stretch. Anything left is missing → 422 `LAYER_NOT_READY` with the gaps:
*"GSB not approved on 10+500 to 10+700"*. EMB has no layer below.

**Overlap rule:** the service checks live RFIs of the same package and layer first (to name the RFI
in the way: *"WMM already requested on 10+200 to 10+600 by PKG-1/WMM/0003 (SUBMITTED)"*), under an advisory lock per
package and layer, and the `EXCLUDE` constraint above guards it in the database. Drafts and rejected
RFIs never block.

**Partial approval:** the engineer approves one contiguous part. The RFI shrinks to it and becomes
PARTLY_APPROVED; each piece left over becomes a REJECTED revision for the contractor with the reason.
Example: `PKG-1/WMM/0001` 10+000–10+500, approve 10+000–10+300 → `0001` PARTLY_APPROVED
10+000–10+300 and `0001/R1` REJECTED 10+300–10+500. A middle part gives two revisions (R1, R2).

**Revisions and numbering:** the number is taken on the first submit,
`<package>/<layer>/<4 digits>`, from `rfi_number_seq` with one atomic
`INSERT … ON CONFLICT DO UPDATE SET next_no = next_no + 1 RETURNING` — no gaps from races, no
duplicates. Resubmitting a rejected RFI creates a new row `…/R<n>` (one revision counter per
number) with `parent_rfi_id`; the rejected row stays as it was.

**Progress:** km done of a layer = length of the **merged** effectively approved ranges / 1000
(overlaps count once); percent = done / package length. "As on" a day counts approvals decided up
to the end of that IST day.

**Strip status priority** per segment: AT_RISK > APPROVED > UNDER_INSPECTION (submitted, scheduled,
inspected) > REVOKED > REJECTED > NOT_STARTED. Drafts do not show.

**Planned vs actual:** monthly planned km per layer (CSV upload or grid). Inside a month the plan
grows evenly per day. *Planned today* = all earlier months + this month × (day / days in month).
*Days behind* = today − the day on which the plan reached what is actually done (positive = behind,
negative = ahead, 0 = on track); NO_PLAN without plan rows, AHEAD_OF_PLAN when more is done than the
whole plan.

**Stuck stretches:** *idle* = approved stretches of a layer with no RFI of the next layer for more
than `STUCK_IDLE_DAYS` (30) days, dated by the latest approval; *waiting* = RFIs submitted more than
`WAITING_HOURS` (48) ago and not inspected yet.

**Two engineers at once:** every decision sends the `version` it saw;
`UPDATE rfis SET … , version = version + 1 WHERE id = ? AND version = ?` — exactly one update
succeeds, the other gets 0 rows and 409 `STALE_RFI` naming who decided and when.

**Audit trail:** every create, field change, status change, split, upload, login and admin change
is one row (`entity, entity_id, action, field, old_value, new_value, actor, request_id, at`),
written in the same transaction. Each RFI page shows its history; admins filter the whole log.

## Our variant: B — Revoked approval (plus D — Minimum length)

No variant was assigned, so we built **B** (always on) and **D** as a bonus behind a switch
(Admin → Variants, off by default; every switch change is audited).

**B — Revoked approval.** An engineer can revoke an approved or partly approved RFI after a failed
lab test (lab test reference + reason), for all of it or one part. Then:

- the revoked part is REVOKED and no longer counts; the parts kept stay approved as new revisions;
- every live RFI of a **higher** layer on that stretch becomes **at risk** (badge, banner with the
  reason, hatched on the strip, "0.500 km at risk" on the dashboard, an "At risk" tile);
- at-risk work does not count as done and cannot be approved (422 `RFI_AT_RISK`), only rejected;
- once the layer is approved again on the stretch, the risk clears bottom-up (WMM, then DBM, then
  BC) in the same transaction;
- "as on" an earlier day still shows the old figures (`revoked_at`, `at_risk_since`,
  `at_risk_cleared_at`).

Design choice: one meaning of **effective approved** (approved-like and not at risk at that
moment) inside `findApprovedRanges`, used by progress, the layer rule, planned vs actual, stuck
stretches and the strip, so they can never disagree.

**D — Minimum length.** With the switch on, an RFI must cover at least `MIN_RFI_LENGTH_M` (100 m),
unless it exactly fills a gap between approved stretches of its layer or is a revision that keeps
its parent's range. The form checks it live (`POST /rfis/check`).

**Code:** `apps/api/src/modules/variant/` (`revoke.service.js`, `atRisk.js`, `effectiveApproval.js`,
`minLengthRule.js`, `submission.js`, `variantSettings.js`), migration `014_variants.js`; web
`components/rfi/RevokeDialog.jsx`, `RevokeResult.jsx`, `pages/admin/VariantsAdminPage.jsx`,
`pages/rfis/form/StretchCheck.jsx`. Tests: `variantB.test.js`, `variantD.test.js`.

**Demo (30 s):** engineer1 → PKG-2 → `PKG-2/GSB/0006` (4+000–5+000) → *Revoke approval*, lab test
`LAB-2026-117` → the notice lists `PKG-2/WMM/0007` and `/0009` as at risk → strip shows GSB dark red
and WMM hatched → PM dashboard: GSB 5.0 → 4.0 km, WMM "3.000 km · 0.500 km at risk".

## API

Full reference: **[docs/API.md](docs/API.md)** (every endpoint with roles, body, success and errors).

- Base `/api/v1`, JSON, chainages as `"km+m"` in, metres + labels out.
- Errors are always `{ code, message, details }`; `message` names the exact stretch, time or rule.
- Main codes: 400 `VALIDATION_ERROR` · 401 `UNAUTHENTICATED`, `TOKEN_EXPIRED` · 403 `FORBIDDEN_ROLE`,
  `NOT_ASSIGNED` · 404 `NOT_FOUND` · 409 `STALE_RFI`, `OVERLAP`, `INVALID_TRANSITION` · 422
  `LAYER_NOT_READY`, `INVALID_PARTIAL`, `RFI_AT_RISK`, `RFI_TOO_SHORT` · 429 `TOO_MANY_REQUESTS` ·
  500 `INTERNAL_ERROR`.

## Security

- **Auth:** bcrypt passwords; 15-minute access token kept in memory only (never localStorage);
  7-day refresh token in an httpOnly, SameSite cookie, ended on logout (`jti` revocation); the
  account is checked on every request, so a deactivated user is stopped at once; login limited to
  5 per minute and IP.
- **Scoping:** every query is limited to the user's packages; anything outside is **404, not 403**,
  so ids cannot be probed. An isolation test calls every GET route with another package's ids.
- **Validation:** Zod on every body (strict — unknown fields are refused), query and parameter;
  length limits on all strings; chainage 0+000 to 999+999; page size ≤ 100.
- **Idempotency:** decisions accept `Idempotency-Key`; a retried click cannot act twice.
- **Uploads:** JPEG, PNG, PDF only, checked by MIME type, extension and first bytes; 5 × 10 MB per
  request, 20 per RFI; stored under random names outside the web root; downloads only through the
  authorised endpoint.
- **Headers and limits:** helmet on the API; CSP, X-Frame-Options, nosniff, Referrer-Policy on the
  web; 300 requests a minute per IP; JSON ≤ 1 MB; no stack traces or SQL in answers; X-Request-Id on
  every answer.
- **Data:** append-only audit log in the same transaction; graceful shutdown; the API refuses to
  start in production with the demo secrets.

## Testing

```bash
npm test                 # unit tests: shared, api, web
npm run test:e2e         # API integration tests against a real Postgres 16 (Testcontainers, needs Docker)
npm run test:coverage    # all workspaces with coverage targets (needs Docker)
npm run test:panel       # only the panel scenario, one line per step
npm run lint
```

| Workspace | Tests | Coverage (statements / branches) | Target |
| --- | --- | --- | --- |
| packages/shared | 518 unit | 100 % / 100 % | 95 % |
| apps/api | 144 unit + 763 integration | 99.7 % / 98.8 % (merged) | 85 % |
| apps/web | 481 unit (Vitest + Testing Library) | 97.3 % / 93.6 % | 70 % |

- **Covered:** every rule and state change through the HTTP API, scoping of every GET route, the
  seeds, migrations up and down, idempotency, security limits, every screen's main flows and errors.
- **Race tests:** two approvals at once (one 200, one 409), two overlapping submits at once (one
  wins, the database refuses the other), ten submits at once getting ten different numbers,
  partial approval against approval, two resubmits at once, demo reset while others read — all with real concurrent
  connections, no mocks.
- **Hygiene:** time comes from an injectable clock (tests set it); no sleeps; tests pass in random
  order; the integration suite runs in about 1.5 minutes. Deliberate-mistake runs (breaking a rule
  on purpose and checking that a test fails) were done for phases 19–25.
- **CI** (`.github/workflows/ci.yml`): lint, unit tests with coverage, integration tests with
  coverage, Docker build — on every push and pull request.

## Stack choice and why

- **Plain JavaScript (ES modules) everywhere** — one language for API, web and the shared rules;
  the chainage maths and the state machine live once in `packages/shared` and run in both.
- **Express 5 + Knex** — small and explicit; Knex builds the everyday queries, **raw SQL where
  Postgres features matter** (range types, `EXCLUDE`, advisory locks, `ON CONFLICT` numbering).
- **PostgreSQL 16** — `int4range` and exclusion constraints guard the no-overlap rule even under
  races, triggers keep the audit log append-only, transactions make every change and its audit row
  one unit.
- **React 18 + TanStack Query** — server state with caching and refetch after each decision; the
  API answers `allowedActions`, so the UI never re-implements the rules. Tailwind for styling,
  Recharts for the plan charts.
- **Zod, Jest + Supertest + Testcontainers, Vitest** — validation from one schema, and integration
  tests against the real database instead of mocks.

## Assumptions

All decisions taken where the brief was open are in **[ASSUMPTIONS.md](ASSUMPTIONS.md)**, numbered
and grouped by topic (chainage, roles, workflow, progress, plans, uploads, admin, variants,
platform).

## What I'd do next

- Notifications (email / in-app) for submitted, decided and at-risk RFIs.
- Change-your-own-password and password rules; SSO for the client company.
- Map view of the stretches (GIS chainage → coordinates) next to the strip.
- Offline-friendly inspection form for site engineers on phones, with photo capture.
- A database role without table ownership for the API, so even a compromised API cannot drop the audit triggers.
