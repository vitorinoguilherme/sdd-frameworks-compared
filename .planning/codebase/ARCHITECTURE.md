<!-- refreshed: 2026-07-01 -->
# Architecture

**Analysis Date:** 2026-07-01

## System Overview

```text
┌─────────────────────────────────────────────────────────────┐
│                    HTTP Server Layer                         │
│                  `src/server.js`                             │
│                                                               │
│  Routes:  GET /posts        GET /posts/:id                  │
└────────┬────────────────────────────┬───────────────────────┘
         │                             │
         ▼                             ▼
┌─────────────────────────────────────────────────────────────┐
│                     Data Access Layer                        │
│                   `src/posts.js`                             │
│                                                               │
│  Exports: static posts array                                 │
└─────────────────────────────────────────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| HTTP Server | Request routing, response formatting, error handling | `src/server.js` |
| Posts Data | Static blog post storage, exports data module | `src/posts.js` |
| Integration Tests | Verify HTTP endpoints work correctly | `test/posts.test.js` |

## Pattern Overview

**Overall:** Simple REST API using Node.js built-in HTTP module

**Key Characteristics:**
- Lightweight, zero-dependency HTTP server
- CommonJS module system
- Stateless request handling
- In-memory data storage
- Direct regex-based route matching

## Layers

**HTTP Server Layer:**
- Purpose: Handle incoming HTTP requests and route them to appropriate handlers
- Location: `src/server.js`
- Contains: Request handler function, route matching logic, response formatting
- Depends on: posts data module (`src/posts.js`)
- Used by: Client making HTTP requests to :3000

**Data Access Layer:**
- Purpose: Provide blog post data as a static, exportable module
- Location: `src/posts.js`
- Contains: Array of post objects with id, slug, title, contentHtml
- Depends on: Nothing
- Used by: HTTP server layer

## Data Flow

### Primary Request Path: GET /posts/:id

1. HTTP request received at listener (`src/server.js:9`)
2. URL matched against pattern `/posts/([^/]+)` (`src/server.js:15`)
3. Post looked up by ID in posts array (`src/server.js:17`)
4. If found: 200 response with JSON post object (`src/server.js:19-20`)
5. If not found: 404 response with error message (`src/server.js:18`)

### Secondary Request Path: GET /posts

1. HTTP request received at listener (`src/server.js:9`)
2. URL matched against exact `/posts` path (`src/server.js:10`)
3. All posts array returned as JSON (`src/server.js:12`)

### Error Path: Unknown Route

1. Request does not match any known route
2. 404 response sent via `notFound()` helper (`src/server.js:4-7`)

**State Management:**
- Stateless HTTP server — no request state persisted between calls
- Posts data is read-only, loaded once at module initialization
- Server state is HTTP listener object, not request data

## Key Abstractions

**Posts Resource:**
- Purpose: Represent a blog post with id, slug, title, and rendered HTML content
- Examples: `src/posts.js`
- Pattern: Simple object literal with properties; no class/prototype structure

**HTTP Request Handler:**
- Purpose: Route incoming requests to appropriate response generators
- Examples: `src/server.js:9-24`
- Pattern: Function-based middleware inline within request listener

## Entry Points

**HTTP Server:**
- Location: `src/server.js`
- Triggers: `npm start` or `node src/server.js`
- Responsibilities: Create HTTP server, listen on port 3000, handle all incoming requests

**Module Export:**
- Location: `src/server.js:30`
- Triggers: `require('./src/server')` from test files or other modules
- Responsibilities: Export server instance for programmatic use and testing

## Architectural Constraints

- **Threading:** Single-threaded event loop (Node.js default). All request handling occurs sequentially in the event loop. Async operations use callbacks/promises.
- **Global state:** None. The posts array is immutable after initialization. No module-level singletons or shared mutable state.
- **Circular imports:** None detected. Linear dependency: tests → server → posts.
- **Routing:** Manual regex matching in request handler. No routing framework, all routes handled in single if-else chain.
- **Data persistence:** None. All data is in-memory and lost on server restart. No database or file I/O.

## Anti-Patterns

### Hardcoded Data in Module

**What happens:** Blog posts are hardcoded as a static array in `src/posts.js`, not loaded from database or file.

**Why it's wrong:** Makes testing difficult without mocking, prevents production use, doesn't scale to real data, no way to add/edit posts without code changes.

**Do this instead:** Load posts from a database (e.g., SQLite, PostgreSQL) or file system (e.g., markdown files). Create a `PostsRepository` or `PostsService` layer that abstracts data loading, allowing for testable, production-ready data access.

### Test-Only Exports in Server

**What happens:** Server exports the `http.Server` instance (`src/server.js:30`) primarily to support testing, not for architectural reasons.

**Why it's wrong:** Couples server startup logic to test infrastructure; makes the module interface misleading (exports thing only tests need).

**Do this instead:** Create separate startup logic (`if (require.main === module)`) that runs when file is executed directly, and keep module exports focused on actual production use cases. For testing, use a factory function that creates a server instance.

## Error Handling

**Strategy:** Synchronous response generation with explicit status codes

**Patterns:**
- 404 errors handled via `notFound()` helper that sends JSON error response
- All responses use explicit `res.writeHead()` with status code and headers
- No try-catch or error event handlers — errors in route matching cause 404 fallthrough

## Cross-Cutting Concerns

**Logging:** None. No structured logging or logging middleware.

**Validation:** None. POST requests not implemented, so no input validation needed. Route paths validated via regex matching.

**Authentication:** None. No authentication or authorization implemented. All endpoints public.

---

*Architecture analysis: 2026-07-01*
