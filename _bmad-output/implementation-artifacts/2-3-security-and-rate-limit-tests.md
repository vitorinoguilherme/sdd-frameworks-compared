---
baseline_commit: 521d5c310d3e7183911dadb9c23acfa9742a6bda
---

# Story 2.3: Security and Rate-Limit Tests

Status: review

## Story

As a developer verifying the comment API,
I want automated tests for XSS prevention and IP rate limiting,
So that the security-critical behaviors produce deterministic, assertable outcomes.

## Acceptance Criteria

**AC-T11: Script tag is HTML-escaped on ingestion**
Given a `POST /posts/1/comments` request with `body: "<script>alert(1)</script>"`
When the response is received
Then status is 201
And `r.body.body` equals `"&lt;script&gt;alert(1)&lt;/script&gt;"` (all `<` and `>` escaped, no raw angle brackets)

**AC-T12: Attribute injection is HTML-escaped**
Given a `POST /posts/1/comments` request with `body: '"><img src=x onerror=alert(1)>'`
When the response is received
Then status is 201
And `r.body.body` equals `"&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"` (all `"`, `<`, `>` escaped)

**AC-T13: 6th POST from same IP within window returns 429**
Given 5 successful `POST /posts/1/comments` requests have been made (count reaches 5)
When a 6th `POST /posts/1/comments` is made from the same IP within the same 15-minute window
Then response status is 429

**AC-T14: POST after rate-limit window expires returns 201**
Given a rate-limit entry exists for the IP (at least 1 POST was made)
And its `windowStart` is backdated via `rateLimitStore.get(ip).windowStart -= 900_001`
When a new `POST /posts/1/comments` request is made
Then response status is 201 (new window opened, count reset to 1)

**AC-teardown: Each test resets state**
Each test calls `resetComments()` and `resetRateLimit()` in a `finally` block.

## Tasks / Subtasks

- [x] Task 1: Implement T-11 — script tag escaped (AC-T11)
  - [x] APPEND to `test/comments.test.js` (do NOT rewrite or modify existing tests)
  - [x] POST `{ name: "Alice", body: "<script>alert(1)</script>" }` → assert 201 + `r.body.body === "&lt;script&gt;alert(1)&lt;/script&gt;"`
- [x] Task 2: Implement T-12 — attribute injection escaped (AC-T12)
  - [x] POST `{ name: "Alice", body: '"><img src=x onerror=alert(1)>' }` → assert 201 + `r.body.body === "&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"`
- [x] Task 3: Implement T-13 — 6th POST returns 429 (AC-T13)
  - [x] Loop 5 POSTs asserting each returns 201 → 6th POST → assert 429
- [x] Task 4: Implement T-14 — window expiry resets count (AC-T14)
  - [x] POST once to populate rateLimitStore → get IP via `[...rateLimitStore.keys()][0]` → `rateLimitStore.get(ip).windowStart -= 900_001` → POST again → assert 201
- [x] Task 5: Run full test suite — no regressions (AC: all)
  - [x] `node --test` — all 19 tests (15 existing + 4 new) must pass

## Dev Notes

### File being modified

`test/comments.test.js` — APPEND ONLY. Do NOT delete or modify any existing tests (T-1 through T-10, T-15 through T-17 implemented in Stories 2.1 and 2.2). Add the 4 new tests after the last existing test.

### Current state of test/comments.test.js (start of Story 2.3)

Imports already present — do NOT add another `require` line:
```js
const { resetComments, resetRateLimit, comments, rateLimitStore } = require("../src/comments");
```

Both `rateLimitStore` and `comments` are live Map references. `rateLimitStore` mutation works exactly like the `comments` backdating in T-8.

### T-11 and T-12 — exact escaped values

`htmlEscape` in `src/comments.js` applies replacements in this exact order: `&` → `&amp;`, `<` → `&lt;`, `>` → `&gt;`, `"` → `&quot;`, `'` → `&#x27;`. This is applied to both `name` and `body` on every POST and PATCH.

**T-11 input → output:**
```
"<script>alert(1)</script>"
→ step 1 (&): no & present, unchanged
→ step 2 (<): "&lt;script>alert(1)&lt;/script>"
→ step 3 (>): "&lt;script&gt;alert(1)&lt;/script&gt;"
→ steps 4-5 (" '): no matches
= "&lt;script&gt;alert(1)&lt;/script&gt;"
```

