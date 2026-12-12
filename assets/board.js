/* StateWatch front page ("Pulse"): clock, signals, lead story, filterable story index with hover preview, skyline parallax. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); }, esc = NR.esc, SW = window.SW;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var S = { all: [], sec: 'all', shown: 12 };
  function url(s) { return 'story.html?id=' + encodeURIComponent(s.id); }

  /* Melbourne clock */
  var tz = SW.tz || 'Australia/Melbourne', clk = $('#px-clock'), dt = $('#px-date');
  function tickClock() {
    var d = new Date();
    try { clk.textContent = d.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: tz }); dt.textContent = d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }); } catch (e) { }
  }
  tickClock(); setInterval(tickClock, 1000);

  /* signals */
  function signals(g, c, cy) {
    var ev = g && g.event && g.event.status !== 'ended' ? g.event : null, href = 'live.html';
    if (!ev && c && c.event && c.event.status !== 'ended') { ev = c.event; href = 'live.html?ch=cyber'; }
    var chip = $('#px-live'); chip.href = href; chip.classList.toggle('on', !!ev && ev.status === 'live');
    chip.querySelector('b').textContent = ev ? (ev.status === 'live' ? 'On air' : 'Paused') : 'Off air';
    var open = (cy.incidents || []).filter(function (i) { return NR.incStatus(i) !== 'resolved'; }).length;
    $('#px-cy b').textContent = open + ' open';
  }

  /* lead */
  function lead(s) {
    var a = $('#px-lead'); if (!s) { a.hidden = true; return; }
    a.hidden = false; a.href = url(s);
    var im = $('#pl-img'), has = !!NR.safeUrl(s.image); if (has) im.src = s.image; im.parentNode.hidden = !has; a.classList.toggle('noimg', !has);
    $('#pl-k').textContent = SW.secLabel(s.section) + (s.featured ? ' · Top story' : '');
    $('#pl-h').textContent = s.title; $('#pl-d').textContent = s.standfirst ? NR.plain(s.standfirst, 220) : ''; $('#pl-m').textContent = NR.ago(s.published);
  }

  /* index */
  function chips(list) {
    var secs = []; list.forEach(function (s) { if (s.section && secs.indexOf(s.section) < 0) secs.push(s.section); });
    $('#px-f').innerHTML = ['all'].concat(secs).map(function (n) { return '<button type="button" data-s="' + esc(n) + '" aria-pressed="' + (S.sec === n) + '">' + (n === 'all' ? 'All' : esc(SW.secLabel(n))) + '</button>'; }).join('');
  }
  function index() {
    var list = S.all.filter(function (s) { return S.sec === 'all' || s.section === S.sec; });
    var box = $('#px-list'), empty = box.querySelector('.pi-empty');
    if (!S.all.length) { $('#px-more').hidden = true; $('#px-f').innerHTML = ''; return; }
    var shown = list.slice(0, S.shown);
    box.innerHTML = shown.map(function (s, i) {
      return '<li><a class="px-row" href="' + url(s) + '" data-img="' + (NR.safeUrl(s.image) ? esc(s.image) : '') + '"><span class="n">' + String(i + 1).padStart(2, '0') + '</span><span class="s">' + esc(SW.secLabel(s.section)) + '</span><h3>' + esc(s.title) + '</h3><time>' + esc(NR.ago(s.published)) + '</time><span class="ar" aria-hidden="true">→</span></a></li>';
    }).join('') || '<li class="pi-empty">No reports in this section yet.</li>';
    $('#px-more').hidden = list.length <= S.shown;
    reveal(box);
  }
  function reveal(scope) {
    if (reduce || !('IntersectionObserver' in window)) return;
    var els = scope.querySelectorAll('.px-row'); var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: .1 });
    Array.prototype.forEach.call(els, function (el, i) { el.style.setProperty('--d', (i % 6) * 55 + 'ms'); el.classList.add('rvx'); io.observe(el); });
  }
  $('#px-f').addEventListener('click', function (e) { var b = e.target.closest('[data-s]'); if (!b) return; S.sec = b.dataset.s; S.shown = 12; chips(S.all); index(); });
  $('#px-more').addEventListener('click', function () { S.shown += 12; index(); });

  /* hover preview that follows the cursor */
  var pv = $('#px-pv'), pvi = pv.querySelector('img'), fine = window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches;
  if (fine) {
    var x = 0, y = 0, tx = 0, ty = 0, raf = 0;
    function loop() { x += (tx - x) * .18; y += (ty - y) * .18; pv.style.left = x + 'px'; pv.style.top = y + 'px'; raf = pv.classList.contains('on') || Math.abs(tx - x) > .5 ? requestAnimationFrame(loop) : 0; }
    $('#px-list').addEventListener('pointermove', function (e) { tx = e.clientX + 40; ty = e.clientY; if (!raf) raf = requestAnimationFrame(loop); });
    $('#px-list').addEventListener('pointerover', function (e) { var r = e.target.closest('.px-row'); if (r && r.dataset.img) { if (pvi.getAttribute('src') !== r.dataset.img) pvi.src = r.dataset.img; if (!pv.classList.contains('on')) { x = tx = e.clientX + 40; y = ty = e.clientY; } pv.classList.add('on'); } else pv.classList.remove('on'); });
    $('#px-list').addEventListener('pointerleave', function () { pv.classList.remove('on'); });
  }

  /* skyline parallax */
  var sky = $('.px-sky');
  if (sky && !reduce) {
    var l = [sky.querySelector('.l1'), sky.querySelector('.l2'), sky.querySelector('.l3')], w = sky.querySelector('.lw'), t2 = false, mx = 0;
    function par() { t2 = false; var y = Math.min(window.scrollY, 700); l[0].style.transform = 'translate(' + (mx * 6) + 'px,' + (-y * .04) + 'px)'; l[1].style.transform = 'translate(' + (mx * 14) + 'px,' + (-y * .09) + 'px)'; l[2].style.transform = 'translate(' + (mx * 26) + 'px,' + (-y * .15) + 'px)'; w.style.transform = l[2].style.transform; }
    window.addEventListener('scroll', function () { if (!t2) { t2 = true; requestAnimationFrame(par); } }, { passive: true });
    window.addEventListener('pointermove', function (e) { mx = (e.clientX / window.innerWidth - .5) * 2; if (!t2) { t2 = true; requestAnimationFrame(par); } }, { passive: true });
  }

  /* data */
  var first = true;
  function go() {
    if (document.hidden) return;
    Promise.all([NR.live('general'), NR.live('cyber'), NR.stories(), NR.cyber()]).then(function (r) {
      signals(r[0], r[1], r[3]);
      var all = (r[2] || []).slice().sort(function (a, b) { return new Date(b.published || 0) - new Date(a.published || 0); });
      var key = all.map(function (s) { return s.id + s.title + (s.published || ''); }).join('|'); if (!first && key === S.key) return;
      S.key = key; first = false;
      var ld = all.filter(function (s) { return s.featured; })[0] || all[0];
      S.all = all.filter(function (s) { return s !== ld; }); if (!S.all.length && ld) S.all = [];
      lead(ld); chips(S.all); index();
    });
  }
  go(); setInterval(go, 30000); document.addEventListener('visibilitychange', go);
})();
