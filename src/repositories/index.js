const MemoryRepository = require('./memoryRepository');
const MongoRepository = require('./mongoRepository');
const env = require('../config/env');

/** Pick the store: MongoDB when MONGODB_URI is set, else the zero-setup file store. */
function createRepository(overrides = {}) {
  if (overrides.repo) return overrides.repo;
  if (overrides.memoryFile !== undefined) return new MemoryRepository(overrides.memoryFile);
  if (env.mongoUri) return new MongoRepository();
  return new MemoryRepository(env.memoryDbFile);
}
module.exports = { createRepository, MemoryRepository, MongoRepository };
