/**
 * End-to-end API tests — run with `npm test` (node:test + supertest, in-memory store, no DB needed).
 */
const { describe, it, before } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { createApp } = require('../src/app');
const { MemoryRepository } = require('../src/repositories');

let app, repo, alice, bob, carol, admin, aliceToken, bobToken, carolToken, adminToken, postId, commentId, convId, storyId;

const reg = (name, username, email) => request(app).post('/api/auth/register').send({ name, username, email, password: 'password123' });
const login = (email) => request(app).post('/api/auth/login').send({ email, password: 'password123' });
const auth = (t) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  repo = new MemoryRepository(null); // ephemeral, no file
  app = createApp({ repo });
  // seed an admin directly (registration always creates role=user)
  admin = await repo.createUser({ name: 'Admin', username: 'admin', email: 'admin@test.app', passwordHash: await bcrypt.hash('password123', 12), role: 'admin' });
  adminToken = (await login('admin@test.app')).body.accessToken;
});

describe('health & auth', () => {
  it('GET /api/health', async () => {
    const r = await request(app).get('/api/health'); assert.equal(r.status, 200); assert.equal(r.body.status, 'ok');
  });
  it('register validates input (422)', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: '', username: 'x!', email: 'nope', password: 'short' });
    assert.equal(r.status, 422);
  });
  it('register alice, bob, carol', async () => {
    alice = (await reg('Alice', 'alice', 'alice@test.app')).body;
    bob = (await reg('Bob', 'bob', 'bob@test.app')).body;
    carol = (await reg('Carol', 'carol', 'carol@test.app')).body;
    assert.ok(alice.accessToken && bob.accessToken);
    aliceToken = alice.accessToken; bobToken = bob.accessToken; carolToken = carol.accessToken;
    assert.equal(alice.user.passwordHash, undefined); // never leaked
  });
  it('duplicate email/username -> 409', async () => {
    assert.equal((await reg('Alice2', 'alice2', 'alice@test.app')).status, 409);
    assert.equal((await reg('Alice2', 'alice', 'alice2@test.app')).status, 409);
  });
  it('login wrong password -> 401, correct -> 200, by username works', async () => {
    assert.equal((await request(app).post('/api/auth/login').send({ email: 'alice@test.app', password: 'wrongwrong' })).status, 401);
    assert.equal((await login('alice@test.app')).status, 200);
    assert.equal((await request(app).post('/api/auth/login').send({ email: 'alice', password: 'password123' })).status, 200);
  });
  it('protected route without token -> 401', async () => {
    assert.equal((await request(app).get('/api/auth/me')).status, 401);
    assert.equal((await request(app).get('/api/auth/me').set(auth('garbage'))).status, 401);
  });
  it('GET /auth/me returns own email', async () => {
    const r = await request(app).get('/api/auth/me').set(auth(aliceToken));
    assert.equal(r.body.user.email, 'alice@test.app');
  });
  it('refresh rotation: old cookie dies, new works; logout kills it', async () => {
    const agent = request.agent(app);
    const l = await agent.post('/api/auth/login').send({ email: 'bob@test.app', password: 'password123' });
    assert.equal(l.status, 200);
    const r1 = await agent.post('/api/auth/refresh'); assert.equal(r1.status, 200); assert.ok(r1.body.accessToken);
    await agent.post('/api/auth/logout');
    assert.equal((await agent.post('/api/auth/refresh')).status, 401);
  });
  it('forgot/reset password flow (dev token)', async () => {
    const f = await request(app).post('/api/auth/forgot-password').send({ email: 'carol@test.app' });
    assert.equal(f.status, 200); assert.ok(f.body.resetToken);
    assert.equal((await request(app).post('/api/auth/reset-password').send({ token: f.body.resetToken, password: 'newpassword99' })).status, 200);
    assert.equal((await request(app).post('/api/auth/login').send({ email: 'carol@test.app', password: 'newpassword99' })).status, 200);
    carolToken = (await request(app).post('/api/auth/login').send({ email: 'carol@test.app', password: 'newpassword99' })).body.accessToken;
  });
});

describe('users: profile, follow, block', () => {
  it('update profile', async () => {
    const r = await request(app).patch('/api/users/me').set(auth(aliceToken)).send({ bio: 'Hello #NodeJS', location: 'Berlin' });
    assert.equal(r.body.user.bio, 'Hello #NodeJS'); assert.equal(r.body.user.location, 'Berlin');
  });
  it('alice follows bob; bob follows alice; carol does not follow anyone yet', async () => {
    assert.equal((await request(app).post(`/api/users/${bob.user.id}/follow`).set(auth(aliceToken))).status, 200);
    assert.equal((await request(app).post(`/api/users/${alice.user.id}/follow`).set(auth(bobToken))).status, 200);
    const followers = await request(app).get(`/api/users/${bob.user.id}/followers`).set(auth(aliceToken));
    assert.equal(followers.body.users.length, 1);
    const suggestions = await request(app).get('/api/users/suggestions').set(auth(aliceToken));
    assert.ok(suggestions.body.users.some(u => u.username === 'carol'));
    assert.ok(!suggestions.body.users.some(u => u.username === 'bob'));
  });
  it('cannot follow yourself -> 400', async () => {
    assert.equal((await request(app).post(`/api/users/${alice.user.id}/follow`).set(auth(aliceToken))).status, 400);
  });
  it('get user by username, 404 for missing', async () => {
    assert.equal((await request(app).get('/api/users/bob').set(auth(aliceToken))).body.user.username, 'bob');
    assert.equal((await request(app).get('/api/users/nobody123').set(auth(aliceToken))).status, 404);
  });
});

