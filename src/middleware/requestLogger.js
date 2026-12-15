const crypto = require('crypto');
const logger = require('../utils/logger');

/** Assigns X-Request-Id, echoes it, and logs one line per request (skips noisy health checks in prod). */
function requestLogger(req, res, next) {
  req.id = req.headers['x-request-id'] || crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);
  const start = Date.now();
  res.on('finish', () => {
    if (env_isHealth(req)) return;
    logger.info('http', {
      id: req.id, method: req.method, path: req.originalUrl.split('?')[0],
      status: res.statusCode, ms: Date.now() - start,
      userId: req.user?.id || null,
    });
  });
  next();
}
function env_isHealth(req) {
  return req.path === '/api/health' || req.path === '/api/ready';
}
module.exports = { requestLogger };
