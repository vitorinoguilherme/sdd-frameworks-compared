# Phase 1 Plan: Create & Read Comments

**Phase:** 1 — Create & Read Comments
**Goal:** Users can post comments on blog posts and retrieve the full comment thread; all data persists across server restarts
**Mode:** mvp
**Status:** Ready to execute
**Requirements:** STORAGE-01, COMMENT-01, COMMENT-02, COMMENT-03, SECURITY-01, LIMIT-01, LIMIT-02, RATE-01

---

## UAT (Acceptance Criteria)

1. `POST /posts/:id/comments` with valid `name`, `text`, and `post_id` returns 201 with the created comment object
2. `GET /posts/:id/comments` returns all non-deleted comments for a post, with replies grouped under their parent
3. Comment text containing `<script>` or HTML tags is stored and returned as plain text (tags stripped or escaped)
4. A request missing any required field (`name`, `text`, or `post_id`) returns 400 with a clear error message
5. A 6th comment request from the same IP within 10 minutes returns 429; restarting the server preserves comment data

---

## Threat Model

| Vector | Risk | Mitigation |
|--------|------|------------|
| XSS via comment text | Medium — comment text echoed in API responses | Strip HTML tags before storage and return (SECURITY-01) |
| Oversized payloads | Low — potential memory abuse | Enforce 1000-char limit, return 400 (LIMIT-01) |
| Comment spam from single IP | Medium | Sliding window rate limiter: 5 per 10 min (RATE-01) |
| Reply-to-reply depth bypass | Low — broken thread structure | Reject parent_id pointing to a reply with 400 (COMMENT-02) |
| Missing required fields | Low — server crash or corrupt DB row | Validate name, text, post_id before insert (LIMIT-02) |

---

## Architecture Decisions

- **One data module**: `src/comments.js` owns all comment DB operations; server routes stay thin
- **DB file path**: `./comments.db` by default, overridable via `DB_PATH` env var
- **Sanitization**: Strip HTML tags with a regex (`/<[^>]*>/g`) — plain text only, no library needed at this scale
- **Rate limiter**: In-memory `Map` of `ip → [timestamp]` — acceptable for fixture; no persistence (RATE-02 is v2)
- **Post existence check**: Not enforced — comments are stored for any string `post_id`; the fixture doesn't require it

---

## Tasks

### Wave 1 — Foundation (parallel)

All three tasks are independent and can execute in parallel.

---

#### Task 1.1 — SQLite persistence layer
**Requirements:** STORAGE-01
**Files:**
- `package.json` — add `"better-sqlite3": "^11.0.0"` to dependencies
- `src/db.js` *(new)* — open database, run schema migration

**Implementation:**

```js
// src/db.js
const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'comments.db');
const db = new Database(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS comments (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id    TEXT    NOT NULL,
    parent_id  INTEGER,
    name       TEXT    NOT NULL,
    text       TEXT    NOT NULL,
    created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    deleted_at TEXT,
    edited     INTEGER NOT NULL DEFAULT 0
  )
`);

module.exports = { db };
```

**Steps:**
1. Run `npm install better-sqlite3` (adds dep to package.json and creates package-lock.json)
2. Create `src/db.js` with the content above

**Commit:** `feat: add SQLite persistence layer via better-sqlite3`

**Verify:** `node -e "const {db}=require('./src/db'); console.log(db.prepare('SELECT name FROM sqlite_master WHERE type=?').all('table'))"` → prints `[ { name: 'comments' } ]`

---

#### Task 1.2 — JSON body parser utility
**Requirements:** (prerequisite for all write endpoints)
**Files:**
- `src/bodyParser.js` *(new)*

**Implementation:**

```js
// src/bodyParser.js
function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      try { resolve(JSON.parse(data || '{}')); }
      catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

module.exports = { parseBody };
```

**Commit:** `feat: add JSON body parser utility`

---

#### Task 1.3 — HTML sanitizer utility
**Requirements:** SECURITY-01
**Files:**
- `src/sanitize.js` *(new)*

**Implementation:**

```js
// src/sanitize.js
function sanitizeText(input) {
  return String(input).replace(/<[^>]*>/g, '');
}

