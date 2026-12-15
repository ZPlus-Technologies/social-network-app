import { useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

/** Follow/unfollow toggle for a user object (uses user.id + user.isFollowing). Calls onChange(newState). */
export default function FollowButton({ user, onChange }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!user || !me || user.id === me.id) return null;

  const toggle = async () => {
    setBusy(true);
    try {
      await api(`/users/${user.id}/follow`, { method: user.isFollowing ? 'DELETE' : 'POST' });
      onChange?.(!user.isFollowing);
      toast(user.isFollowing ? 'Unfollowed' : 'Following! 🎉');
    } catch (e) { toast(e.message, true); }
    finally { setBusy(false); }
  };

  return (
    <button className={`btn small ${user.isFollowing ? '' : 'primary'}`} onClick={toggle} disabled={busy}>
      {user.isFollowing ? 'Following' : 'Follow'}
    </button>
  );
}
