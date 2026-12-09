(function () {
  'use strict';
  var NR = window.NR, SW = window.SW, esc = NR.esc;
  var $ = function (s) { return document.querySelector(s); };
  var archId = new URLSearchParams(location.search).get('id');
  var POLL = 20000;
  var L = { data: null, archive: [], stories: [], filter: 'all', sort: 'latest', collapsed: false, seen: null, queued: 0, checked: null, shellFor: null, off: false };
  var main = $('#main');
  NR.mountBar($('#nr-bar'));

  var posts = function () { return (L.data && L.data.posts) || []; };
  var isKey = function (p) { return p.kind === 'key' || p.kind === 'breaking'; };
  var byTime = function (a, b) { return new Date(a.time) - new Date(b.time); };
  function initials(n) { var w = String(n || '').trim().split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase(); }
  function link(id) { return NR.shareUrl('live.html' + (archId ? '?id=' + encodeURIComponent(archId) : '') + '#p-' + id); }
  function pageLink() { return NR.shareUrl('live.html' + (archId ? '?id=' + encodeURIComponent(archId) : '')); }

  /* ---------- pieces ---------- */
  function entry(p, isNew) {
    var cls = (p.kind === 'key' ? ' key' : p.kind === 'breaking' ? ' breaking' : '') + (L.collapsed ? ' collapsed' : '') + (isNew ? ' isnew' : '');
    var badge = p.kind === 'key' ? '<span class="badge">Key event</span>' : p.kind === 'breaking' ? '<span class="badge">Breaking</span>' : '';
    var img = NR.safeUrl(p.image) ? '<figure><img src="' + esc(p.image) + '" alt="' + esc(p.headline || 'Photo from the live coverage') + '" loading="lazy">' + (p.credit ? '<figcaption>' + esc(p.credit) + '</figcaption>' : '') + '</figure>' : '';
    return '<li class="entry' + cls + '" id="p-' + esc(p.id) + '" data-id="' + esc(p.id) + '">' +
      '<div class="tm"><b>' + esc(NR.time(p.time)) + '</b><small>' + esc(NR.ago(p.time)) + '</small></div>' +
      '<div class="card">' + badge + (p.headline ? '<h3>' + esc(p.headline) + '</h3>' : '') + '<div class="body">' + NR.md(p.body) + '</div>' + img +
      '<div class="foot"><span class="who"><span class="av" aria-hidden="true">' + esc(initials(p.author)) + '</span><span><em>' + esc(p.author || 'StateWatch') + '</em>' + (p.role ? ', ' + esc(p.role) : '') + '</span></span>' +
      (p.edited ? '<span>Edited ' + esc(NR.time(p.edited)) + '</span>' : '') +
      '<button type="button" data-copy="' + esc(p.id) + '">Copy link</button><button type="button" data-fold="' + esc(p.id) + '" aria-label="Show or hide this update">Hide</button></div></div></li>';
  }
  function feedHtml(newIds) {
    var p = posts().slice().sort(byTime); if (L.sort === 'latest') p.reverse();
    if (L.filter === 'key') p = p.filter(isKey);
    if (!p.length) return '<li class="empty" style="list-style:none;margin-top:22px">' + (L.filter === 'key' ? 'No key events yet.' : 'No updates yet. The team will post here shortly.') + '</li>';
    var out = '', day = '';
    p.forEach(function (x) { var d = NR.date(x.time); if (d !== day) { day = d; out += '<li class="day" aria-hidden="true">' + esc(d) + '</li>'; } out += entry(x, newIds && newIds[x.id]); });
    return out + (L.data.event.status === 'ended' ? '<li class="endmark" style="list-style:none">Live coverage ended' + (L.data.event.ended ? ' ' + esc(NR.stamp(L.data.event.ended)) : '') + '. Thanks for following along.</li>' : '');
  }
  function statsHtml() {
    var ev = L.data.event, ps = posts(), last = ps.reduce(function (m, p) { return Math.max(m, +new Date(p.edited || p.time)); }, 0);
    var who = []; ps.forEach(function (p) { if (p.author && who.indexOf(p.author) < 0) who.push(p.author); });
    return '<span>Started <b>' + esc(NR.stamp(ev.started)) + '</b></span>' +
      (ev.status === 'live' && last ? '<span>Last update <b>' + esc(NR.ago(new Date(last).toISOString())) + '</b></span>' : '') +
      '<span><b>' + ps.length + '</b> update' + (ps.length === 1 ? '' : 's') + '</span>' + (who.length ? '<span>Reporting: <b>' + esc(who.slice(0, 4).join(', ')) + '</b></span>' : '');
  }
  function sideHtml() {
    var k = posts().filter(isKey).sort(byTime).reverse();
    var keybox = k.length ? '<div class="sidebox keybox"><h4>Key events</h4><ol id="keylist">' + k.slice(0, 12).map(function (p) {
      return '<li><a href="#p-' + esc(p.id) + '" data-jump="' + esc(p.id) + '"><span>' + esc(NR.time(p.time)) + '</span>' + esc(p.headline || NR.plain(p.body, 80)) + '</a></li>';
    }).join('') + '</ol></div>' : '';
    var rel = L.stories.slice(0, 3);
    var relbox = rel.length ? '<div class="sidebox"><h4>Related reports</h4><div class="related">' + rel.map(function (s) { return '<a href="story.html?id=' + encodeURIComponent(s.id) + '"><span>' + esc(s.title) + '</span><small>' + esc(s.section || 'News') + ' · ' + esc(NR.ago(s.published)) + '</small></a>'; }).join('') + '</div></div>' : '';
    var past = (L.archive || []).filter(function (a) { return a.id !== archId; }).slice().reverse().slice(0, 5);
    var pastbox = past.length ? '<div class="sidebox"><h4>Past live coverage</h4><div class="related">' + past.map(function (a) { return '<a href="live.html?id=' + encodeURIComponent(a.id) + '"><span>' + esc(a.title) + '</span><small>' + esc(NR.date(a.started)) + '</small></a>'; }).join('') + '</div></div>' : '';
    return '<aside class="lside" aria-label="Live coverage extras">' + keybox +
      '<div class="sidebox"><h4>Share this coverage</h4><div class="shares"><button type="button" id="sh-copy">Copy link</button><a href="mailto:?subject=' + encodeURIComponent(L.data.event.title) + '&body=' + encodeURIComponent(pageLink()) + '">Email</a>' + (navigator.share ? '<button type="button" id="sh-native">Share…</button>' : '') + '</div></div>' +
      relbox + '<div class="sidebox"><h4>Fire Watch</h4><p>Live fire bans, danger ratings and incidents. <a href="index.html#live">Open Fire Watch</a></p></div>' +
      '<div class="sidebox"><h4>Know something?</h4><p>Send a tip, photo or document to the Media Team. <a href="mailto:' + esc(SW.mediaEmail) + '?subject=' + encodeURIComponent('Tip: ' + L.data.event.title) + '">Email us</a></p></div>' + pastbox + '</aside>';
  }
  function jumpHtml() {
    var k = posts().filter(isKey).sort(byTime).reverse(); if (!k.length) return '';
    return '<nav class="jumpbar" aria-label="Key events">' + k.slice(0, 12).map(function (p) { return '<a href="#p-' + esc(p.id) + '" data-jump="' + esc(p.id) + '"><span>' + esc(NR.time(p.time)) + '</span>' + esc(p.headline || NR.plain(p.body, 50)) + '</a>'; }).join('') + '</nav>';
  }

  /* ---------- shell ---------- */
  function renderEmpty(msg) {
    $('#stickybar').hidden = true; document.title = 'Live coverage | StateWatch Victoria';
    main.innerHTML = '<div class="inner"><div class="empty lempty"><b>' + esc(msg) + '</b>When our Live News team covers a developing story it will appear here, and update automatically.<p style="margin:16px 0 0"><a class="btn primary" href="newsroom.html">Back to the Newsroom</a></p></div></div>';
    L.shellFor = null;
  }
  function renderShell() {
    var ev = L.data && L.data.event; if (!ev) return renderEmpty(archId ? 'That coverage could not be found' : 'No live coverage right now');
    var live = ev.status === 'live';
    L.shellFor = ev.id + '|' + ev.status + '|' + ev.title + '|' + (ev.summary || '');
    $('#sb-tag').className = 'lv' + (live ? '' : ' ended'); $('#sb-tag').innerHTML = '<i></i>' + (live ? 'Live' : 'Ended'); $('#sb-title').textContent = ev.title; $('#stickybar').hidden = false;
    setTitle();
    main.innerHTML = '<section class="lhead"><div class="inner"><a class="crumb" href="newsroom.html">← Newsroom</a><br><span class="lv' + (live ? '' : ' ended') + '"><i></i>' + (live ? 'Live coverage' : 'Coverage ended') + '</span><h1>' + esc(ev.title) + '</h1>' +
      '<div class="lstats" id="lstats">' + statsHtml() + '</div><div class="lactions"><button class="btn ghost" id="top-copy" type="button">Copy link</button></div></div></section>' +
      (ev.summary ? '<div class="lsum inner"><div class="card"><h2>What we know</h2><div class="t">' + NR.md(ev.summary) + '</div></div></div>' : '') +
      '<div class="inner"><div id="jump">' + jumpHtml() + '</div><div class="lmain"><div>' +
      '<div class="ctrl"><div class="grp" role="group" aria-label="Filter updates"><button class="pillbtn" data-f="all" aria-pressed="' + (L.filter === 'all') + '">All updates <span class="n" id="n-all">' + posts().length + '</span></button><button class="pillbtn" data-f="key" aria-pressed="' + (L.filter === 'key') + '">Key events <span class="n" id="n-key">' + posts().filter(isKey).length + '</span></button></div>' +
      '<div class="grp"><label><input type="checkbox" id="collapse"' + (L.collapsed ? ' checked' : '') + '> Collapse all</label><label>Sort <select id="sort"><option value="latest"' + (L.sort === 'latest' ? ' selected' : '') + '>Latest first</option><option value="oldest"' + (L.sort === 'oldest' ? ' selected' : '') + '>Oldest first</option></select></label></div></div>' +
      (live && !archId ? '<p class="autoline" id="autoline"><i></i><span id="autotxt">Updates automatically. No need to refresh.</span></p>' : '') +
      '<ol class="feed" id="feed">' + feedHtml() + '</ol></div><div id="side">' + sideHtml() + '</div></div></div>';
    seen();
  }
  function seen() { L.seen = L.seen || {}; posts().forEach(function (p) { L.seen[p.id] = 1; }); }
  function setTitle() {
    var ev = L.data && L.data.event; if (!ev) return;
    document.title = (L.queued ? '(' + L.queued + ') ' : '') + (ev.status === 'live' ? 'LIVE: ' : '') + ev.title + ' | StateWatch Victoria';
  }
  function refreshParts(newIds) {
    $('#feed').innerHTML = feedHtml(newIds); $('#lstats').innerHTML = statsHtml(); $('#side').innerHTML = sideHtml(); $('#jump').innerHTML = jumpHtml();
    $('#n-all').textContent = posts().length; $('#n-key').textContent = posts().filter(isKey).length;
    document.querySelectorAll('[data-f]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.f === L.filter)); });
  }
  function queuePill() {
    var b = $('#sb-new'); if (!b) return;
    b.hidden = !L.queued; b.textContent = L.queued ? L.queued + ' new update' + (L.queued === 1 ? '' : 's') + ' ↑' : ''; setTitle();
  }

  /* ---------- data updates ---------- */
  function apply(d) {
    if (!d || !d.event) { L.data = d; renderEmpty(archId ? 'That coverage could not be found' : 'No live coverage right now'); return; }
    L.archive = d.archive || L.archive;
    var prev = L.data; L.data = d;
    var sig = d.event.id + '|' + d.event.status + '|' + d.event.title + '|' + (d.event.summary || '');
    if (!prev || !prev.event || sig !== L.shellFor) { L.seen = null; L.queued = 0; renderShell(); queuePill(); handleHash(); return; }
    var fresh = {}, n = 0; d.posts.forEach(function (p) { if (!L.seen[p.id]) { fresh[p.id] = 1; n++; } });
    var sigP = function (x) { return (x.posts || []).map(function (p) { return p.id + '~' + (p.edited || '') + '~' + p.kind; }).join(); };
    var changed = sigP(prev) !== sigP(d);
    var $m = $('#lstats'); if ($m) $m.innerHTML = statsHtml();
    if (!changed) return;
    var nearTop = window.scrollY < 380 && L.sort === 'latest';
    if (n && !nearTop) { L.queued += n; queuePill(); L.pendingData = d; L.data = prev; /* keep what the reader is looking at */ L.hold = d; return; }
    L.hold = null; seen(); refreshParts(fresh);
  }
  function showQueued() {
    if (L.hold) { var d = L.hold; L.hold = null; L.data = d; }
    var fresh = {}; posts().forEach(function (p) { if (!L.seen[p.id]) fresh[p.id] = 1; });
    L.queued = 0; seen(); refreshParts(fresh); queuePill();
    window.scrollTo({ top: Math.max(0, ($('.ctrl') || document.body).getBoundingClientRect().top + window.scrollY - 70), behavior: 'smooth' });
  }
  function poll() {
    if (archId) return;
    NR.live().then(function (d) {
      var al = $('#autoline'), t = $('#autotxt');
      if (d === null) { if (al) { al.classList.add('off'); t.textContent = 'Having trouble checking for updates. Retrying…'; } return; }
      if (al) { al.classList.remove('off'); t.textContent = 'Updates automatically. Last checked ' + NR.time(new Date().toISOString()) + '.'; }
      if (L.hold) { L.hold = d; var c = 0; d.posts.forEach(function (p) { if (!L.seen[p.id]) c++; }); L.queued = c; queuePill(); return; }
      apply(d);
    });
  }

  /* ---------- hash / permalinks ---------- */
  function handleHash() {
    var m = /^#p-(.+)$/.exec(location.hash); if (!m) return;
    var el = document.getElementById('p-' + decodeURIComponent(m[1])); if (!el) return;
    if (L.filter === 'key' && !el.classList.contains('key') && !el.classList.contains('breaking')) { L.filter = 'all'; refreshParts(); el = document.getElementById('p-' + decodeURIComponent(m[1])); }
    el.classList.remove('collapsed'); setTimeout(function () { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 2200); }, 60);
  }
  window.addEventListener('hashchange', handleHash);

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target, x;
    if ((x = t.closest('[data-f]'))) { L.filter = x.dataset.f; refreshParts(); return; }
    if (t.closest('#sb-new')) { showQueued(); return; }
    if (t.closest('#top-copy') || t.closest('#sh-copy')) { NR.copy(pageLink(), t.closest('button')); return; }
    if (t.closest('#sh-native')) { navigator.share({ title: L.data.event.title, url: pageLink() }).catch(function () { }); return; }
    if ((x = t.closest('[data-copy]'))) { NR.copy(link(x.dataset.copy), x); return; }
    if ((x = t.closest('[data-fold]'))) { var en = x.closest('.entry'); en.classList.toggle('collapsed'); x.textContent = en.classList.contains('collapsed') ? 'Show' : 'Hide'; return; }
    if ((x = t.closest('[data-jump]'))) {
      var el = document.getElementById('p-' + x.dataset.jump); if (!el) return; e.preventDefault();
      el.classList.remove('collapsed'); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 2200);
      if (history.replaceState) history.replaceState(null, '', '#p-' + x.dataset.jump);
    }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'collapse') { L.collapsed = e.target.checked; document.querySelectorAll('.entry').forEach(function (p) { p.classList.toggle('collapsed', L.collapsed); var b = p.querySelector('[data-fold]'); if (b) b.textContent = L.collapsed ? 'Show' : 'Hide'; }); }
    if (e.target.id === 'sort') { L.sort = e.target.value; refreshParts(); }
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); });

  /* ---------- boot ---------- */
  NR.stories().then(function (s) { L.stories = s; var sd = $('#side'); if (sd && L.data && L.data.event) sd.innerHTML = sideHtml(); });
  if (archId) {
    NR.archived(archId).then(function (d) { L.data = null; apply(d && d.event ? { event: d.event, posts: d.posts || [], archive: [] } : null); });
  } else {
    NR.live().then(function (d) { apply(d); setInterval(poll, POLL); });
  }
  setInterval(function () { var m = $('#lstats'); if (m && L.data && L.data.event) m.innerHTML = statsHtml(); }, 30000);
})();