describe('posts: CRUD, feed, like, bookmark, share', () => {
  it('create post with hashtag + mention', async () => {
    const r = await request(app).post('/api/posts').set(auth(bobToken)).send({ content: 'Hello @alice check out #NodeJS #webdev' });
    assert.equal(r.status, 201); postId = r.body.post.id;
    assert.deepEqual(r.body.post.hashtags.sort(), ['nodejs', 'webdev']);
    assert.equal(r.body.post.mentions.length, 1);
    assert.equal(r.body.post.author.username, 'bob');
  });
  it('empty post -> 400', async () => {
    assert.equal((await request(app).post('/api/posts').set(auth(bobToken)).send({ content: '  ' })).status, 400);
  });
  it('carol post is NOT in alice feed (not following); bob post IS', async () => {
    await request(app).post('/api/posts').set(auth(carolToken)).send({ content: 'carol secret post #nodejs' });
    const feed = await request(app).get('/api/posts/feed').set(auth(aliceToken));
    assert.ok(feed.body.posts.some(p => p.id === postId));
    assert.ok(!feed.body.posts.some(p => p.content.includes('carol secret')));
  });
  it('explore + trending hashtags', async () => {
    const ex = await request(app).get('/api/posts/explore').set(auth(aliceToken));
    assert.ok(ex.body.posts.length >= 2);
    const tags = await request(app).get('/api/posts/trending/hashtags');
    assert.ok(tags.body.hashtags.some(h => h.tag === 'nodejs'));
  });
  it('like toggles + notifies author', async () => {
    const r1 = await request(app).post(`/api/posts/${postId}/like`).set(auth(aliceToken));
    assert.equal(r1.body.liked, true); assert.equal(r1.body.likeCount, 1);
    const r2 = await request(app).post(`/api/posts/${postId}/like`).set(auth(aliceToken));
    assert.equal(r2.body.liked, false);
    await request(app).post(`/api/posts/${postId}/like`).set(auth(aliceToken)); // like again for notification check
    const notifs = await request(app).get('/api/notifications').set(auth(bobToken));
    assert.ok(notifs.body.notifications.some(n => n.type === 'like' && n.postId === postId));
    assert.ok(notifs.body.unreadCount >= 1);
  });
  it('bookmark + share/repost', async () => {
    const b = await request(app).post(`/api/posts/${postId}/bookmark`).set(auth(aliceToken));
    assert.equal(b.body.bookmarked, true);
    const mine = await request(app).get('/api/users/me/bookmarks').set(auth(aliceToken));
    assert.ok(mine.body.posts.some(p => p.id === postId));
    const share = await request(app).post(`/api/posts/${postId}/share`).set(auth(aliceToken)).send({ content: 'great post!' });
    assert.equal(share.status, 201); assert.equal(share.body.post.originalPostId, postId);
  });
  it('only author can edit/delete', async () => {
    assert.equal((await request(app).patch(`/api/posts/${postId}`).set(auth(aliceToken)).send({ content: 'hacked' })).status, 403);
    const ok = await request(app).patch(`/api/posts/${postId}`).set(auth(bobToken)).send({ content: 'edited by bob #nodejs' });
    assert.equal(ok.body.post.content, 'edited by bob #nodejs');
  });
});

describe('comments', () => {
  it('comment + reply + like + nested list', async () => {
    const c = await request(app).post(`/api/posts/${postId}/comments`).set(auth(aliceToken)).send({ content: 'Nice post!' });
    assert.equal(c.status, 201); commentId = c.body.comment.id;
    const reply = await request(app).post(`/api/posts/${postId}/comments`).set(auth(bobToken)).send({ content: 'Thanks!', parentId: commentId });
    assert.equal(reply.status, 201);
    const like = await request(app).post(`/api/comments/${commentId}/like`).set(auth(bobToken));
    assert.equal(like.body.liked, true);
    const list = await request(app).get(`/api/posts/${postId}/comments`).set(auth(aliceToken));
    assert.equal(list.body.comments.length, 1);
    assert.equal(list.body.comments[0].replies.length, 1);
  });
  it('invalid parent -> 400; stranger cannot delete comment', async () => {
    assert.equal((await request(app).post(`/api/posts/${postId}/comments`).set(auth(aliceToken)).send({ content: 'x', parentId: 'nope' })).status, 400);
    assert.equal((await request(app).delete(`/api/comments/${commentId}`).set(auth(carolToken))).status, 403);
  });
});

