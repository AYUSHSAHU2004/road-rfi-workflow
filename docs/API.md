# API reference

Base path `/api/v1`. Requests and answers are JSON unless noted. Chainages are sent as `"km+m"` text
(`"10+500"`, 0+000 to 999+999) and returned as metres plus labels (`chFrom: 10500`,
`chFromLabel: "10+500"`). Times are ISO 8601 in UTC; the web app shows them in IST.

## Conventions

- **Login:** every endpoint needs `Authorization: Bearer <accessToken>` except `/health` and the
  three `/auth` endpoints. The access token lives 15 minutes; the refresh token is an httpOnly cookie
  (`rfi_refresh`, path `/api/v1/auth`, 7 days).
- **Scope:** contractors see the packages of their company, engineers and PMs the packages they are
  assigned to, admins all. Anything outside a user's scope answers **404**, never 403, so ids cannot
  be probed. A wrong role answers 403 `FORBIDDEN_ROLE`.
- **Bodies are strict:** an unknown field is 400 `VALIDATION_ERROR` with
  `{ field: "status", message: "is not a known field" }`. Endpoints without a body refuse one.
- **Lists:** `{ items }`; paged lists `{ items, page, pageSize, total }` (pageSize 20 by default, at
  most 100; page at most 10000).
- **Idempotency:** decisions (submit, resubmit, schedule, inspect, approve, reject, partial-approve,
  revoke) take an optional `Idempotency-Key` header (8–100 letters, digits, `-`, `_`). A repeat with
  the same key gets the stored answer and the header `Idempotent-Replayed: true`; keys are per user
  and route and expire after 24 h.
- **Optimistic locking:** decisions send the `version` the user saw. If someone was faster the
  answer is 409 `STALE_RFI`, naming who did what and when.
- **Request id:** every answer has `X-Request-Id` (an incoming safe one is kept); 500s are logged
  with it.
- **Rate limits:** login 5 per minute and IP; everything else 300 per minute and IP
  (`API_RATE_LIMIT`).

## Error shape

```json
{ "code": "LAYER_NOT_READY", "message": "GSB not approved on 10+500 to 10+700", "details": { "layer": "GSB", "missing": [{ "from": 10500, "to": 10700, "fromLabel": "10+500", "toLabel": "10+700" }] } }
```

`message` is written for people and names the exact stretch, time or rule. A 500 is always
`{ "code": "INTERNAL_ERROR", "message": "Something went wrong. Please try again later.", "details": {} }`
without stack or SQL.

## Error codes

