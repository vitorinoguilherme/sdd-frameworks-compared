# Feature Specification: Blog Comment System

**Feature Branch**: `001-blog-comments`

**Created**: 2026-07-02

**Status**: Draft

**Input**: User description: "Add a comment system to the blog application. Users can create, edit, and soft-delete comments on posts. Comments support 1-level threading (reply to a comment, no deep nesting). Comment text must be sanitized — no arbitrary HTML or scripts. Specific decisions on character limits, edit windows, reply behaviour on parent deletion, and rate limits are left to the implementer to decide and document."

## Clarifications

### Session 2026-07-02

- Q: Which pattern should be used for comment retrieval? → A: Separate `GET /posts/:id/comments` endpoint only; comments are NOT embedded in the post detail response.
- Q: When a comment is soft-deleted, should `authorName` also be cleared? → A: Retain `authorName`; only `text` is set to null. Tombstone shape: `{text: null, authorName: <original>, deletedAt: <timestamp>}`.
- Q: What format should comment IDs use? → A: Sequential integer as string (e.g., `"1"`, `"2"`), matching the existing Post ID convention in posts.js.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Create a Comment (Priority: P1)

A reader visits a blog post and leaves a comment, providing their display name and
the comment text. Optionally, they reply to an existing top-level comment to start
or continue a thread (1 level only — replies cannot themselves be replied to).

**Why this priority**: Comment creation is the foundational interaction. Without
it, editing and deleting are meaningless. The entire thread model depends on it.

**Independent Test**: Can be fully tested by POSTing to `POST /posts/:id/comments`
with a valid name and text; the response should include the new comment with a
generated id and createdAt timestamp. No other story needs to be implemented first.

**Acceptance Scenarios**:

1. **Given** a post exists, **When** a user submits a comment with a valid name
   and text, **Then** the comment is created and returned with id, postId,
   authorName, text, and createdAt.
2. **Given** a post and an existing top-level comment exist, **When** a user
   submits a reply with parentId set to the top-level comment's id, **Then** the
   reply is created linked to both the post and the parent comment.
3. **Given** a comment is submitted with text containing HTML tags or script
   content, **When** the comment is created, **Then** the stored and returned text
   has the markup stripped or escaped — no executable HTML/script survives.
4. **Given** a post does not exist, **When** a user attempts to create a comment
   on it, **Then** a 404 error is returned.
5. **Given** comment text exceeds 2000 characters, **When** a user submits it,
   **Then** a 422 error is returned with a clear message about the character limit.
6. **Given** a comment already has a reply, **When** a user attempts to reply to
   that reply (depth > 1), **Then** a 422 error is returned — only 1 level of
   threading is supported.

---

### User Story 2 - Edit a Comment (Priority: P2)

A commenter can update the text of their own comment within 15 minutes of posting.
The API marks the comment as edited and the response includes `"(editado)"` appended
to the text (or an `isEdited` flag that the consumer uses to display the indicator).

**Why this priority**: Edit is a secondary mutation that improves content quality.
Depends on comment creation (US1) existing, but is self-contained after that.

**Independent Test**: Create a comment (US1 must pass), then PATCH it within 15
minutes. Verify the response reflects the new text and isEdited flag. Try again
after 15 minutes — should be rejected.

**Acceptance Scenarios**:

1. **Given** a comment was created less than 15 minutes ago, **When** a user
   sends an edit request with new text, **Then** the comment is updated, the
   new text is returned, and `isEdited` is `true`.
2. **Given** a comment was created more than 15 minutes ago, **When** a user
   sends an edit request, **Then** a 403 or 422 error is returned and the comment
   is unchanged.
3. **Given** an edit is submitted with text containing HTML/script, **When**
   processed, **Then** the updated text is stored with markup stripped/escaped.
4. **Given** a soft-deleted comment, **When** an edit is attempted, **Then**
   a 404 or 410 error is returned — deleted comments cannot be edited.

---

### User Story 3 - Remove a Comment (Priority: P3)

A commenter can delete their comment. The delete is a soft delete: the comment
entry remains in storage (so thread references are not broken), but the text
field is cleared in all API responses. Replies to a soft-deleted comment remain
visible, with the parent shown as a tombstone (deleted placeholder).

**Why this priority**: Deletion depends on having created comments first. It is
less critical than creation and editing, and thread integrity is the key
correctness concern here.

**Independent Test**: Create a top-level comment and a reply to it (US1 must
pass). Delete the parent. Verify the parent's text is absent in responses but
the reply still appears linked to the (now tombstone) parent.

**Acceptance Scenarios**:

1. **Given** a comment exists, **When** a user requests deletion, **Then** the
   API returns 204 (or 200 with tombstone body), and a subsequent
   `GET /posts/:id/comments` shows the comment with text cleared and
   `deletedAt` set.
2. **Given** a deleted comment has replies, **When** `GET /posts/:id/comments`
   is called, **Then** the replies are still present, linked to the tombstone
   parent — no orphaned replies.
