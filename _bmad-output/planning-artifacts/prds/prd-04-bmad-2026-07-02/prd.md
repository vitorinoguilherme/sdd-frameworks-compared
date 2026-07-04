---
title: Comment System — Blog Application
status: final
created: 2026-07-02
updated: 2026-07-03
---

## Overview

This PRD covers the addition of a comment system to an existing Node.js blog fixture. The blog is a controlled test environment (no framework, no external dependencies, in-memory store). The goal is to define requirements precisely enough for an implementation agent to produce correct, testable code — and to document every deliberate design decision so test authors can write deterministic scenarios.

## Goals

- Allow anonymous visitors to post, edit, and remove comments attached to blog posts.
- Support one level of threading (reply to a comment, but not to a reply).
- Prevent arbitrary HTML/script injection in comment text.
- Produce an implementation covered by the test scenarios listed in this document.

## Out of Scope

The following are explicitly excluded and must not be implemented:

- User authentication or sessions of any kind.
- Reply notifications, email, or any async delivery.
- Likes, votes, or any reaction mechanism.
- Automatic content moderation.
- User mentions or @-tagging.
- Persistent storage (database, file system) — in-memory only.
- Pagination or infinite scroll on comment lists.

---

## Functional Requirements

### FR-1 — Create Comment

**FR-1.1** A comment requires exactly two fields from the caller: `name` (commenter display name) and `body` (comment text).

**FR-1.2** A comment is always attached to a post, identified by `postId`. The post must exist; creating a comment on a non-existent post is a 404 error.

**FR-1.3** A comment may optionally reference a `parentId` (another comment on the same post). If `parentId` is provided:
- The referenced comment must exist on the same post; otherwise 400.
- The referenced comment must not itself have a `parentId` (no deep nesting — replies are one level only); otherwise 400.

**FR-1.4** `body` must be between 1 and 1 000 characters (inclusive). Empty or over-limit bodies are rejected with 400.

**FR-1.5** `name` must be between 1 and 100 characters (inclusive). Empty or over-limit names are rejected with 400.

**FR-1.6** On success, the system assigns a unique `id` and records `createdAt` (server timestamp). The response returns the full comment object.

**FR-1.7** Rate limiting: a given IP address may create at most 5 comments within any 15-minute fixed window. Requests exceeding this limit are rejected with 429. The window resets after 15 minutes from the start of the current window (not from the last request). The counter is held in memory and resets on server restart.

---

### FR-2 — Edit Comment

**FR-2.1** A caller may update only the `body` of an existing comment by its `id`.

**FR-2.2** The edit is accepted only if the current server time is within 15 minutes of the comment's `createdAt`. Requests outside this window are rejected with 403.

**FR-2.3** The new `body` must satisfy the same length constraints as FR-1.4 (1–1 000 characters).

**FR-2.4** On a successful edit:
- `body` is replaced with the new value.
- A boolean flag `edited: true` is set on the comment.
- `updatedAt` is set to the server timestamp of the edit.

**FR-2.5** Editing a non-existent comment `id` is rejected with 404.

**FR-2.6** Soft-deleted comments (see FR-3) cannot be edited; attempts are also rejected with 404.

---

### FR-3 — Delete Comment (Soft Delete)

**FR-3.1** A caller may soft-delete a comment by its `id`.

**FR-3.2** On soft delete:
- The comment entry is retained in the store.
- `body` is replaced with the string `"[deleted]"`.
- A boolean flag `deleted: true` is set on the comment.
- The `id` and all structural fields (`postId`, `parentId`, `createdAt`) are preserved.

**FR-3.3** Replies to a soft-deleted comment are not affected; they remain visible and continue to reference the parent's `id` normally. The thread structure is not broken.

**FR-3.4** The API returns soft-deleted comments in list responses (the caller sees `body: "[deleted]"` and `deleted: true`). Consumers are responsible for any display suppression.

**FR-3.5** Deleting a non-existent comment `id` is rejected with 404.

**FR-3.6** Deleting an already-deleted comment is a no-op that returns 200 (idempotent).

---

### FR-4 — Retrieve Comments

**FR-4.1** The API exposes an endpoint to retrieve all comments for a given `postId`, ordered by `createdAt` ascending.

