# Demo script

A 4-minute screen recording of the panel scenario, the variant and the tests, then the prepared
answers for "live change" requests.

## Pre-demo checklist

- [ ] `docker compose up` is running; http://127.0.0.1:3000 loads (the Windows note: use 127.0.0.1, not localhost).
- [ ] **Reset the demo data** shortly before: Admin → Audit log → *Reset demo* → type `RESET`
      (or `docker compose down -v && docker compose up`), so dates and "days idle" are fresh and
      `PKG-1/WMM/0001` is free.
- [ ] **Window A** (normal): logged out, on the login page. **Window B** (private / other browser):
      logged in as **engineer2@demo.com** (password `demo123`), left on the inspection queue.
- [ ] Browser zoom 110–125 %, window about 1400 × 900, bookmarks bar hidden.
- [ ] Notifications off (Windows Focus assist / Do not disturb), other tabs and chat apps closed.
- [ ] A terminal at the repo root with Docker running, `npm ci` done, font large; type
      `npm run test:panel` but do not press Enter yet.
- [ ] Test once that the screen recorder captures both windows and the terminal.

## Script (4:00)

| Time | Do | Say |
| --- | --- | --- |
| 0:00 | Window A: login page → click **Contractor** (demo button). | "Suresh is the contractor on PKG-1. The only source of progress is an approved inspection." |
| 0:10 | **New RFI** → package PKG-1, layer **WMM**, From `10+000`, To `11+000`. | "He wants the whole kilometre of WMM inspected." |
| 0:20 | Stop on the yellow box *"This stretch would be refused — GSB not approved on 10+500 to 10+700"* and the mini strip with the red gap. Type a description, **Save & submit** → the red refusal with the same message. | "GSB below has a 200 m hole, so WMM cannot be inspected there. The form tells him while typing, and the API refuses the submit with the exact stretch. The draft stays." |
| 0:45 | Change **To** to `10+500` → green "This stretch can be submitted" → **Save & submit**. Page shows **PKG-1/WMM/0001 · Submitted**. | "Only the part where GSB is approved. It gets its number on submit." |
| 1:05 | Log out → **Engineer 1** → queue → open PKG-1/WMM/0001 → **Schedule** (tomorrow 10:00) → **Inspect** (notes "Levels and compaction checked"). | "Ravi schedules the site visit and records the inspection." |
| 1:20 | **Partly approve** → drag or type To `10+300` → the preview says *10+000 to 10+300 will be approved. 10+300 to 10+500 becomes R1* → reason "Surface uneven from 10+300" → **Approve part**. | "Only 300 m pass. The rest goes back to the contractor as revision R1 with the reason." |
| 1:40 | Log out → **Project manager** → Dashboard PKG-1: WMM card **0.300 km**. | "Progress comes only from approvals: WMM went from 0 to 0.3 km." |
| 2:00 | Window A as Engineer 1 and Window B as Engineer 2: open the same inspected RFI in both (PKG-2 queue "To decide", or schedule/inspect a GSB RFI on PKG-1 11+000–11+500 beforehand). Click **Approve** in both, quickly. | "Two engineers decide the same RFI at the same moment." |
| 2:15 | One shows *approved*; the other a banner *"This RFI was already approved by … at … IST. Refresh to see the latest."* | "A version column makes exactly one win; the other gets a clear message, not a silent overwrite." |
| 2:30 | **Strip view** PKG-1 → zoom **1 km** → click the WMM segment 10+000–10+300 → side panel lists the RFI; hover GSB 10+500–10+700 (not started). | "One row per layer, bottom-up. You see at a glance where each layer stands and why WMM stops at 10+300." |
| 3:00 | Log in as **Engineer 1** → PKG-2 → RFI **PKG-2/GSB/0006** (4+000–5+000) → **Revoke approval**, lab test `LAB-2026-117`, reason → notice lists PKG-2/WMM/0007 and /0009 as at risk → open WMM/0007: "At risk" badge and banner, no Approve button → strip PKG-2: GSB dark red, WMM hatched. | "Our variant B: a failed lab test revokes an approval. Work on top becomes at risk, stops counting and cannot be approved until GSB is approved again." |
| 3:30 | Open PKG-1/WMM/0001 → **History**: created, submitted, scheduled, inspected, split. (Admin → Audit log for the whole log.) | "Every change is in an append-only audit log, written in the same transaction; even the database refuses to edit it." |
| 3:50 | Terminal: press Enter on `npm run test:panel`. | "The same scenario as an automated test against a real Postgres, with default switches and with variant D on." |
| 4:00 | Six `[PASS] Step` lines per run, "2 passed". | "Thank you." |

Tips: if a click fails, keep talking and repeat it; the refusal and the partial approval are the
two moments to pause on. The dashboard is lazy-loaded; open it once before recording.

## Live change prep

