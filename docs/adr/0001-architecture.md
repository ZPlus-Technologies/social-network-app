# ADR-0001: Overall architecture — modular monolith, no build-step frontend

**Status:** Accepted · **Date:** 2025

## Context
We need a complete social network (auth → feed → chat → admin) that a single developer can run, demo, and scale. Options: microservices, monolith with separate SPA build (React/Vite), or modular monolith serving a vanilla-JS SPA.

## Decision
**Modular monolith**: one Node/Express process, layered as `routes → controllers → services/presenters → repositories`. The frontend is vanilla HTML/CSS/JS in `public/`, served by Express — zero build step. Realtime via Socket.IO on the same HTTP server.

```
Browser ──REST──▶ Express ──▶ Controllers ──▶ Repository ──▶ Memory-file | MongoDB
   ▲                  │
   └──── Socket.IO ───┘  (chat, typing, notifications, new posts)
```

## Trade-offs
| | Modular monolith (chosen) | Microservices |
|---|---|---|
| Ops complexity | 1 process, trivial deploy | N services, discovery, tracing |
| Demo-ability | `npm start` and it works | Needs orchestration first |
| Scaling path | Split by module later (feed/chat are natural seams) | Built-in from day 1 |
| Cost at small scale | Minimal | High fixed cost |

Frontend trade-off: vanilla JS is less productive than React at large scale, but eliminates the build toolchain, node_modules duplication, and CORS/auth-cookie complexity for the demo. The API is framework-agnostic JSON, so a React/Vite (or mobile) client can replace `public/` without backend changes.

## Consequences
- Fastest path to a working full-stack product; clear seams for future extraction (notifications, chat).
- Single-process ceiling: for >1 instance you must add Redis pub/sub for Socket.IO and move uploads to S3 (documented in README "Scaling").
