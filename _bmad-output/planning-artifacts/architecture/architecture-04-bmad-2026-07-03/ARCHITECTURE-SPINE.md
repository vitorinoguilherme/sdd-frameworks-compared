---
name: Comment System — fixture-blog
type: architecture-spine
purpose: build-substrate
altitude: feature
paradigm: procedural-modules-shared-mutable-state
scope: Comment CRUD, threading, soft-delete, HTML escaping, IP rate-limiting
status: final
created: 2026-07-03
updated: 2026-07-03
binds: [FR-1, FR-2, FR-3, FR-4, FR-5, D-1, D-2, D-3, D-4]
sources:
  - _bmad-output/planning-artifacts/prds/prd-04-bmad-2026-07-02/prd.md
companions: []
---

# Architecture Spine — Comment System (fixture-blog)

## Design Paradigm

**Procedural modules with shared mutable state.** Each module owns a module-level store and exposes named functions that operate on it. `server.js` is the sole HTTP dispatcher and wiring layer. No classes, no dependency injection, no event emitters. Consistent with the existing codebase.

```mermaid
graph LR
  server["server.js\n(dispatcher + error helpers)"]
  posts["posts.js\n(read-only store)"]
  comments["comments.js\n(store + logic)"]
  server -->|reads| posts
  server -->|reads/writes| comments
```

## Invariants & Rules

### AD-1 — Paradigm and module roles [ADOPTED]

- **Binds:** all FRs
- **Prevents:** routing logic in `comments.js`; business logic, store state, or rate-limit counters in `server.js`
- **Rule:** `src/comments.js` is the only module that reads from or writes to comment state. `server.js` calls exported functions and translates return values to HTTP responses. No business logic in `server.js`.

### AD-2 — Comment store shape

- **Binds:** FR-1, FR-2, FR-3, FR-4
- **Prevents:** array-backed store requiring O(n) scan for every edit/delete/lookup by id
- **Rule:** `comments.js` holds a module-level `Map<string, CommentRecord>` and a `let nextId = 1` integer counter. IDs are strings (`String(nextId++)`), matching existing post ID format. The Map (and `rateLimitStore`) are exported so tests can inspect and mutate them directly.

### AD-3 — Timestamp representation

- **Binds:** FR-2.2 (edit window), FR-1.7 (rate-limit window), T-8, T-14
- **Prevents:** ISO string timestamps that require parsing for arithmetic; Date objects with inconsistent serialization
- **Rule:** All timestamps (`createdAt`, `updatedAt`, rate-limit `windowStart`) are `Date.now()` millisecond integers. The 15-minute window check is `Date.now() - createdAt < 900_000`. Tests simulate elapsed time by directly mutating `createdAt` on the exported store entry — no clock injection.

### AD-4 — HTML escaping strategy

- **Binds:** FR-5 (all five sub-requirements)
- **Prevents:** render-time escaping (too late), external sanitization library (disallowed), partial coverage of injection vectors
- **Rule:** `htmlEscape(str)` in `comments.js` — single-pass `.replace()` covering `&`, `<`, `>`, `"`, `'` in that order. Applied to both `name` and `body` on every write (create and edit) before storage. Stored values are always escaped; no escaping at read time.

### AD-5 — Rate-limit state location and algorithm

- **Binds:** FR-1.7, D-4
- **Prevents:** rate-limit counters living in `server.js` (mixes concerns) or being request-scoped (loses history)
- **Rule:** `comments.js` holds a module-level `Map<string, { count: number, windowStart: number }>` keyed by IP. On each create: if `Date.now() - windowStart >= 900_000` → reset `{ count: 1, windowStart: Date.now() }` and allow; else if `count >= 5` → reject 429; else increment `count`. IP is `req.socket.remoteAddress`; no proxy header (`X-Forwarded-For`) is trusted.

### AD-6 — Request body parsing

- **Binds:** FR-1 (POST), FR-2 (PATCH)
- **Prevents:** a centralized body-parser middleware (no middleware layer exists) or streaming inconsistencies between handlers
- **Rule:** Each mutation handler in `server.js` uses an inline async accumulator: `let raw = ""; req.on("data", c => raw += c); req.on("end", () => { ... })`. `JSON.parse` failure → `badRequest(res)`. No central body-parsing utility.

