const { ApiError, notFound } = require('../utils/errors');
const { publicUser } = require('../services/presenters');
const { toMedia } = require('../middleware/upload');

async function enrich(repo, story, viewer) {
  const author = await repo.findUserById(story.authorId);
  return { ...story, author: publicUser(author, viewer), viewedByMe: viewer ? story.viewers.includes(viewer.id) : false };
}
exports.createStory = async (req, res) => {
  const media = toMedia(req.files || (req.file ? [req.file] : []))[0] || (req.body.mediaUrl ? { url: req.body.mediaUrl, type: 'image' } : null);
  if (!media) throw new ApiError(400, 'Story needs media (upload field "media" or mediaUrl)');
  const story = await req.repo.createStory({ authorId: req.user.id, media, caption: req.body.caption || '', expiresAt: new Date(Date.now() + 24 * 3600e3).toISOString() });
  res.status(201).json({ story: await enrich(req.repo, story, req.user) });
};
exports.feedStories = async (req, res) => {
  const authorIds = [req.user.id, ...(req.user.following || [])];
  const stories = await req.repo.listActiveStories(authorIds);
  const out = [];
  for (const s of stories) out.push(await enrich(req.repo, s, req.user));
  res.json({ stories: out });
};
exports.userStories = async (req, res) => {
  const user = await req.repo.findUserById(req.params.userId) || await req.repo.findUserByUsername(req.params.userId);
  if (!user) throw notFound('User');
  const stories = await req.repo.listActiveStories([user.id]);
  const out = [];
  for (const s of stories) out.push(await enrich(req.repo, s, req.user));
  res.json({ stories: out });
};
exports.viewStory = async (req, res) => {
  const s = await req.repo.findStoryById(req.params.id);
  if (!s || new Date(s.expiresAt) < new Date()) throw notFound('Story');
  if (!s.viewers.includes(req.user.id)) await req.repo.updateStory(s.id, { viewers: [...s.viewers, req.user.id] });
  res.json({ viewed: true });
};
exports.deleteStory = async (req, res) => {
  const s = await req.repo.findStoryById(req.params.id);
  if (!s) throw notFound('Story');
  if (s.authorId !== req.user.id && req.user.role !== 'admin') throw new ApiError(403, 'Not your story');
  await req.repo.deleteStory(s.id);
  res.status(204).end();
};
