import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import PostCard from '../components/PostCard.jsx';
import FollowButton from '../components/FollowButton.jsx';
import { Avatar, Empty, ErrorBox, Spinner } from '../components/ui.jsx';

export default function ExplorePage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const [input, setInput] = useState(q);
  const [results, setResults] = useState(null);
  const [trendingPosts, setTrendingPosts] = useState([]);
  const [tags, setTags] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => { setInput(q); }, [q]);

  useEffect(() => {
    api('/posts/trending?limit=20').then((r) => setTrendingPosts(r.posts || [])).catch(() => {});
    api('/posts/trending/hashtags').then((r) => setTags(r.hashtags || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!q) { setResults(null); return undefined; }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const r = await api(`/search?q=${encodeURIComponent(q)}&type=all&limit=10`);
        if (!cancelled) { setResults(r); setError(null); }
      } catch (e) { if (!cancelled) setError(e); }
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);

  const onInput = (e) => {
    setInput(e.target.value);
    setParams(e.target.value ? { q: e.target.value } : {}, { replace: true });
  };

  return (
    <section>
      <div className="card">
        <input placeholder="Search people, posts, #hashtags…" value={input} onChange={onInput} aria-label="Search" />
        {error && <ErrorBox error={error} />}
        {results && (
          <div>
            {(results.users || []).map((u) => (
              <div key={u.id} className="suggest-item">
                <Avatar user={u} size="sm" />
                <div style={{ flex: 1 }}>
                  <Link to={`/profile/${u.username}`}><strong>{u.name}</strong></Link>
                  <div className="muted small">@{u.username} · {u.bio || ''}</div>
                </div>
                <FollowButton user={u} onChange={() => setResults((r) => ({ ...r, users: r.users.map((x) => x.id === u.id ? { ...x, isFollowing: !x.isFollowing } : x) }))} />
              </div>
            ))}
            {(results.posts || []).map((p) => <PostCard key={p.id} post={p} />)}
            {!(results.users?.length || results.posts?.length) && <Empty>No results for “{q}”</Empty>}
          </div>
        )}
      </div>

      {!q && (
        <>
          <h3>🔥 Trending hashtags</h3>
          <div className="chips">
            {tags.map((h) => (
              <Link key={h.tag} className="chip" to={`/explore?q=${encodeURIComponent(h.tag)}`}>#{h.tag} ({h.count})</Link>
            ))}
          </div>
          <h3>Trending posts</h3>
          {trendingPosts.length === 0 ? <Spinner /> : trendingPosts.map((p) => <PostCard key={p.id} post={p} />)}
        </>
      )}
    </section>
  );
}
