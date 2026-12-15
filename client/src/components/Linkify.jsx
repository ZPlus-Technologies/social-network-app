import { Link } from 'react-router-dom';

/** Render text with #hashtags -> /explore?q=tag and @mentions -> /profile/username. React escapes by default (no innerHTML). */
export default function Linkify({ text = '' }) {
  const parts = String(text).split(/(#[\p{L}\p{N}_]+|@[\w]+)/gu).filter(Boolean);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('#')) return <Link key={i} to={`/explore?q=${encodeURIComponent(part.slice(1))}`}>{part}</Link>;
        if (part.startsWith('@')) return <Link key={i} to={`/profile/${part.slice(1)}`}>{part}</Link>;
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}
