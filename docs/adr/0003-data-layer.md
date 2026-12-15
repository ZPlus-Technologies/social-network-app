# ADR-0003: Dual data layer — file store for zero-setup dev, MongoDB for production

**Status:** Accepted

## Context
The app must run instantly for a demo (`npm start`, no database installed) yet be production-credible with MongoDB. Two divergent code paths would double bug surface.

## Decision
One **repository interface** (`src/repositories/`) with two implementations sharing identical entity shapes (ids, ISO dates, array fields like `likes[]`, `followers[]`):

- `MemoryRepository` — in-memory Maps persisted to `data/db.json` on every mutation. Default when `MONGODB_URI` is unset. Used by tests (ephemeral, `null` file).
- `MongoRepository` — Mongoose models in `src/models/index.js`, used when `MONGODB_URI` is set (see `docker-compose.yml`).

Controllers depend only on the interface + presenters (`publicUser`, `enrichPost`), never on Mongoose.

## Trade-offs
- ➕ Demo/tests need zero infrastructure; production gets real indexes/transactions path.
- ➕ Interface forces clean layering; swapping Postgres/Redis later touches one file.
- ➖ File store is not safe for concurrent multi-process writes and has no query planner — explicitly a dev/demo mode, warned at boot.
- ➖ Denormalized arrays (`likes`, `followers`) are simple and fast to read at this scale, but unbounded growth would eventually need edge collections/counters. Acceptable now; `shareCount` already shows the counter pattern.

## Scaling notes
Move to MongoDB + Redis (Socket.IO adapter + cache for feed/trending) and S3 for uploads when crossing ~1 instance / 10k users. No API changes required.
