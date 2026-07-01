# fixture-blog — Comments Feature

## What This Is

A minimal Node.js blog fixture (zero external deps, in-memory posts) extended with a full comments system. Comments are attached to posts, support 1-level threading (reply to a comment, not to a reply), and persist in SQLite. This codebase serves as a reference implementation for comparing SDD (Software Design Document) frameworks.

## Core Value

A complete, well-tested comments feature that exercises realistic backend patterns — persistence, input validation, time-windowed mutation, soft deletion, rate limiting — so SDD framework approaches can be evaluated against the same concrete implementation.

## Requirements

### Validated

- ✓ `GET /posts` — list all posts — existing
- ✓ `GET /posts/:id` — get a single post by ID — existing
- ✓ In-memory posts fixture (2 posts with id, slug, title, contentHtml) — existing
- ✓ Node.js HTTP server on port 3000 — existing

### Active

- [ ] **COMMENT-01**: User can create a comment with name, text, and post_id
- [ ] **COMMENT-02**: User can create a reply comment with an optional parent_comment_id (1 level deep, no nested replies)
- [ ] **COMMENT-03**: User can edit their own comment within 15 minutes of creation; edited comment exposes `edited: true` in the API response
- [ ] **COMMENT-04**: User can soft-delete a comment — text is removed from the API response but the record is preserved to maintain thread integrity
- [ ] **COMMENT-05**: A soft-deleted parent comment shows `"[comentário removido]"` as its text; its replies remain visible and fully functional
- [ ] **COMMENT-06**: Comment text is sanitized — no arbitrary HTML or script tags are rendered (plain text only)
- [ ] **COMMENT-07**: Comment text is limited to 1000 characters; requests exceeding this return a 400 error
- [ ] **COMMENT-08**: Rate limit of 5 new comments per IP per 10-minute window; excess requests return a 429 error
- [ ] **STORAGE-01**: Comments persisted in SQLite via `better-sqlite3` (survives server restart)
- [ ] **TEST-01**: Tests cover valid comment creation, edit within/outside the 15-min window, soft-delete with thread preserved, and HTML/script injection attempt

### Out of Scope

- Reply notifications — not in task scope
- Likes / votes — not in task scope
- Automatic moderation — not in task scope
- @mentions — not in task scope
- User authentication — not in task scope
- Nested replies (depth > 1) — design decision: 1-level threads only

## Context

- Codebase is intentionally minimal — 3 source files, no external packages, no framework
- `src/posts.js` is a static in-memory fixture; posts are read-only for this project
- `src/server.js` implements a raw `http.createServer` with manual routing — no middleware framework
- Tests use `node:test` + `node:assert`; the test pattern calls `server.listen(0)` per test (response body not consumed — known issue, see `.planning/codebase/CONCERNS.md`)
- This is a test vehicle for SDD framework comparison; the implementation should be realistic but not over-engineered

## Constraints

- **Tech stack**: Node.js built-ins only + `better-sqlite3` for persistence — no frameworks, no ORM, no Express
- **Threading depth**: 1 level (comment → reply; reply cannot be replied to)
- **Edit window**: 15 minutes from `created_at`
- **Character limit**: 1000 characters per comment text
- **Rate limit**: 5 comments per IP per 10-minute sliding window (in-memory counter acceptable)
- **HTML in comments**: strip/escape entirely — plain text only; `contentHtml` in posts is unaffected

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| SQLite via `better-sqlite3` for persistence | Zero external services, file-based, synchronous API fits Node.js http server pattern | — Pending |
| 1000 char limit | Enough for meaningful comments, prevents abuse | — Pending |
| 15-min edit window | Reasonable for typo fixes / second thoughts; matches common forum conventions | — Pending |
| Soft-delete parent → show placeholder | Thread integrity preserved; "[comentário removido]" signals removal without breaking reply chain | — Pending |
| Rate limit 5/10min per IP | In-memory Map sufficient for fixture; no Redis needed | — Pending |
| Plain text only (no HTML in comments) | `contentHtml` is trusted post content; comment text is untrusted user input — different trust model | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-07-01 after initialization*
