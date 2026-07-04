const http = require("http");
const { posts } = require("./posts");
const { createComment, editComment, deleteComment, getCommentsForPost } = require("./comments");

function respond(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

const badRequest      = (res, msg) => respond(res, 400, { error: msg ?? "bad request" });
const forbidden       = (res)      => respond(res, 403, { error: "forbidden" });
const notFound        = (res)      => respond(res, 404, { error: "not found" });
const tooManyRequests = (res)      => respond(res, 429, { error: "rate limit exceeded" });

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/posts") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(posts));
    return;
  }
  const postMatch = req.url.match(/^\/posts\/([^/]+)$/);
  if (req.method === "GET" && postMatch) {
    const post = posts.find((p) => p.id === postMatch[1]);
    if (!post) return notFound(res);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(post));
    return;
  }

  const commentCollection = req.url.match(/^\/posts\/([^/]+)\/comments$/);
  const commentItem       = req.url.match(/^\/posts\/([^/]+)\/comments\/([^/]+)$/);

  if (req.method === "GET" && commentCollection) {
    respond(res, 200, getCommentsForPost(commentCollection[1]));
    return;
  }

  if (req.method === "POST" && commentCollection) {
    const postId = commentCollection[1];
    const ip = req.socket.remoteAddress;
    let raw = "";
    req.on("data", (chunk) => { raw += chunk; });
    req.on("end", () => {
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return badRequest(res);
      }
      const { name, body, parentId = null } = parsed;
      const result = createComment(postId, posts, name, body, parentId, ip);
      if (!result.ok) {
        if (result.status === 404) return notFound(res);
        if (result.status === 429) return tooManyRequests(res);
        return badRequest(res);
      }
      respond(res, 201, result.data);
    });
    return;
  }

  if (req.method === "PATCH" && commentItem) {
    const id = commentItem[2];
    let raw = "";
    req.on("data", (chunk) => { raw += chunk; });
    req.on("end", () => {
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return badRequest(res);
      }
      const newBody = parsed.body;
      const result = editComment(id, newBody);
      if (!result.ok) {
        if (result.status === 404) return notFound(res);
        if (result.status === 403) return forbidden(res);
        return badRequest(res);
      }
      respond(res, 200, result.data);
    });
    return;
  }

  if (req.method === "DELETE" && commentItem) {
    const id = commentItem[2];
    const result = deleteComment(id);
    if (!result.ok) return notFound(res);
    respond(res, 200, {});
    return;
  }

  notFound(res);
});

if (require.main === module) {
  server.listen(3000, () => console.log("fixture-blog on :3000"));
}

module.exports = { server };
