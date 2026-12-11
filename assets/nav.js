/* StateWatch navigation: current section, date, live dot. */
(function () {
  'use strict';
  var bar = document.getElementById('swnav'); if (!bar) return;
  var links = Array.prototype.slice.call(bar.querySelectorAll('nav a'));
  var tz = (window.SW && SW.tz) || 'Australia/Melbourne';
  try { var d = new Date(), t = document.getElementById('swdate'); if (t) { t.textContent = d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz }); t.setAttribute('datetime', d.toISOString().slice(0, 10)); } } catch (e) { }
  function current() {
    var f = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '') || 'index';
    if (f === 'index') return 'home';
    if (f === 'newsroom') return new URLSearchParams(location.search).get('section') || 'latest';
    if (f === 'story') return 'latest';
    if (f === 'live') return 'live';
    return '';
  }
  var k = current();
  links.forEach(function (a) { if (k && a.dataset.k === k) a.setAttribute('aria-current', 'page'); });
  var cur = bar.querySelector('nav a[aria-current]'); if (cur && cur.scrollIntoView) { var box = cur.parentNode; if (box.scrollWidth > box.clientWidth) box.scrollLeft = Math.max(0, cur.offsetLeft - 24); }

  if (!window.NR || !NR.live) return;
  function stOf(d) { var e = d && d.event; return e && e.status !== 'ended' ? e.status : ''; }
  function poll() {
    if (document.hidden) return;
    Promise.all([NR.live('general'), NR.live('cyber')]).then(function (r) {
      var g = stOf(r[0]), c = stOf(r[1]), st = g === 'live' || c === 'live' ? 'live' : (g || c);
      var a = bar.querySelector('nav a[data-k="live"]'); if (!a) return;
      var d = a.querySelector('.dot');
      if (!st) { if (d) d.remove(); } else { if (!d) { d = document.createElement('i'); a.insertBefore(d, a.firstChild); } d.className = 'dot' + (st === 'paused' ? ' paused' : ''); d.title = st === 'paused' ? 'Live coverage paused' : 'Live coverage now'; }
      a.setAttribute('href', !g && c ? 'live.html?ch=cyber' : 'live.html');
    });
  }
  poll(); setInterval(poll, 20000); document.addEventListener('visibilitychange', poll);
})();
