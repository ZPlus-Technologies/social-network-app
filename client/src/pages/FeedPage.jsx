import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Composer from '../components/Composer.jsx';
import PostCard from '../components/PostCard.jsx';
import StoriesRow from '../components/StoriesRow.jsx';
import { Empty, ErrorBox, Spinner } from '../components/ui.jsx';

const PAGE = 30;

export default function FeedPage() {
  const { socket, user: me } = useAuth();
  const [posts, setPosts] = useState(null);
  const [error, setError] = useState(null);
  const [skip, setSkip] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  const load = async (append = false) => {
    try {
      const { posts: fresh } = await api(`/posts/feed?limit=${PAGE}&skip=${append ? skip : 0}`);
      setPosts((prev) => (append && prev ? [...prev, ...fresh] : fresh));
      setHasMore(fresh.length === PAGE);
      if (append) setSkip(skip + fresh.length);
      setError(null);
    } catch (e) { setError(e); }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  // Realtime: prepend others' new posts (own posts come back from the composer).
  useEffect(() => {
    if (!socket) return undefined;
    const onPost = (p) => {
      if (p.authorId === me?.id) return;
      setPosts((prev) => (prev && !prev.some((x) => x.id === p.id) ? [p, ...prev] : prev));
    };
    socket.on('post:new', onPost);
    return () => socket.off('post:new', onPost);
  }, [socket, me]);

  if (error && !posts) return <ErrorBox error={error} retry={() => load()} />;

  return (
    <section>
      <StoriesRow />
      <Composer onPosted={(post) => setPosts((prev) => [post, ...(prev || [])])} />
      {posts === null ? <Spinner /> : posts.length === 0 ? (
        <Empty>Nothing here yet — follow people or post something! 🚀</Empty>
      ) : (
        <>
          {posts.map((p) => (
            <PostCard key={p.id} post={p}
              onDeleted={(id) => setPosts((prev) => prev.filter((x) => x.id !== id))}
              onShared={() => load()} />
          ))}
          {hasMore && <button className="btn block" onClick={() => load(true)}>Load more</button>}
        </>
      )}
    </section>
  );
}
