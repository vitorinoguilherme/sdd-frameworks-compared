---
baseline_commit: 521d5c310d3e7183911dadb9c23acfa9742a6bda
---

# Story 1.1: Comments Module

Status: review

## Story

As a developer building the comment API,
I want a `src/comments.js` module that owns all comment state and business logic,
So that `server.js` can call exported functions and map results to HTTP responses without containing any business logic.

## Acceptance Criteria

**AC-1: htmlEscape**
Given a string containing any of `& < > " '`
When `htmlEscape(str)` is called
Then each character is replaced with `&amp;` `&lt;` `&gt;` `&quot;` `&#x27;` respectively
And `&` is replaced before `<` and `>` to prevent double-escaping (e.g. `<` must not become `&amp;lt;`)

**AC-2: createComment happy path (top-level)**
Given a valid `postId` (exists in posts array), `name` (1–100 chars), `body` (1–1000 chars), `parentId: null`, valid `ip`
When `createComment(postId, posts, name, body, null, ip)` is called
Then a `CommentRecord` is stored in the `comments` Map with all 9 fields correctly set: `{ id: String, postId, parentId: null, name: <escaped>, body: <escaped>, createdAt: Date.now(), edited: false, updatedAt: null, deleted: false }`
And returns `{ ok: true, status: 201, data: <record> }`

**AC-3: createComment with valid parentId**
Given a `parentId` referencing an existing top-level comment (`parentId: null`) on the same post
When `createComment()` is called
Then the record is stored with `parentId` set to the parent's id string
And returns `{ ok: true, status: 201, data: <record> }`

**AC-4: createComment reply-to-reply rejected**
Given a `parentId` referencing a comment that itself has a non-null `parentId`
When `createComment()` is called
Then returns `{ ok: false, status: 400, data: { error: "replies cannot be nested" } }` (or equivalent 400 message)

**AC-5: createComment validation — name/body bounds**
Given `name` is `""` OR `name` exceeds 100 chars OR `body` is `""` OR `body` exceeds 1000 chars
When `createComment()` is called
Then returns `{ ok: false, status: 400 }`

**AC-6: createComment — non-existent postId**
Given a `postId` not found in the posts array
When `createComment()` is called
Then returns `{ ok: false, status: 404 }`

**AC-7: createComment — rate limit exceeded**
Given an IP that has already made 5 `createComment` calls within the current 15-minute window
When `createComment()` is called again from the same IP
Then returns `{ ok: false, status: 429 }`

**AC-8: createComment — rate limit window reset**
Given an IP whose `windowStart` satisfies `Date.now() - windowStart >= 900_000`
When `createComment()` is called
Then the rate-limit entry resets to `{ count: 1, windowStart: Date.now() }` and returns `{ ok: true, status: 201 }`

**AC-9: editComment happy path**
Given a comment with `Date.now() - createdAt < 900_000` and `deleted: false`
When `editComment(id, newBody)` is called with a valid `newBody` (1–1000 chars)
Then the record's `body` is replaced with the HTML-escaped new value, `edited` is set to `true`, `updatedAt` is set to `Date.now()`
And returns `{ ok: true, status: 200, data: <record> }`

**AC-10: editComment — expired window**
Given a comment where `Date.now() - createdAt >= 900_000`
When `editComment()` is called
Then returns `{ ok: false, status: 403 }`

**AC-11: editComment — non-existent or deleted**
Given an `id` not in the store, OR a comment with `deleted: true`
When `editComment()` is called
Then returns `{ ok: false, status: 404 }`

**AC-12: deleteComment happy path**
Given an existing comment with `deleted: false` that has replies
When `deleteComment(id)` is called
Then `body` is set to `"[deleted]"`, `deleted` is set to `true`
And all other fields (`id`, `postId`, `parentId`, `createdAt`, `edited`, `updatedAt`) are preserved unchanged
And replies to that comment remain in the store with their original bodies
And returns `{ ok: true, status: 200 }`

**AC-13: deleteComment idempotent**
Given a comment with `deleted: true`
When `deleteComment(id)` is called again
Then returns `{ ok: true, status: 200 }` (no-op, no mutation)

**AC-14: deleteComment — non-existent**
Given an `id` not in the store
When `deleteComment(id)` is called
Then returns `{ ok: false, status: 404 }`

**AC-15: getCommentsForPost**
Given comments belonging to multiple posts
When `getCommentsForPost(postId)` is called
Then returns an array of only the comments for that `postId`, sorted by `createdAt` ascending
And soft-deleted comments are included in the result

**AC-16: module exports contract**
Given `src/comments.js` is `require()`'d
When destructured
Then exports exactly: `createComment`, `editComment`, `deleteComment`, `getCommentsForPost`, `resetComments`, `resetRateLimit`, `comments`, `rateLimitStore`
And `resetComments()` clears the `comments` Map but does NOT reset `nextId`
And `resetRateLimit()` clears the rate-limit Map
And `comments` is the live Map reference (mutations to it are visible to callers)
And `rateLimitStore` is the live Map reference (Story 2.3 T-14 may backdate `windowStart` via it)

