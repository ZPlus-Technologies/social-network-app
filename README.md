# 🌐 Nexus — Full Social Networking App (Node.js)

A complete social network **from auth to everything**: registration/login with JWT + rotating refresh tokens, profiles with avatar/cover uploads, follow/block, posts with media/hashtags/mentions, chronological feed + explore/trending, likes, nested comments, bookmarks, reposts, 24h stories, realtime chat (Socket.IO, typing + read receipts), notifications, search, and an admin panel — plus a working web frontend, tests, Docker, and API docs.

**Stack:** Node.js · Express · Socket.IO · Mongoose/MongoDB (production) · built-in file store (zero-setup dev) · Zod validation · bcryptjs · Multer · Helmet/rate-limiting

---

## 🚀 Quick start (no database needed)

```bash
cd social-network-app
npm install
npm run seed     # demo users + posts (admin@social.app / Admin123!)
npm start        # http://localhost:4000
```

Log in as **`alice@demo.app` / `demo1234`** (or click *"Log in as Alice (demo)"* on the login screen).

> With no `MONGODB_URI` set, data persists to `data/db.json` — perfect for demos. Set `MONGODB_URI` (or use Docker below) for MongoDB in production. See [ADR-0003](docs/adr/0003-data-layer.md).

## 🐳 Docker (MongoDB production mode)

```bash
docker compose up --build
# App: http://localhost:4000   Mongo: localhost:27017
npm run seed   # seeds whichever store is configured via .env
```

## 🧪 Tests

```bash
npm test   # 30+ end-to-end API tests (node:test + supertest, in-memory store)
```

## ✨ Features

| Area | What's included |
|---|---|
| **Auth** | Register/login (email *or* username), bcrypt hashing, 15-min JWT access token + rotating httpOnly refresh cookie, logout revocation, forgot/reset password (hashed single-use tokens), change password, rate limiting |
| **Profiles** | Edit name/bio/location/website, avatar + cover upload, private accounts, verified badge, followers/following counts & lists, who-to-follow suggestions |
| **Social graph** | Follow/unfollow, block/unblock (hides content both ways) |
| **Posts** | Text + image/video uploads, #hashtags & @mentions (auto-linked, mention notifications), edit/delete, like toggle, bookmark, repost/share with original embedded |
| **Feed** | Chronological feed (you + following), Explore & trending posts, trending hashtags, cursor-style pagination (`limit`/`skip`) |
| **Comments** | Nested replies (1 level), like, delete (author / post-author / admin) |
| **Stories** | Upload or URL, 24h expiry, feed from following, view tracking |
| **Notifications** | Like/comment/follow/mention/message/repost events, unread badge, mark read/all, realtime push |
| **Messaging** | 1-to-1 conversations, REST + Socket.IO sending, typing indicators, read receipts, unread counts |
| **Search** | Users, posts, hashtags (`/api/search?q=&type=`) |
| **Admin** | Stats dashboard, list users, promote/demote, block/unblock, verify, delete users/posts |
| **Realtime** | Socket.IO: `message:new`, `typing`, `notification:new`, `post:new` |

## 🔌 API

Base: `http://localhost:4000/api` · Full spec: [`docs/openapi.yaml`](docs/openapi.yaml) · Health: `GET /api/health`

```bash
# Register → tokens + refresh cookie
curl -X POST localhost:4000/api/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Alice","username":"alice","email":"alice@demo.app","password":"demo1234"}'

# Create a post (Bearer access token)
curl -X POST localhost:4000/api/posts -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H 'Content-Type: application/json' -d '{"content":"Hello #NodeJS @bob"}'

# Feed / explore / search
curl localhost:4000/api/posts/feed -H "Authorization: Bearer <ACCESS_TOKEN>"
curl "localhost:4000/api/search?q=nodejs&type=hashtags"
```

**Auth flow:** login returns `{accessToken, user}` and sets the refresh cookie → on 401 the client calls `POST /auth/refresh` (cookie) to rotate → `POST /auth/logout` revokes. The bundled web app does this automatically.

## 🗂️ Project structure

```
social-network-app/
├── public/                 # Web frontend (vanilla JS SPA, no build step)
│   ├── index.html  css/style.css  js/app.js
├── src/
│   ├── server.js           # entry: HTTP + Socket.IO
│   ├── app.js              # Express app factory (used by tests)
│   ├── config/             # env + Mongo connection
│   ├── routes/             # route table + Zod schemas
│   ├── controllers/        # auth, users, posts, comments, stories,
│   │                       # messages, notifications, search, admin
│   ├── services/           # presenters (public shapes), notify()
│   ├── repositories/       # MemoryRepository | MongoRepository (same interface)
│   ├── models/             # Mongoose schemas (production mode)
│   ├── middleware/         # auth, validate, upload, errors
│   ├── socket.js           # realtime chat/notifications/typing
│   └── utils/              # tokens, errors, helpers
├── scripts/seed.js         # demo data
├── test/api.test.js        # end-to-end tests
├── docs/adr/               # architecture decision records
└── docker-compose.yml      # app + MongoDB
```

## ⚙️ Configuration (`.env`)

Copy `.env.example` → `.env`. Key vars: `PORT`, `JWT_SECRET` (**change in production**), `ACCESS_TOKEN_EXPIRES=15m`, `MONGODB_URI` (empty = file store), `CLIENT_URL`, `MAX_UPLOAD_MB`.

## 🏗️ Architecture decisions

- [ADR-0001](docs/adr/0001-architecture.md) — Modular monolith, no-build frontend
- [ADR-0002](docs/adr/0002-auth-and-realtime.md) — JWT access + rotating refresh, Socket.IO rooms
- [ADR-0003](docs/adr/0003-data-layer.md) — Dual data layer (file store ↔ MongoDB)

## 📈 Scaling path

1. **MongoDB** via `MONGODB_URI` (already wired) + indexes on `authorId/createdAt`, `hashtags`.
2. **Redis** for Socket.IO pub/sub (multi-instance) and feed/trending caching.
3. **S3/CDN** for uploads instead of local `uploads/`.
4. **Email provider** (SES/SendGrid) replacing the reset-token console stub; **queue** (BullMQ) for notification fan-out.

## 🔒 Security notes

Helmet headers, CORS allow-list, auth + global rate limits, Zod validation on every write, bcrypt(12), hashed refresh/reset tokens, password never serialized, generic forgot-password responses (no account enumeration). Dev-only: forgot-password returns `resetToken` when `NODE_ENV≠production` so the demo flow is testable — never in production.
