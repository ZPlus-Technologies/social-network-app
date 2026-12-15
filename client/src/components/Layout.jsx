import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Avatar } from './ui.jsx';
import FollowButton from './FollowButton.jsx';

function useBadges() {
  const { socket } = useAuth();
  const toast = useToast();
  const [notifCount, setNotifCount] = useState(0);
  const [msgCount, setMsgCount] = useState(0);

  const refresh = async () => {
    try { setNotifCount((await api('/notifications/unread-count')).unreadCount || 0); } catch { /* noop */ }
    try {
      const { conversations } = await api('/conversations');
      setMsgCount(conversations.reduce((a, c) => a + (c.unreadCount || 0), 0));
    } catch { /* noop */ }
  };

  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    if (!socket) return undefined;
    const onNotif = (n) => { toast(`🔔 ${n.message || n.type}`); refresh(); };
    const onMsg = () => refresh();
    socket.on('notification:new', onNotif);
    socket.on('message:new', onMsg);
    return () => { socket.off('notification:new', onNotif); socket.off('message:new', onMsg); };
  }, [socket, toast]);

  return { notifCount, msgCount, refresh };
}

function Rightbar() {
  const [suggestions, setSuggestions] = useState([]);
  const [tags, setTags] = useState([]);
  useEffect(() => {
    api('/users/suggestions?limit=5').then((r) => setSuggestions(r.users || [])).catch(() => {});
    api('/posts/trending/hashtags').then((r) => setTags(r.hashtags || [])).catch(() => {});
  }, []);
  return (
    <aside className="rightbar">
      <div className="card">
        <h3>Who to follow</h3>
        {suggestions.map((u) => (
          <div key={u.id} className="suggest-item">
            <Avatar user={u} size="sm" />
            <div style={{ flex: 1 }}>
              <Link to={`/profile/${u.username}`}><strong>{u.name}</strong></Link>
              <div className="muted small">@{u.username}</div>
            </div>
            <FollowButton user={u} onChange={() => setSuggestions((s) => s.map((x) => x.id === u.id ? { ...x, isFollowing: !x.isFollowing } : x))} />
          </div>
        ))}
        {suggestions.length === 0 && <p className="muted small">No suggestions</p>}
      </div>
      <div className="card">
        <h3>Trending</h3>
        {tags.map((h) => (
          <div key={h.tag}><Link to={`/explore?q=${encodeURIComponent(h.tag)}`}>#{h.tag}</Link> <span className="muted small">{h.count} posts</span></div>
        ))}
        {tags.length === 0 && <p className="muted small">No trends yet</p>}
      </div>
    </aside>
  );
}

export default function Layout() {
  const { user: me, logout } = useAuth();
  const navigate = useNavigate();
  const { notifCount, msgCount } = useBadges();

  const nav = [
    { to: '/', label: '🏠 Feed', end: true },
    { to: '/explore', label: '🧭 Explore' },
    { to: '/notifications', label: '🔔 Notifications', badge: notifCount },
    { to: '/messages', label: '💬 Messages', badge: msgCount },
    { to: '/bookmarks', label: '🔖 Bookmarks' },
    { to: `/profile/${me?.username}`, label: '👤 Profile' },
    { to: '/settings', label: '⚙️ Settings' },
    ...(me?.role === 'admin' ? [{ to: '/admin', label: '🛡️ Admin' }] : []),
  ];

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="logo">🌐 Nexus</div>
        <nav>
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              {n.label}{n.badge ? <span className="badge">{n.badge}</span> : null}
            </NavLink>
          ))}
        </nav>
        <div className="me-card">
          <Avatar user={me} size="sm" />
          <div><strong>{me?.name}</strong><div className="muted">@{me?.username}</div></div>
        </div>
        <button className="btn ghost" onClick={async () => { await logout(); navigate('/login'); }}>Log out</button>
      </aside>

      <main className="main"><Outlet /></main>
      <Rightbar />

      <nav className="mobile-nav" aria-label="Mobile">
        <NavLink to="/" end>🏠</NavLink>
        <NavLink to="/explore">🧭</NavLink>
        <NavLink to="/notifications">🔔{notifCount ? <span className="badge">{notifCount}</span> : null}</NavLink>
        <NavLink to="/messages">💬{msgCount ? <span className="badge">{msgCount}</span> : null}</NavLink>
        <NavLink to={`/profile/${me?.username}`}>👤</NavLink>
      </nav>
    </div>
  );
}
