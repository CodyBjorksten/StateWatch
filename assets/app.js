(function () {
  'use strict';
  var LAUNCH = window.SW_LAUNCH, root = document.documentElement;
  var DATA_BASE = 'https://raw.githubusercontent.com/CodyBjorksten/StateWatch/data/';
  var TZ = 'Australia/Melbourne', PAGE = 30, STALE_MIN = 30;
  var DISTRICTS = ['Mallee', 'Wimmera', 'South West', 'Northern Country', 'North Central', 'Central', 'North East', 'East Gippsland', 'West and South Gippsland'];

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var safeUrl = function (u) { return /^https?:\/\//i.test(u || '') ? u : ''; };
  var pad = function (n) { return String(n).padStart(2, '0'); };

  var fmtFull = new Intl.DateTimeFormat('en-AU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
  var fmtDay = new Intl.DateTimeFormat('en-AU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });
  function toDate(v) { if (!v) return null; var d = new Date(v); return isNaN(d) ? null : d; }
  function fmt(v) { var d = toDate(v); return d ? fmtFull.format(d).replace(/\bam\b/i, 'am').replace(/\bpm\b/i, 'pm') : ''; }
  function ago(v) {
    var d = toDate(v); if (!d) return '';
    var m = Math.round((Date.now() - d.getTime()) / 60000);
    if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
    if (m < 1440) return Math.round(m / 60) + ' h ago';
    return fmtDay.format(d);
  }
  function note(msg, warn) { return '<div class="note' + (warn ? ' warn' : '') + '">' + msg + '</div>'; }

  /* ---------------- countdown / launch gate ---------------- */
  var booted = false;
  function tick() {
    var ms = LAUNCH - Date.now();
    if (ms <= 0) { root.classList.remove('locked'); window.scrollTo(0, 0); boot(); return false; }
    var s = Math.floor(ms / 1000);
    $('#c-h').textContent = pad(Math.floor(s / 3600));
    $('#c-m').textContent = pad(Math.floor((s % 3600) / 60));
    $('#c-s').textContent = pad(s % 60);
    return true;
  }

  /* ---------------- state ---------------- */
  var S = { fire: null, roads: null, top: 'fire', fv: 'bans', day: 0, dist: 'all', fq: '', rv: 'unplanned', rq: '', lim: {} };

  function loadJSON(name) {
    var local = function () { return fetch('data/' + name, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
    return window.SW.getJSON(window.SW.dataBranch, name).catch(local).catch(function () { return null; });
  }
  function loadAll() {
    return Promise.all([loadJSON('fire.json'), loadJSON('roads.json')]).then(function (r) {
      S.fire = r[0]; S.roads = r[1]; renderFire(); renderRoads();
    });
  }
  function stamp(el, gen) {
    var box = $(el), t = $('span', box);
    if (!gen) { box.classList.add('stale'); t.textContent = 'Waiting for first update'; return; }
    var m = (Date.now() - new Date(gen).getTime()) / 60000;
    box.classList.toggle('stale', m > STALE_MIN);
    t.textContent = (m > STALE_MIN ? 'May be out of date. ' : '') + 'Updated ' + ago(gen) + ' (' + fmt(gen) + ')';
  }

  /* ---------------- chips ---------------- */
  function ratingChip(v) {
    if (!v) return '<span class="meta">-</span>';
    var u = v.toUpperCase(), c = u.indexOf('CATASTROPHIC') > -1 ? 'cat' : u.indexOf('EXTREME') > -1 ? 'ext' : u.indexOf('HIGH') > -1 ? 'high' : u.indexOf('MODERATE') > -1 ? 'mod' : '';
    return '<span class="chip ' + c + '">' + esc(v.charAt(0) + v.slice(1).toLowerCase()) + '</span>';
  }
  function tfbChip(v) {
    if (!v) return '<span class="meta">-</span>';
    if (/^yes/i.test(v)) return '<span class="chip ban">Total Fire Ban</span>';
    return '<span class="chip ok">No ban</span>' + (/restrict/i.test(v) ? ' <span class="meta hide-s">Restrictions may apply</span>' : '');
  }
  function statusChip(v) {
    if (!v) return '';
    var c = /under control|safe|contained|patrol|reopened/i.test(v) ? 'ok' : /not yet|going|uncontrolled|emergency|closed/i.test(v) ? 'ban' : /respond|attend|active|pending/i.test(v) ? 'high' : 'plain';
    return '<span class="chip ' + c + '">' + esc(v) + '</span>';
  }
  function shortDay(t) {
    var m = /^(\w+),?\s+(\d+)\s+(\w+)/.exec(t || '');
    return m ? m[1].slice(0, 3) + ' ' + (+m[2]) + ' ' + m[3].slice(0, 3) : (t || '');
  }
  function paged(key, list, render) {
    var n = S.lim[key] || PAGE, out = list.slice(0, n).map(render).join('');
    if (list.length > n) out += '<button class="more-btn" data-more="' + key + '">Show more (' + (list.length - n) + ' remaining)</button>';
    return out;
  }
  function pluralise(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  /* ---------------- Fire Watch ---------------- */
  var FIRE_LINKS = 'See <a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener">VicEmergency</a> and the <a href="https://www.cfa.vic.gov.au/" target="_blank" rel="noopener">CFA</a> for current information.';

  function fireData() { return S.fire && S.fire.generated ? S.fire : null; }
  function incList(kind) {
    var f = fireData(); if (!f) return [];
    var q = S.fq.trim().toLowerCase();
    return (f.incidents || []).filter(function (i) {
      if (kind === 'burn' ? i.kind !== 'burn' : i.kind === 'burn') return false;
      if (S.dist !== 'all' && i.district !== S.dist) return false;
      if (!q) return true;
      return [i.location, i.name, i.type, i.district, i.municipality, i.status].join(' ').toLowerCase().indexOf(q) > -1;
    });
  }

  function fireTools() {
    if (S.fv === 'news') return '';
    var opts = '<option value="all">All of Victoria</option>' + DISTRICTS.map(function (d) { return '<option value="' + esc(d) + '"' + (S.dist === d ? ' selected' : '') + '>' + esc(d) + ' fire district</option>'; }).join('');
    var search = S.fv === 'bans' ? '' : '<input id="fire-q" type="search" placeholder="Search a suburb, road or incident type" aria-label="Search" value="' + esc(S.fq) + '">';
    return '<div class="tools">' + search + '<select id="fire-dist" aria-label="Fire district">' + opts + '</select></div>';
  }

  function bansHtml() {
    var fc = S.fire.forecast;
    if (!fc || !fc.days || !fc.days.length) return note('The Total Fire Ban and Fire Danger Rating forecast is unavailable right now. ' + FIRE_LINKS, true);
    var days = fc.days; if (S.day >= days.length) S.day = 0;
    var pills = '<div class="sub" role="group" aria-label="Forecast day">' + days.map(function (d, i) {
      return '<button class="pillbtn" data-day="' + i + '" aria-pressed="' + (i === S.day) + '">' + esc(shortDay(d.title)) + '</button>';
    }).join('') + '</div>';
    if (S.dist === 'all') {
      var d = days[S.day], rows = DISTRICTS.map(function (n) {
        return '<tr><td class="d">' + esc(n) + '</td><td>' + tfbChip(d.tfb && d.tfb[n]) + '</td><td>' + ratingChip(d.rating && d.rating[n]) + '</td></tr>';
      }).join('');
      return pills + '<div class="box">' + (d.lead ? '<div class="lead">' + esc(d.lead) + '</div>' : '') +
        '<table class="table"><thead><tr><th>Fire district</th><th>Total Fire Ban</th><th>Fire Danger Rating</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        (d.issued ? '<details class="more"><summary>Forecast details</summary><p>' + esc(d.issued) + '</p></details>' : '') + '</div>';
    }
    var cards = days.map(function (d) {
      return '<div class="daycard"><b>' + esc(shortDay(d.title)) + '</b>' + tfbChip(d.tfb && d.tfb[S.dist]) + ratingChip(d.rating && d.rating[S.dist]) + '</div>';
    }).join('');
    var dd = (f2().districts || {})[S.dist], more = '';
    if (dd && dd.days && dd.days.length) {
      more = '<details class="more"><summary>CFA ' + esc(S.dist) + ' district forecast text</summary>' + dd.days.map(function (x) {
        return '<p><strong>' + esc(x.title) + '</strong></p><ul>' + (x.lines || []).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
      }).join('') + '</details>';
    }
    return '<div class="box"><div class="lead">' + esc(S.dist) + ' fire district: forecast for the coming days</div><div class="days">' + cards + '</div>' + more + '</div>';
  }
  function f2() { return S.fire || {}; }

  function incRow(i) {
    var title = (i.location || 'Location not stated') + (i.name ? ', ' + i.name : '');
    var meta = [i.type || i.category2 || i.category1, i.district ? i.district + ' district' : '', i.municipality].filter(Boolean).join(' · ');
    var det = [i.size ? 'Size: ' + i.size : '', i.resources != null ? pluralise(i.resources, 'unit') : '', i.agency].filter(Boolean).join(' · ');
    var map = (i.lat != null && i.lon != null) ? ' · <a href="https://www.openstreetmap.org/?mlat=' + esc(i.lat) + '&amp;mlon=' + esc(i.lon) + '#map=13/' + esc(i.lat) + '/' + esc(i.lon) + '" target="_blank" rel="noopener">Map</a>' : '';
    return '<div class="row"><div><h4>' + esc(title) + '</h4><div class="meta">' + esc(meta) + map + '</div></div><div class="meta">' + esc(det) + '</div><div class="side">' + statusChip(i.status) + '<span class="when">' + esc(ago(i.updated)) + '</span></div></div>';
  }
  function listHtml(kind) {
    var list = incList(kind);
    if (!list.length) {
      var none = kind === 'burn' ? 'No planned burns are listed' : 'No incidents are listed';
      return note(none + (S.fq || S.dist !== 'all' ? ' for this search.' : ' in the current feed.') + ' ' + FIRE_LINKS);
    }
    return '<div class="box"><div class="list">' + paged(kind, list, incRow) + '</div></div>';
  }
  function newsHtml() {
    var n = (S.fire.news || []);
    if (!n.length) return note('CFA news is unavailable right now. Visit <a href="https://news.cfa.vic.gov.au/" target="_blank" rel="noopener">news.cfa.vic.gov.au</a>.', true);
    return '<div class="news">' + n.slice(0, 12).map(function (x) {
      var u = safeUrl(x.link); if (!u) return '';
      var img = safeUrl(x.image) ? '<img src="' + esc(x.image) + '" alt="" loading="lazy">' : '';
      return '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + img + '<div><b>' + esc(x.title) + '</b><span>' + esc(x.summary) + '</span></div></a>';
    }).join('') + '</div>';
  }
  function fireList() {
    if (!fireData()) return note('Live fire data is being connected and will appear here shortly. ' + FIRE_LINKS);
    return S.fv === 'bans' ? bansHtml() : S.fv === 'incidents' ? listHtml('incident') : S.fv === 'burns' ? listHtml('burn') : newsHtml();
  }
  function renderFire() {
    var f = fireData();
    stamp('#fire-stamp', f && f.generated);
    $('#n-inc').textContent = f ? (f.incidents || []).filter(function (i) { return i.kind !== 'burn'; }).length : 0;
    $('#n-burn').textContent = f ? (f.incidents || []).filter(function (i) { return i.kind === 'burn'; }).length : 0;
    $$('#fire-sub .pillbtn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === S.fv)); });
    $('#fire-body').innerHTML = (f ? fireTools() : '') + '<div id="fire-list">' + fireList() + '</div>';
  }
  function refreshFireList() { var el = $('#fire-list'); if (el) el.innerHTML = fireList(); }

  /* ---------------- Road disruptions ---------------- */
  function roadsData() { return S.roads && S.roads.generated ? S.roads : null; }
  function roadItems(view) {
    var r = roadsData(); if (!r || !r[view]) return [];
    var q = S.rq.trim().toLowerCase();
    return (r[view].items || []).filter(function (i) {
      return !q || [i.road, i.near, i.locality, i.lga, i.type, i.subtype, i.description].join(' ').toLowerCase().indexOf(q) > -1;
    });
  }
  function roadRow(view) {
    return function (i) {
      var title = (i.road || 'Road not stated') + (i.near ? ' near ' + i.near : '');
      var meta = [i.locality, i.lga].filter(Boolean).join(' · ');
      var det = [i.type, i.subtype].filter(Boolean).join(': ');
      var more = [i.impact, i.direction, i.lanes ? i.lanes + ' lane(s)' : '', i.delay ? 'Delay: ' + i.delay : ''].filter(Boolean).join(' · ');
      var when = view === 'planned'
        ? ((fmt(i.start) ? 'From ' + fmt(i.start) : '') + (fmt(i.end) ? ' to ' + fmt(i.end) : ''))
        : (i.updated ? 'Updated ' + ago(i.updated) : '');
      var lk = safeUrl(i.link) ? ' · <a href="' + esc(i.link) + '" target="_blank" rel="noopener">More info</a>' : '';
      return '<div class="row"><div><h4>' + esc(title) + '</h4><div class="meta">' + esc(meta) + '</div></div><div class="meta">' + esc(det) + (more ? '<br>' + esc(more) : '') + '</div>' +
        '<div class="side">' + (view === 'unplanned' ? statusChip(i.status) : '<span class="chip plain">Planned</span>') + '<span class="when">' + esc(when) + '</span></div>' +
        (i.description ? '<p class="desc">' + esc(i.description) + lk + '</p>' : '') + '</div>';
    };
  }
  function roadsList() {
    var r = roadsData(), view = S.rv;
    if (!r || !r[view]) {
      var key = r && r.errors && r.errors.key;
      return note(key ? 'Road disruption data is being connected and will appear here soon. ' : 'Road disruption data is unavailable right now. ') + '';
    }
    var list = roadItems(view);
    var warn = (r.errors && (r.errors[view])) ? note('This feed could not be refreshed on the last attempt, so the list below may be slightly out of date.', true) : '';
    if (!list.length) return warn + note('No ' + (view === 'planned' ? 'planned works' : 'unplanned disruptions') + ' match' + (S.rq ? ' your search.' : ' right now.'));
    return warn + '<div class="box"><div class="list">' + paged(view, list, roadRow(view)) + '</div></div>';
  }
  function renderRoads() {
    var r = roadsData();
    stamp('#roads-stamp', r && r.generated);
    $('#n-unp').textContent = r && r.unplanned ? r.unplanned.total : 0;
    $('#n-pln').textContent = r && r.planned ? r.planned.total : 0;
    $$('#roads-sub .pillbtn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === S.rv)); });
    $('#roads-body').innerHTML = roadsList();
  }

  /* ---------------- tabs and events ---------------- */
  function selectTop(name) {
    S.top = name;
    ['fire', 'roads'].forEach(function (n) {
      var t = $('#tab-' + n), on = n === name;
      t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      $('#panel-' + n).hidden = !on;
    });
    try { history.replaceState(null, '', name === 'roads' ? '#roads' : location.pathname + location.search); window.dispatchEvent(new Event('swtab')); } catch (e) { }
  }
  function bind() {
    $$('.tab').forEach(function (t, i, all) {
      t.addEventListener('click', function () { selectTop(t.id.replace('tab-', '')); });
      t.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var n = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length]; n.focus(); selectTop(n.id.replace('tab-', ''));
      });
    });
    $$('[data-open]').forEach(function (a) { a.addEventListener('click', function () { selectTop(a.dataset.open); }); });
    $('#fire-sub').addEventListener('click', function (e) {
      var b = e.target.closest('.pillbtn'); if (!b) return;
      S.fv = b.dataset.v; S.lim = {}; renderFire();
    });
    $('#roads-sub').addEventListener('click', function (e) {
      var b = e.target.closest('.pillbtn'); if (!b) return;
      S.rv = b.dataset.v; renderRoads();
    });
    $('#fire-body').addEventListener('click', function (e) {
      var d = e.target.closest('[data-day]'), m = e.target.closest('[data-more]');
      if (d) { S.day = +d.dataset.day; refreshFireList(); }
      if (m) { S.lim[m.dataset.more] = (S.lim[m.dataset.more] || PAGE) + PAGE; refreshFireList(); }
    });
    $('#fire-body').addEventListener('input', function (e) {
      if (e.target.id === 'fire-q') { S.fq = e.target.value; S.lim = {}; refreshFireList(); }
    });
    $('#fire-body').addEventListener('change', function (e) {
      if (e.target.id === 'fire-dist') { S.dist = e.target.value; S.lim = {}; refreshFireList(); }
    });
    $('#roads-body').addEventListener('click', function (e) {
      var m = e.target.closest('[data-more]');
      if (m) { S.lim[m.dataset.more] = (S.lim[m.dataset.more] || PAGE) + PAGE; $('#roads-body').innerHTML = roadsList(); }
    });
    $('#road-q').addEventListener('input', function (e) { S.rq = e.target.value; S.lim = {}; $('#roads-body').innerHTML = roadsList(); });
    if (location.hash === '#roads') selectTop('roads');
    window.addEventListener('hashchange', function () { var r = location.hash === '#roads'; if ((S.top === 'roads') !== r) selectTop(r ? 'roads' : 'fire'); });
  }

  function boot() {
    if (booted) return; booted = true;
    bind(); loadAll();
    setInterval(loadAll, 2 * 60 * 1000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) loadAll(); });
  }

  if (root.classList.contains('locked')) {
    if (tick()) { var timer = setInterval(function () { if (!tick()) clearInterval(timer); }, 1000); }
  } else { boot(); }
})();