**T-12 input → output:**
```
'"><img src=x onerror=alert(1)>'
→ step 1 (&): no & present, unchanged
→ step 2 (<): '"><img src=x onerror=alert(1)>' → '">&lt;img src=x onerror=alert(1)>'
→ step 3 (>): '">&lt;img src=x onerror=alert(1)>' → '"&gt;&lt;img src=x onerror=alert(1)&gt;'
→ step 4 ("): '"&gt;&lt;img...' → '&quot;&gt;&lt;img src=x onerror=alert(1)&gt;'
→ step 5 ('): no ' present
= "&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"
```

Assert these exact strings, not just "no raw chars" — exact matching is more rigorous and confirms the full escape chain works correctly.

### T-13 — rate limit test

The rate limit is `count >= 5` (checked before incrementing). The 5th POST succeeds (count goes to 5); the 6th POST sees `count >= 5` and returns 429.

```js
for (let i = 0; i < 5; i++) {
  const r = await request("POST", "/posts/1/comments", { name: "Alice", body: `msg${i}` });
  assert.strictEqual(r.status, 201);
}
const sixth = await request("POST", "/posts/1/comments", { name: "Alice", body: "sixth" });
assert.strictEqual(sixth.status, 429);
```

`resetRateLimit()` in the `finally` block clears state before the next test. The 5 POSTs here are within the window, which is why the 6th triggers 429 — no time manipulation needed.

### T-14 — rate-limit window expiry

Getting the IP without hardcoding:
```js
// After at least one POST, the IP is in rateLimitStore:
const ip = [...rateLimitStore.keys()][0];
rateLimitStore.get(ip).windowStart -= 900_001;
```

Why `[...rateLimitStore.keys()][0]` works: in tests, all HTTP requests originate from the same loopback address (either `::1` or `127.0.0.1` depending on the OS). After one POST, there is exactly one entry in the Map. The spread gets all keys; `[0]` gets the only one.

`rateLimitStore.get(ip)` returns the object stored in the Map by reference. Mutating `.windowStart` in-place updates the stored entry directly — same pattern as T-8's `comments.get(id).createdAt -= 900_001`.

After backdating, `now - windowStart >= 900_000` becomes true, so the next POST opens a fresh window with `count = 1` → returns 201.

Full T-14 pattern:
```js
// First POST to populate rateLimitStore
const first = await request("POST", "/posts/1/comments", { name: "Alice", body: "first" });
assert.strictEqual(first.status, 201);

// Backdate the window
const ip = [...rateLimitStore.keys()][0];
rateLimitStore.get(ip).windowStart -= 900_001;

// Second POST — should open a new window
const second = await request("POST", "/posts/1/comments", { name: "Alice", body: "second" });
assert.strictEqual(second.status, 201);
```

### Rate-limit awareness for these tests

- T-11: 1 POST — fine
- T-12: 1 POST — fine
- T-13: 6 POSTs (5 succeed + 1 fails with 429) — the 429 doesn't increment count, still fine; `resetRateLimit()` in finally clears state
- T-14: 2 POSTs with window backdated in between — first POST: count=1; backdate; second POST: new window count=1 → fine

No test risks spilling over into another's rate-limit state because every `finally` block calls `resetRateLimit()`.

### References

- Test scenarios T-11 through T-14: [Source: planning-artifacts/epics.md#Story 2.3]
- `htmlEscape` implementation + escaping order: [Source: src/comments.js]
- Rate-limit algorithm (Map mutation pattern): [Source: src/comments.js — `rateLimitStore.get(ip)` reference pattern]
- `rateLimitStore` export: [Source: _bmad-output/implementation-artifacts/1-1-comments-module.md#AC-16]
- T-8 backdating precedent (same pattern as T-14): [Source: test/comments.test.js — implemented in Story 2.2]

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — all 4 tests passed on first run.

### Completion Notes List

- Appended T-11, T-12, T-13, T-14 to `test/comments.test.js` without touching existing tests.
- T-11/T-12: asserted exact escaped strings (not just "no raw chars") — validates the full `htmlEscape` chain including the `&`-first ordering.
- T-13: loop of 5 POSTs (each asserted 201) then 6th → 429. No time manipulation; rate limit is purely count-based within the window.
- T-14: `[...rateLimitStore.keys()][0]` retrieves the actual loopback IP without hardcoding `::1` or `127.0.0.1`. `rateLimitStore.get(ip).windowStart -= 900_001` mutates in-place via the live Map reference — same pattern as T-8.
- 19/19 tests passing: 4 new (T-11, T-12, T-13, T-14) + 13 from Stories 2.1/2.2 + 2 regression (`posts.test.js`).

### File List

- `test/comments.test.js` (modified — appended 4 tests)
