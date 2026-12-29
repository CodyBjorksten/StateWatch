/* StateWatch navigation: dock, full-screen menu, search palette, live dot. */
(function () {
  'use strict';
  var bar = document.getElementById('swnav'); if (!bar) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var menuBtn = $('#dk-menu'), menu = $('#pmenu'), root = document.documentElement;

  /* ---- current page ---- */
  function slug() { var f = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '') || 'index'; return f; }
  var f = slug(), page = (window.SW_PAGE && SW_PAGE.slug) || f;
  var dockKey = ({ index: 'home', map: 'map', 'fire-danger': 'danger', 'warning-levels': 'danger', prepare: 'prepare', live: 'live', story: 'news', newsroom: 'news', about: 'about', team: 'about' })[page] || '';
  Array.prototype.forEach.call(bar.querySelectorAll('.dk-links a'), function (a) { if (a.dataset.k === dockKey && dockKey) a.setAttribute('aria-current', 'page'); });
  Array.prototype.forEach.call(document.querySelectorAll('.pm-s a'), function (a) { if (a.dataset.k === page) a.setAttribute('aria-current', 'page'); });

  /* ---- menu ---- */
  function setMenu(open) {
    if (!menu) return; if (open) menu.hidden = false;
    menu.classList.toggle('open', open); document.body.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); menu.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (open) { var first = $('.pm-s a', menu); setTimeout(function () { first && first.focus({ preventScroll: true }); }, 350); } else menuBtn.focus({ preventScroll: true });
  }
  if (menuBtn && menu) {
    menu.setAttribute('aria-hidden', 'true');
    menuBtn.addEventListener('click', function () { var o = !menu.classList.contains('open'); if (o && window.SWT) SWT.event('menu_open'); setMenu(o); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) { menu.classList.remove('open'); document.body.classList.remove('menu-open'); } if (e.target === menu || e.target.classList.contains('pm-in')) setMenu(false); });
  }

  /* ---- search palette ---- */
  var pal, q, list, sel = 0, rows = [], stories = null;
  function build() {
    pal = document.createElement('dialog'); pal.className = 'pal'; pal.setAttribute('aria-label', 'Search StateWatch');
    pal.innerHTML = '<input class="pal-q" type="search" placeholder="Search stories, sections and pages" aria-label="Search" autocomplete="off"><ul class="pal-l" role="listbox"></ul><p class="pal-h">↑ ↓ to move · Enter to open · Esc to close</p>';
    document.body.appendChild(pal); q = $('.pal-q', pal); list = $('.pal-l', pal);
    q.addEventListener('input', draw);
    q.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { sel = Math.min(rows.length - 1, sel + 1); mark(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); mark(); e.preventDefault(); }
      else if (e.key === 'Enter' && rows[sel]) { location.href = rows[sel].href; }
    });
    list.addEventListener('click', function (e) { var li = e.target.closest('li[data-i]'); if (li) location.href = rows[+li.dataset.i].href; });
    pal.addEventListener('click', function (e) { if (e.target === pal) pal.close(); });
  }
  function pages() {
    var nav = (window.SW && SW.nav) || [];
    return [{ t: 'Home', k: 'Page', href: './' }, { t: 'Live map', k: 'Page', href: 'map.html' }, { t: 'Fire danger', k: 'Page', href: 'fire-danger/' }, { t: 'Warning levels', k: 'Page', href: 'warning-levels/' }, { t: 'Prepare for fire', k: 'Page', href: 'prepare/' }, { t: 'News', k: 'Page', href: 'newsroom.html' }, { t: 'About and standards', k: 'Page', href: 'about.html' }, { t: 'Our team', k: 'Page', href: 'team.html' }, { t: 'Send information', k: 'Page', href: 'contact.html?to=media' }, { t: 'Contact', k: 'Page', href: 'contact.html' }]
      .concat(nav.map(function (n) { return { t: n.label, k: 'Page', href: n.href || './' + n.slug }; }));
  }
  function draw() {
    var s = q.value.trim().toLowerCase(), all = pages();
    (stories || []).forEach(function (x) { all.push({ t: x.title, k: SW.secLabel(x.section), href: 'story.html?id=' + encodeURIComponent(x.id) }); });
    rows = (s ? all.filter(function (r) { return r.t.toLowerCase().indexOf(s) >= 0 || r.k.toLowerCase().indexOf(s) >= 0; }) : all.slice(0, 9)).slice(0, 12); sel = 0;
    list.innerHTML = rows.length ? rows.map(function (r, i) { return '<li role="option" data-i="' + i + '"><span>' + NR.esc(r.t) + '</span><small>' + NR.esc(r.k) + '</small></li>'; }).join('') : '<li class="none">No matches</li>';
    mark();
  }
  function mark() { Array.prototype.forEach.call(list.children, function (li, i) { li.setAttribute('aria-selected', i === sel ? 'true' : 'false'); if (i === sel && li.scrollIntoView) li.scrollIntoView({ block: 'nearest' }); }); }
  function openPal() {
    if (window.SWT) SWT.event('search'); if (!pal) build(); setMenu(false); if (!pal.open) { pal.showModal(); } q.value = ''; draw(); q.focus();
    if (!stories && window.NR && NR.stories) NR.stories().then(function (s) { stories = s || []; draw(); });
  }
  var fb = $('#dk-find'); if (fb) fb.addEventListener('click', openPal);
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPal(); }
    else if (e.key === 'Escape' && menu && menu.classList.contains('open')) setMenu(false);
    else if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') && !(document.activeElement || {}).isContentEditable) { e.preventDefault(); openPal(); }
  });

  /* ---- dock shrinks once you scroll ---- */
  var tick = false; function sc() { tick = false; bar.classList.toggle('compact', window.scrollY > 40); }
  window.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(sc); } }, { passive: true }); sc();

  /* ---- live dot ---- */
  if (!window.NR || !NR.live) return;
  function stOf(d) { var e = d && d.event; return e && e.status !== 'ended' ? e.status : ''; }
  function poll() {
    if (document.hidden) return;
    Promise.all([NR.live('general'), NR.live('cyber')]).then(function (r) {
      var g = stOf(r[0]), c = stOf(r[1]), st = g === 'live' || c === 'live' ? 'live' : (g || c);
      var a = bar.querySelector('.dk-links a[data-k="live"]'); if (!a) return;
      var d = a.querySelector('.dot');
      if (!st) { if (d) d.remove(); } else { if (!d) { d = document.createElement('i'); a.insertBefore(d, a.firstChild); } d.className = 'dot' + (st === 'paused' ? ' paused' : ''); d.title = st === 'paused' ? 'Live coverage paused' : 'Live coverage now'; }
      a.setAttribute('href', !g && c ? 'live.html?ch=cyber' : 'live.html');
    });
  }
  poll(); setInterval(poll, 20000); document.addEventListener('visibilitychange', poll);
})();
