# Technology Stack

**Analysis Date:** 2026-07-01

## Languages

**Primary:**
- JavaScript (Node.js CommonJS) - All application code

## Runtime

**Environment:**
- Node.js 24.15.0 (or compatible)

**Package Manager:**
- npm 11.12.1
- Lockfile: Not present (no external dependencies)

## Frameworks

**Core:**
- Node.js built-in `http` module - HTTP server implementation (`src/server.js`)

**Testing:**
- Node.js built-in `node:test` - Test runner (`test/posts.test.js`)
- Node.js built-in `node:assert` - Assertion library

**Build/Dev:**
- None - Direct Node.js execution

## Key Dependencies

**Critical:**
- None - Project uses only Node.js built-in modules

**Infrastructure:**
- None - No external packages

## Configuration

**Environment:**
- Application listens on hardcoded port 3000
- No environment variables currently required
- No .env file or configuration system

**Build:**
- No build configuration - Direct CommonJS execution

## Platform Requirements

**Development:**
- Node.js 18+ (uses `node:test` and `node:assert` which require Node 18+)
- npm for running scripts

**Production:**
- Node.js 18+ runtime
- No container or deployment configuration files present

---

*Stack analysis: 2026-07-01*
