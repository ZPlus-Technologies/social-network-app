const mongoose = require('mongoose');
const logger = require('../utils/logger');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/** Connect with bounded retry/backoff — a cold-start race with Mongo in Compose shouldn't crash the app. */
async function connectDB(uri, { attempts = 5, baseDelayMs = 1000 } = {}) {
  mongoose.set('strictQuery', true);
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
      logger.info('[db] MongoDB connected', { db: mongoose.connection.name });
      return mongoose.connection;
    } catch (err) {
      lastErr = err;
      logger.warn('[db] MongoDB connect failed, retrying', { attempt: i, attempts, error: err.message });
      if (i < attempts) await sleep(baseDelayMs * 2 ** (i - 1));
    }
  }
  throw lastErr;
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}

module.exports = { connectDB, disconnectDB };
