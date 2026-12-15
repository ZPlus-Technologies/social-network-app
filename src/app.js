const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const fs = require('fs');
const path = require('path');
const env = require('./config/env');
const buildRoutes = require('./routes');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { requestLogger } = require('./middleware/requestLogger');

/**
 * App factory — inject a repository (tests use a fresh in-memory one) and optionally a Socket.IO instance.
 * Serves the built React client (client/dist, see ADR-0004). Without a build it runs API-only
 * and GET / explains how to build the client (dev: `npm run dev:client`).
 */
function createApp({ repo, io = null } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy);
  app.use(requestLogger);
  app.use(compression());
  app.use(helmet({
    // React bundle is same-origin; uploads may be images/video from self; socket.io uses ws.
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        mediaSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'", 'ws:', 'wss:'], // same-origin API + Socket.IO only (cross-origin API deploys must extend this)
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow <img>/<video> from uploads
  }));
  app.use(cors({ origin: env.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  app.use((req, res, next) => { req.repo = repo; req.io = app.get('io') || io; next(); });

  app.use('/uploads', express.static(env.uploadDir, { maxAge: '7d', immutable: false }));
  app.use('/api', buildRoutes());

  // ---- Static React frontend (client/dist) ----
  const distDir = env.clientDist;
  const indexFile = path.join(distDir, 'index.html');
  const hasDist = fs.existsSync(indexFile);
  if (hasDist) {
    // Hashed Vite assets are immutable; index.html must never be cached.
    app.use('/assets', express.static(path.join(distDir, 'assets'), { maxAge: '1y', immutable: true }));
    app.use(express.static(distDir, {
      index: false,
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
      },
    }));
    // SPA fallback (GET + HEAD): client-side routes (/feed, /profile/:user, …) serve index.html.
    const spaFallback = (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexFile);
    };
    app.get('*', spaFallback);
    app.head('*', spaFallback);
  } else {
    app.get('/', (req, res) => res.json({
      name: 'Nexus API',
      api: '/api/health',
      client: 'React client not built — run `npm run build` (production) or `npm run dev:client` (dev, :5173).',
    }));
  }
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
module.exports = { createApp };
