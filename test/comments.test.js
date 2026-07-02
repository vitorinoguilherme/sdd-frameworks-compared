'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { stripTags } = require('../src/comments');

test('stripTags removes HTML tags and trims', () => {
  assert.strictEqual(stripTags('<script>alert(1)</script>hello'), 'alert(1)hello');
  assert.strictEqual(stripTags('<b>bold</b>'), 'bold');
  assert.strictEqual(stripTags('plain text'), 'plain text');
  assert.strictEqual(stripTags('  spaced  '), 'spaced');
  assert.strictEqual(stripTags('<img src=x onerror=alert(1)>'), '');
});
