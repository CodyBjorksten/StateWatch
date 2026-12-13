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


/* ------------------------------------------------------------------------------------------
   Analytics (privacy-friendly, no cookies). One small record per Melbourne day in KV: "st:YYYY-MM-DD".
   Visitors are counted from a one-way hash of IP + browser + the day, which is never stored with anything
   else and changes every day, so nobody can be followed from one day to the next.
   Readable only through /stats, which needs the executive username and password (secrets, set in Cloudflare).
   ------------------------------------------------------------------------------------------ */
const TZ = 'Australia/Melbourne';
const BOT = /bot|crawl|spider|slurp|preview|monitor|lighthouse|headless|curl|wget|python|axios|httpclient|facebookexternalhit|embedly|pingdom|uptime|scrapy/i;
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
function melb(d) {
  const p = {}; new Intl.DateTimeFormat('en-AU', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(d).forEach(x => { p[x.type] = x.value; });
  return { day: p.year + '-' + p.month + '-' + p.day, hour: +p.hour };
}
function uaInfo(ua) {
  const mobile = /Mobi|iPhone|Android.*Mobile/i.test(ua), tablet = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua);
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  const os = /Windows/.test(ua) ? 'Windows' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  return { dev: tablet ? 'Tablet' : mobile ? 'Mobile' : 'Desktop', br, os };
}
const bump = (o, k, n) => { if (k) o[k] = (o[k] || 0) + (n || 1); };
const blankDay = (d) => ({ d, views: 0, newv: 0, ret: 0, t: 0, n: 0, sd: 0, uniq: [], pages: {}, titles: {}, refs: {}, ctry: {}, region: {}, city: {}, dev: {}, br: {}, os: {}, lang: {}, hrs: new Array(24).fill(0), ev: {}, recent: [] });