module.exports = { sanitizeText };
```

**Commit:** `feat: add HTML sanitizer for comment text`

---

### Wave 2 — Comment Creation (sequential: 2.1 before 2.2)

Depends on Wave 1 completing first.

---

#### Task 2.1 — Comment data module with createComment
**Requirements:** COMMENT-01, COMMENT-02, LIMIT-01, LIMIT-02, SECURITY-01
**Files:**
- `src/comments.js` *(new)*

**Implementation:**

```js
// src/comments.js
const { db } = require('./db');
const { sanitizeText } = require('./sanitize');

const MAX_TEXT_LENGTH = 1000;

function createComment({ postId, parentId, name, text }) {
  if (!name || !text || !postId) {
    return { error: 'name, text, and post_id are required', status: 400 };
  }
  const cleanText = sanitizeText(text);
  const cleanName = sanitizeText(name);
  if (cleanText.length > MAX_TEXT_LENGTH) {
    return { error: `text must be ${MAX_TEXT_LENGTH} characters or fewer`, status: 400 };
  }
  if (parentId != null) {
    const parent = db.prepare('SELECT id, parent_id FROM comments WHERE id = ?').get(parentId);
    if (!parent) {
      return { error: 'parent comment not found', status: 400 };
    }
    if (parent.parent_id != null) {
      return { error: 'replies to replies are not allowed', status: 400 };
    }
  }
  const stmt = db.prepare(
    'INSERT INTO comments (post_id, parent_id, name, text) VALUES (?, ?, ?, ?)'
  );
  const result = stmt.run(String(postId), parentId ?? null, cleanName, cleanText);
  const row = db.prepare('SELECT * FROM comments WHERE id = ?').get(result.lastInsertRowid);
  return {
    id: row.id,
    post_id: row.post_id,
    parent_id: row.parent_id,
    name: row.name,
    text: row.text,
    created_at: row.created_at,
    edited: row.edited === 1,
  };
}

module.exports = { createComment };
```

**Steps:**
1. Create `src/comments.js` with the content above

**Commit:** `feat: add comments module with createComment`

---

#### Task 2.2 — Rate limiter and POST route
**Requirements:** RATE-01, COMMENT-01
**Files:**
- `src/rateLimiter.js` *(new)* — in-memory sliding window
- `src/server.js` *(modified)* — add `POST /posts/:id/comments` route

**Rate limiter implementation:**

```js
// src/rateLimiter.js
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

module.exports = { checkRateLimit };
```

**Route addition to `src/server.js`:**

Add these requires at the top (after existing requires):
```js
const { parseBody } = require('./bodyParser');
const { createComment } = require('./comments');
const { checkRateLimit } = require('./rateLimiter');
```

Add this route block inside the request handler, before the final `notFound(res)`:
```js
const postMatch = req.url.match(/^\/posts\/([^/]+)\/comments$/);
if (req.method === 'POST' && postMatch) {
  const ip = req.socket.remoteAddress;
  if (!checkRateLimit(ip)) {
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'rate limit exceeded' }));
    return;
  }
  parseBody(req).then(body => {
    const result = createComment({
      postId: postMatch[1],
      parentId: body.parent_id ?? null,
      name: body.name,
      text: body.text,
    });
    if (result.error) {
      res.writeHead(result.status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: result.error }));
      return;
    }
    res.writeHead(201, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(result));
  }).catch(() => {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'invalid request body' }));
  });
  return;
}
```

**Commit:** `feat: add POST /posts/:id/comments with rate limiting`

---

### Wave 3 — Comment Retrieval (sequential: 3.1 before 3.2)

Depends on Task 2.1 (comments.js) completing.

---

#### Task 3.1 — getComments with thread assembly
**Requirements:** COMMENT-03
**Files:**
- `src/comments.js` *(modified)* — add `getComments(postId)` function

**Addition to `src/comments.js`:**

```js
function getComments(postId) {
  const rows = db.prepare(
    'SELECT * FROM comments WHERE post_id = ? ORDER BY created_at ASC'
  ).all(String(postId));

  const toShape = row => ({
    id: row.id,
    post_id: row.post_id,
    parent_id: row.parent_id,
    name: row.deleted_at ? null : row.name,
    text: row.deleted_at ? '[comentário removido]' : row.text,
    created_at: row.created_at,
    edited: row.edited === 1,
    replies: [],
  });

  const byId = {};
  const roots = [];

  for (const row of rows) {
    byId[row.id] = toShape(row);
  }
  for (const row of rows) {
    if (row.parent_id == null) {
      roots.push(byId[row.id]);
    } else if (byId[row.parent_id]) {
      byId[row.parent_id].replies.push(byId[row.id]);
    }
  }
  return roots;
}

