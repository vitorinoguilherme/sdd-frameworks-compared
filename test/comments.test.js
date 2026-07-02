const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { server } = require("../src/server");
const { _reset, _backdateComment } = require("../src/comments");

function closeServer() {
  return new Promise((resolve) => server.close(resolve));
}

function request(port, method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : undefined;
    const options = {
      host: "127.0.0.1",
      port,
      method,
      path,
      headers: payload
        ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
        : {},
    };
    const req = http.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        resolve({ status: res.statusCode, body: data ? JSON.parse(data) : null });
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

// 3.2: valid top-level comment creation returns 201 with correct fields
test("POST /posts/1/comments — valid top-level comment returns 201", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const res = await request(port, "POST", "/posts/1/comments", {
      author: "Alice",
      text: "Hello world",
    });
    assert.strictEqual(res.status, 201);
    assert.ok(res.body.id);
    assert.strictEqual(res.body.postId, "1");
    assert.strictEqual(res.body.author, "Alice");
    assert.strictEqual(res.body.text, "Hello world");
    assert.strictEqual(res.body.parentId, null);
    assert.strictEqual(res.body.deleted, false);
    assert.strictEqual(res.body.edited, false);
    assert.ok(res.body.createdAt);
    assert.ok(res.body.updatedAt);
  } finally {
    await closeServer();
  }
});

// 3.3: valid reply creation returns 201 with parentId set
test("POST /posts/1/comments — reply to existing comment sets parentId", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const parent = await request(port, "POST", "/posts/1/comments", {
      author: "Alice",
      text: "Parent comment",
    });
    assert.strictEqual(parent.status, 201);

    const reply = await request(port, "POST", "/posts/1/comments", {
      author: "Bob",
      text: "Reply to Alice",
      parentId: parent.body.id,
    });
    assert.strictEqual(reply.status, 201);
    assert.strictEqual(reply.body.parentId, parent.body.id);
  } finally {
    await closeServer();
  }
});

// 3.4: creation fails 400 on missing author or text
test("POST /posts/1/comments — missing author returns 400", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const res = await request(port, "POST", "/posts/1/comments", { text: "hi" });
    assert.strictEqual(res.status, 400);
  } finally {
    await closeServer();
  }
});

test("POST /posts/1/comments — missing text returns 400", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const res = await request(port, "POST", "/posts/1/comments", { author: "Alice" });
    assert.strictEqual(res.status, 400);
  } finally {
    await closeServer();
  }
});

// 3.5: creation fails 400 on text exceeding 2000 characters
test("POST /posts/1/comments — text over 2000 chars returns 400", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const res = await request(port, "POST", "/posts/1/comments", {
      author: "Alice",
      text: "a".repeat(2001),
    });
    assert.strictEqual(res.status, 400);
  } finally {
    await closeServer();
  }
});

// 3.6: creation fails 400 when parentId refers to a reply
test("POST /posts/1/comments — parentId referring to a reply returns 400", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const parent = await request(port, "POST", "/posts/1/comments", {
      author: "Alice",
      text: "Parent",
    });
    const reply = await request(port, "POST", "/posts/1/comments", {
      author: "Bob",
      text: "Reply",
      parentId: parent.body.id,
    });
    const nestedReply = await request(port, "POST", "/posts/1/comments", {
      author: "Carol",
      text: "Nested reply",
      parentId: reply.body.id,
    });
    assert.strictEqual(nestedReply.status, 400);
  } finally {
    await closeServer();
  }
});

// 3.7: creation fails 404 on unknown postId
test("POST /posts/999/comments — unknown post returns 404", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const res = await request(port, "POST", "/posts/999/comments", {
      author: "Alice",
      text: "Hello",
    });
    assert.strictEqual(res.status, 404);
  } finally {
    await closeServer();
  }
});

// 3.8: creation fails 429 after 10 comments from same IP
test("POST /posts/1/comments — 11th comment from same IP returns 429", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    for (let i = 0; i < 10; i++) {
      const res = await request(port, "POST", "/posts/1/comments", {
        author: "Spammer",
        text: `Comment ${i}`,
      });
      assert.strictEqual(res.status, 201, `Expected 201 on comment ${i}`);
    }
    const over = await request(port, "POST", "/posts/1/comments", {
      author: "Spammer",
      text: "One too many",
    });
    assert.strictEqual(over.status, 429);
  } finally {
    await closeServer();
  }
});

// 3.9: edit within 15 minutes returns 200, sets edited:true
test("PUT /comments/:id — edit within window returns 200 with edited:true", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const created = await request(port, "POST", "/posts/1/comments", {
      author: "Alice",
      text: "Original",
    });
    assert.strictEqual(created.status, 201);
    const commentId = created.body.id;

    const edited = await request(port, "PUT", `/comments/${commentId}`, {
      text: "Updated text",
    });
    assert.strictEqual(edited.status, 200);
    assert.strictEqual(edited.body.text, "Updated text");
    assert.strictEqual(edited.body.edited, true);
    assert.ok(edited.body.updatedAt >= created.body.updatedAt);
  } finally {
    await closeServer();
  }
});

