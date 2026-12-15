/**
 * API client — access token lives in MEMORY ONLY (never localStorage: XSS-safe).
 * Session restore/rotation uses the httpOnly refresh cookie:
 *   boot  -> POST /auth/refresh (silent) -> new access token
 *   401   -> single-flight refresh -> retry once -> else onSessionExpired()
 */
const BASE = import.meta.env.VITE_API_URL || '';

let accessToken = null;
let refreshPromise = null;
let onSessionExpired = null;

export const setAccessToken = (t) => { accessToken = t; };
export const getAccessToken = () => accessToken;
export const setSessionExpiredHandler = (fn) => { onSessionExpired = fn; };

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function rawRefresh() {
  const res = await fetch(`${BASE}/api/auth/refresh`, { method: 'POST', credentials: 'include' });
  if (!res.ok) throw new ApiError('Session expired', res.status);
  const data = await res.json();
  accessToken = data.accessToken;
  return data;
}

/** Single-flight: concurrent 401s share one refresh request. */
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = rawRefresh().finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

export async function api(path, { body, ...opts } = {}, retry = true) {
  const isForm = body instanceof FormData;
  const res = await fetch(`${BASE}/api${path}`, {
    credentials: 'include',
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    ...opts,
    body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    try {
      await refreshSession();
      return api(path, { body, ...opts }, false);
    } catch {
      accessToken = null;
      onSessionExpired?.();
      throw new ApiError('Session expired. Please log in again.', 401);
    }
  }

  const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.details);
  return data;
}
