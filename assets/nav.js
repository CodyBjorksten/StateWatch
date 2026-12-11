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

  /* icons and labels */
  var ICON = {
    home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.8V20h13V9.8M10 20v-5.5h4V20"/>',
    newsroom: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5"/>',
    cyber: '<path d="M12 3 4.5 6v5.5c0 4.4 3 7.6 7.5 9.5 4.5-1.9 7.5-5.1 7.5-9.5V6z"/><path d="m9.5 12 2 2 3.5-4"/>',
    fire: '<path d="M12 3c1 3.2 4.5 5.2 4.5 9.2A4.5 4.5 0 0 1 12 17a4.5 4.5 0 0 1-4.5-4.8c0-1.8.8-3 2-4.2.2 1.4.9 2.2 1.7 2.6C11 7.8 11.3 5.2 12 3z"/><path d="M9 21h6"/>',
    roads: '<path d="M8 3 4 21M16 3l4 18M12 4v3M12 10.5v3M12 17v3"/>',
    contact: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4 7.5 8 6 8-6"/>'
  };
  var SHORT = { home: 'Home', newsroom: 'News', cyber: 'Cyber', fire: 'Fire', roads: 'Roads', contact: 'Contact' };
  links.forEach(function (a) {
    var k = a.dataset.k, t = a.textContent;
    a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[k] || '') + '</svg><span class="l">' + t + '</span><span class="s">' + (SHORT[k] || t) + '</span>';
  });
  if (!bar.querySelector('.railfoot')) { var rf = document.createElement('div'); rf.className = 'railfoot'; rf.innerHTML = '<b>In an emergency call 000</b>VicEmergency Hotline <a href="tel:1800226226">1800 226 226</a>'; bar.querySelector('.inner').appendChild(rf); }

  /* live dots on Newsroom and Cyber, and live chips on the homepage portals */
  if (!window.NR || !NR.live) return;
  function dot(key, st) {
    var a = bar.querySelector('nav a[data-k="' + key + '"]'); if (!a) return;
    var d = a.querySelector('.dot'); if (!st) { if (d) d.remove(); return; }
    if (!d) { d = document.createElement('i'); d.className = 'dot'; a.appendChild(d); }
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
