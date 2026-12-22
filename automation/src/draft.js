// Builds post text from facts only. Wording never adds details that are not in the feed.
const WHEN = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Melbourne', hour: 'numeric', minute: '2-digit', hour12: true, day: 'numeric', month: 'long' });
export const when = (ms) => WHEN.format(new Date(ms)).replace(' at ', ', ').replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());

const HEAD = {
  new: (i) => `${i.level || 'Incident'}: ${i.name}`,
  level_up: (i, b) => `Upgraded to ${i.level}: ${i.name}`,
  level_down: (i, b) => `${i.name}: warning lowered to ${i.level || 'no warning level'}`,
  resolved: (i) => `${i.name}: ${i.status || 'resolved'}`,
};
export function draftText(ev, nowMs) {
  const i = ev.incident, head = (HEAD[ev.type] || HEAD.new)(i, ev.before);
  const lines = [head];
  if (i.location) lines.push(`Area: ${i.location}`);
  if (i.status && ev.type !== 'resolved') lines.push(`Status: ${i.status}`);
  if (i.size) lines.push(`Size: ${i.size}`);
  if (i.level === 'Emergency Warning') lines.push('If you are in danger call 000.');
  lines.push(`Checked ${when(nowMs)}. Always follow the official warning on VicEmergency or from your local authority.`);
  lines.push(`Source: ${i.org ? i.org + ' via ' : ''}VicEmergency, State of Victoria (CC BY 3.0 AU).`);
  return lines.join('\n');
}
// Optional plain-English rewrite. Accepted only if every fact string survives; otherwise the template is kept.
export async function polish(env, text, facts, fetchFn = fetch) {
  if (!env.ANTHROPIC_API_KEY) return text;
  try {
    const r = await fetchFn('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: env.AI_MODEL || 'claude-sonnet-5-5', max_tokens: 500, messages: [{ role: 'user', content: 'Rewrite this emergency post in plain, calm Australian English. Keep every fact, the safety line and the source line exactly. Add no new facts. Output only the post.\n\n' + text }] }) });
    if (!r.ok) return text;
    const out = ((await r.json()).content || []).map((c) => c.text || '').join('').trim();
    return out && facts.every((f) => !f || out.includes(f)) ? out : text;
  } catch (e) { return text; }
}
