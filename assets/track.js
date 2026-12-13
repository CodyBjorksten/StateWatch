/* StateWatch visitor counter: cookie-free and privacy-friendly. Sends one page view, how long the page was read and how far
   it was scrolled, plus a few events. No names, no IP addresses and no tracking across sites. Honours "Do Not Track".
   Staff browsing while signed in to the Desk are never counted. */
(function () {
  'use strict';
  var SW = window.SW || {}, api = SW.commentsApi; if (!api || /\.\.\.|yourname/.test(api)) return;
  try { if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || localStorage.getItem('sw_notrack') === '1') { window.SWT = { event: function () { } }; return; } } catch (e) { }
  function norm() {
    var p = location.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, ''); if (p === '' || p === '/index') p = '/';
    if (/\/story$/.test(p)) { var id = new URLSearchParams(location.search).get('id'); if (id) p += '?id=' + encodeURIComponent(id).slice(0, 80); }
    if (/\/live$/.test(p) && new URLSearchParams(location.search).get('ch') === 'cyber') p += '?ch=cyber';
    return p.slice(0, 120);
  }
  var path = norm(), sentView = false, sentEnd = false, shown = 0, last = Date.now(), maxDepth = 0, returning = 0;
  try { returning = localStorage.getItem('sw_seen') ? 1 : 0; localStorage.setItem('sw_seen', '1'); } catch (e) { }
  function send(o) { try { var body = JSON.stringify(o); if (navigator.sendBeacon) navigator.sendBeacon(api + '/hit', new Blob([body], { type: 'text/plain' })); else fetch(api + '/hit', { method: 'POST', body: body, keepalive: true, mode: 'no-cors' }); } catch (e) { } }
  function view() { if (sentView) return; sentView = true; send({ t: 'view', p: path, ti: document.title.replace(/\s*\|\s*StateWatch Victoria\s*$/, ''), rf: document.referrer || '', l: navigator.language || '', r: returning }); }
  function depth() { var d = document.documentElement, h = Math.max(1, d.scrollHeight - window.innerHeight); maxDepth = Math.max(maxDepth, Math.min(100, Math.round(window.scrollY / h * 100))); }
  function tick() { if (document.visibilityState === 'visible') { shown += Date.now() - last; } last = Date.now(); }
  function end() { if (sentEnd) return; tick(); if (!sentView) { if (shown < 1000) return; view(); } sentEnd = true; depth(); send({ t: 'end', p: path, s: Math.round(shown / 1000), d: maxDepth }); }
  window.addEventListener('scroll', depth, { passive: true });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') end(); else { last = Date.now(); if (sentEnd) { sentEnd = false; shown = 0; } } });
  window.addEventListener('pagehide', end);
  setTimeout(view, 1800);   // wait for story titles to load; also counts if the reader stays at least ~2 seconds
  window.SWT = { event: function (name) { send({ t: 'event', e: String(name).toLowerCase().replace(/[^a-z_]/g, '_').slice(0, 24) }); } };
})();