3. **Given** a comment is already soft-deleted, **When** deletion is requested
   again, **Then** a 404 or 410 is returned.

---

### Edge Cases

- What happens when a comment text is empty or whitespace-only? → Rejected with 422.
- What happens if the author name is empty? → Rejected with 422.
- What if the same IP posts 6 comments within 60 seconds? → The 6th is rejected
  with 429 (rate limit: 5 comments per IP per 60 seconds).
- What if HTML injection is attempted via the author name field? → Name is also
  sanitized (HTML stripped/escaped).
- What if `parentId` refers to a comment on a different post? → Rejected with 422.
- What if `parentId` refers to a soft-deleted comment? → A reply to a deleted
  parent is allowed (thread continuity), since the tombstone still exists.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow creation of a comment on an existing post, with
  required fields: `authorName` (non-empty string) and `text` (non-empty string,
  max 2000 chars).
- **FR-002**: System MUST support optional `parentId` to create a 1-level reply;
  nested replies (depth > 1) MUST be rejected with 422.
- **FR-003**: System MUST sanitize all user-supplied text fields (`text`,
  `authorName`) — HTML tags and script content MUST be stripped or escaped before
  storage and output.
- **FR-004**: System MUST allow editing a comment's text within 15 minutes of
  its `createdAt` timestamp; edits outside this window MUST be rejected.
- **FR-005**: Edited comments MUST be marked with `isEdited: true` in all API
  responses following a successful edit.
- **FR-006**: System MUST perform soft deletes: the comment record is retained;
  only `text` is set to `null` and `deletedAt` is set — `authorName` is
  preserved in the tombstone; replies referencing the deleted comment MUST
  remain accessible.
- **FR-007**: System MUST expose a dedicated `GET /posts/:id/comments` endpoint
  that returns all comments for a given post (ordered by `createdAt` ascending).
  Comments MUST NOT be embedded in `GET /posts/:id` — the post detail endpoint
  is unchanged.
- **FR-008**: System MUST enforce a rate limit of 5 comment creations per IP
  address per 60-second window; excess requests MUST be rejected with 429.
- **FR-009**: Comment creation MUST return 404 if the referenced `postId` does
  not exist.
- **FR-010**: All mutation responses (create, edit, delete) MUST return
  consistent JSON bodies with the comment's current state.

### Key Entities *(include if feature involves data)*

- **Comment**: id (sequential integer as string — e.g., `"1"`, `"2"`, matching
  the existing Post ID convention), postId (references Post), parentId (nullable,
  references Comment), authorName (string), text (nullable — set to null on
  soft delete), isEdited (boolean, default false), createdAt (timestamp),
  editedAt (nullable timestamp), deletedAt (nullable timestamp).
- **Post**: existing entity; extended only by the association to Comments. No
  structural changes to existing post fields.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All four explicitly required test scenarios pass: valid comment
  creation, edit within window, edit outside window, soft delete with thread
  preserved, and HTML/script injection attempt in comment text.
- **SC-002**: A comment containing `<script>alert(1)</script>` or any HTML tag
  in `text` or `authorName` is stored and returned with the markup neutralised —
  zero raw HTML survives in API output.
- **SC-003**: An edit request sent more than 15 minutes after comment creation
  is rejected 100% of the time with a non-2xx response and no data mutation.
- **SC-004**: Soft-deleting a parent comment leaves all its replies accessible
  in subsequent GET requests, with zero orphaned replies.
- **SC-005**: A 6th comment creation from the same IP within a 60-second window
  is rejected with HTTP 429 on every occurrence.

## Assumptions

- **Character limit**: 2000 characters maximum per comment text. Chosen as a
  reasonable default for short-form discussion; no product guidance was given.
- **Edit window**: 15 minutes from `createdAt`. Balances user convenience with
  accountability; no product guidance was given.
- **Reply behaviour on parent deletion**: Replies remain visible. The parent is
  displayed as a tombstone (`text` null, `deletedAt` set). This preserves thread
  coherence without hiding dependent content.
- **Rate limit**: 5 comment creations per IP per 60 seconds. Provides basic
  anti-spam protection proportionate to a small fixture application.
- **Authentication**: No user authentication system exists or will be added.
  Comments are anonymous by design (author name is a free-text field). Edit and
  delete operations are assumed to be performed by the original submitter with
  no server-side identity verification (honour system for this fixture).
- **HTML sanitization approach**: Tags are stripped from `text` and `authorName`
  before storage. An external library may be used if stripping cannot be
  achieved with a minimal regex-based approach; the choice will be documented in
  the implementation plan.
- **Storage**: In-memory (plain JavaScript arrays), consistent with the existing
  application. No database or file persistence.
- **Transport**: Existing plain Node.js `http` module. No framework added.
- **Soft-delete tombstone text**: When a deleted comment is returned in API
  responses, `text` is `null` and the consumer is responsible for display.
  No server-side `"[removido]"` string is injected (avoids mixing content
  and status).
