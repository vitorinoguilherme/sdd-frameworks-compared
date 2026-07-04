---
baseline_commit: 521d5c310d3e7183911dadb9c23acfa9742a6bda
---

# Story 2.1: Comment Creation and Listing Tests

Status: review

## Story

As a developer verifying the comment API,
I want automated tests for comment creation and listing,
So that the `POST` endpoint's happy path, threading rules, validation boundaries, and error handling are verified.

## Acceptance Criteria

**AC-T1: Basic create returns full record**
Given `test/comments.test.js` exists and the server is running on an ephemeral port
When `POST /posts/1/comments` is called with `{ name: "Alice", body: "hello" }`
Then response status is 201
And the body includes all 9 fields: `id` (string), `postId: "1"`, `name: "Alice"`, `body: "hello"`, `createdAt` (number), `edited: false`, `updatedAt: null`, `deleted: false`, `parentId: null`

**AC-T2: Valid parentId creates a reply**
Given a top-level comment was created and its `id` captured
When `POST /posts/1/comments` is called with `{ name: "Bob", body: "reply", parentId: <captured id> }`
Then response status is 201
And `parentId` in the response equals the captured parent `id`

**AC-T3: Reply-to-reply is rejected**
Given a reply comment was created (itself has a `parentId`)
When `POST /posts/1/comments` is called with `parentId` pointing to that reply
Then response status is 400

**AC-T4: Exactly 1000-char body is accepted**
Given a body string of exactly 1000 characters (`"a".repeat(1000)`)
When `POST /posts/1/comments` is called
Then response status is 201

**AC-T5: 1001-char body is rejected**
Given a body string of 1001 characters
When `POST /posts/1/comments` is called
Then response status is 400

**AC-T6: Empty body is rejected**
Given a body of `""`
When `POST /posts/1/comments` is called
Then response status is 400

**AC-T15: Non-existent postId returns 404**
Given a `postId` of `"999"` (not in the static posts array)
When `POST /posts/999/comments` is called
Then response status is 404

**AC-teardown: Each test resets state**
Each test calls `resetComments()` and `resetRateLimit()` in its teardown (e.g., `finally` block) to prevent state leakage between tests.

## Tasks / Subtasks

- [x] Task 1: Create `test/comments.test.js` with file boilerplate (AC: all)
  - [x] `const test = require("node:test")` — same runner as posts.test.js
  - [x] `const assert = require("node:assert")`
  - [x] `const http = require("node:http")`
  - [x] `const { server } = require("../src/server")`
  - [x] `const { resetComments, resetRateLimit, comments, rateLimitStore } = require("../src/comments")` — import ALL symbols now; Stories 2.2 and 2.3 will use `comments` and `rateLimitStore`
  - [x] Define `request(method, path, body)` helper function (see Dev Notes)
- [x] Task 2: Implement T-1 — basic create returns full record (AC-T1)
  - [x] `server.listen(0)` → make POST → assert status 201 + all 9 fields → `server.close()` + `resetComments()` + `resetRateLimit()` in `finally`
- [x] Task 3: Implement T-2 — reply to top-level comment (AC-T2)
  - [x] Create top-level comment → capture `id` → create reply with `parentId` → assert 201 + `parentId` matches
- [x] Task 4: Implement T-3 — reply-to-reply rejected (AC-T3)
  - [x] Create top-level → create reply → attempt reply-to-reply → assert 400
- [x] Task 5: Implement T-4 — exactly 1000-char body accepted (AC-T4)
  - [x] POST with `"a".repeat(1000)` → assert 201
- [x] Task 6: Implement T-5 — 1001-char body rejected (AC-T5)
  - [x] POST with `"a".repeat(1001)` → assert 400
- [x] Task 7: Implement T-6 — empty body rejected (AC-T6)
  - [x] POST with `body: ""` → assert 400
- [x] Task 8: Implement T-15 — non-existent postId → 404 (AC-T15)
  - [x] POST to `/posts/999/comments` → assert 404
- [x] Task 9: Run full test suite — no regressions (AC: all)
  - [x] `node --test` — all tests including `posts.test.js` must pass

## Dev Notes

### File to create

`test/comments.test.js` — new file alongside `test/posts.test.js`. This file will GROW across stories 2.1, 2.2, and 2.3 — each story appends new tests to it. Do NOT delete or rewrite tests added by previous stories.

### Existing test pattern (from test/posts.test.js)

