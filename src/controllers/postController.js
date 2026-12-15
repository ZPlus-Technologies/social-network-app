const { ApiError, notFound } = require('../utils/errors');
const { pagination, extractHashtags, extractMentions } = require('../utils/helpers');
const { enrichPost, enrichPosts } = require('../services/presenters');
const { notify } = require('../services/notify');
const { toMedia } = require('../middleware/upload');

async function resolveMentions(repo, content) {
  const ids = [];
  for (const name of extractMentions(content)) { const u = await repo.findUserByUsername(name); if (u) ids.push(u.id); }
  return ids;
}
async function getPostOr404(req, id) { const p = await req.repo.findPostById(id); if (!p) throw notFound('Post'); return p; }
const canSee = (viewer, author) => {
  if (!author) return true;
  if (viewer && ((viewer.blocked || []).includes(author.id) || (author.blocked || []).includes(viewer.id))) return false;
  return true;
};

exports.createPost = async (req, res) => {
  const content = (req.body.content || '').trim();
  const media = toMedia(req.files || []);
  if (!content && !media.length) throw new ApiError(400, 'Post needs text or media');
  const mentions = await resolveMentions(req.repo, content);
  const post = await req.repo.createPost({ authorId: req.user.id, content, media, hashtags: extractHashtags(content), mentions });
  for (const mid of mentions) await notify(req.repo, req.io, { recipientId: mid, actorId: req.user.id, type: 'mention', postId: post.id, message: `${req.user.name} mentioned you` });
  const enriched = await enrichPost(req.repo, post, req.user); // enrich once, reuse for broadcast + response
  if (req.io) req.io.emit('post:new', enriched);
  res.status(201).json({ post: enriched });
};
exports.getPost = async (req, res) => {
  const post = await getPostOr404(req, req.params.id);
  const author = await req.repo.findUserById(post.authorId);
  if (!canSee(req.user, author)) throw new ApiError(403, 'Post not available');
  res.json({ post: await enrichPost(req.repo, post, req.user) });
};
exports.updatePost = async (req, res) => {
  const post = await getPostOr404(req, req.params.id);
  if (post.authorId !== req.user.id && req.user.role !== 'admin') throw new ApiError(403, 'Not your post');
  const content = (req.body.content ?? post.content).trim();
  const updated = await req.repo.updatePost(post.id, { content, hashtags: extractHashtags(content), mentions: await resolveMentions(req.repo, content) });
  res.json({ post: await enrichPost(req.repo, updated, req.user) });
};
exports.deletePost = async (req, res) => {
  const post = await getPostOr404(req, req.params.id);
  if (post.authorId !== req.user.id && req.user.role !== 'admin') throw new ApiError(403, 'Not your post');
  await req.repo.deleteCommentsByPost(post.id);
  await req.repo.deletePost(post.id);
  for (const u of await req.repo.listUsers({ limit: 1000 })) if ((u.bookmarks || []).includes(post.id)) await req.repo.updateUser(u.id, { bookmarks: u.bookmarks.filter(b => b !== post.id) });
  res.status(204).end();
};
exports.feed = async (req, res) => {
  const { limit, skip } = pagination(req);
  const authorIds = [req.user.id, ...(req.user.following || [])];
  const posts = await req.repo.listPosts({ authorIds, limit, skip });
  const visible = [];
  for (const p of posts) { const a = await req.repo.findUserById(p.authorId); if (canSee(req.user, a)) visible.push(p); }
  res.json({ posts: await enrichPosts(req.repo, visible, req.user), limit, skip });
};
exports.explore = async (req, res) => {
  const { limit, skip } = pagination(req);
  const posts = await req.repo.listPosts({ sort: 'top', limit, skip });
  res.json({ posts: await enrichPosts(req.repo, posts, req.user) });
};
exports.toggleLike = async (req, res) => {
  const post = await getPostOr404(req, req.params.id);
  const liked = !post.likes.includes(req.user.id);
  const likes = liked ? [...post.likes, req.user.id] : post.likes.filter(x => x !== req.user.id);
  const updated = await req.repo.updatePost(post.id, { likes });
  if (liked) await notify(req.repo, req.io, { recipientId: post.authorId, actorId: req.user.id, type: 'like', postId: post.id, message: `${req.user.name} liked your post` });
  res.json({ liked, likeCount: likes.length, post: await enrichPost(req.repo, updated, req.user) });
};
exports.toggleBookmark = async (req, res) => {
  const post = await getPostOr404(req, req.params.id);
  const saved = !(req.user.bookmarks || []).includes(post.id);
  const bookmarks = saved ? [...(req.user.bookmarks || []), post.id] : req.user.bookmarks.filter(x => x !== post.id);
  await req.repo.updateUser(req.user.id, { bookmarks });
  res.json({ bookmarked: saved });
};
exports.share = async (req, res) => {
  const post = await getPostOr404(req, req.params.id);
  await req.repo.updatePost(post.id, { shareCount: (post.shareCount || 0) + 1 });
  const repost = await req.repo.createPost({ authorId: req.user.id, content: (req.body.content || '').trim(), media: [], hashtags: extractHashtags(req.body.content || ''), mentions: [], originalPostId: post.id });
  await notify(req.repo, req.io, { recipientId: post.authorId, actorId: req.user.id, type: 'repost', postId: post.id, message: `${req.user.name} reposted your post` });
  res.status(201).json({ post: await enrichPost(req.repo, repost, req.user) });
};
exports.trendingHashtags = async (req, res) => res.json({ hashtags: await req.repo.trendingHashtags(10) });
exports.trendingPosts = async (req, res) => {
  const { limit } = pagination(req, 10);
  const posts = await req.repo.listPosts({ sort: 'top', limit, skip: 0 });
  res.json({ posts: await enrichPosts(req.repo, posts, req.user) });
};
