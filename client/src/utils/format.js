export const timeAgo = (d) => {
  const s = (Date.now() - new Date(d)) / 1e3;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};

/** Local initials avatar (data URI) — no external service dependency / tracking. */
export const avatarOf = (u) => {
  if (u?.avatar) return u.avatar;
  const name = u?.name || '?';
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><rect width='96' height='96' fill='hsl(${hue},55%,42%)'/><text x='50%' y='55%' font-family='sans-serif' font-size='40' fill='white' text-anchor='middle' dominant-baseline='middle'>${initials}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};
