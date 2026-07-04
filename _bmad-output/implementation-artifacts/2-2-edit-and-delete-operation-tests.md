---
baseline_commit: 521d5c310d3e7183911dadb9c23acfa9742a6bda
---

# Story 2.2: Edit and Delete Operation Tests

Status: review

## Story

As a developer verifying the comment API,
I want automated tests for edit and soft-delete operations,
So that mutation behavior, the 15-minute edit window, thread preservation after deletion, idempotency, and 404 error cases are verified.

## Acceptance Criteria

**AC-T7: PATCH within window succeeds**
Given a comment was just created via `POST /posts/1/comments`
When `PATCH /posts/1/comments/:id` is called with `{ body: "updated" }` within 15 minutes
Then response status is 200
And `body` is `"updated"`, `edited` is `true`, `updatedAt` is a number (ms timestamp)

**AC-T8: PATCH after window expires returns 403**
Given a comment was just created and its `createdAt` is backdated via `comments.get(id).createdAt -= 900_001` (using the exported `comments` Map)
When `PATCH /posts/1/comments/:id` is called with any body
Then response status is 403

**AC-T9: DELETE soft-deletes parent, reply survives**
Given a top-level comment (`parentId: null`) and a reply (`parentId: <parent id>`) both exist on post `"1"`
When `DELETE /posts/1/comments/:parentId` is called
Then response status is 200
And `GET /posts/1/comments` returns the parent with `body: "[deleted]"` and `deleted: true`
And the reply is still in the list with its original `body` and `deleted: false`

**AC-T10: DELETE already-deleted comment is idempotent (200)**
Given a comment was created and then deleted via `DELETE`
When `DELETE /posts/1/comments/:id` is called again
Then response status is 200

**AC-T16: PATCH non-existent id returns 404**
Given an id of `"nonexistent-id"` (will never match any auto-incremented id)
When `PATCH /posts/1/comments/nonexistent-id` is called
Then response status is 404

**AC-T17: DELETE non-existent id returns 404**
Given an id of `"nonexistent-id"`
When `DELETE /posts/1/comments/nonexistent-id` is called
Then response status is 404

**AC-teardown: Each test resets state**
Each test calls `resetComments()` and `resetRateLimit()` in a `finally` block.

## Tasks / Subtasks

- [x] Task 1: Implement T-7 — PATCH within 15-minute window (AC-T7)
  - [x] APPEND to `test/comments.test.js` (do NOT rewrite existing tests)
  - [x] `server.listen(0)` → POST to create comment → capture `id` from response → PATCH with `{ body: "updated" }` → assert 200 + `body === "updated"` + `edited === true` + `typeof updatedAt === "number"` → `finally` cleanup
- [x] Task 2: Implement T-8 — PATCH after window expires (AC-T8)
  - [x] POST to create comment → capture `id` → `comments.get(id).createdAt -= 900_001` (direct Map mutation via exported reference) → PATCH → assert 403
- [x] Task 3: Implement T-9 — DELETE soft-deletes parent, reply survives (AC-T9)
  - [x] POST top-level comment → capture `parentId` → POST reply with `parentId` → DELETE parent → GET list → assert parent has `body: "[deleted]"` + `deleted: true` → assert reply present with original body + `deleted: false`
- [x] Task 4: Implement T-10 — DELETE idempotent (AC-T10)
  - [x] POST comment → DELETE once (expect 200) → DELETE again → assert 200
- [x] Task 5: Implement T-16 — PATCH non-existent id → 404 (AC-T16)
  - [x] PATCH `/posts/1/comments/nonexistent-id` with `{ body: "x" }` → assert 404
- [x] Task 6: Implement T-17 — DELETE non-existent id → 404 (AC-T17)
  - [x] DELETE `/posts/1/comments/nonexistent-id` (no body) → assert 404
- [x] Task 7: Run full test suite — no regressions (AC: all)
  - [x] `node --test` — all tests including T-1 through T-6, T-15 (`posts.test.js`) must pass

## Dev Notes

### File being modified

`test/comments.test.js` — APPEND ONLY. Do NOT delete or modify any existing tests (T-1 through T-6, T-15 implemented in Story 2.1). Add new tests after the last existing test.

### Current state of test/comments.test.js (start of Story 2.2)

The file already has:
- Imports: `test`, `assert`, `http`, `{ server }`, `{ resetComments, resetRateLimit, comments, rateLimitStore }` — ALL already imported, do NOT add another `require` line
- `request(method, path, body)` helper — already defined, use it
- Tests: T-1, T-2, T-3, T-4, T-5, T-6, T-15

The `comments` Map is already imported as a live reference. Mutating `comments.get(id).createdAt` directly mutates the stored record in `src/comments.js`'s module state — no `comments.set()` needed, the object is the same reference.

