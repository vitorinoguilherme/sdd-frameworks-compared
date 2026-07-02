---

description: "Task list for Blog Comment System"
---

# Tasks: Blog Comment System

**Input**: Design documents from `specs/001-blog-comments/`

**Prerequisites**: plan.md ✅ | spec.md ✅ | data-model.md ✅ | contracts/comments-api.md ✅ | research.md ✅

**Tests**: Required — constitution Principle II (TDD NON-NEGOTIABLE) and TASK.md
explicitly request tests. Test tasks MUST precede implementation within each story.

**Organization**: Tasks are grouped by user story to enable independent
implementation and testing of each story.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create zero-business-logic utilities needed by all user stories.

- [x] T001 [P] Create `src/sanitize.js` exporting `stripHtml(str)` that replaces all `<[^>]*>` patterns with empty string; export the function as `module.exports = { stripHtml }`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Scaffold the comments module so all user story tests can import it
before implementation is complete.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [x] T002 Create `src/comments.js` with module-level state (`let nextId = 1`, `const comments = []`, `const rateLimits = {}`), async helper `parseBody(req)` that collects request chunks and returns parsed JSON, and exported stub functions that throw `new Error('not implemented')`: `createComment`, `listComments`, `editComment`, `deleteComment`, `checkRateLimit`

**Checkpoint**: Foundation ready — user story test files can now import from
`src/comments.js` and see failing tests.

---

## Phase 3: User Story 1 — Create a Comment (Priority: P1) 🎯 MVP

**Goal**: A reader can POST a comment (or reply) to a post; the system validates
input, sanitizes HTML, enforces rate limits, and returns the stored comment.
Comments are retrievable via GET /posts/:id/comments.

**Independent Test**: POST to `GET /posts/:id/comments` and `POST /posts/:id/comments`
with a valid body → 201 + comment object with id/postId/authorName/text/createdAt.

### Tests for User Story 1 ⚠️ Write FIRST — verify they FAIL before T004

- [x] T003 [US1] Write all US1 test cases in `test/comments.test.js`: (a) valid top-level creation returns 201 with full comment object; (b) valid reply with parentId returns 201; (c) text containing `<script>alert(1)</script>` is stored/returned with script stripped; (d) authorName containing `<b>Bob</b>` is stripped to `Bob`; (e) comment on non-existent post returns 404; (f) text exceeding 2000 chars returns 422; (g) reply to a reply (depth > 1) returns 422; (h) 6th POST from same IP within 60 s returns 429; (i) GET /posts/:id/comments returns array ordered by createdAt ASC; (j) GET /posts/999/comments returns 404. Confirm all 10 tests FAIL with `npm test` before proceeding.

### Implementation for User Story 1

- [x] T004 [US1] Implement `createComment({postId, parentId, authorName, text})` in `src/comments.js`: validate postId exists (import posts from `src/posts.js`), validate authorName/text non-empty after trim+stripHtml, validate text ≤ 2000 chars, validate parentId (if set: must be top-level comment on same post), call `checkRateLimit(ip)`, assign `id: String(nextId++)`, set all Comment fields per data-model.md, push to `comments` array, return new comment object
- [x] T005 [US1] Implement `checkRateLimit(ip)` in `src/comments.js`: filter `rateLimits[ip]` timestamps older than 60 000 ms, if remaining count ≥ 5 return false (limit exceeded), else push `Date.now()` to `rateLimits[ip]` and return true
- [x] T006 [US1] Implement `listComments(postId)` in `src/comments.js`: validate postId exists (throw 404 error if not), return `comments.filter(c => c.postId === postId).sort((a,b) => a.createdAt - b.createdAt)`
- [x] T007 [US1] Add comment routes to `src/server.js`: handle `GET /posts/:id/comments` (call `listComments`, respond 200 JSON array or 404) and `POST /posts/:id/comments` (call `parseBody`, extract IP from `req.socket.remoteAddress`, call `createComment`, respond 201 or 404/422/429); add route matching before the existing `notFound` fallback

**Checkpoint**: At this point User Story 1 MUST be fully functional.
Run `npm test` — all T003 test cases must go GREEN.

---

## Phase 4: User Story 2 — Edit a Comment (Priority: P2)

**Goal**: A commenter can PATCH a comment's text within 15 minutes of creation;
the response shows the updated text with `isEdited: true`; edits outside the
window are rejected with a non-2xx response.

**Independent Test**: Create a comment (US1 must pass), immediately PATCH it
→ 200 with `isEdited: true`; fake `createdAt` to 16 minutes ago, PATCH again
→ non-2xx with comment unchanged.

### Tests for User Story 2 ⚠️ Write FIRST — verify they FAIL before T009

- [x] T008 [US2] Append US2 test cases to `test/comments.test.js`: (a) PATCH within 15 min returns 200 with updated text and `isEdited: true` and `editedAt` set; (b) PATCH more than 15 min after creation returns 422 and comment is unchanged (manipulate `createdAt` in-memory for test isolation); (c) PATCH with text containing HTML strips markup before storing; (d) PATCH on a soft-deleted comment returns 404. Confirm all 4 new tests FAIL before proceeding.

