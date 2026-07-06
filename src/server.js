const http = require("http");
const { posts } = require("./posts");
const { createComment, editComment, deleteComment, getCommentsForPost } = require("./comments");

function notFound(res) {
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
}

function badRequest(res, message) {
  res.writeHead(400, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: message }));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => { data += chunk; });
    req.on("end", () => {
      try { resolve(JSON.parse(data || "{}")); }
      catch { reject(new Error("invalid JSON")); }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  // GET /posts
  if (req.method === "GET" && req.url === "/posts") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(posts));
    return;
  }

  // GET /posts/:id
  const postMatch = req.url.match(/^\/posts\/([^/]+)$/);
  if (req.method === "GET" && postMatch) {
    const post = posts.find((p) => p.id === postMatch[1]);
    if (!post) return notFound(res);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(post));
    return;
  }

  // GET /posts/:postId/comments
  const postCommentsMatch = req.url.match(/^\/posts\/([^/]+)\/comments$/);
  if (req.method === "GET" && postCommentsMatch) {
    const postId = postCommentsMatch[1];
    const post = posts.find((p) => p.id === postId);
    if (!post) return notFound(res);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(getCommentsForPost(postId)));
    return;
  }

  // POST /posts/:postId/comments
  if (req.method === "POST" && postCommentsMatch) {
    const postId = postCommentsMatch[1];
    const post = posts.find((p) => p.id === postId);
    if (!post) return notFound(res);
    let body;
    try { body = await readBody(req); }
    catch { return badRequest(res, "invalid JSON"); }
    const ip = req.socket.remoteAddress || "unknown";
    const result = createComment({ postId, ip, ...body });
    res.writeHead(result.status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(result.comment || { error: result.error }));
    return;
  }

  // PATCH /comments/:id
  const commentMatch = req.url.match(/^\/comments\/([^/]+)$/);
  if (req.method === "PATCH" && commentMatch) {
    let body;
    try { body = await readBody(req); }
    catch { return badRequest(res, "invalid JSON"); }
    const result = editComment({ id: commentMatch[1], ...body });
    res.writeHead(result.status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(result.comment || { error: result.error }));
    return;
  }

  // DELETE /comments/:id
  if (req.method === "DELETE" && commentMatch) {
    const result = deleteComment({ id: commentMatch[1] });
    res.writeHead(result.status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(result.comment || { error: result.error }));
    return;
  }

  notFound(res);
});

if (require.main === module) {
  server.listen(3000, () => console.log("fixture-blog on :3000"));
}

module.exports = { server };
