// In-memory comment store. Replace with a DB layer when persistence is needed.
const comments = [];
let nextId = 1;

// Decisions (see DECISIONS.md):
const EDIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const MAX_BODY_LENGTH = 2000;          // characters
const RATE_LIMIT_MAX = 5;              // comments per IP
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // per minute

// Tracks per-IP submission timestamps for rate limiting.
const ipTimestamps = new Map();

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function checkRateLimit(ip) {
  const now = Date.now();
  const times = (ipTimestamps.get(ip) || []).filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS
  );
  if (times.length >= RATE_LIMIT_MAX) return false;
  times.push(now);
  ipTimestamps.set(ip, times);
  return true;
}

function createComment({ postId, authorName, body, parentId = null, ip = "unknown", _now = Date.now() }) {
  if (!postId || typeof postId !== "string") {
    return { error: "postId is required", status: 400 };
  }
  if (!authorName || typeof authorName !== "string" || !authorName.trim()) {
    return { error: "authorName is required", status: 400 };
  }
  if (!body || typeof body !== "string" || !body.trim()) {
    return { error: "body is required", status: 400 };
  }
  if (body.length > MAX_BODY_LENGTH) {
    return { error: `body exceeds ${MAX_BODY_LENGTH} characters`, status: 400 };
  }
  if (parentId !== null) {
    const parent = comments.find((c) => c.id === parentId);
    if (!parent) return { error: "parent comment not found", status: 404 };
    if (parent.parentId !== null) {
      return { error: "deep nesting not allowed", status: 400 };
    }
  }
  if (!checkRateLimit(ip)) {
    return { error: "rate limit exceeded", status: 429 };
  }
  const comment = {
    id: String(nextId++),
    postId,
    parentId,
    authorName: authorName.trim(),
    body: escapeHtml(body.trim()),
    deleted: false,
    edited: false,
    createdAt: _now,
    updatedAt: _now,
  };
  comments.push(comment);
  return { comment, status: 201 };
}

function editComment({ id, body, _now = Date.now() }) {
  const comment = comments.find((c) => c.id === id);
  if (!comment) return { error: "comment not found", status: 404 };
  if (comment.deleted) return { error: "cannot edit a deleted comment", status: 410 };
  if (_now - comment.createdAt >= EDIT_WINDOW_MS) {
    return { error: "edit window has closed", status: 403 };
  }
  if (!body || typeof body !== "string" || !body.trim()) {
    return { error: "body is required", status: 400 };
  }
  if (body.length > MAX_BODY_LENGTH) {
    return { error: `body exceeds ${MAX_BODY_LENGTH} characters`, status: 400 };
  }
  comment.body = escapeHtml(body.trim());
  comment.edited = true;
  comment.updatedAt = _now;
  return { comment, status: 200 };
}

function deleteComment({ id }) {
  const comment = comments.find((c) => c.id === id);
  if (!comment) return { error: "comment not found", status: 404 };
  if (comment.deleted) return { error: "already deleted", status: 410 };
  comment.deleted = true;
  comment.body = "";
  return { comment, status: 200 };
}

function getCommentsForPost(postId) {
  return comments
    .filter((c) => c.postId === postId)
    .map((c) => ({
      id: c.id,
      postId: c.postId,
      parentId: c.parentId,
      authorName: c.deleted ? null : c.authorName,
      body: c.deleted ? null : c.body,
      deleted: c.deleted,
      edited: c.edited,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));
}

// Exposed for tests to reset state between runs.
function _reset() {
  comments.length = 0;
  nextId = 1;
  ipTimestamps.clear();
}

module.exports = {
  createComment,
  editComment,
  deleteComment,
  getCommentsForPost,
  EDIT_WINDOW_MS,
  MAX_BODY_LENGTH,
  _reset,
};
