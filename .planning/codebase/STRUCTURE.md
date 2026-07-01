# Codebase Structure

**Analysis Date:** 2026-07-01

## Directory Layout

```
fixture-blog/
├── src/                    # Server and data modules
│   ├── server.js          # HTTP server and request router
│   └── posts.js           # Static blog post data
├── test/                  # Integration tests
│   └── posts.test.js      # HTTP endpoint tests
├── package.json           # Project metadata and scripts
└── README.md              # Project documentation
```

## Directory Purposes

**`src/`:**
- Purpose: Application source code — server startup, routing, data access
- Contains: HTTP server implementation, data modules
- Key files: `server.js` (entry point), `posts.js` (data)

**`test/`:**
- Purpose: Integration tests for HTTP endpoints
- Contains: Test suites using Node.js built-in test runner
- Key files: `posts.test.js` (endpoint tests)

## Key File Locations

**Entry Points:**
- `src/server.js`: Main HTTP server. Run via `npm start` or `node src/server.js`. Listens on port 3000.

**Configuration:**
- `package.json`: Project metadata, dependencies (none), npm scripts

**Core Logic:**
- `src/server.js`: HTTP request handler, route matching (lines 9-24), request dispatcher
- `src/posts.js`: Static posts array, module exports

**Testing:**
- `test/posts.test.js`: Integration tests using Node.js test runner. Tests GET /posts/1 and GET /posts/999 endpoints.

## Naming Conventions

**Files:**
- `*.js`: CommonJS modules using lowercase with `.js` extension
- Entry point: `server.js` (describes what it does)
- Data: `posts.js` (describes data entity)
- Tests: `*.test.js` (test files suffixed with `.test`)

**Directories:**
- `src/`: Source code directory
- `test/`: Test code directory

**Functions:**
- `notFound()`: Utility function for 404 responses (camelCase)
- Request handler: Anonymous inline function passed to `http.createServer()`

**Variables:**
- `posts`: Array of post objects (camelCase, plural)
- `server`: HTTP server instance (camelCase)
- `res`, `req`: Request/response objects (abbreviated, lowercase)

**Types/Objects:**
- Post object shape: `{ id, slug, title, contentHtml }` (camelCase properties)

## Where to Add New Code

**New Endpoint:**
- Add route matching condition in `src/server.js` request handler (around line 10-22)
- Follow pattern: check method and path, then handle response
- Export data from `src/posts.js` or create new data module

**New Data Module:**
- Create new `.js` file in `src/` directory
- Export data or functions as CommonJS: `module.exports = { ... }`
- Import in `src/server.js` with `const { ... } = require('./...')`

**New Test:**
- Add test function in `test/posts.test.js` using Node's `test()` function
- Follow existing pattern: start server on random port, make HTTP request, assert status code, close server
- Use `assert.strictEqual()` for comparisons

**Utilities/Helpers:**
- Place in `src/` alongside server and data modules
- Export as CommonJS module
- Import where needed

## Special Directories

**`.git/`:**
- Purpose: Git repository metadata
- Generated: Yes (git-managed)
- Committed: No (git internal)

**`node_modules/` (if created):**
- Purpose: Installed dependencies
- Generated: Yes (npm install)
- Committed: No (gitignored by default)

## Module Export Patterns

**Server Module:**
- Exports: `{ server }` — the HTTP server instance
- Usage: `const { server } = require('./src/server')`

**Data Module:**
- Exports: `{ posts }` — array of post objects
- Usage: `const { posts } = require('./src/posts')`

**Test Module:**
- No exports; runs test suites via `node --test`
- Tests are side-effects of module loading

---

*Structure analysis: 2026-07-01*
