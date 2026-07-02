---
phase: "02"
plan: "PLAN"
subsystem: comments
tags: [edit, soft-delete, comments, http-routes]
dependency_graph:
  requires: ["01-create-read-comments"]
  provides: ["PUT /comments/:id", "DELETE /comments/:id"]
  affects: ["src/comments.js", "src/server.js"]
tech_stack:
  added: []
  patterns: ["soft-delete via deleted_at", "15-minute edit window", "shapeComment helper"]
key_files:
  created: []
  modified:
    - src/comments.js
    - src/server.js
decisions:
  - "shapeComment helper extracted to deduplicate row-to-object mapping in createComment and editComment"
  - "editComment returns 404 for already-deleted comments to present consistent invisibility"
  - "deleteComment uses SQLite strftime for UTC timestamp consistency"
metrics:
  duration: "75s"
  completed: "2026-07-01"
  tasks: 2
  files: 2
status: complete
---

# Phase 2 Plan PLAN: Edit & Soft-Delete Summary

**One-liner:** Soft-delete and 15-minute-window text editing for comments via PUT and DELETE HTTP routes backed by two new data functions.

---

## Tasks Completed

| Task | Description | Commit |
|------|-------------|--------|
| 1.1 | Add `editComment`, `deleteComment`, `shapeComment` to `src/comments.js` | d42ec9b |
| 2.1 | Add PUT `/comments/:id` and DELETE `/comments/:id` routes to `src/server.js` | 122e06e |

---

## What Was Built

### src/comments.js

- **`shapeComment(row)`** — shared helper that maps a DB row to the public comment object shape (id, post_id, parent_id, name, text, created_at, edited). Used by `createComment` and `editComment`.
- **`editComment(id, newText)`** — fetches the comment, returns 404 if missing or already soft-deleted, returns 403 if the 15-minute window (EDIT_WINDOW_MS) has expired, validates and sanitizes `newText`, updates `text` and sets `edited = 1`, returns the updated comment via `shapeComment`.
- **`deleteComment(id)`** — fetches the comment, returns 404 if missing or already soft-deleted, sets `deleted_at` to the current UTC timestamp via `strftime('%Y-%m-%dT%H:%M:%SZ', 'now')`, returns `{ deleted: true }`.
- `createComment` refactored to use `shapeComment` (no behavior change, same return shape).
- Exports updated: `{ createComment, getComments, editComment, deleteComment }`.

### src/server.js

- Require updated to import `editComment` and `deleteComment`.
- **`PUT /comments/:id`** — parses request body, calls `editComment`, returns 200 with updated comment or structured error (400/403/404).
- **`DELETE /comments/:id`** — calls `deleteComment` (no body needed), returns 200 with `{ deleted: true }` or structured error (404).
- Both routes share the `/^\/comments\/(\d+)$/` regex and parse the id with `parseInt`.

---

## Verification

**npm test output:**

```
✔ GET /posts/1 retorna o post existente (22.535358ms)
✔ GET /posts/999 retorna 404 (4.391884ms)
ℹ tests 2
ℹ pass 2
ℹ fail 0
```

All 2 pre-existing tests pass. No regressions.

---

## Deviations from Plan

None — plan executed exactly as written. The `shapeComment` refactor of `createComment` was already specified in the plan's full file listing and was applied as described.

---

## Known Stubs

None. Both functions write real data to the SQLite DB. The `getComments` render of `"[comentário removido]"` for soft-deleted parents was already implemented in Phase 1 and confirmed working.

---

## Threat Surface Scan

No new network endpoints beyond what the plan specified (PUT and DELETE on `/comments/:id`). Both pass through the existing `parseBody` utility and `sanitizeText` on user-supplied text. No auth paths, file access patterns, or schema changes introduced. Threat model from PLAN.md fully applied:

- XSS in edited text: `sanitizeText` applied before DB write.
- Oversized edit payload: 1000-char limit enforced.
- Edit after window via clock skew: server-side `created_at` comparison.
- Delete already-deleted comment: returns 404 (idempotent).
- Edit soft-deleted comment: returns 404 (treated as not found).

---

## Self-Check: PASSED

- `src/comments.js` exists and exports `editComment`, `deleteComment`
- `src/server.js` contains PUT and DELETE routes
- Commit d42ec9b exists (Wave 1)
- Commit 122e06e exists (Wave 2)
- `npm test`: 2/2 pass
