const env = require('../config/env');

/** Tiny structured logger: JSON lines in prod (log-aggregator friendly), readable in dev. No deps. */
function emit(level, msg, meta = {}) {
  const entry = { ts: new Date().toISOString(), level, msg, ...meta };
  if (env.isProd) {
    const line = JSON.stringify(entry);
    if (level === 'error') console.error(line); else console.log(line);
  } else {
    console[level === 'error' ? 'error' : 'log'](`[${level}] ${msg}`, Object.keys(meta).length ? meta : '');
  }
}
module.exports = {
  info: (msg, meta) => emit('info', msg, meta),
  warn: (msg, meta) => emit('warn', msg, meta),
  error: (msg, meta) => emit('error', msg, meta),
};