// 3.10: edit outside 15-minute window returns 403
test("PUT /comments/:id — edit outside window returns 403", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const created = await request(port, "POST", "/posts/1/comments", {
      author: "Alice",
      text: "Original",
    });
    assert.strictEqual(created.status, 201);
    const commentId = created.body.id;

    _backdateComment(commentId, 16 * 60 * 1000); // 16 minutes ago

    const edited = await request(port, "PUT", `/comments/${commentId}`, {
      text: "Too late",
    });
    assert.strictEqual(edited.status, 403);
  } finally {
    await closeServer();
  }
});

// 3.11: edit of deleted comment returns 403
test("PUT /comments/:id — edit deleted comment returns 403", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const created = await request(port, "POST", "/posts/1/comments", {
      author: "Alice",
      text: "To be deleted",
    });
    const commentId = created.body.id;

    await request(port, "DELETE", `/comments/${commentId}`);

    const edited = await request(port, "PUT", `/comments/${commentId}`, {
      text: "Edit after delete",
    });
    assert.strictEqual(edited.status, 403);
  } finally {
    await closeServer();
  }
});

// 3.12: soft-delete returns 200, text:null, deleted:true
test("DELETE /comments/:id — soft-delete sets text:null and deleted:true", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const created = await request(port, "POST", "/posts/1/comments", {
      author: "Alice",
      text: "Will be deleted",
    });
    const commentId = created.body.id;

    const deleted = await request(port, "DELETE", `/comments/${commentId}`);
    assert.strictEqual(deleted.status, 200);
    assert.strictEqual(deleted.body.text, null);
    assert.strictEqual(deleted.body.deleted, true);
  } finally {
    await closeServer();
  }
});

// 3.13: GET after soft-delete still includes deleted comment; replies remain intact
test("GET /posts/1/comments — deleted parent and replies all appear", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const parent = await request(port, "POST", "/posts/1/comments", {
      author: "Alice",
      text: "Parent",
    });
    const reply = await request(port, "POST", "/posts/1/comments", {
      author: "Bob",
      text: "Reply",
      parentId: parent.body.id,
    });

    await request(port, "DELETE", `/comments/${parent.body.id}`);

    const list = await request(port, "GET", "/posts/1/comments");
    assert.strictEqual(list.status, 200);
    assert.strictEqual(list.body.length, 2);

    const deletedEntry = list.body.find((c) => c.id === parent.body.id);
    assert.ok(deletedEntry, "deleted comment still in list");
    assert.strictEqual(deletedEntry.text, null);
    assert.strictEqual(deletedEntry.deleted, true);

    const replyEntry = list.body.find((c) => c.id === reply.body.id);
    assert.ok(replyEntry, "reply still in list");
    assert.strictEqual(replyEntry.text, "Reply");
    assert.strictEqual(replyEntry.deleted, false);
  } finally {
    await closeServer();
  }
});

// 3.14: HTML tags stripped from comment text on creation
test("POST /posts/1/comments — HTML tags stripped from text", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const res = await request(port, "POST", "/posts/1/comments", {
      author: "Alice",
      text: "<b>bold</b>",
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.text, "bold");
    assert.ok(!res.body.text.includes("<b>"));
  } finally {
    await closeServer();
  }
});

// 3.15: script tag stripped from comment text on creation
test("POST /posts/1/comments — script tag stripped from text", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const res = await request(port, "POST", "/posts/1/comments", {
      author: "Alice",
      text: "Hello <script>alert(1)</script> world",
    });
    assert.strictEqual(res.status, 201);
    assert.ok(!res.body.text.includes("<script>"), "script opening tag removed");
    assert.ok(!res.body.text.includes("</script>"), "script closing tag removed");
  } finally {
    await closeServer();
  }
});

// 3.16: HTML tags stripped from comment text on edit
test("PUT /comments/:id — HTML tags stripped from updated text", async () => {
  _reset();
  server.listen(0);
  const port = server.address().port;
  try {
    const created = await request(port, "POST", "/posts/1/comments", {
      author: "Alice",
      text: "Original",
    });
    const commentId = created.body.id;

    const edited = await request(port, "PUT", `/comments/${commentId}`, {
      text: "<i>italic</i> update",
    });
    assert.strictEqual(edited.status, 200);
    assert.strictEqual(edited.body.text, "italic update");
    assert.ok(!edited.body.text.includes("<i>"));
  } finally {
    await closeServer();
  }
});
