# API Contract: Comments

**Date**: 2026-07-02
**Feature**: `specs/001-blog-comments/`
**Base URL**: `http://localhost:3000`
**Content-Type**: `application/json` (all requests and responses)

---

## Comment Object (response shape)

```json
{
  "id": "1",
  "postId": "1",
  "parentId": null,
  "authorName": "Alice",
  "text": "Great post!",
  "isEdited": false,
  "createdAt": 1751400000000,
  "editedAt": null,
  "deletedAt": null
}
```

**Tombstone** (soft-deleted comment — `text` is null, `authorName` retained):

```json
{
  "id": "3",
  "postId": "1",
  "parentId": null,
  "authorName": "Bob",
  "text": null,
  "isEdited": false,
  "createdAt": 1751400001000,
  "editedAt": null,
  "deletedAt": 1751400999000
}
```

---

## Endpoints

### GET /posts/:id/comments

List all comments for a post, ordered by `createdAt` ascending. Includes
tombstones (soft-deleted entries). Does NOT embed comments in the post response.

**Request**

```
GET /posts/1/comments
```

No body, no required headers.

**Responses**

`200 OK` — post exists (even if it has no comments):

```json
[
  {
    "id": "1",
    "postId": "1",
    "parentId": null,
    "authorName": "Alice",
    "text": "Great post!",
    "isEdited": false,
    "createdAt": 1751400000000,
    "editedAt": null,
    "deletedAt": null
  }
]
```

`404 Not Found` — post does not exist:

```json
{ "error": "not found" }
```

---

### POST /posts/:id/comments

Create a new comment (or reply) on a post.

**Request**

```
POST /posts/1/comments
Content-Type: application/json

{
  "authorName": "Alice",
  "text": "Great post!",
  "parentId": null
}
```

| Field | Required | Type | Constraints |
|-------|----------|------|-------------|
| `authorName` | Yes | string | Non-empty after trim; HTML-stripped |
| `text` | Yes | string | Non-empty after trim; HTML-stripped; max 2000 chars |
| `parentId` | No | string \| null | If set: must be a top-level comment on this post |

**Responses**

`201 Created` — comment created:

```json
{
  "id": "1",
  "postId": "1",
  "parentId": null,
  "authorName": "Alice",
  "text": "Great post!",
  "isEdited": false,
  "createdAt": 1751400000000,
  "editedAt": null,
  "deletedAt": null
}
```

`404 Not Found` — post does not exist:

```json
{ "error": "not found" }
```

`422 Unprocessable Entity` — validation failure (missing fields, empty text,
character limit exceeded, invalid parentId, depth > 1):

```json
{ "error": "text is required" }
{ "error": "text exceeds 2000 character limit" }
{ "error": "nested replies not allowed" }
{ "error": "parentId references a different post" }
```

`429 Too Many Requests` — rate limit exceeded (> 5 per IP per 60 s):

```json
{ "error": "rate limit exceeded" }
```

---

### PATCH /posts/:id/comments/:commentId

Edit the text of an existing comment. Only `text` is editable.
Must be within 15 minutes of `createdAt`. Soft-deleted comments cannot be edited.

**Request**

```
PATCH /posts/1/comments/1
Content-Type: application/json

{
  "text": "Updated comment text"
}
```

| Field | Required | Type | Constraints |
|-------|----------|------|-------------|
| `text` | Yes | string | Non-empty after trim; HTML-stripped; max 2000 chars |

**Responses**

`200 OK` — edit applied:

```json
{
  "id": "1",
  "postId": "1",
  "parentId": null,
  "authorName": "Alice",
  "text": "Updated comment text",
  "isEdited": true,
  "createdAt": 1751400000000,
  "editedAt": 1751400300000,
  "deletedAt": null
}
```

`404 Not Found` — comment does not exist or is soft-deleted:

```json
{ "error": "not found" }
```

`422 Unprocessable Entity` — edit window expired (> 15 min since `createdAt`),
empty text, or character limit exceeded:

```json
{ "error": "edit window has expired" }
{ "error": "text is required" }
{ "error": "text exceeds 2000 character limit" }
```

---

### DELETE /posts/:id/comments/:commentId

Soft-delete a comment. Sets `text = null` and `deletedAt = Date.now()`.
`authorName` is retained. The entry remains in `GET /posts/:id/comments` as
a tombstone. Replies to the deleted comment are unaffected.

**Request**

```
DELETE /posts/1/comments/1
```

No body required.

**Responses**

`204 No Content` — soft-delete applied. No response body.

`404 Not Found` — comment does not exist or is already soft-deleted:

```json
{ "error": "not found" }
```

---

## Error Response Shape

All error responses use the same envelope:

```json
{ "error": "<human-readable message>" }
```

No error codes, no stack traces, no internal state leaked in error messages.