### T-8 backdating pattern (critical)

```js
const r = await request("POST", "/posts/1/comments", { name: "Alice", body: "hello" });
const id = r.body.id;
comments.get(id).createdAt -= 900_001;  // backdate 15 min + 1 ms
const patch = await request("PATCH", `/posts/1/comments/${id}`, { body: "new" });
assert.strictEqual(patch.status, 403);
```

`comments.get(id)` returns the exact same object stored in the Map. Mutating `.createdAt` in-place updates the stored record. `editComment` then reads `Date.now() - record.createdAt >= 900_000` → true → 403.

### T-9 pattern: parent soft-delete + reply survival

```js
const parent = await request("POST", "/posts/1/comments", { name: "Alice", body: "parent body" });
const parentId = parent.body.id;
const reply = await request("POST", "/posts/1/comments", { name: "Bob", body: "reply body", parentId });
const replyId = reply.body.id;

const del = await request("DELETE", `/posts/1/comments/${parentId}`);
assert.strictEqual(del.status, 200);

const list = await request("GET", "/posts/1/comments");
assert.strictEqual(list.status, 200);

const parentRecord = list.body.find((c) => c.id === parentId);
assert.strictEqual(parentRecord.body, "[deleted]");
assert.strictEqual(parentRecord.deleted, true);

const replyRecord = list.body.find((c) => c.id === replyId);
assert.strictEqual(replyRecord.body, "reply body");
assert.strictEqual(replyRecord.deleted, false);
```

`GET /posts/:postId/comments` → `getCommentsForPost(postId)` returns ALL comments (including deleted ones) sorted by `createdAt` asc. Use `Array.find` to locate by `id` rather than relying on position.

### DELETE request via request() helper

`request("DELETE", path)` — omit the third argument. The helper checks `body != null` before writing; with no body arg, `body` is `undefined`, so no body is sent and no `Content-Type` header is added. This is correct for DELETE.

### Why "nonexistent-id" is safe for T-16 and T-17

IDs in the store are auto-incremented strings: `"1"`, `"2"`, `"3"`, … The literal string `"nonexistent-id"` will never match any real ID regardless of how many tests ran before. No setup comment needed — the literal id alone is sufficient.

### Rate-limit awareness

Each test's `finally` block calls `resetRateLimit()`, clearing the IP window. Total POST requests per test:
- T-7: 1 POST + 1 PATCH — well within limit
- T-8: 1 POST + 1 PATCH — well within limit
- T-9: 2 POSTs + 1 DELETE + 1 GET — within limit
- T-10: 1 POST + 2 DELETEs — within limit
- T-16: 0 POSTs — no issue
- T-17: 0 POSTs — no issue

### Teardown pattern (same as Story 2.1)

```js
test("T-N: description", async () => {
  server.listen(0);
  try {
    // test body
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});
```

### What Story 2.3 will add (do NOT implement in 2.2)

- T-11: XSS script tag → escaped response
- T-12: XSS attribute injection → escaped response
- T-13: 6th POST from same IP → 429
- T-14: `rateLimitStore.get(ip).windowStart -= 900_001` → window resets → 201

### References

- Test scenarios T-7, T-8, T-9, T-10, T-16, T-17: [Source: planning-artifacts/epics.md#Story 2.2]
- AD-8 (store exports + backdating): [Source: planning-artifacts/epics.md#Additional Requirements]
- `comments.get(id).createdAt` mutation pattern: same as `rateLimitStore.get(ip).windowStart` pattern from Story 1.1 dev notes
- Existing test patterns: [Source: test/comments.test.js — established in Story 2.1]
- `deleteComment` behavior: [Source: src/comments.js — body→"[deleted]", deleted→true, replies untouched]
- `getCommentsForPost` includes soft-deleted: [Source: src/comments.js — `.filter(c => c.postId === postId)`, no deleted filter]

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — all 6 tests passed on first run.

### Completion Notes List

- Appended T-7, T-8, T-9, T-10, T-16, T-17 to `test/comments.test.js` without touching existing tests.
- T-8: `comments.get(id).createdAt -= 900_001` mutates the stored record in-place via the live Map reference exported by `src/comments.js`. No `comments.set()` needed.
- T-9: Used `list.body.find(c => c.id === parentId)` to locate records by ID rather than array position, ensuring correctness regardless of insertion order variance.
- T-16 and T-17: Used literal `"nonexistent-id"` — safe because real IDs are numeric strings (`"1"`, `"2"`, …) that never match.
- 15/15 tests passing: 6 new (T-7, T-8, T-9, T-10, T-16, T-17) + 7 from Story 2.1 + 2 regression (`posts.test.js`).

### File List

- `test/comments.test.js` (modified — appended 6 tests)
