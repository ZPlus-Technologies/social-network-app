/**
 * Mongoose schemas (production MongoDB mode).
 * Field names intentionally match the in-memory repository shape exactly,
 * so controllers/services never care which store is active. See ADR-0003.
 */
const mongoose = require('mongoose');
const { Schema } = mongoose;

const base = { timestamps: true };
const idStr = { type: String, required: true, index: true };

const User = mongoose.models.User || mongoose.model('User', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  avatar: { type: String, default: '' }, cover: { type: String, default: '' },
  bio: { type: String, default: '', maxlength: 300 },
  location: { type: String, default: '' }, website: { type: String, default: '' },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  isPrivate: { type: Boolean, default: false }, isBlocked: { type: Boolean, default: false },
  isVerified: { type: Boolean, default: false },
  followers: { type: [String], default: [] }, following: { type: [String], default: [] },
  blocked: { type: [String], default: [] }, bookmarks: { type: [String], default: [] },
  lastActiveAt: { type: Date, default: Date.now },
}, base));

const Post = mongoose.models.Post || mongoose.model('Post', new Schema({
  authorId: idStr, content: { type: String, default: '', maxlength: 2000 },
  media: { type: [new Schema({ url: String, type: { type: String, enum: ['image', 'video'] } }, { _id: false })], default: [] },
  hashtags: { type: [String], default: [] }, mentions: { type: [String], default: [] },
  likes: { type: [String], default: [] }, shareCount: { type: Number, default: 0 },
  originalPostId: { type: String, default: null }, isPinned: { type: Boolean, default: false },
}, base));

const Comment = mongoose.models.Comment || mongoose.model('Comment', new Schema({
  postId: idStr, authorId: idStr,
  content: { type: String, required: true, maxlength: 1000 },
  parentId: { type: String, default: null }, likes: { type: [String], default: [] },
}, base));

const Conversation = mongoose.models.Conversation || mongoose.model('Conversation', new Schema({
  participants: { type: [String], required: true },
  lastMessageId: { type: String, default: null }, lastMessageAt: { type: Date, default: null },
}, base));

const Message = mongoose.models.Message || mongoose.model('Message', new Schema({
  conversationId: idStr, senderId: idStr, receiverId: idStr,
  content: { type: String, default: '', maxlength: 4000 },
  media: { type: [String], default: [] }, readBy: { type: [String], default: [] },
}, base));

const Notification = mongoose.models.Notification || mongoose.model('Notification', new Schema({
  recipientId: idStr, actorId: idStr,
  type: { type: String, enum: ['like', 'comment', 'follow', 'mention', 'message', 'repost', 'story'] },
  postId: { type: String, default: null }, commentId: { type: String, default: null },
  message: { type: String, default: '' }, isRead: { type: Boolean, default: false },
}, base));

const Story = mongoose.models.Story || mongoose.model('Story', new Schema({
  authorId: idStr,
  media: new Schema({ url: String, type: { type: String, enum: ['image', 'video'] } }, { _id: false }),
  caption: { type: String, default: '' }, expiresAt: { type: Date, required: true },
  viewers: { type: [String], default: [] },
}, base));

const RefreshToken = mongoose.models.RefreshToken || mongoose.model('RefreshToken', new Schema({
  userId: idStr, tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true }, userAgent: { type: String, default: '' },
}, base));

const PasswordReset = mongoose.models.PasswordReset || mongoose.model('PasswordReset', new Schema({
  userId: idStr, tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
}, base));

module.exports = { User, Post, Comment, Conversation, Message, Notification, Story, RefreshToken, PasswordReset };
