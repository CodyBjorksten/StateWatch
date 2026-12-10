/* StateWatch navigation: marks the current tab, shows live dots, runs the mobile menu. */
(function () {
  'use strict';
  var bar = document.getElementById('swnav'); if (!bar) return;
  var links = Array.prototype.slice.call(bar.querySelectorAll('nav a'));
  function current() {
    var f = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '') || 'index';
    var ch = /[?&]ch=cyber/.test(location.search);
    if (f === 'index') return 'home';
    if (f === 'newsroom' || f === 'story') return 'newsroom';
    if (f === 'live') return ch ? 'cyber' : 'newsroom';
    if (f === 'firewatch') return location.hash === '#roads' ? 'roads' : 'fire';
    return f;
  }
  function mark() { var k = current(); links.forEach(function (a) { if (a.dataset.k === k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  mark(); window.addEventListener('hashchange', mark); window.addEventListener('swtab', mark);

  var btn = bar.querySelector('.menu');
  function setOpen(o) { bar.classList.toggle('open', o); btn.setAttribute('aria-expanded', String(o)); }
  btn.addEventListener('click', function () { setOpen(!bar.classList.contains('open')); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
  document.addEventListener('click', function (e) { if (!bar.contains(e.target)) setOpen(false); });
  links.forEach(function (a) { a.addEventListener('click', function () { setOpen(false); }); });

  /* live dots on Newsroom and Cyber, and live chips on the homepage portals */
  if (!window.NR || !NR.live) return;
  function dot(key, st) {
    var a = bar.querySelector('nav a[data-k="' + key + '"]'); if (!a) return;
    var d = a.querySelector('.dot'); if (!st) { if (d) d.remove(); return; }
    if (!d) { d = document.createElement('i'); d.className = 'dot'; a.insertBefore(d, a.firstChild); }
    d.className = 'dot' + (st === 'paused' ? ' paused' : ''); d.title = st === 'paused' ? 'Live coverage paused' : 'Live coverage now';
  }
  function chip(ch, st) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-live="' + ch + '"]'), function (c) {
      c.classList.toggle('on', !!st); c.classList.toggle('paused', st === 'paused'); c.innerHTML = st ? '<i></i>' + (st === 'paused' ? 'Paused' : 'Live now') : '';
    });
  }
  function stOf(d) { var e = d && d.event; return e && e.status !== 'ended' ? e.status : ''; }
  function poll() {
    if (document.hidden) return;
    NR.live('general').then(function (d) { var s = stOf(d); dot('newsroom', s); chip('general', s); });
    NR.live('cyber').then(function (d) { var s = stOf(d); dot('cyber', s); chip('cyber', s); });
  }
  poll(); setInterval(poll, 20000); document.addEventListener('visibilitychange', poll);
})();
