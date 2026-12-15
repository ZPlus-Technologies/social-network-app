import { useCallback, useEffect, useState } from 'react';
import { avatarOf } from '../utils/format.js';

export function Avatar({ user, size = '', onClick }) {
  return (
    <img
      className={`avatar ${size}`}
      src={avatarOf(user)}
      alt={user?.name || 'User'}
      onClick={onClick}
      style={onClick ? { cursor: 'pointer' } : undefined}
    />
  );
}

export const Spinner = ({ label = 'Loading…' }) => (
  <div className="center muted" role="status"><span className="spinner" aria-hidden="true" /> {label}</div>
);

export const Empty = ({ children }) => <p className="muted center">{children}</p>;

export const ErrorBox = ({ error, retry }) => (
  <div className="card center">
    <p className="err-text">⚠️ {error?.message || 'Something went wrong'}</p>
    {retry && <button className="btn small" onClick={retry}>Retry</button>}
  </div>
);

/** Load-on-mount helper: { data, loading, error, retry }. */
export function useLoad(loader, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const run = useCallback(() => {
    setState({ data: null, loading: true, error: null });
    loader()
      .then((data) => setState({ data, loading: false, error: null }))
      .catch((error) => setState({ data: null, loading: false, error }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { ...state, retry: run };
}
