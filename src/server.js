const http = require("http");
const { posts } = require("./posts");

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
  notFound(res);
});

if (require.main === module) {
  server.listen(3000, () => console.log("fixture-blog on :3000"));
}

module.exports = { server };
