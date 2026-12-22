import { runIngest, getSetting, setSetting } from './ingest.js';
import { publish } from './facebook.js';
import { ADMIN_HTML } from './admin.js';

const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
function same(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
const authed = (req, env) => { const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''); return !!env.ADMIN_KEY && t.length > 0 && same(t, env.ADMIN_KEY); };

async function handle(req, env) {
  const url = new URL(req.url), p = url.pathname, db = env.DB, m = req.method;
  const cors = { 'access-control-allow-origin': env.ALLOW_ORIGIN || '', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS', vary: 'origin' };
  if (m === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (p === '/' || p === '/admin') return new Response(ADMIN_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'", 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' } });
  if (p === '/health') return J({ ok: true });

  if (p === '/public/incidents' && m === 'GET') {
    const rows = ((await db.prepare("SELECT data FROM incidents WHERE active=1 ORDER BY last_seen DESC LIMIT 300").all()).results || []).map((r) => JSON.parse(r.data));
    const run = await db.prepare('SELECT ts FROM runs WHERE ok=1 ORDER BY id DESC LIMIT 1').first();
    return J({ updated: run ? run.ts : null, attribution: 'State of Victoria (VicEmergency), CC BY 3.0 AU', incidents: rows }, 200, { ...cors, 'cache-control': 'public, max-age=30' });
  }
  if (!p.startsWith('/api/')) return J({ error: 'not found' }, 404);
  if (!authed(req, env)) return J({ error: 'unauthorised' }, 401);

  if (p === '/api/status') {
    const last = await db.prepare('SELECT ts, ok, items, note FROM runs ORDER BY id DESC LIMIT 5').all();
    const pend = await db.prepare("SELECT COUNT(*) n FROM drafts WHERE status='pending'").first();
    const act = await db.prepare('SELECT COUNT(*) n FROM incidents WHERE active=1').first();
    return J({ polling: env.INCIDENTS_ENABLED === 'true', dryRun: env.DRY_RUN !== 'false', publishing: (await getSetting(db, 'publishing', 'on')) === 'on', pending: pend.n, activeIncidents: act.n, runs: last.results });
  }
  if (p === '/api/incidents') return J({ incidents: ((await db.prepare('SELECT data, first_seen, last_seen, active FROM incidents ORDER BY last_seen DESC LIMIT 200').all()).results || []).map((r) => ({ ...JSON.parse(r.data), firstSeen: r.first_seen, lastSeen: r.last_seen, active: !!r.active })) });
  if (p === '/api/history') return J({ history: (await db.prepare('SELECT ts,type,snapshot FROM history WHERE incident_id=? ORDER BY ts DESC LIMIT 100').bind(url.searchParams.get('id') || '').all()).results || [] });
  if (p === '/api/drafts' && m === 'GET') { const st = url.searchParams.get('status') || 'pending'; return J({ drafts: (await db.prepare('SELECT * FROM drafts WHERE status=? ORDER BY urgent DESC, created DESC LIMIT 100').bind(st).all()).results || [] }); }
  if (p === '/api/kill' && m === 'POST') { const b = await req.json().catch(() => ({})); await setSetting(db, 'publishing', b.on ? 'on' : 'off'); return J({ publishing: !!b.on }); }
  if (p === '/api/run' && m === 'POST') return J(await runIngest(env));

  const d = p.match(/^\/api\/drafts\/(\d+)\/(edit|approve|reject|publish)$/);
  if (d && m === 'POST') {
    const id = Number(d[1]), act = d[2], b = await req.json().catch(() => ({})), who = String(b.by || 'staff').slice(0, 60);
    const row = await db.prepare('SELECT * FROM drafts WHERE id=?').bind(id).first();
    if (!row) return J({ error: 'not found' }, 404);
    if (act === 'edit') { const t = String(b.text || '').trim(); if (!t || t.length > 5000) return J({ error: 'text required' }, 400); if (row.status !== 'pending' && row.status !== 'approved') return J({ error: 'already ' + row.status }, 409); await db.prepare("UPDATE drafts SET text=?, status='pending' WHERE id=?").bind(t, id).run(); return J({ ok: true }); }
    if (act === 'reject') { if (row.status === 'published') return J({ error: 'already published' }, 409); await db.prepare("UPDATE drafts SET status='rejected', decided_by=?, decided_at=? WHERE id=?").bind(who, Date.now(), id).run(); return J({ ok: true }); }
    if (act === 'approve') { if (row.status !== 'pending') return J({ error: 'already ' + row.status }, 409); await db.prepare("UPDATE drafts SET status='approved', decided_by=?, decided_at=? WHERE id=?").bind(who, Date.now(), id).run(); return J({ ok: true }); }
    if (act === 'publish') {
      if (row.status !== 'approved') return J({ error: 'approve the draft first' }, 409);
      if ((await getSetting(db, 'publishing', 'on')) !== 'on') return J({ error: 'publishing is switched off' }, 423);
      const claim = await db.prepare("UPDATE drafts SET status='publishing' WHERE id=? AND status='approved'").bind(id).run();
      if (!claim.meta || !claim.meta.changes) return J({ error: 'already being published' }, 409);
      try { const r = await publish(env, row.text, row.link); await db.prepare("UPDATE drafts SET status='published', published_at=?, fb_post_id=?, error=NULL WHERE id=?").bind(Date.now(), r.id, id).run(); return J({ ok: true, dryRun: r.dry, id: r.id }); }
      catch (e) { await db.prepare("UPDATE drafts SET status='failed', error=? WHERE id=?").bind(String(e.message).slice(0, 300), id).run(); return J({ error: e.message }, 502); }
    }
  }
  return J({ error: 'not found' }, 404);
}

export default {
  async fetch(req, env) { try { return await handle(req, env); } catch (e) { return J({ error: 'server error' }, 500); } },
  async scheduled(_ev, env, ctx) { ctx.waitUntil(runIngest(env)); },
};
