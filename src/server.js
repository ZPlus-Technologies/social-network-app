const http = require('http');
const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { createRepository } = require('./repositories');
const { createApp } = require('./app');
const { attachSocket } = require('./socket');
const logger = require('./utils/logger');

async function main() {
  if (env.mongoUri) await connectDB(env.mongoUri);
  else logger.info('[db] No MONGODB_URI — using built-in file store (data/db.json). Set MONGODB_URI for MongoDB.');

  const repo = createRepository();
  const app = createApp({ repo });
  const server = http.createServer(app);
  const io = attachSocket(server, repo, env.corsOrigins);
  app.set('io', io); // app middleware exposes it as req.io to controllers

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(env.port, resolve);
  });
  logger.info('Social Network App running', {
    web: `http://localhost:${env.port}`, api: `http://localhost:${env.port}/api/health`, store: repo.kind,
  });

  // ---- Graceful shutdown: stop accepting, drain HTTP + sockets, close DB ----
  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('Shutting down', { signal });
    const force = setTimeout(() => { logger.error('Forced exit after timeout'); process.exit(1); }, env.shutdownTimeoutMs);
    force.unref();
    try {
      await new Promise(resolve => io.close(resolve));
      await new Promise(resolve => server.close(resolve));
      await disconnectDB();
      logger.info('Shutdown complete');
      process.exit(0);
    } catch (err) {
      logger.error('Error during shutdown', { error: err.message });
      process.exit(1);
    }
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (err) => logger.error('Unhandled rejection', { error: err?.message }));
  // An uncaught exception leaves process state unknown — fail fast and let the
  // supervisor (Docker restart / systemd) bring up a clean instance.
  process.on('uncaughtException', (err) => { logger.error('Uncaught exception — exiting', { error: err?.message, stack: err?.stack }); process.exit(1); });
}
main().catch(err => { console.error('Failed to start:', err); process.exit(1); });
