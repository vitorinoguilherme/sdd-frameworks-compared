const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { server } = require("../src/server");
const { resetComments, resetRateLimit, comments, rateLimitStore } = require("../src/comments");

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const port = server.address().port;
    const opts = {
      hostname: "localhost",
      port,
      path,
      method,
      headers: body != null ? { "Content-Type": "application/json" } : {},
    };
    const req = http.request(opts, (res) => {
      let data = "";
      res.on("data", (c) => { data += c; });
      res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
    });
    req.on("error", reject);
    if (body != null) req.write(JSON.stringify(body));
    req.end();
  });
}

test("T-1: POST /posts/1/comments retorna 201 com todos os 9 campos", async () => {
  server.listen(0);
  try {
    const r = await request("POST", "/posts/1/comments", { name: "Alice", body: "hello" });
    assert.strictEqual(r.status, 201);
    assert.strictEqual(typeof r.body.id, "string");
    assert.strictEqual(r.body.postId, "1");
    assert.strictEqual(r.body.parentId, null);
    assert.strictEqual(r.body.name, "Alice");
    assert.strictEqual(r.body.body, "hello");
    assert.strictEqual(typeof r.body.createdAt, "number");
    assert.strictEqual(r.body.edited, false);
    assert.strictEqual(r.body.updatedAt, null);
    assert.strictEqual(r.body.deleted, false);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-2: POST com parentId válido cria reply e retorna 201", async () => {
  server.listen(0);
  try {
    const parent = await request("POST", "/posts/1/comments", { name: "Alice", body: "top-level" });
    assert.strictEqual(parent.status, 201);
    const parentId = parent.body.id;

    const reply = await request("POST", "/posts/1/comments", { name: "Bob", body: "reply", parentId });
    assert.strictEqual(reply.status, 201);
    assert.strictEqual(reply.body.parentId, parentId);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-3: Reply-to-reply retorna 400", async () => {
  server.listen(0);
  try {
    const parent = await request("POST", "/posts/1/comments", { name: "Alice", body: "top" });
    assert.strictEqual(parent.status, 201);

    const reply = await request("POST", "/posts/1/comments", { name: "Bob", body: "reply", parentId: parent.body.id });
    assert.strictEqual(reply.status, 201);

    const replyToReply = await request("POST", "/posts/1/comments", { name: "Carol", body: "nested", parentId: reply.body.id });
    assert.strictEqual(replyToReply.status, 400);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-4: Body com exatamente 1000 caracteres é aceito (201)", async () => {
  server.listen(0);
  try {
    const r = await request("POST", "/posts/1/comments", { name: "Alice", body: "a".repeat(1000) });
    assert.strictEqual(r.status, 201);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-5: Body com 1001 caracteres é rejeitado (400)", async () => {
  server.listen(0);
  try {
    const r = await request("POST", "/posts/1/comments", { name: "Alice", body: "a".repeat(1001) });
    assert.strictEqual(r.status, 400);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-6: Body vazio é rejeitado (400)", async () => {
  server.listen(0);
  try {
    const r = await request("POST", "/posts/1/comments", { name: "Alice", body: "" });
    assert.strictEqual(r.status, 400);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-15: postId inexistente retorna 404", async () => {
  server.listen(0);
  try {
    const r = await request("POST", "/posts/999/comments", { name: "Alice", body: "hello" });
    assert.strictEqual(r.status, 404);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-7: PATCH dentro da janela retorna 200 com campos atualizados", async () => {
  server.listen(0);
  try {
    const created = await request("POST", "/posts/1/comments", { name: "Alice", body: "original" });
    assert.strictEqual(created.status, 201);
    const id = created.body.id;

    const patched = await request("PATCH", `/posts/1/comments/${id}`, { body: "updated" });
    assert.strictEqual(patched.status, 200);
    assert.strictEqual(patched.body.body, "updated");
    assert.strictEqual(patched.body.edited, true);
    assert.strictEqual(typeof patched.body.updatedAt, "number");
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-8: PATCH após expirar janela de 15 min retorna 403", async () => {
  server.listen(0);
  try {
    const created = await request("POST", "/posts/1/comments", { name: "Alice", body: "original" });
    assert.strictEqual(created.status, 201);
    const id = created.body.id;

    comments.get(id).createdAt -= 900_001;

    const patched = await request("PATCH", `/posts/1/comments/${id}`, { body: "late update" });
    assert.strictEqual(patched.status, 403);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-9: DELETE soft-deleta pai, reply permanece intacto", async () => {
  server.listen(0);
  try {
    const parent = await request("POST", "/posts/1/comments", { name: "Alice", body: "parent body" });
    assert.strictEqual(parent.status, 201);
    const parentId = parent.body.id;

    const reply = await request("POST", "/posts/1/comments", { name: "Bob", body: "reply body", parentId });
    assert.strictEqual(reply.status, 201);
    const replyId = reply.body.id;

    const del = await request("DELETE", `/posts/1/comments/${parentId}`);
    assert.strictEqual(del.status, 200);

    const list = await request("GET", "/posts/1/comments");
    assert.strictEqual(list.status, 200);

    const parentRecord = list.body.find((c) => c.id === parentId);
    assert.strictEqual(parentRecord.body, "[deleted]");
    assert.strictEqual(parentRecord.deleted, true);

    const replyRecord = list.body.find((c) => c.id === replyId);
    assert.strictEqual(replyRecord.body, "reply body");
    assert.strictEqual(replyRecord.deleted, false);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-10: DELETE idempotente em comentário já deletado retorna 200", async () => {
  server.listen(0);
  try {
    const created = await request("POST", "/posts/1/comments", { name: "Alice", body: "hello" });
    assert.strictEqual(created.status, 201);
    const id = created.body.id;

    const first = await request("DELETE", `/posts/1/comments/${id}`);
    assert.strictEqual(first.status, 200);

    const second = await request("DELETE", `/posts/1/comments/${id}`);
    assert.strictEqual(second.status, 200);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-16: PATCH em id inexistente retorna 404", async () => {
  server.listen(0);
  try {
    const r = await request("PATCH", "/posts/1/comments/nonexistent-id", { body: "update" });
    assert.strictEqual(r.status, 404);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-17: DELETE em id inexistente retorna 404", async () => {
  server.listen(0);
  try {
    const r = await request("DELETE", "/posts/1/comments/nonexistent-id");
    assert.strictEqual(r.status, 404);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-11: Script tag no body é HTML-escaped", async () => {
  server.listen(0);
  try {
    const r = await request("POST", "/posts/1/comments", { name: "Alice", body: "<script>alert(1)</script>" });
    assert.strictEqual(r.status, 201);
    assert.strictEqual(r.body.body, "&lt;script&gt;alert(1)&lt;/script&gt;");
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-12: Injeção de atributo HTML é escapada", async () => {
  server.listen(0);
  try {
    const r = await request("POST", "/posts/1/comments", { name: "Alice", body: '"><img src=x onerror=alert(1)>' });
    assert.strictEqual(r.status, 201);
    assert.strictEqual(r.body.body, "&quot;&gt;&lt;img src=x onerror=alert(1)&gt;");
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-13: 6ª requisição do mesmo IP dentro da janela retorna 429", async () => {
  server.listen(0);
  try {
    for (let i = 0; i < 5; i++) {
      const r = await request("POST", "/posts/1/comments", { name: "Alice", body: `msg${i}` });
      assert.strictEqual(r.status, 201);
    }
    const sixth = await request("POST", "/posts/1/comments", { name: "Alice", body: "sixth" });
    assert.strictEqual(sixth.status, 429);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});

test("T-14: POST após expirar janela de rate-limit retorna 201", async () => {
  server.listen(0);
  try {
    const first = await request("POST", "/posts/1/comments", { name: "Alice", body: "first" });
    assert.strictEqual(first.status, 201);

    const ip = [...rateLimitStore.keys()][0];
    rateLimitStore.get(ip).windowStart -= 900_001;

    const second = await request("POST", "/posts/1/comments", { name: "Alice", body: "second" });
    assert.strictEqual(second.status, 201);
  } finally {
    server.close();
    resetComments();
    resetRateLimit();
  }
});
