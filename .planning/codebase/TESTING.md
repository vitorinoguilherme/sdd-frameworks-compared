# Testing Patterns

**Analysis Date:** 2026-07-01

## Test Framework

**Runner:**
- Node.js built-in test framework (node:test)
- Included in Node.js runtime, no separate installation
- Config: None required; uses default configuration

**Assertion Library:**
- Node.js built-in `node:assert` module

**Run Commands:**
```bash
npm test              # Run all tests (executes "node --test")
node --test           # Direct invocation
```

## Test File Organization

**Location:**
- Co-located in separate `test/` directory
- Source files in `src/`, tests in `test/`

**Naming:**
- Pattern: `[name].test.js`
- Example: `posts.test.js` tests functionality in `posts.js` and `server.js`

**Structure:**
```
test/
├── posts.test.js      # Integration tests for posts and server
```

## Test Structure

**Suite Organization:**
```javascript
const test = require("node:test");
const assert = require("node:assert");

test("test description", async () => {
  // test body
});
```

**Patterns:**
- Each test is a top-level call to `test()` function
- Test descriptions are descriptive strings (in Portuguese for this project)
- Async test functions using Promise-based patterns
- No setup/teardown hooks observed

## Mocking

**Framework:** None

**Patterns:**
- No mocking library used (no jest.mock, sinon, etc.)
- Real HTTP server instantiated in each test

**What to Mock:**
- Currently nothing is mocked; integration testing approach with real instances

**What NOT to Mock:**
- Server instances are real, not mocked
- HTTP responses are real network calls to localhost

## Fixtures and Factories

**Test Data:**
- None observed
- Uses hardcoded test IDs ("1", "999") directly in test assertions
- Post data defined in `src/posts.js` is used as-is

**Location:**
- No fixtures directory
- Data sourced directly from `src/posts.js`

## Server Lifecycle in Tests

**Setup Pattern:**
```javascript
server.listen(0);  // Listen on random available port
const port = server.address().port;
```

**Teardown Pattern:**
```javascript
server.close();  // Close after test completes
```

**Dynamic Ports:**
- Binds to port 0 to get random available port
- Prevents port conflicts when running multiple tests

## Coverage

**Requirements:** None enforced

**View Coverage:**
- Not configured; no coverage reporting set up

## Test Types

**Unit Tests:**
- Not present
- No isolated function-level tests

**Integration Tests:**
- Primary test type in `test/posts.test.js`
- Tests HTTP endpoints with real server instance
- Examples:
  - `GET /posts/1 retorna o post existente` - successful retrieval
  - `GET /posts/999 retorna 404` - error handling

**E2E Tests:**
- Not used

## Common Patterns

**Async Testing:**
```javascript
test("GET /posts/1 retorna o post existente", async () => {
  server.listen(0);
  const port = server.address().port;
  const res = await new Promise((resolve) => {
    http.get(`http://localhost:${port}/posts/1`, resolve);
  });
  assert.strictEqual(res.statusCode, 200);
  server.close();
});
```

**Assertion Pattern:**
- Uses `assert.strictEqual()` for comparing values
- Example: `assert.strictEqual(res.statusCode, 200)`
- Strict equality only; no other assertion methods used

**Error Testing:**
```javascript
test("GET /posts/999 retorna 404", async () => {
  // ...
  assert.strictEqual(res.statusCode, 404);
  // ...
});
```

## Limitations & Gaps

- No response body validation (only status codes checked)
- No response header validation
- No error message testing
- Server not cleaned up if assertion fails (potential resource leak)
- No before/after hooks for test isolation
- No parallel test execution

---

*Testing analysis: 2026-07-01*