### Implementation for User Story 2

- [x] T009 [US2] Implement `editComment(commentId, {text})` in `src/comments.js`: find comment by id, return 404 if not found or `deletedAt !== null`, validate `Date.now() - comment.createdAt ≤ 15 * 60 * 1000` (else 422 "edit window has expired"), validate new text non-empty + ≤ 2000 chars, HTML-strip text, set `comment.text`, `comment.isEdited = true`, `comment.editedAt = Date.now()`, return updated comment
- [x] T010 [US2] Add `PATCH /posts/:id/comments/:commentId` route to `src/server.js`: parse body, call `editComment(commentId, {text})`, respond 200 with updated comment or 404/422 error JSON

**Checkpoint**: Run `npm test` — all T008 test cases must go GREEN alongside US1.

---

## Phase 5: User Story 3 — Remove a Comment (Priority: P3)

**Goal**: A commenter can DELETE a comment; the entry stays in the store with
`text: null` and `deletedAt` set; replies to the deleted parent remain visible
via GET /posts/:id/comments with no orphaned entries.

**Independent Test**: Create a parent comment and a reply (US1 must pass).
DELETE the parent → 204. GET /posts/:id/comments → parent appears as tombstone
(`text: null`, `authorName` retained, `deletedAt` set), reply still present.

### Tests for User Story 3 ⚠️ Write FIRST — verify they FAIL before T012

- [x] T011 [US3] Append US3 test cases to `test/comments.test.js`: (a) DELETE existing comment returns 204 and subsequent GET shows `text: null` with `deletedAt` set and `authorName` retained; (b) after parent soft-delete, GET /posts/:id/comments still includes the reply linked to the tombstone parentId; (c) DELETE an already-deleted comment returns 404. Confirm all 3 new tests FAIL before proceeding.

### Implementation for User Story 3

- [x] T012 [US3] Implement `deleteComment(commentId)` in `src/comments.js`: find comment by id, return 404 if not found or `deletedAt !== null`, set `comment.text = null` and `comment.deletedAt = Date.now()`, return void (no body needed)
- [x] T013 [US3] Add `DELETE /posts/:id/comments/:commentId` route to `src/server.js`: call `deleteComment(commentId)`, respond 204 with no body or 404 error JSON

**Checkpoint**: Run `npm test` — all T011 test cases must go GREEN alongside US1 and US2.

---

## Phase 6: Polish & Cross-Cutting Verification

**Purpose**: Full integration check and quickstart validation.

- [x] T014 [P] Run `npm test` — confirm complete test suite passes: `test/posts.test.js` (existing, must remain green) and `test/comments.test.js` (all US1+US2+US3 scenarios)
- [x] T015 Run manual smoke test from `specs/001-blog-comments/quickstart.md` sections 2a–2g: start server with `npm start`, execute each curl command, verify expected HTTP status codes and response shapes

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on T001 (sanitize.js used by stubs)
- **US1 (Phase 3)**: Depends on Phase 2 completion; tests (T003) before implementation (T004–T007)
- **US2 (Phase 4)**: Depends on Phase 3 checkpoint (US1 tests green); tests (T008) before implementation (T009–T010)
- **US3 (Phase 5)**: Depends on Phase 4 checkpoint; tests (T011) before implementation (T012–T013)
- **Polish (Phase 6)**: Depends on all story phases complete

### Within Each User Story

1. Write tests → confirm FAIL
2. Implement → confirm PASS
3. Checkpoint before next story

### Parallel Opportunities

```bash
# Phase 1 and Phase 2 test writing can overlap with planning:
# T001 is fully standalone — no other task blocks it

# Within Phase 3 implementation (after T003 tests written + failing):
# T004, T005, T006 all touch src/comments.js — execute sequentially
# T007 (server.js) depends on T004–T006 completion

# T014 in Polish is [P] — runs independently once all stories complete
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 + Phase 2 (T001–T002)
2. Complete Phase 3: US1 (T003–T007)
3. **STOP and VALIDATE**: `npm test` — 10 US1 scenarios green
4. The comment creation + listing feature is independently shippable

### Incremental Delivery

1. T001–T002: Infrastructure
2. T003–T007: US1 (Create) → independently testable ✅
3. T008–T010: US2 (Edit) → adds edit capability ✅
4. T011–T013: US3 (Delete) → completes soft-delete + thread safety ✅
5. T014–T015: Full validation

---

## Notes

- [P] tasks = different files, no dependencies within the same phase
- [Story] label maps each task to its user story for traceability
- Tests MUST fail before implementation begins (TDD Red phase)
- Confirm `npm test` passes at each story checkpoint before advancing
- `src/comments.js` is the only file modified across Phase 2–Phase 5; avoid
  concurrent edits to it
- Existing `test/posts.test.js` must remain green throughout — do not modify
  `src/server.js` in ways that break existing `GET /posts` and `GET /posts/:id` routes
