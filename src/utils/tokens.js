const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const env = require('../config/env');

// Pin HS256 on both sign and verify: never let a token choose its own algorithm
// (alg-confusion / "none" downgrade defense). Access tokens are short-lived (15m)
// and stateless; revocation happens via the rotating refresh cookie + user lookup.
const signAccessToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, { expiresIn: env.accessExpires, algorithm: 'HS256' });

const verifyAccessToken = (token) => jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });

const newRefreshToken = () => crypto.randomBytes(64).toString('hex');
const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const newResetToken = () => crypto.randomBytes(32).toString('hex');

function setRefreshCookie(res, raw) {
  res.cookie('refreshToken', raw, {
    httpOnly: true, sameSite: 'lax', path: '/api/auth',
    maxAge: env.refreshDays * 24 * 3600 * 1000,
    secure: env.isProd,
  });
}
function clearRefreshCookie(res) {
  res.clearCookie('refreshToken', { httpOnly: true, sameSite: 'lax', path: '/api/auth', secure: env.isProd });
}
module.exports = { signAccessToken, verifyAccessToken, newRefreshToken, hashToken, newResetToken, setRefreshCookie, clearRefreshCookie };
