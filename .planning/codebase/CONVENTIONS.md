# Coding Conventions

**Analysis Date:** 2026-07-01

## Naming Patterns

**Files:**
- Lowercase with `.js` extension for source files: `posts.js`, `server.js`
- Test files use `.test.js` suffix: `posts.test.js`

**Functions:**
- camelCase for function names
- Example: `notFound()` in `src/server.js`
- Descriptive names indicating purpose

**Variables:**
- camelCase for variable and constant names
- Example: `posts`, `server`, `port`, `match` in `src/server.js`
- Object properties use camelCase: `id`, `slug`, `title`, `contentHtml` in `src/posts.js`

**Types:**
- No TypeScript used; plain JavaScript with implicit typing

## Code Style

**Formatting:**
- No linting or formatting tool configured
- 2-space indentation observed across all files
- Consistent use of semicolons

**Linting:**
- None detected - no `.eslintrc`, `.prettier`, or similar configuration files

## Import Organization

**Order:**
1. Node.js built-in modules (`http`, `node:test`, `node:assert`)
2. Local modules (relative imports like `./posts`, `../src/server`)

**Path Aliases:**
- None used; straightforward relative paths only

## Error Handling

**Patterns:**
- HTTP status codes for errors rather than exceptions
- Example: `notFound()` function in `src/server.js` sets 404 status and JSON error response
- No try-catch blocks observed
- No custom error classes

**HTTP Response Pattern:**
```javascript
function notFound(res) {
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
}
```

## Logging

**Framework:** `console.log` only

**Patterns:**
- Minimal logging: server startup message in `src/server.js`
- Example: `console.log("fixture-blog on :3000")`

## Comments

**When to Comment:**
- None observed in source code
- Test naming is self-documenting (Portuguese descriptions in test names)

**JSDoc/TSDoc:**
- None used

## Function Design

**Size:** Compact, single-responsibility functions

**Parameters:** Minimal parameter passing; reliance on closure for HTTP response objects

**Return Values:**
- HTTP endpoints use `return` to exit early after writing response
- Regular functions return values (implicitly undefined for side-effect functions)

## Module Design

**Exports:**
- CommonJS exports via `module.exports = { name }`
- Example: `module.exports = { posts }` in `src/posts.js`
- Example: `module.exports = { server }` in `src/server.js`

**Barrel Files:**
- None used

## Async Patterns

- Promise-based for HTTP requests in tests
- No async/await syntax; traditional Promise chaining with `.then()` implicit in callback pattern
- Early return pattern for routing in `src/server.js` lines 13, 21, 23

## Request Routing

**URL Pattern Matching:**
- Regular expressions for dynamic routes: `/^\/posts\/([^/]+)$/` in `src/server.js:15`
- Manual URL matching rather than routing framework

---

*Convention analysis: 2026-07-01*
