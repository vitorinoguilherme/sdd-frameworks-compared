# Data Model: Blog Comment System

**Date**: 2026-07-02
**Feature**: `specs/001-blog-comments/`

---

## Entities

### Comment

The central entity. Stored in a module-level array in `src/comments.js`.

| Field | Type | Nullable | Default | Notes |
|-------|------|----------|---------|-------|
| `id` | string | No | auto-increment string | e.g., `"1"`, `"2"` — sequential |
| `postId` | string | No | (set at creation) | Must reference an existing Post |
| `parentId` | string \| null | Yes | `null` | If set, references a top-level Comment on the same post |
| `authorName` | string | No | (set at creation) | HTML-stripped; non-empty |
| `text` | string \| null | Yes | (set at creation) | HTML-stripped; max 2000 chars; set to `null` on soft-delete |
| `isEdited` | boolean | No | `false` | Set to `true` after first successful edit |
| `createdAt` | number | No | `Date.now()` | Unix ms timestamp; never mutated |
| `editedAt` | number \| null | Yes | `null` | Set to `Date.now()` on edit |
| `deletedAt` | number \| null | Yes | `null` | Set to `Date.now()` on soft-delete |

### Post (existing — unchanged)

| Field | Type | Notes |
|-------|------|-------|
| `id` | string | e.g., `"1"`, `"2"` |
| `slug` | string | URL-friendly name |
| `title` | string | Display title |
| `contentHtml` | string | Post body as HTML |

No fields are added to Post. The comment→post association lives on `Comment.postId`.

---

## Validation Rules

Applied at the API boundary (route handler) before any storage write:

| Field | Rule |
|-------|------|
| `authorName` | Required; non-empty after trim and HTML-strip; max 100 chars (reasonable display limit) |
| `text` (on create/edit) | Required; non-empty after trim and HTML-strip; max 2000 chars |
| `postId` | Must match an existing post ID |
| `parentId` | If provided: must reference a Comment where `parentId === null` (top-level only) and `postId` matches the target post; soft-deleted parents are allowed (tombstone exists) |
| Rate limit | Max 5 `POST /posts/:id/comments` per `req.socket.remoteAddress` per 60 000 ms |

---

## State Transitions

```
             [create]
               │
               ▼
         ┌──────────┐
         │  ACTIVE  │──[edit, within 15 min]──► ACTIVE (isEdited=true)
         └──────────┘
               │
          [delete]
               │
               ▼
         ┌──────────┐
         │ DELETED  │  (text=null, deletedAt set; authorName retained)
         └──────────┘
               │
          [no further transitions; edit/delete rejected with 404/410]
```

**Edit window**: `Date.now() - comment.createdAt ≤ 15 * 60 * 1000` (server-side).
Edits on deleted comments are rejected regardless of timing.

---

## Invariants

1. `createdAt` is set once at creation and never modified.
2. A Comment with `deletedAt !== null` MUST always appear in `GET /posts/:id/comments`
   with `text: null` (tombstone visible, thread continuity preserved).
3. A Comment with `parentId !== null` MUST point to a Comment with `parentId === null`
   on the same post — depth is capped at 1.
4. `authorName` is never set to `null`, even after soft-delete.
5. `id` values are stable strings; once assigned, an ID is never reused.

---

## In-Memory Storage Shape

```js
// src/comments.js (module state)
let nextId = 1
const comments = []
```

All CRUD operations are pure functions over this array exported from the module.
No persistence across server restarts (expected for fixture).
