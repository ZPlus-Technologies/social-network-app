const { pagination } = require('../utils/helpers');
const { publicUser, enrichPosts } = require('../services/presenters');

exports.search = async (req, res) => {
  const q = (req.query.q || '').trim();
  const type = req.query.type || 'all';
  const { limit, skip } = pagination(req, 20);
  if (!q) return res.json({ users: [], posts: [], hashtags: [] });
  const out = { users: [], posts: [], hashtags: [] };
  if (type === 'all' || type === 'users') {
    const users = await req.repo.listUsers({ search: q.replace(/^@/, ''), limit, skip });
    out.users = users.filter(u => !u.isBlocked).map(u => publicUser(u, req.user));
  }
  if (type === 'all' || type === 'posts') {
    const posts = await req.repo.listPosts({ search: q.replace(/^#/, ''), limit, skip });
    out.posts = await enrichPosts(req.repo, posts, req.user);
  }
  if (type === 'all' || type === 'hashtags') {
    const tag = q.replace(/^#/, '').toLowerCase();
    const posts = await req.repo.listPosts({ hashtag: tag, limit, skip });
    out.hashtags = [{ tag, count: posts.length }];
    if (type === 'hashtags') out.posts = await enrichPosts(req.repo, posts, req.user);
  }
  res.json(out);
};
