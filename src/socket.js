const { Server } = require('socket.io');
const { verifyAccessToken } = require('./utils/tokens');
const { notify } = require('./services/notify');
const logger = require('./utils/logger');

/**
 * Realtime: chat messages, typing indicators, notifications, new-post broadcast.
 * Auth: JWT in handshake auth.token (same access token as REST). Each socket joins room `user:<id>`.
 * `corsOrigin` may be `true`, a string, or an array of origins (see config/env corsOrigins).
 *
 * Hardening:
 *  - `message:send` is rate-limited per socket (30 msgs / 10s sliding window) — REST has
 *    express-rate-limit, sockets bypass HTTP middleware so they need their own budget.
 *  - Typing events never trust a client-supplied recipient blindly: when a conversationId
 *    is given the recipient is derived from membership; otherwise the target must exist
 *    and neither side may have blocked the other.
 */
const MSG_LIMIT = 30;
const MSG_WINDOW_MS = 10_000;

function attachSocket(httpServer, repo, corsOrigin) {
  const io = new Server(httpServer, {
    cors: { origin: corsOrigin, credentials: true },
    pingTimeout: 20000,
    pingInterval: 25000,
    maxHttpBufferSize: 1e5,
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      const payload = verifyAccessToken(token);
      const user = await repo.findUserById(payload.sub);
      if (!user || user.isBlocked) return next(new Error('Invalid user'));
      socket.user = user;
      next();
    } catch (e) { next(new Error('Invalid or expired token')); }
  });

  io.on('connection', (socket) => {
    const me = socket.user;
    socket.join(`user:${me.id}`);
    logger.info('[socket] connected', { user: me.username, socketId: socket.id });
    const sendTimestamps = []; // per-socket sliding window for message:send

    socket.on('message:send', async ({ conversationId, receiverId, content } = {}, ack) => {
      try {
        const now = Date.now();
        while (sendTimestamps.length && now - sendTimestamps[0] > MSG_WINDOW_MS) sendTimestamps.shift();
        if (sendTimestamps.length >= MSG_LIMIT) throw new Error('Sending too fast — slow down');
        if (!content?.trim()) throw new Error('Content required');
        if (content.length > 4000) throw new Error('Message too long (max 4000 chars)');
        let conv = conversationId ? await repo.findConversationById(conversationId) : null;
        if (!conv && receiverId) conv = await repo.findOrCreateConversation(me.id, receiverId);
        if (!conv || !conv.participants.includes(me.id)) throw new Error('Conversation not found');
        const otherId = conv.participants.find(p => p !== me.id);
        const msg = await repo.createMessage({ conversationId: conv.id, senderId: me.id, receiverId: otherId, content: content.trim(), media: [] });
        sendTimestamps.push(now);
        io.to(`user:${otherId}`).emit('message:new', msg);
        await notify(repo, io, { recipientId: otherId, actorId: me.id, type: 'message', message: `${me.name} sent you a message` });
        if (typeof ack === 'function') ack({ ok: true, message: msg });
      } catch (e) { if (typeof ack === 'function') ack({ ok: false, error: e.message }); }
    });

    // Resolve the typing recipient server-side; never emit to an arbitrary room on request.
    async function typingTarget({ conversationId, receiverId } = {}) {
      if (conversationId) {
        const conv = await repo.findConversationById(conversationId);
        if (!conv || !conv.participants.includes(me.id)) return null;
        return { otherId: conv.participants.find(p => p !== me.id), conversationId: conv.id };
      }
      if (receiverId && typeof receiverId === 'string') {
        const other = await repo.findUserById(receiverId);
        if (!other || other.isBlocked) return null;
        if ((me.blocked || []).includes(other.id) || (other.blocked || []).includes(me.id)) return null;
        return { otherId: other.id, conversationId: null };
      }
      return null;
    }
    socket.on('typing:start', async (payload = {}) => {
      const t = await typingTarget(payload).catch(() => null);
      if (t) io.to(`user:${t.otherId}`).emit('typing', { conversationId: t.conversationId, userId: me.id, typing: true });
    });
    socket.on('typing:stop', async (payload = {}) => {
      const t = await typingTarget(payload).catch(() => null);
      if (t) io.to(`user:${t.otherId}`).emit('typing', { conversationId: t.conversationId, userId: me.id, typing: false });
    });

    socket.on('disconnect', () => logger.info('[socket] disconnected', { user: me.username }));
  });

  return io;
}
module.exports = { attachSocket };
