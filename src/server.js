const http = require("http");
const { posts } = require("./posts");
const { parseBody, createComment, listComments, editComment, deleteComment } = require("./comments");

function notFound(res) {
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
}

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/posts") {
    return json(res, 200, posts);
  }

  const commentMatch = req.url.match(/^\/posts\/([^/]+)\/comments(?:\/([^/]+))?$/);
  if (commentMatch) {
    const postId = commentMatch[1];
    const commentId = commentMatch[2];
    try {
      if (req.method === "GET" && !commentId) {
        return json(res, 200, listComments(postId));
      }
      if (req.method === "POST" && !commentId) {
        const body = await parseBody(req);
        const ip = req.socket.remoteAddress || '127.0.0.1';
        const comment = createComment({ postId, parentId: body.parentId, authorName: body.authorName, text: body.text, ip });
        return json(res, 201, comment);
      }
      if (req.method === "PATCH" && commentId) {
        const body = await parseBody(req);
        const comment = editComment(commentId, { text: body.text });
        return json(res, 200, comment);
      }
      if (req.method === "DELETE" && commentId) {
        deleteComment(commentId);
        res.writeHead(204);
        return res.end();
      }
    } catch (err) {
      const status = err.status || 500;
      return json(res, status, { error: err.message });
    }
  }

  const match = req.url.match(/^\/posts\/([^/]+)$/);
  if (req.method === "GET" && match) {
    const post = posts.find((p) => p.id === match[1]);
    if (!post) return notFound(res);
    return json(res, 200, post);
  }

  notFound(res);
});

if (require.main === module) {
  server.listen(3000, () => console.log("fixture-blog on :3000"));
}

module.exports = { server };
