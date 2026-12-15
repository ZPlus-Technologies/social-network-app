const nowISO = () => new Date().toISOString();
const uid = () => require('crypto').randomUUID();
const extractHashtags = (text = '') => [...new Set((text.match(/#[\p{L}\p{N}_]+/gu) || []).map(h => h.slice(1).toLowerCase()))];
const extractMentions = (text = '') => [...new Set((text.match(/@[\w]+/g) || []).map(m => m.slice(1).toLowerCase()))];
const pagination = (req, defLimit = 20, max = 50) => ({
  limit: Math.min(Math.max(parseInt(req.query.limit || defLimit, 10) || defLimit, 1), max),
  skip: Math.max(parseInt(req.query.skip || 0, 10) || 0, 0),
});
const timeAgo = (d) => {
  const s = Math.floor((Date.now() - new Date(d)) / 1000);
  if (s < 60) return 'now'; if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`; return `${Math.floor(s / 86400)}d`;
};
module.exports = { nowISO, uid, extractHashtags, extractMentions, pagination, timeAgo };