describe('stories, notifications, messaging, search', () => {
  it('story create/list/view/delete (24h expiry)', async () => {
    const s = await request(app).post('/api/stories').set(auth(bobToken)).send({ mediaUrl: 'https://picsum.photos/seed/x/600/900', caption: 'hi' });
    assert.equal(s.status, 201); storyId = s.body.story.id;
    assert.ok(new Date(s.body.story.expiresAt) > new Date());
    const feed = await request(app).get('/api/stories/feed').set(auth(aliceToken));
    assert.ok(feed.body.stories.some(x => x.id === storyId));
    assert.equal((await request(app).post(`/api/stories/${storyId}/view`).set(auth(aliceToken))).status, 200);
    assert.equal((await request(app).delete(`/api/stories/${storyId}`).set(auth(aliceToken))).status, 403);
    assert.equal((await request(app).delete(`/api/stories/${storyId}`).set(auth(bobToken))).status, 204);
  });
  it('notifications: mark read / read-all', async () => {
    const list = await request(app).get('/api/notifications?unreadOnly=true').set(auth(bobToken));
    assert.ok(list.body.notifications.length >= 1);
    const id = list.body.notifications[0].id;
    assert.equal((await request(app).patch(`/api/notifications/${id}/read`).set(auth(bobToken))).status, 200);
    assert.equal((await request(app).patch('/api/notifications/read-all').set(auth(bobToken))).status, 200);
    assert.equal((await request(app).get('/api/notifications/unread-count').set(auth(bobToken))).body.unreadCount, 0);
  });
  it('messaging: conversation, send, unread, mark read', async () => {
    const conv = await request(app).post('/api/conversations').set(auth(aliceToken)).send({ receiverId: bob.user.id });
    assert.equal(conv.status, 201); convId = conv.body.conversation.id;
    const msg = await request(app).post(`/api/conversations/${convId}/messages`).set(auth(aliceToken)).send({ content: 'hey bob' });
    assert.equal(msg.status, 201);
    const list = await request(app).get('/api/conversations').set(auth(bobToken));
    assert.equal(list.body.conversations[0].unreadCount, 1);
    assert.equal(list.body.conversations[0].lastMessage.content, 'hey bob');
    await request(app).patch(`/api/conversations/${convId}/read`).set(auth(bobToken));
    const list2 = await request(app).get('/api/conversations').set(auth(bobToken));
    assert.equal(list2.body.conversations[0].unreadCount, 0);
    // carol is not a participant
    assert.equal((await request(app).get(`/api/conversations/${convId}/messages`).set(auth(carolToken))).status, 403);
    // direct message shortcut
    const dm = await request(app).post('/api/messages').set(auth(bobToken)).send({ receiverId: alice.user.id, content: 'hi alice' });
    assert.equal(dm.status, 201);
  });
  it('search users / posts / hashtags', async () => {
    const byUser = await request(app).get('/api/search?q=bob&type=users').set(auth(aliceToken));
    assert.ok(byUser.body.users.some(u => u.username === 'bob'));
    const byTag = await request(app).get('/api/search?q=%23nodejs&type=hashtags').set(auth(aliceToken));
    assert.ok(byTag.body.hashtags.some(h => h.tag === 'nodejs'));
    const byPost = await request(app).get('/api/search?q=edited&type=posts').set(auth(aliceToken));
    assert.ok(byPost.body.posts.length >= 1);
  });
});

describe('block, admin, cleanup', () => {
  it('non-admin cannot access admin routes', async () => {
    assert.equal((await request(app).get('/api/admin/stats').set(auth(aliceToken))).status, 403);
  });
  it('admin stats + block a user', async () => {
    const stats = await request(app).get('/api/admin/stats').set(auth(adminToken));
    assert.equal(stats.body.users, 4); assert.ok(stats.body.posts >= 2);
    assert.equal((await request(app).patch(`/api/admin/users/${carol.user.id}`).set(auth(adminToken)).send({ isBlocked: true })).status, 200);
    assert.equal((await request(app).post('/api/auth/login').send({ email: 'carol@test.app', password: 'newpassword99' })).status, 403); // correct pw, but blocked
    await request(app).patch(`/api/admin/users/${carol.user.id}`).set(auth(adminToken)).send({ isBlocked: false });
  });
  it('block hides user; unblock restores', async () => {
    await request(app).post(`/api/users/${carol.user.id}/block`).set(auth(aliceToken));
    assert.equal((await request(app).get(`/api/users/${carol.user.id}`).set(auth(aliceToken))).status, 403);
    await request(app).delete(`/api/users/${carol.user.id}/block`).set(auth(aliceToken));
    assert.equal((await request(app).get(`/api/users/${carol.user.id}`).set(auth(aliceToken))).status, 200);
  });
  it('delete post cascades comments', async () => {
    assert.equal((await request(app).delete(`/api/posts/${postId}`).set(auth(bobToken))).status, 204);
    assert.equal((await request(app).get(`/api/posts/${postId}`).set(auth(aliceToken))).status, 404);
    assert.equal((await request(app).get(`/api/posts/${postId}/comments`).set(auth(aliceToken))).status, 404);
  });
  it('unknown route -> 404 json', async () => {
    const r = await request(app).get('/api/nope'); assert.equal(r.status, 404); assert.ok(r.body.error);
  });
});
