import { useRef, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Avatar } from './ui.jsx';

export default function Composer({ onPosted }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const [text, setText] = useState('');
  const [fileNames, setFileNames] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const files = fileRef.current?.files;
      let res;
      if (files?.length) {
        const fd = new FormData();
        fd.append('content', text.trim());
        [...files].forEach((f) => fd.append('media', f));
        res = await api('/posts', { method: 'POST', body: fd });
      } else {
        res = await api('/posts', { method: 'POST', body: { content: text.trim() } });
      }
      setText(''); setFileNames('');
      if (fileRef.current) fileRef.current.value = '';
      onPosted?.(res.post);
      toast('Posted! 🚀');
    } catch (err) { toast(err.message, true); }
    finally { setBusy(false); }
  };

  return (
    <form className="card composer" onSubmit={submit}>
      <div className="row">
        <Avatar user={me} />
        <textarea rows={3} maxLength={2000} placeholder="What's happening?  #hashtags and @mentions work"
          value={text} onChange={(e) => setText(e.target.value)} aria-label="Post content" />
      </div>
      <div className="row between">
        <label className="btn small ghost">📷 Media
          <input type="file" accept="image/*,video/*" multiple hidden ref={fileRef}
            onChange={(e) => setFileNames([...e.target.files].map((f) => f.name).join(', '))} />
        </label>
        <span className="muted small">{fileNames}</span>
        <button className="btn primary" type="submit" disabled={busy || (!text.trim() && !fileNames)}>{busy ? 'Posting…' : 'Post'}</button>
      </div>
    </form>
  );
}
