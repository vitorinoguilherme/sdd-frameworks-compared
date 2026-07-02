## 1. Comment store and business logic

- [x] 1.1 Create `src/comments.js` with an in-memory Map store and a `nextId()` helper using timestamp + random suffix
- [x] 1.2 Implement `stripHtml(text)` — strips all `<...>` tags from a string before storage
- [x] 1.3 Implement `createComment({ postId, author, text, parentId })` — validates required fields, character limit (2 000), post existence, parent comment existence and depth, rate limit per IP; returns the new comment or throws a typed error
- [x] 1.4 Implement `getComments(postId)` — returns flat array of comments for a post sorted by `createdAt` ascending; rejects unknown postId
- [x] 1.5 Implement `editComment(commentId, newText)` — validates comment exists, is not deleted, and was created within 15 minutes; strips HTML from new text; updates `text`, `edited: true`, and `updatedAt`; rejects on character limit
- [x] 1.6 Implement `deleteComment(commentId)` — soft-deletes by setting `text: null` and `deleted: true`; idempotent on already-deleted comments; rejects unknown commentId
- [x] 1.7 Implement IP rate-limit tracker (`Map<ip, {count, windowStart}>`) with 60-minute rolling window; export a `checkRateLimit(ip)` function that increments and returns `{allowed: boolean}`

## 2. HTTP routes

- [x] 2.1 Add `GET /posts/:postId/comments` route to `src/server.js` — calls `getComments`, returns 200 JSON array or 404
- [x] 2.2 Add `POST /posts/:postId/comments` route — parses JSON body, extracts client IP, calls `createComment`, returns 201 or appropriate error status (400, 404, 429)
- [x] 2.3 Add `PUT /comments/:commentId` route — parses JSON body, calls `editComment`, returns 200 or appropriate error status (400, 403, 404)
- [x] 2.4 Add `DELETE /comments/:commentId` route — calls `deleteComment`, returns 200 or 404
- [x] 2.5 Add a shared JSON body parser helper to `src/server.js` (reads request stream, parses JSON, rejects on parse error with 400)

## 3. Tests

- [x] 3.1 Create `test/comments.test.js` with Node.js built-in `node:test` runner (consistent with existing `test/posts.test.js`)
- [x] 3.2 Test: valid top-level comment creation returns 201 with correct fields
- [x] 3.3 Test: valid reply creation (parentId) returns 201 with parentId set
- [x] 3.4 Test: creation fails 400 on missing author or text
- [x] 3.5 Test: creation fails 400 on text exceeding 2 000 characters
- [x] 3.6 Test: creation fails 400 when parentId refers to a reply (depth > 1)
- [x] 3.7 Test: creation fails 404 on unknown postId
- [x] 3.8 Test: creation fails 429 after 10 comments from same IP within the window
- [x] 3.9 Test: edit within 15 minutes returns 200, sets `edited: true`, updates text
- [x] 3.10 Test: edit outside 15-minute window returns 403
- [x] 3.11 Test: edit of deleted comment returns 403
- [x] 3.12 Test: soft-delete returns 200, sets `text: null`, `deleted: true`
- [x] 3.13 Test: GET after soft-delete still includes deleted comment; replies remain intact
- [x] 3.14 Test: HTML tags are stripped from comment text on creation (`<b>bold</b>` → `bold`)
- [x] 3.15 Test: script tag is stripped from comment text on creation (`<script>alert(1)</script>` → `alert(1)`)
- [x] 3.16 Test: HTML tags are stripped from comment text on edit
