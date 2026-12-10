(function () {
  'use strict';
  var NR = window.NR, SW = window.SW, esc = NR.esc;
  var $ = function (s) { return document.querySelector(s); };
  var C = { inc: [], live: null, stories: [], status: 'all', sector: '', open: {}, sig: '' };
  NR.mountBar($('#nr-bar'));
  var upd = function (i) { return +new Date(i.updated || i.date || 0); };

  function stats() {
    var a = 0, c = 0, r = 0, last = 0;
    C.inc.forEach(function (i) { var s = NR.incStatus(i); if (s === 'active') a++; else if (s === 'contained') c++; else r++; last = Math.max(last, upd(i)); });
    $('#cstats').innerHTML = '<div><b>' + a + '</b><span>Active</span></div><div><b>' + c + '</b><span>Contained</span></div><div><b>' + r + '</b><span>Resolved</span></div><div><b>' + (last ? esc(NR.ago(new Date(last).toISOString())) : '—') + '</b><span>Last update</span></div>';
  }
  function liveBox() {
    var d = C.live, ev = d && d.event, root = $('#cy-live-root');
    if (ev && (ev.status === 'live' || ev.status === 'paused')) {
      var paused = ev.status === 'paused', ps = (d.posts || []).slice().sort(function (a, b) { return new Date(b.time) - new Date(a.time); });
      var ups = ps.slice(0, 3).map(function (p) { return '<li><time>' + esc(NR.time(p.time)) + '</time><span>' + esc(p.headline || NR.plain(p.body, 110)) + '</span></li>'; }).join('');
      root.innerHTML = '<div class="lhero cy"><div class="tx"><span class="lv' + (paused ? ' paused' : '') + '"><i></i>' + (paused ? 'Paused' : 'Live') + '</span><h2><a href="live.html?ch=cyber">' + esc(ev.title) + '</a></h2>' +
        (paused && ev.resume ? '<p class="sum"><b>' + esc(ev.resume) + '</b></p>' : (ev.summary ? '<p class="sum">' + esc(NR.plain(ev.summary, 240)) + '</p>' : '')) +
        (ups ? '<ul class="ups" aria-label="Latest updates">' + ups + '</ul>' : '') + '<div class="meta">' + ps.length + ' update' + (ps.length === 1 ? '' : 's') + (ps[0] ? ' · last ' + esc(NR.ago(ps[0].time)) : '') + '</div>' +
        '<a class="btn primary go" href="live.html?ch=cyber">' + (paused ? 'Read the coverage so far →' : 'Follow live coverage →') + '</a></div><div class="ph none"><img src="assets/logo.png" alt=""></div></div>';
    } else {
      var past = ((d && d.archive) || []).slice().reverse().slice(0, 4).map(function (a) { return '<a href="live.html?id=' + encodeURIComponent(a.id) + '">' + esc(a.title) + '</a>'; }).join('');
      root.innerHTML = '<div class="quiet"><div><b>No live cyber coverage right now</b><span>When a major incident is developing, our Live News team covers it here and updates automatically.</span></div>' + (past ? '<div class="past">' + past + '</div>' : '') + '</div>';
    }
  }
  function incHtml(i) {
    var st = NR.incStatus(i), links = (i.links || []).filter(function (l) { return NR.safeUrl(l.url); });
    return '<article class="inc" id="i-' + esc(i.id) + '"><header><span class="inc-st ' + st + '">' + NR.INC[st].label + '</span><span class="inc-sec">' + esc(i.sector || 'Cyber incident') + '</span></header>' +
      '<h3>' + esc(i.name) + '</h3><p class="inc-meta">' + (i.date ? 'Reported ' + esc(NR.date(i.date)) + ' · ' : '') + 'Updated ' + esc(NR.ago(i.updated || i.date)) + '</p>' +
      '<div class="rt inc-sum">' + NR.md(i.summary) + '</div>' + (i.affected ? '<p class="inc-aff"><b>Who is affected</b>' + esc(i.affected) + '</p>' : '') +
      (i.advice || links.length ? '<details' + (C.open[i.id] ? ' open' : '') + ' data-id="' + esc(i.id) + '"><summary>What to do and sources</summary>' + (i.advice ? '<div class="rt">' + NR.md(i.advice) + '</div>' : '') +
        (links.length ? '<ul class="srcs">' + links.map(function (l) { return '<li><a href="' + esc(l.url) + '" target="_blank" rel="noopener nofollow">' + esc(l.label || l.url) + '</a></li>'; }).join('') + '</ul>' : '') + '</details>' : '') + '</article>';
  }
  function incidents() {
    var sectors = []; C.inc.forEach(function (i) { if (i.sector && sectors.indexOf(i.sector) < 0) sectors.push(i.sector); }); sectors.sort();
    var sel = $('#inc-sector'); sel.innerHTML = '<option value="">All sectors</option>' + sectors.map(function (s) { return '<option' + (s === C.sector ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('');
    var cnt = { all: C.inc.length, active: 0, contained: 0, resolved: 0 }; C.inc.forEach(function (i) { cnt[NR.incStatus(i)]++; });
    $('#inc-filter').innerHTML = ['all', 'active', 'contained', 'resolved'].map(function (k) { return '<button class="pillbtn" data-st="' + k + '" aria-pressed="' + (C.status === k) + '">' + (k === 'all' ? 'All' : NR.INC[k].label) + ' <span class="n">' + cnt[k] + '</span></button>'; }).join('');
    var rank = { active: 0, contained: 1, resolved: 2 };
    var list = C.inc.filter(function (i) { return (C.status === 'all' || NR.incStatus(i) === C.status) && (!C.sector || i.sector === C.sector); })
      .sort(function (a, b) { return rank[NR.incStatus(a)] - rank[NR.incStatus(b)] || upd(b) - upd(a); });
    $('#inc-root').innerHTML = list.length ? list.map(incHtml).join('') : '<div class="empty"><b>' + (C.inc.length ? 'No incidents match that filter' : 'No incidents listed yet') + '</b>' + (C.inc.length ? '' : 'Verified incidents will appear here as our Media Team confirms them.') + '</div>';
  }
  function reports() {
    var list = C.stories.filter(function (s) { return s.section === 'Cyber Security' || (s.tags || []).some(function (t) { return /cyber|breach|ransom|hack/i.test(t); }); }).slice(0, 6);
    $('#cy-reports').hidden = !list.length;
    $('#rep-root').innerHTML = list.map(function (s) {
      var img = NR.safeUrl(s.image) ? '<img src="' + esc(s.image) + '" alt="" loading="lazy">' : '';
      return '<a class="scard" href="story.html?id=' + encodeURIComponent(s.id) + '">' + img + '<div class="t"><span class="kick">' + esc(s.section || 'News') + '</span><b>' + esc(s.title) + '</b>' + (s.standfirst ? '<p>' + esc(NR.plain(s.standfirst, 130)) + '</p>' : '') + '<small>' + esc(NR.ago(s.published)) + '</small></div></a>';
    }).join('');
  }
  function paint(force) {
    var sig = JSON.stringify([C.inc, C.live, C.stories.length && C.stories[0].updated]);
    if (!force && sig === C.sig) return; C.sig = sig;
    stats(); liveBox(); incidents(); reports();
    if (location.hash && /^#i-/.test(location.hash)) { var el = document.getElementById(location.hash.slice(1)); if (el && !el.dataset.seen) { el.dataset.seen = '1'; var dt = el.querySelector('details'); if (dt) { dt.open = true; C.open[dt.dataset.id] = true; } setTimeout(function () { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); }, 100); } }
  }
  function load() {
    Promise.all([NR.cyber(), NR.live('cyber'), NR.stories()]).then(function (r) { C.inc = r[0].incidents || []; C.live = r[1]; C.stories = r[2] || []; paint(); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-st]'); if (b) { C.status = b.dataset.st; paint(true); }
  });
  document.addEventListener('toggle', function (e) { var d = e.target; if (d.tagName === 'DETAILS' && d.dataset.id) C.open[d.dataset.id] = d.open; }, true);
  $('#inc-sector').addEventListener('change', function () { C.sector = this.value; paint(true); });
  load(); setInterval(load, NR.POLL * 2);
  ['visibilitychange', 'focus', 'online'].forEach(function (n) { window.addEventListener(n, function () { if (!document.hidden) load(); }); });
  var links = Array.prototype.slice.call(document.querySelectorAll('.secnav a'));
  window.addEventListener('scroll', function () { var cur = null; links.forEach(function (a) { var t = document.querySelector(a.getAttribute('href')); if (t && !t.hidden && t.getBoundingClientRect().top < 120) cur = a; }); links.forEach(function (a) { a.classList.toggle('on', a === cur); }); }, { passive: true });
})();