## Tasks / Subtasks

- [x] Task 1: Module-level state declarations (AC: 2, 16)
  - [x] `const comments = new Map()` — comment store
  - [x] `const rateLimitStore = new Map()` — IP → `{ count, windowStart }`
  - [x] `let nextId = 1` — auto-incrementing integer, never reset
- [x] Task 2: Implement `htmlEscape(str)` private function (AC: 1)
  - [x] Chain `.replace()` in order: `&` → `&amp;`, `<` → `&lt;`, `>` → `&gt;`, `"` → `&quot;`, `'` → `&#x27;`
- [x] Task 3: Implement `createComment(postId, posts, name, body, parentId, ip)` (AC: 2–8)
  - [x] Post existence check (`posts.find(p => p.id === postId)`) → `{ ok: false, status: 404 }` if missing
  - [x] Rate-limit check (fixed 15-min window per IP) → `{ ok: false, status: 429 }` if exceeded
  - [x] Validate `name` length (1–100) and `body` length (1–1000) → `{ ok: false, status: 400 }` if invalid
  - [x] If `parentId` provided: parent must exist in `comments`, be on same post, have `parentId: null` → `{ ok: false, status: 400 }` if any violation
  - [x] `htmlEscape` both `name` and `body`
  - [x] Build and store `CommentRecord`, return `{ ok: true, status: 201, data: record }`
- [x] Task 4: Implement `editComment(id, newBody)` (AC: 9–11)
  - [x] Lookup `id` in `comments` Map → `{ ok: false, status: 404 }` if absent
  - [x] Check `deleted` flag → `{ ok: false, status: 404 }` if true
  - [x] Check edit window: `Date.now() - record.createdAt >= 900_000` → `{ ok: false, status: 403 }` if expired
  - [x] Validate `newBody` length (1–1000) → `{ ok: false, status: 400 }` if invalid
  - [x] `htmlEscape(newBody)`, mutate record: `body`, `edited: true`, `updatedAt: Date.now()`
  - [x] Return `{ ok: true, status: 200, data: record }`
- [x] Task 5: Implement `deleteComment(id)` (AC: 12–14)
  - [x] Lookup `id` → `{ ok: false, status: 404 }` if absent
  - [x] If already `deleted: true` → return `{ ok: true, status: 200 }` (idempotent no-op)
  - [x] Mutate: `body = "[deleted]"`, `deleted = true`
  - [x] Return `{ ok: true, status: 200 }`
- [x] Task 6: Implement `getCommentsForPost(postId)` (AC: 15)
  - [x] Filter `[...comments.values()]` for `c.postId === postId`
  - [x] Sort by `createdAt` ascending
  - [x] Return the array (include deleted comments)
- [x] Task 7: Export all symbols (AC: 16)
  - [x] `module.exports = { createComment, editComment, deleteComment, getCommentsForPost, resetComments, resetRateLimit, comments, rateLimitStore }`
  - [x] `resetComments` clears `comments` Map only (`nextId` untouched)
  - [x] `resetRateLimit` clears `rateLimitStore` Map

## Dev Notes

### File to create

`src/comments.js` — new file. No other files are touched in this story. (`src/server.js` is extended in Story 1.2.)

### Data shape

Every comment in the `comments` Map must be stored as a `CommentRecord` with exactly these 9 fields:

```js
{
  id:        String,        // String(nextId++) at creation
  postId:    String,        // matches posts[i].id
  parentId:  String | null, // null for top-level; parent id string for replies
  name:      String,        // HTML-escaped at ingestion
  body:      String,        // HTML-escaped at ingestion; "[deleted]" after soft-delete
  createdAt: Number,        // Date.now() ms integer
  edited:    Boolean,       // false at creation
  updatedAt: Number | null, // null until first edit
  deleted:   Boolean,       // false at creation
}
```

`parentId: null` and `updatedAt: null` are **explicit fields** in the stored object — never omit them.

### Export contract

```js
module.exports = {
  comments,           // Map<string, CommentRecord> — exported for test time-simulation (T-8)
  rateLimitStore,     // Map<ip, {count, windowStart}> — exported for T-14 backdating
  createComment,      // (postId, posts, name, body, parentId, ip) → { ok, status, data }
  editComment,        // (id, newBody) → { ok, status, data }
  deleteComment,      // (id) → { ok, status }
  getCommentsForPost, // (postId) → CommentRecord[]
  resetComments,      // () → void — clears comments Map; nextId keeps accumulating
  resetRateLimit,     // () → void — clears rateLimitStore Map
};
```

