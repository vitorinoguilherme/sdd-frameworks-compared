# Roadmap: fixture-blog Comments

**Project:** fixture-blog — Comments Feature
**Core Value:** A complete, well-tested comments feature that exercises realistic backend patterns so SDD framework approaches can be evaluated against the same concrete implementation.
**Granularity:** standard
**Mode:** mvp
**Created:** 2026-07-01

---

## Phases

- [x] **Phase 1: Create & Read Comments** - Users can post and read comments on any blog post, with data persisted in SQLite
- [x] **Phase 2: Edit & Soft-Delete** - Users can correct recent comments and soft-delete comments without breaking thread integrity (completed 2026-07-01)
- [x] **Phase 3: Test Suite** - Automated tests verify all critical comment behaviors (completed 2026-07-01)

---

## Phase Details

### Phase 1: Create & Read Comments

**Goal**: Users can post comments on blog posts and retrieve the full comment thread; all data persists across server restarts
**Mode:** mvp
**Depends on**: Nothing (first phase)
**Requirements**: STORAGE-01, COMMENT-01, COMMENT-02, COMMENT-03, SECURITY-01, LIMIT-01, LIMIT-02, RATE-01
**Success Criteria** (what must be TRUE):

  1. `POST /posts/:id/comments` with valid `name`, `text`, and `post_id` returns 201 with the created comment object
  2. `GET /posts/:id/comments` returns all non-deleted comments for a post, with replies grouped under their parent
  3. Comment text containing `<script>` or HTML tags is stored and returned as plain text (tags stripped or escaped)
  4. A request missing any required field (`name`, `text`, or `post_id`) returns 400 with a clear error message
  5. A 6th comment request from the same IP within 10 minutes returns 429; restarting the server preserves comment data

**Plans**: `.planning/phases/01-create-read-comments/PLAN.md`

### Phase 2: Edit & Soft-Delete

**Goal**: Users can correct recent comments and remove their content without destroying thread structure
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: COMMENT-04, COMMENT-05, COMMENT-06, COMMENT-07
**Success Criteria** (what must be TRUE):

  1. `PUT /comments/:id` sent within 15 minutes of creation updates the text and returns the comment with `"edited": true`
  2. `PUT /comments/:id` sent after the 15-minute window returns 403 with message `"edit window expired"`
  3. `DELETE /comments/:id` causes the comment text to disappear from `GET /posts/:id/comments` responses while the database record is preserved
  4. After a parent comment is soft-deleted, `GET /posts/:id/comments` shows `"[comentário removido]"` for that parent while all its replies remain fully visible and functional

**Plans**: 1/1 plans complete

- [ ] PLAN.md

### Phase 3: Test Suite

**Goal**: Automated tests verify all comment behaviors so regressions are caught without manual HTTP calls
**Mode:** mvp
**Depends on**: Phase 2
**Requirements**: TEST-01, TEST-02, TEST-03, TEST-04, TEST-05
**Success Criteria** (what must be TRUE):

  1. `npm test` exits green with all test assertions passing
  2. A test for valid comment creation asserts 201 status and correct response fields (`id`, `name`, `text`, `post_id`, `created_at`)
  3. Tests confirm edit within 15 minutes returns `edited: true` and edit after 15 minutes returns 403
  4. A test confirms soft-delete removes text from the API response while replies are still returned in the thread
  5. A test confirms that `<script>` tags and HTML injected into comment text are neutralized in both stored and returned values

**Plans**: 1/1 plans complete

---

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Create & Read Comments | 1/1 | Complete | 2026-07-01 |
| 2. Edit & Soft-Delete | 1/1 | Complete   | 2026-07-01 |
| 3. Test Suite | 1/1 | Complete   | 2026-07-01 |

---

## Coverage

| Requirement | Phase |
|-------------|-------|
| STORAGE-01 | Phase 1 |
| COMMENT-01 | Phase 1 |
| COMMENT-02 | Phase 1 |
| COMMENT-03 | Phase 1 |
| SECURITY-01 | Phase 1 |
| LIMIT-01 | Phase 1 |
| LIMIT-02 | Phase 1 |
| RATE-01 | Phase 1 |
| COMMENT-04 | Phase 2 |
| COMMENT-05 | Phase 2 |
| COMMENT-06 | Phase 2 |
| COMMENT-07 | Phase 2 |
| TEST-01 | Phase 3 |
| TEST-02 | Phase 3 |
| TEST-03 | Phase 3 |
| TEST-04 | Phase 3 |
| TEST-05 | Phase 3 |

**Coverage:** 17/17 requirements mapped (100%)

---

*Roadmap created: 2026-07-01*
