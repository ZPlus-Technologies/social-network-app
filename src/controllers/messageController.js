const { ApiError, notFound } = require('../utils/errors');
const { pagination } = require('../utils/helpers');
const { publicUser } = require('../services/presenters');
const { notify } = require('../services/notify');

async function assertParticipant(req, convId) {
  const conv = await req.repo.findConversationById(convId);
  if (!conv) throw notFound('Conversation');
  if (!conv.participants.includes(req.user.id)) throw new ApiError(403, 'Not a participant');
  return conv;
}
async function deliver(req, conv, content, media = []) {
  const receiverId = conv.participants.find(p => p !== req.user.id);
  const msg = await req.repo.createMessage({ conversationId: conv.id, senderId: req.user.id, receiverId, content, media });
  await notify(req.repo, req.io, { recipientId: receiverId, actorId: req.user.id, type: 'message', message: `${req.user.name} sent you a message` });
  if (req.io) req.io.to(`user:${receiverId}`).emit('message:new', msg);
  return msg;
}
exports.startConversation = async (req, res) => {
  const other = await req.repo.findUserById(req.body.receiverId) || await req.repo.findUserByUsername(req.body.receiverId || '');
  if (!other) throw notFound('User');
  if (other.id === req.user.id) throw new ApiError(400, 'Cannot message yourself');
  if ((req.user.blocked || []).includes(other.id)) throw new ApiError(403, 'User is blocked');
  const conv = await req.repo.findOrCreateConversation(req.user.id, other.id);
  res.status(201).json({ conversation: conv });
};
exports.listConversations = async (req, res) => {
  const convs = await req.repo.listConversationsForUser(req.user.id);
  const out = [];
  for (const c of convs) {
    const otherId = c.participants.find(p => p !== req.user.id);
    const other = await req.repo.findUserById(otherId);
    const msgs = await req.repo.listMessages(c.id, { limit: 50, skip: 0 });
    const unreadCount = msgs.filter(m => m.senderId !== req.user.id && !m.readBy.includes(req.user.id)).length;
    const last = c.lastMessageId ? msgs.find(m => m.id === c.lastMessageId) || null : null;
    out.push({ ...c, otherUser: publicUser(other, req.user), lastMessage: last, unreadCount });
  }
  res.json({ conversations: out });
};
exports.listMessages = async (req, res) => {
  const conv = await assertParticipant(req, req.params.id);
  const { limit, skip } = pagination(req, 50);
  const msgs = await req.repo.listMessages(conv.id, { limit, skip });
  res.json({ messages: msgs.reverse() }); // chronological for chat UI
};
exports.sendMessage = async (req, res) => {
  const conv = await assertParticipant(req, req.params.id);
  if (!req.body.content?.trim() && !req.body.media?.length) throw new ApiError(400, 'Message content required');
  const msg = await deliver(req, conv, req.body.content.trim(), req.body.media || []);
  res.status(201).json({ message: msg });
};
exports.sendDirect = async (req, res) => {
  const other = await req.repo.findUserById(req.body.receiverId);
  if (!other) throw notFound('User');
  const conv = await req.repo.findOrCreateConversation(req.user.id, other.id);
  const msg = await deliver(req, conv, (req.body.content || '').trim(), req.body.media || []);
  res.status(201).json({ message: msg, conversation: conv });
};
exports.markRead = async (req, res) => {
  const conv = await assertParticipant(req, req.params.id);
  await req.repo.markMessagesRead(conv.id, req.user.id);
  res.json({ read: true });
};
exports.deleteMessage = async (req, res) => {
  const m = await req.repo.findMessageById(req.params.id);
  if (!m) throw notFound('Message');
  if (m.senderId !== req.user.id) throw new ApiError(403, 'Can only delete your own messages');
  await req.repo.deleteMessage(m.id);
  res.status(204).end();
};
