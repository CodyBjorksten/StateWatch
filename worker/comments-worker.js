/* StateWatch Victoria: reader comments service (Cloudflare Worker + KV).
   Readers POST questions from the live page. Staff read and manage them in the Newsroom Desk.
   Nothing here is ever shown publicly; staff choose what to answer in the live coverage. */

const DAY = 86400;

// Where each contact-form choice is delivered. Kept here, not in the web page.
const TEAMS = {
  media: { name: 'Media Team', to: 'media@statewatchvictoria.com' },
  support: { name: 'General Support', to: 'support@statewatchvictoria.com' },
  executive: { name: 'Executive Team', to: 'cb@statewatchvictoria.com' },
};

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
      if (path === '/contact' && req.method === 'POST') {
        const origin = req.headers.get('Origin') || '';
        const allow = (env.ALLOW_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
        if (allow.length && !allow.includes(origin)) return json({ error: 'forbidden' }, 403, h);
        let b; try { b = await req.json(); } catch (e) { return json({ error: 'bad request' }, 400, h); }
        if (b.website) return json({ ok: true }, 200, h);            // honeypot
        const dept = TEAMS[b.dept]; if (!dept) return json({ error: 'Choose which team your message is for.' }, 400, h);
        const name = clean(b.name, 80), email = clean(b.email, 120), subject = clean(b.subject, 120), message = clean(b.message, 3000);
        if (!name || !subject || message.length < 10 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email)) return json({ error: 'Please fill in every field with valid details.' }, 400, h);
        // Solicitations are dropped silently (the sender sees success, nobody is emailed).
        if (/\b(seo|backlinks?|guest post|link building|rank(ing)? (#?1|first)|web design (services|quote)|lead generation|grow your (business|traffic)|marketing services|crypto|casino|forex|buy followers|cheap (traffic|leads))\b/i.test(subject + ' ' + message) || (message.match(/https?:\/\//g) || []).length > 3) return json({ ok: true }, 200, h);
        const ip = req.headers.get('CF-Connecting-IP') || 'x', rl = 'cl:' + ip;
        if (await env.COMMENTS.get(rl)) return json({ error: 'Please wait a minute before sending another message.' }, 429, h);
        await env.COMMENTS.put(rl, '1', { expirationTtl: 60 });
        const time = new Date().toISOString(), id = time.replace(/\D/g, '') + Math.random().toString(36).slice(2, 6);
        // keep a copy so nothing is lost if email delivery fails (visible in the Cloudflare KV dashboard)
        await env.COMMENTS.put('m:' + id, JSON.stringify({ id, time, dept: b.dept, name, email, subject, message }), { expirationTtl: 30 * DAY });
        if (!env.RESEND_API_KEY) return json({ error: 'Messages cannot be sent right now. Please email ' + dept.to + ' directly.' }, 503, h);
        const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const html = '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#0b1626"><p style="margin:0 0 4px"><b>' + esc(dept.name) + '</b> · StateWatch Victoria website</p><p style="margin:0 0 16px;color:#586680">From ' + esc(name) + ' &lt;' + esc(email) + '&gt; · ' + esc(time) + '</p><div style="white-space:pre-wrap;border-left:3px solid #ff6a1f;padding:4px 0 4px 14px">' + esc(message) + '</div><p style="margin:18px 0 0;color:#586680;font-size:13px">Reply to this email to answer ' + esc(name) + ' directly.</p></div>';
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: env.MAIL_FROM || 'StateWatch Website <website@statewatchvictoria.com>', to: [dept.to], reply_to: email, subject: '[' + dept.name + '] ' + subject, html, text: 'From ' + name + ' <' + email + '>\n\n' + message }),
        });
        if (!r.ok) return json({ error: 'Your message could not be delivered. Please email ' + dept.to + ' directly.' }, 502, h);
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
