const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { ApiError } = require('../utils/errors');
const { signAccessToken, newRefreshToken, hashToken, newResetToken, setRefreshCookie, clearRefreshCookie } = require('../utils/tokens');
const { publicUser } = require('../services/presenters');
const logger = require('../utils/logger');

async function issueSession(req, res, user, status = 200) {
  const raw = newRefreshToken();
  await req.repo.saveRefreshToken({
    userId: user.id, tokenHash: hashToken(raw),
    expiresAt: new Date(Date.now() + env.refreshDays * 864e5).toISOString(),
    userAgent: req.headers['user-agent'] || '',
  });
  setRefreshCookie(res, raw);
  return res.status(status).json({ accessToken: signAccessToken(user), user: publicUser(user, user) });
}

exports.register = async (req, res) => {
  const { name, username, email, password } = req.body;
  if (await req.repo.findUserByEmail(email)) throw new ApiError(409, 'Email already registered');
  if (await req.repo.findUserByUsername(username)) throw new ApiError(409, 'Username already taken');
  const user = await req.repo.createUser({ name, username: username.toLowerCase(), email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 12) });
  return issueSession(req, res, user, 201);
};

exports.login = async (req, res) => {
  const identifier = String(req.body.email || req.body.username || '').toLowerCase();
  const user = identifier.includes('@') ? await req.repo.findUserByEmail(identifier) : await req.repo.findUserByUsername(identifier);
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) throw new ApiError(401, 'Invalid email/username or password');
  if (user.isBlocked) throw new ApiError(403, 'This account is blocked');
  await req.repo.updateUser(user.id, { lastActiveAt: new Date().toISOString() });
  return issueSession(req, res, user);
};

exports.refresh = async (req, res) => {
  const raw = req.cookies?.refreshToken;
  if (!raw) throw new ApiError(401, 'Refresh token missing');
  const stored = await req.repo.findRefreshToken(hashToken(raw));
  if (!stored || new Date(stored.expiresAt) < new Date()) throw new ApiError(401, 'Refresh token invalid or expired');
  await req.repo.deleteRefreshToken(stored.tokenHash); // rotation: old token dies here
  const user = await req.repo.findUserById(stored.userId);
  if (!user || user.isBlocked) throw new ApiError(401, 'User no longer valid');
  return issueSession(req, res, user);
};

exports.logout = async (req, res) => {
  if (req.cookies?.refreshToken) await req.repo.deleteRefreshToken(hashToken(req.cookies.refreshToken));
  clearRefreshCookie(res);
  res.status(204).end();
};

exports.forgotPassword = async (req, res) => {
  const user = await req.repo.findUserByEmail(req.body.email);
  let devToken;
  if (user) {
    const raw = newResetToken();
    await req.repo.savePasswordReset({ userId: user.id, tokenHash: hashToken(raw), expiresAt: new Date(Date.now() + 3600e3).toISOString() });
    devToken = raw;
    // NEVER log the raw reset token in production — logs are shipped to aggregators
    // and a leaked token = account takeover. Dev-only stub delivery (no mailer wired).
    if (env.isProd) logger.info('[mail] password reset requested', { userId: user.id });
    else logger.warn(`[mail:stub] Password reset for ${user.email} token=${raw} (wire an SMTP provider in production)`);
  }
  // Always 200 — never reveal whether the email exists.
  res.json({ message: 'If that email exists, a reset link has been sent.', ...(env.isProd ? {} : { resetToken: devToken || null }) });
};

exports.resetPassword = async (req, res) => {
  const stored = await req.repo.findPasswordReset(hashToken(req.body.token));
  if (!stored || new Date(stored.expiresAt) < new Date()) throw new ApiError(400, 'Reset token invalid or expired');
  await req.repo.updateUser(stored.userId, { passwordHash: await bcrypt.hash(req.body.password, 12) });
  await req.repo.deletePasswordReset(stored.tokenHash);
  await req.repo.deleteUserRefreshTokens(stored.userId); // force re-login everywhere
  res.json({ message: 'Password updated. Please log in again.' });
};

exports.me = async (req, res) => res.json({ user: publicUser(req.user, req.user) });

exports.changePassword = async (req, res) => {
  if (!(await bcrypt.compare(req.body.currentPassword, req.user.passwordHash))) throw new ApiError(401, 'Current password is wrong');
  await req.repo.updateUser(req.user.id, { passwordHash: await bcrypt.hash(req.body.newPassword, 12) });
  await req.repo.deleteUserRefreshTokens(req.user.id);
  res.json({ message: 'Password changed' });
};
