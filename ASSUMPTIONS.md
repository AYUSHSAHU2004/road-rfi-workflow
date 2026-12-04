# Assumptions

Decisions taken where the brief was open, one per line, grouped by topic. Renumbered in Phase 26;
log entries in PROGRESS.md written before that refer to the old numbers (see git history).

## Chainage, units and time

1. Chainage is stored as integer metres (`12+300` → 12300); ranges are half-open `[from, to)`.
2. Chainage text may have leading zeros in the km part ("012+030" is 12+030) and spaces around it, but none inside; 0+000 to 999+999.
3. Empty or reversed ranges (to ≤ from) are ignored in the interval functions; an empty range never contains or intersects another.
4. Times are stored in UTC and shown in IST: dates "05 Mar 2026", times "05 Mar 2026, 14:30 IST" (24-hour clock).
5. Ages show two units: "2 d 4 h", below a day "4 h 10 min", below an hour "10 min"; a time in the future shows "0 min".
6. "As on" a day includes everything decided up to the end of that IST day; days after today cannot be chosen.
7. All "now" comes from one injectable clock; the services set `updated_at` and other times, database defaults are only a fallback.

## Users, roles and access

8. Every user belongs to a company: contractors to their contractor company, all other roles to the client company; the admin APIs enforce it.
9. Users see the packages of their scope: contractors by company, engineers and PMs by assignment, admins all; anything outside is 404, never 403.
10. Everyone who may see a package sees all its RFIs (also the contractor's drafts), its progress and its strip.
11. Any contractor user of the package's company may edit or delete a draft, not only the person who raised it.
12. PM and ADMIN never change the status of an RFI; only contractors and engineers do. Admins open the same dashboard, strip, stuck, plan and RFI pages as PMs.
13. Planned vs actual, stuck lists and plans are for PM, ADMIN and ENGINEER; only PM and ADMIN upload plans.
14. Any engineer of the package may schedule an RFI and becomes the assigned engineer; only the assigned engineer inspects and decides.
15. If the assigned engineer is deactivated, any engineer of the package may take the next step and becomes the assigned engineer (audited).
16. Admins can neither deactivate themselves nor give up their own admin role, so one admin always remains.
17. A temporary password is shown once and stays valid until it is reset; changing your own password is out of scope.
18. A disabled account gets ACCOUNT_DISABLED only with the right password, so the answer does not reveal which emails exist.
19. A missing, malformed or wrongly signed access token is UNAUTHENTICATED; only a valid but old one is TOKEN_EXPIRED; any refresh problem is INVALID_REFRESH.
20. All login attempts count for the limit of 5 per minute and IP, also successful ones; the counter is in memory, per API process.
21. Logout ends the refresh token of that browser only; other devices stay logged in, other tabs of the same browser are told at once.
22. A session also ends at once when the API says the account is disabled or the token is not accepted.
23. After login users get the page they asked for if their role may open it, otherwise their home page; after logout always the home page.

## Drafts and submit

24. Package, layer, range and the person who raised it are required also for drafts; the API requires a description of 1 to 2000 characters.
25. Editing a draft needs no version: edits apply one after the other and each adds 1 to `version`; an edit without changes does nothing.
26. Layer and overlap rules run on submit only; drafts may overlap anything. DRAFT is not "open": the overlap rule only sees submitted to approved RFIs, and rejected rows never block.
27. The layer rule runs before the overlap rule, so an RFI that breaks both gets LAYER_NOT_READY.
28. The layer below counts where its effectively approved ranges, merged, cover the stretch; EMB needs nothing below.
29. The OVERLAP message names the whole range of each RFI in the way, not only the shared part.
30. Submits of the same package and layer run one after the other (advisory lock), so the later of two overlapping ones is told which RFI is in the way.
31. Submitting does not check the package bounds again; the draft was already checked.
32. "Save & submit" of a new RFI saves the draft first; if the upload or the submit is refused, the draft stays and the user continues on its edit page.
33. The package of a started form does not change with the package switcher.

## Workflow, decisions and revisions

34. Terminal statuses are final for that row; resubmission creates a new revision row.
35. Rescheduling (SCHEDULED → SCHEDULED) is not supported; the engineer inspects on the scheduled date.
36. `scheduled_at` is the planned site visit; it may be up to 5 minutes in the past (clock differences). The dialog suggests tomorrow 10:00 IST, entered in IST.
37. An old version is reported (STALE_RFI) before a wrong status, so of two actions at once the loser always gets the same clear answer.
38. A partial approval approves exactly one contiguous sub-range; a middle part creates two remainder revisions.
39. PARTLY_APPROVED counts as approved for its (shrunk) range.
40. A remainder keeps the assigned engineer, visit and inspection data of the RFI it was cut from; the reason of the partial approval becomes its reject reason.
41. RFI numbers are `<package>/<layer>/<4 digits>[/R<revision>]`, package codes PKG-1, PKG-2; one revision counter per number.
42. "Already resubmitted" means a revision was made from this rejected RFI; leftovers of a partial approval do not block each other.
43. A resubmitted revision keeps its package and layer; range and description can be edited before submitting; it starts without attachments.
44. An RFI needs action when it is rejected and no revision was made from it yet; GET /rfis says so and can sort by it.
45. The schedule note and the approval remarks are stored with the RFI.
46. A change that came too late (409), an RFI assigned to someone else (403) or gone (404) closes the dialog and reloads; other errors stay in the dialog.
47. Partial-approval handles move in 10 m steps; typed chainages may be any metre. The preview numbers new revisions as the API will.

## Progress, strip and dashboard

48. Only effectively approved work counts (approved or partly approved, not revoked, not at risk); overlaps count once.
49. The strip shows one status per stretch: AT_RISK, then APPROVED, then UNDER_INSPECTION (submitted, scheduled, inspected), then REVOKED, then REJECTED, then NOT_STARTED; drafts do not show.
50. A strip segment lists every RFI on it, also older ones that did not decide its status; the legend adds up km per status in the visible window.
51. "Raise RFI here" is offered only where the layer below is approved, to contractors; the API checks again on submit.
52. The PNG export always shows the whole package, without the highlight.
53. "As on" applies to km done, days behind and planned km to date; the summary tiles are always right now.
54. "Approved this week" counts approvals (also partial) since Monday 00:00 IST; "open" are submitted, scheduled and inspected RFIs.
55. A layer badge is green when on track or ahead, amber up to 15 days behind, red after; "Plan done" beyond the whole plan, "No plan" without one.
56. The chart first shows the layer most behind; "Show all layers" draws all six on one km scale.

## Plans and stuck stretches

57. A plan grows evenly from day to day inside a month; a day counts as a whole, so a month's plan is reached at the end of its last day.
58. Equal to today's plan is on track; after flat months (0 km) days behind count from the end of the flat part.
59. A layer without plan rows is NO_PLAN, one with more done than its whole plan AHEAD_OF_PLAN, both without days.
60. The chart months are the same for all layers of a package and end with the last plan month.
61. A plan upload adds and overwrites values, never deletes months; at most 5000 CSV rows or 1000 JSON rows at once, all or nothing.
62. Any RFI of the next layer except a draft, also a rejected one, ends idleness of its range; joined idle pieces are dated by their latest approval.
63. An RFI is overdue while submitted or scheduled and submitted at least WAITING_HOURS (48) ago, measured to `inspected_at`.
64. Days idle are amber after 30 and red after 60 days; clicking an idle stretch opens the strip framed on it (`?focus=GSB:0+000-3+000`).

## Attachments

65. A file must fit its declared type three ways: MIME type, extension and first bytes (JPEG, PNG, PDF).
66. Up to 5 files of 10 MB per request and 20 per RFI; a request over a limit keeps none of its files; nginx accepts 55 MB so the API can answer with its own error.
67. Uploads and deletions appear in the RFI's audit trail and do not change its version.
68. Inspection photos are uploaded after the inspection is saved; if that fails, the inspection stays and the engineer is told.

## Admin, seeds and audit

69. Nothing is deleted by cascade: a row that others refer to cannot be deleted.
70. Reordering or adding layers is refused once there are RFIs (also drafts), because the layer rule depends on the order.
71. Package bounds shrink only if every RFI of the package stays inside; code and contractor are fixed once it has RFIs.
72. The audit log is append-only for everyone using the app (also sessions that turn triggers off); a database owner who drops the triggers is out of scope.
73. Audit entries written before the package codes were renamed keep the old numbers.
74. Seeds only fill an empty database; PKG-1 is the panel package (WMM, DBM, BC empty, EMB without gaps on 0+000–12+000), PKG-2 holds realistic data of all six layers.
75. Monthly plans are seeded for the last 6 months, the current month and the next 3 (IST months).
76. The demo reset exists only with DEMO_MODE=true (web: VITE_DEMO_MODE), needs RESET typed, and deletes everything including the audit log and uploads — the one exception to append-only.

## Variants (B and D)

77. No variant was assigned. B (revoked approval) is the main variant, always on; D (minimum length) is a bonus switch, off by default; switches are audited.
78. Variant A was not built, so curing hours of the layers are not shown.
79. Any engineer of the package may revoke (lab test reference + reason), for all or one part of an approved or partly approved RFI.
80. A partial revoke shrinks the original row to the revoked part first, then inserts the kept parts as approved revisions with the same decision.
81. Revoking flags every live RFI of a higher layer overlapping the revoked part as at risk; an RFI flagged again keeps its first `at_risk_since`.
82. An at-risk RFI cannot be approved or partly approved (422 RFI_AT_RISK naming the revoked stretch); it can be rejected.
83. At-risk work does not count; km at risk are shown apart ("3.000 km done · 0.500 km at risk"); a DBM RFI on an at-risk WMM is refused by the layer rule.
84. "As on" an earlier day counts an RFI as approved if it was decided by then and not yet revoked or at risk at that moment.
85. After any approval, at-risk RFIs above are re-checked bottom-up (WMM, DBM, BC) in the same transaction and cleared when every layer below is approved over their range.
86. A REVOKED RFI is not live, so a new RFI of that layer can be raised on the stretch at once.
87. D: an RFI shorter than MIN_RFI_LENGTH_M (100 m) is refused unless it exactly fills a gap between approved stretches of its layer or is a revision keeping its parent's range.
88. D runs inside the submit rules (after the layer rule, before the overlap rule); POST /rfis/check runs the same rules without saving.

## Platform, security and operation

89. If the database is unreachable at start, the API retries (DB_CONNECT_ATTEMPTS, 2 s apart), then keeps running with /health at 503.
90. Malformed requests are client errors: invalid JSON 400 INVALID_JSON, a body over 1 MB 413, other unreadable requests 4xx BAD_REQUEST.
91. Unknown fields in a request body are refused (400, named per field); query strings stay lenient.
92. An Idempotency-Key belongs to one user and route, lives 24 h, replays stored 2xx and 4xx answers, and is freed by a 5xx; the body of a repeat is not compared.
93. The general rate limit is 300 requests a minute per IP (API_RATE_LIMIT); users behind one office address share it; /health is not counted.
94. An incoming X-Request-Id is used only if it has 1–128 letters, digits, `_`, `.` or `-`; otherwise a new UUID is made.
95. Authorization, Cookie and Set-Cookie headers are never logged; /health is not logged.
96. All ids are bigserial numbers, not UUIDs.
97. Docker Compose runs the API with NODE_ENV=production and DEMO_MODE=true; database address, API port and upload folder are fixed there, everything else can be overridden in `.env`.
98. The API port is published on 127.0.0.1 only; the web container starts only when the API is healthy.
99. With NODE_ENV=production and DEMO_MODE=false the API refuses to start with the public secrets of docker-compose.yml.
100. The refresh cookie is secure in production unless COOKIE_SECURE says otherwise; Compose sets it false because it serves plain http.
101. A reply not in our error format (e.g. from a proxy) becomes UNEXPECTED_RESPONSE in the web app; "API: down" also covers 503.
102. The package in the address is its code (`?pkg=PKG-1`); without one, the first package the user can see.
