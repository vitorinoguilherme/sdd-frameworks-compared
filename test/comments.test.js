process.env.DB_PATH = ':memory:';

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { server } = require('../src/server');
const { db } = require('../src/db');
const { resetRateLimit } = require('../src/rateLimiter');

function makeRequest(method, path, port, body) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port,
      path,
      method,
      agent: false,
      headers: { 'Content-Type': 'application/json' },
    };
    if (bodyStr) options.headers['Content-Length'] = Buffer.byteLength(bodyStr);
    const req = http.request(options, resolve);
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

function readBody(res) {
  return new Promise((resolve, reject) => {
    let data = '';
    res.on('data', chunk => { data += chunk; });
    res.on('end', () => {
      try { resolve(JSON.parse(data)); }
      catch (e) { reject(e); }
    });
    res.on('error', reject);
  });
}

let port;

beforeEach(() => {
  db.exec('DELETE FROM comments');
  resetRateLimit();
  server.listen(0);
  port = server.address().port;
});

afterEach(() => new Promise(resolve => server.close(resolve)));

test('POST /posts/:id/comments returns 201 with required fields', async () => {
  const res = await makeRequest('POST', '/posts/1/comments', port, {
    name: 'Alice',
    text: 'Hello world',
    post_id: '1',
  });
  assert.strictEqual(res.statusCode, 201);
  const body = await readBody(res);
  assert.ok(body.id);
  assert.strictEqual(body.name, 'Alice');
  assert.strictEqual(body.text, 'Hello world');
  assert.strictEqual(body.post_id, '1');
  assert.ok(body.created_at);
  assert.strictEqual(body.edited, false);
});

test('PUT /comments/:id within 15 minutes updates text and returns edited: true', async () => {
  const createRes = await makeRequest('POST', '/posts/1/comments', port, {
    name: 'Alice',
    text: 'Original',
    post_id: '1',
  });
  const created = await readBody(createRes);

  const editRes = await makeRequest('PUT', `/comments/${created.id}`, port, {
    text: 'Corrected',
  });
  assert.strictEqual(editRes.statusCode, 200);
  const edited = await readBody(editRes);
  assert.strictEqual(edited.text, 'Corrected');
  assert.strictEqual(edited.edited, true);
});

test('PUT /comments/:id after 15 minutes returns 403 with "edit window expired"', async () => {
  const createRes = await makeRequest('POST', '/posts/1/comments', port, {
    name: 'Alice',
    text: 'Original',
    post_id: '1',
  });
  const created = await readBody(createRes);

  db.prepare(
    "UPDATE comments SET created_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-16 minutes') WHERE id = ?"
  ).run(created.id);

  const editRes = await makeRequest('PUT', `/comments/${created.id}`, port, {
    text: 'Too late',
  });
  assert.strictEqual(editRes.statusCode, 403);
  const body = await readBody(editRes);
  assert.strictEqual(body.error, 'edit window expired');
});

test('DELETE /comments/:id soft-deletes: text hidden in GET, replies remain visible', async () => {
  const parentRes = await makeRequest('POST', '/posts/1/comments', port, {
    name: 'Parent',
    text: 'Parent comment',
    post_id: '1',
  });
  const parent = await readBody(parentRes);

  const replyRes = await makeRequest('POST', '/posts/1/comments', port, {
    name: 'Child',
    text: 'Reply text',
    post_id: '1',
    parent_id: parent.id,
  });
  const reply = await readBody(replyRes);

  const delRes = await makeRequest('DELETE', `/comments/${parent.id}`, port);
  assert.strictEqual(delRes.statusCode, 200);
  await readBody(delRes);

  const getRes = await makeRequest('GET', '/posts/1/comments', port);
  const comments = await readBody(getRes);
  assert.strictEqual(comments.length, 1);
  assert.strictEqual(comments[0].text, '[comentário removido]');
  assert.strictEqual(comments[0].name, null);
  assert.strictEqual(comments[0].replies.length, 1);
  assert.strictEqual(comments[0].replies[0].id, reply.id);
  assert.strictEqual(comments[0].replies[0].text, 'Reply text');
});

test('<script> and HTML tags in comment text are stripped before storage and return', async () => {
  const res = await makeRequest('POST', '/posts/1/comments', port, {
    name: '<b>Bob</b>',
    text: '<script>alert(1)</script>Hello',
    post_id: '1',
  });
  assert.strictEqual(res.statusCode, 201);
  const body = await readBody(res);
  assert.strictEqual(body.name, 'Bob');
  assert.strictEqual(body.text, 'alert(1)Hello');

  const getRes = await makeRequest('GET', '/posts/1/comments', port);
  const comments = await readBody(getRes);
  assert.strictEqual(comments[0].text, 'alert(1)Hello');
});
