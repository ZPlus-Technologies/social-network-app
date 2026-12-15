import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { timeAgo } from '../utils/format.js';
import { Avatar, Empty, ErrorBox, Spinner, useLoad } from '../components/ui.jsx';
import PostCard from '../components/PostCard.jsx';

/* ---------------- Notifications ---------------- */
export function NotificationsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { data, loading, error, retry } = useLoad(() => api('/notifications?limit=50'));
  const [items, setItems] = useState(null);
  useEffect(() => { if (data) setItems(data.notifications); }, [data]);

  const open = async (n) => {
    try { await api(`/notifications/${n.id}/read`, { method: 'PATCH' }); } catch { /* noop */ }
    setItems((s) => s.map((x) => x.id === n.id ? { ...x, isRead: true } : x));
    if (n.postId) navigate(`/posts/${n.postId}`);
  };
  const markAll = async () => {
    try { await api('/notifications/read-all', { method: 'PATCH' }); setItems((s) => s.map((x) => ({ ...x, isRead: true }))); }
    catch (e) { toast(e.message, true); }
  };

  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} retry={retry} />;
  return (
    <section>
      <div className="row between"><h2>Notifications</h2><button className="btn small" onClick={markAll}>Mark all read</button></div>
      {items?.length ? items.map((n) => (
        <div key={n.id} className={`notif${n.isRead ? '' : ' unread'}`} onClick={() => open(n)}>
          <Avatar user={n.actor} size="sm" />
          <div>{n.message || n.type}<div className="muted small">{timeAgo(n.createdAt)}</div></div>
        </div>
      )) : <Empty>No notifications yet.</Empty>}
    </section>
  );
}

/* ---------------- Bookmarks ---------------- */
export function BookmarksPage() {
  const { data, loading, error, retry } = useLoad(() => api('/users/me/bookmarks?limit=50'));
  const [posts, setPosts] = useState(null);
  useEffect(() => { if (data) setPosts(data.posts); }, [data]);
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} retry={retry} />;
  return (
    <section>
      <h2>🔖 Bookmarks</h2>
      {posts?.length ? posts.map((p) => <PostCard key={p.id} post={p} onDeleted={(id) => setPosts((s) => s.filter((x) => x.id !== id))} />) : <Empty>Nothing bookmarked yet.</Empty>}
    </section>
  );
}

/* ---------------- Single post (deep link target) ---------------- */
export function PostPage() {
  const { id } = useParams();
  const { data, loading, error, retry } = useLoad(() => api(`/posts/${id}`), [id]);
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} retry={retry} />;
  return (
    <section>
      <Link to="/" className="link">← Back to feed</Link>
      <PostCard post={data.post} />
    </section>
  );
}

