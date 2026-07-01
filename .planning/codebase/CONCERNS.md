# Codebase Concerns

**Analysis Date:** 2026-07-01

## Tech Debt

**Hardcoded port:**
- Issue: Port 3000 is hardcoded in `src/server.js` line 27 — no `PORT` env var support
- Why: Minimal fixture, no configuration system
- Impact: Can't run multiple instances or change port without editing source
- Fix approach: `server.listen(process.env.PORT || 3000, ...)`

**In-memory data store:**
- Issue: `src/posts.js` exports a static hardcoded array — no persistence layer
- Why: Fixture blog with minimal scope
- Impact: Data resets on every server restart; impossible to add, update, or delete posts at runtime; no comments can be stored without adding a data layer
- Fix approach: Replace with file-based storage or an embedded DB (e.g., SQLite via `better-sqlite3`) before implementing comments

**No data modification endpoints:**
- Issue: `src/server.js` only handles `GET /posts` and `GET /posts/:id`; no POST, PUT, DELETE routes
- Why: Read-only fixture scope
- Impact: Comments feature requires at minimum `POST /posts/:id/comments` — the entire mutation path is missing
- Fix approach: Add method routing before implementing comments

## Known Bugs

**Response body not consumed in tests:**
- Symptoms: Open connections accumulate; test runner may hang on timeout
- Trigger: Every test in `test/posts.test.js` — `http.get` callback receives `res` but never reads `res.on('data')` / `res.on('end')`
- Files: `test/posts.test.js` lines 8–13 and 19–24
- Workaround: Tests still pass because assertions run before the hang can materialize at this scale
- Root cause: Missing response body drain before `server.close()`
- Fix: Add `res.resume()` after `assert.strictEqual(res.statusCode, ...)` in both test cases

## Security Considerations

**No input validation or sanitization:**
- Risk: When comments (user-generated content) are added, unsanitized HTML in request bodies could enable XSS if rendered without escaping
- Files: `src/server.js` (any future POST handler)
- Current mitigation: None — no user input accepted yet
- Recommendations: Validate and sanitize all incoming request bodies before the comments feature ships; consider a library like `dompurify` (server-side) or plain text-only comments

**No security headers:**
- Risk: Missing `X-Content-Type-Options`, `X-Frame-Options`, `Content-Security-Policy` headers
- Files: `src/server.js` (response headers in all routes)
- Current mitigation: None
- Recommendations: Add a minimal security header set to all responses before exposing to a browser client

**No CORS configuration:**
- Risk: If a browser client calls this API, default CORS behavior will block cross-origin requests
- Files: `src/server.js`
- Current mitigation: Not an issue while run locally without a browser client
- Recommendations: Add explicit `Access-Control-Allow-Origin` header before any frontend integration

## Performance Bottlenecks

**Synchronous JSON serialization on every request:**
- Problem: `JSON.stringify(posts)` runs on every `GET /posts` with no caching
- Measurement: Negligible at fixture scale (2 posts); becomes relevant at 10k+ posts
- Cause: No response caching or pre-serialization
- Improvement path: Pre-serialize posts array once at startup for the list endpoint

## Fragile Areas

**Test server lifecycle:**
- Files: `test/posts.test.js`
- Why fragile: Each test calls `server.listen(0)` and `server.close()` independently; if a test throws before `server.close()`, the port leaks and the next `server.listen(0)` on the same instance may fail
- Common failures: `Error: listen EADDRINUSE` when running tests in rapid succession after a failure
- Safe modification: Wrap test bodies in try/finally to guarantee `server.close()` runs; or use `beforeEach`/`afterEach` with `node:test` hooks
- Test coverage: No tests for the server lifecycle itself

## Scaling Limits

**In-memory posts array:**
- Current capacity: 2 hardcoded posts
- Limit: All posts loaded into memory on require — no pagination, no lazy loading
- Symptoms at limit: Memory growth linear with post count; no practical limit at fixture scale
- Scaling path: Replace with a database query per request with `LIMIT`/`OFFSET`

## Dependencies at Risk

- None — zero external dependencies; only Node.js built-ins used

## Missing Critical Features

**Comments data model and endpoints:**
- Problem: No data structure, storage, or HTTP routes for comments
- Current workaround: N/A — feature does not exist
- Blocks: The entire comments feature
- Implementation complexity: Medium — requires data model design, POST/GET endpoints, persistence layer, and input validation

**Request body parsing:**
- Problem: No body parsing for POST/PUT requests — `req` stream must be consumed manually
- Current workaround: N/A — no POST handlers exist
- Blocks: Any write endpoint (e.g., `POST /posts/:id/comments`)
- Implementation complexity: Low — add a small body-reader utility using `req.on('data')`

## Test Coverage Gaps

**Response body not asserted:**
- What's not tested: Actual JSON content returned by any endpoint
- Risk: Server could return empty `{}` or wrong data and tests would still pass
- Priority: High — body assertions are the primary value of API tests
- Files: `test/posts.test.js`

**`GET /posts` list endpoint:**
- What's not tested: No test for the list endpoint at all
- Risk: Regressions in list behavior go undetected
- Priority: High
- Files: `test/posts.test.js`

**404 for unknown routes:**
- What's not tested: Routes other than `/posts` and `/posts/:id` (e.g., `GET /`, `POST /posts`)
- Risk: Routing logic could break for edge cases silently
- Priority: Low
- Files: `test/posts.test.js`

---

*Concerns audit: 2026-07-01*
*Update as issues are fixed or new ones discovered*
