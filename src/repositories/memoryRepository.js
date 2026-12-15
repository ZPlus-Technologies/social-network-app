/**
 * Zero-setup store: in-memory Maps, optionally persisted to a JSON file.
 * Used when MONGODB_URI is unset (local demo / tests) — same interface as MongoRepository.
 */
const fs = require('fs');
const path = require('path');
const { uid, nowISO } = require('../utils/helpers');
const logger = require('../utils/logger');

const COLLECTIONS = ['users', 'posts', 'comments', 'conversations', 'messages', 'notifications', 'stories', 'refreshTokens', 'passwordResets'];
const byNewest = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);

class MemoryRepository {
  constructor(file = null) {
    this.file = file; this.kind = 'memory-file';
    this.data = Object.fromEntries(COLLECTIONS.map(c => [c, []]));
    if (file && fs.existsSync(file)) {
      try {
        const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
        for (const c of COLLECTIONS) if (Array.isArray(raw[c])) this.data[c] = raw[c];
        logger.info('[db] Loaded users from file store', { users: this.data.users.length, file: path.basename(file) });
      } catch (e) { logger.warn('[db] Corrupt db file, starting fresh', { error: e.message }); }
    }
  }
  save() {
    if (!this.file) return;
    try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); }
    catch (e) { logger.warn('[db] save failed', { error: e.message }); }
  }
  async ping() { return true; }
  _col(c) { return this.data[c]; }
  _find(c, pred) { return this._col(c).find(pred) || null; }
  _insert(c, obj) { const o = { id: uid(), createdAt: nowISO(), updatedAt: nowISO(), ...obj }; this._col(c).push(o); this.save(); return o; }
  _update(c, id, patch) {
    const o = this._find(c, x => x.id === id); if (!o) return null;
    Object.assign(o, patch, { updatedAt: nowISO() }); this.save(); return o;
  }
  _remove(c, pred) { const n = this._col(c).length; this.data[c] = this._col(c).filter(x => !pred(x)); if (this.data[c].length !== n) this.save(); }

  // ---- users
  async createUser(u) { return this._insert('users', { avatar: '', cover: '', bio: '', location: '', website: '', role: 'user', isPrivate: false, isBlocked: false, isVerified: false, followers: [], following: [], blocked: [], bookmarks: [], lastActiveAt: nowISO(), ...u }); }
  async findUserById(id) { return this._find('users', u => u.id === id); }
  async findUserByEmail(email) { return this._find('users', u => u.email === String(email).toLowerCase()); }
  async findUserByUsername(username) { return this._find('users', u => u.username === String(username).toLowerCase()); }
  async updateUser(id, patch) { return this._update('users', id, patch); }
  async deleteUser(id) { this._remove('users', u => u.id === id); }
  async listUsers({ search = '', limit = 20, skip = 0 } = {}) {
    let arr = [...this._col('users')];
    if (search) { const q = search.toLowerCase(); arr = arr.filter(u => u.name.toLowerCase().includes(q) || u.username.includes(q) || u.email.includes(q)); }
    arr.sort((a, b) => (b.followers.length - a.followers.length) || byNewest(a, b));
    return arr.slice(skip, skip + limit);
  }
  async countUsers() { return this._col('users').length; }

  // ---- posts
  async createPost(p) { return this._insert('posts', { media: [], hashtags: [], mentions: [], likes: [], shareCount: 0, originalPostId: null, isPinned: false, content: '', ...p }); }
  async findPostById(id) { return this._find('posts', p => p.id === id); }
  async updatePost(id, patch) { return this._update('posts', id, patch); }
  async deletePost(id) { this._remove('posts', p => p.id === id); }
  async listPosts({ authorIds = null, hashtag = null, search = null, ids = null, sort = 'new', limit = 20, skip = 0 } = {}) {
    let arr = [...this._col('posts')];
    if (authorIds) arr = arr.filter(p => authorIds.includes(p.authorId));
    if (ids) arr = arr.filter(p => ids.includes(p.id));
    if (hashtag) arr = arr.filter(p => p.hashtags.includes(hashtag.toLowerCase()));
    if (search) { const q = search.toLowerCase(); arr = arr.filter(p => p.content.toLowerCase().includes(q)); }
    if (sort === 'top') arr.sort((a, b) => (b.likes.length - a.likes.length) || byNewest(a, b));
    else arr.sort(byNewest);
    // preserve caller order for bookmark lists
    if (ids) arr.sort((a, b) => ids.indexOf(b.id) - ids.indexOf(a.id));
    return arr.slice(skip, skip + limit);
  }
  async countPosts() { return this._col('posts').length; }
  async trendingHashtags(limit = 10) {
    const m = new Map(); for (const p of this._col('posts')) for (const h of p.hashtags) m.set(h, (m.get(h) || 0) + 1);
    return [...m.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count).slice(0, limit);
  }

  // ---- comments
  async createComment(c) { return this._insert('comments', { parentId: null, likes: [], ...c }); }
  async findCommentById(id) { return this._find('comments', c => c.id === id); }
  async updateComment(id, patch) { return this._update('comments', id, patch); }
  async deleteComment(id) { this._remove('comments', c => c.id === id); }
  async deleteCommentsByPost(postId) { this._remove('comments', c => c.postId === postId); }
  async listCommentsByPost(postId, { limit = 50, skip = 0 } = {}) {
    return this._col('comments').filter(c => c.postId === postId).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)).slice(skip, skip + limit);
  }
  async countComments(postId = null) { return postId ? this._col('comments').filter(c => c.postId === postId).length : this._col('comments').length; }

  // ---- conversations & messages
  async findOrCreateConversation(a, b) {
    let conv = this._find('conversations', c => c.participants.includes(a) && c.participants.includes(b));
    if (!conv) conv = this._insert('conversations', { participants: [a, b], lastMessageId: null, lastMessageAt: null });
    return conv;
  }
  async findConversationById(id) { return this._find('conversations', c => c.id === id); }
  async listConversationsForUser(userId) {
    return this._col('conversations').filter(c => c.participants.includes(userId))
      .sort((a, b) => new Date(b.lastMessageAt || b.createdAt) - new Date(a.lastMessageAt || a.createdAt));
  }
  async updateConversation(id, patch) { return this._update('conversations', id, patch); }
  async createMessage(m) {
    const msg = this._insert('messages', { media: [], readBy: [m.senderId], content: '', ...m });
    this._update('conversations', m.conversationId, { lastMessageId: msg.id, lastMessageAt: msg.createdAt });
    return msg;
  }
  async findMessageById(id) { return this._find('messages', m => m.id === id); }
  async deleteMessage(id) { this._remove('messages', m => m.id === id); }
  async listMessages(conversationId, { limit = 50, skip = 0 } = {}) {
    return this._col('messages').filter(m => m.conversationId === conversationId).sort(byNewest).slice(skip, skip + limit);
  }
  async markMessagesRead(conversationId, userId) {
    let changed = false;
    for (const m of this._col('messages')) if (m.conversationId === conversationId && !m.readBy.includes(userId)) { m.readBy.push(userId); changed = true; }
    if (changed) this.save();
  }
  async countMessages() { return this._col('messages').length; }

  // ---- notifications
  async createNotification(n) { return this._insert('notifications', { postId: null, commentId: null, message: '', isRead: false, ...n }); }
  async findNotificationById(id) { return this._find('notifications', n => n.id === id); }
  async updateNotification(id, patch) { return this._update('notifications', id, patch); }
  async deleteNotification(id) { this._remove('notifications', n => n.id === id); }
  async listNotificationsForUser(userId, { unreadOnly = false, limit = 30, skip = 0 } = {}) {
    return this._col('notifications').filter(n => n.recipientId === userId && (!unreadOnly || !n.isRead)).sort(byNewest).slice(skip, skip + limit);
  }
  async unreadNotificationCount(userId) { return this._col('notifications').filter(n => n.recipientId === userId && !n.isRead).length; }
  async markAllNotificationsRead(userId) { for (const n of this._col('notifications')) if (n.recipientId === userId) n.isRead = true; this.save(); }
  async countNotifications() { return this._col('notifications').length; }

  // ---- stories
  async createStory(s) { return this._insert('stories', { caption: '', viewers: [], ...s }); }
  async findStoryById(id) { return this._find('stories', s => s.id === id); }
  async updateStory(id, patch) { return this._update('stories', id, patch); }
  async deleteStory(id) { this._remove('stories', s => s.id === id); }
  async listActiveStories(authorIds = null) {
    const t = Date.now();
    return this._col('stories').filter(s => new Date(s.expiresAt) > t && (!authorIds || authorIds.includes(s.authorId))).sort(byNewest);
  }
  async countStories() { return this._col('stories').length; }

  // ---- tokens
  async saveRefreshToken(t) { return this._insert('refreshTokens', t); }
  async findRefreshToken(tokenHash) { return this._find('refreshTokens', t => t.tokenHash === tokenHash); }
  async deleteRefreshToken(tokenHash) { this._remove('refreshTokens', t => t.tokenHash === tokenHash); }
  async deleteUserRefreshTokens(userId) { this._remove('refreshTokens', t => t.userId === userId); }
  async savePasswordReset(t) { return this._insert('passwordResets', t); }
  async findPasswordReset(tokenHash) { return this._find('passwordResets', t => t.tokenHash === tokenHash); }
  async deletePasswordReset(tokenHash) { this._remove('passwordResets', t => t.tokenHash === tokenHash); }
}
module.exports = MemoryRepository;
