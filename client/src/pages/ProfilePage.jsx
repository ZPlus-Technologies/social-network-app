import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { avatarOf } from '../utils/format.js';
import { Avatar, Empty, ErrorBox, Spinner } from '../components/ui.jsx';
import PostCard from '../components/PostCard.jsx';
import FollowButton from '../components/FollowButton.jsx';

function UserList({ endpoint }) {
  const [users, setUsers] = useState(null);
  useEffect(() => {
    api(endpoint).then((r) => setUsers(r.users || [])).catch(() => setUsers([]));
  }, [endpoint]);
  if (users === null) return <Spinner />;
  if (!users.length) return <Empty>None yet.</Empty>;
  return users.map((u) => (
    <div key={u.id} className="suggest-item">
      <Avatar user={u} size="sm" />
      <div style={{ flex: 1 }}>
        <Link to={`/profile/${u.username}`}><strong>{u.name}</strong></Link>
        <div className="muted small">@{u.username}</div>
      </div>
      <FollowButton user={u} onChange={() => setUsers((s) => s.map((x) => x.id === u.id ? { ...x, isFollowing: !x.isFollowing } : x))} />
    </div>
  ));
}

export default function ProfilePage() {
  const { username } = useParams();
  const { user: me } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [posts, setPosts] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('posts');

  const load = useCallback(async () => {
    setError(null);
    try {
      const { user: u } = await api(`/users/${username}`);
      setUser(u);
      setPosts((await api(`/users/${u.id}/posts?limit=30`)).posts);
    } catch (e) { setError(e); }
  }, [username]);

  useEffect(() => { load(); }, [load]);

  if (error) return <ErrorBox error={error} retry={load} />;
  if (!user) return <Spinner />;

  const isSelf = user.id === me?.id;
  const block = async () => {
    if (!confirm(`Block @${user.username}?`)) return;
    try { await api(`/users/${user.id}/block`, { method: 'POST' }); toast('Blocked'); navigate('/'); }
    catch (e) { toast(e.message, true); }
  };

  return (
    <section>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <img className="cover" src={user.cover || avatarOf(user)} alt="" />
        <div className="profile-head">
          <Avatar user={user} />
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0 }}>{user.name} {user.isVerified ? '✔️' : ''}</h2>
            <span className="muted">@{user.username}{user.isPrivate ? ' · 🔒 Private' : ''}</span>
          </div>
          {!isSelf && (
            <div className="row">
              <FollowButton user={user} onChange={(following) => setUser({ ...user, isFollowing: following, followersCount: user.followersCount + (following ? 1 : -1) })} />
              <button className="btn" onClick={() => navigate(`/messages?user=${user.username}`)}>💬 Message</button>
              <button className="btn ghost" onClick={block}>Block</button>
            </div>
          )}
        </div>
        <div style={{ padding: '0 1rem 1rem' }}>
          <p>{user.bio || ''}</p>
          <p className="muted">
            {user.location || ''} {user.website ? <>· <a href={user.website} target="_blank" rel="noopener noreferrer">{user.website}</a></> : null}
            {' '}· Joined {new Date(user.createdAt).toLocaleDateString()}
          </p>
          <p>
            <button className="link" onClick={() => setTab('following')}><strong>{user.followingCount}</strong> following</button> ·{' '}
            <button className="link" onClick={() => setTab('followers')}><strong>{user.followersCount}</strong> followers</button>
          </p>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab${tab === 'posts' ? ' active' : ''}`} onClick={() => setTab('posts')}>Posts</button>
        <button className={`tab${tab === 'followers' ? ' active' : ''}`} onClick={() => setTab('followers')}>Followers</button>
        <button className={`tab${tab === 'following' ? ' active' : ''}`} onClick={() => setTab('following')}>Following</button>
      </div>

      {tab === 'posts' && (
        posts === null ? <Spinner /> : posts.length === 0
          ? <Empty>{user.isPrivate && !isSelf ? '🔒 This account is private.' : 'No posts yet.'}</Empty>
          : posts.map((p) => <PostCard key={p.id} post={p} onDeleted={(id) => setPosts((s) => s.filter((x) => x.id !== id))} />)
      )}
      {tab === 'followers' && <div className="card"><UserList endpoint={`/users/${user.id}/followers?limit=50`} /></div>}
      {tab === 'following' && <div className="card"><UserList endpoint={`/users/${user.id}/following?limit=50`} /></div>}
    </section>
  );
}