module.exports = { createComment, getComments };
```

**Commit:** `feat: add getComments with threaded response assembly`

---

#### Task 3.2 — GET /posts/:id/comments route
**Requirements:** COMMENT-03
**Files:**
- `src/server.js` *(modified)* — add `GET /posts/:id/comments` route

**Add `getComments` to the require at top of server.js:**
```js
const { createComment, getComments } = require('./comments');
```

**Route addition (insert before the existing `POST` route check):**
```js
if (req.method === 'GET' && postMatch) {
  const comments = getComments(postMatch[1]);
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(comments));
  return;
}
```

Note: The `postMatch` regex `/^\/posts\/([^/]+)\/comments$/` is already captured from Task 2.2. Place the `GET` branch before the `POST` branch so both share the same match variable.

**Commit:** `feat: add GET /posts/:id/comments route`

---

## File Summary

| File | Change | Purpose |
|------|--------|---------|
| `package.json` | Modified | Add `better-sqlite3` dependency |
| `src/db.js` | New | SQLite init + schema |
| `src/bodyParser.js` | New | JSON request body reader |
| `src/sanitize.js` | New | HTML tag stripper |
| `src/comments.js` | New | `createComment`, `getComments` |
| `src/rateLimiter.js` | New | Sliding window IP rate limiter |
| `src/server.js` | Modified | 2 new comment routes + requires |

---

## Execution Order

```
Wave 1 (parallel):  Task 1.1 ─┐
                    Task 1.2 ─┤─→ Wave 2
                    Task 1.3 ─┘
Wave 2 (sequential): Task 2.1 → Task 2.2
Wave 3 (sequential): Task 3.1 → Task 3.2
```

Wave 3 can begin as soon as Task 2.1 is complete (they share `src/comments.js`); however Task 3.1 must complete before Task 3.2, and Task 2.2 is independent of Wave 3.

---

## Post-Execution Manual Verification

After `npm install && node src/server.js`:

```bash
# UAT 1 — create comment returns 201
curl -s -w "\n%{http_code}" -X POST http://localhost:3000/posts/1/comments \
  -H 'Content-Type: application/json' \
  -d '{"name":"Alice","text":"Great post!","post_id":"1"}'
# Expected: 201, JSON with id/name/text/post_id/created_at/edited

# UAT 2 — read comments returns threaded array
curl -s http://localhost:3000/posts/1/comments
# Expected: 200, [{…, "replies":[]}]

# UAT 3 — HTML stripped
curl -s -X POST http://localhost:3000/posts/1/comments \
  -H 'Content-Type: application/json' \
  -d '{"name":"<b>Bob</b>","text":"<script>alert(1)</script>","post_id":"1"}'
# Expected: 201, text="alert(1)", name="Bob"

# UAT 4 — missing field returns 400
curl -s -w "\n%{http_code}" -X POST http://localhost:3000/posts/1/comments \
  -H 'Content-Type: application/json' \
  -d '{"name":"Alice"}'
# Expected: 400

# UAT 5 — rate limit (send 6 times, 6th returns 429)
for i in $(seq 1 6); do
  curl -s -w "\n%{http_code}\n" -X POST http://localhost:3000/posts/1/comments \
    -H 'Content-Type: application/json' \
    -d "{\"name\":\"Spam$i\",\"text\":\"msg\",\"post_id\":\"1\"}"
done
# Expected: first 5 → 201, 6th → 429
# Then restart server; GET /posts/1/comments still returns data
```
