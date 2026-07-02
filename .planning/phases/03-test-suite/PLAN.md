# Phase 3 Plan: Test Suite

**Phase:** 3 — Test Suite
**Goal:** Automated tests verify all comment behaviors so regressions are caught without manual HTTP calls
**Mode:** mvp
**Status:** Ready to execute
**Requirements:** TEST-01, TEST-02, TEST-03, TEST-04, TEST-05
**Depends on:** Phase 2 complete

---

## Context from Phases 1 & 2

All endpoints are implemented:
- `POST /posts/:id/comments` — create (with sanitization, validation, rate limiting)
- `GET /posts/:id/comments` — threaded retrieval (soft-delete placeholder included)
- `PUT /comments/:id` — edit within 15-min window (403 after)
- `DELETE /comments/:id` — soft-delete (preserves record, hides text in GET)

Existing `test/posts.test.js` uses `node:test` + `node:assert` + `node:http`.
Each test file runs in its own process under `node --test` (Node 24 behavior).

---

## UAT (Acceptance Criteria)

1. `npm test` exits green with all test assertions passing
2. A test for valid comment creation asserts 201 status and correct response fields (`id`, `name`, `text`, `post_id`, `created_at`)
3. Tests confirm edit within 15 minutes returns `edited: true` and edit after 15 minutes returns 403
4. A test confirms soft-delete removes text from the API response while replies are still returned in the thread
5. A test confirms that `<script>` tags and HTML injected into comment text are neutralized in both stored and returned values

---

## Rate Limiter Constraint

The rate limiter (`src/rateLimiter.js`) uses an in-memory `Map` scoped to the module. Across 5 tests in one process, `POST` requests accumulate: tests 1–5 each create at least one comment from the same loopback IP, totalling ≥ 6 creates → the 6th hits the 429 limit and the test fails.

**Fix:** Export `resetRateLimit()` from `rateLimiter.js` so `beforeEach` can clear the counter between tests. No behavior change to production code — the function is only useful in tests.

---

## Test Database Strategy

Set `process.env.DB_PATH = ':memory:'` at the very top of `comments.test.js` (before any `require` calls). Because each test file runs in its own process, this env var is set before `db.js` is loaded, so `better-sqlite3` opens an in-memory database for the test session. Between tests, `beforeEach` deletes all rows to reset state.

---

## Tasks

### Wave 1 — Export test hook from rate limiter

#### Task 1.1 — Add `resetRateLimit` to `src/rateLimiter.js`
**Requirements:** (prerequisite for test isolation)
**Files:**
- `src/rateLimiter.js` *(modified)* — add `resetRateLimit`, update exports

**Full updated `src/rateLimiter.js`:**

```js
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 5;
const store = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const timestamps = (store.get(ip) || []).filter(t => now - t < WINDOW_MS);
  if (timestamps.length >= MAX_REQUESTS) return false;
  timestamps.push(now);
  store.set(ip, timestamps);
  return true;
}

function resetRateLimit() {
  store.clear();
}

module.exports = { checkRateLimit, resetRateLimit };
```

**Commit:** `feat: export resetRateLimit for test isolation`

---

### Wave 2 — Comments test file

#### Task 2.1 — Create `test/comments.test.js`
**Requirements:** TEST-01, TEST-02, TEST-03, TEST-04, TEST-05
**Files:**
- `test/comments.test.js` *(new)*

**Full file:**

