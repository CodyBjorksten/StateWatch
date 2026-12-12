(function () {
  'use strict';
  var NR = window.NR, SW = window.SW, esc = NR.esc;
  var $ = function (s) { return document.querySelector(s); };
  var PG = window.SW_PAGE && SW_PAGE.name ? SW_PAGE : null;
  var S = { stories: [], section: PG ? PG.name : 'all', shown: 9, live: null };
  var params = new URLSearchParams(location.search);
  if (params.get('live')) { location.replace('live.html?id=' + encodeURIComponent(params.get('live'))); return; }
  var legacy = params.get('section'); if (legacy && !PG) { var nv = SW.secBy(legacy); if (nv) { location.replace('/' + nv.slug); return; } }
  NR.mountBar($('#nr-bar'));
  if (window.SW_PAGE && !PG) { $('.mast h1').textContent = 'Just In'; $('.mast .row > div:last-child p').textContent = 'The latest reports and live coverage from the StateWatch Media Team.'; }
  if (PG) {
    var lb = SW.secLabel(PG.name); $('.mast h1').textContent = lb; $('.mast .eyebrow').textContent = 'StateWatch Victoria · Section';
    $('.mast .row > div:last-child p').textContent = 'Independent reporting in ' + lb + ' from the StateWatch Media Team.';
    $('#live').hidden = true; $('#secnav').hidden = true; $('#latest-h').textContent = 'Latest in ' + lb; $('#corrections').hidden = true; $('#tips').style.paddingBottom = '64px';
  }
  $('#today').textContent = NR.date(new Date().toISOString());

  /* ---------------- live module ---------------- */
  function liveHtml(d, ch) {
    var ev = d && d.event, archive = (d && d.archive) || [], href = ch === 'cyber' ? 'live.html?ch=cyber' : 'live.html';
    if (ev && (ev.status === 'live' || ev.status === 'paused')) {
      var paused = ev.status === 'paused';
      var ps = (d.posts || []).slice().sort(function (a, b) { return new Date(b.time) - new Date(a.time); });
      var pic = ps.filter(function (p) { return NR.safeUrl(p.image); })[0];
      var ups = ps.slice(0, 3).map(function (p) { return '<li><time>' + esc(NR.time(p.time)) + '</time><span>' + esc(p.headline || NR.plain(p.body, 110)) + '</span></li>'; }).join('');
      return '<div class="lhero' + (ch === 'cyber' ? ' cy' : '') + '"><div class="tx"><span class="lv' + (paused ? ' paused' : '') + '"><i></i>' + (ch === 'cyber' ? 'Cyber ' : '') + (paused ? 'Paused' : 'Live') + '</span><h2><a href="' + href + '">' + esc(ev.title) + '</a></h2>' +
        (paused && ev.resume ? '<p class="sum"><b>' + esc(ev.resume) + '</b></p>' : (ev.summary ? '<p class="sum">' + esc(NR.plain(ev.summary, 220)) + '</p>' : '')) +
        (ups ? '<ul class="ups" aria-label="Latest updates">' + ups + '</ul>' : '') +
        '<div class="meta">' + ps.length + ' update' + (ps.length === 1 ? '' : 's') + (ps[0] ? ' · last ' + esc(NR.ago(ps[0].time)) : '') + '</div>' +
        '<a class="btn primary go" href="' + href + '">' + (paused ? 'Read the coverage so far →' : 'Follow live coverage →') + '</a></div>' +
        '<div class="ph' + (pic ? '' : ' none') + '"' + (pic ? ' style="background-image:url(\'' + esc(pic.image) + '\')" role="img" aria-label="' + esc(pic.headline || 'Latest photo') + '"' : '') + '>' + (pic ? '' : '<img src="assets/logo.png" alt="">') + '</div></div>';
    }
    var past = archive.slice().reverse().slice(0, 4).map(function (a) { return '<a href="live.html?id=' + encodeURIComponent(a.id) + '">' + esc(a.title) + '</a>'; }).join('');
    if (ev) past = '<a href="' + href + '">' + esc(ev.title) + ' (ended)</a>' + past;
    return '<div class="quiet"><div><b>No live coverage right now</b><span>When our Live News team covers a developing story, it appears here and updates automatically.</span></div>' + (past ? '<div class="past" aria-label="Past live coverage">' + past + '</div>' : '') + '</div>';
  }
  function paintLive(d) {
    var g = d.g, c = d.c, isOn = function (x) { return x && x.event && (x.event.status === 'live' || x.event.status === 'paused'); };
    S.live = d;
    $('#live-root').innerHTML = (isOn(g) ? liveHtml(g, 'general') : '') + (isOn(c) ? '<div style="height:18px"></div>' + liveHtml(c, 'cyber') : '') + (!isOn(g) && !isOn(c) ? liveHtml(g, 'general') : '');
    var on = isOn(g) || isOn(c), a = $('#secnav-in a[href="#live"]');
    if (a) { a.className = on ? 'livelink' : ''; a.innerHTML = (on ? '<i></i>' : '') + 'Live coverage'; }
  }
  function pollLive() { Promise.all([NR.live('general'), NR.live('cyber')]).then(function (r) { var d = { g: r[0] || { event: null, posts: [], archive: [] }, c: r[1] || { event: null, posts: [], archive: [] } }; if (JSON.stringify(d) !== JSON.stringify(S.live)) paintLive(d); }); }

  /* ---------------- stories ---------------- */
  function sCard(s, big) {
    var img = NR.safeUrl(s.image) ? '<img src="' + esc(s.image) + '" alt="" loading="lazy">' : '';
    return '<a class="scard' + (big ? ' big' : '') + '" href="story.html?id=' + encodeURIComponent(s.id) + '">' + img + '<div class="t"><span class="kick">' + esc(SW.secLabel(s.section)) + '</span><b>' + esc(s.title) + '</b>' +
      (s.standfirst ? '<p>' + esc(NR.plain(s.standfirst, big ? 200 : 130)) + '</p>' : '') + '<small>' + esc(NR.ago(s.published)) + (s.author ? ' · ' + esc(s.author) : '') + '</small></div></a>';
  }
  function renderStories() {
    var top = $('#top'), all = S.stories;
    if (!all.length) {
      top.hidden = true; $('#corrections').hidden = true; $('#more-btn').hidden = true; $('#filters').innerHTML = '';
      $('#latest-root').innerHTML = '<div class="empty"><b>No reports published yet</b>Stories from the StateWatch Media Team will appear here.</div>'; return;
    }
    var ordered = all.filter(function (s) { return s.featured; }).concat(all.filter(function (s) { return !s.featured; }));
    var feat = ordered.slice(0, 3), more = ordered.slice(3, 7);
    top.hidden = !!PG; $('#corrections').hidden = !!PG;
    $('#top-root').innerHTML = sCard(feat[0], true) + (feat.length > 1 ? '<div class="stack">' + feat.slice(1).map(function (s) { return sCard(s); }).join('') + '</div>' : '');
    $('#more-root').innerHTML = more.map(function (s) { return '<li><a href="story.html?id=' + encodeURIComponent(s.id) + '">' + esc(s.title) + '</a><small>' + esc(SW.secLabel(s.section)) + ' · ' + esc(NR.ago(s.published)) + '</small></li>'; }).join('');
    var secs = []; all.forEach(function (s) { if (s.section && secs.indexOf(s.section) < 0) secs.push(s.section); });
    $('#filters').innerHTML = ['all'].concat(secs).map(function (s) { return '<a class="pillbtn" href="' + (s === 'all' ? '/latest' : SW.secUrl(s)) + '" aria-pressed="' + (S.section === s) + '">' + (s === 'all' ? 'All' : esc(SW.secLabel(s))) + '</a>'; }).join('');
    var list = all.filter(function (s) { return S.section === 'all' || s.section === S.section; });
    $('#latest-root').innerHTML = list.length ? '<div class="grid3">' + list.slice(0, S.shown).map(function (s) { return sCard(s); }).join('') + '</div>' : '<div class="empty">No reports in ' + esc(PG ? SW.secLabel(PG.name) : 'this section') + ' yet.</div>';
    $('#more-btn').hidden = list.length <= S.shown;
    var corr = []; all.forEach(function (s) { (s.corrections || []).forEach(function (c) { corr.push({ s: s, c: c }); }); });
    corr.sort(function (a, b) { return new Date(b.c.time) - new Date(a.c.time); });
    $('#corr-root').innerHTML = corr.slice(0, 10).map(function (x) { return '<div><small>' + esc(NR.date(x.c.time)) + ' · <a href="story.html?id=' + encodeURIComponent(x.s.id) + '">' + esc(x.s.title) + '</a></small>' + esc(x.c.text) + '</div>'; }).join('');
    $('#corr-sub').textContent = corr.length ? 'When we change something that was published, we say so here and on the story.' : 'No corrections have been published. When we change something that was published, we will say so here and on the story.';
  }
  $('#more-btn').addEventListener('click', function () { S.shown += 9; renderStories(); });

  /* section nav highlight */
  var links = Array.prototype.slice.call(document.querySelectorAll('#secnav-in a'));
  function spy() {
    var cur = null; links.forEach(function (a) { var t = document.querySelector(a.getAttribute('href')); if (t && !t.hidden && t.getBoundingClientRect().top < 120) cur = a; });
    links.forEach(function (a) { a.classList.toggle('on', a === cur); });
  }
  window.addEventListener('scroll', spy, { passive: true });

  /* boot */
  pollLive(); setInterval(pollLive, NR.POLL * 2); ['visibilitychange', 'focus', 'online'].forEach(function (n) { window.addEventListener(n, function () { if (!document.hidden) pollLive(); }); });
  NR.stories().then(function (s) { S.stories = s; renderStories(); });
})();
