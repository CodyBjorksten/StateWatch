/* StateWatch Victoria: reader comments service (Cloudflare Worker + KV).
   Readers POST questions from the live page. Staff read and manage them in the Newsroom Desk.
   Nothing here is ever shown publicly; staff choose what to answer in the live coverage. */

const DAY = 86400;

function cors(env, req) {
  const allow = (env.ALLOW_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
  const origin = req.headers.get('Origin') || '';
  const ok = allow.includes(origin) ? origin : allow[0] || '';
  return {
    'Access-Control-Allow-Origin': ok,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Vary': 'Origin',
  };
}
const json = (o, status, h) => new Response(JSON.stringify(o), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, h) });
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);

function isStaff(req, env) {
  const k = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!k || !env.STAFF_KEY || k.length !== env.STAFF_KEY.length) return false;
  let d = 0; for (let i = 0; i < k.length; i++) d |= k.charCodeAt(i) ^ env.STAFF_KEY.charCodeAt(i);
  return d === 0;
}

export default {
  async fetch(req, env) {
    const h = cors(env, req), url = new URL(req.url), path = url.pathname.replace(/\/+$/, '') || '/';
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    try {
      if (path === '/submit' && req.method === 'POST') {
        const origin = req.headers.get('Origin') || '';
        const allow = (env.ALLOW_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
        if (allow.length && !allow.includes(origin)) return json({ error: 'forbidden' }, 403, h);
        let b; try { b = await req.json(); } catch (e) { return json({ error: 'bad request' }, 400, h); }
        if (b.website) return json({ ok: true }, 200, h);            // honeypot: pretend success
        const name = clean(b.name, 60), message = clean(b.message, 600);
        if (!name || message.length < 2) return json({ error: 'Name and message are required.' }, 400, h);
        const ip = req.headers.get('CF-Connecting-IP') || 'x';
        const rl = 'rl:' + ip;
        if (await env.COMMENTS.get(rl)) return json({ error: 'Please wait a minute before sending another.' }, 429, h);
        await env.COMMENTS.put(rl, '1', { expirationTtl: 60 });
        const time = new Date().toISOString();
        const id = time.replace(/\D/g, '') + Math.random().toString(36).slice(2, 7);
        const rec = { id, time, status: 'new', channel: b.channel === 'cyber' ? 'cyber' : 'general', event: clean(b.event, 120), title: clean(b.title, 160), name, message };
        await env.COMMENTS.put('c:' + id, JSON.stringify(rec), { expirationTtl: 30 * DAY });
        return json({ ok: true }, 200, h);
      }
      if (!isStaff(req, env)) return json({ error: 'unauthorised' }, 401, h);
      if (path === '/list' && req.method === 'GET') {
        const out = []; let cursor;
        do {
          const r = await env.COMMENTS.list({ prefix: 'c:', cursor });
          const vals = await Promise.all(r.keys.map(k => env.COMMENTS.get(k.name)));
          vals.forEach(v => { try { if (v) out.push(JSON.parse(v)); } catch (e) {} });
          cursor = r.list_complete ? null : r.cursor;
        } while (cursor && out.length < 500);
        out.sort((a, b) => b.time < a.time ? -1 : 1);
        return json({ comments: out }, 200, h);
      }
      if ((path === '/status' || path === '/delete') && req.method === 'POST') {
        const b = await req.json(); const id = clean(b.id, 60);
        if (!/^[0-9a-z]+$/.test(id)) return json({ error: 'bad id' }, 400, h);
        const key = 'c:' + id;
        if (path === '/delete') { await env.COMMENTS.delete(key); return json({ ok: true }, 200, h); }
        if (!['new', 'replied', 'dismissed'].includes(b.status)) return json({ error: 'bad status' }, 400, h);
        const v = await env.COMMENTS.get(key); if (!v) return json({ error: 'not found' }, 404, h);
        const rec = JSON.parse(v); rec.status = b.status;
        await env.COMMENTS.put(key, JSON.stringify(rec), { expirationTtl: 30 * DAY });
        return json({ ok: true }, 200, h);
      }
      return json({ error: 'not found' }, 404, h);
    } catch (e) { return json({ error: 'server error' }, 500, h); }
  },
};
