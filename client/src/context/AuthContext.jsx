import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, getAccessToken, refreshSession, setAccessToken, setSessionExpiredHandler } from '../api/client.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true until silent-refresh boot completes
  const [socket, setSocket] = useState(null);
  const socketRef = useRef(null);

  const connectSocket = useCallback(() => {
    if (socketRef.current) socketRef.current.disconnect();
    // auth callback: socket.io calls this on every (re)connect, so a refreshed token is always used.
    const s = io({ auth: (cb) => cb({ token: getAccessToken() }) });
    socketRef.current = s;
    setSocket(s);
  }, []);

  const disconnectSocket = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    setSocket(null);
  }, []);

  const applySession = useCallback((data) => {
    setAccessToken(data.accessToken);
    setUser(data.user);
    connectSocket();
    return data.user;
  }, [connectSocket]);

  const logout = useCallback(async (callApi = true) => {
    if (callApi) { try { await api('/auth/logout', { method: 'POST' }, false); } catch { /* already gone */ } }
    setAccessToken(null);
    setUser(null);
    disconnectSocket();
  }, [disconnectSocket]);

  // Silent session restore on boot via httpOnly refresh cookie.
  useEffect(() => {
    setSessionExpiredHandler(() => { setUser(null); disconnectSocket(); });
    (async () => {
      try {
        const data = await refreshSession();
        setAccessToken(data.accessToken);
        setUser(data.user);
        connectSocket();
      } catch { /* not logged in — show auth screens */ }
      finally { setLoading(false); }
    })();
    return () => disconnectSocket();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(async (identifier, password) => {
    const data = await api('/auth/login', { method: 'POST', body: { email: identifier, password } }, false);
    return applySession(data);
  }, [applySession]);

  const register = useCallback(async (payload) => {
    const data = await api('/auth/register', { method: 'POST', body: payload }, false);
    return applySession(data);
  }, [applySession]);

  const refreshMe = useCallback(async () => {
    const { user: me } = await api('/auth/me');
    setUser(me);
    return me;
  }, []);

  return (
    <AuthContext.Provider value={{ user, setUser, loading, socket, login, register, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}
