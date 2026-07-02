# Phase 2 Plan: Edit & Soft-Delete

**Phase:** 2 — Edit & Soft-Delete
**Goal:** Users can correct recent comments and remove their content without destroying thread structure
**Mode:** mvp
**Status:** Ready to execute
**Requirements:** COMMENT-04, COMMENT-05, COMMENT-06, COMMENT-07
**Depends on:** Phase 1 complete

---

## Context from Phase 1

The DB schema already has everything Phase 2 needs:
- `edited INTEGER NOT NULL DEFAULT 0` — toggled on edit
- `deleted_at TEXT` — set on soft-delete, NULL while active
- `getComments` already renders deleted parents as `"[comentário removido]"` and hides `name`

Phase 2 adds only the write operations: two data functions and two routes.

---

## UAT (Acceptance Criteria)

1. `PUT /comments/:id` sent within 15 minutes of creation updates the text and returns the comment with `"edited": true`
2. `PUT /comments/:id` sent after the 15-minute window returns 403 with message `"edit window expired"`
3. `DELETE /comments/:id` causes the comment text to disappear from `GET /posts/:id/comments` responses while the database record is preserved
4. After a parent comment is soft-deleted, `GET /posts/:id/comments` shows `"[comentário removido]"` for that parent while all its replies remain fully visible and functional

---

## Threat Model

| Vector | Risk | Mitigation |
|--------|------|------------|
| Edit after window via clock skew | Low | Server-side `created_at` comparison, no client input trusted |
| XSS in edited text | Medium | Run `sanitizeText` on new text before update |
| Oversized edit payload | Low | Re-enforce 1000-char limit on edit |
| Delete already-deleted comment | Low | Return 404 — idempotent from user perspective |
| Edit soft-deleted comment | Low | Return 404 — deleted comments are invisible |

---

## Tasks

### Wave 1 — Data Functions

#### Task 1.1 — Add `editComment` and `deleteComment` to `src/comments.js`
**Requirements:** COMMENT-04, COMMENT-05, COMMENT-06, COMMENT-07
**Files:**
- `src/comments.js` *(modified)* — add two functions, update module.exports

**`editComment` logic:**
1. Fetch comment by `id` — 404 if not found or already deleted
2. Compare `Date.now()` vs `new Date(row.created_at).getTime() + 15 * 60 * 1000`
3. If window expired → return `{ error: 'edit window expired', status: 403 }`
4. Validate `newText` present — 400 if missing
5. Sanitize and check 1000-char limit — 400 if exceeded
6. `UPDATE comments SET text = ?, edited = 1 WHERE id = ?`
7. Fetch and return updated row in comment shape

**`deleteComment` logic:**
1. Fetch comment by `id` — 404 if not found or already deleted
2. `UPDATE comments SET deleted_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?`
3. Return `{ deleted: true }`

**Full updated `src/comments.js`:**

```js
const { db } = require('./db');
const { sanitizeText } = require('./sanitize');

const MAX_TEXT_LENGTH = 1000;
const EDIT_WINDOW_MS = 15 * 60 * 1000;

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
  return shapeComment(row);
}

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

function shapeComment(row) {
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

function editComment(id, newText) {
  const comment = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
  if (!comment || comment.deleted_at) {
    return { error: 'comment not found', status: 404 };
  }
  const age = Date.now() - new Date(comment.created_at).getTime();
  if (age > EDIT_WINDOW_MS) {
    return { error: 'edit window expired', status: 403 };
  }
  if (!newText) {
    return { error: 'text is required', status: 400 };
  }
  const cleanText = sanitizeText(newText);
  if (cleanText.length > MAX_TEXT_LENGTH) {
    return { error: `text must be ${MAX_TEXT_LENGTH} characters or fewer`, status: 400 };
  }
  db.prepare('UPDATE comments SET text = ?, edited = 1 WHERE id = ?').run(cleanText, id);
  const updated = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
  return shapeComment(updated);
}

function deleteComment(id) {
  const comment = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
  if (!comment || comment.deleted_at) {
    return { error: 'comment not found', status: 404 };
  }
  db.prepare(
    "UPDATE comments SET deleted_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?"
  ).run(id);
  return { deleted: true };
}

module.exports = { createComment, getComments, editComment, deleteComment };
```

