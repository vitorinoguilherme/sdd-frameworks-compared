const test = require('node:test');
const { beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { server } = require('../src/server');
const { _reset } = require('../src/comments');

beforeEach(() => { _reset(); });

function request(server, method, path, body) {
  return new Promise((resolve, reject) => {
    const port = server.address().port;
    const opts = {
      hostname: 'localhost', port, method, path,
      headers: body ? { 'Content-Type': 'application/json' } : {},
    };
    const req = http.request(opts, res => {
      let data = '';
      res.on('data', c => { data += c; });
      res.on('end', () => {
        let json;
        try { json = JSON.parse(data); } catch { json = null; }
        resolve({ status: res.statusCode, body: json });
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

// ── US1: Create a Comment ──────────────────────────────────────────────────

test('US1(a) POST /posts/1/comments cria comentário válido e retorna 201', async () => {
  server.listen(0);
  const r = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Alice', text: 'Hello world' });
  server.close();
  assert.equal(r.status, 201);
  assert.equal(r.body.postId, '1');
  assert.equal(r.body.authorName, 'Alice');
  assert.equal(r.body.text, 'Hello world');
  assert.ok(r.body.id);
  assert.ok(r.body.createdAt);
});

test('US1(b) POST /posts/1/comments com parentId cria reply válida', async () => {
  server.listen(0);
  const r1 = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Alice', text: 'Top-level' });
  const r2 = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Bob', text: 'Reply', parentId: r1.body.id });
  server.close();
  assert.equal(r2.status, 201);
  assert.equal(r2.body.parentId, r1.body.id);
  assert.equal(r2.body.postId, '1');
});

test('US1(c) texto com <script> é armazenado sem a tag', async () => {
  server.listen(0);
  const r = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Alice', text: '<script>alert(1)</script>Hi' });
  server.close();
  assert.equal(r.status, 201);
  assert.equal(r.body.text, 'Hi');
});

test('US1(d) authorName com HTML é armazenado sem a tag', async () => {
  server.listen(0);
  const r = await request(server, 'POST', '/posts/1/comments',
    { authorName: '<b>Bob</b>', text: 'Hello' });
  server.close();
  assert.equal(r.status, 201);
  assert.equal(r.body.authorName, 'Bob');
});

test('US1(e) comentário em post inexistente retorna 404', async () => {
  server.listen(0);
  const r = await request(server, 'POST', '/posts/999/comments',
    { authorName: 'Alice', text: 'Hello' });
  server.close();
  assert.equal(r.status, 404);
});

test('US1(f) texto com mais de 2000 chars retorna 422', async () => {
  server.listen(0);
  const r = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Alice', text: 'x'.repeat(2001) });
  server.close();
  assert.equal(r.status, 422);
});

test('US1(g) reply para um reply (depth > 1) retorna 422', async () => {
  server.listen(0);
  const r1 = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'A', text: 'Top' });
  const r2 = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'B', text: 'Reply', parentId: r1.body.id });
  const r3 = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'C', text: 'NestedReply', parentId: r2.body.id });
  server.close();
  assert.equal(r3.status, 422);
});

test('US1(h) 6º POST do mesmo IP em 60 s retorna 429', async () => {
  server.listen(0);
  let last;
  for (let i = 0; i < 6; i++) {
    last = await request(server, 'POST', '/posts/1/comments',
      { authorName: 'Spammer', text: `Comment ${i}` });
  }
  server.close();
  assert.equal(last.status, 429);
});

test('US1(i) GET /posts/1/comments retorna array ordenado por createdAt ASC', async () => {
  server.listen(0);
  await request(server, 'POST', '/posts/1/comments', { authorName: 'A', text: 'First' });
  await request(server, 'POST', '/posts/1/comments', { authorName: 'B', text: 'Second' });
  const r = await request(server, 'GET', '/posts/1/comments');
  server.close();
  assert.ok(Array.isArray(r.body));
  assert.ok(r.body.length >= 2);
  const times = r.body.map(c => c.createdAt);
  for (let i = 1; i < times.length; i++) {
    assert.ok(times[i] >= times[i - 1], 'not ordered ASC');
  }
});

test('US1(j) GET /posts/999/comments retorna 404', async () => {
  server.listen(0);
  const r = await request(server, 'GET', '/posts/999/comments');
  server.close();
  assert.equal(r.status, 404);
});

// ── US2: Edit a Comment ────────────────────────────────────────────────────

test('US2(a) PATCH dentro de 15 min retorna 200 com isEdited: true', async () => {
  server.listen(0);
  const { comments } = require('../src/comments');
  const created = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Alice', text: 'Original' });
  const r = await request(server, 'PATCH',
    `/posts/1/comments/${created.body.id}`, { text: 'Updated' });
  server.close();
  assert.equal(r.status, 200);
  assert.equal(r.body.text, 'Updated');
  assert.equal(r.body.isEdited, true);
  assert.ok(r.body.editedAt);
});

test('US2(b) PATCH fora da janela de 15 min retorna 422 e comentário inalterado', async () => {
  server.listen(0);
  const { comments } = require('../src/comments');
  const created = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Alice', text: 'Original' });
  const comment = comments.find(c => c.id === created.body.id);
  comment.createdAt = Date.now() - (16 * 60 * 1000);
  const r = await request(server, 'PATCH',
    `/posts/1/comments/${created.body.id}`, { text: 'TooLate' });
  server.close();
  assert.equal(r.status, 422);
  assert.equal(comment.text, 'Original');
});

test('US2(c) PATCH com HTML no texto strip markup antes de armazenar', async () => {
  server.listen(0);
  const created = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Alice', text: 'Original' });
  const r = await request(server, 'PATCH',
    `/posts/1/comments/${created.body.id}`, { text: '<em>Updated</em>' });
  server.close();
  assert.equal(r.status, 200);
  assert.equal(r.body.text, 'Updated');
});

test('US2(d) PATCH em comentário soft-deletado retorna 404', async () => {
  server.listen(0);
  const { comments } = require('../src/comments');
  const created = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Alice', text: 'ToDelete' });
  const comment = comments.find(c => c.id === created.body.id);
  comment.text = null;
  comment.deletedAt = Date.now();
  const r = await request(server, 'PATCH',
    `/posts/1/comments/${created.body.id}`, { text: 'EditDeleted' });
  server.close();
  assert.equal(r.status, 404);
});

// ── US3: Remove a Comment ──────────────────────────────────────────────────

test('US3(a) DELETE retorna 204 e GET mostra texto null com deletedAt e authorName', async () => {
  server.listen(0);
  const created = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Alice', text: 'ToDelete' });
  const del = await request(server, 'DELETE',
    `/posts/1/comments/${created.body.id}`);
  const list = await request(server, 'GET', '/posts/1/comments');
  server.close();
  assert.equal(del.status, 204);
  const tombstone = list.body.find(c => c.id === created.body.id);
  assert.ok(tombstone, 'tombstone should still be in list');
  assert.equal(tombstone.text, null);
  assert.ok(tombstone.deletedAt);
  assert.equal(tombstone.authorName, 'Alice');
});

test('US3(b) após soft-delete do pai, reply ainda aparece no GET', async () => {
  server.listen(0);
  const parent = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Parent', text: 'Parent comment' });
  const reply = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Child', text: 'Reply', parentId: parent.body.id });
  await request(server, 'DELETE', `/posts/1/comments/${parent.body.id}`);
  const list = await request(server, 'GET', '/posts/1/comments');
  server.close();
  const replyInList = list.body.find(c => c.id === reply.body.id);
  assert.ok(replyInList, 'reply should still appear after parent deleted');
  assert.equal(replyInList.parentId, parent.body.id);
});

test('US3(c) DELETE de comentário já deletado retorna 404', async () => {
  server.listen(0);
  const created = await request(server, 'POST', '/posts/1/comments',
    { authorName: 'Alice', text: 'ToDelete' });
  await request(server, 'DELETE', `/posts/1/comments/${created.body.id}`);
  const r2 = await request(server, 'DELETE',
    `/posts/1/comments/${created.body.id}`);
  server.close();
  assert.equal(r2.status, 404);
});
