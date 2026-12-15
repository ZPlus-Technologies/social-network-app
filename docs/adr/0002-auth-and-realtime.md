# ADR-0002: Auth (JWT access + rotating refresh) and realtime (Socket.IO)

**Status:** Accepted

## Context
Sessions must work for REST and WebSockets, survive access-token expiry without logging users out, and be revocable (logout, password change, admin block).

## Decision
- **Access token**: short-lived JWT (15m default, `ACCESS_TOKEN_EXPIRES`) in `Authorization: Bearer`, verified statelessly. Payload: `{sub, role}` only.
- **Refresh token**: opaque random token in an **httpOnly, SameSite=Lax cookie** scoped to `/api/auth`; only its SHA-256 hash is stored. **Rotation**: every `/auth/refresh` deletes the old token and issues a new pair — a stolen old token is detected dead on reuse.
- **Passwords**: bcryptjs (12 rounds, pure-JS so installs never fail on native builds). Reset tokens: hashed, 1h expiry, single-use; reset revokes all refresh tokens.
- **Socket.IO auth**: same access JWT in `handshake.auth.token`; socket joins room `user:<id>` for targeted pushes (notifications, DMs, typing).

## Trade-offs
- Access token in `localStorage` (frontend) is XSS-exposed vs. httpOnly cookie (CSRF-exposed, needs CSRF tokens). Mitigation: short 15m life + refresh in httpOnly cookie + strict CSP via helmet. Acceptable for this scope; documented upgrade path is cookie-only access tokens + CSRF.
- Stateless JWT can't be instantly revoked — mitigated by 15m TTL and DB check on every REST request (`requireAuth` loads the user, so blocked/deleted users die immediately; sockets re-check on connect).

## Failure modes
- Refresh reuse after rotation → 401, user logs in again. Password change/reset → all refresh tokens deleted. Blocked user → 403 on REST, socket connect, and login.
