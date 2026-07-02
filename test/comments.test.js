'use strict';

const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { stripTags, _reset, _comments } = require('../src/comments');
const { server } = require('../src/server');

// --- Unit test ---

test('stripTags removes HTML tags and trims', () => {
  assert.strictEqual(stripTags('<script>alert(1)</script>hello'), 'alert(1)hello');
  assert.strictEqual(stripTags('<b>bold</b>'), 'bold');
  assert.strictEqual(stripTags('plain text'), 'plain text');
  assert.strictEqual(stripTags('  spaced  '), 'spaced');
  assert.strictEqual(stripTags('<img src=x onerror=alert(1)>'), '');
});

// --- HTTP helpers ---

function req(port, method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port,
      path,
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    const r = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
    });
    r.on('error', reject);
    if (payload) r.write(payload);
    r.end();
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

// --- Test 1: Valid creation ---

test('POST /posts/1/comments creates a comment', async () => {
  await withServer(async (port) => {
    const r = await req(port, 'POST', '/posts/1/comments', { name: 'Alice', text: 'Hello!' });
    assert.strictEqual(r.status, 201);
    assert.strictEqual(r.body.authorName, 'Alice');
    assert.strictEqual(r.body.text, 'Hello!');
    assert.strictEqual(r.body.edited, false);
    assert.strictEqual(r.body.postId, '1');
    assert.strictEqual(r.body.parentId, null);
    assert.ok(typeof r.body.id === 'string');
  });
});

// --- Test 2: Creation with parentId ---

test('POST /posts/1/comments with parentId creates a reply', async () => {
  await withServer(async (port) => {
    const r1 = await req(port, 'POST', '/posts/1/comments', { name: 'Alice', text: 'Parent' });
    const parentId = r1.body.id;
    const r2 = await req(port, 'POST', '/posts/1/comments', { name: 'Bob', text: 'Reply', parentId });
    assert.strictEqual(r2.status, 201);
    assert.strictEqual(r2.body.parentId, parentId);
  });
});

// --- Test 3: Post not found ---

test('POST /posts/999/comments returns 404', async () => {
  await withServer(async (port) => {
    const r = await req(port, 'POST', '/posts/999/comments', { name: 'Alice', text: 'Hello' });
    assert.strictEqual(r.status, 404);
  });
});

// --- Test 4: Empty name or text returns 400 ---

test('POST /posts/1/comments with empty name returns 400', async () => {
  await withServer(async (port) => {
    const r = await req(port, 'POST', '/posts/1/comments', { name: '', text: 'Hello' });
    assert.strictEqual(r.status, 400);
  });
});

test('POST /posts/1/comments with empty text returns 400', async () => {
  await withServer(async (port) => {
    const r = await req(port, 'POST', '/posts/1/comments', { name: 'Alice', text: '' });
    assert.strictEqual(r.status, 400);
  });
});

// --- Test 5: Text too long returns 400 ---

test('POST /posts/1/comments with text over 2000 chars returns 400', async () => {
  await withServer(async (port) => {
    const r = await req(port, 'POST', '/posts/1/comments', { name: 'Alice', text: 'x'.repeat(2001) });
    assert.strictEqual(r.status, 400);
  });
});

// --- Test 6: Edit within window ---

