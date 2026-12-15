/**
 * One-off verification: exercise the full HTTP API against MongoRepository
 * (Mongoose 9) backed by an in-memory mongod. Not part of `npm test`.
 * Usage: node scripts/verify-mongo.js
 */
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const request = require('supertest');

(async () => {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  console.log('connected:', uri, '| mongoose', require('mongoose/package.json').version);

  const { createApp } = require('../src/app');
  const { MongoRepository } = require('../src/repositories');
  const repo = new MongoRepository();
  const app = createApp({ repo });
  const fails = [];
  const check = (name, cond, extra = '') => { console.log(`${cond ? '✔' : '✘ FAIL'} ${name} ${extra}`); if (!cond) fails.push(name); };

  await repo.ping(); check('ping', true);
  const a = await request(app).post('/api/auth/register').send({ name: 'Alice', username: 'alice', email: 'alice@test.app', password: 'password123' });
  check('register alice', a.status === 201, `status=${a.status} ${JSON.stringify(a.body).slice(0, 160)}`);
  const b = await request(app).post('/api/auth/register').send({ name: 'Bob', username: 'bob', email: 'bob@test.app', password: 'password123' });
  check('register bob', b.status === 201, `status=${b.status}`);
  const tokA = a.body.accessToken, tokB = b.body.accessToken, bobId = b.body.user.id;
  const auth = (t) => ({ Authorization: `Bearer ${t}` });

  let r = await request(app).post(`/api/users/${bobId}/follow`).set(auth(tokA));
  check('follow (findByIdAndUpdate new:true)', r.status === 200, `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);

  r = await request(app).post('/api/posts').set(auth(tokB)).send({ content: 'hello mongo #test @alice' });
  check('create post', r.status === 201, `status=${r.status} ${JSON.stringify(r.body).slice(0, 160)}`);
  const postId = r.body.post?.id;

  r = await request(app).get('/api/posts/feed').set(auth(tokA));
  check('feed contains bob post', r.status === 200 && (r.body.posts || []).some(p => p.id === postId), `n=${r.body.posts?.length}`);

  r = await request(app).post(`/api/posts/${postId}/like`).set(auth(tokA));
  check('like post', r.status === 200 && r.body.liked === true, `status=${r.status}`);

  r = await request(app).post(`/api/posts/${postId}/comments`).set(auth(tokA)).send({ content: 'nice!' });
  check('comment', r.status === 201, `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);

  r = await request(app).post('/api/conversations').set(auth(tokA)).send({ receiverId: bobId });
  const convId = r.body.conversation?.id;
  check('conversation', !!convId, `status=${r.status}`);
  r = await request(app).post(`/api/conversations/${convId}/messages`).set(auth(tokA)).send({ content: 'hi bob' });
  check('send message', r.status === 201, `status=${r.status}`);
  r = await request(app).get(`/api/conversations/${convId}/messages`).set(auth(tokB));
  check('bob reads messages', r.status === 200 && r.body.messages?.length >= 1, `n=${r.body.messages?.length}`);

  r = await request(app).get('/api/notifications').set(auth(tokB));
  check('notifications', r.status === 200 && r.body.notifications?.length >= 1, `n=${r.body.notifications?.length}`);

  r = await request(app).get('/api/search?q=ali&type=users').set(auth(tokA));
  check('search users (escaped regex)', r.status === 200 && r.body.users?.some(u => u.username === 'alice'), `status=${r.status}`);
  r = await request(app).get('/api/search?q=%5B&type=users').set(auth(tokA));
  check('search "[" does not 500', r.status === 200, `status=${r.status}`);

  r = await request(app).post('/api/stories').set(auth(tokB)).send({ content: 'story', mediaUrl: 'https://example.com/s.jpg' });
  check('create story', r.status === 201, `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);

  r = await request(app).get('/api/posts/trending/hashtags');
  check('trending hashtags (aggregate)', r.status === 200 && r.body.hashtags?.[0]?.tag === 'test', JSON.stringify(r.body.hashtags));

  r = await request(app).get('/api/ready');
  check('GET /ready', r.status === 200 && r.body.store === 'mongodb', `status=${r.status} store=${r.body.store}`);

  await mongoose.disconnect();
  await mongod.stop();
  console.log(fails.length ? `\n✘ ${fails.length} FAILURES: ${fails.join(', ')}` : '\n✔ MONGO VERIFICATION PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch(async (e) => { console.error('verify-mongo crashed:', e); process.exit(1); });
