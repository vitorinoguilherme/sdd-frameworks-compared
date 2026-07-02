const http = require("http");
const { posts } = require("./posts");
const { createComment, getComments, editComment, deleteComment } = require("./comments");

function json(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

function notFound(res) {
  json(res, 404, { error: "not found" });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        const err = new Error("invalid json");
        err.status = 400;
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const { method, url } = req;

  try {
    if (method === "GET" && url === "/posts") {
      return json(res, 200, posts);
    }

    const commentsUrl = url.match(/^\/posts\/([^/]+)\/comments$/);
    if (commentsUrl) {
      const postId = commentsUrl[1];
      if (method === "GET") {
        try {
          return json(res, 200, getComments(postId));
        } catch (e) {
          return json(res, e.status || 500, { error: e.message });
        }
      }
      if (method === "POST") {
        const body = await readBody(req);
        const ip = req.socket.remoteAddress || "unknown";
        try {
          const comment = createComment({
            postId,
            author: body.author,
            text: body.text,
            parentId: body.parentId || null,
            ip,
          });
          return json(res, 201, comment);
        } catch (e) {
          return json(res, e.status || 500, { error: e.message });
        }
      }
    }

    const postUrl = url.match(/^\/posts\/([^/]+)$/);
    if (method === "GET" && postUrl) {
      const post = posts.find((p) => p.id === postUrl[1]);
      if (!post) return notFound(res);
      return json(res, 200, post);
    }

    const commentUrl = url.match(/^\/comments\/([^/]+)$/);
    if (commentUrl) {
      const commentId = commentUrl[1];
      if (method === "PUT") {
        const body = await readBody(req);
        try {
          return json(res, 200, editComment(commentId, body.text));
        } catch (e) {
          return json(res, e.status || 500, { error: e.message });
        }
      }
      if (method === "DELETE") {
        try {
          return json(res, 200, deleteComment(commentId));
        } catch (e) {
          return json(res, e.status || 500, { error: e.message });
        }
      }
    }

    notFound(res);
  } catch (e) {
    json(res, e.status || 400, { error: e.message });
  }
});

if (require.main === module) {
  server.listen(3000, () => console.log("fixture-blog on :3000"));
}

module.exports = { server };