### AD-7 — Error response shape [ADOPTED]

- **Binds:** all FRs with error cases
- **Prevents:** ad-hoc status codes or inconsistent JSON envelope across handlers
- **Rule:** `server.js` exposes a `respond(res, status, body)` primitive and four named wrappers — `badRequest` (400), `forbidden` (403), `notFound` (404), `tooManyRequests` (429). All produce `{ "Content-Type": "application/json" }` with body `{ error: "<message>" }`. The existing `notFound` is refactored into this family.

### AD-8 — Test access and isolation contract

- **Binds:** T-8 (edit after window), T-14 (rate-limit reset), all tests requiring clean state
- **Prevents:** tests reaching into raw module internals for teardown; implicit shared state between test cases
- **Rule:** `comments.js` exports two explicit reset helpers — `resetComments()` (clears the comment store; `nextId` accumulates and is not reset, since uniqueness not predictability is required) and `resetRateLimit()` (clears the rate-limit store). Tests call these in their teardown. For time-simulation (T-8, T-14), the `comments` Map is also exported by name so tests may backdate `createdAt` on a specific entry (`comments.get(id).createdAt = Date.now() - 900_001`) — this is explicit access via a named export, not an anonymous internal.

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| File naming | `kebab-case.js` |
| Exported functions | `camelCase` |
| IDs | String representation of an auto-incrementing integer (e.g. `"1"`, `"2"`) |
| Timestamps | `Date.now()` ms integers; never ISO strings or Date objects in the store |
| Error envelope | `{ error: string }` — always this shape, never nested or wrapped |
| Module format | CommonJS (`require` / `module.exports`) throughout — no ESM |
| State mutation | Synchronous; inside the owning module's exported functions only |
| `null` vs absent | `parentId: null` and `updatedAt: null` are explicit in the record; fields are never omitted |

## Stack

| Name | Version |
| --- | --- |
| Node.js | as resolved by the project (no version pinned in `package.json`) |
| `node:http` | stdlib |
| `node:test` | stdlib (test runner) |
| `node:assert` | stdlib (assertions) |

## Structural Seed

```text
src/
  posts.js        # read-only post store (unchanged)
  comments.js     # comment store, mutations, validation, html-escape, rate-limit state
  server.js       # HTTP dispatch + error helpers (extended with comment routes)
test/
  posts.test.js   # existing (unchanged)
  comments.test.js  # new — covers T-1 through T-17
```

URL surface (not an architectural invariant, but listed to prevent divergence across server.js and the test file):

```
GET    /posts/:postId/comments            → list comments for post
POST   /posts/:postId/comments            → create comment
PATCH  /posts/:postId/comments/:id        → edit comment body
DELETE /posts/:postId/comments/:id        → soft-delete comment
```

## Capability → Architecture Map

| FR / Decision | Lives in | Governed by |
| --- | --- | --- |
| FR-1 Create comment | `comments.js` (logic) + `server.js` (POST handler) | AD-1, AD-2, AD-4, AD-5, AD-6 |
| FR-2 Edit comment | `comments.js` (logic) + `server.js` (PATCH handler) | AD-1, AD-2, AD-3, AD-6 |
| FR-3 Soft-delete | `comments.js` (logic) + `server.js` (DELETE handler) | AD-1, AD-2 |
| FR-4 Retrieve | `comments.js` (query) + `server.js` (GET handler) | AD-1, AD-2 |
| FR-5 HTML escaping | `comments.js` — `htmlEscape()` | AD-4 |
| D-4 Rate limit | `comments.js` — `rateLimitStore` + inline check | AD-5 |

## Deferred

- **URL path format**: `/posts/:postId/comments[/:id]` is the obvious nested-resource choice and consistent with the existing `/posts/:id` pattern — no architectural decision needed.
- **Router extraction**: deferred until server.js exceeds ~5 route branches; a plain dispatch-table object is the next step if needed.
- **Clock injection / test doubles for time**: direct store mutation (AD-8) is sufficient at this scope; a clock abstraction would be warranted if the system grew multiple time-dependent modules.
- **Operational envelope**: not applicable — this is a local test fixture with no deployment, environments, or infra story.
