---
baseline_commit: 521d5c310d3e7183911dadb9c23acfa9742a6bda
---

# Story 1.2: HTTP Comment Endpoints

Status: review

## Story

As a caller making HTTP requests to the blog server,
I want `GET`, `POST`, `PATCH`, and `DELETE` endpoints for comments,
So that I can interact with the comment system over HTTP without the server containing any business logic.

## Acceptance Criteria

**AC-1: respond helper family**
Given `server.js` is loaded
When the module initialises
Then `respond(res, status, body)`, `badRequest` (400), `forbidden` (403), `notFound` (404), and `tooManyRequests` (429) helpers are defined; all produce `Content-Type: application/json` and body `{ error: string }`
And the prior standalone `notFound` function is replaced by this family

**AC-2: POST /posts/:postId/comments — success**
Given a `POST /posts/:postId/comments` request with a valid JSON body `{ name, body }` (and optional `parentId`)
When the server receives it
Then the handler accumulates the request body with `req.on('data')` / `req.on('end')`, parses JSON, calls `createComment(postId, posts, name, body, parentId ?? null, ip)`, and responds with status `201` and the comment record as JSON
And `ip` is taken from `req.socket.remoteAddress`

**AC-3: POST — JSON parse failure**
Given a `POST /posts/:postId/comments` request with a malformed JSON body
When the server receives it
Then `badRequest(res)` is called and a 400 response is sent

**AC-4: POST — business rule errors**
Given `createComment` returns `{ ok: false, status: 404 }` (non-existent post)
Then the handler calls `notFound(res)`
Given `createComment` returns `{ ok: false, status: 429 }` (rate limit)
Then the handler calls `tooManyRequests(res)`
Given `createComment` returns `{ ok: false, status: 400 }` (validation or threading)
Then the handler calls `badRequest(res)`

**AC-5: GET /posts/:postId/comments**
Given a `GET /posts/:postId/comments` request
When the server receives it
Then calls `getCommentsForPost(postId)` and responds 200 with the comment array as JSON

**AC-6: PATCH /posts/:postId/comments/:id — success**
Given a `PATCH /posts/:postId/comments/:id` request with valid JSON body `{ body: newBody }`
When the server receives it
Then the handler accumulates and parses the body, calls `editComment(id, newBody)`, and responds with the `status` and `data` from its return value

**AC-7: PATCH — JSON parse failure and errors**
Given a `PATCH` request with malformed JSON body
Then `badRequest(res)` is called
Given `editComment` returns `{ ok: false, status: 404 }`
Then `notFound(res)` is called
Given `editComment` returns `{ ok: false, status: 403 }`
Then `forbidden(res)` is called
Given `editComment` returns `{ ok: false, status: 400 }`
Then `badRequest(res)` is called

**AC-8: DELETE /posts/:postId/comments/:id**
Given a `DELETE /posts/:postId/comments/:id` request
When the server receives it
Then calls `deleteComment(id)` and responds with the `status` from its return value (200 on success, 404 on non-existent)

**AC-9: Existing routes preserved**
Given a `GET /posts` or `GET /posts/:id` request
When the server receives it (unchanged behavior)
Then it responds exactly as before: `GET /posts` → 200 with posts array; `GET /posts/:id` → 200 with post or 404

**AC-10: Unknown routes → notFound**
Given any request that does not match a known route
When the server receives it
Then `notFound(res)` is called (same behaviour as today, now via the refactored helper)

## Tasks / Subtasks

- [x] Task 1: Add `require('./comments')` import (AC: 2, 5, 6, 8)
  - [x] Add `const { createComment, editComment, deleteComment, getCommentsForPost } = require("./comments");` near the top of `server.js`, alongside the existing `require("./posts")`
- [x] Task 2: Refactor `notFound` into `respond` helper family (AC: 1, 9, 10)
  - [x] Add `respond(res, status, body)` primitive that calls `res.writeHead(status, { "Content-Type": "application/json" })` and `res.end(JSON.stringify(body))`
  - [x] Replace the standalone `notFound` function with named arrow wrappers: `badRequest`, `forbidden`, `notFound`, `tooManyRequests`
  - [x] Verify the existing route that calls `notFound(res)` still works (internal call site — no signature change)
- [x] Task 3: Add `GET /posts/:postId/comments` handler (AC: 5)
  - [x] Compute `commentCollection = req.url.match(/^\/posts\/([^/]+)\/comments$/)` regex (extract `postId`)
  - [x] Branch: `if (req.method === "GET" && commentCollection)` → call `getCommentsForPost(commentCollection[1])` → respond 200 with array
- [x] Task 4: Add `POST /posts/:postId/comments` handler (AC: 2, 3, 4)
  - [x] Branch: `if (req.method === "POST" && commentCollection)` → inline body accumulator → `JSON.parse` (failure → `badRequest`) → call `createComment(postId, posts, name, body, parentId ?? null, ip)` → translate result
  - [x] `ip` = `req.socket.remoteAddress`
  - [x] On `result.ok === true`: `respond(res, 201, result.data)`
  - [x] On `result.status === 404`: `notFound(res)`, on `429`: `tooManyRequests(res)`, on `400`: `badRequest(res)`
  - [x] `return` after setting up `req.on('data/end')` to prevent fall-through to `notFound`
