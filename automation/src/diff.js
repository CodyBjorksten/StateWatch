// Compares the previous active incidents with the latest feed and lists what is worth a post.
const RANK = { '': 0, 'Community Information': 1, 'Advice': 2, 'Watch and Act': 3, 'Emergency Warning': 4 };
const DONE = /\b(safe|under control|controlled|contained|resolved|closed)\b/i;
export const isDone = (s) => DONE.test(s || '');

export function diff(prev, next) {
  const events = [];
  const nextMap = new Map(next.map((i) => [i.id, i]));
  for (const cur of next) {
    const old = prev.get(cur.id);
    if (!old) { if (!isDone(cur.status)) events.push({ type: 'new', incident: cur, before: null }); continue; }
    const up = RANK[cur.level] - RANK[old.level];
    if (up > 0) events.push({ type: 'level_up', incident: cur, before: old });
    else if (up < 0) events.push({ type: 'level_down', incident: cur, before: old });
    else if (!isDone(old.status) && isDone(cur.status)) events.push({ type: 'resolved', incident: cur, before: old });
    else if (old.status !== cur.status && !isDone(cur.status)) events.push({ type: 'status_change', incident: cur, before: old });
  }
  for (const [id, old] of prev) if (!nextMap.has(id) && !isDone(old.status)) events.push({ type: 'dropped', incident: old, before: old });
  return events;
}
// Only these are drafted for a person to review. Everything else is still stored in the history.
export const postWorthy = (e) => {
  const r = RANK[e.incident.level];
  if (e.type === 'new') return r >= 2;
  if (e.type === 'level_up' || e.type === 'level_down') return true;
  if (e.type === 'resolved') return RANK[(e.before || e.incident).level] >= 2;
  return false;
};
export const isUrgent = (e) => RANK[e.incident.level] >= 3 || (e.type === 'level_down' && RANK[(e.before || {}).level] >= 3);
