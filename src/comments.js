const { db } = require('./db');
const { sanitizeText } = require('./sanitize');

const MAX_TEXT_LENGTH = 1000;
const EDIT_WINDOW_MS = 15 * 60 * 1000;

function shapeComment(row) {
  return {
    id: row.id,
    post_id: row.post_id,
    parent_id: row.parent_id,
    name: row.name,
    text: row.text,
    created_at: row.created_at,
    edited: row.edited === 1,
  };
}

function createComment({ postId, parentId, name, text }) {
  if (!name || !text || !postId) {
    return { error: 'name, text, and post_id are required', status: 400 };
  }
  const cleanText = sanitizeText(text);
  const cleanName = sanitizeText(name);
  if (cleanText.length > MAX_TEXT_LENGTH) {
    return { error: `text must be ${MAX_TEXT_LENGTH} characters or fewer`, status: 400 };
  }
  if (parentId != null) {
    const parent = db.prepare('SELECT id, parent_id FROM comments WHERE id = ?').get(parentId);
    if (!parent) {
      return { error: 'parent comment not found', status: 400 };
    }
    if (parent.parent_id != null) {
      return { error: 'replies to replies are not allowed', status: 400 };
    }
  }
  const stmt = db.prepare(
    'INSERT INTO comments (post_id, parent_id, name, text) VALUES (?, ?, ?, ?)'
  );
  const result = stmt.run(String(postId), parentId ?? null, cleanName, cleanText);
  const row = db.prepare('SELECT * FROM comments WHERE id = ?').get(result.lastInsertRowid);
  return shapeComment(row);
}

function getComments(postId) {
  const rows = db.prepare(
    'SELECT * FROM comments WHERE post_id = ? ORDER BY created_at ASC'
  ).all(String(postId));

  const toShape = row => ({
    id: row.id,
    post_id: row.post_id,
    parent_id: row.parent_id,
    name: row.deleted_at ? null : row.name,
    text: row.deleted_at ? '[comentário removido]' : row.text,
    created_at: row.created_at,
    edited: row.edited === 1,
    replies: [],
  });

  const byId = {};
  const roots = [];

  for (const row of rows) {
    byId[row.id] = toShape(row);
  }
  for (const row of rows) {
    if (row.parent_id == null) {
      roots.push(byId[row.id]);
    } else if (byId[row.parent_id]) {
      byId[row.parent_id].replies.push(byId[row.id]);
    }
  }
  return roots;
}

function editComment(id, newText) {
  const comment = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
  if (!comment || comment.deleted_at) {
    return { error: 'comment not found', status: 404 };
  }
  const age = Date.now() - new Date(comment.created_at).getTime();
  if (age > EDIT_WINDOW_MS) {
    return { error: 'edit window expired', status: 403 };
  }
  if (!newText) {
    return { error: 'text is required', status: 400 };
  }
  const cleanText = sanitizeText(newText);
  if (cleanText.length > MAX_TEXT_LENGTH) {
    return { error: `text must be ${MAX_TEXT_LENGTH} characters or fewer`, status: 400 };
  }
  db.prepare('UPDATE comments SET text = ?, edited = 1 WHERE id = ?').run(cleanText, id);
  const updated = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
  return shapeComment(updated);
}

function deleteComment(id) {
  const comment = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
  if (!comment || comment.deleted_at) {
    return { error: 'comment not found', status: 404 };
  }
  db.prepare(
    "UPDATE comments SET deleted_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?"
  ).run(id);
  return { deleted: true };
}

module.exports = { createComment, getComments, editComment, deleteComment };
