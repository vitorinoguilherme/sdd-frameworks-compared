const comments = new Map();
const rateLimitStore = new Map();
let nextId = 1;

function htmlEscape(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function createComment(postId, posts, name, body, parentId, ip) {
  if (!posts.find((p) => p.id === postId)) {
    return { ok: false, status: 404 };
  }

  const now = Date.now();
  const existing = rateLimitStore.get(ip);
  if (!existing || now - existing.windowStart >= 900_000) {
    rateLimitStore.set(ip, { count: 1, windowStart: now });
  } else if (existing.count >= 5) {
    return { ok: false, status: 429 };
  } else {
    existing.count++;
  }

  if (typeof name !== "string" || name.length < 1 || name.length > 100) {
    return { ok: false, status: 400 };
  }
  if (typeof body !== "string" || body.length < 1 || body.length > 1000) {
    return { ok: false, status: 400 };
  }

  if (parentId != null) {
    const parent = comments.get(String(parentId));
    if (!parent || parent.postId !== postId) {
      return { ok: false, status: 400 };
    }
    if (parent.parentId !== null) {
      return { ok: false, status: 400 };
    }
  }

  const id = String(nextId++);
  const record = {
    id,
    postId,
    parentId: parentId != null ? String(parentId) : null,
    name: htmlEscape(name),
    body: htmlEscape(body),
    createdAt: Date.now(),
    edited: false,
    updatedAt: null,
    deleted: false,
  };

  comments.set(id, record);
  return { ok: true, status: 201, data: record };
}

function editComment(id, newBody) {
  const record = comments.get(String(id));
  if (!record) {
    return { ok: false, status: 404 };
  }
  if (record.deleted) {
    return { ok: false, status: 404 };
  }
  if (Date.now() - record.createdAt >= 900_000) {
    return { ok: false, status: 403 };
  }
  if (typeof newBody !== "string" || newBody.length < 1 || newBody.length > 1000) {
    return { ok: false, status: 400 };
  }
  record.body = htmlEscape(newBody);
  record.edited = true;
  record.updatedAt = Date.now();
  return { ok: true, status: 200, data: record };
}

function deleteComment(id) {
  const record = comments.get(String(id));
  if (!record) {
    return { ok: false, status: 404 };
  }
  if (record.deleted) {
    return { ok: true, status: 200 };
  }
  record.body = "[deleted]";
  record.deleted = true;
  return { ok: true, status: 200 };
}

function getCommentsForPost(postId) {
  return [...comments.values()]
    .filter((c) => c.postId === postId)
    .sort((a, b) => a.createdAt - b.createdAt);
}

function resetComments() {
  comments.clear();
}

function resetRateLimit() {
  rateLimitStore.clear();
}

module.exports = {
  comments,
  rateLimitStore,
  createComment,
  editComment,
  deleteComment,
  getCommentsForPost,
  resetComments,
  resetRateLimit,
};
