(function () {
  'use strict';
  var NR = window.NR, SW = window.SW, esc = NR.esc;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var params = new URLSearchParams(location.search), archivedId = params.get('live');
  var L = { data: null, filter: 'all', sort: 'latest', collapsed: false, seen: {}, pending: 0, viewing: archivedId ? 'archive' : 'current' };
  var STORIES = [], SECTION = 'all';

  NR.mountBar($('#nr-bar'));

  /* ------------------------------ live coverage ------------------------------ */
  function posts() {
    var p = (L.data && L.data.posts || []).slice().sort(function (a, b) { return new Date(a.time) - new Date(b.time); });
    if (L.sort === 'latest') p.reverse();
    return L.filter === 'key' ? p.filter(function (x) { return x.kind === 'key' || x.kind === 'breaking'; }) : p;
  }
  function allPosts() { return (L.data && L.data.posts) || []; }
  function keyPosts() { return allPosts().filter(function (x) { return x.kind === 'key' || x.kind === 'breaking'; }); }

  function postHtml(p) {
    var cls = p.kind === 'key' ? ' key' : p.kind === 'breaking' ? ' breaking' : '';
    var badge = p.kind === 'key' ? '<span class="k">Key event</span>' : p.kind === 'breaking' ? '<span class="k">Breaking</span>' : '';
    var by = [p.author, p.role].filter(Boolean).map(esc).join(' · ');
    var img = NR.safeUrl(p.image) ? '<figure><img src="' + esc(p.image) + '" alt="' + esc(p.headline || 'Photo') + '" loading="lazy">' + (p.credit ? '<figcaption>' + esc(p.credit) + '</figcaption>' : '') + '</figure>' : '';
    return '<li class="post' + cls + (L.collapsed ? ' collapsed' : '') + '" id="p-' + esc(p.id) + '" data-id="' + esc(p.id) + '">' +
      '<div class="when" data-toggle><span>' + esc(NR.time(p.time)) + '</span><span>' + esc(NR.ago(p.time)) + '</span>' + badge + (p.edited ? '<span>Edited</span>' : '') + '</div>' +
      (by ? '<div class="by">' + by + '</div>' : '') +
      (p.headline ? '<h3 data-toggle>' + esc(p.headline) + '</h3>' : '') +
      '<div class="body">' + NR.md(p.body) + '</div>' + img + '</li>';
  }
  function listHtml() {
    var p = posts();
    if (!p.length) return '<li class="empty" style="list-style:none">' + (L.filter === 'key' ? 'No key events yet.' : 'No updates yet. Check back shortly.') + '</li>';
    return p.map(postHtml).join('');
  }
  function sideHtml() {
    var k = keyPosts().slice().sort(function (a, b) { return new Date(b.time) - new Date(a.time); });
    var tl = k.length ? '<div class="sidebox"><h4>Key events</h4><ol>' + k.slice(0, 8).map(function (p) {
      return '<li><a href="#p-' + esc(p.id) + '" data-jump="' + esc(p.id) + '"><span>' + esc(NR.time(p.time)) + '</span>' + esc(p.headline || NR.plain(p.body, 70)) + '</a></li>';
    }).join('') + '</ol></div>' : '';
    return '<aside class="side" aria-label="Live coverage extras">' + tl +
      '<div class="sidebox"><h4>Fire Watch</h4><p>Check live fire bans, ratings and incidents. <a href="index.html#live">Open Fire Watch</a></p></div>' +
      '<div class="sidebox"><h4>Know something?</h4><p>Send a tip, photo or document to the Media Team. <a href="mailto:' + esc(SW.mediaEmail) + '?subject=News%20tip">Email us</a></p></div></aside>';
  }
  function metaHtml(ev) {
    var last = allPosts().reduce(function (m, p) { return Math.max(m, new Date(p.time)); }, 0);
    return '<span>Started ' + esc(NR.stamp(ev.started)) + '</span>' +
      (ev.status === 'ended' && ev.ended ? '<span>Ended ' + esc(NR.stamp(ev.ended)) + '</span>' : (last ? '<span>Last update ' + esc(NR.ago(new Date(last).toISOString())) + '</span>' : '')) +
      '<span>' + allPosts().length + ' updates</span>';
  }
  function archiveHtml(list) {
    if (!list || !list.length) return '';
    return '<h3 style="margin:34px 0 0;font:700 1.15rem var(--font-display);color:var(--ink)">Past live coverage</h3><div class="archive">' + list.slice().reverse().slice(0, 12).map(function (a) {
      return '<a href="newsroom.html?live=' + encodeURIComponent(a.id) + '#live"><span>' + esc(a.title) + '</span><small>' + esc(NR.date(a.started)) + ' · ' + (a.posts || 0) + ' updates</small></a>';
    }).join('') + '</div>';
  }
  function renderLive() {
    var d = L.data, root = $('#live-root'), ev = d && d.event;
    if (!ev) {
      root.innerHTML = '<div class="empty"><b>No live coverage right now</b>When our Live News team starts covering a developing story, it will appear here and update automatically.</div>' + archiveHtml(d && d.archive);
      document.title = 'Newsroom | StateWatch Victoria'; return;
    }
    var live = ev.status === 'live';
    document.title = (live ? '(LIVE) ' : '') + ev.title + ' | StateWatch Victoria';
    var back = L.viewing === 'archive' ? '<p style="margin:0 0 14px"><a href="newsroom.html#live">← Back to Newsroom</a></p>' : '';
    root.innerHTML = back +
      '<div class="livebox"><span class="tag' + (live ? '' : ' ended') + '"><i></i>' + (live ? 'Live' : 'Coverage ended') + '</span><h2>' + esc(ev.title) + '</h2>' +
      (ev.summary ? '<div class="sum">' + NR.md(ev.summary) + '</div>' : '') +
      '<div class="meta" id="livemeta">' + metaHtml(ev) + '<button class="btn ghost sm" id="sharebtn" type="button">Copy link</button></div></div>' +
      '<div class="livegrid"><div><div class="lbar"><div class="grp" role="group" aria-label="Filter updates">' +
      '<button class="pillbtn" data-f="all" aria-pressed="' + (L.filter === 'all') + '">All <span class="n">' + allPosts().length + '</span></button>' +
      '<button class="pillbtn" data-f="key" aria-pressed="' + (L.filter === 'key') + '">Key events <span class="n">' + keyPosts().length + '</span></button></div>' +
      '<div class="grp"><label><input type="checkbox" id="collapse"' + (L.collapsed ? ' checked' : '') + '> Collapse all posts</label>' +
      '<label>Sort <select id="sort"><option value="latest"' + (L.sort === 'latest' ? ' selected' : '') + '>Latest</option><option value="oldest"' + (L.sort === 'oldest' ? ' selected' : '') + '>Oldest</option></select></label></div></div>' +
      '<div class="newpill" id="newpill" hidden><button type="button" id="newbtn"></button></div>' +
      '<ol class="tl" id="tl">' + listHtml() + '</ol></div>' + sideHtml() + '</div>' + (L.viewing === 'archive' ? '' : archiveHtml(d.archive));
    allPosts().forEach(function (p) { L.seen[p.id] = 1; });
  }
  function refreshList() {
    $('#tl').innerHTML = listHtml();
    document.querySelectorAll('[data-f]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.f === L.filter)); });
  }
  function apply(d) {
    var fresh = allPosts() && d && d.posts ? d.posts.filter(function (p) { return !L.seen[p.id]; }) : [];
    var evChanged = JSON.stringify(d && d.event) !== JSON.stringify(L.data && L.data.event);
    var oldIds = (L.data && L.data.posts || []).map(function (p) { return p.id + (p.edited || ''); }).join();
    var newIds = (d && d.posts || []).map(function (p) { return p.id + (p.edited || ''); }).join();
    L.data = d;
    if (!d || !d.event || evChanged) { renderLive(); return; }
    if (oldIds === newIds) { var m = $('#livemeta'); if (m) m.firstChild && (m.innerHTML = metaHtml(d.event) + '<button class="btn ghost sm" id="sharebtn" type="button">Copy link</button>'); return; }
    if (fresh.length && (window.scrollY > 500 || L.sort === 'oldest')) {
      L.pending = fresh.length; var pill = $('#newpill'); if (pill) { pill.hidden = false; $('#newbtn').textContent = fresh.length + ' new update' + (fresh.length === 1 ? '' : 's') + ' ↑'; }
      return;
    }
    renderLive();
  }
  function pollLive() {
    if (L.viewing === 'archive') return;
    NR.live().then(function (d) { if (d) apply(d); });
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    var f = t.closest('[data-f]'); if (f) { L.filter = f.dataset.f; renderLive(); return; }
    if (t.closest('#newbtn')) { renderLive(); L.pending = 0; var tl = $('#live'); if (tl) tl.scrollIntoView({ behavior: 'smooth' }); return; }
    if (t.closest('#sharebtn')) { NR.copy(NR.shareUrl('newsroom.html' + (L.viewing === 'archive' ? '?live=' + encodeURIComponent(archivedId) : '') + '#live'), t.closest('#sharebtn')); return; }
    var j = t.closest('[data-jump]'); if (j) { var el = document.getElementById('p-' + j.dataset.jump); if (el) { e.preventDefault(); if (L.filter !== 'all') { L.filter = 'all'; renderLive(); el = document.getElementById('p-' + j.dataset.jump); } el.classList.remove('collapsed'); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } return; }
    var tg = t.closest('[data-toggle]'); if (tg && !t.closest('a')) { tg.closest('.post').classList.toggle('collapsed'); }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'collapse') { L.collapsed = e.target.checked; document.querySelectorAll('.post').forEach(function (p) { p.classList.toggle('collapsed', L.collapsed); }); }
    if (e.target.id === 'sort') { L.sort = e.target.value; refreshList(); }
  });

  /* -------------------------------- stories -------------------------------- */
  function sCard(s, big) {
    var img = NR.safeUrl(s.image) ? '<img src="' + esc(s.image) + '" alt="" loading="lazy">' : '';
    return '<a class="scard' + (big ? ' big' : '') + '" href="story.html?id=' + encodeURIComponent(s.id) + '">' + img + '<div class="t"><span class="kick">' + esc(s.section || 'News') + '</span><b>' + esc(s.title) + '</b>' +
      (s.standfirst ? '<p>' + esc(NR.plain(s.standfirst, big ? 200 : 130)) + '</p>' : '') + '<small>' + esc(NR.ago(s.published)) + (s.author ? ' · ' + esc(s.author) : '') + '</small></div></a>';
  }
  function renderStories() {
    var top = $('#top');
    if (!STORIES.length) {
      top.hidden = true; $('#corrections').hidden = true;
      $('#latest-root').innerHTML = '<div class="empty"><b>No reports published yet</b>Stories from the StateWatch Media Team will appear here.</div>';
      $('#filters').innerHTML = ''; return;
    }
    var feat = STORIES.filter(function (s) { return s.featured; }).concat(STORIES.filter(function (s) { return !s.featured; })).slice(0, 3);
    top.hidden = false; $('#corrections').hidden = false;
    $('#top-root').innerHTML = sCard(feat[0], true) + (feat.length > 1 ? '<div class="stack">' + feat.slice(1).map(function (s) { return sCard(s); }).join('') + '</div>' : '');
    var secs = []; STORIES.forEach(function (s) { if (s.section && secs.indexOf(s.section) < 0) secs.push(s.section); });
    $('#filters').innerHTML = ['all'].concat(secs).map(function (s) { return '<button class="pillbtn" data-sec="' + esc(s) + '" aria-pressed="' + (SECTION === s) + '">' + (s === 'all' ? 'All' : esc(s)) + '</button>'; }).join('');
    var list = STORIES.filter(function (s) { return SECTION === 'all' || s.section === SECTION; });
    $('#latest-root').innerHTML = '<div class="grid3">' + list.map(function (s) { return sCard(s); }).join('') + '</div>';
    var corr = [];
    STORIES.forEach(function (s) { (s.corrections || []).forEach(function (c) { corr.push({ s: s, c: c }); }); });
    corr.sort(function (a, b) { return new Date(b.c.time) - new Date(a.c.time); });
    $('#corr-root').innerHTML = corr.length ? corr.slice(0, 10).map(function (x) { return '<div><small>' + esc(NR.date(x.c.time)) + ' · <a href="story.html?id=' + encodeURIComponent(x.s.id) + '">' + esc(x.s.title) + '</a></small>' + esc(x.c.text) + '</div>'; }).join('') : '';
    if (!corr.length) $('#corr-sub').textContent = 'No corrections have been published. When we change something that was published, we will say so here and on the story.';
  }
  $('#filters').addEventListener('click', function (e) { var b = e.target.closest('[data-sec]'); if (b) { SECTION = b.dataset.sec; renderStories(); } });

  /* --------------------------------- boot --------------------------------- */
  NR.stories().then(function (s) { STORIES = s; renderStories(); });
  if (archivedId) {
    NR.archived(archivedId).then(function (d) { L.data = d ? { event: d.event, posts: d.posts, archive: [] } : { event: null, posts: [], archive: [] }; renderLive(); });
  } else {
    NR.live().then(function (d) { L.data = d || { event: null, posts: [], archive: [] }; renderLive(); setInterval(pollLive, 30000); document.addEventListener('visibilitychange', function () { if (!document.hidden) pollLive(); }); });
  }
  setInterval(function () { var m = $('#livemeta'); if (m && L.data && L.data.event && L.viewing !== 'archive') m.innerHTML = metaHtml(L.data.event) + '<button class="btn ghost sm" id="sharebtn" type="button">Copy link</button>'; }, 30000);
})();