test('PATCH /comments/:id within window updates text and sets edited=true', async () => {
  await withServer(async (port) => {
    const created = await req(port, 'POST', '/posts/1/comments', { name: 'Alice', text: 'Original' });
    const id = created.body.id;
    const r = await req(port, 'PATCH', `/comments/${id}`, { text: 'Updated' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.text, 'Updated');
    assert.strictEqual(r.body.edited, true);
    assert.ok(r.body.editedAt !== null);
  });
});

// --- Test 7: Edit outside window returns 409 ---

test('PATCH /comments/:id outside 15-min window returns 409', async () => {
  await withServer(async (port) => {
    const created = await req(port, 'POST', '/posts/1/comments', { name: 'Alice', text: 'Original' });
    const id = created.body.id;
    // Backdate createdAt to 20 minutes ago to simulate an expired window
    const entry = _comments.find((c) => c.id === id);
    entry.createdAt = Date.now() - 20 * 60 * 1000;
    const r = await req(port, 'PATCH', `/comments/${id}`, { text: 'Updated' });
    assert.strictEqual(r.status, 409);
  });
});

// --- Test 8: Edit soft-deleted comment returns 400 ---

test('PATCH /comments/:id on a deleted comment returns 400', async () => {
  await withServer(async (port) => {
    const created = await req(port, 'POST', '/posts/1/comments', { name: 'Alice', text: 'Hello' });
    const id = created.body.id;
    await req(port, 'DELETE', `/comments/${id}`);
    const r = await req(port, 'PATCH', `/comments/${id}`, { text: 'Updated' });
    assert.strictEqual(r.status, 400);
  });
});

// --- Test 9: Delete soft-deletes the entry ---

test('DELETE /comments/:id sets text to null and returns 200', async () => {
  await withServer(async (port) => {
    const created = await req(port, 'POST', '/posts/1/comments', { name: 'Alice', text: 'Hello' });
    const id = created.body.id;
    const r = await req(port, 'DELETE', `/comments/${id}`);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.text, null);
    assert.strictEqual(r.body.id, id);
  });
});

// --- Test 10: Delete parent preserves replies ---

test('DELETE parent comment leaves replies intact in GET /posts/:id/comments', async () => {
  await withServer(async (port) => {
    const parent = await req(port, 'POST', '/posts/1/comments', { name: 'Alice', text: 'Parent' });
    const parentId = parent.body.id;
    await req(port, 'POST', '/posts/1/comments', { name: 'Bob', text: 'Reply', parentId });
    await req(port, 'DELETE', `/comments/${parentId}`);
    const list = await req(port, 'GET', '/posts/1/comments');
    assert.strictEqual(list.status, 200);
    const parentEntry = list.body.find((c) => c.id === parentId);
    assert.strictEqual(parentEntry.text, null);
    const reply = list.body.find((c) => c.parentId === parentId);
    assert.strictEqual(reply.text, 'Reply');
  });
});

// --- Test 10b: GET comments on unknown post returns 404 ---

test('GET /posts/999/comments returns 404', async () => {
  await withServer(async (port) => {
    const r = await req(port, 'GET', '/posts/999/comments');
    assert.strictEqual(r.status, 404);
  });
});

// --- Test 11: HTML stripped from text ---

test('POST strips HTML/script tags from comment text', async () => {
  await withServer(async (port) => {
    const r = await req(port, 'POST', '/posts/1/comments', {
      name: 'Alice',
      text: '<script>alert(1)</script>hello',
    });
    assert.strictEqual(r.status, 201);
    assert.strictEqual(r.body.text, 'alert(1)hello');
  });
});

// --- Test 12: HTML stripped from name ---

test('POST strips HTML tags from author name', async () => {
  await withServer(async (port) => {
    const r = await req(port, 'POST', '/posts/1/comments', { name: '<b>Alice</b>', text: 'Hello' });
    assert.strictEqual(r.status, 201);
    assert.strictEqual(r.body.authorName, 'Alice');
  });
});

// --- Test 13: Rate limit ---

test('6th comment from same IP within 10 minutes returns 429', async () => {
  await withServer(async (port) => {
    for (let i = 0; i < 5; i++) {
      const r = await req(port, 'POST', '/posts/1/comments', { name: 'Alice', text: `Comment ${i}` });
      assert.strictEqual(r.status, 201, `Expected 201 on comment ${i}, got ${r.status}`);
    }
    const r = await req(port, 'POST', '/posts/1/comments', { name: 'Alice', text: 'One too many' });
    assert.strictEqual(r.status, 429);
  });
});
