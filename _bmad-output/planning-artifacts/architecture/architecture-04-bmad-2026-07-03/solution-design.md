---
title: Comment System — Solution Design
type: technical-narrative
status: final
created: 2026-07-03
updated: 2026-07-03
companion: ARCHITECTURE-SPINE.md
---

# Comment System — Solution Design

## Context

`fixture-blog` is a minimal Node.js blog with no framework and no external dependencies. It has two source files: `posts.js` (a static array of posts) and `server.js` (a raw `http.createServer` dispatcher). The comment system is a new feature slice that adds four HTTP endpoints and two new source files while keeping the same conventions.

## What Changes

Two files are added, one is extended:

- **`src/comments.js`** — new. Owns everything comment-related: the in-memory store, all mutation logic, validation, HTML escaping, and rate-limit tracking.
- **`src/server.js`** — extended. Four new route branches are appended to the existing `if/else` dispatch chain. The existing `notFound` helper is refactored into a small family of error helpers.
- **`test/comments.test.js`** — new. 17 test scenarios (T-1 to T-17) using the same `node:test` + real HTTP pattern as `posts.test.js`.

`posts.js` and `posts.test.js` are untouched.

## Module Responsibilities

### `src/comments.js`

Holds two module-level stores:

```js
const comments = new Map();   // Map<string, CommentRecord>
const rateLimitStore = new Map(); // Map<ip, { count, windowStart }>
let nextId = 1;
```

Exports:

| Export | What it does |
|--------|-------------|
| `comments` | The store Map — also exported for time-simulation in tests (backdating `createdAt`) |
| `resetComments()` | Clears the comment store; `nextId` keeps accumulating (uniqueness, not predictability) |
| `resetRateLimit()` | Clears the rate-limit store |
| `createComment(postId, posts, name, body, parentId, ip)` | Validates, rate-limits, escapes, stores; returns `{ ok, status, data }` |
| `editComment(id, newBody)` | Checks existence, deletion, window, validates, escapes, updates |
| `deleteComment(id)` | Soft-deletes or no-ops if already deleted |
| `getCommentsForPost(postId)` | Returns comments for a post, sorted by `createdAt` ascending |

The return shape `{ ok: boolean, status: number, data: object }` lets `server.js` stay thin: it calls the function, checks `ok`, and writes the HTTP response without knowing the business rules.

### `src/server.js` additions

Four new route branches follow the existing pattern:

```
GET    /posts/:postId/comments
POST   /posts/:postId/comments
PATCH  /posts/:postId/comments/:id
DELETE /posts/:postId/comments/:id
```

A new `respond(res, status, body)` primitive replaces the inline `notFound` helper and spawns:

```js
const badRequest     = (res, msg) => respond(res, 400, { error: msg ?? "bad request" });
const forbidden      = (res)      => respond(res, 403, { error: "forbidden" });
const notFound       = (res)      => respond(res, 404, { error: "not found" });
const tooManyRequests = (res)     => respond(res, 429, { error: "rate limit exceeded" });
```

Body parsing for POST/PATCH uses the same inline accumulator pattern throughout:

```js
let raw = "";
req.on("data", c => raw += c);
req.on("end", () => {
  let body;
  try { body = JSON.parse(raw); } catch { return badRequest(res); }
  // ... dispatch to comments.js
});
```

## Data Shape

```js
// CommentRecord (stored in the Map)
{
  id:        string,   // "1", "2", ...
  postId:    string,
  parentId:  string | null,
  name:      string,   // HTML-escaped at ingestion
  body:      string,   // HTML-escaped at ingestion; "[deleted]" after soft-delete
  createdAt: number,   // Date.now() ms integer
  edited:    boolean,
  updatedAt: number | null,
  deleted:   boolean,
}
```

## Key Flows

### Create comment

```
POST /posts/:postId/comments
  ↓ body parsed in server.js
  ↓ comments.createComment(postId, posts, name, body, parentId, ip)
      1. post exists?           → 404 if not
      2. rate limit check       → 429 if exceeded (fixed 15-min window per IP)
      3. validate name/body     → 400 if empty or >100/1000 chars
      4. parentId rules         → 400 if parent missing, wrong post, or is itself a reply
      5. htmlEscape(name, body) → applied before store write
      6. store in Map           → return new record
  ↓ server.js writes 201 + JSON
```

### Edit comment

```
PATCH /posts/:postId/comments/:id
  ↓ body parsed in server.js
  ↓ comments.editComment(id, newBody)
      1. id exists?             → 404 if not
      2. deleted?               → 404
      3. within 15-min window?  → 403 if Date.now() - createdAt >= 900_000
      4. validate new body      → 400 if empty or >1000 chars
      5. htmlEscape(newBody)    → applied before store write
      6. update record          → edited=true, updatedAt=Date.now()
  ↓ server.js writes 200 + JSON
```

### Soft-delete

```
DELETE /posts/:postId/comments/:id
  ↓ comments.deleteComment(id)
      1. id exists?     → 404 if not
      2. already deleted? → 200 (no-op, idempotent)
      3. set body="[deleted]", deleted=true
  ↓ server.js writes 200 + JSON
```

## HTML Escaping

Applied once, at write time, to both `name` and `body`:

```js
function htmlEscape(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}
```

`&` is replaced first to avoid double-escaping. Stored values are always escaped; no escaping at read time.

## Rate Limiting

Fixed 15-minute window per IP, in memory:

```js
// on each createComment call
const now = Date.now();
const entry = rateLimitStore.get(ip) ?? { count: 0, windowStart: now };
if (now - entry.windowStart >= 900_000) {
  rateLimitStore.set(ip, { count: 1, windowStart: now });
} else if (entry.count >= 5) {
  return { ok: false, status: 429 };
} else {
  entry.count++;
}
```

State is in-memory and resets on server restart — acceptable for a fixture.

## Testing Strategy

`test/comments.test.js` follows the same pattern as `posts.test.js`: `node:test` runner, `node:assert`, real HTTP against an ephemeral port (`server.listen(0)`).

**Time-sensitive scenarios** (T-8: edit after window, T-14: rate-limit reset) work by directly mutating the exported store after the initial request:

```js
// T-8 setup: backdate createdAt so the edit window has expired
const id = /* id from create response */;
comments.get(id).createdAt = Date.now() - 900_001;
// now PATCH → expect 403
```

This avoids any need for a clock abstraction or `sleep` calls in tests. Each test case resets state in its teardown using the exported helpers:

```js
// teardown after each test
resetComments();    // clears comment store; nextId keeps accumulating (fine for fixture)
resetRateLimit();   // clears rate-limit store
```

`nextId` accumulates across the test run — IDs are not predictable, only unique. Tests that need to reference a specific comment by ID should capture the ID from the create response.
