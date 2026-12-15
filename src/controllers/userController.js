const { ApiError, notFound } = require('../utils/errors');
const { pagination } = require('../utils/helpers');
const { publicUser, enrichPosts } = require('../services/presenters');
const { notify } = require('../services/notify');

async function resolveUser(req, idOrUsername) {
  const byId = await req.repo.findUserById(idOrUsername);
  const user = byId || await req.repo.findUserByUsername(idOrUsername);
  if (!user) throw notFound('User');
  return user;
}
const isBlockedEitherWay = (viewer, other) =>
  viewer && ((viewer.blocked || []).includes(other.id) || (other.blocked || []).includes(viewer.id));

exports.getUser = async (req, res) => {
  const user = await resolveUser(req, req.params.id);
  if (isBlockedEitherWay(req.user, user)) throw new ApiError(403, 'User is blocked');
  res.json({ user: publicUser(user, req.user) });
};
exports.listUsers = async (req, res) => {
  const { limit, skip } = pagination(req);
  const users = await req.repo.listUsers({ search: req.query.search || '', limit, skip });
  res.json({ users: users.filter(u => !u.isBlocked).map(u => publicUser(u, req.user)) });
};
exports.updateMe = async (req, res) => {
  const allowed = {};
  for (const k of ['name', 'bio', 'location', 'website', 'isPrivate']) if (req.body[k] !== undefined) allowed[k] = req.body[k];
  const updated = await req.repo.updateUser(req.user.id, allowed);
  res.json({ user: publicUser(updated, updated) });
};
exports.uploadAvatar = async (req, res) => {
  if (!req.file) throw new ApiError(400, 'No file uploaded (field: avatar)');
  const u = await req.repo.updateUser(req.user.id, { avatar: `/uploads/${req.file.filename}` });
  res.json({ user: publicUser(u, u) });
};
exports.uploadCover = async (req, res) => {
  if (!req.file) throw new ApiError(400, 'No file uploaded (field: cover)');
  const u = await req.repo.updateUser(req.user.id, { cover: `/uploads/${req.file.filename}` });
  res.json({ user: publicUser(u, u) });
};
exports.follow = async (req, res) => {
  const target = await resolveUser(req, req.params.id);
  if (target.id === req.user.id) throw new ApiError(400, 'You cannot follow yourself');
  if (isBlockedEitherWay(req.user, target)) throw new ApiError(403, 'Blocked users cannot be followed');
  if (!req.user.following.includes(target.id)) {
    await req.repo.updateUser(req.user.id, { following: [...req.user.following, target.id] });
    await req.repo.updateUser(target.id, { followers: [...target.followers, req.user.id] });
    await notify(req.repo, req.io, { recipientId: target.id, actorId: req.user.id, type: 'follow', message: `${req.user.name} followed you` });
  }
  res.json({ following: true });
};
exports.unfollow = async (req, res) => {
  const target = await resolveUser(req, req.params.id);
  await req.repo.updateUser(req.user.id, { following: req.user.following.filter(x => x !== target.id) });
  await req.repo.updateUser(target.id, { followers: target.followers.filter(x => x !== req.user.id) });
  res.json({ following: false });
};
exports.followers = async (req, res) => {
  const user = await resolveUser(req, req.params.id); const { limit, skip } = pagination(req);
  const all = await Promise.all((user.followers || []).slice(skip, skip + limit).map(id => req.repo.findUserById(id)));
  res.json({ users: all.filter(Boolean).map(u => publicUser(u, req.user)) });
};
exports.following = async (req, res) => {
  const user = await resolveUser(req, req.params.id); const { limit, skip } = pagination(req);
  const all = await Promise.all((user.following || []).slice(skip, skip + limit).map(id => req.repo.findUserById(id)));
  res.json({ users: all.filter(Boolean).map(u => publicUser(u, req.user)) });
};
exports.suggestions = async (req, res) => {
  const { limit } = pagination(req, 5);
  const users = await req.repo.listUsers({ limit: 50 });
  const mine = new Set([req.user.id, ...req.user.following, ...(req.user.blocked || [])]);
  res.json({ users: users.filter(u => !mine.has(u.id) && !u.isBlocked).slice(0, limit).map(u => publicUser(u, req.user)) });
};
exports.block = async (req, res) => {
  const target = await resolveUser(req, req.params.id);
  if (target.id === req.user.id) throw new ApiError(400, 'Cannot block yourself');
  const blocked = [...new Set([...(req.user.blocked || []), target.id])];
  await req.repo.updateUser(req.user.id, { blocked, following: req.user.following.filter(x => x !== target.id) });
  await req.repo.updateUser(target.id, { followers: target.followers.filter(x => x !== req.user.id) });
  res.json({ blocked: true });
};
exports.unblock = async (req, res) => {
  const target = await resolveUser(req, req.params.id);
  await req.repo.updateUser(req.user.id, { blocked: (req.user.blocked || []).filter(x => x !== target.id) });
  res.json({ blocked: false });
};
exports.myBookmarks = async (req, res) => {
  const { limit, skip } = pagination(req);
  const posts = await req.repo.listPosts({ ids: req.user.bookmarks || [], limit, skip });
  res.json({ posts: await enrichPosts(req.repo, posts, req.user) });
};
exports.userPosts = async (req, res) => {
  const user = await resolveUser(req, req.params.id); const { limit, skip } = pagination(req);
  if (user.isPrivate && req.user?.id !== user.id && !(req.user?.following || []).includes(user.id)) {
    return res.json({ posts: [], private: true });
  }
  const posts = await req.repo.listPosts({ authorIds: [user.id], limit, skip });
  res.json({ posts: await enrichPosts(req.repo, posts, req.user) });
};