**Note:** `createComment` is refactored to use the shared `shapeComment` helper — same return shape, no behavior change.

**Commit:** `feat: add editComment and deleteComment to comments module`

---

### Wave 2 — Routes

#### Task 2.1 — Add `PUT /comments/:id` and `DELETE /comments/:id` to `src/server.js`
**Requirements:** COMMENT-04, COMMENT-05, COMMENT-06, COMMENT-07
**Files:**
- `src/server.js` *(modified)* — update require, add 2 routes

**Changes to `src/server.js`:**

1. Update the comments require line (line 4):
```js
const { createComment, getComments, editComment, deleteComment } = require("./comments");
```

2. Add the following route block before the final `notFound(res)` call:
```js
  const commentMatch = req.url.match(/^\/comments\/(\d+)$/);
  if (req.method === "PUT" && commentMatch) {
    const id = parseInt(commentMatch[1], 10);
    parseBody(req).then(body => {
      const result = editComment(id, body.text);
      if (result.error) {
        res.writeHead(result.status, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: result.error }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(result));
    }).catch(() => {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "invalid request body" }));
    });
    return;
  }
  if (req.method === "DELETE" && commentMatch) {
    const id = parseInt(commentMatch[1], 10);
    const result = deleteComment(id);
    if (result.error) {
      res.writeHead(result.status, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: result.error }));
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(result));
    return;
  }
```

**Commit:** `feat: add PUT /comments/:id and DELETE /comments/:id routes`

---

## File Summary

| File | Change | Purpose |
|------|--------|---------|
| `src/comments.js` | Modified | Add `editComment`, `deleteComment`, `shapeComment` helper |
| `src/server.js` | Modified | Add PUT and DELETE routes for `/comments/:id` |

No new files. No schema changes (schema was forward-compatible from Phase 1).

---

## Execution Order

```
Wave 1: Task 1.1 (comments.js)
Wave 2: Task 2.1 (server.js) — depends on Wave 1
```

---

## Post-Execution Manual Verification

After `node src/server.js` (with fresh `comments.db` or existing data):

```bash
# Create a comment first
curl -s -X POST http://localhost:3000/posts/1/comments \
  -H 'Content-Type: application/json' \
  -d '{"name":"Alice","text":"Original text","post_id":"1"}' | jq .
# Note the returned id (e.g., 1)

# UAT 1 — edit within window
curl -s -X PUT http://localhost:3000/comments/1 \
  -H 'Content-Type: application/json' \
  -d '{"text":"Corrected text"}' | jq .
# Expected: 200, {"id":1,...,"text":"Corrected text","edited":true}

# UAT 2 — edit after 15 min (requires waiting or mocking time — verify via test in Phase 3)
# Manual shortcut: create a comment, update created_at directly in SQLite, then try PUT
# sqlite3 comments.db "UPDATE comments SET created_at = datetime('now','-16 minutes') WHERE id = 1"
# curl -X PUT ... → 403 {"error":"edit window expired"}

# UAT 3 — soft-delete removes text from GET
curl -s -X DELETE http://localhost:3000/comments/1
# Expected: 200 {"deleted":true}
curl -s http://localhost:3000/posts/1/comments | jq .
# Expected: comment with text="[comentário removido]", name=null

# UAT 4 — parent deleted, replies still visible
curl -s -X POST http://localhost:3000/posts/1/comments \
  -H 'Content-Type: application/json' \
  -d '{"name":"Parent","text":"Parent comment","post_id":"1"}' | jq .id
# Note parent id (e.g., 2)
curl -s -X POST http://localhost:3000/posts/1/comments \
  -H 'Content-Type: application/json' \
  -d '{"name":"Child","text":"Reply text","post_id":"1","parent_id":2}' | jq .
curl -s -X DELETE http://localhost:3000/comments/2
curl -s http://localhost:3000/posts/1/comments | jq .
# Expected: parent shows "[comentário removido]", child reply still fully visible in .replies[]

# Regression check
npm test
# Expected: existing 2 tests still pass
```
