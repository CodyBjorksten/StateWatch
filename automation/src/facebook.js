// Publishes through the official Meta Graph API. Does nothing real while DRY_RUN is not "false".
export async function publish(env, text, link, fetchFn = fetch) {
  if (env.DRY_RUN !== 'false') return { dry: true, id: 'dry-run' };
  if (!env.FB_PAGE_ID || !env.FB_PAGE_TOKEN) throw new Error('Facebook page id and token are not set');
  const body = new URLSearchParams({ message: text, access_token: env.FB_PAGE_TOKEN });
  if (link) body.set('link', link);
  const r = await fetchFn(`https://graph.facebook.com/${env.GRAPH_VERSION || 'v21.0'}/${encodeURIComponent(env.FB_PAGE_ID)}/feed`, { method: 'POST', body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error((j.error && j.error.message) || 'Facebook error ' + r.status);
  return { dry: false, id: j.id };
}
