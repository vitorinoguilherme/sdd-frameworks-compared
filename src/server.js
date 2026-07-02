'use strict';

const http = require('http');
const { posts } = require('./posts');
const { createComment, editComment, deleteComment, getCommentsByPost } = require('./comments');

function notFound(res) {
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'not found' }));
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function parseBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => {
      try { resolve(JSON.parse(data || '{}')); }
      catch { resolve({}); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/posts') {
    sendJson(res, 200, posts);
    return;
  }

  const postMatch = req.url.match(/^\/posts\/([^/]+)$/);
  if (req.method === 'GET' && postMatch) {
    const post = posts.find((p) => p.id === postMatch[1]);
    if (!post) return notFound(res);
    sendJson(res, 200, post);
    return;
  }

  const postCommentsMatch = req.url.match(/^\/posts\/([^/]+)\/comments$/);
  if (postCommentsMatch) {
    const post = posts.find((p) => p.id === postCommentsMatch[1]);
    if (req.method === 'GET') {
      if (!post) return notFound(res);
      sendJson(res, 200, getCommentsByPost(postCommentsMatch[1]));
      return;
    }
    if (req.method === 'POST') {
      if (!post) return notFound(res);
      const body = await parseBody(req);
      const ip = req.socket.remoteAddress;
      const result = createComment(
        { postId: postCommentsMatch[1], authorName: body.name, text: body.text, parentId: body.parentId },
        ip
      );
      sendJson(res, result.status, result.comment || { error: result.error });
      return;
    }
  }

  const commentMatch = req.url.match(/^\/comments\/([^/]+)$/);
  if (commentMatch) {
    if (req.method === 'PATCH') {
      const body = await parseBody(req);
      const result = editComment(commentMatch[1], { text: body.text });
      sendJson(res, result.status, result.comment || { error: result.error });
      return;
    }
    if (req.method === 'DELETE') {
      const result = deleteComment(commentMatch[1]);
      sendJson(res, result.status, result.comment || { error: result.error });
      return;
    }
  }

  notFound(res);
});

if (require.main === module) {
  server.listen(3000, () => console.log('fixture-blog on :3000'));
}

module.exports = { server };