/* ---------------- Settings ---------------- */
export function SettingsPage() {
  const { user: me, setUser, logout, refreshMe } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });

  useEffect(() => {
    if (me) setForm({ name: me.name || '', bio: me.bio || '', location: me.location || '', website: me.website || '', isPrivate: !!me.isPrivate });
  }, [me]);

  if (!form) return <Spinner />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const saveProfile = async (e) => {
    e.preventDefault();
    try { const d = await api('/users/me', { method: 'PATCH', body: form }); setUser(d.user); toast('Profile saved ✅'); }
    catch (err) { toast(err.message, true); }
  };
  const upload = (field) => async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append(field, file);
      const d = await api(`/users/me/${field}`, { method: 'POST', body: fd });
      setUser(d.user);
      toast(`${field === 'avatar' ? 'Avatar' : 'Cover'} updated`);
    } catch (err) { toast(err.message, true); }
    e.target.value = '';
  };
  const changePassword = async (e) => {
    e.preventDefault();
    try {
      await api('/auth/change-password', { method: 'POST', body: pw });
      toast('Password changed — log in again');
      await logout(false);
      navigate('/login');
    } catch (err) { toast(err.message, true); }
  };

  return (
    <section>
      <div className="card">
        <h2>Settings</h2>
        <form onSubmit={saveProfile}>
          <label>Name <input name="name" value={form.name} onChange={set('name')} /></label>
          <label>Bio <textarea name="bio" rows={3} maxLength={300} value={form.bio} onChange={set('bio')} /></label>
          <label>Location <input name="location" value={form.location} onChange={set('location')} /></label>
          <label>Website <input name="website" value={form.website} onChange={set('website')} /></label>
          <label className="row"><input type="checkbox" name="isPrivate" checked={form.isPrivate} onChange={set('isPrivate')} /> Private account</label>
          <button className="btn primary" type="submit">Save profile</button>
        </form>
        <hr />
        <label className="btn small">🖼️ Change avatar <input type="file" accept="image/*" hidden onChange={upload('avatar')} /></label>
        <label className="btn small">🖼️ Change cover <input type="file" accept="image/*" hidden onChange={upload('cover')} /></label>
        <hr />
        <form onSubmit={changePassword}>
          <h3>Change password</h3>
          <input type="password" placeholder="Current password" required value={pw.currentPassword}
            onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} autoComplete="current-password" />
          <input type="password" placeholder="New password (min 8)" required value={pw.newPassword}
            onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} autoComplete="new-password" />
          <button className="btn" type="submit">Update password</button>
        </form>
        <button className="btn small ghost" onClick={() => refreshMe().catch(() => {})}>Refresh my profile</button>
      </div>
    </section>
  );
}

/* ---------------- Admin ---------------- */
export function AdminPage() {
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setStats(await api('/admin/stats'));
      setUsers((await api('/admin/users?limit=50')).users);
      setError(null);
    } catch (e) { setError(e); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (u, patch, confirmMsg) => {
    if (confirmMsg && !confirm(confirmMsg)) return;
    try { await api(`/admin/users/${u.id}`, { method: 'PATCH', body: patch }); load(); }
    catch (e) { toast(e.message, true); }
  };
  const removeUser = async (u) => {
    if (!confirm(`Delete ${u.name} and all their content?`)) return;
    try { await api(`/admin/users/${u.id}`, { method: 'DELETE' }); load(); }
    catch (e) { toast(e.message, true); }
  };

  if (error) return <ErrorBox error={error} retry={load} />;
  if (!stats || !users) return <Spinner />;
  return (
    <section>
      <h2>🛡️ Admin</h2>
      <div className="stats-grid">
        {Object.entries(stats).map(([k, v]) => <div key={k} className="stat"><b>{String(v)}</b>{k}</div>)}
      </div>
      <div className="card">
        <h3>Users</h3>
        {users.map((u) => (
          <div key={u.id} className="suggest-item">
            <Avatar user={u} size="sm" />
            <div style={{ flex: 1 }}>
              <Link to={`/profile/${u.username}`}><strong>{u.name}</strong></Link>{' '}
              <span className="muted">@{u.username} · {u.role}{u.isBlocked ? ' · 🚫 blocked' : ''}{u.isVerified ? ' · ✔️ verified' : ''}</span>
            </div>
            <button className="btn small" onClick={() => act(u, { isBlocked: !u.isBlocked })}>{u.isBlocked ? 'Unblock' : 'Block'}</button>
            <button className="btn small" onClick={() => act(u, { role: u.role === 'admin' ? 'user' : 'admin' })}>{u.role === 'admin' ? 'Demote' : 'Promote'}</button>
            <button className="btn small" onClick={() => act(u, { isVerified: !u.isVerified })}>{u.isVerified ? 'Unverify' : 'Verify'}</button>
            <button className="btn small danger" onClick={() => removeUser(u)}>Delete</button>
          </div>
        ))}
      </div>
    </section>
  );
}

export function NotFoundPage() {
  return (
    <section className="center">
      <h2>404 — Page not found</h2>
      <p className="muted">That page doesn’t exist.</p>
      <Link className="btn primary" to="/">Go to feed</Link>
    </section>
  );
}
