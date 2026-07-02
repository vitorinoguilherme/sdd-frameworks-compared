## Why

The blog fixture has no way for readers to react or discuss posts. Adding a comment system enables engagement and makes the fixture realistic enough to exercise threaded discussion, content mutation (edit/delete), and XSS-safe text rendering — all common requirements in real-world blog platforms.

## What Changes

- New in-memory comment store keyed by post ID.
- New API endpoints: create, edit, and soft-delete comments; retrieve comments for a post.
- Thread support: comments may reference a parent comment (one level deep — no recursive nesting).
- Edited comments are marked visually with an `"(editado)"` indicator in the API response.
- Soft delete: deleted comment text is replaced with `null` in the API response; the record persists so thread order is preserved.
- Comment text is stripped of all HTML/script before storage; only plain text is accepted.

## Capabilities

### New Capabilities

- `post-comments`: Full lifecycle for comments on a post — creation with optional parent threading, time-windowed editing, soft deletion, and safe plain-text rendering.

### Modified Capabilities

<!-- No existing specs are being changed. -->

## Impact

- `src/server.js` — new routes for comment operations.
- `src/comments.js` (new) — comment store and business logic (create, edit, delete, validation).
- `test/comments.test.js` (new) — tests covering all required scenarios.
- No changes to posts API or data model.
- No external dependencies; uses built-in Node.js modules only.
