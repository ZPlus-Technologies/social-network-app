/** Shape entities for API responses: strip secrets, add counts/flags relative to the viewer. */
function publicUser(u, viewer = null) {
  if (!u) return null;
  const { passwordHash, email, blocked, bookmarks, ...rest } = u;
  const out = {
    ...rest,
    followersCount: (u.followers || []).length,
    followingCount: (u.following || []).length,
    isFollowing: viewer ? (u.followers || []).includes(viewer.id) : false,
    isSelf: viewer ? viewer.id === u.id : false,
  };
  if (viewer && viewer.id === u.id) { out.email = email; out.bookmarks = bookmarks || []; out.blocked = blocked || []; }
  return out;
}
async function enrichPost(repo, post, viewer = null) {
  if (!post) return null;
  const [author, commentCount, originalPost] = await Promise.all([
    repo.findUserById(post.authorId),
    repo.countComments(post.id),
    post.originalPostId
      ? repo.findPostById(post.originalPostId).then(orig => (orig ? enrichPost(repo, orig, viewer) : null))
      : null,
  ]);
  return {
    ...post,
    author: publicUser(author, viewer),
    likeCount: (post.likes || []).length,
    commentCount,
    likedByMe: viewer ? post.likes.includes(viewer.id) : false,
    bookmarkedByMe: viewer ? (viewer.bookmarks || []).includes(post.id) : false,
    originalPost,
  };
}
/** Parallel enrichment — was a sequential await-per-post loop (N+1 latency on every feed). */
async function enrichPosts(repo, posts, viewer) {
  return Promise.all(posts.map(p => enrichPost(repo, p, viewer)));
}
async function enrichComment(repo, comment, viewer = null) {
  const author = await repo.findUserById(comment.authorId);
  return { ...comment, author: publicUser(author, viewer), likeCount: (comment.likes || []).length, likedByMe: viewer ? comment.likes.includes(viewer.id) : false };
}
module.exports = { publicUser, enrichPost, enrichPosts, enrichComment };
