/**
 * Live smoke test against a running server.
 * Usage:  PORT=4100 node src/server.js &  then  node scripts/smoke.js
 *         BASE_URL=http://localhost:4100 node scripts/smoke.js
 * Exits non-zero on first failure. Uses unique users per run.
 */
const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 4000}`;
const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
let failures = 0;

async function call(method, path, { token, body, cookie } = {}) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: res.status, json, headers: res.headers };
}
function check(name, cond, extra = '') {
  console.log(`${cond ? '✔' : '✘ FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures++;
}
const creds = (n) => ({ username: `${n}${suffix}`, email: `${n}${suffix}@test.app`, password: 'password123', name: n });

(async () => {
  console.log(`Smoke against ${BASE}`);
  let r = await call('GET', '/health');
  check('GET /health', r.status === 200, `status=${r.status}`);

  const a = await call('POST', '/auth/register', { body: creds('alice') });
  check('register alice', a.status === 201, `status=${a.status} ${JSON.stringify(a.json).slice(0, 200)}`);
  const b = await call('POST', '/auth/register', { body: creds('bob') });
  check('register bob', b.status === 201, `status=${b.status}`);
  const tokA = a.json.accessToken, tokB = b.json.accessToken;
  if (!tokA || !tokB) { console.log('No tokens — aborting'); process.exit(1); }

  r = await call('GET', '/auth/me', { token: tokA });
  check('GET /auth/me', r.status === 200 && r.json.user?.email?.includes('alice'), `status=${r.status}`);

  const bobId = b.json.user.id;
  r = await call('POST', `/users/${bobId}/follow`, { token: tokA });
  check('alice follows bob', r.status === 200, `status=${r.status} ${JSON.stringify(r.json).slice(0, 160)}`);

  r = await call('POST', '/posts', { token: tokB, body: { content: 'hello smoke #test' } });
  check('bob creates post', r.status === 201, `status=${r.status} ${JSON.stringify(r.json).slice(0, 160)}`);
  const postId = r.json.post?.id;

  r = await call('GET', '/posts/feed', { token: tokA });
  check('alice feed contains bob post', r.status === 200 && (r.json.posts || []).some(p => p.id === postId), `status=${r.status} n=${r.json.posts?.length}`);

  r = await call('POST', `/posts/${postId}/like`, { token: tokA });
  check('alice likes post', r.status === 200, `status=${r.status}`);

  r = await call('POST', '/stories', { token: tokB, body: { content: 'my story', mediaUrl: 'https://example.com/story.jpg' } });
  check('bob creates story', r.status === 201, `status=${r.status} ${JSON.stringify(r.json).slice(0, 160)}`);

  r = await call('GET', '/stories/feed', { token: tokA });
  check('GET /stories/feed', r.status === 200 && Array.isArray(r.json.stories), `status=${r.status} ${JSON.stringify(r.json).slice(0, 160)}`);

  r = await call('POST', '/conversations', { token: tokA, body: { receiverId: bobId } });
  check('create conversation', r.status === 200 || r.status === 201, `status=${r.status} ${JSON.stringify(r.json).slice(0, 200)}`);
  const convId = r.json.conversation?.id || r.json.id;
  check('conversation id present', !!convId, `keys=${Object.keys(r.json)}`);

  if (convId) {
    r = await call('POST', `/conversations/${convId}/messages`, { token: tokA, body: { content: 'hi bob' } });
    check('send message', r.status === 201, `status=${r.status} ${JSON.stringify(r.json).slice(0, 160)}`);
    r = await call('GET', `/conversations/${convId}/messages`, { token: tokB });
    check('bob reads messages', r.status === 200 && (r.json.messages || []).length >= 1, `status=${r.status} n=${r.json.messages?.length}`);
  }

  r = await call('GET', '/conversations', { token: tokA });
  check('GET /conversations', r.status === 200 && Array.isArray(r.json.conversations), `status=${r.status}`);

  r = await call('GET', '/notifications', { token: tokB });
  check('GET /notifications (bob)', r.status === 200, `status=${r.status} n=${r.json.notifications?.length}`);

  r = await call('GET', `/search?q=test&type=posts`, { token: tokA });
  check('GET /search', r.status === 200, `status=${r.status}`);

  r = await call('GET', '/nope');
  check('unknown route -> 404 json', r.status === 404, `status=${r.status}`);

  console.log(failures ? `\n✘ ${failures} failure(s)` : '\n✔ SMOKE PASSED');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error('Smoke crashed:', e); process.exit(1); });
