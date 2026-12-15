import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Avatar } from './ui.jsx';

/** Stories strip: view (modal, marks viewed) + create your own (upload). */
export default function StoriesRow() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [groups, setGroups] = useState([]);
  const [viewer, setViewer] = useState(null); // { author, items, idx }
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const { stories } = await api('/stories/feed');
      const byUser = new Map();
      stories.forEach((s) => {
        if (!byUser.has(s.authorId)) byUser.set(s.authorId, { author: s.author, items: [] });
        byUser.get(s.authorId).items.push(s);
      });
      setGroups([...byUser.values()]);
    } catch { /* stories are decorative — fail silently */ }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openStory = async (group) => {
    setViewer({ ...group, idx: 0 });
    const item = group.items[0];
    if (item) { try { await api(`/stories/${item.id}/view`, { method: 'POST' }); } catch { /* noop */ } }
  };

  const next = async () => {
    if (!viewer) return;
    const idx = viewer.idx + 1;
    if (idx >= viewer.items.length) { setViewer(null); load(); return; }
    setViewer({ ...viewer, idx });
    try { await api(`/stories/${viewer.items[idx].id}/view`, { method: 'POST' }); } catch { /* noop */ }
  };

  const create = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('media', file);
      await api('/stories', { method: 'POST', body: fd });
      toast('Story posted 📸');
      load();
    } catch (err) { toast(err.message, true); }
    e.target.value = '';
  };

  const current = viewer?.items[viewer.idx];

  return (
    <>
      <div className="stories-row">
        <label className="story" title="Add a story">
          <Avatar user={me} />
          <span>+ You</span>
          <input type="file" accept="image/*,video/*" hidden ref={fileRef} onChange={create} />
        </label>
        {groups.map((g) => (
          <div key={g.author?.id || g.items[0].authorId} className="story" onClick={() => openStory(g)}>
            <Avatar user={g.author} />
            <span>{g.author?.name || 'User'}</span>
          </div>
        ))}
        {groups.length === 0 && <span className="muted small">Stories from people you follow appear here</span>}
      </div>

      {viewer && current && (
        <div className="modal-backdrop" onClick={() => { setViewer(null); load(); }} role="dialog" aria-label="Story viewer">
          <div className="story-viewer" onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <strong>{viewer.author?.name}</strong>
              <button className="btn small" onClick={() => { setViewer(null); load(); }}>✕</button>
            </div>
            {current.media?.type === 'video'
              ? <video controls autoPlay src={current.media.url} />
              : <img src={current.media?.url} alt={current.caption || 'Story'} />}
            {current.caption && <p>{current.caption}</p>}
            <button className="btn primary block" onClick={next}>
              {viewer.idx + 1 < viewer.items.length ? 'Next →' : 'Done'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
