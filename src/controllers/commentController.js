const { ApiError, notFound } = require('../utils/errors');
const { pagination, extractMentions } = require('../utils/helpers');
const { enrichComment } = require('../services/presenters');
const { notify } = require('../services/notify');

exports.createComment = async (req, res) => {
  const post = await req.repo.findPostById(req.params.id);
  if (!post) throw notFound('Post');
  const parentId = req.body.parentId || null;
  if (parentId) {
    const parent = await req.repo.findCommentById(parentId);
    if (!parent || parent.postId !== post.id) throw new ApiError(400, 'Invalid parent comment');
  }
  const comment = await req.repo.createComment({ postId: post.id, authorId: req.user.id, content: req.body.content.trim(), parentId });
  await notify(req.repo, req.io, { recipientId: post.authorId, actorId: req.user.id, type: 'comment', postId: post.id, commentId: comment.id, message: `${req.user.name} commented on your post` });
  for (const name of extractMentions(comment.content)) {
    const u = await req.repo.findUserByUsername(name);
    if (u) await notify(req.repo, req.io, { recipientId: u.id, actorId: req.user.id, type: 'mention', postId: post.id, commentId: comment.id, message: `${req.user.name} mentioned you` });
  }
  res.status(201).json({ comment: await enrichComment(req.repo, comment, req.user) });
};
exports.listComments = async (req, res) => {
  const post = await req.repo.findPostById(req.params.id);
  if (!post) throw notFound('Post');
  const { limit, skip } = pagination(req, 50);
  const all = await req.repo.listCommentsByPost(post.id, { limit: 500, skip: 0 });
  const enriched = [];
  for (const c of all) enriched.push(await enrichComment(req.repo, c, req.user));
  const byId = new Map(enriched.map(c => [c.id, { ...c, replies: [] }]));
  const roots = [];
  for (const c of byId.values()) {
    if (c.parentId && byId.has(c.parentId)) byId.get(c.parentId).replies.push(c);
    else roots.push(c);
  }
  res.json({ comments: roots.slice(skip, skip + limit), total: roots.length });
};
exports.toggleLike = async (req, res) => {
  const c = await req.repo.findCommentById(req.params.id);
  if (!c) throw notFound('Comment');
  const liked = !c.likes.includes(req.user.id);
  const likes = liked ? [...c.likes, req.user.id] : c.likes.filter(x => x !== req.user.id);
  const updated = await req.repo.updateComment(c.id, { likes });
  res.json({ liked, likeCount: likes.length, comment: await enrichComment(req.repo, updated, req.user) });
};
exports.deleteComment = async (req, res) => {
  const c = await req.repo.findCommentById(req.params.id);
  if (!c) throw notFound('Comment');
  const post = await req.repo.findPostById(c.postId);
  const allowed = c.authorId === req.user.id || req.user.role === 'admin' || post?.authorId === req.user.id;
  if (!allowed) throw new ApiError(403, 'Cannot delete this comment');
  await req.repo.deleteComment(c.id);
  res.status(204).end();
};
