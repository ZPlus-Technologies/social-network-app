const { ApiError, notFound } = require('../utils/errors');
const { pagination } = require('../utils/helpers');
const { publicUser } = require('../services/presenters');

async function enrich(repo, n, viewer) {
  const actor = await repo.findUserById(n.actorId);
  return { ...n, actor: publicUser(actor, viewer) };
}
exports.list = async (req, res) => {
  const { limit, skip } = pagination(req, 30);
  const list = await req.repo.listNotificationsForUser(req.user.id, { unreadOnly: req.query.unreadOnly === 'true', limit, skip });
  const out = [];
  for (const n of list) out.push(await enrich(req.repo, n, req.user));
  res.json({ notifications: out, unreadCount: await req.repo.unreadNotificationCount(req.user.id) });
};
exports.unreadCount = async (req, res) => res.json({ unreadCount: await req.repo.unreadNotificationCount(req.user.id) });
exports.markRead = async (req, res) => {
  const n = await req.repo.findNotificationById(req.params.id);
  if (!n) throw notFound('Notification');
  if (n.recipientId !== req.user.id) throw new ApiError(403, 'Not your notification');
  res.json({ notification: await req.repo.updateNotification(n.id, { isRead: true }) });
};
exports.markAllRead = async (req, res) => { await req.repo.markAllNotificationsRead(req.user.id); res.json({ read: true }); };
exports.remove = async (req, res) => {
  const n = await req.repo.findNotificationById(req.params.id);
  if (!n) throw notFound('Notification');
  if (n.recipientId !== req.user.id) throw new ApiError(403, 'Not your notification');
  await req.repo.deleteNotification(n.id);
  res.status(204).end();
};
