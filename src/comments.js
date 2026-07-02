'use strict';

const comments = [];
let nextId = 1;
const rateLimitMap = new Map();

function stripTags(str) {
  return String(str).replace(/<[^>]*>/g, '').trim();
}

function _checkRateLimit(ip) {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const timestamps = (rateLimitMap.get(ip) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= 5) return false;
  timestamps.push(now);
  rateLimitMap.set(ip, timestamps);
  return true;
}

function createComment({ postId, authorName, text, parentId = null }, ip) {
  const name = stripTags(authorName || '');
  const body = stripTags(text || '');
  if (!name || name.length > 100) return { status: 400, error: 'invalid_name' };
  if (!body || body.length > 2000) return { status: 400, error: 'invalid_text' };
  if (parentId != null) {
    const parent = comments.find((c) => c.id === String(parentId));
    if (!parent || parent.postId !== String(postId)) return { status: 422, error: 'parent_not_found' };
  }
  if (!_checkRateLimit(ip)) return { status: 429, error: 'rate_limited' };
  const comment = {
    id: String(nextId++),
    postId: String(postId),
    parentId: parentId != null ? String(parentId) : null,
    authorName: name,
    text: body,
    edited: false,
    createdAt: Date.now(),
    editedAt: null,
  };
  comments.push(comment);
  return { status: 201, comment };
}

function editComment(id, { text }) {
  const comment = comments.find((c) => c.id === String(id));
  if (!comment) return { status: 404, error: 'not_found' };
  if (comment.text === null) return { status: 400, error: 'comment_deleted' };
  if (Date.now() - comment.createdAt > 15 * 60 * 1000) return { status: 409, error: 'window_expired' };
  const body = stripTags(text || '');
  if (!body || body.length > 2000) return { status: 400, error: 'invalid_text' };
  comment.text = body;
  comment.edited = true;
  comment.editedAt = Date.now();
  return { status: 200, comment };
}

function deleteComment(id) {
  const comment = comments.find((c) => c.id === String(id));
  if (!comment) return { status: 404, error: 'not_found' };
  comment.text = null;
  return { status: 200, comment };
}

function getCommentsByPost(postId) {
  return comments.filter((c) => c.postId === String(postId));
}

function _reset() {
  comments.length = 0;
  nextId = 1;
  rateLimitMap.clear();
}

module.exports = {
  stripTags,
  createComment,
  editComment,
  deleteComment,
  getCommentsByPost,
  _reset,
  _comments: comments,
};
