const express = require('express');
const rateLimit = require('express-rate-limit');
const { requireAuth, optionalAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { upload } = require('../middleware/upload');
const { asyncHandler } = require('../middleware/errorHandler');
const s = require('./schemas');
const auth = require('../controllers/authController');
const users = require('../controllers/userController');
const posts = require('../controllers/postController');
const comments = require('../controllers/commentController');
const stories = require('../controllers/storyController');
const messages = require('../controllers/messageController');
const notifications = require('../controllers/notificationController');
const search = require('../controllers/searchController');
const admin = require('../controllers/adminController');

const authLimiter = rateLimit({ windowMs: 15 * 60e3, max: 100, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many auth attempts, try again later' } });
const apiLimiter = rateLimit({ windowMs: 60e3, max: 300, standardHeaders: true, legacyHeaders: false });

module.exports = function buildRoutes() {
  const r = express.Router();
  r.use(apiLimiter);
  r.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime(), store: req.repo.kind, timestamp: new Date().toISOString() }));
  // Readiness: verifies the data store answers (used by LB / compose healthchecks). 503 when not ready.
  r.get('/ready', async (req, res) => {
    try {
      if (typeof req.repo.ping === 'function') await req.repo.ping();
      res.json({ status: 'ready', store: req.repo.kind, timestamp: new Date().toISOString() });
    } catch (e) { res.status(503).json({ status: 'not-ready', error: e.message }); }
  });

  // ---- Auth
  r.post('/auth/register', authLimiter, validate(s.register), asyncHandler(auth.register));
  r.post('/auth/login', authLimiter, validate(s.login), asyncHandler(auth.login));
  r.post('/auth/refresh', authLimiter, asyncHandler(auth.refresh));
  r.post('/auth/logout', asyncHandler(auth.logout));
  r.post('/auth/forgot-password', authLimiter, validate(s.forgot), asyncHandler(auth.forgotPassword));
  r.post('/auth/reset-password', authLimiter, validate(s.reset), asyncHandler(auth.resetPassword));
  r.get('/auth/me', requireAuth, asyncHandler(auth.me));
  r.post('/auth/change-password', requireAuth, validate(s.changePassword), asyncHandler(auth.changePassword));

  // ---- Users (specific /me routes BEFORE /:id)
  r.get('/users/me/bookmarks', requireAuth, asyncHandler(users.myBookmarks));
  r.get('/users/suggestions', requireAuth, asyncHandler(users.suggestions));
  r.patch('/users/me', requireAuth, validate(s.updateProfile), asyncHandler(users.updateMe));
  r.post('/users/me/avatar', requireAuth, upload.single('avatar'), asyncHandler(users.uploadAvatar));
  r.post('/users/me/cover', requireAuth, upload.single('cover'), asyncHandler(users.uploadCover));
  r.get('/users', optionalAuth, asyncHandler(users.listUsers));
  r.get('/users/:id', optionalAuth, asyncHandler(users.getUser));
  r.get('/users/:id/posts', optionalAuth, asyncHandler(users.userPosts));
  r.get('/users/:id/followers', optionalAuth, asyncHandler(users.followers));
  r.get('/users/:id/following', optionalAuth, asyncHandler(users.following));
  r.post('/users/:id/follow', requireAuth, asyncHandler(users.follow));
  r.delete('/users/:id/follow', requireAuth, asyncHandler(users.unfollow));
  r.post('/users/:id/block', requireAuth, asyncHandler(users.block));
  r.delete('/users/:id/block', requireAuth, asyncHandler(users.unblock));

  // ---- Posts (specific before /:id)
  r.get('/posts/feed', requireAuth, asyncHandler(posts.feed));
  r.get('/posts/explore', optionalAuth, asyncHandler(posts.explore));
  r.get('/posts/trending', optionalAuth, asyncHandler(posts.trendingPosts));
  r.get('/posts/trending/hashtags', asyncHandler(posts.trendingHashtags));
  r.post('/posts', requireAuth, upload.array('media', 4), validate(s.createPost), asyncHandler(posts.createPost));
  r.get('/posts/:id', optionalAuth, asyncHandler(posts.getPost));
  r.patch('/posts/:id', requireAuth, validate(s.updatePost), asyncHandler(posts.updatePost));
  r.delete('/posts/:id', requireAuth, asyncHandler(posts.deletePost));
  r.post('/posts/:id/like', requireAuth, asyncHandler(posts.toggleLike));
  r.delete('/posts/:id/like', requireAuth, asyncHandler(posts.toggleLike));
  r.post('/posts/:id/bookmark', requireAuth, asyncHandler(posts.toggleBookmark));
  r.delete('/posts/:id/bookmark', requireAuth, asyncHandler(posts.toggleBookmark));
  r.post('/posts/:id/share', requireAuth, validate(s.sharePost), asyncHandler(posts.share));

  // ---- Comments
  r.post('/posts/:id/comments', requireAuth, validate(s.createComment), asyncHandler(comments.createComment));
  r.get('/posts/:id/comments', optionalAuth, asyncHandler(comments.listComments));
  r.post('/comments/:id/like', requireAuth, asyncHandler(comments.toggleLike));
  r.delete('/comments/:id/like', requireAuth, asyncHandler(comments.toggleLike));
  r.delete('/comments/:id', requireAuth, asyncHandler(comments.deleteComment));

  // ---- Stories
  r.post('/stories', requireAuth, upload.array('media', 1), asyncHandler(stories.createStory));
  r.get('/stories/feed', requireAuth, asyncHandler(stories.feedStories));
  r.get('/stories/user/:userId', optionalAuth, asyncHandler(stories.userStories));
  r.post('/stories/:id/view', requireAuth, asyncHandler(stories.viewStory));
  r.delete('/stories/:id', requireAuth, asyncHandler(stories.deleteStory));

  // ---- Notifications (read-all before :id/read)
  r.get('/notifications', requireAuth, asyncHandler(notifications.list));
  r.get('/notifications/unread-count', requireAuth, asyncHandler(notifications.unreadCount));
  r.patch('/notifications/read-all', requireAuth, asyncHandler(notifications.markAllRead));
  r.patch('/notifications/:id/read', requireAuth, asyncHandler(notifications.markRead));
  r.delete('/notifications/:id', requireAuth, asyncHandler(notifications.remove));

  // ---- Messaging
  r.post('/conversations', requireAuth, validate(s.startConversation), asyncHandler(messages.startConversation));
  r.get('/conversations', requireAuth, asyncHandler(messages.listConversations));
  r.get('/conversations/:id/messages', requireAuth, asyncHandler(messages.listMessages));
  r.post('/conversations/:id/messages', requireAuth, validate(s.sendMessage), asyncHandler(messages.sendMessage));
  r.patch('/conversations/:id/read', requireAuth, asyncHandler(messages.markRead));
  r.post('/messages', requireAuth, validate(s.sendDirect), asyncHandler(messages.sendDirect));
  r.delete('/messages/:id', requireAuth, asyncHandler(messages.deleteMessage));

  // ---- Search & Admin
  r.get('/search', optionalAuth, asyncHandler(search.search));
  r.get('/admin/stats', requireAuth, requireRole('admin'), asyncHandler(admin.stats));
  r.get('/admin/users', requireAuth, requireRole('admin'), asyncHandler(admin.listUsers));
  r.patch('/admin/users/:id', requireAuth, requireRole('admin'), validate(s.adminUpdateUser), asyncHandler(admin.updateUser));
  r.delete('/admin/users/:id', requireAuth, requireRole('admin'), asyncHandler(admin.deleteUser));
  r.delete('/admin/posts/:id', requireAuth, requireRole('admin'), asyncHandler(admin.deletePost));

  return r;
};
