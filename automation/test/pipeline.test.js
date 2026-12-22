import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDB, feed } from './helpers.js';
import { normalize } from '../src/normalize.js';
import { diff, postWorthy } from '../src/diff.js';
import { draftText, polish } from '../src/draft.js';
import { runIngest } from '../src/ingest.js';
import { publish } from '../src/facebook.js';
import worker from '../src/index.js';

const EW = { id: 'a1', name: 'Rocklands grassfire', category1: 'Fire', status: 'Going', location: 'Glendinning Campsite', text: 'Emergency Warning', sourceOrg: 'CFA', url: 'https://www.emergency.vic.gov.au/x' };
const mk = (f) => async () => ({ ok: true, status: 200, json: async () => f });

test('normalize reads level, ids and rejects junk', () => {
  const [i] = normalize(feed(EW));
  assert.equal(i.level, 'Emergency Warning'); assert.equal(i.id, 'a1'); assert.equal(i.lat, -37);
  assert.throws(() => normalize({ nope: 1 }));
  assert.equal(normalize(feed({ name: 'no id' })).length, 0);
  assert.equal(normalize(feed({ ...EW, name: '<b>x</b>' }))[0].name, 'x');
});
test('diff finds new, upgrade, resolve, drop', () => {
  const a = normalize(feed(EW))[0], prev = new Map([[a.id, { ...a, level: 'Advice' }]]);
  assert.equal(diff(prev, [a])[0].type, 'level_up');
  assert.equal(diff(new Map([[a.id, a]]), [{ ...a, status: 'Under control' }])[0].type, 'resolved');
  assert.equal(diff(new Map(), [a])[0].type, 'new');
  assert.equal(diff(new Map([[a.id, a]]), [])[0].type, 'dropped');
  assert.equal(postWorthy({ type: 'new', incident: { level: 'Community Information' } }), false);
});
test('draft text has attribution, safety line and only feed facts', () => {
  const t = draftText({ type: 'new', incident: normalize(feed(EW))[0] }, Date.UTC(2026, 11, 19, 5));
  assert.match(t, /Emergency Warning: Rocklands grassfire/); assert.match(t, /call 000/); assert.match(t, /CC BY 3.0 AU/); assert.match(t, /Checked/);
});
test('polish keeps the template when facts go missing', async () => {
  const env = { ANTHROPIC_API_KEY: 'k' }, base = 'Emergency Warning at Glendinning';
  const bad = async () => ({ ok: true, json: async () => ({ content: [{ text: 'Something vague' }] }) });
  const good = async () => ({ ok: true, json: async () => ({ content: [{ text: 'Emergency Warning: Glendinning, stay safe' }] }) });
  assert.equal(await polish(env, base, ['Glendinning'], bad), base);
  assert.match(await polish(env, base, ['Glendinning'], good), /stay safe/);
  assert.equal(await polish({}, base, ['x']), base);
});
test('ingest: paused by default, then drafts once and dedupes', async () => {
  const db = makeDB();
  assert.equal((await runIngest({ DB: db }, 1, mk(feed(EW)))).skipped, 'paused');
  const env = { DB: db, INCIDENTS_ENABLED: 'true' };
  assert.equal((await runIngest(env, 2, mk(feed(EW)))).drafted, 1);
  assert.equal((await runIngest(env, 3, mk(feed(EW)))).drafted, 0);
  assert.equal((await db.prepare('SELECT COUNT(*) n FROM history').first()).n, 1);
  assert.equal((await runIngest(env, 4, mk(feed({ ...EW, status: 'Under control' })))).drafted, 1);
});
test('ingest: empty feed during many open incidents is ignored', async () => {
  const db = makeDB(), env = { DB: db, INCIDENTS_ENABLED: 'true' };
  await runIngest(env, 1, mk(feed(...[1, 2, 3, 4].map((n) => ({ ...EW, id: 'i' + n })))));
  assert.equal((await runIngest(env, 2, mk(feed()))).error, 'empty feed ignored');
  assert.equal((await db.prepare('SELECT COUNT(*) n FROM incidents WHERE active=1').first()).n, 4);
});
test('facebook: dry run never calls the network, live posts via Graph', async () => {
  const boom = async () => { throw new Error('network used'); };
  assert.equal((await publish({}, 'x', '', boom)).dry, true);
  let seen; const ok = async (u, o) => { seen = [u, o.body.get('message')]; return { ok: true, status: 200, json: async () => ({ id: '123_456' }) }; };
  const r = await publish({ DRY_RUN: 'false', FB_PAGE_ID: '9', FB_PAGE_TOKEN: 't' }, 'hello', '', ok);
  assert.equal(r.id, '123_456'); assert.match(seen[0], /graph\.facebook\.com\/v21\.0\/9\/feed/);
  await assert.rejects(publish({ DRY_RUN: 'false' }, 'x', '', ok));
});
test('api: auth, approve-then-publish, kill switch, no double publish', async () => {
  const db = makeDB(), env = { DB: db, ADMIN_KEY: 'secret', INCIDENTS_ENABLED: 'true' };
  await runIngest(env, 5, mk(feed(EW)));
  const call = (p, o = {}, k = 'secret') => worker.fetch(new Request('https://x' + p, { ...o, headers: { authorization: 'Bearer ' + k, 'content-type': 'application/json' } }), env);
  assert.equal((await call('/api/status', {}, 'wrong')).status, 401);
  assert.equal((await worker.fetch(new Request('https://x/api/status'), { ...env, ADMIN_KEY: '' })).status, 401);
  const { drafts } = await (await call('/api/drafts')).json(); const id = drafts[0].id;
  assert.equal(drafts[0].urgent, 1);
  assert.equal((await call(`/api/drafts/${id}/publish`, { method: 'POST', body: '{}' })).status, 409);
  assert.equal((await call(`/api/drafts/${id}/approve`, { method: 'POST', body: '{"by":"Cody"}' })).status, 200);
  await call('/api/kill', { method: 'POST', body: '{"on":false}' });
  assert.equal((await call(`/api/drafts/${id}/publish`, { method: 'POST', body: '{}' })).status, 423);
  await call('/api/kill', { method: 'POST', body: '{"on":true}' });
  const pub = await (await call(`/api/drafts/${id}/publish`, { method: 'POST', body: '{}' })).json();
  assert.equal(pub.dryRun, true);
  assert.equal((await call(`/api/drafts/${id}/publish`, { method: 'POST', body: '{}' })).status, 409);
  const pubInc = await (await worker.fetch(new Request('https://x/public/incidents'), env)).json();
  assert.equal(pubInc.incidents.length, 1); assert.match(pubInc.attribution, /CC BY/);
  assert.equal((await worker.fetch(new Request('https://x/admin'), env)).status, 200);
});
