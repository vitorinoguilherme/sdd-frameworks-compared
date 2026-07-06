const test = require("node:test");
const assert = require("node:assert");
const {
  createComment,
  editComment,
  deleteComment,
  getCommentsForPost,
  EDIT_WINDOW_MS,
  MAX_BODY_LENGTH,
  _reset,
} = require("../src/comments");

test.beforeEach(() => _reset());

// ---------------------------------------------------------------------------
// Valid comment creation
// ---------------------------------------------------------------------------

test("creates a valid comment", () => {
  const { comment, status } = createComment({
    postId: "1",
    authorName: "Alice",
    body: "Hello world",
  });
  assert.strictEqual(status, 201);
  assert.strictEqual(comment.postId, "1");
  assert.strictEqual(comment.authorName, "Alice");
  assert.ok(comment.body.includes("Hello world"));
  assert.strictEqual(comment.deleted, false);
  assert.strictEqual(comment.edited, false);
  assert.strictEqual(comment.parentId, null);
});

test("creates a reply attached to a parent comment", () => {
  const { comment: parent } = createComment({ postId: "1", authorName: "Alice", body: "Root" });
  const { comment: reply, status } = createComment({
    postId: "1",
    authorName: "Bob",
    body: "Reply",
    parentId: parent.id,
  });
  assert.strictEqual(status, 201);
  assert.strictEqual(reply.parentId, parent.id);
});

test("rejects missing postId", () => {
  const { status, error } = createComment({ authorName: "Alice", body: "Hi" });
  assert.strictEqual(status, 400);
  assert.ok(error);
});

test("rejects missing authorName", () => {
  const { status } = createComment({ postId: "1", body: "Hi" });
  assert.strictEqual(status, 400);
});

test("rejects missing body", () => {
  const { status } = createComment({ postId: "1", authorName: "Alice" });
  assert.strictEqual(status, 400);
});

test("rejects body exceeding max length", () => {
  const { status } = createComment({
    postId: "1",
    authorName: "Alice",
    body: "a".repeat(MAX_BODY_LENGTH + 1),
  });
  assert.strictEqual(status, 400);
});

test("rejects deep nesting (reply to a reply)", () => {
  const { comment: root } = createComment({ postId: "1", authorName: "A", body: "Root" });
  const { comment: child } = createComment({ postId: "1", authorName: "B", body: "Child", parentId: root.id });
  const { status } = createComment({ postId: "1", authorName: "C", body: "Grandchild", parentId: child.id });
  assert.strictEqual(status, 400);
});

// ---------------------------------------------------------------------------
// Edit within allowed time window
// ---------------------------------------------------------------------------

test("edit within window succeeds and marks comment as edited", () => {
  const { comment } = createComment({ postId: "1", authorName: "Alice", body: "Original" });
  const now = comment.createdAt + 1000; // 1 second later — well within window
  const { comment: updated, status } = editComment({ id: comment.id, body: "Updated", _now: now });
  assert.strictEqual(status, 200);
  assert.ok(updated.body.includes("Updated"));
  assert.strictEqual(updated.edited, true);
});

// ---------------------------------------------------------------------------
// Edit rejected outside the time window
// ---------------------------------------------------------------------------

test("edit outside window is rejected with 403", () => {
  const { comment } = createComment({ postId: "1", authorName: "Alice", body: "Original" });
  const tooLate = comment.createdAt + EDIT_WINDOW_MS + 1;
  const { status, error } = editComment({ id: comment.id, body: "Late edit", _now: tooLate });
  assert.strictEqual(status, 403);
  assert.ok(error);
});

test("edit on exactly the window boundary is rejected", () => {
  const { comment } = createComment({ postId: "1", authorName: "Alice", body: "Original" });
  const exactly = comment.createdAt + EDIT_WINDOW_MS;
  const { status } = editComment({ id: comment.id, body: "Boundary", _now: exactly });
  assert.strictEqual(status, 403);
});

test("edit on non-existent comment returns 404", () => {
  const { status } = editComment({ id: "9999", body: "X" });
  assert.strictEqual(status, 404);
});

test("edit on deleted comment returns 410", () => {
  const { comment } = createComment({ postId: "1", authorName: "Alice", body: "Hi" });
  deleteComment({ id: comment.id });
  const { status } = editComment({ id: comment.id, body: "Ghost edit", _now: comment.createdAt + 1 });
  assert.strictEqual(status, 410);
});

// ---------------------------------------------------------------------------
// Soft delete — thread preserved
// ---------------------------------------------------------------------------

test("delete marks comment as deleted and clears body", () => {
  const { comment } = createComment({ postId: "1", authorName: "Alice", body: "To be deleted" });
  const { comment: deleted, status } = deleteComment({ id: comment.id });
  assert.strictEqual(status, 200);
  assert.strictEqual(deleted.deleted, true);
  assert.strictEqual(deleted.body, "");
});

test("deleted comment still appears in thread listing", () => {
  const { comment: root } = createComment({ postId: "1", authorName: "Alice", body: "Root" });
  const { comment: reply } = createComment({ postId: "1", authorName: "Bob", body: "Reply", parentId: root.id });
  deleteComment({ id: root.id });
  const thread = getCommentsForPost("1");
  assert.strictEqual(thread.length, 2);
  const rootInThread = thread.find((c) => c.id === root.id);
  assert.strictEqual(rootInThread.deleted, true);
  assert.strictEqual(rootInThread.body, null); // API hides body
  assert.strictEqual(rootInThread.authorName, null); // API hides author
  const replyInThread = thread.find((c) => c.id === reply.id);
  assert.strictEqual(replyInThread.deleted, false);
  assert.ok(replyInThread.body);
});

test("replies to a deleted parent still link via parentId", () => {
  const { comment: parent } = createComment({ postId: "1", authorName: "Alice", body: "Parent" });
  const { comment: child } = createComment({ postId: "1", authorName: "Bob", body: "Child", parentId: parent.id });
  deleteComment({ id: parent.id });
  const thread = getCommentsForPost("1");
  const childInThread = thread.find((c) => c.id === child.id);
  assert.strictEqual(childInThread.parentId, parent.id);
});

// ---------------------------------------------------------------------------
// HTML / script injection rejected in comment body
// ---------------------------------------------------------------------------

test("script tag is escaped in comment body", () => {
  const { comment } = createComment({
    postId: "1",
    authorName: "Hacker",
    body: '<script>alert("xss")</script>',
  });
  assert.ok(!comment.body.includes("<script>"));
  assert.ok(comment.body.includes("&lt;script&gt;"));
});

test("HTML img onerror payload is escaped", () => {
  const { comment } = createComment({
    postId: "1",
    authorName: "Hacker",
    body: '<img src=x onerror="alert(1)">',
  });
  assert.ok(!comment.body.includes("<img"));
  assert.ok(comment.body.includes("&lt;img"));
});

test("HTML anchor tag is escaped", () => {
  const { comment } = createComment({
    postId: "1",
    authorName: "Hacker",
    body: '<a href="javascript:void(0)">click</a>',
  });
  assert.ok(!comment.body.includes("<a "));
});

test("plain text with < and > is safe to render", () => {
  const { comment } = createComment({
    postId: "1",
    authorName: "Alice",
    body: "1 < 2 and 3 > 2",
  });
  assert.ok(comment.body.includes("1 &lt; 2"));
  assert.ok(comment.body.includes("3 &gt; 2"));
});
