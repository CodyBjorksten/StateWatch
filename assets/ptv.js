/* Travel status panel (Transport page): live departures + current disruptions.
   Data comes from the StateWatch Worker, which holds the PTV key. Hidden until the Worker is configured. */
(function () {
  'use strict';
  var API = (window.SW && SW.commentsApi || '').replace(/\/$/, ''), root = document.getElementById('ptv-root'), sec = document.getElementById('ptv');
  if (!API || !root || !sec) return;
  var NR = window.NR || {}, esc = NR.esc || function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var MODES = { 0: 'Train', 1: 'Tram', 2: 'Bus', 3: 'V/Line', 4: 'Night bus' }, stop = null, tab = 'train', dis = null, timer = null, searchT = null;
  try { stop = JSON.parse(localStorage.getItem('sw_ptv_stop') || 'null'); } catch (e) { }
  function get(p) { return fetch(API + p).then(function (r) { if (r.status === 503) { var e = new Error('off'); e.off = true; throw e; } if (!r.ok) throw new Error('http ' + r.status); return r.json(); }); }
  function tm(iso) { try { return new Intl.DateTimeFormat('en-AU', { hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' }).format(new Date(iso)); } catch (e) { return ''; } }
  function ago(iso) { if (!iso) return ''; var m = Math.round((Date.now() - new Date(iso)) / 60000); if (isNaN(m) || m < 0) return ''; return m < 2 ? 'Updated just now' : m < 60 ? 'Updated ' + m + ' min ago' : m < 1440 ? 'Updated ' + Math.round(m / 60) + ' h ago' : 'Updated ' + tm(iso); }
  function safeUrl(u) { try { var x = new URL(u, 'https://www.ptv.vic.gov.au'); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } }
  root.innerHTML =
    '<div class="pv-grid">' +
    '<div class="pv-card" aria-labelledby="pv-dh"><h3 id="pv-dh">Next departures</h3>' +
    '<label class="pv-find"><span class="pv-sr">Search for a station or stop</span><input id="pv-q" type="search" autocomplete="off" placeholder="Station, stop or suburb" maxlength="40"></label>' +
    '<ul class="pv-res" id="pv-res" hidden></ul><div id="pv-board"><p class="pv-empty">Search for a station or stop to see what is leaving next.</p></div></div>' +
    '<div class="pv-card" aria-labelledby="pv-xh"><h3 id="pv-xh">Service disruptions</h3>' +
    '<div class="pv-tabs" role="tablist" id="pv-tabs"></div><div id="pv-dis"><p class="pv-empty">Loading disruptions…</p></div></div></div>' +
    '<p class="pv-src">Source: Licensed from Public Transport Victoria under a <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">Creative Commons Attribution 4.0 International Licence</a>. StateWatch Victoria is independent and is not affiliated with or endorsed by PTV. Check ptv.vic.gov.au before you travel.</p>';
  var q = root.querySelector('#pv-q'), res = root.querySelector('#pv-res'), board = root.querySelector('#pv-board');

  function drawBoard(d) {
    var now = d.now ? new Date(d.now).getTime() : Date.now();
    if (!d.departures.length) { board.innerHTML = head() + '<p class="pv-empty">No upcoming departures listed for this stop right now.</p>'; return; }
    board.innerHTML = head() + '<ul class="pv-deps">' + d.departures.map(function (x) {
      var t = new Date(x.est || x.sched).getTime(), min = Math.round((t - now) / 60000), late = x.est && (new Date(x.est) - new Date(x.sched)) > 90000;
      var when = x.cancelled ? '<b class="pv-x">Cancelled</b>' : min <= 0 ? '<b class="pv-now">Now</b>' : '<b>' + min + '<small> min</small></b>';
      return '<li' + (x.cancelled ? ' class="cx"' : '') + '><span class="pv-r">' + esc(x.route || '') + '</span><span class="pv-to"><strong>' + esc(x.to || x.routeName || '') + '</strong><small>' + (x.platform ? 'Platform ' + esc(x.platform) + ' · ' : '') + esc(tm(x.est || x.sched)) + ' · ' + (x.est ? (late ? 'Running late' : 'Live') : 'Scheduled') + '</small></span><span class="pv-w">' + when + '</span></li>';
    }).join('') + '</ul>';
  }
  function head() { return '<div class="pv-sel"><div><strong>' + esc(stop.name) + '</strong><small>' + esc(MODES[stop.type] || '') + (stop.suburb ? ' · ' + esc(stop.suburb) : '') + '</small></div><button type="button" class="pv-clear" id="pv-clear">Change</button></div>'; }
  function loadBoard() {
    if (!stop) return;
    get('/ptv/departures?stop=' + stop.id + '&type=' + stop.type).then(drawBoard).then(bindClear).catch(function () { board.innerHTML = head() + '<p class="pv-empty">Departures could not be loaded. Try again shortly.</p>'; bindClear(); });
  }
  function bindClear() { var b = root.querySelector('#pv-clear'); if (b) b.onclick = function () { stop = null; try { localStorage.removeItem('sw_ptv_stop'); } catch (e) { } board.innerHTML = '<p class="pv-empty">Search for a station or stop to see what is leaving next.</p>'; q.value = ''; q.focus(); }; }
  function pick(s) { stop = s; try { localStorage.setItem('sw_ptv_stop', JSON.stringify(s)); } catch (e) { } res.hidden = true; q.value = ''; board.innerHTML = head() + '<p class="pv-empty">Loading…</p>'; loadBoard(); }
  q.addEventListener('input', function () {
    clearTimeout(searchT); var v = q.value.trim(); if (v.length < 2) { res.hidden = true; return; }
    searchT = setTimeout(function () {
      get('/ptv/search?q=' + encodeURIComponent(v)).then(function (d) {
        res.hidden = false; res.innerHTML = d.stops.length ? d.stops.map(function (s, i) { return '<li><button type="button" data-i="' + i + '"><strong>' + esc(s.name) + '</strong><small>' + esc(MODES[s.type] || '') + (s.suburb ? ' · ' + esc(s.suburb) : '') + '</small></button></li>'; }).join('') : '<li class="pv-none">No stops found. Try the suburb or the station name.</li>';
        res.onclick = function (e) { var b = e.target.closest('button[data-i]'); if (b) pick(d.stops[+b.dataset.i]); };
      }).catch(function () { });
    }, 280);
  });

  function drawDis() {
    var tabs = root.querySelector('#pv-tabs'), L = { train: 'Trains', tram: 'Trams', bus: 'Buses' };
    tabs.innerHTML = Object.keys(L).map(function (k) { var n = (dis[k] || []).length; return '<button type="button" role="tab" aria-selected="' + (k === tab) + '" data-k="' + k + '">' + L[k] + (n ? ' <em>' + n + '</em>' : '') + '</button>'; }).join('');
    tabs.onclick = function (e) { var b = e.target.closest('button[data-k]'); if (b) { tab = b.dataset.k; drawDis(); } };
    var list = dis[tab] || [], box = root.querySelector('#pv-dis');
    box.innerHTML = list.length ? '<ul class="pv-list">' + list.map(function (x) {
      var u = safeUrl(x.url);
      return '<li><strong>' + esc(x.title) + '</strong>' + (x.routes && x.routes.length ? '<small class="pv-rt">' + x.routes.map(esc).join(' · ') + '</small>' : '') + (x.desc ? '<p>' + esc(x.desc) + '</p>' : '') + '<small>' + esc(ago(x.updated)) + (u ? ' · <a href="' + esc(u) + '" target="_blank" rel="noopener">Details on PTV</a>' : '') + '</small></li>';
    }).join('') + '</ul>' : '<p class="pv-empty">No current disruptions listed for this mode.</p>';
  }
  function loadDis() { get('/ptv/disruptions').then(function (d) { dis = d; drawDis(); }).catch(function (e) { if (!e.off) root.querySelector('#pv-dis').innerHTML = '<p class="pv-empty">Disruptions could not be loaded. Try again shortly.</p>'; }); }

  // Show the panel only if the Worker has a PTV key.
  get('/ptv/disruptions').then(function (d) {
    sec.hidden = false; dis = d; drawDis();
    if (stop) { board.innerHTML = head() + '<p class="pv-empty">Loading…</p>'; loadBoard(); }
    timer = setInterval(function () { if (document.hidden) return; loadBoard(); }, 30000); setInterval(function () { if (!document.hidden) loadDis(); }, 120000);
    if (window.SWT && SWT.event) SWT.event('ptv_view');
  }).catch(function (e) {
    var why = e && e.off ? 'Live departures and disruptions are being switched on and will appear here shortly.' : 'Live departures and disruptions could not be loaded just now.';
    root.innerHTML = '<div class="pv-card"><h3>Travel status</h3><p class="pv-empty">' + why + ' In the meantime, check the official <a href="https://www.ptv.vic.gov.au/disruptions/disruptions-information/" target="_blank" rel="noopener">PTV disruptions page</a> before you travel.</p></div>';
  });
})();

/* Live incidents panel (Incidents page) */
(function () {
  'use strict';
  var API = (window.SW && SW.commentsApi || '').replace(/\/$/, ''), root = document.getElementById('inc-root'), sec = document.getElementById('inc');
  if (!API || !root || !sec) return;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var cat = 'All', data = null;
  root.innerHTML = '<div class="pv-card"><div class="pv-tabs" id="inc-tabs" role="tablist"></div><div id="inc-list"></div><p class="pv-empty" id="inc-meta"></p></div>' +
    '<p class="pv-src">Incident information is shown as published by VicEmergency and Victoria\'s emergency services and can change quickly. It is not a warning service. In an emergency call <strong>000</strong>. For warnings and advice go to <a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener">VicEmergency</a> or the <a href="https://www.cfa.vic.gov.au/" target="_blank" rel="noopener">CFA</a>.</p>';
  function ago(iso) { var t = new Date(iso); if (isNaN(t)) return iso ? String(iso).slice(0, 40) : ''; var m = Math.round((Date.now() - t) / 60000); return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' }).format(t); }
  function draw() {
    var cats = ['All']; data.incidents.forEach(function (x) { if (x.category && cats.indexOf(x.category) < 0) cats.push(x.category); });
    if (cats.indexOf(cat) < 0) cat = 'All';
    var tabs = root.querySelector('#inc-tabs'); tabs.innerHTML = cats.slice(0, 8).map(function (c) { var n = c === 'All' ? data.incidents.length : data.incidents.filter(function (x) { return x.category === c; }).length; return '<button type="button" role="tab" aria-selected="' + (c === cat) + '" data-c="' + esc(c) + '">' + esc(c) + ' <em>' + n + '</em></button>'; }).join('');
    tabs.onclick = function (e) { var b = e.target.closest('button[data-c]'); if (b) { cat = b.dataset.c; draw(); } };
    var list = data.incidents.filter(function (x) { return cat === 'All' || x.category === cat; });
    root.querySelector('#inc-list').innerHTML = list.length ? '<ul class="pv-list inc">' + list.map(function (x) {
      return '<li><strong>' + esc(x.title || x.category) + '</strong><small class="pv-rt">' + esc([x.category, x.status].filter(Boolean).join(' · ')) + '</small>' + (x.location ? '<p>' + esc(x.location) + '</p>' : '') + '<small>' + esc([x.source, x.size, x.updated ? 'Updated ' + ago(x.updated) : ''].filter(Boolean).join(' · ')) + '</small></li>';
    }).join('') + '</ul>' : '<p class="pv-empty">Nothing listed in this category in the feed right now.</p>';
    root.querySelector('#inc-meta').textContent = 'Feed checked ' + ago(data.fetched) + '. Refreshes automatically.';
  }
  function load(first) {
    fetch(API + '/incidents').then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (d) { data = d; sec.hidden = false; draw(); })
      .catch(function () { if (first) root.innerHTML = '<div class="pv-card"><h3>Live incidents</h3><p class="pv-empty">The live incident list could not be loaded just now. For current incidents and warnings go to <a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener">VicEmergency</a>. In an emergency call 000.</p></div>'; else root.querySelector('#inc-meta').textContent = 'Could not refresh just now. Showing the last update.'; });
  }
  load(true); setInterval(function () { if (!document.hidden) load(false); }, 60000);
})();
