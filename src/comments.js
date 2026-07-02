const CHAR_LIMIT = 2000;
const EDIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_COUNT = 5;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

const comments = [];
let nextId = 1;
const ipTimestamps = new Map();

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function checkRateLimit(ip) {
  const now = Date.now();
  const prev = (ipTimestamps.get(ip) || []).filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS
  );
  if (prev.length >= RATE_LIMIT_COUNT) return false;
  prev.push(now);
  ipTimestamps.set(ip, prev);
  return true;
}

function serialize(c) {
  return {
    id: c.id,
    postId: c.postId,
    parentId: c.parentId,
    name: c.deletedAt ? null : c.name,
    text: c.deletedAt ? null : c.text,
    edited: c.edited,
    deleted: !!c.deletedAt,
    createdAt: c.createdAt,
  };
}

function createComment({ postId, name, text, parentId = null, ip = "0.0.0.0" }) {
  if (!name || !String(name).trim())
    throw { status: 400, message: "name is required" };
  if (!text || !String(text).trim())
    throw { status: 400, message: "text is required" };
  if (String(text).length > CHAR_LIMIT)
    throw { status: 400, message: `text exceeds ${CHAR_LIMIT} character limit` };
  if (!checkRateLimit(ip))
    throw { status: 429, message: "rate limit exceeded" };

  const comment = {
    id: String(nextId++),
    postId,
    parentId: parentId || null,
    name: escapeHtml(String(name).trim()),
    text: escapeHtml(String(text).trim()),
    edited: false,
    deletedAt: null,
    createdAt: new Date(),
  };
  comments.push(comment);
  return serialize(comment);
}

function editComment({ id, text, now = Date.now() }) {
  if (!text || !String(text).trim())
    throw { status: 400, message: "text is required" };
  if (String(text).length > CHAR_LIMIT)
    throw { status: 400, message: `text exceeds ${CHAR_LIMIT} character limit` };

  const comment = comments.find((c) => c.id === id);
  if (!comment) throw { status: 404, message: "comment not found" };
  if (comment.deletedAt) throw { status: 410, message: "comment has been deleted" };
  if (now - comment.createdAt.getTime() > EDIT_WINDOW_MS)
    throw { status: 403, message: "edit window has closed" };

  comment.text = escapeHtml(String(text).trim());
  comment.edited = true;
  return serialize(comment);
}

function deleteComment(id) {
  const comment = comments.find((c) => c.id === id);
  if (!comment) throw { status: 404, message: "comment not found" };
  if (!comment.deletedAt) comment.deletedAt = new Date();
  return serialize(comment);
}

function getCommentsForPost(postId) {
  return comments.filter((c) => c.postId === postId).map(serialize);
}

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
  CHAR_LIMIT,
  EDIT_WINDOW_MS,
  _reset,
};