| Status | Codes |
| --- | --- |
| 400 | `VALIDATION_ERROR` (`details.fields: [{ field, message }]`), `INVALID_JSON`, `INVALID_TEXT`, `BAD_REQUEST`, `INVALID_IDEMPOTENCY_KEY`, `SCHEDULE_IN_PAST`, `AS_ON_IN_FUTURE`, `NO_FILES`, `INVALID_UPLOAD`, `FILE_TYPE` (not JPEG, PNG or PDF by MIME type, extension and first bytes), `UNKNOWN_LAYER`, `UNKNOWN_PACKAGE`, `UNKNOWN_COMPANY` |
| 401 | `UNAUTHENTICATED`, `TOKEN_EXPIRED`, `ACCOUNT_DISABLED`, `INVALID_CREDENTIALS`, `INVALID_REFRESH` |
| 403 | `FORBIDDEN_ROLE`, `NOT_ASSIGNED`, `NOT_UPLOADER`, `CANNOT_CHANGE_OWN_ROLE`, `CANNOT_DEACTIVATE_SELF` |
| 404 | `NOT_FOUND` (also for everything outside the user's scope), `FILE_MISSING` (row without its file) |
| 409 | `STALE_RFI`, `INVALID_TRANSITION`, `NOT_EDITABLE`, `NOT_REJECTED`, `ALREADY_RESUBMITTED`, `OVERLAP`, `CONCURRENT_CHANGE`, `DUPLICATE`, `REQUEST_IN_PROGRESS`, `ATTACHMENTS_CLOSED`, `LAYERS_FIXED`, `PACKAGE_HAS_RFIS`, `RFIS_OUTSIDE`, `COMPANY_IN_USE`, `VARIANT_DISABLED` |
| 413 | `PAYLOAD_TOO_LARGE` (JSON over 1 MB), `FILE_TOO_LARGE` (file over 10 MB) |
| 422 | `LAYER_NOT_READY`, `OUT_OF_PACKAGE`, `INVALID_PARTIAL`, `REVISION_TARGET_FIXED`, `RFI_AT_RISK`, `INVALID_REVOKE`, `RFI_TOO_SHORT`, `TOO_MANY_FILES`, `IDEMPOTENCY_KEY_REUSED`, `PLAN_INVALID`, `COMPANY_ROLE_MISMATCH`, `NOT_A_CONTRACTOR` |
| 429 | `TOO_MANY_ATTEMPTS` (login), `TOO_MANY_REQUESTS` |
| 500 | `INTERNAL_ERROR` |
| 503 | `/health` only, when the database is down |

## The RFI object

`GET /rfis/:id` and the decisions answer with:

`id, rfiNo, revision, displayNo, status, chFrom, chTo, chFromLabel, chToLabel, lengthM,
package {id, code}, layer {code, name, seq}, description, raisedBy {id, name},
assignedEngineer, decidedBy, revokedBy, createdAt, updatedAt, submittedAt, scheduledAt,
inspectedAt, decidedAt, revokedAt, scheduleNote, inspectionNotes, decisionRemarks, rejectReason,
revokeReason, labTestRef, atRisk, atRiskReason, atRiskSince, parentRfiId, actionNeeded, overdue,
version` — and on `GET /rfis/:id` also `revisionChain`, `parent` and `allowedActions` (what this user
may do now, e.g. `["approve", "reject", "partialApprove"]`).

Statuses: `DRAFT, SUBMITTED, SCHEDULED, INSPECTED, APPROVED, PARTLY_APPROVED, REJECTED, REVOKED`.

## Endpoints

### Health and login

| Method | Path | Roles | Body / query | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| GET | /health | public | – | 200 `{ status: "ok", db: "up", time }` | 503 `{ status: "degraded", db: "down" }` |
| POST | /auth/login | public | `{ email, password }` | 200 `{ accessToken, user }` + refresh cookie | 401 `INVALID_CREDENTIALS`, `ACCOUNT_DISABLED`; 429 `TOO_MANY_ATTEMPTS` |
| POST | /auth/refresh | refresh cookie | – | 200 `{ accessToken }` | 401 `INVALID_REFRESH` (missing, expired, logged out, disabled) |
| POST | /auth/logout | public | – (cookie optional) | 204; ends that refresh token, clears the cookie | – |
| GET | /me | all | – | 200 user with company and visible packages | 401 |

### Lookups

| Method | Path | Roles | Body / query | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| GET | /layers | all | – | `{ items }` bottom-up: EMB, SG, GSB, WMM, DBM, BC | – |
| GET | /packages | all | – | `{ items }` visible packages with bounds and contractor | – |
| GET | /packages/:id | all | – | one package | 404 |
| GET | /engineers | all | `?packageId=` | `{ items }` active engineers of the package | 404 |
| GET | /variants | all | – | `{ items: [{ code, name, description, enabled, updatedAt }] }` (B, D) | – |

### RFIs

| Method | Path | Roles | Body / query | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| GET | /rfis | all | `?packageId, layerCode, status (comma list), from, to, q, assignedTo=me, page, pageSize, sort` (`submitted_at`, `created_at`, `updated_at`, `ch_from`, `rfi_no`, `status`, `action_needed`, `overdue` with `:asc`/`:desc`) | paged list of RFIs | 400 |
| GET | /rfis/:id | all | – | RFI with `revisionChain`, `parent`, `allowedActions` | 404 |
| GET | /rfis/:id/audit | all | – | `{ items }` history of that RFI, newest first | 404 |
| POST | /rfis | CONTRACTOR | `{ packageId, layerCode, chFrom, chTo, description }` | 201 draft | 400, 404, 422 `OUT_OF_PACKAGE` |
| PUT | /rfis/:id | CONTRACTOR | any of the draft fields | 200 draft | 404, 409 `NOT_EDITABLE`, 422 `OUT_OF_PACKAGE`, `REVISION_TARGET_FIXED` |
| DELETE | /rfis/:id | CONTRACTOR | – | 204 | 404, 409 `NOT_EDITABLE` |
| POST | /rfis/check | CONTRACTOR | `{ packageId, layerCode, chFrom, chTo, rfiId? }` | `{ lengthM, problems: [{ code, message, details }], minimumLength }` — the submit rules without saving | 400, 404 |
| POST | /rfis/:id/submit | CONTRACTOR | – | 200 RFI with its number, e.g. `PKG-1/WMM/0001` | 409 `INVALID_TRANSITION`, `OVERLAP`; 422 `LAYER_NOT_READY`, `RFI_TOO_SHORT` (variant D) |
| POST | /rfis/:id/resubmit | CONTRACTOR | `{ version }` | 201 new DRAFT revision `…/R1` | 409 `NOT_REJECTED`, `ALREADY_RESUBMITTED`, `STALE_RFI` |
| POST | /rfis/:id/schedule | ENGINEER of the package | `{ version, scheduledAt, note? }` | 200 RFI, user becomes the assigned engineer | 400 `SCHEDULE_IN_PAST`; 409 `STALE_RFI`, `INVALID_TRANSITION` |
| POST | /rfis/:id/inspect | assigned ENGINEER | `{ version, notes }` | 200 RFI | 403 `NOT_ASSIGNED`; 409 |
| POST | /rfis/:id/approve | assigned ENGINEER | `{ version, remarks? }` | 200 RFI | 403 `NOT_ASSIGNED`; 409; 422 `RFI_AT_RISK` |
| POST | /rfis/:id/reject | assigned ENGINEER | `{ version, reason }` (≥ 5 characters) | 200 RFI | 403; 409 |
| POST | /rfis/:id/partial-approve | assigned ENGINEER | `{ version, approvedFrom, approvedTo, reason }` | 200 `{ approved, remainders }` | 403; 409; 422 `INVALID_PARTIAL`, `RFI_AT_RISK` |
| POST | /rfis/:id/revoke | ENGINEER of the package | `{ version, labTestRef, reason, revokedFrom?, revokedTo? }` | 200 `{ revoked, approved, atRisk }` (variant B) | 409 `VARIANT_DISABLED`, `STALE_RFI`, `INVALID_TRANSITION`; 422 `INVALID_REVOKE` |

If the assigned engineer has been deactivated, any engineer of the package may inspect or decide
and becomes the assigned engineer.

### Attachments

| Method | Path | Roles | Body / query | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| GET | /rfis/:id/attachments | all | – | `{ items, canUpload }` | 404 |
| POST | /rfis/:id/attachments | CONTRACTOR (draft or rejected), assigned ENGINEER | multipart `files`: up to 5 JPEG/PNG/PDF of 10 MB; at most 20 per RFI | 201 `{ items }` | 400 `NO_FILES`, `INVALID_UPLOAD`; 409 `ATTACHMENTS_CLOSED`; 400 `FILE_TYPE`; 413 `FILE_TOO_LARGE`; 422 `TOO_MANY_FILES` |
| GET | /attachments/:attachmentId/download | all | – | the file (`Content-Disposition: attachment`) | 404 |
| DELETE | /attachments/:attachmentId | uploader | – | 204 | 403 `NOT_UPLOADER`; 404; 409 `ATTACHMENTS_CLOSED` |

### Progress and management

| Method | Path | Roles | Body / query | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| GET | /packages/:id/progress | all | `?asOn=YYYY-MM-DD` (IST day, not in the future) | `{ packageId, asOn, layers: [{ layer, doneM, doneKm, percent, atRiskM, atRiskKm }] }` | 400 `AS_ON_IN_FUTURE`, 404 |
| GET | /packages/:id/strip | all | – | `{ packageId, layers: [{ layer, segments: [{ from, to, fromLabel, toLabel, status, rfiIds }] }] }` | 404 |
| GET | /packages/:id/strip/rfis | all | `?layer=GSB&from=10+000&to=10+500` | `{ items }` RFIs on that stretch | 400 `UNKNOWN_LAYER`, 404 |
| GET | /packages/:id/planned-vs-actual | PM, ADMIN, ENGINEER | `?asOn=` | per layer: monthly `points`, `todayPlannedKm`, `todayActualKm`, `daysBehind`, `status` | 400, 403, 404 |
| GET | /packages/:id/stuck | PM, ADMIN, ENGINEER | – | `{ idleDays, waitingHours, idle: [...], waiting: [...] }` | 403, 404 |
| GET | /packages/:id/summary | PM, ADMIN, ENGINEER | – | `{ openRfis, overdueCount, rejectedAwaitingResubmit, approvedThisWeek, atRiskCount }` | 403, 404 |
| GET | /plans | PM, ADMIN, ENGINEER | `?packageId, month=YYYY-MM` | `{ items }` plan values | 403 |
| POST | /plans/upload | PM, ADMIN | CSV in multipart `file` (≤ 1 MB) or JSON `{ rows: [{ package, layer, month, plannedKm }] }` (≤ 1000) | `{ inserted, updated, unchanged }`; all or nothing | 422 `PLAN_INVALID` with the line of each problem |

### Admin (ADMIN only)

| Method | Path | Body / query | Success | Errors |
| --- | --- | --- | --- | --- |
| GET | /admin/companies | – | `{ items }` | – |
| POST | /admin/companies | `{ name, type }` | 201 company | 409 `DUPLICATE` |
| PUT | /admin/companies/:id | `{ name?, type? }` | company | 409 `COMPANY_IN_USE`, `DUPLICATE` |
| GET | /admin/packages | – | `{ items }` | – |
| POST | /admin/packages | `{ code, name, startCh, endCh, contractorCompanyId }` | 201 package | 409 `DUPLICATE`; 422 `NOT_A_CONTRACTOR` |
| PUT | /admin/packages/:id | the same fields, all optional | package | 409 `PACKAGE_HAS_RFIS`, `RFIS_OUTSIDE` |
| GET | /admin/layers | – | `{ items }` | – |
| POST | /admin/layers | `{ code, name, curingHours? }` | 201 layer on top | 409 `LAYERS_FIXED` |
| PUT | /admin/layers/:id | `{ name?, curingHours?, seq? }` | layer | 409 `LAYERS_FIXED` (order fixed once there are RFIs) |
| GET | /admin/users | `?role, companyId, active, q` | `{ items }` with company and packages | – |
| POST | /admin/users | `{ name, email, role, companyId }` | 201 `{ user, temporaryPassword }` | 400 `UNKNOWN_COMPANY`; 409 `DUPLICATE`; 422 `COMPANY_ROLE_MISMATCH` |
| PUT | /admin/users/:id | `{ name?, role?, companyId?, active? }` | user | 403 `CANNOT_CHANGE_OWN_ROLE`, `CANNOT_DEACTIVATE_SELF` |
| PUT | /admin/users/:id/packages | `{ packageIds }` (replaces) | user | 400 `UNKNOWN_PACKAGE` |
| POST | /admin/users/:id/reset-password | – | `{ temporaryPassword }` | 404 |
| GET | /admin/audit | `?entity, entityId, actorId, action, from, to (IST days), page, pageSize` | paged audit log, newest first | 400 |
| PUT | /admin/variants/:code | `{ enabled }` for `B` or `D` | variant; audited | 404 |
| POST | /admin/reset-demo | `{ confirm: "RESET" }` | 204; database back to the seeds | 404 unless `DEMO_MODE=true` |
