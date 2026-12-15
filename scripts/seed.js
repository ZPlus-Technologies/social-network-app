/**
 * Seed demo data:  npm run seed
 * Creates admin + 4 demo users, follows, posts, likes, comments, a story and a chat.
 * Demo login: alice@demo.app / demo1234   •   Admin: admin@social.app / Admin123!
 */
const bcrypt = require('bcryptjs');
const env = require('../src/config/env');
const { connectDB } = require('../src/config/db');
const { createRepository } = require('../src/repositories');
const { extractHashtags, extractMentions } = require('../src/utils/helpers');

async function main() {
  if (env.mongoUri) await connectDB(env.mongoUri);
  const repo = createRepository();
  if (await repo.findUserByEmail('alice@demo.app')) { console.log('Already seeded (alice@demo.app exists). Delete data/db.json to re-seed.'); process.exit(0); }

  const mk = async (name, username, email, password, extra = {}) =>
    repo.createUser({ name, username, email, passwordHash: await bcrypt.hash(password, 12), bio: extra.bio || '', avatar: `https://api.dicebear.com/9.x/initials/svg?seed=${name}`, ...extra });

  const admin = await mk('Site Admin', 'admin', 'admin@social.app', 'Admin123!', { role: 'admin', isVerified: true, bio: 'Platform administrator' });
  const alice = await mk('Alice Johnson', 'alice', 'alice@demo.app', 'demo1234', { bio: 'Building things with Node.js 🚀', location: 'Berlin', isVerified: true });
  const bob = await mk('Bob Smith', 'bob', 'bob@demo.app', 'demo1234', { bio: 'Photographer & coffee lover 📸', location: 'Lisbon' });
  const carol = await mk('Carol Lee', 'carol', 'carol@demo.app', 'demo1234', { bio: 'Designer. Minimalism is a feature.', location: 'Toronto' });
  const dave = await mk('Dave Kumar', 'dave', 'dave@demo.app', 'demo1234', { bio: 'Open source contributor', location: 'Bangalore' });

  const follow = async (a, b) => { await repo.updateUser(a.id, { following: [...a.following, b.id] }); await repo.updateUser(b.id, { followers: [...b.followers, a.id] }); };
  await follow(alice, bob); await follow(alice, carol); await follow(bob, alice); await follow(carol, alice); await follow(dave, alice); await follow(bob, carol);

  const post = async (author, content, extra = {}) => {
    const mentions = [];
    for (const n of extractMentions(content)) { const u = await repo.findUserByUsername(n); if (u) mentions.push(u.id); }
    return repo.createPost({ authorId: author.id, content, hashtags: extractHashtags(content), mentions, ...extra });
  };
  const p1 = await post(alice, 'Hello world! 👋 Just launched my new #NodeJS social app. Auth, feed, chat, stories — all in one. #buildinpublic');
  const p2 = await post(bob, 'Golden hour in Lisbon hits different 🌅 #photography #travel', { media: [{ url: 'https://picsum.photos/seed/lisbon/900/600', type: 'image' }] });
  const p3 = await post(carol, 'Less, but better. New portfolio piece on @alice\'s design system — thoughts? #design');
  const p4 = await post(dave, 'Hot take: your feed algorithm should be chronological. Fight me. #webdev');
  const p5 = await post(alice, 'Shipped realtime chat with Socket.IO today 💬 Typing indicators, read receipts, the works. #NodeJS #realtime');

  await repo.updatePost(p1.id, { likes: [bob.id, carol.id, dave.id] });
  await repo.updatePost(p2.id, { likes: [alice.id, carol.id] });
  await repo.updatePost(p5.id, { likes: [bob.id, dave.id] });

  const c1 = await repo.createComment({ postId: p1.id, authorId: bob.id, content: 'This is awesome! Congrats 🎉' });
  await repo.createComment({ postId: p1.id, authorId: alice.id, parentId: c1.id, content: 'Thanks @bob! Try the chat next' });
  await repo.createComment({ postId: p3.id, authorId: alice.id, content: 'Love the minimal direction. Ship it!' });

  await repo.createStory({ authorId: bob.id, media: { url: 'https://picsum.photos/seed/story1/600/900', type: 'image' }, caption: 'Lisbon mornings ☀️', expiresAt: new Date(Date.now() + 24 * 3600e3).toISOString() });

  const conv = await repo.findOrCreateConversation(alice.id, bob.id);
  await repo.createMessage({ conversationId: conv.id, senderId: alice.id, receiverId: bob.id, content: 'Hey Bob! Saw your Lisbon photo 😍' });
  await repo.createMessage({ conversationId: conv.id, senderId: bob.id, receiverId: alice.id, content: 'Thanks Alice! Posting more soon 📸' });

  await repo.createNotification({ recipientId: alice.id, actorId: bob.id, type: 'like', postId: p1.id, message: 'Bob Smith liked your post' });
  await repo.createNotification({ recipientId: alice.id, actorId: bob.id, type: 'follow', message: 'Bob Smith followed you' });

  console.log('\n✅ Seed complete!');
  console.log('   Admin : admin@social.app / Admin123!');
  console.log('   Demo  : alice@demo.app  / demo1234  (also bob/carol/dave@demo.app)');
  console.log(`   Store : ${repo.kind}\n`);
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
