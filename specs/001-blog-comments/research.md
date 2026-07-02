# Research: Blog Comment System

**Date**: 2026-07-02
**Feature**: `specs/001-blog-comments/`

All technical context for this feature is derivable from the existing codebase
and constitution. No external research was needed for language, framework, or
tooling choices (all constrained to Node.js built-ins). This document records
the decisions made for the three implementation sub-problems identified during
planning.

---

## Decision 1: HTML Sanitization

**Decision**: Strip HTML tags using a single regex replacement applied to
`authorName` and `text` before storage. No external npm dependency.

```
str.replace(/<[^>]*>/g, '')
```

**Rationale**: The attack vector in scope is comment text rendered by a consumer
that trusts the API response. Stripping all `<tag>` patterns neutralises script
injection (`<script>alert(1)</script>`), attribute injection (`<img onerror=...>`),
and tag-based markup. For a fixture application this coverage is sufficient and
keeps the dependency footprint at zero.

**Alternatives considered**:
- `sanitize-html` (npm): Correct but overkill for a fixture with no whitelist
  requirements. Adds a transitive dependency chain.
- `DOMPurify`: Browser-only without JSDOM shim. Not suitable here.
- HTML entity encoding (e.g., `he` package): Encodes `<` to `&lt;` rather than
  stripping. Preserves visible text but changes string content in unexpected ways
  for plain-text comment fields. Rejected in favour of stripping.
- Manual character replacement (`<` → `&lt;` inline): Equivalent to entity encoding
  without a library, but harder to audit. Regex strip is simpler to read.

**Edge cases handled by regex approach**:
- `<script>alert(1)</script>` → `alert(1)` (tags stripped, payload neutralised)
- `<IMG SRC=# onerror="alert(1)">` → `` (whole tag stripped)
- Nested/malformed tags (`<sc<script>ript>`): each `<...>` pair stripped
  independently; `<sc` would remain — acceptable for a fixture
- Plain text with no tags: unchanged

---

## Decision 2: Rate Limiting

**Decision**: In-memory per-IP sliding window using a plain JS object.

```
const rateLimits = {}  // { [ip]: number[] }  — array of creation timestamps
```

On each `POST /posts/:id/comments`:
1. Get `ip` from `req.socket.remoteAddress`.
2. Filter `rateLimits[ip]` to keep only entries within the last 60 000 ms.
3. If filtered length ≥ 5, return 429.
4. Otherwise push `Date.now()` and continue.

**Rationale**: Constant-time lookup, zero dependencies, correct for single-process
in-memory fixture. The sliding window (vs. fixed window) avoids bursts at window
boundaries, which is a more honest rate-limiting semantic.

**Alternatives considered**:
- `rate-limiter-flexible` (npm): Production-grade with Redis backend, overkill.
- Fixed 60-second bucket (`Math.floor(Date.now()/60000)` key): Simpler but allows
  up to 10 requests straddling a boundary (5 in end of bucket N, 5 in start of N+1).
  Rejected because the spec says "per 60-second window" (implies sliding).
- Token bucket: Slightly more nuanced but unnecessary complexity for a fixture.

---

## Decision 3: Request Body Parsing

**Decision**: Manual async body collection using `req.on('data', ...)` /
`req.on('end', ...)` with `JSON.parse`. No framework middleware.

**Rationale**: Consistent with the existing server.js pattern (no middleware
layer). Simple helper function extractable to a shared utility or inlined.

**Constraints**:
- Only `Content-Type: application/json` bodies are expected.
- No multipart or form-encoded bodies in scope.
- Maximum body size not enforced at this level (in-memory fixture, negligible risk).

---

## Decision 4: Edit Window Enforcement

**Decision**: Compare `Date.now()` against `comment.createdAt` on each PATCH
request. Reject if `Date.now() - comment.createdAt > 15 * 60 * 1000`.

**Rationale**: Server-side timestamp comparison using the server's own clock.
No client-supplied timestamp is trusted (per Constitution Principle IV). The
`createdAt` field is set at creation time using `Date.now()` and never mutated.

---

## Decision 5: ID Generation

**Decision**: Auto-incrementing integer counter, returned as a string.

```
let nextId = 1
// on create:
id: String(nextId++)
```

**Rationale**: Matches the existing Post ID convention (`"1"`, `"2"` in posts.js).
Produces predictable, assertable values in tests. Simple — no UUID library needed.

**Note**: Counter resets on server restart (in-memory fixture — expected behaviour).
