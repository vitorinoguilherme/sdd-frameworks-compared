const { posts } = require('./posts');
const { stripHtml } = require('./sanitize');

let nextId = 1;
const comments = [];
const rateLimits = {};

const EDIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_TEXT_LEN = 2000;
const MAX_NAME_LEN = 100;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      try { resolve(JSON.parse(data)); }
      catch (e) { resolve({}); }
    });
    req.on('error', reject);
  });
}

function checkRateLimit(ip) {
  const now = Date.now();
  const window = (rateLimits[ip] || []).filter(t => now - t < RATE_LIMIT_WINDOW_MS);
  rateLimits[ip] = window;
  if (window.length >= RATE_LIMIT_MAX) return false;
  rateLimits[ip].push(now);
  return true;
}

function createComment({ postId, parentId, authorName, text, ip }) {
  if (!posts.find(p => p.id === postId)) throw httpError(404, 'post not found');

  const cleanName = stripHtml((authorName || '').trim());
  const cleanText = stripHtml((text || '').trim());

  if (!cleanName) throw httpError(422, 'authorName is required');
  if (cleanName.length > MAX_NAME_LEN) throw httpError(422, 'authorName too long');
  if (!cleanText) throw httpError(422, 'text is required');
  if (cleanText.length > MAX_TEXT_LEN) throw httpError(422, 'text too long');

  if (parentId != null) {
    const parent = comments.find(c => c.id === parentId);
    if (!parent || parent.postId !== postId) throw httpError(422, 'parent comment not found');
    if (parent.parentId != null) throw httpError(422, 'replies to replies not allowed');
  }

  if (!checkRateLimit(ip)) throw httpError(429, 'rate limit exceeded');

  const comment = {
    id: String(nextId++),
    postId,
    parentId: parentId != null ? parentId : null,
    authorName: cleanName,
    text: cleanText,
    isEdited: false,
    createdAt: Date.now(),
    editedAt: null,
    deletedAt: null,
  };
  comments.push(comment);
  return comment;
}

function listComments(postId) {
  if (!posts.find(p => p.id === postId)) throw httpError(404, 'post not found');
  return comments
    .filter(c => c.postId === postId)
    .sort((a, b) => a.createdAt - b.createdAt);
}

function editComment(commentId, { text }) {
  const comment = comments.find(c => c.id === commentId);
  if (!comment || comment.deletedAt != null) throw httpError(404, 'comment not found');
  if (Date.now() - comment.createdAt > EDIT_WINDOW_MS) throw httpError(422, 'edit window has expired');

  const cleanText = stripHtml((text || '').trim());
  if (!cleanText) throw httpError(422, 'text is required');
  if (cleanText.length > MAX_TEXT_LEN) throw httpError(422, 'text too long');

  comment.text = cleanText;
  comment.isEdited = true;
  comment.editedAt = Date.now();
  return comment;
}

function deleteComment(commentId) {
  const comment = comments.find(c => c.id === commentId);
  if (!comment || comment.deletedAt != null) throw httpError(404, 'comment not found');
  comment.text = null;
  comment.deletedAt = Date.now();
}

function _reset() {
  comments.length = 0;
  nextId = 1;
  Object.keys(rateLimits).forEach(k => delete rateLimits[k]);
}

module.exports = {
  comments,
  parseBody,
  checkRateLimit,
  createComment,
  listComments,
  editComment,
  deleteComment,
  _reset,
};
