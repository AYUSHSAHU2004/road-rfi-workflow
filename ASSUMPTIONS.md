# Assumptions

1. Chainage stored as integer metres; ranges are half-open [from, to).
2. If the database is unreachable at start, the API logs the error and keeps running; `/api/v1/health` returns 503 until the database is back.
3. Malformed requests are client errors, not 500: invalid JSON is 400 INVALID_JSON, a body over 1 MB is 413 PAYLOAD_TOO_LARGE, other unreadable requests are BAD_REQUEST with a 4xx status.
4. An incoming X-Request-Id is used only if it has 1 to 128 letters, digits, `_`, `.` or `-`; otherwise a new UUID is generated.
5. Authorization, Cookie and Set-Cookie headers are never written to the logs.
