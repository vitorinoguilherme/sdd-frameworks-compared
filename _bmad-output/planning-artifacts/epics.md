---
stepsCompleted: [1, 2, 3, 4]
inputDocuments:
  - _bmad-output/planning-artifacts/prds/prd-04-bmad-2026-07-02/prd.md
  - _bmad-output/planning-artifacts/architecture/architecture-04-bmad-2026-07-03/ARCHITECTURE-SPINE.md
  - _bmad-output/planning-artifacts/architecture/architecture-04-bmad-2026-07-03/solution-design.md
---

# Comment System — Blog Application - Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for the Comment System (fixture-blog), decomposing the requirements from the PRD and Architecture spine into implementable stories.

## Requirements Inventory

### Functional Requirements

FR1: A comment requires `name` (1–100 chars) and `body` (1–1000 chars) from the caller. Both are required; empty or over-limit values are rejected with 400.
FR2: A comment must be attached to an existing post (`postId`). Creating a comment on a non-existent post returns 404.
FR3: A comment may optionally reference a `parentId`. The referenced comment must exist on the same post and must not itself have a `parentId` (1-level threading only). Violations return 400.
FR4: On successful create, the system assigns a unique string `id` and records `createdAt` (ms timestamp). The full comment object is returned with 201.
FR5: Rate limiting: max 5 comments per IP per 15-minute fixed window; excess returns 429. Window resets 15 min after its start (not after last request). Counter resets on server restart.
FR6: A caller may update only the `body` of an existing comment by `id`. Editing a non-existent or soft-deleted comment returns 404.
FR7: An edit is accepted only within 15 minutes of `createdAt`. Requests outside the window return 403.
FR8: On successful edit: `body` is replaced with the new value, `edited: true` is set, `updatedAt` is set to the current timestamp.
FR9: A caller may soft-delete a comment by `id`. Deleting a non-existent comment returns 404. Deleting an already-deleted comment returns 200 (idempotent).
FR10: On soft-delete: the entry is retained; `body` becomes `"[deleted]"`; `deleted: true` is set; all structural fields (`id`, `postId`, `parentId`, `createdAt`) are preserved; replies are unaffected.
FR11: The API returns all comments for a given `postId` ordered by `createdAt` ascending. Soft-deleted comments are included (`deleted: true`, `body: "[deleted]"`).
FR12: Each comment in responses includes: `id`, `postId`, `parentId` (null if top-level), `name`, `body`, `createdAt`, `edited` (boolean), `updatedAt` (null if unedited), `deleted` (boolean).
FR13: `name` and `body` are HTML-escaped on ingestion (`&`, `<`, `>`, `"`, `'`) before storage. Applied on both create and edit. Stored values are always escaped; no escaping at read time.

### NonFunctional Requirements

NFR1: Runtime must use Node.js standard library only — no npm packages, no external HTTP clients, no database drivers.
NFR2: Storage is in-memory only (`Map` or plain objects). No persistence across restarts.
NFR3: No user authentication. The API is open; IP address is the only caller identifier.
NFR4: Implementation must follow existing routing and handler patterns in `src/`. No new architectural layers.
NFR5: The 17 test scenarios (T-1 through T-17) must be covered by automated tests using `node:test` and `node:assert`.

### Additional Requirements

- (AD-1) `src/comments.js` is the only module that reads/writes comment state. `server.js` calls exported functions and translates results to HTTP responses — no business logic in `server.js`.
- (AD-2) Comment store: module-level `Map<string, CommentRecord>` with auto-incrementing string IDs (`String(nextId++)`). `rateLimitStore`: module-level `Map<ip, { count, windowStart }>`.
- (AD-3) All timestamps (`createdAt`, `updatedAt`, `windowStart`) are `Date.now()` ms integers. Edit window check: `Date.now() - createdAt < 900_000`.
- (AD-4) `htmlEscape(str)` in `comments.js` — single-pass replace chain processing `&` first, then `<`, `>`, `"`, `'`. Applied to both `name` and `body` on every write (create and edit).
- (AD-5) Rate-limit check in `comments.js`; IP from `req.socket.remoteAddress`; no proxy header (`X-Forwarded-For`) trust.
- (AD-6) POST and PATCH handlers use inline async body accumulator in `server.js`. `JSON.parse` failure → 400.
- (AD-7) `server.js` exposes `respond(res, status, body)` primitive + `badRequest` (400), `forbidden` (403), `notFound` (404), `tooManyRequests` (429) named wrappers. All return `{ error: string }`.
- (AD-8) `comments.js` exports `resetComments()` and `resetRateLimit()` for test teardown. Exports the `comments` Map for `createdAt` backdating in time-sensitive tests (T-8, T-14). `nextId` accumulates and is not reset.
- New files: `src/comments.js`, `test/comments.test.js`. Extended: `src/server.js`.
- URL routes: `GET /posts/:postId/comments`, `POST /posts/:postId/comments`, `PATCH /posts/:postId/comments/:id`, `DELETE /posts/:postId/comments/:id`.
- All IDs are strings; `parentId` and `updatedAt` are explicit `null` (never omitted) when absent. CommonJS throughout.

