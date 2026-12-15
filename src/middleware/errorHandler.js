const { ApiError } = require('../utils/errors');
const logger = require('../utils/logger');

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const requestId = req.id || null;
  if (err instanceof ApiError) return res.status(err.status).json({ error: err.message, details: err.details || undefined, requestId });
  if (err && err.code === 11000) return res.status(409).json({ error: 'Duplicate value — email or username already taken', requestId });
  if (err && err.name === 'CastError') return res.status(400).json({ error: 'Invalid id', requestId });
  if (err && err.name === 'MulterError') return res.status(400).json({ error: `Upload error: ${err.message}`, requestId });
  if (err && err.name === 'JsonWebTokenError') return res.status(401).json({ error: 'Invalid or expired token', requestId });
  if (err && err.name === 'TokenExpiredError') return res.status(401).json({ error: 'Token expired', requestId });
  // Malformed JSON body (express.json SyntaxError)
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body', requestId });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Payload too large', requestId });
  logger.error('[error]', { requestId, error: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal server error', requestId });
}
const notFoundHandler = (req, res) => res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}`, requestId: req.id || null });
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
module.exports = { errorHandler, notFoundHandler, asyncHandler };
