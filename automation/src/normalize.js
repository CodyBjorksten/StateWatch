// Turns a VicEmergency-style feed (GeoJSON FeatureCollection or { results: [] }) into plain incident records.
const LEVELS = [
  ['Emergency Warning', /emergency warning/i],
  ['Watch and Act', /watch and act/i],
  ['Advice', /\badvice\b/i],
  ['Community Information', /community information|information/i],
];
const clean = (v, max = 400) => String(v == null ? '' : v).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function levelOf(...texts) {
  const t = texts.join(' ');
  for (const [name, re] of LEVELS) if (re.test(t)) return name;
  return '';
}

function centroid(g) {
  if (!g) return [null, null];
  const flat = [];
  const walk = (c) => { if (typeof c[0] === 'number') flat.push(c); else c.forEach(walk); };
  try { walk(g.coordinates || []); } catch (e) { return [null, null]; }
  if (!flat.length) return [null, null];
  const lng = flat.reduce((a, c) => a + c[0], 0) / flat.length, lat = flat.reduce((a, c) => a + c[1], 0) / flat.length;
  return [Math.round(lat * 1e4) / 1e4, Math.round(lng * 1e4) / 1e4];
}

export function normalize(feed) {
  const rows = Array.isArray(feed && feed.features) ? feed.features.map((f) => ({ p: f.properties || {}, g: f.geometry }))
    : Array.isArray(feed && feed.results) ? feed.results.map((p) => ({ p, g: p.geometry || null })) : null;
  if (!rows) throw new Error('Unrecognised feed shape');
  const out = [];
  for (const { p, g } of rows) {
    const id = clean(p.id || p.sourceId || p.eventId || p.incidentNo, 80);
    if (!id) continue;
    const category = clean(p.category1 || p.category || p.eventType || '', 60);
    const level = levelOf(p.warningLevel, p.action, p.category2, p.text, p.webCategory, p.sourceTitle);
    const [lat, lng] = centroid(g || (p.lat != null ? { coordinates: [Number(p.lng), Number(p.lat)] } : null));
    out.push({
      id, name: clean(p.name || p.sourceTitle || p.title || category || 'Incident', 160), category, level,
      status: clean(p.status || p.eventStatus || '', 60), location: clean(p.location || p.locationName || '', 200),
      size: clean(p.size || p.sizeFmt || '', 60), org: clean(p.sourceOrg || p.agency || '', 80),
      updated: clean(p.updated || p.lastUpdated || p.created || '', 40), lat, lng,
      url: /^https:\/\//.test(p.url || '') ? p.url : '',
    });
  }
  return out;
}
