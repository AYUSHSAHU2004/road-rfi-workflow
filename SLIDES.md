# Slides

Content for 12 slides: title, 3–5 bullets, suggested visual. Screenshots are in `docs/images/`.

## 1. Problem and users

- Road works are paid and planned by **km done per layer**; today that number comes from spreadsheets and phone calls.
- An approved Request for Inspection (RFI) is the only trustworthy proof that a stretch of a layer is finished.
- Users: **contractor** (raises RFIs), **engineer** (inspects and decides), **project manager** (tracks progress), **admin**.
- Goal: progress that is always derived from approvals and can never be faked or double-counted.

*Visual:* a road cross-section with the six layers EMB, SG, GSB, WMM, DBM, BC, bottom-up.

## 2. Flow: contractor → engineer → PM

- Contractor: draft → submit a stretch of one layer (e.g. WMM 10+000–10+500).
- Engineer: schedule site visit → inspect → approve / reject / partly approve.
- Rejected work comes back as a revision (…/R1) to fix and resubmit.
- PM: dashboard km per layer, strip view, planned vs actual, stuck stretches.

*Visual:* the state machine (DRAFT → SUBMITTED → SCHEDULED → INSPECTED → APPROVED / PARTLY_APPROVED / REJECTED, + REVOKED).

## 3. Architecture

- React 18 + TanStack Query in nginx → Express 5 API → PostgreSQL 16, all in Docker Compose (one command).
- API modules follow routes → controller → service → repo; services own the transaction and the audit rows.
- Shared rules package (chainage, intervals, state machine) used by both API and web.
- The API returns `allowedActions`, so the UI never re-implements the rules.

*Visual:* the Mermaid architecture diagram from the README.

## 4. Data model

- Chainage as **integer metres**, ranges **half-open [from, to)**: exact maths, touching ≠ overlapping.
- `rfis` with a generated `int4range` column, `version` for locking, `parent_rfi_id` for revisions.
- `audit_log` append-only (triggers), `rfi_number_seq` for numbering, `monthly_plans` for the plan.
- 15 migrations, never edited once released.

*Visual:* the ER diagram (rfis in the middle).

## 5. The layer rule: 10+500–10+700

- On submit: merge the approved ranges of the layer below, subtract them from the requested stretch.
- PKG-1: GSB approved on 10+000–10+500 and 10+700–11+000 → hole 10+500–10+700.
- WMM 10+000–11+000 → 422 *"GSB not approved on 10+500 to 10+700"*; the form shows it live with a mini strip.
- WMM 10+000–10+500 → accepted as PKG-1/WMM/0001.

*Visual:* screenshot `refused-wmm.png` (yellow box + red gap in the mini strip).

## 6. Partial approval and revisions

- The engineer approves one contiguous part: 10+000–10+300 of 10+000–10+500.
- The RFI shrinks to it (PARTLY_APPROVED); the rest becomes PKG-1/WMM/0001/R1, REJECTED, with the reason.
- A middle part creates two revisions; one revision counter per RFI number.
- Resubmitting creates a new row; decided rows never change → full history.

*Visual:* screenshot `partial-approve.png` (range selector and the preview sentence).

## 7. Concurrency

- **Two engineers at once:** `UPDATE … WHERE id = ? AND version = ?` → one 200, one 409 *"already approved by … at …"*.
- **Overlapping submits at once:** advisory lock per package+layer, and the `EXCLUDE USING gist` constraint as the last guard in the database.
- **Numbering:** one atomic `INSERT … ON CONFLICT … RETURNING` → no duplicates, no gaps from races.
- **Retries:** Idempotency-Key on every decision; a double click cannot act twice.

*Visual:* two browser windows side by side, one success toast and one 409 banner (`two-engineers.png`).

## 8. Progress, strip view and dashboard

- Km done = merged effectively approved ranges / 1000 — overlaps count once; "as on" any past day.
- Strip view: one row per layer, colour per status, zoom package / 5 km / 1 km, side panel with the RFIs, PNG export.
- Dashboard: km and % per layer, plan badge (on track / x days behind), planned vs actual chart, summary tiles.
- Stuck stretches: approved but idle > 30 days, RFIs waiting > 48 h.

*Visual:* `strip-view.png` and `dashboard.png`.

## 9. Our variant: B — Revoked approval (+ D — Minimum length)

- Engineer revokes an approval after a failed lab test (all or part), with lab test reference and reason.
- Live RFIs of higher layers on that stretch become **at risk**: they stop counting, cannot be approved, show hatched on the strip and as "km at risk".
- When the layer is approved again, the risk clears bottom-up in the same transaction; past "as on" figures never change.
- D (switch, off by default): RFIs ≥ 100 m unless they exactly fill a gap; checked live in the form.

*Visual:* `revoke-at-risk.png` (revoke notice + hatched WMM on the strip).

## 10. Tests

- 1143 unit tests (shared 518, API 144, web 481) and 763 API integration tests against real Postgres 16 (Testcontainers).
- Coverage: shared 100 %, API 99.7 % (unit + integration), web 97 % — all with CI gates.
- Race tests with real concurrent connections; tests run in random order; no sleeps, injectable clock.
- `npm run test:panel` replays the whole panel scenario through the HTTP API.

*Visual:* terminal screenshot of `npm run test:panel` (`panel-test.png`) and the green CI badge.

## 11. Security

- 15-minute access token in memory, httpOnly refresh cookie ended on logout; bcrypt; login rate limit.
- Scope on every query; other packages answer **404, not 403**; isolation test over every GET route.
- Strict Zod validation (unknown fields refused), length limits, upload checks by MIME, extension and first bytes.
- Helmet + CSP, 300 requests/min per IP, no stack traces, append-only audit in the same transaction.

*Visual:* a request/response pair: unknown field → 400 *"status is not a known field"*.

## 12. Assumptions and next steps

- 102 written assumptions, grouped by topic (ASSUMPTIONS.md); key ones: half-open ranges, drafts may overlap, any engineer of the package may schedule, at-risk work does not count.
- Next: notifications; change-your-own-password and SSO; map view next to the strip; offline inspection form on phones; a database role without table ownership.
- Repo: one `docker compose up`, CI on every push, docs in README, docs/API.md, DEMO.md.

*Visual:* the README contents list and the CI badge.
