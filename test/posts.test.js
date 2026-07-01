const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { server } = require("../src/server");

test("GET /posts/1 retorna o post existente", async () => {
  server.listen(0);
  const port = server.address().port;
  const res = await new Promise((resolve) => {
    http.get(`http://localhost:${port}/posts/1`, resolve);
  });
  assert.strictEqual(res.statusCode, 200);
  server.close();
});

test("GET /posts/999 retorna 404", async () => {
  server.listen(0);
  const port = server.address().port;
  const res = await new Promise((resolve) => {
    http.get(`http://localhost:${port}/posts/999`, resolve);
  });
  assert.strictEqual(res.statusCode, 404);
  server.close();
});
