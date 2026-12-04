# Assumptions

1. Chainage stored as integer metres; ranges are half-open [from, to).
2. If the database is unreachable at start, the API logs the error and keeps running; `/api/v1/health` returns 503 until the database is back.
3. Malformed requests are client errors, not 500: invalid JSON is 400 INVALID_JSON, a body over 1 MB is 413 PAYLOAD_TOO_LARGE, other unreadable requests are BAD_REQUEST with a 4xx status.
4. An incoming X-Request-Id is used only if it has 1 to 128 letters, digits, `_`, `.` or `-`; otherwise a new UUID is generated.
5. Authorization, Cookie and Set-Cookie headers are never written to the logs.
6. The UI shows dates as "05 Mar 2026" and times as "05 Mar 2026, 14:30 IST" (24-hour clock).
7. Ages show two units: "2 d 4 h", below a day "4 h 10 min", below an hour "10 min". A time in the future shows "0 min".
8. "API: down" also covers an API that answers but cannot reach the database (503).
9. A reply that is not in our error format (for example from a proxy) becomes the error code UNEXPECTED_RESPONSE in the web app.
10. In Docker Compose the database address, API port and upload folder are fixed; those values in `.env` apply only when running on the host. Everything else has a default that `.env` can override.
11. The web container starts only when the API is healthy, so a failed migration stops the start instead of showing a broken page.
12. Docker Compose runs the API with NODE_ENV=production and DEMO_MODE=true by default.
13. Chainage text may have leading zeros in the km part ("012+030" is 12+030) and spaces around it, but none inside.
14. Empty or reversed ranges (to <= from) are ignored in the interval functions; an empty range is never contained in or intersecting another one.
15. Rescheduling (SCHEDULED -> SCHEDULED) is not supported; an engineer cancels nothing, they inspect on the scheduled date.
16. Terminal statuses are final for that row; resubmission creates a new revision row.
17. PM and ADMIN cannot change the status of an RFI; only the contractor and the engineer can.
18. All ids are bigserial, not UUID, so pgcrypto is not installed. The API returns them as numbers.
19. The services set `updated_at` (and other times) from the injectable clock; there is no trigger. The database defaults are only a fallback.
20. Every user belongs to a company: contractors to their contractor company, all other roles to the client company.
21. The description of an RFI is optional; package, layer, range and the person who raised it are required, also for drafts.
22. Nothing is deleted by cascade: a row that others refer to cannot be deleted.
23. The audit log is protected against everyone who uses the app, including session settings that turn triggers off. A database owner who drops the triggers is out of scope.
24. Seeds only fill an empty database: each seed file does nothing when its table already has rows, and nothing is ever deleted (audit_log is append-only). To start over: `docker compose down -v`.
25. PKG-1 is the panel package: its WMM, DBM and BC are empty in the demo data, so the panel scenario counts WMM from 0. PKG-2 holds realistic data of all six layers.
26. On PKG-1 EMB is seeded without gaps on 0+000 to 12+000, because SG is approved on all of it and needs EMB below.
27. `scheduled_at` is the date and time of the planned site visit, not the moment it was planned.
28. Monthly plans are seeded for the last 6 months, the current month and the next 3 months; months follow IST.
29. A disabled account gets ACCOUNT_DISABLED only with the right password, so the answer does not reveal which emails exist.
30. The refresh cookie is secure when NODE_ENV is production, unless COOKIE_SECURE says otherwise. Docker Compose sets COOKIE_SECURE=false, because it serves plain http and some browsers would drop the cookie.
31. The packages of a user are those they may see: contractors by company, engineers and PMs by assignment, admins all.
32. A missing, malformed or wrongly signed access token is UNAUTHENTICATED; only a valid but old one is TOKEN_EXPIRED. Refresh problems of any kind, also a disabled account, are INVALID_REFRESH.
33. All login attempts count for the limit of 5 per minute and IP, also successful ones. The counter is in memory, per API process.
34. Everyone who may see a package sees all its RFIs, also the drafts of the contractor.
35. Any contractor user of the package's company may edit or delete a draft, not only the person who raised it.
36. The API requires a description (1 to 2000 characters), although the database allows none.
37. Editing a draft does not need a version: edits are applied one after the other, and each adds 1 to `version`. An edit without changes does nothing.
38. In lists, RFIs without a submission date come last. The chainage window keeps every RFI that shares at least one metre with it.
39. The layer rule is checked before the overlap rule, so an RFI that breaks both gets LAYER_NOT_READY.
40. The OVERLAP message names the whole range of each RFI in the way, not only the shared part.
41. Submitting does not check the package bounds again; the draft was already checked.
42. Layer and overlap rules apply on submit only. Drafts may overlap anything.
43. The layer below counts where its approved and partly approved ranges, merged, cover the stretch; EMB needs nothing below.
44. Any engineer on the package can schedule an RFI and becomes the assigned engineer.
45. Only the assigned engineer inspects and decides.
46. The 48 hours for waiting RFIs are measured from submitted_at to inspected_at.
47. An old version is reported (STALE_RFI) before a wrong status, so of two actions at once the loser always gets the same clear answer.
48. "Already resubmitted" means a revision was made from this rejected RFI. Other revisions of the same number (leftovers of a partial approval) do not block it; all share one revision counter.
49. A resubmitted revision keeps its package and layer; its range and description can be edited before submitting.
50. The schedule note and the approval remarks are stored with the RFI (migration 012).
51. A visit may be scheduled up to 5 minutes in the past, for clock differences.
52. A partial approval approves exactly one contiguous sub-range; if it is in the middle, two remainder revisions are created.
53. PARTLY_APPROVED counts as approved for its (shrunk) range in progress and in the layer rule.
54. A remainder also keeps the assigned engineer, the visit and inspection times and the inspection notes of the RFI it was cut from, because that stretch was inspected too.
55. The reason of a partial approval is stored on the remainders, as their reject reason.
56. Uploads and deletions of attachments appear in the audit trail of their RFI and do not change its version.
57. A file must fit its declared type in three ways: MIME type, extension and first bytes.
58. nginx accepts uploads up to 55 MB (5 files of 10 MB), so the API can answer a too large file with its own clear error.
59. A resubmitted revision starts without attachments; those of the rejected RFI stay with it.
60. Package codes follow the assignment format PKG-1, PKG-2; RFI numbers are <package>/<layer>/<4-digit number>[/R<revision>].
61. The PDF says two open or approved RFIs of the same layer may not overlap. DRAFT is treated as not open: drafts may overlap freely; the overlap rule runs on submit, and REJECTED rows never block.
62. Audit entries written before the package codes were renamed keep the old numbers, because the audit log cannot be changed.
63. Contractors may see the progress and the strip of their own packages, like everyone else who can see the package.
64. Progress as on a day includes all approvals decided up to the end of that day in IST.
65. The strip shows one status per stretch: approved (also partly approved) before under inspection (submitted, scheduled, inspected) before rejected before not started. Drafts do not show.
66. A strip segment lists every RFI on it, also older ones that did not decide its status.
67. A plan grows evenly from day to day inside a month, and a day counts as a whole: the plan of a month is reached at the end of its last day. Days are IST days.
68. Equal to today's plan is on track. If the plan was flat (months with 0 km), days behind count from the end of the flat part, because nothing more was asked for until then.
69. A layer without any plan rows has the status NO_PLAN, a layer with more done than its whole plan AHEAD_OF_PLAN; both without a number of days.
70. The chart months are the same for all layers of a package and end with the last plan month; approvals after it count in today's figure only.
71. Any RFI of the next layer except a draft, also a rejected one, ends idleness of its range. Joined idle pieces are dated by their latest approval.
72. Planned vs actual, the stuck lists and the plans are for PM, ADMIN and ENGINEER; only PM and ADMIN upload plans.
73. A plan upload adds and overwrites values; it never deletes months that are not in the file. At most 5000 rows at once.
74. Submits of the same package and layer are handled one after the other, so the later of two overlapping ones is told which RFI is in the way.
75. Reordering or adding layers is refused once there are any RFIs, also drafts, because the layer rule depends on the order. Without RFIs an admin may add a layer on top and let two layers change places.
76. Package bounds can shrink only if every RFI of the package, also drafts and rejected ones, stays inside.
77. Code and contractor of a package are fixed once it has RFIs, because RFI numbers contain the code and RFIs belong to the contractor. The type of a company is fixed once it has users or packages.
78. Contractors need a contractor company, all other roles a client company; the admin APIs enforce it.
79. Admins can neither deactivate themselves nor give up their own admin role, so one admin always remains.
80. A temporary password is shown once and stays valid until it is reset; changing it yourself is out of scope.
81. "Approved this week" counts RFIs approved, also in part, since Monday 00:00 IST. "Open" are submitted, scheduled and inspected RFIs; overdue are those of the waiting list.
82. A rejected RFI awaits resubmission until a revision was made from it, also if that one is still a draft.
83. The demo reset exists only with DEMO_MODE=true. It deletes everything, including the audit log and the uploaded files, and is the one exception to the append-only rule.
84. After the login users get the page they asked for if their role may open it, otherwise the home page of their role. After a logout it is always the home page.
85. A session also ends at once when the API says the account is disabled or the token is not accepted, not only when it expires.
86. The package in the address is its code (?pkg=PKG-1). Without one it is the first package the user can see.
87. The demo accounts on the login page depend on a build setting (VITE_DEMO_MODE), which follows DEMO_MODE in Docker Compose.
88. Admins open the same dashboard, strip, stuck, plan and RFI pages as project managers. Only contractors create RFIs, only engineers have the inspection queue.
89. An RFI needs action when it is rejected and no revision was made from it yet. GET /rfis tells it (actionNeeded) and can sort by it, because the list is paged and the browser cannot put them on top itself.
90. The RFI list shows the package of the switcher. "Age since submitted" is shown only until the decision.
91. "Save & submit" of a new RFI always saves the draft first. If the upload or the submit is refused, the draft stays and the user goes on with its edit page.
92. Files chosen in the form are uploaded when it is saved; on the page of an RFI they are uploaded at once.
93. The package of a started form does not change with the package switcher.
94. A parent that was partly approved is shown as "Split from", a rejected one as "New try of".
95. The inspection queue shows the package of the switcher. "To schedule" lists every submitted RFI of it, because any engineer of the package may schedule; "Scheduled" and "To decide" only those assigned to the user.
96. An RFI is overdue while it is submitted or scheduled and was submitted at least WAITING_HOURS (48) ago, as on the stuck list; the API says so. The waiting time in the queue is the time since the submit, also for RFIs to decide.
97. The parts of "Scheduled" go by the IST day of the visit: before today "Overdue", today "Today", later "Upcoming".
98. The site visit is entered in IST, whatever the time zone of the browser. The dialog suggests tomorrow 10:00 IST.
99. Photos of an inspection are uploaded after the inspection is saved; if the upload fails, the inspection stays and the engineer is told.
100. A change that came too late (409), one of an RFI assigned to someone else (403) and one of an RFI that is gone (404) close the dialog; the page shows the message and loads the RFI and the queue again. Other errors stay in the dialog.
101. The handles of a partial approval move in steps of 10 m; typed chainages may be any metre.
102. The preview of a partial approval numbers the new revisions after the highest revision of the RFI number, as the API does.
103. "As on" applies to the km done, the days behind and the planned km to date; the summary tiles are always right now. Days after today cannot be chosen.
104. A layer badge is green when on track or ahead, amber up to 15 days behind and red after that. A layer with more done than its whole plan shows "Plan done", one without a plan "No plan".
105. The chart first shows the layer most behind; cumulative values stand at the end of each month, and the actual line ends on the "as on" day.
106. "Show all layers" draws all six charts on one km scale, so that their heights compare.
107. The strip legend adds up the km of every layer in the visible window, per status.
108. "Raise RFI here" is offered only where the layer below is approved, one button per approved part, and only to contractors; the bottom layer can start anywhere. The API checks it again on submit.
109. The PNG export always shows the whole package, whatever the zoom, with the highlight left out.
110. The strip view shows the package of the switcher, for all roles.
111. Days idle are amber after 30 and red after 60 days; the API decides what is idle (STUCK_IDLE_DAYS).
112. Clicking an idle stretch opens the strip at the closest zoom that shows it, framed; the address carries it as ?focus=GSB:0+000-3+000.
113. The plan edit grid sends only the layers with a value; an empty input does not delete a stored value, because the API never deletes plan values.
114. Admins see the deactivate switch for everyone but themselves, and cannot change their own role, as the API requires.
115. A temporary password is shown once in a dialog; it is not kept in the browser.
116. The demo reset is offered only in builds with VITE_DEMO_MODE=true and only after typing RESET; the API also requires DEMO_MODE and the word.
117. Curing hours of the layers are not shown: variant A was not built. (Until Phase 23 they were shown only in variant A; src/variant.js now reads the switches of GET /variants.)
118. No variant was assigned by Rodic. The main variant is B (revoked approval), always on; D (minimum length) is a bonus behind a switch, off by default. The switches are in the table variant_settings, changed by admins and audited.
119. Decision 1 (variant B): an RFI at risk cannot be approved or partly approved (422 RFI_AT_RISK, the message names the revoked stretch). It can be rejected.
120. Decision 2 (variant B): at-risk work does not count. "Effective approved" = status APPROVED or PARTLY_APPROVED and not at risk; it is used inside findApprovedRanges, so progress, the layer rule, planned vs actual, stuck stretches and the strip all agree. A DBM RFI on top of an at-risk WMM is refused by the normal layer rule. The km at risk are shown apart ("3.000 km done · 0.500 km at risk").
121. "As on" a past day: an RFI counts as approved if it was decided by then and, at that moment, was not yet revoked (revoked_at later) and not at risk (at_risk_since later, or at_risk_cleared_at earlier). So figures of earlier days do not change after a revoke.
122. Decision 3 (variant B): any engineer of the package may revoke, not only the one who approved.
123. Fix 4 (variant B): when an approval is saved (whole or partial), the at-risk RFIs above are checked again bottom-up by layer order (WMM, then DBM, then BC) in the same transaction. An RFI is cleared when every layer below it is effectively approved over its whole range; so a WMM cleared first counts for the DBM above it.
124. Fix 5 (variant B): a partial revoke first shrinks the original row to the revoked part and makes it REVOKED, then inserts the parts still approved as new revisions with the same decision (time, engineer). The original keeps its id, so its history stays on the revoked part.
125. Fix 6 (variant D): a revision that keeps the range of its parent is exempt from the minimum length, for example the 50 m remainder of a partial approval of 450 m out of 500 m. A revision that changes its range is checked like a new RFI.
126. Variant D: a short RFI is also allowed when it exactly fills a gap between effectively approved stretches of its own layer (approved on both sides, touching both ends). The minimum is MIN_RFI_LENGTH_M (100 m) in the config.
127. Variant D runs inside the submit rules (after the layer rule, before the overlap rule), and POST /rfis/check runs the same rules without saving, so the form can explain a refusal while typing.
128. Revoking flags the live RFIs (submitted to approved) of every higher layer that overlap the revoked part. An RFI flagged again keeps its first at_risk_since. Drafts and rejected RFIs are not flagged; they meet the layer rule on submit.
129. A REVOKED RFI is not live, so a new RFI of the same layer can be raised on the stretch at once. Its range counts as not approved.
130. On the strip, AT_RISK wins over every other status of a segment; REVOKED is drawn only where nothing live or approved lies on top of it.
131. Unknown fields in a request body are refused (400, named per field) instead of ignored, so a client cannot believe it set something it did not. Query strings stay lenient.
132. An Idempotency-Key belongs to one user and one route and lives 24 hours. A repeat gets the stored answer, also a stored refusal (4xx); a 5xx is not stored, so the same key can be tried again. The body of a repeat is not compared with the first one.
133. Logout ends the refresh token of that browser only; other devices of the user stay logged in. Refresh tokens issued before Phase 24 have no id and are refused once.
134. When the assigned engineer of a SCHEDULED or INSPECTED RFI is deactivated, any engineer of the package may take the next step and becomes the assigned engineer; this is audited. An active assigned engineer still keeps the RFI.
135. An RFI has at most 20 files (MAX_FILES_PER_RFI); a request over the limit keeps none of its files.
136. The general rate limit is 300 requests a minute per IP address (API_RATE_LIMIT); several users behind one office address share it. The health check is not counted.
137. With NODE_ENV=production and DEMO_MODE=false the API does not start with the public secrets of docker-compose.yml; the demo (DEMO_MODE=true) may use them.