Run `npm test` and the matching integration test after each change; `npm run lint` before commit.

### 1. Idle threshold 30 → 15 days

- **Config:** `STUCK_IDLE_DAYS=15` in `.env` (host) or `docker-compose.yml` → `api.environment.STUCK_IDLE_DAYS` default; the code default is in `apps/api/src/config.js`.
- **Colours on the stuck page:** `apps/web/src/pages/stuck/StuckPage.jsx` → `IDLE_WARNING_DAYS = 30`, `LONG_IDLE_DAYS = 60`.
- The page subtitle reads the value from the API (`idleDays`), nothing else to change.
- Check: `npm run test:e2e -- management` (stuck tests use the config value).

### 2. Add a new status (for example `ON_HOLD` from SCHEDULED)

1. `packages/shared/src/constants.js` → add to `RFI_STATUS` (and to `LIVE_STATUSES` if it should block overlaps).
2. `packages/shared/src/stateMachine.js` → add the edges, e.g. `[SCHEDULED]: edges(…, { to: ON_HOLD, role: ENGINEER, action: 'hold' })` and back.
3. New migration `apps/api/src/db/migrations/016_on_hold.js` → drop and re-add `rfis_status_check` (copy the pattern of `014_variants.js`); if live, re-create `rfis_no_overlap_live`.
4. API action: a service function like `schedule` in `apps/api/src/modules/rfi/rfi.service.js` (`act(...)` with `to: RFI_STATUS.ON_HOLD`), a schema in `rfi.schemas.js` (`z.strictObject`), a route in `rfi.routes.js` with `idempotent`.
5. Web: label in `apps/web/src/lib/rfiStatus.js`, colour in `components/ui/StatusChip.jsx`, a dialog in `components/rfi/` and an entry in `ENGINEER_ACTIONS` (`useEngineerActions.jsx`). The button appears by itself through `allowedActions`.
6. Strip: `apps/api/src/modules/progress/segments.js` decides which strip status it maps to.
7. Tests: `packages/shared/tests/stateMachine.test.js`, `rfi.workflow.test.js`.

### 3. Add a field to the RFI form (for example "Thickness (mm)")

1. Migration `016_rfi_thickness.js`: `table.integer('thickness_mm')` on `rfis`.
2. `apps/api/src/modules/rfi/rfi.schemas.js` → `draftFields.thicknessMm: z.int().min(1).max(1000).optional()`.
3. `rfi.service.js` → add `thickness_mm` to `DRAFT_COLUMNS` and map it in `toDraftColumns`.
4. `rfi.mapper.js` → `thicknessMm: row.thickness_mm` in `toDto`.
5. Web: `pages/rfis/form/RfiForm.jsx` (field + `toInput`), `RfiNewPage.jsx` / `RfiEditPage.jsx` (initial value), `pages/rfis/detail/DetailsCard.jsx` (show it), `lib/auditText.js` `FIELD_LABELS` (history label).
6. Tests: `rfi.test.js` (exact DTO), `tests/pages/rfiForm.test.jsx`.

### 4. Block RFIs on Sundays

- Rule file `apps/api/src/modules/rfi/rules/sundayRule.js`: `if (isSundayIST(clock.now())) throw unprocessable('NO_SUNDAY_SUBMIT', 'RFIs cannot be submitted on Sundays (IST)')` — use `toDateIST` from `@rfi/shared` and the injectable `clock`.
- **Hook:** `validateSubmission` in `apps/api/src/modules/variant/submission.js` — the one place the submit and the live check (`POST /rfis/check`) both use, so the form shows it while typing. (For only the submit: `submit()` in `rfi.service.js`.)
- Test with `clock.setNow(new Date('2026-12-06T06:00:00Z'))` (a Sunday) in `rfi.submit.test.js`.

### 5. Change the strip colours

- `apps/web/src/components/strip/stripStatus.js` → `STRIP_STYLES`: `fill` (SVG and PNG export), `swatch` and `chip` (Tailwind classes). The at-risk hatch is the `<pattern id="strip-at-risk">` in `StripSvg.jsx`.
- Brand status colours used elsewhere: `apps/web/tailwind.config.js` (`status-approved`, `status-inspection`, `status-rejected`).
- Check: `npx vitest run tests/components/strip.test.jsx` (the PNG test compares fills with the style map).

### 6. Add a column to the stuck table (for example "Engineer who approved")

1. API: `apps/api/src/modules/progress/stuck.service.js` → add the value to the objects of `findIdleOfLayer` (or `findWaitingRfis`); the approvals come from `findApprovedRanges` in `progress.repo.js` (add `decided_by` and a join for the name).
2. Web: `apps/web/src/pages/stuck/StuckPage.jsx` → add `{ key, header, render }` to the columns of the table and to the CSV export columns.
3. Tests: `management.test.js` (API answer), `tests/pages/stuck.test.jsx`.