```js
process.env.DB_PATH = ':memory:';

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { server } = require('../src/server');
const { db } = require('../src/db');
const { resetRateLimit } = require('../src/rateLimiter');

function makeRequest(method, path, port, body) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port,
      path,
      method,
      agent: false,
      headers: { 'Content-Type': 'application/json' },
    };
    if (bodyStr) options.headers['Content-Length'] = Buffer.byteLength(bodyStr);
    const req = http.request(options, resolve);
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

function readBody(res) {
  return new Promise((resolve, reject) => {
    let data = '';
    res.on('data', chunk => { data += chunk; });
    res.on('end', () => {
      try { resolve(JSON.parse(data)); }
      catch (e) { reject(e); }
    });
    res.on('error', reject);
  });
}

let port;

beforeEach(() => {
  db.exec('DELETE FROM comments');
  resetRateLimit();
  server.listen(0);
  port = server.address().port;
});

afterEach(() => new Promise(resolve => server.close(resolve)));

test('POST /posts/:id/comments returns 201 with required fields', async () => {
  const res = await makeRequest('POST', '/posts/1/comments', port, {
    name: 'Alice',
    text: 'Hello world',
    post_id: '1',
  });
  assert.strictEqual(res.statusCode, 201);
  const body = await readBody(res);
  assert.ok(body.id);
  assert.strictEqual(body.name, 'Alice');
  assert.strictEqual(body.text, 'Hello world');
  assert.strictEqual(body.post_id, '1');
  assert.ok(body.created_at);
  assert.strictEqual(body.edited, false);
});

test('PUT /comments/:id within 15 minutes updates text and returns edited: true', async () => {
  const createRes = await makeRequest('POST', '/posts/1/comments', port, {
    name: 'Alice',
    text: 'Original',
    post_id: '1',
  });
  const created = await readBody(createRes);

  const editRes = await makeRequest('PUT', `/comments/${created.id}`, port, {
    text: 'Corrected',
  });
  assert.strictEqual(editRes.statusCode, 200);
  const edited = await readBody(editRes);
  assert.strictEqual(edited.text, 'Corrected');
  assert.strictEqual(edited.edited, true);
});

test('PUT /comments/:id after 15 minutes returns 403 with "edit window expired"', async () => {
  const createRes = await makeRequest('POST', '/posts/1/comments', port, {
    name: 'Alice',
    text: 'Original',
    post_id: '1',
  });
  const created = await readBody(createRes);

  db.prepare(
    "UPDATE comments SET created_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-16 minutes') WHERE id = ?"
  ).run(created.id);

  const editRes = await makeRequest('PUT', `/comments/${created.id}`, port, {
    text: 'Too late',
  });
  assert.strictEqual(editRes.statusCode, 403);
  const body = await readBody(editRes);
  assert.strictEqual(body.error, 'edit window expired');
});

test('DELETE /comments/:id soft-deletes: text hidden in GET, replies remain visible', async () => {
  const parentRes = await makeRequest('POST', '/posts/1/comments', port, {
    name: 'Parent',
    text: 'Parent comment',
    post_id: '1',
  });
  const parent = await readBody(parentRes);

  const replyRes = await makeRequest('POST', '/posts/1/comments', port, {
    name: 'Child',
    text: 'Reply text',
    post_id: '1',
    parent_id: parent.id,
  });
  const reply = await readBody(replyRes);

  const delRes = await makeRequest('DELETE', `/comments/${parent.id}`, port);
  assert.strictEqual(delRes.statusCode, 200);
  await readBody(delRes);

  const getRes = await makeRequest('GET', '/posts/1/comments', port);
  const comments = await readBody(getRes);
  assert.strictEqual(comments.length, 1);
  assert.strictEqual(comments[0].text, '[comentário removido]');
  assert.strictEqual(comments[0].name, null);
  assert.strictEqual(comments[0].replies.length, 1);
  assert.strictEqual(comments[0].replies[0].id, reply.id);
  assert.strictEqual(comments[0].replies[0].text, 'Reply text');
});

test('<script> and HTML tags in comment text are stripped before storage and return', async () => {
  const res = await makeRequest('POST', '/posts/1/comments', port, {
    name: '<b>Bob</b>',
    text: '<script>alert(1)</script>Hello',
    post_id: '1',
  });
  assert.strictEqual(res.statusCode, 201);
  const body = await readBody(res);
  assert.strictEqual(body.name, 'Bob');
  assert.strictEqual(body.text, 'alert(1)Hello');

  const getRes = await makeRequest('GET', '/posts/1/comments', port);
  const comments = await readBody(getRes);
  assert.strictEqual(comments[0].text, 'alert(1)Hello');
});
```

**Commit:** `test: add comments integration tests (TEST-01 through TEST-05)`

---

## File Summary

| File | Change | Purpose |
|------|--------|---------|
| `src/rateLimiter.js` | Modified | Export `resetRateLimit()` for test isolation |
| `test/comments.test.js` | New | 5 integration tests covering all Phase 3 requirements |

---

## Execution Order

```
Wave 1: Task 1.1 (rateLimiter.js) — must precede test file
Wave 2: Task 2.1 (comments.test.js) — imports resetRateLimit from Wave 1
```

---

## Post-Execution Verification

```bash
npm test
```

Expected output:
```
▶ posts.test.js
  ✔ GET /posts/1 retorna o post existente
  ✔ GET /posts/999 retorna 404

▶ comments.test.js
  ✔ POST /posts/:id/comments returns 201 with required fields
  ✔ PUT /comments/:id within 15 minutes updates text and returns edited: true
  ✔ PUT /comments/:id after 15 minutes returns 403 with "edit window expired"
  ✔ DELETE /comments/:id soft-deletes: text hidden in GET, replies remain visible
  ✔ <script> and HTML tags in comment text are stripped before storage and return

tests 7  |  pass 7  |  fail 0
```