`deleteComment` returns `{ ok, status }` — no `data` field needed (server.js writes 200 with no body, or return `{ ok, status, data: {} }` for consistency).

### htmlEscape — exact implementation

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

`&` MUST be first — otherwise `<` would escape to `&lt;` which then gets double-escaped to `&amp;lt;`.

### Rate-limit algorithm — exact implementation

```js
// inside createComment, after post-existence check, before name/body validation
const now = Date.now();
const existing = rateLimitStore.get(ip);
if (!existing || now - existing.windowStart >= 900_000) {
  // new IP or window expired — open a fresh window at count 1
  rateLimitStore.set(ip, { count: 1, windowStart: now });
} else if (existing.count >= 5) {
  return { ok: false, status: 429 };
} else {
  existing.count++;  // mutates in place; no set() needed (same object reference)
}
```

> **Critical:** Do NOT use `rateLimitStore.get(ip) ?? { count: 0 }` with a separate `entry.count++` — the `??` branch creates a new local object not yet in the Map. The `existing` pattern above avoids this: when `existing` is retrieved from the Map, mutating it updates the stored value directly.

> **Ordering:** post-existence (404) → rate-limit (429) → name/body length (400) → parentId rules (400) → htmlEscape → store → return 201.

### Validation order inside createComment

1. Post existence → 404
2. Rate limit → 429
3. `name` / `body` length → 400
4. `parentId` rules (if `parentId` is not null) → 400
5. `htmlEscape` both fields
6. Store and return 201

### ID generation

```js
let nextId = 1;
// inside createComment:
const id = String(nextId++);
```

`nextId` is never reset by `resetComments()` — IDs are unique within a process run, not predictable. Tests that reference a specific ID must capture it from the create response, not hardcode it.

### Reset helpers

```js
function resetComments() {
  comments.clear();
  // nextId intentionally NOT reset
}

function resetRateLimit() {
  rateLimitStore.clear();
}
```

### Existing codebase patterns to follow

- CommonJS throughout: `require()` / `module.exports = { ... }` — no ESM (`import`/`export`)
- No external dependencies — `node:` stdlib only (and `comments.js` needs no stdlib imports at all)
- Procedural functions, no classes
- The posts array is passed in as a parameter — `comments.js` does NOT `require('./posts')` directly; `server.js` will inject it
- Look at `src/posts.js` for the id format (`"1"`, `"2"`) — IDs are strings

### What server.js currently looks like (for context only — do not modify in this story)

```js
const http = require("http");
const { posts } = require("./posts");

function notFound(res) { /* ... */ }

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/posts") { /* ... */ }
  const match = req.url.match(/^\/posts\/([^/]+)$/);
  if (req.method === "GET" && match) { /* ... */ }
  notFound(res);
});
```

Story 1.2 will add the comment routes and refactor `notFound` into the `respond()` family. This story does not touch `server.js`.

### Project Structure Notes

- `src/comments.js` → new file at the same level as `src/posts.js` and `src/server.js`
- `test/comments.test.js` → created in Story 2.1 (not this story)
- `package.json` → unchanged (no dependencies to add)

### References

- CommentRecord shape and exports: [Source: architecture/architecture-04-bmad-2026-07-03/solution-design.md#Module Responsibilities]
- htmlEscape implementation: [Source: architecture/architecture-04-bmad-2026-07-03/solution-design.md#HTML Escaping]
- Rate-limit algorithm: [Source: architecture/architecture-04-bmad-2026-07-03/solution-design.md#Rate Limiting]
- AD-1 (module roles), AD-2 (store shape), AD-3 (timestamps), AD-4 (escaping), AD-5 (rate-limit location), AD-8 (reset exports): [Source: architecture/architecture-04-bmad-2026-07-03/ARCHITECTURE-SPINE.md]
- Validation rules FR-1.1 through FR-5.4: [Source: prds/prd-04-bmad-2026-07-02/prd.md]
- Story ACs: [Source: planning-artifacts/epics.md#Story 1.1]

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — implementation was straightforward; all ACs verified via inline Node.js assertions before marking complete.

### Completion Notes List

- Implemented `src/comments.js` with all 7 exported symbols per AC-16.
- Rate-limit uses `rateLimitStore.get(ip)` reference pattern (not `?? {}`) to avoid losing first-request state when the `??` branch creates a temporary object not yet in the Map.
- `typeof name !== 'string'` guard added before `.length` check to safely handle non-string JSON values without runtime TypeError.
- `parentId` coerced to `String()` on lookup and storage to handle both string and numeric payloads from callers.
- `nextId` confirmed to accumulate across `resetComments()` calls — verified by checking IDs before and after reset.
- All ACs 1–16 validated with Node.js assertions; 2 existing regression tests (`posts.test.js`) pass without modification.

### File List

- `src/comments.js` (new)
