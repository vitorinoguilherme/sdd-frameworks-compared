# Requirements: fixture-blog Comments

**Defined:** 2026-07-01
**Core Value:** A complete, well-tested comments feature that exercises realistic backend patterns so SDD framework approaches can be evaluated against the same concrete implementation.

## v1 Requirements

### Comments CRUD

- [ ] **COMMENT-01**: User can create a comment with `name`, `text`, and `post_id` via `POST /posts/:id/comments`
- [ ] **COMMENT-02**: User can create a reply comment by including a `parent_id`; replies to replies are rejected with 400 (1-level threading only)
- [ ] **COMMENT-03**: `GET /posts/:id/comments` returns all comments for a post; soft-deleted parents appear as `"[comentário removido]"` with replies intact
- [x] **COMMENT-04**: User can edit a comment within 15 minutes of creation via `PUT /comments/:id`; response includes `"edited": true`
- [x] **COMMENT-05**: Edit attempted after 15 minutes returns 403 with `"edit window expired"`
- [x] **COMMENT-06**: User can soft-delete a comment via `DELETE /comments/:id`; record stays in DB, text removed from API responses
- [x] **COMMENT-07**: Soft-deleting a parent comment with replies shows `"[comentário removido]"` for the parent; replies remain fully visible

### Validation & Security

- [ ] **SECURITY-01**: Comment `text` is plain-text only — HTML tags and script content are stripped or escaped before storage and before return
- [ ] **LIMIT-01**: Comment `text` exceeding 1000 characters returns 400 with a clear error message
- [ ] **LIMIT-02**: Requests missing required fields (`name`, `text`, or `post_id`) return 400

### Rate Limiting

- [ ] **RATE-01**: Maximum 5 new comments per IP per 10-minute sliding window; excess returns 429

### Persistence

- [ ] **STORAGE-01**: All comments stored in SQLite via `better-sqlite3`; data survives server restart

### Tests

- [x] **TEST-01**: Valid comment creation returns 201 with correct fields
- [x] **TEST-02**: Edit within 15 minutes succeeds; `edited: true` in response
- [x] **TEST-03**: Edit after 15 minutes returns 403
- [x] **TEST-04**: Soft-delete removes text but thread structure is preserved (replies still returned)
- [x] **TEST-05**: `<script>` and HTML in comment text is neutralized in stored/returned value

## v2 Requirements

### Rate Limiting (Persistent)

- **RATE-02**: Rate limit backed by persistent storage (Redis or SQLite) to survive server restarts

### Content

- **COMMENT-08**: Comment pagination for posts with many comments (`?page=`, `?limit=`)
- **COMMENT-09**: Filter comments by `parent_id=null` to show only top-level comments

## Out of Scope

| Feature | Reason |
|---------|--------|
| Reply notifications | Explicitly out of scope per TASK.md |
| Likes / votes | Explicitly out of scope per TASK.md |
| Automatic moderation | Explicitly out of scope per TASK.md |
| @mentions | Explicitly out of scope per TASK.md |
| User authentication | Explicitly out of scope per TASK.md |
| Nested replies (depth > 1) | Design decision: 1-level threads only |
| Real-time updates (WebSocket) | Complexity not warranted for fixture scope |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| STORAGE-01 | Phase 1 | Pending |
| COMMENT-01 | Phase 1 | Pending |
| COMMENT-02 | Phase 1 | Pending |
| COMMENT-03 | Phase 1 | Pending |
| SECURITY-01 | Phase 1 | Pending |
| LIMIT-01 | Phase 1 | Pending |
| LIMIT-02 | Phase 1 | Pending |
| RATE-01 | Phase 1 | Pending |
| COMMENT-04 | Phase 2 | Complete |
| COMMENT-05 | Phase 2 | Complete |
| COMMENT-06 | Phase 2 | Complete |
| COMMENT-07 | Phase 2 | Complete |
| TEST-01 | Phase 3 | Complete |
| TEST-02 | Phase 3 | Complete |
| TEST-03 | Phase 3 | Complete |
| TEST-04 | Phase 3 | Complete |
| TEST-05 | Phase 3 | Complete |

**Coverage:**

- v1 requirements: 17 total
- Mapped to phases: 17
- Unmapped: 0

---
*Requirements defined: 2026-07-01*
*Last updated: 2026-07-01 after roadmap creation*