**FR-4.2** Soft-deleted comments are included in the response (see FR-3.4).

**FR-4.3** The response for each comment includes at minimum: `id`, `postId`, `parentId` (null if top-level), `name`, `body`, `createdAt`, `edited` (boolean), `updatedAt` (null if never edited), `deleted` (boolean).

---

### FR-5 — HTML / Script Injection Prevention

**FR-5.1** Comment `body` content must be stored and returned as plain text. HTML tags and script payloads must be neutralized before storage — not at render time.

**FR-5.2** Neutralization strategy: HTML-escape the body on ingestion (`<` → `&lt;`, `>` → `&gt;`, `&` → `&amp;`, `"` → `&quot;`, `'` → `&#x27;`). No HTML parsing library is required; a single-pass string replace is sufficient.

**FR-5.3** This applies to `name` as well — the name field is also HTML-escaped on ingestion.

**FR-5.4** No HTML is ever constructed server-side from user input. Post content (`contentHtml`) is explicitly out of scope for this requirement.

---

## Design Decisions

The following decisions were left open in the task specification. Each is documented here with its rationale so the implementation and test authors work from the same ground truth.

| # | Decision | Value | Rationale |
|---|----------|-------|-----------|
| D-1 | Comment body character limit | 1 000 chars | Covers substantive prose; clean boundary value for tests; avoids over-engineering for fixture scale. |
| D-2 | Edit time window | 15 minutes from `createdAt` | Without authentication, the window is the only safeguard against indefinite post-edit. 15 min is testable via timestamp manipulation and matches common blog patterns. |
| D-3 | Replies when parent is soft-deleted | Replies remain intact; parent body becomes `"[deleted]"` | Consistent with TASK.md's explicit rationale: "the entry remains so the thread doesn't break." Cascade deletion would contradict this. |
| D-4 | Rate limit | 5 comments / IP / 15-min fixed window | Implementable with stdlib `Map`, no deps. Fixed window is simpler to test than sliding window (advance clock, assert reset). Resets on server restart — acceptable for fixture. |

---

## Constraints

- **Runtime:** Node.js standard library only. No npm packages, no external HTTP clients, no database drivers.
- **Storage:** In-memory (`Map` or plain objects). No persistence across restarts.
- **Authentication:** None. The API is open. IP address is the only caller identifier available.
- **Consistency with existing codebase:** Follow the routing and handler patterns already present in `src/`. Do not introduce a new architectural layer.

---

## Test Coverage Requirements

The following scenarios must be covered by automated tests:

| ID | Scenario |
|----|----------|
| T-1 | Create a valid comment (top-level) — expect 201 and full comment object. |
| T-2 | Create a valid reply (with `parentId`) — expect 201 and `parentId` set. |
| T-3 | Attempt to reply to a reply — expect 400. |
| T-4 | Create comment with body at exactly 1 000 chars — expect 201. |
| T-5 | Create comment with body at 1 001 chars — expect 400. |
| T-6 | Create comment with empty body — expect 400. |
| T-7 | Edit comment within the 15-minute window — expect 200, `edited: true`, updated `body`. |
| T-8 | Edit comment after the 15-minute window (timestamp manipulated) — expect 403. |
| T-9 | Soft-delete a comment — expect 200; subsequent GET shows `body: "[deleted]"`, `deleted: true`; replies still present. |
| T-10 | Soft-delete an already-deleted comment — expect 200 (idempotent). |
| T-11 | Submit comment body containing `<script>alert(1)</script>` — expect stored/returned value to be HTML-escaped, not executable. |
| T-12 | Submit comment body containing `"><img src=x onerror=alert(1)>` — expect stored/returned value to be HTML-escaped. |
| T-13 | Exceed rate limit (6th comment from same IP within window) — expect 429. |
| T-14 | Rate limit resets after window expires — expect 201 on first comment in new window. |
| T-15 | Create comment on non-existent post — expect 404. |
| T-16 | Edit a non-existent comment `id` — expect 404. |
| T-17 | Delete a non-existent comment `id` — expect 404. |

---

## Open Items

None. All deliberate gaps from the task specification have been resolved in the Design Decisions section above.
