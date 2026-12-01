# PROGRESS.md — RFI Workflow with Layer-wise Progress (Assignment 4)

> **For any new AI chat:** read this file, `ASSUMPTIONS.md` and `README.md` before doing anything.
> **At the end of every phase:** update "Current status", tick the phase, and add a Phase log entry.
> Never delete old log entries. Never change a "Decision" without asking the user first.

---

## Current status

- **Current phase:** 2
- **Last updated:** 2026-12-01
- **Next step:** Phase 2 — API skeleton
- **Blockers:** none
- **Variant assigned by Rodic:** _(fill in: A / B / C / D)_

---

## Phase checklist

**Setup**
- [x] Phase 1 — Monorepo and tooling
- [ ] Phase 2 — API skeleton (Express, errors, validation, clock, health)
- [ ] Phase 3 — Web skeleton (Vite, Tailwind, router, query, API client)
- [ ] Phase 4 — Docker Compose, one-command start

**Core logic**
- [ ] Phase 5 — Shared: chainage + intervals (+ tests)
- [ ] Phase 6 — Shared: state machine (+ tests)

**Database**
- [ ] Phase 7 — Schema, EXCLUDE constraint, audit trigger, test DB helpers
- [ ] Phase 8 — Seed data (panel set-up + realistic data + plans)

**Backend**
- [ ] Phase 9 — Auth and users
- [ ] Phase 10 — Audit service + RFI drafts and reads
- [ ] Phase 11 — Submit: layer rule, overlap rule, numbering
- [ ] Phase 12 — Workflow transitions, optimistic locking, resubmit
- [ ] Phase 13 — Partial approval + attachments
- [ ] Phase 14 — Progress + strip APIs + panel scenario test
- [ ] Phase 15 — Planned vs actual, stuck stretches, plan upload
- [ ] Phase 16 — Admin APIs, lookups, audit viewer, demo reset (+ API reference)

**Frontend**
- [ ] Phase 17 — Auth, layout, shared components
- [ ] Phase 18 — Contractor screens
- [ ] Phase 19 — Engineer screens and decisions
- [ ] Phase 20 — PM dashboard + planned vs actual
- [ ] Phase 21 — Strip view
- [ ] Phase 22 — Stuck stretches, plan upload, admin, audit log

**Variant + finish**
- [ ] Phase 23 — Assigned variant
- [ ] Phase 24 — Security and robustness hardening
- [ ] Phase 25 — Test completion, CI, fresh-clone check
- [ ] Phase 26 — README, ASSUMPTIONS, DEMO script, slide notes

---

## Decisions (fixed — ask before changing)

- **Stack:** React 18 + Vite (plain JS), TanStack Query, React Router, Tailwind, Recharts | Node 20 + Express 5 (ES modules) | PostgreSQL 16 + Knex + pg | Zod | jsonwebtoken + bcrypt | Jest + Supertest + Testcontainers | Vitest (web) | Docker Compose.
- **Ports:** web 3000, api 4000, db 5432. API base path `/api/v1`.
- **Chainage in the API:** requests use "km+m" strings; responses return metres and labels.
- **Time:** stored UTC (timestamptz), shown IST. All "now" from the injectable clock.
- **Repo:** npm workspaces — `apps/api`, `apps/web`, `packages/shared`.
- **Backend pattern:** routes → controller (HTTP only) → service (rules + transaction) → repo (SQL).
- **Chainage:** integer metres (`12+300` → `12300`), ranges half-open `[from, to)`.
- **No overlap:** Postgres `EXCLUDE USING gist` on (package, layer, range) for live statuses.
- **Concurrency:** `version` column, `UPDATE … WHERE id = ? AND version = ?` → 0 rows = 409 STALE_RFI.
- **Audit:** `audit_log` is append-only (DB trigger blocks UPDATE/DELETE), written in the same transaction.
- **Error shape:** `{ code, message, details }`.
- **Git:** the user commits and pushes himself. Give plain commands, no AI attribution lines.

---

## How to run

```bash
docker compose up            # app on http://localhost:3000, API on /api/v1
npm test                     # unit tests
npm run test:e2e             # integration tests (needs Docker)
```

Demo logins (password `demo123`): contractor1@demo.com, contractor2@demo.com, engineer1@demo.com, engineer2@demo.com, pm@demo.com, admin@demo.com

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

---

## Open issues / TODO (running list)

- Dev machine: a Windows Postgres service already uses port 5432. Make the host port configurable in Docker Compose (Phase 4) or stop that service.
- Dev machine: the repo is inside OneDrive, which can lock files in `node_modules`.
- `npm audit`: 18 moderate findings, all through Jest's `glob`/`minimatch` (dev only; `npm audit fix` does not resolve them). Production dependencies: 0.
- PHASE_PROMPTS.md (named in the original template) is not in the repo.
- Assumptions proposed in chat, to confirm and copy to ASSUMPTIONS.md in their phases: (a) partial approval shrinks the RFI's range to the approved part, the original stays in the audit log; (b) one revision counter per base number, leftovers R1 and R2, then resubmitting R1 gives R3; (c) the layer-below check uses merged approved ranges, EMB has no layer below; (d) overlap and layer rules are checked on submit, not for drafts.

---

## Panel scenario checklist (must stay green)

- [ ] GSB approved on 10+000–10+500 and 10+700–11+000 (seeded)
- [ ] WMM 10+000–11+000 refused with "GSB not approved on 10+500 to 10+700"
- [ ] WMM 10+000–10+500, partly approved 10+000–10+300 → WMM km done = 0.3
- [ ] Approve one RFI from two browsers at once → one succeeds, other sees clear message
- [ ] Assigned variant works and is tested
