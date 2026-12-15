/**
 * Production store: MongoDB via Mongoose. Same interface as MemoryRepository.
 * Dates come back as Date objects (JSON-serializes to ISO) — controllers treat both uniformly.
 */
const M = require('../models');
const plain = (doc) => { if (!doc) return null; const o = doc.toObject ? doc.toObject() : { ...doc }; o.id = String(o._id || o.id); delete o._id; delete o.__v; return o; };
const arr = (docs) => docs.map(plain);

class MongoRepository {
  constructor() { this.kind = 'mongodb'; }
  async ping() { const mongoose = require('mongoose'); if (mongoose.connection.readyState !== 1) throw new Error('MongoDB not connected'); await mongoose.connection.db.admin().ping(); return true; }
  // users
  async createUser(u) { return plain(await M.User.create(u)); }
  async findUserById(id) { return plain(await M.User.findById(id).catch(() => null)); }
  async findUserByEmail(email) { return plain(await M.User.findOne({ email: String(email).toLowerCase() })); }
  async findUserByUsername(u) { return plain(await M.User.findOne({ username: String(u).toLowerCase() })); }
  async updateUser(id, patch) { return plain(await M.User.findByIdAndUpdate(id, patch, { returnDocument: 'after' })); }
  async deleteUser(id) { await M.User.findByIdAndDelete(id); }
  async listUsers({ search = '', limit = 20, skip = 0 } = {}) {
    const esc = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // escape user input — raw RegExp(search) is a ReDoS/crash vector
    const q = search ? { $or: [{ name: new RegExp(esc, 'i') }, { username: new RegExp(esc, 'i') }, { email: new RegExp(esc, 'i') }] } : {};
    const docs = await M.User.find(q).sort({ createdAt: -1 }).skip(skip).limit(limit);
    return arr(docs).sort((a, b) => b.followers.length - a.followers.length);
  }
  async countUsers() { return M.User.countDocuments(); }
  // posts
  async createPost(p) { return plain(await M.Post.create(p)); }
  async findPostById(id) { return plain(await M.Post.findById(id).catch(() => null)); }
  async updatePost(id, patch) { return plain(await M.Post.findByIdAndUpdate(id, patch, { returnDocument: 'after' })); }
  async deletePost(id) { await M.Post.findByIdAndDelete(id); }
  async listPosts({ authorIds = null, hashtag = null, search = null, ids = null, sort = 'new', limit = 20, skip = 0 } = {}) {
    const q = {};
    if (authorIds) q.authorId = { $in: authorIds };
    if (ids) q._id = { $in: ids };
    if (hashtag) q.hashtags = hashtag.toLowerCase();
    if (search) q.content = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const docs = await M.Post.find(q).sort(sort === 'top' ? { createdAt: -1 } : { createdAt: -1 }).skip(skip).limit(limit);
    let out = arr(docs);
    if (sort === 'top') out.sort((a, b) => b.likes.length - a.likes.length);
    if (ids) out.sort((a, b) => ids.indexOf(b.id) - ids.indexOf(a.id));
    return out;
  }
  async countPosts() { return M.Post.countDocuments(); }
  async trendingHashtags(limit = 10) {
    const r = await M.Post.aggregate([{ $unwind: '$hashtags' }, { $group: { _id: '$hashtags', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: limit }]);
    return r.map(x => ({ tag: x._id, count: x.count }));
  }
  // comments
  async createComment(c) { return plain(await M.Comment.create(c)); }
  async findCommentById(id) { return plain(await M.Comment.findById(id).catch(() => null)); }
  async updateComment(id, patch) { return plain(await M.Comment.findByIdAndUpdate(id, patch, { returnDocument: 'after' })); }
  async deleteComment(id) { await M.Comment.findByIdAndDelete(id); }
  async deleteCommentsByPost(postId) { await M.Comment.deleteMany({ postId }); }
  async listCommentsByPost(postId, { limit = 50, skip = 0 } = {}) { return arr(await M.Comment.find({ postId }).sort({ createdAt: 1 }).skip(skip).limit(limit)); }
  async countComments(postId = null) { return postId ? M.Comment.countDocuments({ postId }) : M.Comment.countDocuments(); }
  // conversations & messages
  async findOrCreateConversation(a, b) {
    let c = await M.Conversation.findOne({ participants: { $all: [a, b] } });
    if (!c) c = await M.Conversation.create({ participants: [a, b] });
    return plain(c);
  }
  async findConversationById(id) { return plain(await M.Conversation.findById(id).catch(() => null)); }
  async listConversationsForUser(userId) { return arr(await M.Conversation.find({ participants: userId }).sort({ lastMessageAt: -1, createdAt: -1 })); }
  async updateConversation(id, patch) { return plain(await M.Conversation.findByIdAndUpdate(id, patch, { returnDocument: 'after' })); }
  async createMessage(m) {
    const msg = plain(await M.Message.create({ ...m, readBy: [m.senderId] }));
    await M.Conversation.findByIdAndUpdate(m.conversationId, { lastMessageId: msg.id, lastMessageAt: msg.createdAt });
    return msg;
  }
  async findMessageById(id) { return plain(await M.Message.findById(id).catch(() => null)); }
  async deleteMessage(id) { await M.Message.findByIdAndDelete(id); }
  async listMessages(conversationId, { limit = 50, skip = 0 } = {}) { return arr(await M.Message.find({ conversationId }).sort({ createdAt: -1 }).skip(skip).limit(limit)); }
  async markMessagesRead(conversationId, userId) { await M.Message.updateMany({ conversationId, readBy: { $ne: userId } }, { $push: { readBy: userId } }); }
  async countMessages() { return M.Message.countDocuments(); }
  // notifications
  async createNotification(n) { return plain(await M.Notification.create(n)); }
  async findNotificationById(id) { return plain(await M.Notification.findById(id).catch(() => null)); }
  async updateNotification(id, patch) { return plain(await M.Notification.findByIdAndUpdate(id, patch, { returnDocument: 'after' })); }
  async deleteNotification(id) { await M.Notification.findByIdAndDelete(id); }
  async listNotificationsForUser(userId, { unreadOnly = false, limit = 30, skip = 0 } = {}) {
    const q = { recipientId: userId }; if (unreadOnly) q.isRead = false;
    return arr(await M.Notification.find(q).sort({ createdAt: -1 }).skip(skip).limit(limit));
  }
  async unreadNotificationCount(userId) { return M.Notification.countDocuments({ recipientId: userId, isRead: false }); }
  async markAllNotificationsRead(userId) { await M.Notification.updateMany({ recipientId: userId }, { isRead: true }); }
  async countNotifications() { return M.Notification.countDocuments(); }
  // stories
  async createStory(s) { return plain(await M.Story.create(s)); }
  async findStoryById(id) { return plain(await M.Story.findById(id).catch(() => null)); }
  async updateStory(id, patch) { return plain(await M.Story.findByIdAndUpdate(id, patch, { returnDocument: 'after' })); }
  async deleteStory(id) { await M.Story.findByIdAndDelete(id); }
  async listActiveStories(authorIds = null) {
    const q = { expiresAt: { $gt: new Date() } }; if (authorIds) q.authorId = { $in: authorIds };
    return arr(await M.Story.find(q).sort({ createdAt: -1 }));
  }
  async countStories() { return M.Story.countDocuments(); }
  // tokens
  async saveRefreshToken(t) { return plain(await M.RefreshToken.create(t)); }
  async findRefreshToken(h) { return plain(await M.RefreshToken.findOne({ tokenHash: h })); }
  async deleteRefreshToken(h) { await M.RefreshToken.deleteOne({ tokenHash: h }); }
  async deleteUserRefreshTokens(userId) { await M.RefreshToken.deleteMany({ userId }); }
  async savePasswordReset(t) { return plain(await M.PasswordReset.create(t)); }
  async findPasswordReset(h) { return plain(await M.PasswordReset.findOne({ tokenHash: h })); }
  async deletePasswordReset(h) { await M.PasswordReset.deleteOne({ tokenHash: h }); }
}
module.exports = MongoRepository;