async function recordHit(req, env) {
  const origin = req.headers.get('Origin') || '', allow = (env.ALLOW_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
  if (allow.length && !allow.includes(origin)) return;
  const ua = req.headers.get('User-Agent') || ''; if (!ua || BOT.test(ua)) return;
  let b; try { b = JSON.parse(await req.text()); } catch (e) { return; }
  const type = b.t === 'end' ? 'end' : b.t === 'event' ? 'event' : 'view';
  let pth = clean(b.p, 120); if (!/^\/[\w\-./?=&%~]*$/.test(pth)) pth = '';
  if (type !== 'event' && !pth) return;
  const now = new Date(), m = melb(now), key = 'st:' + m.day;
  let doc; try { doc = JSON.parse(await env.COMMENTS.get(key) || 'null'); } catch (e) { doc = null; } doc = doc || blankDay(m.day);
  const cf = req.cf || {};
  if (type === 'view') {
    const ip = req.headers.get('CF-Connecting-IP') || 'x', vid = (await sha256(m.day + '|' + ip + '|' + ua + '|' + (env.STATS_SALT || ''))).slice(0, 10);
    doc.views++; if (doc.uniq.indexOf(vid) < 0 && doc.uniq.length < 20000) { doc.uniq.push(vid); b.r === 1 ? doc.ret++ : doc.newv++; }
    const pg = doc.pages[pth] = doc.pages[pth] || { v: 0, t: 0, n: 0, sd: 0 }; pg.v++;
    const title = clean(b.ti, 120); if (title && Object.keys(doc.titles).length < 400) doc.titles[pth] = title;
    let ref = ''; try { const u = new URL(clean(b.rf, 300)); if (u.hostname && u.hostname.replace(/^www\./, '') !== 'statewatchvictoria.com') ref = u.hostname.replace(/^www\./, ''); } catch (e) { }
    bump(doc.refs, ref || 'Direct / none'); bump(doc.ctry, cf.country || '??'); bump(doc.region, cf.region); bump(doc.city, cf.city);
    const u = uaInfo(ua); bump(doc.dev, u.dev); bump(doc.br, u.br); bump(doc.os, u.os); bump(doc.lang, clean(b.l, 12).toLowerCase().split('-')[0] || '');
    doc.hrs[m.hour]++;
    doc.recent.push({ t: now.toISOString(), p: pth, c: cf.country || '' }); if (doc.recent.length > 40) doc.recent.shift();
  } else if (type === 'end') {
    const s = Math.max(0, Math.min(1800, +b.s || 0)), dp = Math.max(0, Math.min(100, +b.d || 0));
    if (s < 1) return; const pg = doc.pages[pth] = doc.pages[pth] || { v: 0, t: 0, n: 0, sd: 0 };
    pg.t += s; pg.n++; pg.sd += dp; doc.t += s; doc.n++; doc.sd += dp;
  } else {
    const e = clean(b.e, 24); if (!/^[a-z_]{2,24}$/.test(e)) return; bump(doc.ev, e);
  }
  await env.COMMENTS.put(key, JSON.stringify(doc), { expirationTtl: 400 * DAY });
}

/* sign-in for the analytics dashboard: executive username + password (secrets), 8-hour signed token */
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(env, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode('sw-analytics|' + (env.ANALYTICS_PASSWORD || '') + '|' + (env.STAFF_KEY || '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}
function same(a, b) { a = String(a); b = String(b); let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; }
async function statsAuthed(req, env) {
  if (!env.ANALYTICS_PASSWORD) return false;
  const tok = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''), [exp, sig] = tok.split('.');
  if (!exp || !sig || !(+exp > Date.now())) return false;
  return same(sig, await hmac(env, 'v1|' + exp));
}
async function statsLogin(req, env, h) {
  if (!env.ANALYTICS_PASSWORD) return json({ error: 'Analytics is not set up yet. Add the ANALYTICS_PASSWORD secret in Cloudflare.' }, 503, h);
  const ip = req.headers.get('CF-Connecting-IP') || 'x', fk = 'fl:' + (await sha256('fl|' + ip)).slice(0, 16);
  const fails = +(await env.COMMENTS.get(fk) || 0); if (fails >= 5) return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429, h);
  let b; try { b = await req.json(); } catch (e) { return json({ error: 'bad request' }, 400, h); }
  const user = (env.ANALYTICS_USER || 'cb@statewatchvictoria.com').toLowerCase();
  const okUser = same(await sha256(String(b.user || '').trim().toLowerCase()), await sha256(user)), okPass = same(await sha256(String(b.password || '')), await sha256(env.ANALYTICS_PASSWORD));
  if (!(okUser && okPass)) { await new Promise(r => setTimeout(r, 600)); await env.COMMENTS.put(fk, String(fails + 1), { expirationTtl: 900 }); return json({ error: 'Incorrect email or password.' }, 401, h); }
  if (fails) await env.COMMENTS.delete(fk);
  const exp = Date.now() + 8 * 3600 * 1000; return json({ token: exp + '.' + await hmac(env, 'v1|' + exp), expires: exp }, 200, h);
}
async function statsData(url, env, h) {
  const days = Math.max(1, Math.min(180, +url.searchParams.get('days') || 14)), out = [], base = Date.now();
  const keys = []; for (let i = 0; i < days; i++) keys.push('st:' + melb(new Date(base - i * 86400000)).day);
  const vals = await Promise.all(keys.map(k => env.COMMENTS.get(k)));
  vals.forEach((v, i) => { let d; try { d = v ? JSON.parse(v) : null; } catch (e) { d = null; } d = d || blankDay(keys[i].slice(3)); d.visitors = d.uniq.length; delete d.uniq; if (i > 0) delete d.recent; out.push(d); });
  let comments = 0, cursor; do { const r = await env.COMMENTS.list({ prefix: 'c:', cursor }); comments += r.keys.length; cursor = r.list_complete ? null : r.cursor; } while (cursor && comments < 5000);
  return json({ generated: new Date().toISOString(), tz: TZ, comments, days: out.reverse() }, 200, h);
}

/* ------------------------------------------------------------------------------------------
   Reader surveys. Responses are stored privately in KV ("s:<id>") for a year and are only readable by staff
   (STAFF_KEY) in the Desk. Contact details are saved only when the person ticks the box to be contacted.
   ------------------------------------------------------------------------------------------ */
const SURVEY = {
  level: ['full', 'some', 'many', 'bare'], limits: ['yes', 'no', 'unsure'], bought: ['yes', 'partly', 'no'], panic: ['yes', 'no', 'unsure'],
  items: ['produce', 'meat', 'dairy', 'bread', 'paper', 'pantry', 'frozen', 'health', 'baby', 'pet', 'cleaning', 'other'],
  others: ['coles', 'aldi', 'iga', 'online', 'other', 'none'],
};
const pick = (v, list) => (list.includes(v) ? v : '');
const pickMany = (v, list) => (Array.isArray(v) ? [...new Set(v.map(String).filter(x => list.includes(x)))] : []);
async function saveSurvey(req, env, h) {
  const origin = req.headers.get('Origin') || '', allow = (env.ALLOW_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
  if (allow.length && !allow.includes(origin)) return json({ error: 'forbidden' }, 403, h);
  let b; try { b = await req.json(); } catch (e) { return json({ error: 'bad request' }, 400, h); }
  if (b.website) return json({ ok: true }, 200, h);                                   // honeypot: pretend success
  const store = clean(b.store, 120), level = pick(b.level, SURVEY.level);
  if (!store || !level) return json({ error: 'Please tell us the store and what the shelves looked like.' }, 400, h);
  const ip = req.headers.get('CF-Connecting-IP') || 'x', rk = 'sv:' + (await sha256('sv|' + ip)).slice(0, 16);
  if (await env.COMMENTS.get(rk)) return json({ error: 'Please wait a minute before sending another response.' }, 429, h);
  await env.COMMENTS.put(rk, '1', { expirationTtl: 60 });
  const wantContact = b.contactOk === true, time = new Date().toISOString(), id = time.replace(/\D/g, '') + Math.random().toString(36).slice(2, 6);
  const rec = {
    id, time, status: 'new', survey: 'shelves', store, when: clean(b.when, 10), tod: clean(b.tod, 20), level,
    items: pickMany(b.items, SURVEY.items), itemsOther: clean(b.itemsOther, 100), limits: pick(b.limits, SURVEY.limits), staffSaid: clean(b.staffSaid, 400),
    bought: pick(b.bought, SURVEY.bought), panic: pick(b.panic, SURVEY.panic), others: pickMany(b.others, SURVEY.others), comments: clean(b.comments, 1500), quote: b.quote === true,
    contactOk: wantContact, name: wantContact ? clean(b.name, 80) : '', email: wantContact ? clean(b.email, 120) : '', phone: wantContact ? clean(b.phone, 30) : '', best: wantContact ? clean(b.best, 80) : '', note: '',
  };
  if (wantContact && !rec.email && !rec.phone) return json({ error: 'To be contacted, add an email address or a phone number.' }, 400, h);
  await env.COMMENTS.put('s:' + id, JSON.stringify(rec), { expirationTtl: 365 * DAY });
  return json({ ok: true }, 200, h);
}
async function listSurvey(env, h) {
  const out = []; let cursor;
  do { const r = await env.COMMENTS.list({ prefix: 's:', cursor }); const vals = await Promise.all(r.keys.map(k => env.COMMENTS.get(k.name))); vals.forEach(v => { try { if (v) out.push(JSON.parse(v)); } catch (e) { } }); cursor = r.list_complete ? null : r.cursor; } while (cursor && out.length < 2000);
  out.sort((a, b) => (b.time < a.time ? -1 : 1)); return json({ responses: out }, 200, h);
}

export default {
  async fetch(req, env) {
    const h = cors(env, req), url = new URL(req.url), path = url.pathname.replace(/\/+$/, '') || '/';
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    try {
      if (path === '/hit' && req.method === 'POST') { try { await recordHit(req, env); } catch (e) { } return new Response(null, { status: 204, headers: h }); }
      if (path === '/stats/login' && req.method === 'POST') return statsLogin(req, env, h);
      if (path === '/stats' && req.method === 'GET') { if (!(await statsAuthed(req, env))) return json({ error: 'unauthorised' }, 401, h); return statsData(url, env, h); }
      if (path === '/survey' && req.method === 'POST') return saveSurvey(req, env, h);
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
      if (path === '/survey/list' && req.method === 'GET') return listSurvey(env, h);
      if ((path === '/survey/update' || path === '/survey/delete') && req.method === 'POST') {
        const b = await req.json(), id = clean(b.id, 60); if (!/^[0-9a-z]+$/.test(id)) return json({ error: 'bad id' }, 400, h);
        const key = 's:' + id, v = await env.COMMENTS.get(key); if (!v) return json({ error: 'not found' }, 404, h);
        if (path === '/survey/delete') { await env.COMMENTS.delete(key); return json({ ok: true }, 200, h); }
        const rec = JSON.parse(v); if (['new', 'contacted', 'interviewed', 'archived'].includes(b.status)) rec.status = b.status; if (typeof b.note === 'string') rec.note = clean(b.note, 500);
        await env.COMMENTS.put(key, JSON.stringify(rec), { expirationTtl: 365 * DAY }); return json({ ok: true }, 200, h);
      }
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
