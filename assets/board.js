/* StateWatch front page ("Signal"): ticker, lead, live tile, cyber tile, top stories, sections. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); }, esc = window.NR.esc, SW = window.SW, first = true;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function url(s) { return 'story.html?id=' + encodeURIComponent(s.id); }
  function t(v) { return v ? NR.ago(v) : ''; }
  function card(s) { return '<a class="sg-card" href="' + url(s) + '">' + (NR.safeUrl(s.image) ? '<div class="sg-ci"><img src="' + esc(s.image) + '" alt="" loading="lazy"></div>' : '') + '<div class="sg-cb"><b>' + esc(s.title) + '</b>' + (s.standfirst ? '<p>' + esc(NR.plain(s.standfirst, 110)) + '</p>' : '') + '<small>' + esc(t(s.published)) + '</small></div></a>'; }
  function words(el, text) { el.innerHTML = String(text).split(/\s+/).map(function (w, i) { return '<span class="w" style="--i:' + i + '">' + esc(w) + '</span>'; }).join(' '); }
  function countUp(el, to) { var from = +el.textContent || 0; if (reduce || from === to) { el.textContent = to; return; } var t0 = performance.now(); (function f(n) { var p = Math.min(1, (n - t0) / 900); el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0); }
  function ticker(stories, inc) {
    var items = stories.slice(0, 8).map(function (s) { return '<a href="' + url(s) + '"><b>' + esc(s.section || 'News') + '</b>' + esc(s.title) + '</a>'; })
      .concat(inc.filter(function (i) { return NR.incStatus(i) !== 'resolved'; }).slice(0, 6).map(function (i) { return '<a href="cyber.html#i-' + esc(i.id) + '"><b>Cyber</b>' + esc(i.name) + ' · ' + NR.INC[NR.incStatus(i)].label + '</a>'; }));
    if (!items.length) return;
    var h = items.join(''); var tt = $('#sg-tt'); tt.innerHTML = h + h; tt.style.setProperty('--dur', Math.max(40, items.length * 7) + 's');
  }
  function render(stories, g, c, cy) {
    var all = stories.slice().sort(function (a, b) { return new Date(b.published || 0) - new Date(a.published || 0); });
    var lead = all.filter(function (s) { return s.featured; })[0] || all[0];
    if (lead) {
      $('#sg-lead').setAttribute('href', url(lead)); $('#sg-kick').textContent = lead.section || 'News';
      $('#sg-dek').textContent = lead.standfirst ? NR.plain(lead.standfirst, 220) : ''; $('#sg-time').textContent = t(lead.published);
      if (first || $('#sg-title').dataset.k !== lead.id) { words($('#sg-title'), lead.title); $('#sg-title').dataset.k = lead.id; }
      if (NR.safeUrl(lead.image)) $('#sg-img').src = lead.image;
    }
    var rest = all.filter(function (s) { return s !== lead; }), top = rest.slice(0, 4);
    $('#sg-topw').hidden = !top.length;
    $('#sg-ol').innerHTML = top.map(function (s) { return '<li><a href="' + url(s) + '"><b>' + esc(s.title) + '</b><small>' + esc(s.section || 'News') + ' · ' + esc(t(s.published)) + '</small></a></li>'; }).join('');
    /* live tile */
    var ev = (g && g.event && g.event.status !== 'ended') ? g.event : null, ch = '';
    if (!ev && c && c.event && c.event.status !== 'ended') { ev = c.event; ch = '?ch=cyber'; }
    var tile = $('#sg-live'); tile.className = 'sg-live sg-spot' + (ev ? (ev.status === 'live' ? ' on' : ' paused') : ''); tile.setAttribute('href', 'live.html' + ch);
    $('#sg-lst').textContent = ev ? (ev.status === 'live' ? 'On air' : 'Paused') : 'Off air';
    if (ev) { $('#sg-lt').textContent = ev.title; $('#sg-ld').textContent = ev.summary ? NR.plain(ev.summary, 140) : 'Follow every update as it happens.'; }
    else { $('#sg-lt').textContent = 'Live coverage'; $('#sg-ld').textContent = 'When something major is developing, our Live News team covers it here as it happens.'; }
    /* cyber tile */
    var inc = (cy.incidents || []).slice().sort(function (a, b) { return new Date(b.updated || b.date || 0) - new Date(a.updated || a.date || 0); });
    var open = inc.filter(function (i) { return NR.incStatus(i) !== 'resolved'; });
    countUp($('#sg-cn'), open.length);
    $('#sg-cl').innerHTML = inc.slice(0, 3).map(function (i) { var s = NR.incStatus(i); return '<li class="' + s + '"><span>' + esc(i.name) + '</span><small>' + NR.INC[s].label + '</small></li>'; }).join('');
    ticker(all, inc);
    /* sections */
    var used = {}; top.concat(lead ? [lead] : []).forEach(function (s) { used[s.id] = 1; });
    var html = '';
    (SW.sections || []).forEach(function (name) {
      var l = all.filter(function (s) { return s.section === name && !used[s.id]; }).slice(0, 4); if (!l.length) return;
      html += '<section aria-label="' + esc(name) + '"><h2 class="sg-h"><span>' + esc(name) + '</span><a href="newsroom.html?section=' + encodeURIComponent(name) + '">More ' + esc(name) + ' →</a></h2><div class="sg-cards">' + l.map(card).join('') + '</div></section>';
    });
    $('#sg-secs').innerHTML = html; first = false;
  }
  function go() {
    if (document.hidden) return;
    Promise.all([NR.live('general'), NR.live('cyber'), NR.stories(), NR.cyber()]).then(function (r) { render(r[2], r[0], r[1], r[3]); });
  }
  /* cursor spotlight */
  document.addEventListener('pointermove', function (e) { var el = e.target.closest && e.target.closest('.sg-spot'); if (!el) return; var b = el.getBoundingClientRect(); el.style.setProperty('--mx', (e.clientX - b.left) + 'px'); el.style.setProperty('--my', (e.clientY - b.top) + 'px'); }, { passive: true });
  go(); setInterval(go, 30000); document.addEventListener('visibilitychange', go);
})();
