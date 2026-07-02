const http = require("http");
const { posts } = require("./posts");
const {
  createComment,
  editComment,
  deleteComment,
  getCommentsForPost,
} = require("./comments");

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function notFound(res) {
  send(res, 404, { error: "not found" });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => { raw += chunk; });
    req.on("end", () => {
      try { resolve(JSON.parse(raw || "{}")); }
      catch { reject({ status: 400, message: "invalid JSON" }); }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/posts") {
      return send(res, 200, posts);
    }

    const postCommentsMatch = req.url.match(/^\/posts\/([^/]+)\/comments$/);
    if (postCommentsMatch) {
      const postId = postCommentsMatch[1];
      const post = posts.find((p) => p.id === postId);
      if (!post) return notFound(res);

      if (req.method === "GET") {
        return send(res, 200, getCommentsForPost(postId));
      }
      if (req.method === "POST") {
        const body = await readBody(req);
        const ip = req.socket.remoteAddress || "0.0.0.0";
        const comment = createComment({ postId, ...body, ip });
        return send(res, 201, comment);
      }
    }

    const postMatch = req.url.match(/^\/posts\/([^/]+)$/);
    if (req.method === "GET" && postMatch) {
      const post = posts.find((p) => p.id === postMatch[1]);
      if (!post) return notFound(res);
      return send(res, 200, post);
    }

    const commentMatch = req.url.match(/^\/comments\/([^/]+)$/);
    if (commentMatch) {
      if (req.method === "PATCH") {
        const body = await readBody(req);
        const comment = editComment({ id: commentMatch[1], text: body.text });
        return send(res, 200, comment);
      }
      if (req.method === "DELETE") {
        const comment = deleteComment(commentMatch[1]);
        return send(res, 200, comment);
      }
    }

    notFound(res);
  } catch (err) {
    const status = err.status || 500;
    send(res, status, { error: err.message || "internal server error" });
  }
});

if (require.main === module) {
  server.listen(3000, () => console.log("fixture-blog on :3000"));
}

module.exports = { server };
