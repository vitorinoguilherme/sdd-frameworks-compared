# Quickstart: Blog Comment System Validation

**Date**: 2026-07-02
**Feature**: `specs/001-blog-comments/`

This guide shows how to validate the comment system end-to-end once the
implementation is complete. Use it to confirm the feature works before marking
tasks done.

---

## Prerequisites

- Node.js v18+ installed
- Repository cloned; working directory is the repository root
- No additional npm install required (zero external dependencies)

---

## 1. Run the Test Suite

All mandatory acceptance scenarios are encoded as tests in `test/comments.test.js`.

```bash
npm test
```

Expected output: all tests pass, including:

- valid comment creation (top-level and reply)
- HTML/script injection in text and authorName → markup neutralised
- edit within 15-minute window → `isEdited: true`
- edit outside 15-minute window → non-2xx rejection, comment unchanged
- soft delete → `text: null`, `deletedAt` set, `authorName` retained
- thread preserved after parent soft-delete → reply still accessible via GET
- rate limit → 6th POST from same IP within 60 s → 429

---

## 2. Manual Smoke Test (Server Running)

Start the server:

```bash
npm start
# fixture-blog on :3000
```

### 2a. Create a comment

```bash
curl -s -X POST http://localhost:3000/posts/1/comments \
  -H 'Content-Type: application/json' \
  -d '{"authorName":"Alice","text":"Hello world","parentId":null}' | jq .
```

Expected: `201` with comment object, `id: "1"`, `text: "Hello world"`.

### 2b. List comments

```bash
curl -s http://localhost:3000/posts/1/comments | jq .
```

Expected: array containing the comment created above.

### 2c. Verify HTML is stripped

```bash
curl -s -X POST http://localhost:3000/posts/1/comments \
  -H 'Content-Type: application/json' \
  -d '{"authorName":"<b>Bob</b>","text":"<script>alert(1)</script>Hi"}' | jq .
```

Expected: `authorName: "Bob"`, `text: "Hi"` — no HTML in stored or returned values.

### 2d. Edit within window

```bash
# Use the ID returned from step 2a ("1")
curl -s -X PATCH http://localhost:3000/posts/1/comments/1 \
  -H 'Content-Type: application/json' \
  -d '{"text":"Updated text"}' | jq .
```

Expected: `200` with `isEdited: true`, `editedAt` set, `text: "Updated text"`.

### 2e. Soft delete

```bash
curl -s -X DELETE http://localhost:3000/posts/1/comments/1 -o /dev/null -w "%{http_code}\n"
```

Expected: `204`.

### 2f. Confirm tombstone visible

```bash
curl -s http://localhost:3000/posts/1/comments | jq .
```

Expected: comment `"1"` still present, `text: null`, `deletedAt` set,
`authorName: "Alice"` retained.

### 2g. Rate limit

```bash
for i in $(seq 1 6); do
  curl -s -o /dev/null -w "%{http_code}\n" \
    -X POST http://localhost:3000/posts/1/comments \
    -H 'Content-Type: application/json' \
    -d "{\"authorName\":\"User\",\"text\":\"Comment $i\"}"
done
```

Expected: first 5 return `201`, 6th returns `429`.

---

## 3. Verify Existing Tests Still Pass

The comment system MUST NOT break the existing post routes:

```bash
npm test
```

`test/posts.test.js` must still pass alongside `test/comments.test.js`.

---

## References

- API contract: [`contracts/comments-api.md`](contracts/comments-api.md)
- Data model: [`data-model.md`](data-model.md)
- Spec: [`spec.md`](spec.md)
