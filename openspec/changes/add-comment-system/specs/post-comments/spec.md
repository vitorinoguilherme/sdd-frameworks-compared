## ADDED Requirements

### Requirement: Comment creation
A client SHALL be able to create a comment on any existing post by providing an author name and plain-text body. Optionally the comment may reference an existing comment on the same post as its parent (one level of threading). The server MUST reject creation if the post does not exist, if required fields are absent, if text exceeds 2 000 characters, if a parentId is supplied but refers to a non-existent comment or to a comment that is itself a reply, or if the requesting IP has already posted 10 or more comments within the current 60-minute rolling window.

#### Scenario: Valid top-level comment
- **WHEN** a POST /posts/:postId/comments is made with valid author and text
- **THEN** the server returns 201 with the new comment object including id, postId, author, text, parentId (null), edited (false), deleted (false), createdAt, and updatedAt

#### Scenario: Valid reply to an existing comment
- **WHEN** a POST /posts/:postId/comments is made with a parentId referencing an existing non-reply comment on that post
- **THEN** the server returns 201 with the new comment object and parentId set to the referenced comment's id

#### Scenario: Post not found
- **WHEN** a POST /posts/:postId/comments is made with a postId that does not match any post
- **THEN** the server returns 404

#### Scenario: Missing required fields
- **WHEN** a POST /posts/:postId/comments is made without author or without text
- **THEN** the server returns 400

#### Scenario: Text exceeds character limit
- **WHEN** a POST /posts/:postId/comments is made with text longer than 2 000 characters
- **THEN** the server returns 400

#### Scenario: Parent is itself a reply
- **WHEN** a POST /posts/:postId/comments is made with a parentId that belongs to a comment that already has a parentId
- **THEN** the server returns 400

#### Scenario: Rate limit exceeded
- **WHEN** the requesting IP has already posted 10 comments within the current 60-minute rolling window
- **THEN** the server returns 429

### Requirement: Comment retrieval
A client SHALL be able to retrieve all comments for a given post as a flat JSON array ordered by creation time ascending. Soft-deleted comments MUST remain in the array with text set to null and deleted set to true.

#### Scenario: Retrieve comments for a post
- **WHEN** a GET /posts/:postId/comments is made for an existing post
- **THEN** the server returns 200 with an array of comment objects sorted by createdAt ascending

#### Scenario: Post with no comments
- **WHEN** a GET /posts/:postId/comments is made for a post that has no comments
- **THEN** the server returns 200 with an empty array

#### Scenario: Post not found
- **WHEN** a GET /posts/:postId/comments is made with a postId that does not match any post
- **THEN** the server returns 404

### Requirement: Comment editing
A client SHALL be able to edit the text of a comment by ID within 15 minutes of its creation time. After a successful edit the comment's text MUST reflect the new value, its updatedAt MUST be refreshed, and edited MUST be set to true. Editing a deleted comment or editing outside the time window MUST be rejected.

#### Scenario: Edit within the time window
- **WHEN** a PUT /comments/:commentId is made with new text within 15 minutes of the comment's createdAt
- **THEN** the server returns 200 with the updated comment where text is the new value, edited is true, and updatedAt is refreshed

#### Scenario: Edit outside the time window
- **WHEN** a PUT /comments/:commentId is made more than 15 minutes after the comment's createdAt
- **THEN** the server returns 403

#### Scenario: Edit a deleted comment
- **WHEN** a PUT /comments/:commentId is made targeting a soft-deleted comment
- **THEN** the server returns 403

#### Scenario: Comment not found
- **WHEN** a PUT /comments/:commentId is made with a commentId that does not exist
- **THEN** the server returns 404

#### Scenario: Text exceeds character limit on edit
- **WHEN** a PUT /comments/:commentId is made with text longer than 2 000 characters
- **THEN** the server returns 400

### Requirement: Comment soft deletion
A client SHALL be able to soft-delete a comment by ID. After deletion the comment's text MUST become null, deleted MUST become true, and the record MUST continue to appear in comment retrieval responses so that reply threads remain intact.

#### Scenario: Soft-delete a comment
- **WHEN** a DELETE /comments/:commentId is made for an existing non-deleted comment
- **THEN** the server returns 200 with the comment object where text is null and deleted is true

#### Scenario: Replies remain after parent deletion
- **WHEN** a comment with replies is soft-deleted
- **THEN** a GET /posts/:postId/comments still returns the deleted comment (text null, deleted true) and all its replies intact

#### Scenario: Deleting an already-deleted comment
- **WHEN** a DELETE /comments/:commentId is made for a comment that is already soft-deleted
- **THEN** the server returns 200 (idempotent) with the unchanged deleted comment object

#### Scenario: Comment not found
- **WHEN** a DELETE /comments/:commentId is made with a commentId that does not exist
- **THEN** the server returns 404

### Requirement: HTML and script injection prevention
Comment text MUST be stored and returned as plain text only. The server SHALL strip all HTML tags from the text field before storage so that no HTML or script content can be injected or rendered through the API.

#### Scenario: HTML tags stripped on creation
- **WHEN** a comment is created with text containing HTML tags (e.g., <b>bold</b>)
- **THEN** the stored and returned text has the tags removed, leaving only the inner content

#### Scenario: Script tag stripped on creation
- **WHEN** a comment is created with text containing a script tag (e.g., <script>alert(1)</script>)
- **THEN** the stored and returned text contains no script tag or its content

#### Scenario: HTML tags stripped on edit
- **WHEN** a comment is edited with text containing HTML tags
- **THEN** the stored and returned text has the tags removed
