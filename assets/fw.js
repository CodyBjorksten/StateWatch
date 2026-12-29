/* StateWatch Victoria: live map, incident list and fire danger board.
   Data is published by the newsroom Desk (incidents.json, firedanger.json on the newsroom branch).
   An official feed can be switched on with SW.feedEnabled once its terms are confirmed; it is off by default.
   The map uses Leaflet and OpenStreetMap tiles. If they cannot load, an outline map of Victoria is drawn instead. */
(function () {
  'use strict';
  var SW = window.SW || {}, NR = window.NR;
  var LV = {
    emergency: { n: 'Emergency Warning', c: '#e5202e', r: 4 },
    watch: { n: 'Watch and Act', c: '#ff7a1a', r: 3 },
    advice: { n: 'Advice', c: '#f2c200', r: 2 },
    info: { n: 'Information', c: '#3d8bff', r: 1 },
    safe: { n: 'All clear', c: '#6b7a93', r: 0 }
  };
  var ST = { going: 'Going', monitoring: 'Monitoring', controlled: 'Under control', safe: 'Safe' };
  var TY = { fire: 'Fire', burn: 'Planned burn', smoke: 'Smoke', road: 'Road closure', other: 'Other' };
  var RATE = { 'no rating': { n: 'No rating', r: 0 }, moderate: { n: 'Moderate', r: 1 }, high: { n: 'High', r: 2 }, extreme: { n: 'Extreme', r: 3 }, catastrophic: { n: 'Catastrophic', r: 4 } };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var safeUrl = function (u) { try { var x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } };
  var inVic = function (la, lo) { return isFinite(la) && isFinite(lo) && la > -39.5 && la < -33.9 && lo > 140.8 && lo < 150.2; };
  function ago(t) {
    var s = (Date.now() - new Date(t).getTime()) / 1000; if (!isFinite(s)) return '';
    if (s < 90) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago';
  }
  function dist(a, b, c, d) { var R = 6371, t = Math.PI / 180, x = (c - a) * t, y = (d - b) * t, h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * t) * Math.cos(c * t) * Math.sin(y / 2) * Math.sin(y / 2); return 2 * R * Math.asin(Math.sqrt(h)); }
  function get(file) { return NR && NR.getJSON ? NR.getJSON(SW.newsBranch, file) : Promise.reject(new Error('no loader')); }

  /* ---------- data ---------- */
  function norm(i, official) {
    var la = +i.lat, lo = +i.lon;
    return {
      id: String(i.id || ''), title: String(i.title || 'Incident').slice(0, 140), type: TY[i.type] ? i.type : 'other', level: LV[i.level] ? i.level : 'info', status: ST[i.status] ? i.status : 'monitoring',
      lat: la, lon: lo, ok: inVic(la, lo), location: String(i.location || '').slice(0, 100), size: String(i.size || '').slice(0, 60), text: String(i.text || '').slice(0, 1500),
      source: String(i.source || '').slice(0, 100), sourceUrl: safeUrl(i.sourceUrl), created: i.created || i.updated || '', updated: i.updated || i.created || '',
      shape: Array.isArray(i.shape) ? i.shape.slice(0, 3).map(function (r) { return Array.isArray(r) ? r.filter(function (q) { return Array.isArray(q) && inVic(+q[0], +q[1]); }) : []; }).filter(function (r) { return r.length > 3; }) : [], history: Array.isArray(i.history) ? i.history.slice(0, 40) : [], verifiedBy: i.verifiedBy ? String(i.verifiedBy).slice(0, 60) : '', verifiedAt: i.verifiedAt || '', published: i.published !== false, official: !!official
    };
  }
  function loadIncidents() {
    var jobs = [get('incidents.json').then(function (d) { return { upd: d && d.updated, items: ((d && d.items) || []).filter(function (x) { return x && x.published !== false; }).map(function (x) { return norm(x, false); }) }; }, function () { return { upd: '', items: [], none: true }; })];
    if (SW.feedEnabled && SW.commentsApi) {
      jobs.push(fetch(SW.commentsApi.replace(/\/$/, '') + '/incidents').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
        return { feed: true, upd: j.fetched, items: (j.incidents || []).map(function (x, n) { return norm({ id: 'feed-' + n, title: x.title, type: /burn/i.test(x.title + x.category) ? 'burn' : /fire|smoke/i.test(x.title + x.category) ? 'fire' : 'other', level: /emergency/i.test(x.level) ? 'emergency' : /watch/i.test(x.level) ? 'watch' : /advice/i.test(x.level) ? 'advice' : 'info', lat: x.lat, lon: x.lon, location: x.location, shape: x.shape, text: x.text || x.title, source: 'VicEmergency (Emergency Management Victoria)', sourceUrl: 'https://www.emergency.vic.gov.au/', updated: x.updated }, true); }) };
      }, function () { return { feed: true, items: [], failed: true }; }));
    }
    return Promise.all(jobs).then(function (a) {
      var items = [], upd = '', feed = null; a.forEach(function (r) { items = items.concat(r.items); if (r.upd && (!upd || r.upd > upd)) upd = r.upd; if (r.feed) feed = r; });
      return { items: items, updated: upd, feed: feed, none: !!a[0].none };
    });
  }
  function active(i) { return i.status === 'going' || i.status === 'monitoring' || i.level === 'emergency' || i.level === 'watch'; }
  function sortIt(a, b) { return (LV[b.level].r - LV[a.level].r) || String(b.updated).localeCompare(String(a.updated)); }

  /* ---------- map engines ---------- */
  var LF = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/', lfQ = null;
  function leaflet() {
    if (window.L && L.map) return Promise.resolve(); if (lfQ) return lfQ;
    return (lfQ = new Promise(function (ok, no) {
      var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = LF + 'leaflet.min.css'; document.head.appendChild(c);
      var s = document.createElement('script'); s.src = LF + 'leaflet.min.js'; s.onload = function () { window.L && L.map ? ok() : no(); }; s.onerror = no; document.head.appendChild(s);
      setTimeout(no, 9000);
    }));
  }
  function pinHTML(i) { return '<span class="fw-pin lv-' + i.level + (i.status === 'going' && i.level !== 'info' ? ' live' : '') + ' ty-' + i.type + '"><i></i></span>'; }

  function leafletEngine(el, opt, pick) {
    var map = L.map(el, { zoomControl: true, scrollWheelZoom: !!opt.wheel, minZoom: 6, maxZoom: 17, maxBounds: [[-41.5, 138], [-32, 153]], attributionControl: true }).setView([-37.0, 145.2], opt.zoom || 7);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(map);
    var g = L.layerGroup().addTo(map), ms = {}, me = null;
    return {
      kind: 'tiles',
      set: function (items, sel) {
        g.clearLayers(); ms = {};
        items.forEach(function (i) { (i.shape || []).forEach(function (r) { var pg = L.polygon(r, { color: LV[i.level].c, weight: 2, opacity: .9, fillColor: LV[i.level].c, fillOpacity: .16, interactive: true }); pg.on('click', function () { pick(i.id, true); }); pg.addTo(g); }); });
        items.forEach(function (i) {
          if (!i.ok) return; var m = L.marker([i.lat, i.lon], { icon: L.divIcon({ className: 'fw-ic', html: pinHTML(i), iconSize: [34, 34], iconAnchor: [17, 17] }), title: i.title, keyboard: true, riseOnHover: true, zIndexOffset: LV[i.level].r * 100 });
          m.on('click', function () { pick(i.id, true); }); m.addTo(g); ms[i.id] = m;
        });
      },
      focus: function (i) { if (i && i.ok) map.flyTo([i.lat, i.lon], Math.max(map.getZoom(), 10), { duration: .6 }); },
      fit: function (items) { var p = items.filter(function (i) { return i.ok; }).map(function (i) { return [i.lat, i.lon]; }); if (p.length > 1) map.fitBounds(p, { padding: [40, 40], maxZoom: 9 }); else if (p.length) map.setView(p[0], 9); else map.setView([-37.0, 145.2], opt.zoom || 7); },
      you: function (la, lo) { if (me) map.removeLayer(me); me = L.circleMarker([la, lo], { radius: 8, color: '#fff', weight: 3, fillColor: '#3d8bff', fillOpacity: 1 }).addTo(map); map.flyTo([la, lo], 9, { duration: .6 }); },
      size: function () { map.invalidateSize(); }, wheel: function (on) { on ? map.scrollWheelZoom.enable() : map.scrollWheelZoom.disable(); }
    };
  }

  function svgEngine(el, opt, pick) {
    var W = 980, kx = 900 / 9.2, ky = kx * 1.25, H = 5.4 * ky, NS = 'http://www.w3.org/2000/svg';
    var P = function (lo, la) { return [(lo - 140.5) * kx, (-33.9 - la) * ky]; };
    var vb = { x: 0, y: 0, w: W, h: H }, base = { w: W, h: H };
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'fw-svg'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Outline map of Victoria with incident markers');
    var poly = (window.FW_VIC || []).map(function (p) { var q = P(p[0], p[1]); return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ');
    svg.innerHTML = '<defs><pattern id="fwg" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="currentColor" stroke-opacity=".07"/></pattern></defs><rect x="-300" y="-300" width="1500" height="1300" fill="url(#fwg)"/><polygon class="fw-land" points="' + poly + '"/>';
    var gp = document.createElementNS(NS, 'g'), gi = document.createElementNS(NS, 'g'); svg.appendChild(gp); svg.appendChild(gi);
    (window.FW_PLACES || []).filter(function (p) { return /^(Melbourne|Geelong|Ballarat|Bendigo|Shepparton|Mildura|Warrnambool|Traralgon|Bairnsdale|Wodonga|Horsham|Portland|Swan Hill|Mallacoota|Mount Hotham)$/.test(p[0]); }).forEach(function (p) {
      var q = P(p[2], p[1]), t = document.createElementNS(NS, 'g'); t.setAttribute('class', 'fw-town'); t.innerHTML = '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="3"/><text x="' + (q[0] + 7).toFixed(1) + '" y="' + (q[1] + 4).toFixed(1) + '">' + esc(p[0]) + '</text>'; gp.appendChild(t);
    });
    el.appendChild(svg); var note = document.createElement('p'); note.className = 'fw-note'; note.textContent = 'Street map unavailable. Showing the outline of Victoria.'; el.appendChild(note);
    var ctl = document.createElement('div'); ctl.className = 'fw-zoom'; ctl.innerHTML = '<button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">&minus;</button><button type="button" aria-label="Reset view">&#8962;</button>'; el.appendChild(ctl);
    function apply() { svg.setAttribute('viewBox', [vb.x, vb.y, vb.w, vb.h].map(function (n) { return n.toFixed(1); }).join(' ')); var k = vb.w / base.w; gi.style.setProperty('--k', k.toFixed(3)); gp.style.setProperty('--k', k.toFixed(3)); }
    function zoom(f, cx, cy) { var nw = Math.max(110, Math.min(base.w, vb.w * f)), nh = nw * base.h / base.w; cx = cx == null ? vb.x + vb.w / 2 : cx; cy = cy == null ? vb.y + vb.h / 2 : cy; vb.x = cx - (cx - vb.x) * nw / vb.w; vb.y = cy - (cy - vb.y) * nh / vb.h; vb.w = nw; vb.h = nh; apply(); }
    ctl.children[0].onclick = function () { zoom(.6); }; ctl.children[1].onclick = function () { zoom(1 / .6); }; ctl.children[2].onclick = function () { vb = { x: 0, y: 0, w: W, h: H }; apply(); };
    var drag = null; svg.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('.fw-m')) return; drag = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y }; svg.setPointerCapture(e.pointerId); });
    svg.addEventListener('pointermove', function (e) { if (!drag) return; var r = svg.getBoundingClientRect(), s = vb.w / r.width; vb.x = drag.vx - (e.clientX - drag.x) * s; vb.y = drag.vy - (e.clientY - drag.y) * s; apply(); });
    svg.addEventListener('pointerup', function () { drag = null; });
    if (opt.wheel) svg.addEventListener('wheel', function (e) { e.preventDefault(); var r = svg.getBoundingClientRect(); zoom(e.deltaY < 0 ? .8 : 1.25, vb.x + (e.clientX - r.left) / r.width * vb.w, vb.y + (e.clientY - r.top) / r.height * vb.h); }, { passive: false });
    apply(); var youEl = null;
    return {
      kind: 'outline',
      set: function (items, sel) {
        gi.innerHTML = '';
        items.forEach(function (i) { (i.shape || []).forEach(function (r) { var pl = document.createElementNS(NS, 'polygon'); pl.setAttribute('points', r.map(function (c) { var q = P(c[1], c[0]); return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ')); pl.setAttribute('class', 'fw-poly lv-' + i.level); pl.style.cursor = 'pointer'; pl.addEventListener('click', function () { pick(i.id, true); }); gi.appendChild(pl); }); });
        items.slice().sort(function (a, b) { return LV[a.level].r - LV[b.level].r; }).forEach(function (i) {
          if (!i.ok) return; var q = P(i.lon, i.lat), m = document.createElementNS(NS, 'g'); m.setAttribute('class', 'fw-m lv-' + i.level + (i.status === 'going' ? ' live' : '')); m.setAttribute('tabindex', '0'); m.setAttribute('role', 'button'); m.setAttribute('aria-label', i.title + ', ' + LV[i.level].n);
          m.setAttribute('transform', 'translate(' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + ')'); m.innerHTML = '<g class="fw-s"><circle class="ring" r="18"/><circle class="dot" r="9"/></g>'; m.dataset.id = i.id;
          m.addEventListener('click', function () { pick(i.id, true); }); m.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i.id, true); } }); gi.appendChild(m);
        });
        Array.prototype.forEach.call(gi.children, function (m) { m.classList.toggle('sel', m.dataset.id === sel); });
      },
      focus: function (i) { if (!i || !i.ok) return; var q = P(i.lon, i.lat), nw = Math.min(vb.w, 340), nh = nw * base.h / base.w; vb = { x: q[0] - nw / 2, y: q[1] - nh / 2, w: nw, h: nh }; apply(); Array.prototype.forEach.call(gi.children, function (m) { m.classList.toggle('sel', m.dataset.id === i.id); }); },
      fit: function () { vb = { x: 0, y: 0, w: W, h: H }; apply(); },
      you: function (la, lo) { if (!youEl) { youEl = document.createElementNS(NS, 'circle'); youEl.setAttribute('class', 'fw-you'); svg.appendChild(youEl); } var q = P(lo, la); youEl.setAttribute('cx', q[0]); youEl.setAttribute('cy', q[1]); youEl.setAttribute('r', 7); },
      size: function () { }, wheel: function () { }
    };
  }

  /* ---------- the map app (list, filters, detail) ---------- */
  function mount(root, opt) {
    opt = opt || {}; var S = { items: [], level: 'all', all: false, q: '', sel: null, me: null, eng: null, upd: '' };
    var el = { stage: $('.fw-stage', root), list: $('.fw-list', root), chips: $('.fw-chips', root), q: $('.fw-q', root), near: $('.fw-near', root), det: $('.fw-detail', root), meta: $('.fw-meta', root) || $('.fw-meta'), count: $('.fw-count', root), toggle: $('.fw-all', root), places: $('.fw-places', root) };

    function visible() {
      var q = S.q.trim().toLowerCase();
      return S.items.filter(function (i) { return (S.all || active(i)) && (S.level === 'all' || i.level === S.level) && (!q || (i.title + ' ' + i.location + ' ' + i.text).toLowerCase().indexOf(q) > -1); }).map(function (i) { if (S.me && i.ok) i.km = dist(S.me.lat, S.me.lon, i.lat, i.lon); else i.km = null; return i; }).sort(function (a, b) { return S.me && a.km != null && b.km != null ? a.km - b.km : sortIt(a, b); });
    }
    function chips() {
      var cnt = { all: 0 }; Object.keys(LV).forEach(function (k) { cnt[k] = 0; }); S.items.forEach(function (i) { if (S.all || active(i)) { cnt.all++; cnt[i.level]++; } });
      el.chips.innerHTML = ['all', 'emergency', 'watch', 'advice', 'info'].map(function (k) { return '<button type="button" class="fw-chip' + (k !== 'all' ? ' lv-' + k : '') + '" data-l="' + k + '" aria-pressed="' + (S.level === k) + '">' + (k === 'all' ? 'All' : LV[k].n) + '<b>' + cnt[k] + '</b></button>'; }).join('');
    }
    function row(i) {
      return '<li><button type="button" class="fw-row lv-' + i.level + (S.sel === i.id ? ' on' : '') + '" data-id="' + esc(i.id) + '"><span class="fw-ico lv-' + i.level + '"></span><span class="fw-rt"><b>' + esc(i.title) + '</b><small>' + esc(i.location || TY[i.type]) + (i.km != null ? ' · ' + Math.round(i.km) + ' km away' : '') + '</small></span><span class="fw-rm"><em class="fw-lv lv-' + i.level + '">' + LV[i.level].n + '</em><small>' + esc(ago(i.updated)) + '</small></span></button></li>';
    }
    function render() {
      var v = visible(); chips();
      el.list.innerHTML = v.length ? v.map(row).join('') : '<li class="fw-empty"><b>' + (S.items.length ? 'Nothing matches that filter' : 'No incidents on our map right now') + '</b><span>' + (S.items.length ? 'Try another level or search term.' : 'Our newsroom adds an incident once it is confirmed from an official source. For all current warnings, see VicEmergency.') + '</span><a class="fw-link" href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener">Open VicEmergency</a></li>';
      if (el.count) el.count.textContent = v.length + (v.length === 1 ? ' incident' : ' incidents');
      if (S.eng) S.eng.set(v, S.sel); if (el.toggle) el.toggle.setAttribute('aria-pressed', S.all);
      if (opt.onChange) opt.onChange(S);
    }
    function detail(i) {
      if (!i) { el.det.hidden = true; el.det.innerHTML = ''; root.classList.remove('has-detail'); return; }
      var hist = (i.history || []).slice().sort(function (a, b) { return String(b.t).localeCompare(String(a.t)); }).map(function (h) { return '<li><time>' + esc(h.t ? new Date(h.t).toLocaleString('en-AU', { timeZone: SW.tz || 'Australia/Melbourne', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '') + '</time><span>' + esc(h.text) + '</span></li>'; }).join('');
      var ver = i.verifiedBy ? '<p class="fw-ver"><span aria-hidden="true">&#10003;</span> Checked by StateWatch (' + esc(i.verifiedBy) + (i.verifiedAt ? ', ' + esc(ago(i.verifiedAt)) : '') + ')</p>' : '';
      var src = i.sourceUrl ? '<a href="' + esc(i.sourceUrl) + '" target="_blank" rel="noopener">' + esc(i.source || 'Official source') + '</a>' : esc(i.source || '');
      var link = location.href.split('#')[0] + '#i=' + encodeURIComponent(i.id);
      el.det.innerHTML = '<button type="button" class="fw-x" aria-label="Close details">&times;</button><span class="fw-lv lv-' + i.level + '">' + LV[i.level].n + '</span><h3>' + esc(i.title) + '</h3>' +
        '<dl class="fw-dl"><div><dt>Status</dt><dd>' + ST[i.status] + '</dd></div><div><dt>Type</dt><dd>' + TY[i.type] + '</dd></div>' + (i.location ? '<div><dt>Location</dt><dd>' + esc(i.location) + '</dd></div>' : '') + (i.size ? '<div><dt>Size</dt><dd>' + esc(i.size) + '</dd></div>' : '') + '<div><dt>Updated</dt><dd>' + esc(ago(i.updated)) + '</dd></div></dl>' +
        (i.text ? '<p class="fw-txt">' + esc(i.text) + '</p>' : '') + ver + (hist ? '<h4>Timeline</h4><ol class="fw-tl">' + hist + '</ol>' : '') +
        '<p class="fw-src">' + (src ? 'Source: ' + src + '. ' : '') + (i.official ? 'Official data from Emergency Management Victoria (CC BY 3.0 AU).' : '') + '</p>' +
        '<div class="fw-act"><button type="button" class="fw-btn" data-copy="' + esc(link) + '">Copy link</button>' + (i.ok ? '<a class="fw-btn" href="https://www.openstreetmap.org/?mlat=' + i.lat + '&mlon=' + i.lon + '#map=11/' + i.lat + '/' + i.lon + '" target="_blank" rel="noopener">Open in OpenStreetMap</a>' : '') + '<a class="fw-btn pri" href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener">Official warnings</a></div>';
      el.det.hidden = false; root.classList.add('has-detail');
    }
    function pick(id, scroll) {
      var i = S.items.filter(function (x) { return x.id === id; })[0]; S.sel = i ? id : null; detail(i); render();
      if (i && S.eng) S.eng.focus(i); try { history.replaceState(null, '', i ? '#i=' + encodeURIComponent(id) : location.pathname + location.search); } catch (e) { }
      if (i && scroll) { var r = $('.fw-row.on', el.list); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest' }); }
    }
    el.chips.addEventListener('click', function (e) { var b = e.target.closest('[data-l]'); if (!b) return; S.level = b.dataset.l; render(); });
    el.list.addEventListener('click', function (e) { var b = e.target.closest('[data-id]'); if (b) pick(b.dataset.id); });
    el.det.addEventListener('click', function (e) {
      if (e.target.closest('.fw-x')) { pick(null); return; }
      var c = e.target.closest('[data-copy]'); if (c) { var t = c.dataset.copy; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { c.textContent = 'Link copied'; }, function () { window.prompt('Copy this link', t); }); }
    });
    if (el.q) el.q.addEventListener('input', function () {
      S.q = el.q.value; render();
      if (el.places) { var q = S.q.trim().toLowerCase(), hit = q.length > 2 ? (window.FW_PLACES || []).filter(function (p) { return p[0].toLowerCase().indexOf(q) === 0; })[0] : null; el.places.innerHTML = hit ? '<button type="button" class="fw-link" data-place="' + esc(hit[0]) + '">Show incidents near ' + esc(hit[0]) + '</button>' : ''; }
    });
    if (el.places) el.places.addEventListener('click', function (e) { var b = e.target.closest('[data-place]'); if (!b) return; var p = (window.FW_PLACES || []).filter(function (x) { return x[0] === b.dataset.place; })[0]; if (p) { S.me = { lat: p[1], lon: p[2], place: p[0] }; S.q = ''; el.q.value = ''; el.places.innerHTML = ''; render(); if (S.eng) S.eng.you(p[1], p[2]); } });
    if (el.near) el.near.addEventListener('click', function () {
      if (S.me) { S.me = null; el.near.setAttribute('aria-pressed', 'false'); el.near.querySelector('span').textContent = 'Near me'; render(); if (S.eng) S.eng.fit(S.items); return; }
      if (!navigator.geolocation) { el.near.querySelector('span').textContent = 'Location unavailable'; return; }
      el.near.querySelector('span').textContent = 'Locating…';
      navigator.geolocation.getCurrentPosition(function (p) {
        if (!inVic(p.coords.latitude, p.coords.longitude)) { el.near.querySelector('span').textContent = 'You are outside Victoria'; return; }
        S.me = { lat: p.coords.latitude, lon: p.coords.longitude }; el.near.setAttribute('aria-pressed', 'true'); el.near.querySelector('span').textContent = 'Clear location'; render(); if (S.eng) S.eng.you(S.me.lat, S.me.lon);
      }, function () { el.near.querySelector('span').textContent = 'Location blocked'; }, { timeout: 10000, maximumAge: 60000 });
    });
    if (el.toggle) el.toggle.addEventListener('click', function () { S.all = !S.all; render(); });

    function stage() {
      var done = function (e) { S.eng = e; render(); var m = /#i=([^&]+)/.exec(location.hash); if (m) pick(decodeURIComponent(m[1])); else if (S.items.length) e.fit(visible()); e.size && setTimeout(e.size, 250); };
      var pk = function (id, sc) { pick(id, sc); };
      leaflet().then(function () { done(leafletEngine(el.stage, opt, pk)); }, function () { done(svgEngine(el.stage, opt, pk)); });
    }
    function refresh() {
      return loadIncidents().then(function (d) {
        S.items = d.items; S.upd = d.updated;
        if (el.meta) {
          var old = d.updated && (Date.now() - new Date(d.updated).getTime()) > 6 * 3600e3;
          el.meta.innerHTML = d.none ? '<span class="fw-dot"></span>Map data unavailable right now. Use VicEmergency for official warnings.' : '<span class="fw-dot' + (old ? ' old' : '') + '"></span>' + (d.updated ? 'Map last updated ' + esc(ago(d.updated)) + (old ? '. Check official sources for anything newer.' : '.') : 'Updated by the StateWatch newsroom.');
        }
        if (S.eng) { render(); if (S.sel) detail(S.items.filter(function (x) { return x.id === S.sel; })[0]); } else stage();
        if (opt.onData) opt.onData(d);
      });
    }
    refresh().catch(function () { if (!S.eng) stage(); });
    setInterval(function () { if (!document.hidden) refresh().catch(function () { }); }, 60000);
    return { S: S, pick: pick };
  }

  /* ---------- fire danger board ---------- */
  function rkey(t) { var m = /catastrophic|extreme|high|moderate|no rating/i.exec(String(t || '')); return m ? m[0].toLowerCase() : 'no rating'; }
  function danger(root, opt) {
    opt = opt || {};
    get('firedanger.json').then(function (d) { return d && Array.isArray(d.districts) && d.districts.length ? d : Promise.reject(); }).then(function (d) {
      var peakT = 0, peakN = 0, tfb = 0, tfbN = 0;
      d.districts.forEach(function (x) { peakT = Math.max(peakT, RATE[rkey(x.today)].r); peakN = Math.max(peakN, RATE[rkey(x.tomorrow)].r); if (x.tfbToday) tfb++; if (x.tfbTomorrow) tfbN++; });
      var name = function (r) { return Object.keys(RATE).filter(function (k) { return RATE[k].r === r; })[0]; };
      if (opt.summary) opt.summary({ peakToday: RATE[name(peakT)].n, peakTomorrow: RATE[name(peakN)].n, rToday: peakT, rTomorrow: peakN, tfbToday: tfb, tfbTomorrow: tfbN, updated: d.updated });
      if (!root) return;
      var tile = function (x) {
        var t = rkey(x.today), n = rkey(x.tomorrow);
        return '<article class="fw-dist r' + RATE[t].r + '"><h3>' + esc(x.name) + '</h3><div class="fw-dr"><span><small>Today</small><b>' + RATE[t].n + '</b></span><span class="n r' + RATE[n].r + '"><small>Tomorrow</small><b>' + RATE[n].n + '</b></span></div>' +
          ((x.tfbToday || x.tfbTomorrow) ? '<p class="fw-tfb">Total Fire Ban' + (x.tfbToday && x.tfbTomorrow ? ': today and tomorrow' : x.tfbToday ? ': today' : ': tomorrow') + '</p>' : '<p class="fw-tfb none">No Total Fire Ban listed</p>') + '</article>';
      };
      root.innerHTML = '<div class="fw-dgrid">' + d.districts.map(tile).join('') + '</div>' + (d.note ? '<p class="fw-dnote">' + esc(d.note) + '</p>' : '') +
        '<p class="fw-dsrc">Entered by the StateWatch newsroom' + (d.updated ? ' ' + esc(ago(d.updated)) : '') + ' from ' + (safeUrl(d.sourceUrl) ? '<a href="' + esc(safeUrl(d.sourceUrl)) + '" target="_blank" rel="noopener">' + esc(d.source || 'the official source') + '</a>' : esc(d.source || 'the official source')) + '. Ratings and Total Fire Bans are issued by the CFA and the Bureau of Meteorology. Always confirm on the <a href="https://www.cfa.vic.gov.au/warnings-restrictions/total-fire-bans-and-ratings" target="_blank" rel="noopener">CFA website</a>.</p>';
    }, function () {
      if (opt.summary) opt.summary(null);
      if (root) root.innerHTML = '<div class="fw-nodata"><h3>Check today&rsquo;s ratings with the CFA</h3><p>Our fire danger board has not been updated yet. Ratings and Total Fire Bans are issued by the CFA and the Bureau of Meteorology, and they change daily.</p><a class="fw-btn pri" href="https://www.cfa.vic.gov.au/warnings-restrictions/total-fire-bans-and-ratings" target="_blank" rel="noopener">Open CFA fire danger ratings</a></div>';
    });
  }

  window.FW = { LV: LV, ST: ST, TY: TY, RATE: RATE, mount: mount, danger: danger, loadIncidents: loadIncidents, active: active, ago: ago, esc: esc, inVic: inVic };
})();