```js
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { server } = require("../src/server");

test("label", async () => {
  server.listen(0);
  const port = server.address().port;
  const res = await new Promise((resolve) => {
    http.get(`http://localhost:${port}/posts/1`, resolve);
  });
  assert.strictEqual(res.statusCode, 200);
  server.close();
});
```

Key pattern observations:
- `server.listen(0)` — ephemeral port; `server.address().port` gives the actual port immediately
- `server.close()` at end of each test (no await needed for fixture tests)
- Each test is fully independent — no shared state across test boundaries

### request helper — define once at the top of the file

```js
function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const port = server.address().port;
    const opts = {
      hostname: "localhost",
      port,
      path,
      method,
      headers: body != null ? { "Content-Type": "application/json" } : {},
    };
    const req = http.request(opts, (res) => {
      let data = "";
      res.on("data", (c) => { data += c; });
      res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
    });
    req.on("error", reject);
    if (body != null) req.write(JSON.stringify(body));
    req.end();
  });
}
```

Returns `{ status: number, body: object }` for every call. This helper is used by ALL stories in this file (2.1, 2.2, 2.3).

### Teardown pattern for each test

```js
test("T-N: description", async () => {
  server.listen(0);
  try {
    // ... test body ...
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});
```

The `finally` block guarantees teardown even if an assertion throws. Without this, the server stays listening and the next test's `server.listen(0)` call will throw `ERR_SERVER_ALREADY_LISTEN`.

### Rate-limit awareness in tests

All HTTP requests in tests come from the loopback IP (`::1` or `127.0.0.1`). The rate limit is 5 creates per 15-minute window. Tests that make multiple POST requests in a single test case must stay under 5 total, OR call `resetRateLimit()` mid-test if needed. T-3 makes 3 POSTs (well within the limit). Since `resetRateLimit()` is called in every `finally` block, state is cleared between tests.

### Test T-1 — expected response shape (all 9 fields)

```js
assert.strictEqual(r.status, 201);
assert.strictEqual(typeof r.body.id, "string");
assert.strictEqual(r.body.postId, "1");
assert.strictEqual(r.body.parentId, null);
assert.strictEqual(r.body.name, "Alice");
assert.strictEqual(r.body.body, "hello");
assert.strictEqual(typeof r.body.createdAt, "number");
assert.strictEqual(r.body.edited, false);
assert.strictEqual(r.body.updatedAt, null);
assert.strictEqual(r.body.deleted, false);
```

### Posts in the fixture (for reference)

The static posts array in `src/posts.js` has 2 entries: `id: "1"` and `id: "2"`. Tests must use `"1"` or `"2"` for valid postIds. `"999"` is guaranteed not to exist.

### Imports note: why import `comments` and `rateLimitStore` in Story 2.1

Story 2.2 needs `comments.get(id).createdAt -= 900_001` (T-8 — backdate for edit window test).
Story 2.3 needs `rateLimitStore.get(ip).windowStart -= 900_001` (T-14 — backdate for rate-limit window test).

By importing these in the Story 2.1 boilerplate, Stories 2.2 and 2.3 won't need to modify the import line — they just append tests.

### What Stories 2.2 and 2.3 will add (do NOT implement these in 2.1)

- Story 2.2 (2-2-edit-and-delete-operation-tests): T-7, T-8, T-9, T-10, T-16, T-17
- Story 2.3 (2-3-security-and-rate-limit-tests): T-11, T-12, T-13, T-14

### Project Structure Notes

- `test/comments.test.js` → new file, same level as `test/posts.test.js`
- Imports use relative paths: `../src/server` and `../src/comments`
- `node --test` discovers `*.test.js` automatically (per `package.json`: `"test": "node --test"`)
- CommonJS: `require()`, no ESM

### References

- Test scenarios T-1 through T-6, T-15: [Source: planning-artifacts/epics.md#Story 2.1]
- AD-8 (reset helpers + store exports): [Source: architecture/architecture-04-bmad-2026-07-03/ARCHITECTURE-SPINE.md]
- Existing test pattern: [Source: test/posts.test.js]
- Comments exports: [Source: src/comments.js — `module.exports = { comments, rateLimitStore, ... }`]

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — implementation was clean; all 7 tests passed on first run.

### Completion Notes List

- Created `test/comments.test.js` from scratch with `request()` helper and `finally`-block teardown pattern.
- Imported ALL symbols (`comments`, `rateLimitStore`) upfront so Stories 2.2 and 2.3 can append tests without modifying the import line.
- T-3 (reply-to-reply) chains 3 POSTs in one test; well under 5-request rate-limit window since `resetRateLimit()` fires in `finally`.
- 9/9 tests pass: 7 new (T-1, T-2, T-3, T-4, T-5, T-6, T-15) + 2 regression (`posts.test.js`).

### File List

- `test/comments.test.js` (new)