- [x] Task 5: Add `PATCH /posts/:postId/comments/:id` handler (AC: 6, 7)
  - [x] Compute `commentItem = req.url.match(/^\/posts\/([^/]+)\/comments\/([^/]+)$/)` regex (extract `postId`, `id`)
  - [x] Branch: `if (req.method === "PATCH" && commentItem)` → inline body accumulator → `JSON.parse` → call `editComment(id, newBody)` → translate result
  - [x] On success: `respond(res, 200, result.data)`
  - [x] On 404: `notFound(res)`, on 403: `forbidden(res)`, on 400: `badRequest(res)`
  - [x] `return` after setting up listeners
- [x] Task 6: Add `DELETE /posts/:postId/comments/:id` handler (AC: 8)
  - [x] Branch: `if (req.method === "DELETE" && commentItem)` → call `deleteComment(id)` → translate result
  - [x] On success (`result.ok === true`): `respond(res, 200, {})`
  - [x] On 404 (`result.ok === false`): `notFound(res)`
  - [x] `return` to prevent fall-through
- [x] Task 7: Verify all existing tests still pass (AC: 9, 10)
  - [x] Run `node --test` — both `posts.test.js` tests remain green

## Dev Notes

### File being modified

`src/server.js` — the ONLY file changed in this story. `src/comments.js`, `src/posts.js`, `test/posts.test.js` are untouched.

### Current server.js state (read before modifying)

```js
const http = require("http");
const { posts } = require("./posts");

function notFound(res) {
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
}

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/posts") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(posts));
    return;
  }
  const match = req.url.match(/^\/posts\/([^/]+)$/);
  if (req.method === "GET" && match) {
    const post = posts.find((p) => p.id === match[1]);
    if (!post) return notFound(res);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(post));
    return;
  }
  notFound(res);
});

if (require.main === module) {
  server.listen(3000, () => console.log("fixture-blog on :3000"));
}

module.exports = { server };
```

**What must be preserved (regression safety):**
- `GET /posts` → 200 with `posts` array
- `GET /posts/1` → 200 with the matching post object
- `GET /posts/999` → calls `notFound(res)` → 404

The refactored `notFound` must produce the same HTTP status code (404) and `Content-Type: application/json` header. The existing test only checks `res.statusCode === 404`, so the response body change from inline to `respond` is safe.

### respond helper family — exact implementation

```js
function respond(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

const badRequest      = (res, msg) => respond(res, 400, { error: msg ?? "bad request" });
const forbidden       = (res)      => respond(res, 403, { error: "forbidden" });
const notFound        = (res)      => respond(res, 404, { error: "not found" });
const tooManyRequests = (res)      => respond(res, 429, { error: "rate limit exceeded" });
```

The old standalone `function notFound(res) { ... }` is **deleted** and replaced by the arrow above. All existing call sites (`return notFound(res)` and the trailing `notFound(res)`) continue to work because the call signature is identical.

### URL regex patterns

```js
// Matches: /posts/1/comments, /posts/abc/comments
const commentCollection = req.url.match(/^\/posts\/([^/]+)\/comments$/);

// Matches: /posts/1/comments/5, /posts/abc/comments/xyz
const commentItem = req.url.match(/^\/posts\/([^/]+)\/comments\/([^/]+)$/);
```

`commentCollection[1]` = `postId`
`commentItem[1]` = `postId`, `commentItem[2]` = `id`

**These do NOT conflict with the existing `GET /posts/:id` match** (`/^\/posts\/([^/]+)$/`), because the existing pattern ends with `$` (no more path segments) while comment URLs always have `/comments` after the postId.

Both `commentCollection` and `commentItem` can be computed once before the route branches — they'll both be `null` for non-comment URLs.

### Body parsing — inline accumulator pattern (AD-6)

```js
// Used in POST and PATCH handlers. Each handler has its own copy.
let raw = "";
req.on("data", (chunk) => { raw += chunk; });
req.on("end", () => {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return badRequest(res);
  }
  // ... extract fields and call comment functions
});
return; // CRITICAL: exits synchronous path to prevent fall-through to notFound
```

The `return` after setting up the listeners exits the synchronous execution path. Without it, code would fall through to `notFound(res)` before the `'end'` event fires.

### Result translation pattern (no business logic in server.js)

```js
// After calling createComment / editComment / deleteComment:
if (!result.ok) {
  if (result.status === 404) return notFound(res);
  if (result.status === 429) return tooManyRequests(res);
  if (result.status === 403) return forbidden(res);
  return badRequest(res); // catches 400
}
respond(res, result.status, result.data);
```

For `deleteComment` (no `data` field on success): `respond(res, 200, {})` or `respond(res, 200, result.data ?? {})`.

### IP address for rate limiting

