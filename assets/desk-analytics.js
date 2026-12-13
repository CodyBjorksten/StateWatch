/* Newsroom Desk: Analytics (executive only). Signs in to the Worker with the executive email and password,
   then draws visitor numbers. The sign-in token lives in sessionStorage only and expires after 8 hours. */
(function () {
  'use strict';
  var SW = window.SW || {}, api = SW.commentsApi, $ = function (s, r) { return (r || document).querySelector(s); };
  var panel = $('#t-analytics'); if (!panel) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = new Intl.NumberFormat('en-AU'), TOK = 'sw_an_tok', range = 14, timer = null, data = null, busy = false;
  var EV = { search: 'Opened search', menu_open: 'Opened the menu', copy_link: 'Copied a story link', contact_sent: 'Sent a contact message', survey_sent: 'Completed the shelves survey' };
  var names; try { names = new Intl.DisplayNames(['en-AU'], { type: 'region' }); } catch (e) { names = null; }

  function token() { try { var j = JSON.parse(sessionStorage.getItem(TOK) || 'null'); return j && j.exp > Date.now() ? j.tok : ''; } catch (e) { return ''; } }
  function say(m, bad) { var s = $('#an-status'); s.textContent = m || ''; s.className = 'status' + (bad ? ' err' : ''); }
  function show(app) { $('#an-login').hidden = app; $('#an-app').hidden = !app; }

  /* ---------- sign in ---------- */
  $('#an-form').addEventListener('submit', function (e) {
    e.preventDefault(); if (!api) { say('The comments service is not connected yet (commentsApi in assets/config.js).', true); return; }
    var b = $('#an-go'); b.disabled = true; say('Signing in…');
    fetch(api + '/stats/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: $('#an-user').value, password: $('#an-pass').value }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Could not sign in.'); return j; }); })
      .then(function (j) { try { sessionStorage.setItem(TOK, JSON.stringify({ tok: j.token, exp: j.expires })); } catch (x) { } $('#an-pass').value = ''; say(''); load(true); })
      .catch(function (err) { say(err.message || 'Could not sign in.', true); }).then(function () { b.disabled = false; });
  });
  function signOut() { try { sessionStorage.removeItem(TOK); } catch (e) { } data = null; clearInterval(timer); timer = null; $('#an-app').innerHTML = ''; show(false); }

  /* ---------- load ---------- */
  function load(first) {
    var t = token(); if (!t) { show(false); return; } if (busy) return; busy = true;
    if (first) { show(true); $('#an-app').innerHTML = '<p class="sub" style="padding:24px">Loading the numbers…</p>'; }
    fetch(api + '/stats?days=' + Math.min(180, range * 2), { headers: { Authorization: 'Bearer ' + t } })
      .then(function (r) { if (r.status === 401) { signOut(); say('Your session ended. Sign in again.', true); throw new Error('auth'); } if (!r.ok) throw new Error('Could not load the numbers.'); return r.json(); })
      .then(function (j) { data = j; draw(); if (!timer) timer = setInterval(function () { if (!panel.hidden && !document.hidden) load(false); }, 30000); })
      .catch(function (e) { if (e.message !== 'auth') $('#an-app').innerHTML = '<div class="empty"><b>Could not load the numbers</b>' + esc(e.message) + ' <button class="btn line sm" id="an-retry" type="button">Try again</button></div>'; })
      .then(function () { busy = false; });
  }

  /* ---------- maths ---------- */
  function merge(list) {
    var a = { views: 0, visitors: 0, newv: 0, ret: 0, t: 0, n: 0, sd: 0, pages: {}, refs: {}, ctry: {}, region: {}, city: {}, dev: {}, br: {}, os: {}, lang: {}, ev: {}, hrs: new Array(24).fill(0), titles: {} };
    list.forEach(function (d) {
      ['views', 'visitors', 'newv', 'ret', 't', 'n', 'sd'].forEach(function (k) { a[k] += d[k] || 0; });
      ['refs', 'ctry', 'region', 'city', 'dev', 'br', 'os', 'lang', 'ev'].forEach(function (k) { Object.keys(d[k] || {}).forEach(function (x) { a[k][x] = (a[k][x] || 0) + d[k][x]; }); });
      Object.keys(d.pages || {}).forEach(function (p) { var s = d.pages[p], o = a.pages[p] = a.pages[p] || { v: 0, t: 0, n: 0, sd: 0 }; o.v += s.v; o.t += s.t; o.n += s.n; o.sd += s.sd; });
      Object.assign(a.titles, d.titles || {}); (d.hrs || []).forEach(function (v, i) { a.hrs[i] += v; });
    });
    return a;
  }
  function delta(c, p) { if (!p) return c ? '<span class="dl up">new</span>' : ''; var x = Math.round((c - p) / p * 100); return '<span class="dl ' + (x >= 0 ? 'up' : 'dn') + '">' + (x >= 0 ? '▲ ' : '▼ ') + Math.abs(x) + '%</span>'; }
  function dur(s) { s = Math.round(s); return s >= 60 ? Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's' : s + 's'; }
  function top(o, n) { return Object.keys(o).map(function (k) { return [k, o[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, n || 8); }
  function pageName(p, titles) { if (titles[p]) return titles[p]; if (p === '/') return 'Homepage'; var m = { '/newsroom': 'Just In', '/live': 'Live coverage', '/live?ch=cyber': 'Live: cyber', '/cyber': 'Cyber tracker', '/about': 'About', '/contact': 'Contact' }; if (m[p]) return m[p]; var s = SW.secBy && SW.secBy(p.replace(/^\/|\/$/g, '')); return s ? s.label + ' section' : p; }
  function kind(p) { return /^\/story/.test(p) ? 'Stories' : /^\/live/.test(p) ? 'Live coverage' : /^\/cyber/.test(p) ? 'Cyber tracker' : p === '/' ? 'Homepage' : /^\/(about|contact)/.test(p) ? 'About and contact' : /^\/newsroom/.test(p) ? 'Just In' : 'Sections'; }

  /* ---------- drawing ---------- */
  function bars(list, key, total, fmtName) {
    var rows = top(list, 8); if (!rows.length) return '<p class="an-none">No data yet</p>';
    var max = rows[0][1];
    return '<ul class="an-bars">' + rows.map(function (r) { return '<li><span class="nm">' + esc(fmtName ? fmtName(r[0]) : r[0]) + '</span><span class="bar"><i style="width:' + Math.max(3, Math.round(r[1] / max * 100)) + '%"></i></span><b>' + fmt.format(r[1]) + '</b><small>' + (total ? Math.round(r[1] / total * 100) + '%' : '') + '</small></li>'; }).join('') + '</ul>';
  }
  function chart(days) {
    var W = 900, H = 240, pl = 40, pb = 28, pt = 14, n = days.length, bw = (W - pl) / n, max = Math.max(5, Math.max.apply(null, days.map(function (d) { return d.views; })));
    var nice = Math.ceil(max / 5) * 5, s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Page views per day" class="an-svg">';
    for (var g = 0; g <= 4; g++) { var y = pt + (H - pt - pb) * (1 - g / 4); s += '<line x1="' + pl + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" class="gl"/><text x="' + (pl - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + Math.round(nice * g / 4) + '</text>'; }
    var pts = [];
    days.forEach(function (d, i) {
      var h = (H - pt - pb) * d.views / nice, x = pl + i * bw + bw * .18, w = bw * .64, y = H - pb - h, vy = H - pb - (H - pt - pb) * d.visitors / nice;
      s += '<g><title>' + esc(d.d) + ': ' + d.views + ' views, ' + d.visitors + ' visitors</title><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + Math.max(1, h) + '" rx="4" class="bv"/>';
      if (n <= 31 || i % Math.ceil(n / 14) === 0) s += '<text x="' + (x + w / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.d.slice(8) + '/' + d.d.slice(5, 7)) + '</text>'; s += '</g>';
      pts.push((x + w / 2) + ',' + vy);
    });
    s += '<polyline points="' + pts.join(' ') + '" class="lv"/></svg>';
    return s;
  }
  function hoursChart(h) {
    var max = Math.max(1, Math.max.apply(null, h)), s = '<div class="an-hrs" role="img" aria-label="Views by hour of day (Melbourne time)">';
    h.forEach(function (v, i) { s += '<span title="' + (i % 12 || 12) + (i < 12 ? 'am' : 'pm') + ': ' + v + ' views"><i style="height:' + Math.max(2, Math.round(v / max * 100)) + '%"></i><em>' + (i % 6 === 0 ? (i % 12 || 12) + (i < 12 ? 'a' : 'p') : '') + '</em></span>'; });
    return s + '</div>';
  }
  function draw() {
    if (!data || !data.days) return; show(true);
    var all = data.days, cur = all.slice(-range), prev = all.slice(0, Math.max(0, all.length - range)), c = merge(cur), p = prev.length ? merge(prev) : null;
    var today = all[all.length - 1] || {}, now = Date.now(), live = (today.recent || []).filter(function (r) { return now - new Date(r.t).getTime() < 5 * 60000; });
    var avgT = c.n ? c.t / c.n : 0, depth = c.n ? Math.round(c.sd / c.n) : 0, retPct = c.newv + c.ret ? Math.round(c.ret / (c.newv + c.ret) * 100) : 0, vpv = c.visitors ? (c.views / c.visitors).toFixed(1) : '0';
    var card = function (l, v, sub, hint) { return '<div class="an-card"><small>' + l + '</small><b>' + v + '</b><span>' + (sub || '') + '</span>' + (hint ? '<em title="' + esc(hint) + '">?</em>' : '') + '</div>'; };
    var cats = {}; Object.keys(c.pages).forEach(function (pg) { cats[kind(pg)] = (cats[kind(pg)] || 0) + c.pages[pg].v; });
    var pageRows = Object.keys(c.pages).map(function (k) { return [k, c.pages[k]]; }).sort(function (a, b) { return b[1].v - a[1].v; }).slice(0, 12);
    var stories = pageRows.filter(function (r) { return /^\/story/.test(r[0]); }).slice(0, 8);
    var tbl = function (rows) { return rows.length ? '<table class="an-tbl"><thead><tr><th>Page</th><th>Views</th><th>Avg time</th><th>Read depth</th></tr></thead><tbody>' + rows.map(function (r) { var s = r[1]; return '<tr><td><b>' + esc(pageName(r[0], c.titles)) + '</b><small>' + esc(r[0]) + '</small></td><td>' + fmt.format(s.v) + '</td><td>' + (s.n ? dur(s.t / s.n) : '–') + '</td><td>' + (s.n ? Math.round(s.sd / s.n) + '%' : '–') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="an-none">No data yet</p>'; };
    var rec = (today.recent || []).slice().reverse().slice(0, 12).map(function (r) { return '<li><span>' + esc(pageName(r.p, c.titles)) + '</span><small>' + esc(r.c ? (names && names.of ? (function () { try { return names.of(r.c); } catch (e) { return r.c; } })() : r.c) : 'Unknown') + ' · ' + esc(ago(r.t)) + '</small></li>'; }).join('');
    $('#an-app').innerHTML =
      '<div class="an-bar"><div><h2>Visitors <span class="an-pill">Executive only</span></h2><p class="sub">Melbourne time. Counted without cookies; no personal details are kept. Updated ' + esc(new Date(data.generated).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', timeZone: SW.tz || 'Australia/Melbourne' })) + '.</p></div>' +
      '<div class="an-ctl"><span class="seg" role="group" aria-label="Date range">' + [1, 7, 14, 30, 90].map(function (n) { return '<button type="button" data-r="' + n + '" aria-pressed="' + (range === n) + '">' + (n === 1 ? 'Today' : n + 'd') + '</button>'; }).join('') + '</span><button class="btn line sm" id="an-csv" type="button">Export CSV</button><button class="btn line sm" id="an-refresh" type="button">Refresh</button><button class="btn line sm" id="an-out" type="button">Sign out</button></div></div>' +
      '<div class="an-cards">' +
      card('Page views', fmt.format(c.views), delta(c.views, p && p.views) + ' vs previous ' + (range === 1 ? 'day' : range + ' days')) +
      card('Visitors', fmt.format(c.visitors), delta(c.visitors, p && p.visitors), 'Unique visitors per day, added up. Someone who returns on another day counts again.') +
      card('Views per visitor', vpv, 'pages each visit') +
      card('Avg time on page', dur(avgT), 'how long people stay') +
      card('Avg read depth', depth + '%', 'how far down they scroll') +
      card('Returning visitors', retPct + '%', fmt.format(c.ret) + ' returning · ' + fmt.format(c.newv) + ' new') +
      card('Today', fmt.format(today.views || 0), fmt.format(today.visitors || 0) + ' visitors') +
      card('Reading right now', live.length, 'page views in the last 5 minutes') +
      card('Reader comments', fmt.format(data.comments || 0), 'waiting in the Comments tab') + '</div>' +
      '<section class="dcard"><h3>Page views per day</h3><p class="sub">Bars are page views; the line is visitors.</p>' + chart(cur) + '</section>' +
      '<div class="an-two"><section class="dcard"><h3>Busiest hours</h3><p class="sub">Melbourne time</p>' + hoursChart(c.hrs) + '</section><section class="dcard"><h3>What people read</h3>' + bars(cats, 'k', c.views) + '</section></div>' +
      '<section class="dcard"><h3>Top pages</h3>' + tbl(pageRows) + '</section>' +
      '<section class="dcard"><h3>Top stories</h3>' + tbl(stories) + '</section>' +
      '<div class="an-two"><section class="dcard"><h3>Where readers come from</h3>' + bars(c.refs, 'r', c.views) + '</section><section class="dcard"><h3>Countries</h3>' + bars(c.ctry, 'c', c.views, function (k) { try { return k === '??' ? 'Unknown' : (names ? names.of(k) : k); } catch (e) { return k; } }) + '</section></div>' +
      '<div class="an-two"><section class="dcard"><h3>States and territories</h3>' + bars(c.region, 'g', c.views) + '</section><section class="dcard"><h3>Cities</h3>' + bars(c.city, 'y', c.views) + '</section></div>' +
      '<div class="an-three"><section class="dcard"><h3>Devices</h3>' + bars(c.dev, 'd', c.views) + '</section><section class="dcard"><h3>Browsers</h3>' + bars(c.br, 'b', c.views) + '</section><section class="dcard"><h3>Systems</h3>' + bars(c.os, 'o', c.views) + '</section></div>' +
      '<div class="an-two"><section class="dcard"><h3>What readers do</h3>' + bars(c.ev, 'e', 0, function (k) { return EV[k] || k; }) + '</section><section class="dcard"><h3>Live activity <small>latest views today</small></h3>' + (rec ? '<ul class="an-feed">' + rec + '</ul>' : '<p class="an-none">No views yet today</p>') + '</section></div>' +
      '<p class="hint">Bots and crawlers are filtered out. Staff signed in to the Desk are not counted. Visitors are counted from a one-way daily code, so nobody is followed from one day to the next.</p>';
  }
  function ago(t) { var m = Math.round((Date.now() - new Date(t).getTime()) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; }
  function csv() {
    if (!data) return; var rows = [['Date', 'Page views', 'Visitors', 'New visitors', 'Returning visitors', 'Avg seconds on page', 'Avg read depth %']];
    data.days.forEach(function (d) { rows.push([d.d, d.views, d.visitors, d.newv, d.ret, d.n ? Math.round(d.t / d.n) : 0, d.n ? Math.round(d.sd / d.n) : 0]); });
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(function (r) { return r.join(','); }).join('\n')], { type: 'text/csv' })); a.download = 'statewatch-analytics.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  panel.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.r) { range = +b.dataset.r; load(false); draw(); }
    else if (b.id === 'an-out') signOut(); else if (b.id === 'an-refresh' || b.id === 'an-retry') load(b.id === 'an-retry'); else if (b.id === 'an-csv') csv();
  });
  /* load when the tab is opened */
  new MutationObserver(function () { if (!panel.hidden) { if (token()) load(!data); else show(false); } }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !panel.hidden && token()) load(false); });
})();
