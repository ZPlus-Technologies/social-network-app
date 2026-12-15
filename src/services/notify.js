/** Create a notification (unless actor == recipient) and push it over Socket.IO in realtime. */
async function notify(repo, io, { recipientId, actorId, type, postId = null, commentId = null, message = '' }) {
  if (!recipientId || recipientId === actorId) return null;
  const n = await repo.createNotification({ recipientId, actorId, type, postId, commentId, message });
  if (io) io.to(`user:${recipientId}`).emit('notification:new', n);
  return n;
}
module.exports = { notify };