```js
const ip = req.socket.remoteAddress;
```

This gives `"::1"` for IPv6 loopback (localhost in Node.js tests) and `"127.0.0.1"` for IPv4 loopback. Tests will use whichever Node.js provides when listening on `0.0.0.0` / port 0.

### createComment call signature

```js
createComment(postId, posts, name, body, parentId ?? null, ip)
```

- `postId` = `commentCollection[1]` (string from URL)
- `posts` = the `posts` array already imported at the top of `server.js`
- `name`, `body` = from parsed JSON body (`parsed.name`, `parsed.body`)
- `parentId ?? null` = `parsed.parentId ?? null` (handle missing field)
- `ip` = `req.socket.remoteAddress`

### Route structure template (for the final server.js)

```
const http = require("http");
const { posts } = require("./posts");
const { createComment, editComment, deleteComment, getCommentsForPost } = require("./comments");

function respond(res, status, body) { ... }
const badRequest      = ...;
const forbidden       = ...;
const notFound        = ...;
const tooManyRequests = ...;

const server = http.createServer((req, res) => {
  // ── Existing routes (unchanged behavior) ────────────────────────────────
  if (req.method === "GET" && req.url === "/posts") { ... return; }
  const postMatch = req.url.match(/^\/posts\/([^/]+)$/);
  if (req.method === "GET" && postMatch) { ... return; }

  // ── Comment routes ───────────────────────────────────────────────────────
  const commentCollection = req.url.match(/^\/posts\/([^/]+)\/comments$/);
  const commentItem       = req.url.match(/^\/posts\/([^/]+)\/comments\/([^/]+)$/);

  if (req.method === "GET" && commentCollection) { ... return; }
  if (req.method === "POST" && commentCollection) { ...; return; }
  if (req.method === "PATCH" && commentItem)      { ...; return; }
  if (req.method === "DELETE" && commentItem)     { ...; return; }

  notFound(res);
});

if (require.main === module) { server.listen(3000, ...); }
module.exports = { server };
```

### Previous story learnings from 1.1

- `src/comments.js` exports: `createComment, editComment, deleteComment, getCommentsForPost, resetComments, resetRateLimit, comments, rateLimitStore`
- `deleteComment` returns `{ ok, status }` — no `data` field; handle `result.data` being `undefined`
- `createComment` returns `{ ok: true, status: 201, data: record }` on success
- `editComment` returns `{ ok: true, status: 200, data: record }` on success

### Variable naming — PATCH body collision risk

In the PATCH handler, the accumulated HTTP request body is stored in `raw`. After parsing, the JSON object might be named `parsed`. The comment text field inside it is `parsed.body`. Do NOT shadow this with a variable named `body` — that name is already used in `createComment`'s call signature and the `POST` handler:

```js
// PATCH handler — safe naming
req.on("end", () => {
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return badRequest(res); }
  const newBody = parsed.body;  // ← use 'newBody', not 'body'
  const result = editComment(id, newBody);
  ...
});
```

### What NOT to implement

- Body parsing for `GET` or `DELETE` — these have no request body
- Business logic of any kind in server.js — all decisions live in comments.js
- Any changes to `src/posts.js`, `src/comments.js`, or `test/posts.test.js`

### Project Structure Notes

- `src/server.js` → existing file, extended in place
- Only one file changes in this story
- CommonJS: `require("./comments")` (same level as `require("./posts")`)

### References

- AD-6 (body parsing), AD-7 (error helpers): [Source: architecture/architecture-04-bmad-2026-07-03/ARCHITECTURE-SPINE.md]
- Route structure and body pattern: [Source: architecture/architecture-04-bmad-2026-07-03/solution-design.md#src/server.js additions]
- Story ACs: [Source: planning-artifacts/epics.md#Story 1.2]
- Comments module exports: [Source: _bmad-output/implementation-artifacts/1-1-comments-module.md]

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — implementation was clean; all route branches verified via HTTP smoke test before marking complete.

### Completion Notes List

- Refactored standalone `notFound` function into `respond` primitive + 4 named helpers (`badRequest`, `forbidden`, `notFound`, `tooManyRequests`). Existing call sites unchanged — same signature `notFound(res)`.
- Renamed existing `match` variable to `postMatch` to avoid confusion with `commentCollection` and `commentItem` in the same scope.
- Both regex matches computed upfront: `commentCollection` and `commentItem`. Neither conflicts with the existing `postMatch` regex (different path depths, anchored with `$`).
- `newBody = parsed.body` naming in PATCH avoids variable name collision with `body` in POST destructuring.
- POST and PATCH handlers use `return` after registering `req.on('data/end')` to prevent fall-through to `notFound`.
- DELETE uses `respond(res, 200, {})` on success (deleteComment doesn't return `data`).
- Smoke tested all 11 assertions (GET list, POST create/404/400, PATCH edit/404, DELETE success/idempotent/404, existing routes preserved, unknown route 404). All passed.
- 2 existing regression tests (`posts.test.js`) pass.

### File List

- `src/server.js` (modified)
