const { posts } = require("./posts");

const comments = new Map();
const rateLimits = new Map();

const CHAR_LIMIT = 2000;
const EDIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_COUNT = 10;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

class CommentError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function nextId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function stripHtml(text) {
  return text.replace(/<[^>]*>/g, "");
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = rateLimits.get(ip);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateLimits.set(ip, { count: 1, windowStart: now });
    return { allowed: true };
  }
  if (entry.count >= RATE_LIMIT_COUNT) {
    return { allowed: false };
  }
  entry.count++;
  return { allowed: true };
}

function createComment({ postId, author, text, parentId = null, ip = "unknown" }) {
  if (!author || !text) {
    throw new CommentError("author and text are required", 400);
  }

  const post = posts.find((p) => p.id === postId);
  if (!post) {
    throw new CommentError("post not found", 404);
  }

  const safeText = stripHtml(text);
  if (safeText.length === 0) {
    throw new CommentError("text must not be empty after stripping markup", 400);
  }
  if (safeText.length > CHAR_LIMIT) {
    throw new CommentError(`text must not exceed ${CHAR_LIMIT} characters`, 400);
  }

  if (parentId !== null) {
    const parent = comments.get(parentId);
    if (!parent) {
      throw new CommentError("parent comment not found", 400);
    }
    if (parent.parentId !== null) {
      throw new CommentError("replies cannot be nested more than one level deep", 400);
    }
    if (parent.postId !== postId) {
      throw new CommentError("parent comment belongs to a different post", 400);
    }
  }

  const { allowed } = checkRateLimit(ip);
  if (!allowed) {
    throw new CommentError("rate limit exceeded", 429);
  }

  const now = new Date().toISOString();
  const comment = {
    id: nextId(),
    postId,
    parentId,
    author,
    text: safeText,
    deleted: false,
    edited: false,
    createdAt: now,
    updatedAt: now,
  };

  comments.set(comment.id, comment);
  return comment;
}

function getComments(postId) {
  const post = posts.find((p) => p.id === postId);
  if (!post) {
    throw new CommentError("post not found", 404);
  }
  return Array.from(comments.values())
    .filter((c) => c.postId === postId)
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
}

function editComment(commentId, newText) {
  const comment = comments.get(commentId);
  if (!comment) {
    throw new CommentError("comment not found", 404);
  }
  if (comment.deleted) {
    throw new CommentError("cannot edit a deleted comment", 403);
  }
  if (Date.now() - new Date(comment.createdAt).getTime() > EDIT_WINDOW_MS) {
    throw new CommentError("edit window has closed", 403);
  }
  if (!newText) {
    throw new CommentError("text is required", 400);
  }
  const safeText = stripHtml(newText);
  if (safeText.length === 0) {
    throw new CommentError("text must not be empty after stripping markup", 400);
  }
  if (safeText.length > CHAR_LIMIT) {
    throw new CommentError(`text must not exceed ${CHAR_LIMIT} characters`, 400);
  }

  comment.text = safeText;
  comment.edited = true;
  comment.updatedAt = new Date().toISOString();
  return comment;
}

function deleteComment(commentId) {
  const comment = comments.get(commentId);
  if (!comment) {
    throw new CommentError("comment not found", 404);
  }
  comment.text = null;
  comment.deleted = true;
  comment.updatedAt = new Date().toISOString();
  return comment;
}

function _reset() {
  comments.clear();
  rateLimits.clear();
}

function _backdateComment(commentId, msAgo) {
  const c = comments.get(commentId);
  if (c) {
    c.createdAt = new Date(Date.now() - msAgo).toISOString();
  }
}

module.exports = {
  createComment,
  getComments,
  editComment,
  deleteComment,
  checkRateLimit,
  _reset,
  _backdateComment,
};