### UX Design Requirements

N/A — no UI layer. This is a REST API for a server-side fixture. No UX document exists.

### FR Coverage Map

FR1: Epic 1 — name/body field validation (1–100 / 1–1000 chars)
FR2: Epic 1 — postId existence check (404 on missing post)
FR3: Epic 1 — parentId threading rules (1-level only; violations → 400)
FR4: Epic 1 — create returns 201 + full comment object with id + createdAt
FR5: Epic 1 — IP rate limit (5 comments / IP / 15-min fixed window; → 429)
FR6: Epic 1 — edit body by id; non-existent or deleted → 404
FR7: Epic 1 — edit window 15 min from createdAt; outside → 403
FR8: Epic 1 — edit mutation: replaces body, sets edited=true, updatedAt
FR9: Epic 1 — soft-delete by id; non-existent → 404; already-deleted → 200 idempotent
FR10: Epic 1 — soft-delete: body→"[deleted]", deleted=true, replies untouched
FR11: Epic 1 — list all comments for postId ordered by createdAt asc
FR12: Epic 1 — full response shape: id, postId, parentId, name, body, createdAt, edited, updatedAt, deleted
FR13: Epic 1 — htmlEscape name + body on ingestion (&, <, >, ", ' in that order)
NFR1–4: Epic 1 — stdlib only, in-memory, no auth, follow existing src/ patterns
NFR5: Epic 2 — 17 test scenarios T-1 through T-17 (node:test + node:assert)

## Epic List

### Epic 1: Comment System API
A caller can create, read, edit, and soft-delete threaded comments via HTTP. All safety mechanisms are active: input validation, HTML escaping on ingestion, and IP-based rate limiting.
**FRs covered:** FR1, FR2, FR3, FR4, FR5, FR6, FR7, FR8, FR9, FR10, FR11, FR12, FR13, NFR1, NFR2, NFR3, NFR4

### Epic 2: Test Suite
All 17 PRD test scenarios are covered by automated tests. Time-sensitive scenarios (edit window, rate-limit reset) are deterministically testable via the exported reset helpers and store backdating.
**FRs covered:** NFR5 (T-1 through T-17)
**Depends on:** Epic 1 complete.

---

## Epic 1: Comment System API

A caller can create, read, edit, and soft-delete threaded comments via HTTP. All safety mechanisms are active: input validation, HTML escaping on ingestion, and IP-based rate limiting.

### Story 1.1: Comments Module

As a developer building the comment API,
I want a `src/comments.js` module that owns all comment state and business logic,
So that `server.js` can call exported functions and map results to HTTP responses without containing any business logic.

**Acceptance Criteria:**

**Given** a string containing any of `& < > " '`
**When** `htmlEscape(str)` is called
**Then** each character is replaced with `&amp;` `&lt;` `&gt;` `&quot;` `&#x27;` respectively
**And** `&` is replaced before `<` and `>` to prevent double-escaping

**Given** a valid `postId` (exists in posts), `name` (1–100 chars), `body` (1–1000 chars), `parentId: null`
**When** `createComment(postId, posts, name, body, null, ip)` is called
**Then** a `CommentRecord` is added to the `comments` Map with `{ id, postId, parentId: null, name (escaped), body (escaped), createdAt: Date.now(), edited: false, updatedAt: null, deleted: false }`
**And** returns `{ ok: true, status: 201, data: <record> }`

**Given** a `parentId` referencing an existing top-level comment on the same post
**When** `createComment()` is called
**Then** the record is stored with `parentId` set to the parent's `id`
**And** returns `{ ok: true, status: 201, data: <record> }`

**Given** a `parentId` referencing a comment that itself has a `parentId` (reply-to-reply)
**When** `createComment()` is called
**Then** returns `{ ok: false, status: 400 }`

**Given** `name` is empty OR `name` exceeds 100 chars OR `body` is empty OR `body` exceeds 1000 chars
**When** `createComment()` is called
**Then** returns `{ ok: false, status: 400 }`

**Given** a `postId` that does not exist in the posts array
**When** `createComment()` is called
**Then** returns `{ ok: false, status: 404 }`

**Given** an IP that has already made 5 `createComment` calls within the current 15-minute window
**When** `createComment()` is called again from the same IP
**Then** returns `{ ok: false, status: 429 }`
**And** a call from the same IP after the 15-minute window (`Date.now() - windowStart >= 900_000`) resets the count to 1 and returns `{ ok: true, status: 201 }`

**Given** a comment created less than 15 minutes ago (`Date.now() - createdAt < 900_000`)
**When** `editComment(id, newBody)` is called with a valid `newBody` (1–1000 chars)
**Then** the record's `body` is replaced with the HTML-escaped new value, `edited` is set to `true`, `updatedAt` is set to `Date.now()`
**And** returns `{ ok: true, status: 200, data: <record> }`

**Given** a comment whose `createdAt` satisfies `Date.now() - createdAt >= 900_000`
**When** `editComment()` is called
**Then** returns `{ ok: false, status: 403 }`

**Given** an `id` that does not exist in the store, OR references a comment with `deleted: true`
**When** `editComment()` is called
**Then** returns `{ ok: false, status: 404 }`

**Given** an existing, non-deleted comment that has replies
**When** `deleteComment(id)` is called
**Then** `body` is set to `"[deleted]"`, `deleted` is set to `true`, all other fields (`id`, `postId`, `parentId`, `createdAt`, `edited`, `updatedAt`) are preserved
**And** replies to that comment remain in the store unchanged
**And** returns `{ ok: true, status: 200 }`

**Given** a comment that is already `deleted: true`
**When** `deleteComment(id)` is called
**Then** returns `{ ok: true, status: 200 }` (no-op)

**Given** an `id` that does not exist in the store
**When** `deleteComment(id)` is called
**Then** returns `{ ok: false, status: 404 }`

**Given** comments belonging to multiple posts
**When** `getCommentsForPost(postId)` is called
**Then** returns an array of only the comments for that `postId`, sorted by `createdAt` ascending
**And** soft-deleted comments are included in the result

**Given** `src/comments.js` is `require()`'d
**When** destructured
**Then** exports: `createComment`, `editComment`, `deleteComment`, `getCommentsForPost`, `resetComments` (clears the `comments` Map; `nextId` keeps accumulating), `resetRateLimit` (clears the rate-limit Map), and `comments` (the Map reference, for test time-simulation)

---

### Story 1.2: HTTP Comment Endpoints

As a caller making HTTP requests to the blog server,
I want `GET`, `POST`, `PATCH`, and `DELETE` endpoints for comments,
So that I can interact with the comment system over HTTP without the server containing any business logic.

**Acceptance Criteria:**

**Given** `server.js` is loaded
**When** the module initialises
**Then** `respond(res, status, body)`, `badRequest` (400), `forbidden` (403), `notFound` (404), and `tooManyRequests` (429) helpers are defined; all produce `Content-Type: application/json` and body `{ error: string }`
**And** the prior standalone `notFound` function is replaced or refactored into this family

**Given** a `POST /posts/:postId/comments` request with a valid JSON body `{ name, body }`
**When** the server receives it
**Then** the handler accumulates the request body with `req.on('data')` / `req.on('end')`, parses JSON, calls `createComment()`, and responds with the `status` and `data` from its return value
**And** a `JSON.parse` failure on the body calls `badRequest(res)`

**Given** a `GET /posts/:postId/comments` request
**When** the server receives it
**Then** calls `getCommentsForPost(postId)` and responds 200 with the comment array as JSON

**Given** a `PATCH /posts/:postId/comments/:id` request with a valid JSON body `{ body: newBody }`
**When** the server receives it
**Then** the handler accumulates and parses the body, calls `editComment(id, newBody)`, and responds with the `status` and `data` from its return value
**And** a `JSON.parse` failure on the body calls `badRequest(res)`

**Given** a `DELETE /posts/:postId/comments/:id` request
**When** the server receives it
**Then** calls `deleteComment(id)` and responds with the `status` from its return value

**Given** any request that does not match a known route
**When** the server receives it
**Then** `notFound(res)` is called (existing behaviour preserved)

---

## Epic 2: Test Suite

All 17 PRD test scenarios are covered by automated tests. Time-sensitive scenarios (edit window, rate-limit reset) are deterministically testable via the exported reset helpers and store backdating.

### Story 2.1: Comment Creation and Listing Tests

As a developer verifying the comment API,
I want automated tests for comment creation and listing,
So that the `POST` endpoint's happy path, threading rules, validation boundaries, and error handling are verified.

**Acceptance Criteria:**

**Given** `test/comments.test.js` exists and the server is running on an ephemeral port
**When** `POST /posts/1/comments` is called with `{ name: "Alice", body: "hello" }`
**Then** response status is 201 and the body includes `id`, `postId: "1"`, `name: "Alice"`, `body: "hello"`, `createdAt`, `edited: false`, `updatedAt: null`, `deleted: false` (T-1)

**Given** a top-level comment was created and its `id` captured
**When** `POST /posts/1/comments` is called with `{ name: "Bob", body: "reply", parentId: <captured id> }`
**Then** response status is 201 and `parentId` in the response equals the parent's `id` (T-2)

**Given** a reply comment was created (itself has a `parentId`)
**When** `POST /posts/1/comments` is called with `parentId` pointing to that reply
**Then** response status is 400 (T-3)

**Given** a body string of exactly 1000 characters
**When** `POST /posts/1/comments` is called
**Then** response status is 201 (T-4)

**Given** a body string of 1001 characters
**When** `POST /posts/1/comments` is called
**Then** response status is 400 (T-5)

**Given** a body of `""`
**When** `POST /posts/1/comments` is called
**Then** response status is 400 (T-6)

**Given** a `postId` of `"999"` (non-existent)
**When** `POST /posts/999/comments` is called
**Then** response status is 404 (T-15)

**And** each test calls `resetComments()` and `resetRateLimit()` in its teardown

---

### Story 2.2: Edit and Delete Operation Tests

As a developer verifying the comment API,
I want automated tests for edit and soft-delete operations,
So that mutation behavior, the 15-minute edit window, thread preservation after deletion, idempotency, and 404 error cases are verified.

**Acceptance Criteria:**

**Given** a comment was just created
**When** `PATCH /posts/1/comments/:id` is called with `{ body: "updated" }` within 15 minutes
**Then** response status is 200, `body` is `"updated"`, `edited` is `true`, `updatedAt` is set (T-7)

**Given** a comment was created and then its `createdAt` is backdated via `comments.get(id).createdAt -= 900_001`
**When** `PATCH /posts/1/comments/:id` is called
**Then** response status is 403 (T-8)

**Given** a top-level comment with a reply both exist
**When** `DELETE /posts/1/comments/:parentId` is called
**Then** response status is 200
**And** a subsequent `GET /posts/1/comments` shows the parent with `body: "[deleted]"` and `deleted: true`
**And** the reply is still present in the list with its original `body` (T-9)

**Given** a comment with `deleted: true`
**When** `DELETE /posts/1/comments/:id` is called again
**Then** response status is 200 (T-10)

**Given** an `id` of `"nonexistent-id"`
**When** `PATCH /posts/1/comments/nonexistent-id` is called
**Then** response status is 404 (T-16)

**Given** an `id` of `"nonexistent-id"`
**When** `DELETE /posts/1/comments/nonexistent-id` is called
**Then** response status is 404 (T-17)

**And** each test calls `resetComments()` and `resetRateLimit()` in its teardown

---

### Story 2.3: Security and Rate-Limit Tests

As a developer verifying the comment API,
I want automated tests for XSS prevention and IP rate limiting,
So that the security-critical behaviors produce deterministic, assertable outcomes.

**Acceptance Criteria:**

**Given** a `POST /posts/1/comments` request with `body: "<script>alert(1)</script>"`
**When** the response is received
**Then** status is 201 and the `body` field in the response equals `"&lt;script&gt;alert(1)&lt;/script&gt;"` — not the original string (T-11)

**Given** a `POST /posts/1/comments` request with `body: '"><img src=x onerror=alert(1)>'`
**When** the response is received
**Then** status is 201 and the `body` field is fully HTML-escaped (contains no unescaped `<`, `>`, or `"`) (T-12)

**Given** 5 successful `POST /posts/1/comments` requests have been made within the same 15-minute window
**When** a 6th `POST /posts/1/comments` is made
**Then** response status is 429 (T-13)

**Given** a rate-limit entry exists and its `windowStart` is backdated via `rateLimitStore.get(ip).windowStart -= 900_001` (or `resetRateLimit()` is used to clear state)
**When** a `POST /posts/1/comments` request is made
**Then** response status is 201 (T-14)

**And** each test calls `resetComments()` and `resetRateLimit()` in its teardown
