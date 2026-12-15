import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { timeAgo } from '../utils/format.js';
import { Avatar, Spinner } from './ui.jsx';
import Linkify from './Linkify.jsx';
import FollowButton from './FollowButton.jsx';

function CommentItem({ comment, postId, onChanged }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const [replying, setReplying] = useState(false);
  const [draft, setDraft] = useState('');
  const [liked, setLiked] = useState(comment.likedByMe);
  const [likeCount, setLikeCount] = useState(comment.likeCount || 0);

  const toggleLike = async () => {
    try {
      const r = await api(`/comments/${comment.id}/like`, { method: 'POST' });
      setLiked(r.liked); setLikeCount(r.likeCount);
    } catch (e) { toast(e.message, true); }
  };
  const submitReply = async (e) => {
    e.preventDefault();
    try {
      await api(`/posts/${postId}/comments`, { method: 'POST', body: { content: draft, parentId: comment.id } });
      setDraft(''); setReplying(false); onChanged?.();
    } catch (err) { toast(err.message, true); }
  };

  return (
    <div className="comment">
      <Avatar user={comment.author} size="sm" />
      <div className="body">
        <strong>{comment.author?.name || 'User'}</strong>{' '}
        <span className="muted">@{comment.author?.username} · {timeAgo(comment.createdAt)}</span>
        <div><Linkify text={comment.content} /></div>
        <button className={`link ${liked ? 'liked-link' : ''}`} onClick={toggleLike}>♥ {likeCount}</button>
        <button className="link" onClick={() => setReplying((v) => !v)}>Reply</button>
        {me && (comment.authorId === me.id || me.role === 'admin') && (
          <button className="link" onClick={async () => { if (confirm('Delete this comment?')) { await api(`/comments/${comment.id}`, { method: 'DELETE' }); onChanged?.(); } }}>Delete</button>
        )}
        {replying && (
          <form className="row comment-form" onSubmit={submitReply}>
            <input placeholder="Write a reply…" maxLength={1000} value={draft} onChange={(e) => setDraft(e.target.value)} required autoFocus />
            <button className="btn small primary" type="submit">Reply</button>
          </form>
        )}
        {(comment.replies || []).map((r) => <CommentItem key={r.id} comment={r} postId={postId} onChanged={onChanged} />)}
      </div>
    </div>
  );
}

export default function PostCard({ post, onDeleted, onShared }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [liked, setLiked] = useState(!!post.likedByMe);
  const [likeCount, setLikeCount] = useState(post.likeCount || 0);
  const [saved, setSaved] = useState(!!post.bookmarkedByMe);
  const [following, setFollowing] = useState(!!post.author?.isFollowing);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState(null);
  const [draft, setDraft] = useState('');
  const a = post.author || {};

  const loadComments = async () => {
    if (showComments) { setShowComments(false); return; }
    setShowComments(true);
    try { setComments((await api(`/posts/${post.id}/comments?limit=50`)).comments); }
    catch (e) { toast(e.message, true); }
  };
  const submitComment = async (e) => {
    e.preventDefault();
    try {
      await api(`/posts/${post.id}/comments`, { method: 'POST', body: { content: draft } });
      setDraft('');
      setComments((await api(`/posts/${post.id}/comments?limit=50`)).comments);
    } catch (err) { toast(err.message, true); }
  };
  const toggleLike = async () => {
    try { const r = await api(`/posts/${post.id}/like`, { method: 'POST' }); setLiked(r.liked); setLikeCount(r.likeCount); }
    catch (e) { toast(e.message, true); }
  };
  const toggleBookmark = async () => {
    try { const r = await api(`/posts/${post.id}/bookmark`, { method: 'POST' }); setSaved(r.bookmarked); toast(r.bookmarked ? 'Bookmarked 🔖' : 'Bookmark removed'); }
    catch (e) { toast(e.message, true); }
  };
  const share = async () => {
    try { await api(`/posts/${post.id}/share`, { method: 'POST', body: {} }); toast('Reposted to your followers 🔁'); onShared?.(); }
    catch (e) { toast(e.message, true); }
  };
  const remove = async () => {
    if (!confirm('Delete this post?')) return;
    try { await api(`/posts/${post.id}`, { method: 'DELETE' }); onDeleted?.(post.id); }
    catch (e) { toast(e.message, true); }
  };

  return (
    <article className="post" data-post-id={post.id}>
      <div className="post-head">
        <Avatar user={a} onClick={() => a.username && navigate(`/profile/${a.username}`)} />
        <div>
          <span className="name" onClick={() => a.username && navigate(`/profile/${a.username}`)} style={{ cursor: 'pointer' }}>{a.name || 'User'}</span>{' '}
          <span className="handle">@{a.username} · {timeAgo(post.createdAt)}</span>
        </div>
        <span style={{ marginLeft: 'auto' }}>
          <FollowButton user={{ ...a, isFollowing: following }} onChange={setFollowing} />
        </span>
      </div>
      <div className="post-content"><Linkify text={post.content} /></div>
      <div className="post-media">
        {(post.media || []).map((m, i) => (m.type === 'video'
          ? <video key={i} controls src={m.url} />
          : <img key={i} src={m.url} alt="" loading="lazy" />))}
      </div>
      {post.originalPost && (
        <div className="repost-box">
          <strong>{post.originalPost.author?.name}</strong>{' '}
          <span className="muted">@{post.originalPost.author?.username}</span>
          <div><Linkify text={post.originalPost.content} /></div>
        </div>
      )}
      <div className="post-actions">
        <button className={liked ? 'liked' : ''} onClick={toggleLike} aria-label="Like">♥ {likeCount}</button>
        <button onClick={loadComments} aria-label="Comments">💬 {post.commentCount || 0}</button>
        <button onClick={share} aria-label="Repost">🔁 {post.shareCount || 0}</button>
        <button className={saved ? 'saved' : ''} onClick={toggleBookmark} aria-label="Bookmark">🔖</button>
        <Link className="btn small ghost" to={`/posts/${post.id}`}>Open</Link>
        {me && (post.authorId === me.id || me.role === 'admin') && <button onClick={remove} aria-label="Delete">🗑️</button>}
      </div>
      {showComments && (
        <div className="comments">
          {comments === null ? <Spinner /> : (
            <>
              {comments.map((c) => <CommentItem key={c.id} comment={c} postId={post.id} onChanged={loadComments} />)}
              <form className="row comment-form" onSubmit={submitComment}>
                <input placeholder="Write a comment…" maxLength={1000} value={draft} onChange={(e) => setDraft(e.target.value)} required />
                <button className="btn small primary" type="submit">Comment</button>
              </form>
            </>
          )}
        </div>
      )}
    </article>
  );
}
