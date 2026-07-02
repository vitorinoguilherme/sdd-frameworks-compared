---
phase: "01"
plan: "PLAN"
subsystem: comments
status: complete
tags: [sqlite, comments, api, rate-limiting, sanitization]
requires: []
provides: [POST /posts/:id/comments, GET /posts/:id/comments, SQLite persistence]
affects: [src/server.js]
tech_stack:
  added: [better-sqlite3]
  patterns: [thin-route-handler, data-module, sliding-window-rate-limiter]
key_files:
  created:
    - src/db.js
    - src/bodyParser.js
    - src/sanitize.js
    - src/comments.js
    - src/rateLimiter.js
  modified:
    - src/server.js
    - package.json
    - package-lock.json
decisions:
  - better-sqlite3 chosen for synchronous API, no async boilerplate
  - HTML sanitization via regex strip (no library at this scale)
  - Rate limiter in-memory Map; not persisted (RATE-02 is v2 scope)
  - Post existence not validated; any string post_id accepted
metrics:
  duration: "2m 47s"
  completed: "2026-07-01"
  tasks_completed: 7
  files_created: 5
  files_modified: 3
requirements:
  - STORAGE-01
  - COMMENT-01
  - COMMENT-02
  - COMMENT-03
  - SECURITY-01
  - LIMIT-01
  - LIMIT-02
  - RATE-01
---

# Phase 1 Plan: Create & Read Comments Summary

**One-liner:** SQLite-backed comment threads with HTML sanitization, reply nesting, and in-memory sliding-window rate limiting via better-sqlite3.

---

## Tasks Completed

| Task | Description | Commit | Files |
|------|-------------|--------|-------|
| 1.1 | SQLite persistence layer | 5a40d01 | src/db.js, package.json, package-lock.json |
| 1.2 | JSON body parser utility | f023253 | src/bodyParser.js |
| 1.3 | HTML sanitizer utility | 3b45a57 | src/sanitize.js |
| 2.1 | createComment data module | e03688e | src/comments.js |
| 2.2 | Rate limiter + POST route | 2c196d3 | src/rateLimiter.js, src/server.js |
| 3.1 | getComments with thread assembly | 3a60235 | src/comments.js |
| 3.2 | GET /posts/:id/comments route | 1e93b5c | src/server.js |

---

## UAT Verification

| UAT | Criteria | Result |
|-----|----------|--------|
| 1 | POST /posts/:id/comments returns 201 with comment object | PASS — returned id/name/text/post_id/created_at/edited |
| 2 | GET /posts/:id/comments returns threaded array | PASS — replies nested under parent |
| 3 | HTML tags stripped before storage and return | PASS — `<script>alert(1)</script>` stored as `alert(1)`, `<b>Bob</b>` as `Bob` |
| 4 | Missing required field returns 400 | PASS — {"error":"name, text, and post_id are required"} with HTTP 400 |
| 5 | 6th POST from same IP returns 429; data persists across restarts | PASS — rate limiter triggers correctly; DB file survives server restart |

**Note on UAT 5:** The test sequence reused a single server instance across all UATs. Prior POST calls (UAT 1, 3, 4) consumed 3 of the 5 rate limit slots before the explicit loop ran, so slots 4 and 5 passed, slot 6 triggered 429 — this is correct in-memory sliding-window behavior.

---

## Test Suite

All existing tests pass after all modifications:

```
✔ GET /posts/1 retorna o post existente
✔ GET /posts/999 retorna 404
tests 2 / pass 2 / fail 0
```

---

## Architecture

- **src/db.js** — opens `comments.db` (or `$DB_PATH`), runs `CREATE TABLE IF NOT EXISTS` migration on module load
- **src/comments.js** — owns all DB operations; `createComment` validates, sanitizes, enforces reply depth; `getComments` queries and assembles the two-pass tree
- **src/server.js** — thin routes; delegates logic to data module
- **src/rateLimiter.js** — `Map<ip, timestamp[]>` sliding window, 5 req / 10 min per IP; resets on server restart (by design at this scale)

---

## Deviations from Plan

None — plan executed exactly as written.

---

## Known Stubs

None. All routes return live DB data.

---

## Threat Surface Scan

No new security surface beyond what the plan's threat model covers. All mitigations implemented: HTML sanitization (SECURITY-01), length limit (LIMIT-01), field validation (LIMIT-02), rate limiting (RATE-01), reply-depth guard (COMMENT-02).

---

## Self-Check: PASSED

- [x] src/db.js exists
- [x] src/bodyParser.js exists
- [x] src/sanitize.js exists
- [x] src/comments.js exists
- [x] src/rateLimiter.js exists
- [x] src/server.js modified
- [x] Commit 5a40d01 — feat: add SQLite persistence layer via better-sqlite3
- [x] Commit f023253 — feat: add JSON body parser utility
- [x] Commit 3b45a57 — feat: add HTML sanitizer for comment text
- [x] Commit e03688e — feat: add comments module with createComment
- [x] Commit 2c196d3 — feat: add POST /posts/:id/comments with rate limiting
- [x] Commit 3a60235 — feat: add getComments with threaded response assembly
- [x] Commit 1e93b5c — feat: add GET /posts/:id/comments route
- [x] npm test passes (2/2)
- [x] DB smoke test prints comments table
