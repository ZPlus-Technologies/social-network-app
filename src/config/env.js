require('dotenv').config();
const path = require('path');

const DEFAULT_SECRET = 'dev-only-change-me-to-a-long-random-secret';
const isProd = process.env.NODE_ENV === 'production';

const clientUrl = process.env.CLIENT_URL || '*';
const corsOrigins = clientUrl === '*' ? true : clientUrl.split(',').map(s => s.trim()).filter(Boolean);

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 4000),
  jwtSecret: process.env.JWT_SECRET || DEFAULT_SECRET,
  accessExpires: process.env.ACCESS_TOKEN_EXPIRES || '15m',
  refreshDays: Number(process.env.REFRESH_TOKEN_EXPIRES_DAYS || 30),
  mongoUri: process.env.MONGODB_URI || '',
  memoryDbFile: process.env.MEMORY_DB_FILE !== undefined
    ? process.env.MEMORY_DB_FILE
    : path.join(__dirname, '../../data/db.json'),
  clientUrl,
  corsOrigins,
  // Behind a reverse proxy / LB in prod set TRUST_PROXY=1 (or hop count). Default 1 keeps
  // express-rate-limit + secure cookies correct behind most PaaS proxies, 0 = direct.
  trustProxy: process.env.TRUST_PROXY !== undefined ? Number(process.env.TRUST_PROXY) : 1,
  uploadDir: process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : path.join(__dirname, '../../uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 10),
  shutdownTimeoutMs: Number(process.env.SHUTDOWN_TIMEOUT_MS || 10000),
  // Built React client (client/dist). Falls back to legacy public/ when absent.
  clientDist: process.env.CLIENT_DIST
    ? path.resolve(process.env.CLIENT_DIST)
    : path.join(__dirname, '../../client/dist'),
};

// ---- Fail-fast validation (production must never boot with dev defaults) ----
const problems = [];
if (isProd) {
  if (!process.env.JWT_SECRET || env.jwtSecret === DEFAULT_SECRET) problems.push('JWT_SECRET must be set to a unique secret in production');
  else if (env.jwtSecret.length < 32) problems.push('JWT_SECRET must be at least 32 characters in production (openssl rand -hex 32)');
  if (clientUrl === '*') problems.push('CLIENT_URL must be an explicit origin allow-list in production (not "*")');
  if (!Number.isFinite(env.port) || env.port < 1 || env.port > 65535) problems.push('PORT must be 1-65535');
}
if (problems.length) {
  console.error('[config] Invalid production configuration:\n  - ' + problems.join('\n  - '));
  process.exit(1);
}
if (!isProd && env.jwtSecret === DEFAULT_SECRET) {
  console.warn('[warn] Using dev JWT_SECRET — set a real JWT_SECRET before deploying.');
}
module.exports = env;
