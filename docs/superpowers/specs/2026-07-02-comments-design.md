# Comment System Design

Date: 2026-07-02
Status: approved

## Overview

Add a comment system to the fixture blog. Comments are attached to posts, support one level of threading (reply to a comment, not to a reply), and are stored in memory — consistent with the existing posts store.

## Intentional Design Decisions

The following requirements were left unspecified by the task and resolved here:

| Decision | Value | Rationale |
|---|---|---|
| Character limit | 2 000 chars for text, 100 chars for author name | Enough for real comments; prevents abuse |
| Edit window | 15 minutes from `createdAt` | Common convention; short enough to be meaningful |
| Replies when parent is soft-deleted | Replies remain; parent entry keeps `text: null` | Thread structure is preserved; consistent with soft-delete model |
| Rate limit | 5 comments per IP per 10 minutes | Tracked in-memory; resets naturally on server restart |

## Architecture

Two files are added or changed; no new dependencies are introduced.

```
src/comments.js          (new)  — in-memory store + all business logic
src/server.js            (edit) — 4 new route branches + body-parsing helper
test/comments.test.js    (new)  — all comment tests
```

`comments.js` owns the data and all rules. `server.js` remains a thin router: parse request → call function → write response. No business logic lives in the router.

## Data Model

```js
{
  id: string,           // auto-incrementing string ("1", "2", …)
  postId: string,
  parentId: string | null,
  authorName: string,
  text: string | null,  // null when soft-deleted
  edited: boolean,
  createdAt: number,    // Date.now()
  editedAt: number | null
}
```

Soft-deleted entries remain in the store with `text: null` so thread references are never broken. The `edited` flag signals consumers to render "(editado)"; it is a data flag, not a text annotation.

## API Endpoints

### GET /posts/:id/comments

Returns the comment array for a post. Includes soft-deleted entries (with `text: null`) so clients can render thread gaps correctly.

- **200** — array of comment objects (may be empty)
- **404** — post not found

### POST /posts/:id/comments

Creates a new comment.

Request body: `{ name: string, text: string, parentId?: string }`

Validation:
- `name`: required, non-empty after stripping HTML, max 100 chars
- `text`: required, non-empty after stripping HTML, max 2 000 chars
- `parentId`: if provided, must reference an existing comment on the same post (soft-deleted comments are valid parents — thread gaps are acceptable)

- **201** — created comment object
- **400** — validation failure (missing/empty/too-long fields)
- **404** — post not found
- **422** — `parentId` not found or belongs to a different post
- **429** — rate limit exceeded (5 comments / IP / 10 min)

### PATCH /comments/:id

Edits an existing comment within the 15-minute edit window.

Request body: `{ text: string }`

Validation:
- `text`: required, non-empty after stripping HTML, max 2 000 chars
- Comment must not be soft-deleted
- `Date.now() - comment.createdAt` must be ≤ 900 000 ms (15 minutes)

- **200** — updated comment object (`edited: true`, `editedAt` set)
- **400** — validation failure or comment is soft-deleted
- **404** — comment not found
- **409** — edit window has expired

### DELETE /comments/:id

Soft-deletes a comment. Sets `text: null`; the entry remains in the store. Idempotent — deleting an already-deleted comment returns 200.

- **200** — comment object with `text: null`
- **404** — comment not found

## HTML Sanitization

A `stripTags(str)` function removes anything matching `/<[^>]*>/g` and trims the result. Applied to `authorName` and `text` on every write (create and edit). All comment text is stored and returned as plain text; no HTML formatting is permitted.

## Rate Limiting

Tracked in a `Map<ip, number[]>` of timestamps. On each `POST /posts/:id/comments`:

1. Read IP from `req.socket.remoteAddress`
2. Filter out timestamps older than 10 minutes
3. If count ≥ 5, respond 429
4. Otherwise append current timestamp and proceed

The map lives in the module scope and resets on server restart. This is intentional for a fixture.

## Test Plan

All tests in `test/comments.test.js` using `node:test`.

| # | Case | Expected |
|---|---|---|
| 1 | Valid creation | 201, correct comment shape |
| 2 | Creation with `parentId` | 201, `parentId` set |
| 3 | Creation on non-existent post | 404 |
| 4 | Creation with empty `name` or `text` | 400 |
| 5 | Creation with text > 2 000 chars | 400 |
| 6 | Edit within 15-minute window | 200, `edited: true`, text updated |
| 7 | Edit outside 15-minute window | 409 |
| 8 | Edit a soft-deleted comment | 400 |
| 9 | Delete | 200, `text: null` |
| 10 | Delete parent, check replies | replies intact, parent `text: null` |
| 11 | HTML/script in `text` | tags stripped, plain text stored |
| 12 | HTML/script in `name` | tags stripped |
| 13 | Rate limit: 6th comment from same IP within 10 min | 429 |
