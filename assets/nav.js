/* StateWatch navigation: marks the current tab, shows live dots, runs the mobile menu. */
(function () {
  'use strict';
  var bar = document.getElementById('swnav'); if (!bar) return;
  var links = Array.prototype.slice.call(bar.querySelectorAll('nav a'));
  function current() {
    var f = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '') || 'index';
    if (f === 'index') return 'home';
    if (f === 'newsroom' || f === 'story') return 'news';
    if (f === 'live') return 'live';
    if (f === 'firewatch' || f === 'cyber') return 'alerts';
    return f;
  }
  function mark() { var k = current(); links.forEach(function (a) { if (a.dataset.k === k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  mark(); window.addEventListener('hashchange', mark); window.addEventListener('swtab', mark);

  /* icons and labels */
  var ICON = {
    home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.8V20h13V9.8M10 20v-5.5h4V20"/>',
    news: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5"/>',
    live: '<circle cx="12" cy="12" r="2.2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
    alerts: '<path d="M12 3.5 21 19.5H3z"/><path d="M12 10v4.2M12 16.9v.1"/>',
    about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.1"/>',
    contact: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4 7.5 8 6 8-6"/>'
  };
  var SHORT = { home: 'Home', news: 'News', live: 'Live', alerts: 'Alerts', about: 'About', contact: 'Contact' };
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
    Promise.all([NR.live('general'), NR.live('cyber')]).then(function (r) {
      var g = stOf(r[0]), c = stOf(r[1]);
      chip('general', g); chip('cyber', c);
      var st = g === 'live' || c === 'live' ? 'live' : (g || c);
      dot('live', st);
      var a = bar.querySelector('nav a[data-k="live"]'); if (a) a.setAttribute('href', !g && c ? 'live.html?ch=cyber' : 'live.html');
    });
  }
  poll(); setInterval(poll, 20000); document.addEventListener('visibilitychange', poll);
})();
