const { db } = require('./db');
const { sanitizeText } = require('./sanitize');

const MAX_TEXT_LENGTH = 1000;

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

module.exports = { createComment, getComments };
