const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { server } = require("../src/server");
const {
  createComment,
  editComment,
  _reset,
  CHAR_LIMIT,
  EDIT_WINDOW_MS,
} = require("../src/comments");

function request(port, method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        host: "localhost",
        port,
        method,
        path,
        headers: payload
          ? {
              "Content-Type": "application/json",
              "Content-Length": Buffer.byteLength(payload),
            }
          : {},
      },
      (res) => {
        let data = "";
        res.on("data", (c) => { data += c; });
        res.on("end", () => {
          try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
          catch { resolve({ status: res.statusCode, body: data }); }
        });
      }
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function withServer(fn) {
  _reset();
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  try {
    await fn(port);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("POST /posts/1/comments - criação válida", async () => {
  await withServer(async (port) => {
    const res = await request(port, "POST", "/posts/1/comments", {
      name: "Alice",
      text: "Olá!",
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.name, "Alice");
    assert.strictEqual(res.body.text, "Olá!");
    assert.strictEqual(res.body.postId, "1");
    assert.strictEqual(res.body.parentId, null);
    assert.strictEqual(res.body.edited, false);
    assert.strictEqual(res.body.deleted, false);
  });
});

test("POST /posts/1/comments - vincula parentId corretamente", async () => {
  await withServer(async (port) => {
    const parent = await request(port, "POST", "/posts/1/comments", {
      name: "Alice",
      text: "Comentário raiz",
    });
    const reply = await request(port, "POST", "/posts/1/comments", {
      name: "Bob",
      text: "Resposta",
      parentId: parent.body.id,
    });
    assert.strictEqual(reply.status, 201);
    assert.strictEqual(reply.body.parentId, parent.body.id);
  });
});

test("POST /posts/999/comments - post inexistente retorna 404", async () => {
  await withServer(async (port) => {
    const res = await request(port, "POST", "/posts/999/comments", {
      name: "Alice",
      text: "Texto",
    });
    assert.strictEqual(res.status, 404);
  });
});

test("PATCH /comments/:id - edição dentro da janela de tempo", async () => {
  await withServer(async (port) => {
    const created = await request(port, "POST", "/posts/1/comments", {
      name: "Alice",
      text: "Original",
    });
    const edited = await request(
      port,
      "PATCH",
      `/comments/${created.body.id}`,
      { text: "Editado" }
    );
    assert.strictEqual(edited.status, 200);
    assert.strictEqual(edited.body.text, "Editado");
    assert.strictEqual(edited.body.edited, true);
  });
});

test("editComment - edição fora da janela de tempo retorna 403", () => {
  _reset();
  const comment = createComment({
    postId: "1",
    name: "Alice",
    text: "Original",
    ip: "1.2.3.4",
  });
  const futureNow = Date.now() + EDIT_WINDOW_MS + 1000;
  assert.throws(
    () => editComment({ id: comment.id, text: "Tarde demais", now: futureNow }),
    (err) => {
      assert.strictEqual(err.status, 403);
      return true;
    }
  );
});

test("DELETE /comments/:id - soft delete preserva a thread", async () => {
  await withServer(async (port) => {
    const parent = await request(port, "POST", "/posts/1/comments", {
      name: "Alice",
      text: "Pai",
    });
    await request(port, "POST", "/posts/1/comments", {
      name: "Bob",
      text: "Filho",
      parentId: parent.body.id,
    });

    const del = await request(
      port,
      "DELETE",
      `/comments/${parent.body.id}`
    );
    assert.strictEqual(del.status, 200);

    const list = await request(port, "GET", "/posts/1/comments");
    assert.strictEqual(list.status, 200);
    assert.strictEqual(list.body.length, 2);

    const deletedEntry = list.body.find((c) => c.id === parent.body.id);
    assert.strictEqual(deletedEntry.deleted, true);
    assert.strictEqual(deletedEntry.text, null);
    assert.strictEqual(deletedEntry.name, null);

    const reply = list.body.find((c) => c.parentId === parent.body.id);
    assert.strictEqual(reply.deleted, false);
    assert.strictEqual(reply.text, "Filho");
  });
});

test("POST /posts/1/comments - injeção de HTML/script é escapada", async () => {
  await withServer(async (port) => {
    const res = await request(port, "POST", "/posts/1/comments", {
      name: "<script>alert(1)</script>",
      text: '<img src=x onerror=alert(1)> <b>negrito</b>',
    });
    assert.strictEqual(res.status, 201);
    assert.ok(
      !res.body.name.includes("<"),
      'name não deve conter "<" literal'
    );
    assert.ok(
      !res.body.text.includes("<"),
      'text não deve conter "<" literal'
    );
    assert.ok(
      res.body.name.includes("&lt;"),
      "name deve conter entidade HTML escapada"
    );
  });
});

test("POST /posts/1/comments - texto acima do limite é rejeitado", async () => {
  await withServer(async (port) => {
    const res = await request(port, "POST", "/posts/1/comments", {
      name: "Alice",
      text: "a".repeat(CHAR_LIMIT + 1),
    });
    assert.strictEqual(res.status, 400);
  });
});

test("POST /posts/1/comments - rate limit por IP (5 por 10 min)", async () => {
  await withServer(async (port) => {
    for (let i = 0; i < 5; i++) {
      const res = await request(port, "POST", "/posts/1/comments", {
        name: "Alice",
        text: `comentário ${i + 1}`,
      });
      assert.strictEqual(res.status, 201, `comentário ${i + 1} deve ser criado`);
    }
    const res = await request(port, "POST", "/posts/1/comments", {
      name: "Alice",
      text: "sexto - deve falhar",
    });
    assert.strictEqual(res.status, 429);
  });
});

test("GET /posts/1/comments - retorna todos os comentários do post", async () => {
  await withServer(async (port) => {
    await request(port, "POST", "/posts/1/comments", {
      name: "Alice",
      text: "Um",
    });
    await request(port, "POST", "/posts/1/comments", {
      name: "Bob",
      text: "Dois",
    });
    const res = await request(port, "GET", "/posts/1/comments");
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.length, 2);
  });
});
