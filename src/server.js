const http = require("http");
const { posts } = require("./posts");
const { parseBody } = require("./bodyParser");
const { createComment, getComments } = require("./comments");
const { checkRateLimit } = require("./rateLimiter");

function notFound(res) {
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
}

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/posts") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(posts));
    return;
  }
  const match = req.url.match(/^\/posts\/([^/]+)$/);
  if (req.method === "GET" && match) {
    const post = posts.find((p) => p.id === match[1]);
    if (!post) return notFound(res);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(post));
    return;
  }
  const postMatch = req.url.match(/^\/posts\/([^/]+)\/comments$/);
  if (req.method === "GET" && postMatch) {
    const comments = getComments(postMatch[1]);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(comments));
    return;
  }
  if (req.method === "POST" && postMatch) {
    const ip = req.socket.remoteAddress;
    if (!checkRateLimit(ip)) {
      res.writeHead(429, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "rate limit exceeded" }));
      return;
    }
    parseBody(req).then(body => {
      const result = createComment({
        postId: postMatch[1],
        parentId: body.parent_id ?? null,
        name: body.name,
        text: body.text,
      });
      if (result.error) {
        res.writeHead(result.status, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: result.error }));
        return;
      }
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify(result));
    }).catch(() => {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "invalid request body" }));
    });
    return;
  }
  notFound(res);
});

if (require.main === module) {
  server.listen(3000, () => console.log("fixture-blog on :3000"));
}

module.exports = { server };
