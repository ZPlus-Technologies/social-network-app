const { notFound } = require('../utils/errors');
const { pagination } = require('../utils/helpers');
const { publicUser } = require('../services/presenters');

exports.stats = async (req, res) => {
  const users = await req.repo.listUsers({ limit: 1000 });
  const today = new Date().toISOString().slice(0, 10);
  res.json({
    users: await req.repo.countUsers(), posts: await req.repo.countPosts(),
    comments: await req.repo.countComments(), messages: await req.repo.countMessages(),
    notifications: await req.repo.countNotifications(), stories: await req.repo.countStories(),
    newUsersToday: users.filter(u => String(u.createdAt).startsWith(today)).length,
    store: req.repo.kind,
  });
};
exports.listUsers = async (req, res) => {
  const { limit, skip } = pagination(req, 50);
  const users = await req.repo.listUsers({ search: req.query.search || '', limit, skip });
  res.json({ users: users.map(u => publicUser(u, req.user)) });
};
exports.updateUser = async (req, res) => {
  const u = await req.repo.findUserById(req.params.id);
  if (!u) throw notFound('User');
  const patch = {};
  for (const k of ['role', 'isBlocked', 'isVerified', 'isPrivate']) if (req.body[k] !== undefined) patch[k] = req.body[k];
  res.json({ user: publicUser(await req.repo.updateUser(u.id, patch), req.user) });
};
exports.deleteUser = async (req, res) => {
  const u = await req.repo.findUserById(req.params.id);
  if (!u) throw notFound('User');
  for (const p of await req.repo.listPosts({ authorIds: [u.id], limit: 1000 })) { await req.repo.deleteCommentsByPost(p.id); await req.repo.deletePost(p.id); }
  await req.repo.deleteUserRefreshTokens(u.id);
  await req.repo.deleteUser(u.id);
  res.status(204).end();
};
exports.deletePost = async (req, res) => {
  const p = await req.repo.findPostById(req.params.id);
  if (!p) throw notFound('Post');
  await req.repo.deleteCommentsByPost(p.id);
  await req.repo.deletePost(p.id);
  res.status(204).end();
};
