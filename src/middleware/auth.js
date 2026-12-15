const { verifyAccessToken } = require('../utils/tokens');
const { ApiError } = require('../utils/errors');

async function loadUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  let payload;
  try { payload = verifyAccessToken(token); } catch { throw new ApiError(401, 'Invalid or expired access token'); }
  const user = await req.repo.findUserById(payload.sub);
  if (!user) throw new ApiError(401, 'User no longer exists');
  if (user.isBlocked) throw new ApiError(403, 'This account is blocked');
  return user;
}
const requireAuth = async (req, res, next) => {
  try { const u = await loadUser(req); if (!u) throw new ApiError(401, 'Authentication required'); req.user = u; next(); }
  catch (e) { next(e); }
};
const optionalAuth = async (req, res, next) => {
  try { req.user = await loadUser(req); } catch { req.user = null; } next();
};
const requireRole = (...roles) => (req, res, next) =>
  req.user && roles.includes(req.user.role) ? next() : next(new ApiError(403, 'Insufficient permissions'));
module.exports = { requireAuth, optionalAuth, requireRole };
