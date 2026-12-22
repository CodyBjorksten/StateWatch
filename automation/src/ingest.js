import { normalize } from './normalize.js';
import { diff, postWorthy, isUrgent } from './diff.js';
import { draftText, polish } from './draft.js';

const DEFAULT_URL = 'https://data.emergency.vic.gov.au/Show?pageId=getIncidentJSON';

export async function getSetting(db, k, dflt = '') { const r = await db.prepare('SELECT v FROM settings WHERE k=?').bind(k).first(); return r ? r.v : dflt; }
export async function setSetting(db, k, v) { await db.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, String(v)).run(); }

export async function runIngest(env, now = Date.now(), fetchFn = fetch) {
  const db = env.DB;
  const log = (ok, items, note) => db.prepare('INSERT INTO runs(ts,ok,items,note) VALUES(?,?,?,?)').bind(now, ok ? 1 : 0, items, String(note || '').slice(0, 300)).run();
  if (env.INCIDENTS_ENABLED !== 'true') { await log(true, 0, 'paused: feed polling disabled'); return { skipped: 'paused' }; }
  let next;
  try {
    const r = await fetchFn(env.INCIDENTS_URL || DEFAULT_URL, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('feed ' + r.status);
    next = normalize(await r.json());
  } catch (e) { await log(false, 0, e.message); return { error: e.message }; }

  const rows = (await db.prepare('SELECT id, data FROM incidents WHERE active=1').all()).results || [];
  const prev = new Map(rows.map((x) => [x.id, JSON.parse(x.data)]));
  // An empty feed while many incidents are open is treated as an outage, not as everything ending.
  if (next.length === 0 && prev.size > 3) { await log(false, 0, 'empty feed ignored'); return { error: 'empty feed ignored' }; }

  const events = diff(prev, next);
  const seen = new Set(next.map((i) => i.id));
  for (const i of next) {
    const was = prev.get(i.id);
    await db.prepare('INSERT INTO incidents(id,data,level,status,first_seen,last_seen,active) VALUES(?,?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET data=excluded.data, level=excluded.level, status=excluded.status, last_seen=excluded.last_seen, active=1')
      .bind(i.id, JSON.stringify(i), i.level, i.status, now, now).run();
    if (!was || JSON.stringify(was) !== JSON.stringify(i)) await db.prepare('INSERT INTO history(incident_id,ts,type,snapshot) VALUES(?,?,?,?)').bind(i.id, now, was ? 'update' : 'new', JSON.stringify(i)).run();
  }
  for (const [id] of prev) if (!seen.has(id)) await db.prepare('UPDATE incidents SET active=0, last_seen=? WHERE id=?').bind(now, id).run();

  let drafted = 0;
  for (const ev of events.filter(postWorthy)) {
    const i = ev.incident, key = [i.id, ev.type, i.level, i.status].join('|');
    const text = await polish(env, draftText(ev, now), [i.level, i.location, i.name], fetchFn);
    const res = await db.prepare('INSERT INTO drafts(key,incident_id,type,urgent,text,link,created) VALUES(?,?,?,?,?,?,?) ON CONFLICT(key) DO NOTHING').bind(key, i.id, ev.type, isUrgent(ev) ? 1 : 0, text, i.url || '', now).run();
    if (res.meta && res.meta.changes) drafted++;
  }
  await log(true, next.length, `${events.length} changes, ${drafted} drafts`);
  return { items: next.length, changes: events.length, drafted };
}
