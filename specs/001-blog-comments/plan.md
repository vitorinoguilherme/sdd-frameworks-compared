# Implementation Plan: Blog Comment System

**Branch**: `001-blog-comments` | **Date**: 2026-07-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-blog-comments/spec.md`

## Summary

Add a comment system (create, edit, soft-delete with 1-level threading) to the
fixture-blog REST API. Comments are stored in-memory as a plain JS array, exposed
through four new HTTP routes on the existing Node.js `http` server. User-supplied
text is sanitized via a simple regex tag-stripper before storage. An in-memory
sliding-window counter enforces the rate limit. All behaviour is verified by a
test-first test suite using `node --test`.

## Technical Context

**Language/Version**: Node.js v24 (LTS), CommonJS (`require`/`module.exports`)

**Primary Dependencies**: None — only Node.js built-ins (`http`, `node:test`,
`node:assert`). No npm packages added.

**Storage**: In-memory plain JS array (`let comments = []`) in `src/comments.js`.
Matches the existing `posts` array pattern in `src/posts.js`.

**Testing**: `node --test` (built-in test runner) with `node:assert`. Same
pattern as the existing `test/posts.test.js`.

**Target Platform**: Local development (Linux). No deployment concerns.

**Project Type**: web-service (minimal REST API fixture)

**Performance Goals**: N/A — fixture scale, no load requirements.

**Constraints**: No external npm dependencies; no HTTP framework; no database;
no file persistence; must not modify the existing `GET /posts` or `GET /posts/:id`
response shape.

**Scale/Scope**: Fixture scale — 2 seed posts, a handful of test comments.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | Status | Evidence |
|-----------|--------|---------|
| I. Simplicity First | ✅ PASS | No frameworks, no npm deps, no abstractions beyond task scope. Two new files (comments.js, sanitize.js) and extended router in server.js. |
| II. TDD (NON-NEGOTIABLE) | ✅ PASS | `test/comments.test.js` written before any implementation file. All spec scenarios covered: valid creation, edit within/outside window, soft delete + thread, HTML injection. |
| III. Security by Design | ✅ PASS | `sanitize.js` strips HTML tags at the API boundary (before storage). Rate limit enforced at the route handler level. |
| IV. Data Integrity | ✅ PASS | Soft delete sets `text = null`, `deletedAt = Date.now()`. Edit window checked server-side via `Date.now() - comment.createdAt`. Thread references never removed. |
| V. Explicit Over Implicit | ✅ PASS | All decisions documented in spec: 2000-char limit, 15-min edit window, 5/60s rate limit, tombstone retains authorName, sequential string IDs. |

**Verdict**: All gates pass. Proceeding to Phase 0.

## Project Structure

### Documentation (this feature)

```text
specs/001-blog-comments/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   └── comments-api.md  # Phase 1 output
└── tasks.md             # Phase 2 output (/speckit-tasks)
```

### Source Code (repository root)

```text
src/
├── server.js            (existing — extended with 4 comment routes)
├── posts.js             (existing — unchanged)
├── comments.js          (new: in-memory store + CRUD functions)
└── sanitize.js          (new: stripHtml helper)

test/
├── posts.test.js        (existing — unchanged)
└── comments.test.js     (new: all comment test scenarios)
```

**Structure Decision**: Single project. All new code lives in the existing `src/`
and `test/` directories at the repository root, consistent with the existing layout.

## Complexity Tracking

> No constitution violations — this section has no entries.
