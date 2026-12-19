(function () {
  'use strict';
  var NR = window.NR, SW = window.SW, esc = NR.esc;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var QS = new URLSearchParams(location.search), archId = QS.get('id'), CH = QS.get('ch') === 'cyber' ? 'cyber' : 'general';
  var L = { data: null, archive: [], stories: [], filter: 'all', sort: 'latest', collapsed: false, seen: null, queued: 0, hold: null, shell: null };
  var main = $('#main');
  document.documentElement.classList.add('js');
  NR.mountBar($('#nr-bar'));

  var posts = function () { return (L.data && L.data.posts) || []; };
  var isKey = function (p) { return p.kind === 'key' || p.kind === 'breaking'; };
  var byTime = function (a, b) { return new Date(a.time) - new Date(b.time); };
  var statusOf = function () { var s = L.data && L.data.event && L.data.event.status; return NR.STATUS[s] ? s : 'ended'; };
  var ICON = { chev: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>', check: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' };
  function initials(n) { var w = String(n || '').trim().split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase(); }
  function pageLink() { return NR.shareUrl('live.html' + (archId ? '?id=' + encodeURIComponent(archId) : CH === 'cyber' ? '?ch=cyber' : '')); }
  function title(p) { return p.headline || NR.plain(p.body, 90) || 'Update'; }

  /* ---------- pieces ---------- */
  function entry(p, isNew) {
    var cls = (p.kind === 'key' ? ' key' : p.kind === 'breaking' ? ' breaking' : '') + (L.collapsed ? ' collapsed' : '') + (isNew ? ' isnew' : '');
    var badge = (p.pinned ? '<span class="badge pin">Pinned</span> ' : '') + (p.kind === 'key' ? '<span class="badge">Key event</span>' : p.kind === 'breaking' ? '<span class="badge">Breaking</span>' : '');
    var reply = p.replyTo && p.replyTo.text ? '<blockquote class="reply"><b>' + (p.replyTo.name ? 'Question from ' + esc(p.replyTo.name) : 'Reader question') + '</b><p>' + esc(p.replyTo.text) + '</p></blockquote>' : '';
    var cr = NR.photoCredit(p);
    var img = NR.safeUrl(p.image) ? '<figure><img src="' + esc(p.image) + '" alt="' + esc(p.headline || 'Photo from the live coverage') + '" loading="lazy">' + (cr ? '<figcaption>' + cr + '</figcaption>' : '') + '</figure>' : '';
    return '<li class="entry rv' + cls + '" id="p-' + esc(p.id) + '" data-id="' + esc(p.id) + '">' +
      '<div class="tm"><b>' + esc(NR.time(p.time)) + '</b><small>' + esc(NR.ago(p.time)) + '</small></div>' +
      '<article class="card"><div class="eh" data-toggle role="button" tabindex="0" aria-expanded="' + !L.collapsed + '"><div class="ehx">' + badge +
      (p.headline ? '<h3>' + esc(p.headline) + '</h3>' : '<p class="snip">' + esc(title(p)) + '</p>') + '</div><span class="chev" aria-hidden="true">' + ICON.chev + '</span></div>' +
      '<div class="ebody"><div class="byline"><span class="av" aria-hidden="true">' + esc(initials(p.author)) + '</span><span>By <b>' + esc(p.author || 'StateWatch') + '</b>' + (p.role ? ' · ' + esc(p.role) : '') + '</span>' + (p.edited ? '<em>Edited ' + esc(NR.time(p.edited)) + '</em>' : '') + '</div>' +
      '<div class="body">' + reply + NR.md(p.body) + '</div>' + img +
      '<div class="foot"><button type="button" data-copy="' + esc(p.id) + '">Copy link to this update</button></div></div></article></li>';
  }
  function feedHtml(newIds) {
    var p = posts().slice().sort(byTime); if (L.sort === 'latest') p.reverse();
    if (L.filter === 'key') p = p.filter(isKey);
    if (!p.length) return '<li class="empty" style="list-style:none;margin-top:22px">' + (L.filter === 'key' ? 'No key events yet.' : (statusOf() === 'ended' ? 'No updates were posted.' : 'No updates yet. The team will post here shortly.')) + '</li>';
    var out = '', day = '';
    if (L.filter === 'all') {
      var pins = p.filter(function (x) { return x.pinned; });
      if (pins.length) { out += '<li class="day" aria-hidden="true">Pinned</li>' + pins.map(function (x) { return entry(x, newIds && newIds[x.id]); }).join(''); p = p.filter(function (x) { return !x.pinned; }); }
    }
    p.forEach(function (x) { var d = NR.date(x.time); if (d !== day) { day = d; out += '<li class="day" aria-hidden="true">' + esc(d) + '</li>'; } out += entry(x, newIds && newIds[x.id]); });
    return out;
  }
  function noticeHtml() {
    var ev = L.data.event, s = statusOf();
    if (s === 'paused') return '<div class="notice paused" role="status"><span class="ni">❚❚</span><div><b>Coverage paused</b><span>' + esc(ev.resume || 'Our team is taking a short break. This page will update when coverage resumes.') + '</span></div></div>';
    if (s === 'ended') return '<div class="notice ended" role="status"><span class="ni">✓</span><div><b>Coverage ended' + (ev.ended ? ' · ' + esc(NR.stamp(ev.ended)) : '') + '</b><span>Thanks for following along. Every update from this coverage is below.</span></div></div>';
    return '';
  }
  function statsHtml() {
    var ev = L.data.event, ps = posts(), s = statusOf(), last = ps.reduce(function (m, p) { return Math.max(m, +new Date(p.edited || p.time)); }, 0);
    var who = []; ps.forEach(function (p) { if (p.author && who.indexOf(p.author) < 0) who.push(p.author); });
    return '<span>Started <b>' + esc(NR.stamp(ev.started)) + '</b></span>' +
      (s !== 'ended' && last ? '<span>Last update <b>' + esc(NR.ago(new Date(last).toISOString())) + '</b></span>' : '') +
      '<span><b>' + ps.length + '</b> update' + (ps.length === 1 ? '' : 's') + '</span>' + (who.length ? '<span>Reporting: <b>' + esc(who.slice(0, 4).join(', ')) + '</b></span>' : '');
  }
  function badgeHtml(big) {
    var s = statusOf(), st = NR.STATUS[s];
    return '<span class="lv ' + s + '"><i></i>' + esc(st.badge) + '</span>' + (big ? '<span class="lvnote">' + esc(st.note) + '</span>' : '');
  }
  function timelineHtml() {
    var p = posts().slice().sort(byTime).reverse(); if (!p.length) return '';
    return '<div class="sidebox tlbox"><h4>Timeline</h4><ol id="tlnav">' + p.map(function (x) {
      return '<li class="' + (isKey(x) ? 'k' : '') + '"><a href="#p-' + esc(x.id) + '" data-jump="' + esc(x.id) + '" data-for="' + esc(x.id) + '"><span>' + esc(NR.time(x.time)) + '</span>' + esc(title(x)) + '</a></li>';
    }).join('') + '</ol></div>';
  }
  function sideHtml() {
    var rel = L.stories.slice(0, 3);
    var relbox = rel.length ? '<div class="sidebox"><h4>Related reports</h4><div class="related">' + rel.map(function (s) { return '<a href="story.html?id=' + encodeURIComponent(s.id) + '"><span>' + esc(s.title) + '</span><small>' + esc(s.section || 'News') + ' · ' + esc(NR.ago(s.published)) + '</small></a>'; }).join('') + '</div></div>' : '';
    var past = (L.archive || []).filter(function (a) { return a.id !== archId && a.id !== (L.data.event && L.data.event.id); }).slice().reverse().slice(0, 5);
    var pastbox = past.length ? '<div class="sidebox"><h4>Past live coverage</h4><div class="related">' + past.map(function (a) { return '<a href="live.html?id=' + encodeURIComponent(a.id) + '"><span>' + esc(a.title) + '</span><small>' + esc(NR.date(a.started)) + '</small></a>'; }).join('') + '</div></div>' : '';
    return '<aside class="lside" aria-label="Live coverage extras">' + timelineHtml() +
      '<div class="sidebox"><h4>Share this coverage</h4><div class="shares"><button type="button" id="sh-copy">Copy link</button><a href="mailto:?subject=' + encodeURIComponent(L.data.event.title) + '&body=' + encodeURIComponent(pageLink()) + '">Email</a>' + (navigator.share ? '<button type="button" id="sh-native">Share…</button>' : '') + '</div></div>' +
      relbox + (statusOf() !== 'ended' && !archId ? '<div class="sidebox"><h4>Ask our team</h4><p>Got a question about this story? <a href="#" id="ask2">Send it to our live team</a>.</p></div>' : '') + '<div class="sidebox"><h4>' + (CH === 'cyber' ? 'Cyber tracker' : 'Bushfire information') + '</h4><p>' + (CH === 'cyber' ? 'Every incident we are tracking, with what to do if you are affected. <a href="cyber.html">Open the Cyber Attacks page</a>' : 'What the fire danger ratings and warning levels mean. <a href="warning-levels/">Open Warning Levels</a>') + '</p></div>' +
      '<div class="sidebox"><h4>Know something?</h4><p>Send a tip, photo or document to the Media Team. <a href="mailto:' + esc(SW.mediaEmail) + '?subject=' + encodeURIComponent('Tip: ' + L.data.event.title) + '">Email us</a></p></div>' + pastbox + '</aside>';
  }
  function jumpHtml() {
    var k = posts().filter(isKey).sort(byTime).reverse(); if (!k.length) return '';
    return '<nav class="jumpbar" aria-label="Key events">' + k.slice(0, 12).map(function (p) { return '<a href="#p-' + esc(p.id) + '" data-jump="' + esc(p.id) + '"><span>' + esc(NR.time(p.time)) + '</span>' + esc(title(p)) + '</a>'; }).join('') + '</nav>';
  }

  /* ---------- shell ---------- */
  function pastHtml() {
    var a = (L.archive || []).filter(function (x) { return x.id !== archId; }).slice().reverse().slice(0, 6);
    return a.length ? '<div class="lempty" style="margin-top:22px"><h2 class="uh" style="font-size:1.2rem">Past live coverage</h2><div class="archive">' + a.map(function (x) { return '<a href="live.html?id=' + encodeURIComponent(x.id) + '"><span>' + esc(x.title) + '</span><small>' + esc(NR.date(x.started)) + ' · ' + (x.posts || 0) + ' updates</small></a>'; }).join('') + '</div></div>' : '';
  }
  function renderEmpty(msg) {
    $('#stickybar').hidden = true; document.title = 'Live coverage | StateWatch Victoria';
    main.innerHTML = '<div class="inner"><div class="empty lempty"><b>' + esc(msg) + '</b>When our Live News team covers a developing story it will appear here, and update automatically.<p style="margin:16px 0 0"><a class="btn primary" href="newsroom.html">Back to the Newsroom</a></p></div>' + pastHtml() + '</div>';
    L.shell = null;
  }
  function fireHtml(f) {
    if (!f) return '';
    var cls = { 'Advice': 'ad', 'Watch and Act': 'wa', 'Emergency Warning': 'em' }[f.level] || '';
    var u = /^https:\/\//i.test(f.url || '') ? f.url : '';
    var bits = [['Location', f.location], ['Status', f.status], ['Size', f.size]].filter(function (x) { return x[1]; }).map(function (x) { return '<div><small>' + x[0] + '</small><b>' + esc(x[1]) + '</b></div>'; }).join('');
    return '<div class="fstrip">' + (f.level ? '<span class="flv ' + cls + '">' + esc(f.level) + '</span>' : '') + (f.name ? '<strong class="fnm">' + esc(f.name) + '</strong>' : '') + '<div class="fbits">' + bits + '</div>' +
      '<p class="f000">In an emergency call <b>000</b>.' + (u ? ' <a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">Official information</a>' : '') + '</p></div>';
  }
  function renderShell() {
    var ev = L.data && L.data.event; if (!ev) return renderEmpty(archId ? 'That coverage could not be found' : 'No live coverage right now');
    var s = statusOf(), plainSum = NR.plain(ev.summary, 9999);
    L.shell = [ev.id, s, ev.title, ev.summary, ev.resume, JSON.stringify(ev.fire || '')].join('|');
    document.body.dataset.status = s;
    $('#sb-tag').className = 'lv ' + s; $('#sb-tag').innerHTML = '<i></i>' + esc(NR.STATUS[s].badge); $('#sb-title').textContent = ev.title; $('#stickybar').hidden = false;
    setTitle();
    main.innerHTML = '<section class="lhead"><div class="inner"><a class="crumb" href="' + (CH === 'cyber' ? 'cyber.html' : 'newsroom.html') + '">← ' + (CH === 'cyber' ? 'Cyber attacks' : 'Newsroom') + '</a><div class="lrow">' + badgeHtml(true) + '</div><h1>' + esc(ev.title) + '</h1>' +
      fireHtml(ev.fire) + '<div class="lstats" id="lstats">' + statsHtml() + '</div>' +
      (ev.summary ? '<div class="know' + (plainSum.length > 420 ? ' long' : '') + '" id="know"><h2>What we know</h2><div class="kt rt" id="kt">' + NR.md(ev.summary) + '</div>' + (plainSum.length > 420 ? '<button type="button" id="know-btn" aria-expanded="false">Read more</button>' : '') + '</div>' : '') +
      '<div class="lactions">' + (s !== 'ended' && !archId ? '<button class="btn primary" id="ask" type="button">Ask a question</button>' : '') + '<button class="btn ghost" id="top-copy" type="button">Copy link</button></div></div></section>' +
      '<div class="inner"><div class="lmain"><div id="col"><div id="notice">' + noticeHtml() + '</div><h2 class="uh">Live updates</h2>' +
      '<div class="ctrl"><label class="swt"><span>Collapse all posts</span><input type="checkbox" role="switch" id="collapse"' + (L.collapsed ? ' checked' : '') + '><i aria-hidden="true"></i><em id="swtxt">' + (L.collapsed ? 'On' : 'Off') + '</em></label>' +
      '<label class="sortl">Sort <select id="sort"><option value="latest"' + (L.sort === 'latest' ? ' selected' : '') + '>Latest</option><option value="oldest"' + (L.sort === 'oldest' ? ' selected' : '') + '>Oldest</option></select></label></div>' +
      '<div class="grp" role="group" aria-label="Filter updates"><button class="pillbtn" data-f="all" aria-pressed="' + (L.filter === 'all') + '">' + ICON.check + 'All <span class="n" id="n-all">' + posts().length + '</span></button><button class="pillbtn" data-f="key" aria-pressed="' + (L.filter === 'key') + '">' + ICON.check + 'Key events <span class="n" id="n-key">' + posts().filter(isKey).length + '</span></button></div>' +
      '<div id="jump">' + jumpHtml() + '</div>' +
      (s !== 'ended' && !archId ? '<p class="autoline" id="autoline"><i></i><span id="autotxt">Updates automatically. No need to refresh.</span></p>' : '') +
      '<ol class="feed" id="feed">' + feedHtml() + '</ol></div><div id="side">' + sideHtml() + '</div></div></div>';
    seen(); observe(); spy();
  }
  function seen() { L.seen = L.seen || {}; posts().forEach(function (p) { L.seen[p.id] = 1; }); }
  function setTitle() {
    var ev = L.data && L.data.event; if (!ev) return; var s = statusOf();
    document.title = (L.queued ? '(' + L.queued + ') ' : '') + (s === 'live' ? 'LIVE: ' : s === 'paused' ? 'PAUSED: ' : '') + ev.title + ' | StateWatch Victoria';
  }
  function refreshParts(newIds) {
    $('#feed').innerHTML = feedHtml(newIds); $('#lstats').innerHTML = statsHtml(); $('#side').innerHTML = sideHtml(); $('#jump').innerHTML = jumpHtml();
    $('#n-all').textContent = posts().length; $('#n-key').textContent = posts().filter(isKey).length;
    $$('[data-f]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.f === L.filter)); });
    observe(); spy();
  }
  function queuePill() {
    var b = $('#sb-new'); if (!b) return;
    b.hidden = !L.queued; b.textContent = L.queued ? L.queued + ' new update' + (L.queued === 1 ? '' : 's') + ' ↑' : ''; setTitle();
  }

  /* ---------- scroll effects: reveal, reading progress, timeline spy ---------- */
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' }) : null;
  function observe() { $$('.entry.rv:not(.in)').forEach(function (el) { if (io) io.observe(el); else el.classList.add('in'); }); }
  var tick = false;
  function spy() {
    if (tick) return; tick = true;
    requestAnimationFrame(function () {
      tick = false;
      var f = $('#feed'), bar = $('#progress');
      if (f && bar) { var r = f.getBoundingClientRect(), tot = r.height - window.innerHeight * .5; bar.style.width = Math.max(0, Math.min(100, (-r.top + window.innerHeight * .3) / Math.max(1, tot) * 100)) + '%'; }
      var cur = null; $$('.entry').forEach(function (el) { if (el.getBoundingClientRect().top < window.innerHeight * .4) cur = el; });
      $$('#tlnav a').forEach(function (a) { var on = !!cur && a.dataset.for === cur.dataset.id; if (a.classList.contains('on') !== on) { a.classList.toggle('on', on); if (on) { var box = a.closest('#tlnav'); if (box && box.scrollHeight > box.clientHeight) { var top = a.offsetTop - box.clientHeight / 2; box.scrollTo({ top: top, behavior: 'smooth' }); } } } });
    });
  }
  window.addEventListener('scroll', spy, { passive: true }); window.addEventListener('resize', spy);

  /* ---------- data updates ---------- */
  function apply(d) {
    if (!d || !d.event) { L.data = d; renderEmpty(archId ? 'That coverage could not be found' : 'No live coverage right now'); return; }
    L.archive = d.archive || L.archive;
    var prev = L.data; L.data = d;
    var sig = [d.event.id, d.event.status, d.event.title, d.event.summary, d.event.resume, JSON.stringify(d.event.fire || '')].join('|');
    if (!prev || !prev.event || sig !== L.shell) { L.seen = null; L.queued = 0; L.hold = null; renderShell(); queuePill(); handleHash(); return; }
    var fresh = {}, n = 0; d.posts.forEach(function (p) { if (!L.seen[p.id]) { fresh[p.id] = 1; n++; } });
    var sigP = function (x) { return (x.posts || []).map(function (p) { return p.id + '~' + (p.edited || '') + '~' + p.kind; }).join(); };
    var $m = $('#lstats'); if ($m) $m.innerHTML = statsHtml();
    if (sigP(prev) === sigP(d)) return;
    var nearTop = window.scrollY < 380 && L.sort === 'latest';
    if (n && !nearTop) { L.queued += n; queuePill(); L.data = prev; L.hold = d; return; }
    L.hold = null; seen(); refreshParts(fresh);
  }
  function showQueued() {
    if (L.hold) { L.data = L.hold; L.hold = null; }
    var fresh = {}; posts().forEach(function (p) { if (!L.seen[p.id]) fresh[p.id] = 1; });
    L.queued = 0; seen(); refreshParts(fresh); queuePill();
    window.scrollTo({ top: Math.max(0, ($('.uh') || document.body).getBoundingClientRect().top + window.scrollY - 80), behavior: 'smooth' });
  }
  function poll() {
    if (archId) return;
    NR.live(CH).then(function (d) {
      var al = $('#autoline'), t = $('#autotxt');
      if (d === null) { if (al) { al.classList.add('off'); t.textContent = 'Having trouble checking for updates. Retrying…'; } return; }
      if (al) { al.classList.remove('off'); t.textContent = (statusOf() === 'paused' ? 'Paused. This page keeps checking and will update when coverage resumes. ' : 'Updates automatically. ') + 'Last checked ' + NR.time(new Date().toISOString()) + '.'; }
      if (L.hold) { L.hold = d; var c = 0; d.posts.forEach(function (p) { if (!L.seen[p.id]) c++; }); L.queued = c; queuePill(); return; }
      apply(d);
    });
  }
  function schedule() { setTimeout(function () { poll(); schedule(); }, L.data && L.data.event && L.data.event.status === 'ended' ? 60000 : NR.POLL); }

  /* ---------- hash / permalinks ---------- */
  function flash(el) { el.classList.add('in', 'flash'); setTimeout(function () { el.classList.remove('flash'); }, 2200); }
  function handleHash() {
    var m = /^#p-(.+)$/.exec(location.hash); if (!m) return;
    var id = decodeURIComponent(m[1]), el = document.getElementById('p-' + id); if (!el) return;
    if (L.filter === 'key' && !el.classList.contains('key') && !el.classList.contains('breaking')) { L.filter = 'all'; refreshParts(); el = document.getElementById('p-' + id); }
    setFold(el, false); setTimeout(function () { el.scrollIntoView({ block: 'center' }); flash(el); }, 80);
  }
  window.addEventListener('hashchange', handleHash);
  function setFold(el, collapsed) { el.classList.toggle('collapsed', collapsed); var h = el.querySelector('.eh'); if (h) h.setAttribute('aria-expanded', String(!collapsed)); }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target, x;
    if ((x = t.closest('[data-f]'))) { L.filter = x.dataset.f; refreshParts(); return; }
    if (t.closest('#sb-new')) { showQueued(); return; }
    if (t.closest('#top-copy') || t.closest('#sh-copy')) { NR.copy(pageLink(), t.closest('button')); return; }
    if (t.closest('#sh-native')) { navigator.share({ title: L.data.event.title, url: pageLink() }).catch(function () { }); return; }
    if ((x = t.closest('#know-btn'))) { var k = $('#know'); k.classList.toggle('open'); x.textContent = k.classList.contains('open') ? 'Show less' : 'Read more'; x.setAttribute('aria-expanded', String(k.classList.contains('open'))); return; }
    if ((x = t.closest('[data-copy]'))) { NR.copy(pageLink() + '#p-' + x.dataset.copy, x); return; }
    if ((x = t.closest('[data-toggle]'))) { if (t.closest('a, .sp')) return; var en = x.closest('.entry'); setFold(en, !en.classList.contains('collapsed')); return; }
    if ((x = t.closest('[data-jump]'))) {
      var el = document.getElementById('p-' + x.dataset.jump); if (!el) return; e.preventDefault();
      setFold(el, false); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); flash(el);
      if (history.replaceState) history.replaceState(null, '', '#p-' + x.dataset.jump);
    }
  });
  document.addEventListener('keydown', function (e) { var h = e.target.closest && e.target.closest('[data-toggle]'); if (h && (e.key === 'Enter' || e.key === ' ') && e.target === h) { e.preventDefault(); h.click(); } });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'collapse') { L.collapsed = e.target.checked; $('#swtxt').textContent = L.collapsed ? 'On' : 'Off'; $$('.entry').forEach(function (p) { setFold(p, L.collapsed); }); }
    if (e.target.id === 'sort') { L.sort = e.target.value; refreshParts(); }
  });
  ['visibilitychange', 'focus', 'online'].forEach(function (n) { window.addEventListener(n, function () { if (!document.hidden) poll(); }); });

  /* ---------- reader questions ---------- */
  var dlg = $('#askdlg');
  function openAsk(e) {
    if (e) e.preventDefault(); if (!dlg || !L.data || !L.data.event) return;
    $('#ask-ok').hidden = true; $('#askform').hidden = false; $('#ask-status').textContent = '';
    $('#ask-note').textContent = SW.commentsApi ? 'Your comment will be sent to the StateWatch Media Team for consideration and may be included in the live coverage. Comments are not published automatically. Please do not include personal details.' : 'Our comment box is being set up. Your question will open in your email app, addressed to the Media Team, and may be answered in the live coverage.';
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    setTimeout(function () { $('#ask-name').focus(); }, 30);
  }
  function closeAsk() { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
  if (dlg) {
    $('#ask-cancel').addEventListener('click', closeAsk); $('#ask-done').addEventListener('click', closeAsk);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closeAsk(); });
    $('#ask-msg').addEventListener('input', function () { $('#ask-count').textContent = (500 - this.value.length) + ' characters left'; });
    $('#askform').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = $('#ask-name').value.trim(), msg = $('#ask-msg').value.trim(), st = $('#ask-status'), ev = L.data.event;
      if (!name || !msg) { st.textContent = 'Please add your name and a message.'; return; }
      if ($('#ask-web').value) { $('#ask-ok').hidden = false; $('#askform').hidden = true; return; }   // honeypot: pretend success
      if (!SW.commentsApi) {
        location.href = 'mailto:' + SW.mediaEmail + '?subject=' + encodeURIComponent('Live question: ' + ev.title) + '&body=' + encodeURIComponent(msg + '\n\nFrom: ' + name + '\nLive coverage: ' + pageLink());
        return;
      }
      var last = 0; try { last = +localStorage.getItem('sw_ask') || 0; } catch (x) { }
      if (Date.now() - last < 30000) { st.textContent = 'Please wait a moment before sending another.'; return; }
      var btn = $('#ask-send'); btn.disabled = true; st.textContent = 'Sending…';
      fetch(SW.commentsApi.replace(/\/$/, '') + '/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ channel: CH, event: ev.id, title: ev.title, name: name, message: msg, website: '' }) })
        .then(function (r) { if (!r.ok) throw new Error(r.status === 429 ? 'You are sending comments too quickly. Please wait a minute.' : 'We could not send that. Please try again.'); try { localStorage.setItem('sw_ask', String(Date.now())); } catch (x) { } $('#ask-msg').value = ''; $('#ask-ok').hidden = false; $('#askform').hidden = true; })
        .catch(function (er) { st.textContent = er.message && er.message.indexOf('Failed') < 0 ? er.message : 'We could not send that. Please try again.'; })
        .then(function () { btn.disabled = false; });
    });
    document.addEventListener('click', function (e) { if (e.target.closest('#ask') || e.target.closest('#ask2')) openAsk(e); });
  }

  /* ---------- boot ---------- */
  NR.stories().then(function (s) { L.stories = s; var sd = $('#side'); if (sd && L.data && L.data.event) sd.innerHTML = sideHtml(); });
  if (archId) {
    NR.archived(archId).then(function (d) { L.data = null; apply(d && d.event ? { event: d.event, posts: d.posts || [], archive: [] } : null); });
  } else {
    NR.live(CH).then(function (d) {
      if (d && !d.event && (d.archive || []).length) { L.archive = d.archive; }
      apply(d); schedule();
    });
  }
  setInterval(function () { var m = $('#lstats'); if (m && L.data && L.data.event) m.innerHTML = statsHtml(); }, 30000);
})();
