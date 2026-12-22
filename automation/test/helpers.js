import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
// Minimal D1-compatible wrapper over node:sqlite so the real SQL is exercised.
export function makeDB() {
  const s = new DatabaseSync(':memory:'); s.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    run: async () => { const r = s.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
    all: async () => ({ results: s.prepare(sql).all(...args).map((x) => ({ ...x })) }),
    first: async () => { const x = s.prepare(sql).get(...args); return x ? { ...x } : null; },
  });
  return { prepare: (sql) => stmt(sql) };
}
export const feed = (...props) => ({ type: 'FeatureCollection', features: props.map((p, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [142 + i, -37] }, properties: p })) });
