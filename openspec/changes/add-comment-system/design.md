## Context

The blog fixture is a minimal Node.js HTTP server (`src/server.js`) with an in-memory post store (`src/posts.js`). There are no external dependencies, no database, and no authentication layer. Posts expose `id`, `slug`, `title`, and `contentHtml`. The task requires adding a comment system while staying within the same constraints (no new packages, plain Node.js HTTP module).

## Goals / Non-Goals

**Goals:**
- Add comment CRUD (create, edit, soft-delete) attached to posts.
- Support one level of threading (a reply references a parent comment).
- Protect against HTML/script injection in comment text.
- Rate-limit comment creation per client IP.
- Expose comments through a RESTful JSON API consistent with existing posts endpoints.

**Non-Goals:**
- Persistent storage (data lives in-memory; resets on restart).
- User authentication or session management.
- Deep nested threading (beyond 1 level).
- Notification emails, moderation queue, likes, or mentions.

## Decisions

### Storage — flat in-memory Map

Comments are stored in a single `Map<id, Comment>` in `src/comments.js`, mirroring how `src/posts.js` holds posts as an array. Lookup by ID is O(1); retrieving comments for a post is O(n) via filter — acceptable at fixture scale.

*Alternatives considered*: Map keyed by postId containing arrays — rejected because cross-lookup by commentId (needed for edit/delete) would require iterating all posts.

### API shape

```
GET    /posts/:postId/comments        → flat comment list for the post
POST   /posts/:postId/comments        → create comment {author, text, parentId?}
PUT    /comments/:commentId           → edit comment {text} (within window)
DELETE /comments/:commentId           → soft-delete comment
```

Consistent with REST conventions and the existing `GET /posts/:id` pattern.

### Unspecified decisions resolved

| Decision | Chosen value | Rationale |
|---|---|---|
| Character limit | **2 000 chars** | Sufficient for substantive discussion; prevents abuse; well within common forum conventions. |
| Edit window | **15 minutes** | Gives users time to fix typos without enabling indefinite retroactive rewriting; aligns with common forum defaults. |
| Replies when parent deleted | **Replies remain visible; parent shows `text: null, deleted: true`** | Thread order is preserved; readers see context for replies without losing existing discussion. |
| Rate limit | **10 comments per IP per 60-minute rolling window** | Throttles spam without blocking legitimate bursts; window resets per-IP. |

### XSS protection — strip HTML tags at write time

Comment `text` is passed through a tag-stripping regex before storage. No HTML is accepted, saved, or returned — the field is always plain text. This is simpler and safer than an allowlist sanitiser given that the spec explicitly requires no HTML to render.

*Alternatives considered*: encode on read (e.g., `&lt;`) — rejected because it complicates consumers that want raw text for their own rendering layer.

### Comment ID generation

IDs are generated as `Date.now().toString(36) + Math.random().toString(36).slice(2)` — collision-resistant enough for a fixture; no dependency on `uuid`.

### "Edited" indicator

The comment object carries an `edited: boolean` field. The API response always includes it. Consumer UIs are responsible for rendering `(editado)` when `edited === true`. This keeps the server response unambiguous without embedding presentation strings.

## Risks / Trade-offs

- **In-memory only** → All comments lost on server restart. Acceptable for a fixture; clearly documented in README.
- **Tag-stripping regex** → Sophisticated encodings (e.g., `&#60;script&#62;`) would slip through a naive regex. Mitigation: the strip regex targets `<...>` sequences after decoding the input; comprehensive test cases document the boundary.
- **No real authentication** → Rate limit is IP-based only; a single IP behind a proxy covers multiple users. Acceptable given no-auth scope.
- **Clock-based edit window** → Server clock is the only truth; clients cannot argue. Consistent and simple.
