/* Live status pages: Public Transport (departures, nearby stops map, disruptions) and Incidents (map + list).
   Data comes through the StateWatch Worker. Maps use Leaflet with OpenStreetMap tiles. */
(function () {
  'use strict';
  var API = (window.SW && SW.commentsApi || '').replace(/\/$/, '');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(u) { try { var x = new URL(u, 'https://www.ptv.vic.gov.au'); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } }
  function tm(iso) { try { return new Intl.DateTimeFormat('en-AU', { hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' }).format(new Date(iso)); } catch (e) { return ''; } }
  function ago(iso) { var t = new Date(iso); if (isNaN(t)) return iso ? String(iso).slice(0, 40) : ''; var m = Math.round((Date.now() - t) / 60000); return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' }).format(t); }
  function get(p) { return fetch(API + p).then(function (r) { if (r.status === 503) { var e = new Error('off'); e.off = true; throw e; } if (!r.ok) throw new Error('http ' + r.status); return r.json(); }); }

  /* ---------- map helper (Leaflet loaded on demand) ---------- */
  var LF = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/', lfQ = null;
  function leaflet() {
    if (window.L && L.map) return Promise.resolve();
    if (lfQ) return lfQ;
    lfQ = new Promise(function (ok, no) {
      var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = LF + 'leaflet.min.css'; document.head.appendChild(c);
      var s = document.createElement('script'); s.src = LF + 'leaflet.min.js'; s.onload = function () { window.L && L.map ? ok() : no(); }; s.onerror = no; document.head.appendChild(s);
    });
    return lfQ;
  }
  function makeMap(el, center, zoom) {
    var m = L.map(el, { zoomControl: true, scrollWheelZoom: false, attributionControl: true, minZoom: 6, maxZoom: 18 }).setView(center, zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(m);
    m.on('focus click', function () { m.scrollWheelZoom.enable(); });
    m.on('blur', function () { m.scrollWheelZoom.disable(); });
    return m;
  }
  function dot(cls, txt) { return L.divIcon({ className: 'mk-wrap', html: '<i class="mk ' + cls + '">' + (txt || '') + '</i>', iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -12] }); }
  var MODES = { 0: 'Train', 1: 'Tram', 2: 'Bus', 3: 'V/Line', 4: 'Night bus' }, MCLS = { 0: 'train', 1: 'tram', 2: 'bus', 3: 'train', 4: 'bus' };

  /* ======================= PUBLIC TRANSPORT ======================= */
  (function () {
    var root = $('#ptv-root'), sec = $('#ptv'); if (!API || !root || !sec) return;
    var stop = null, tab = 'train', dis = null, searchT = null, map = null, nearLayer = null, selMk = null, youMk = null, timer = null;
    try { stop = JSON.parse(localStorage.getItem('sw_ptv_stop') || 'null'); } catch (e) { }
    root.innerHTML =
      '<div class="lv-stats" id="pv-stats" aria-live="polite"></div>' +
      '<div class="lv-split"><div class="lv-map" id="pv-mapbox"><div class="lv-mapel" id="pv-map" role="application" aria-label="Map of nearby stops"></div>' +
      '<div class="lv-maptools"><button type="button" class="lv-btn" id="pv-loc">Stops near me</button><span class="lv-hint" id="pv-mhint">Tap the map to find stops nearby</span></div>' +
      '<div class="lv-legend"><span><i class="mk train"></i>Train</span><span><i class="mk tram"></i>Tram</span><span><i class="mk bus"></i>Bus</span></div></div>' +
      '<aside class="pv-card pv-side" aria-labelledby="pv-dh"><h3 id="pv-dh">Next departures</h3>' +
      '<label class="pv-find"><span class="pv-sr">Search for a station or stop</span><input id="pv-q" type="search" autocomplete="off" placeholder="Search a station, stop or suburb" maxlength="40"></label>' +
      '<ul class="pv-res" id="pv-res" hidden></ul><div id="pv-board"></div></aside></div>' +
      '<div class="pv-card pv-dis" aria-labelledby="pv-xh"><div class="pv-dishead"><h3 id="pv-xh">Service disruptions</h3><div class="pv-tabs" role="tablist" id="pv-tabs"></div></div><div id="pv-dis"><p class="pv-empty">Loading disruptions…</p></div></div>' +
      '<p class="pv-src">Public transport data: Licensed from Public Transport Victoria under a <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">Creative Commons Attribution 4.0 International Licence</a>. Map: &copy; OpenStreetMap contributors. StateWatch Victoria is independent and is not affiliated with or endorsed by PTV. Check ptv.vic.gov.au before you travel.</p>';
    var q = $('#pv-q'), res = $('#pv-res'), board = $('#pv-board');
    function hint() { board.innerHTML = '<p class="pv-empty">Search for a station or stop, or tap a stop on the map, to see what is leaving next.</p>'; }
    function head() { return '<div class="pv-sel"><div><strong>' + esc(stop.name) + '</strong><small>' + esc(MODES[stop.type] || '') + (stop.suburb ? ' · ' + esc(stop.suburb) : '') + '</small></div><button type="button" class="pv-clear" id="pv-clear">Change</button></div>'; }
    function bindClear() { var b = $('#pv-clear'); if (b) b.onclick = function () { stop = null; try { localStorage.removeItem('sw_ptv_stop'); } catch (e) { } if (selMk && map) { map.removeLayer(selMk); selMk = null; } hint(); q.value = ''; q.focus(); }; }
    function drawBoard(d) {
      var now = d.now ? new Date(d.now).getTime() : Date.now();
      if (!d.departures.length) { board.innerHTML = head() + '<p class="pv-empty">No upcoming departures listed for this stop right now.</p>'; return; }
      board.innerHTML = head() + '<ul class="pv-deps">' + d.departures.map(function (x) {
        var t = new Date(x.est || x.sched).getTime(), min = Math.round((t - now) / 60000), late = x.est && (new Date(x.est) - new Date(x.sched)) > 90000;
        var when = x.cancelled ? '<b class="pv-x">Cancelled</b>' : min <= 0 ? '<b class="pv-now">Now</b>' : '<b>' + min + '<small> min</small></b>';
        return '<li' + (x.cancelled ? ' class="cx"' : '') + '><span class="pv-r">' + esc(x.route || '') + '</span><span class="pv-to"><strong>' + esc(x.to || x.routeName || '') + '</strong><small>' + (x.platform ? 'Platform ' + esc(x.platform) + ' · ' : '') + esc(tm(x.est || x.sched)) + ' · ' + (x.est ? (late ? 'Running late' : 'Live') : 'Scheduled') + '</small></span><span class="pv-w">' + when + '</span></li>';
      }).join('') + '</ul>';
    }
    function loadBoard() {
      if (!stop) return;
      get('/ptv/departures?stop=' + stop.id + '&type=' + stop.type).then(drawBoard).then(bindClear).catch(function () { board.innerHTML = head() + '<p class="pv-empty">Departures could not be loaded. Try again shortly.</p>'; bindClear(); });
    }
    function pick(s, fly) {
      stop = s; try { localStorage.setItem('sw_ptv_stop', JSON.stringify(s)); } catch (e) { }
      res.hidden = true; q.value = ''; board.innerHTML = head() + '<p class="pv-empty">Loading…</p>'; loadBoard();
      if (map && s.lat && s.lon) { if (selMk) map.removeLayer(selMk); selMk = L.marker([s.lat, s.lon], { icon: dot('sel ' + (MCLS[s.type] || 'bus')), zIndexOffset: 900 }).addTo(map); if (fly) map.flyTo([s.lat, s.lon], Math.max(map.getZoom(), 15), { duration: .8 }); }
      if (window.innerWidth < 860) { var a = $('#pv-dh'); if (a && a.scrollIntoView) a.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }
    q.addEventListener('input', function () {
      clearTimeout(searchT); var v = q.value.trim(); if (v.length < 2) { res.hidden = true; return; }
      searchT = setTimeout(function () {
        get('/ptv/search?q=' + encodeURIComponent(v)).then(function (d) {
          res.hidden = false; res.innerHTML = d.stops.length ? d.stops.map(function (s, i) { return '<li><button type="button" data-i="' + i + '"><strong>' + esc(s.name) + '</strong><small>' + esc(MODES[s.type] || '') + (s.suburb ? ' · ' + esc(s.suburb) : '') + '</small></button></li>'; }).join('') : '<li class="pv-none">No stops found. Try the suburb or the station name.</li>';
          res.onclick = function (e) { var b = e.target.closest('button[data-i]'); if (b) pick(d.stops[+b.dataset.i], true); };
        }).catch(function () { });
      }, 280);
    });
    function nearby(lat, lon) {
      $('#pv-mhint').textContent = 'Finding stops…';
      get('/ptv/nearby?lat=' + lat.toFixed(4) + '&lon=' + lon.toFixed(4)).then(function (d) {
        if (!nearLayer) return; nearLayer.clearLayers();
        d.stops.forEach(function (s) {
          if (!s.lat || !s.lon) return;
          L.marker([s.lat, s.lon], { icon: dot(MCLS[s.type] || 'bus'), title: s.name }).on('click', function () { pick(s, false); }).bindTooltip(esc(s.name), { direction: 'top', offset: [0, -10] }).addTo(nearLayer);
        });
        $('#pv-mhint').textContent = d.stops.length ? d.stops.length + ' stops nearby. Tap one for departures.' : 'No stops within 1.5 km. Try another spot.';
      }).catch(function (e) { $('#pv-mhint').textContent = e.off ? 'Stops are not available yet.' : 'Could not load stops. Try again.'; });
    }
    function startMap() {
      leaflet().then(function () {
        map = makeMap($('#pv-map'), stop && stop.lat ? [stop.lat, stop.lon] : [-37.8136, 144.9631], stop && stop.lat ? 15 : 11);
        nearLayer = L.layerGroup().addTo(map);
        map.on('click', function (e) { nearby(e.latlng.lat, e.latlng.lng); });
        $('#pv-loc').onclick = function () {
          if (!navigator.geolocation) { $('#pv-mhint').textContent = 'Your device cannot share its location.'; return; }
          $('#pv-mhint').textContent = 'Finding you…';
          navigator.geolocation.getCurrentPosition(function (p) {
            var la = p.coords.latitude, lo = p.coords.longitude;
            if (!(la > -40 && la < -33 && lo > 140 && lo < 151)) { $('#pv-mhint').textContent = 'You appear to be outside Victoria. Tap the map to pick a spot.'; return; }
            if (youMk) map.removeLayer(youMk); youMk = L.marker([la, lo], { icon: dot('you'), interactive: false }).addTo(map); map.flyTo([la, lo], 15, { duration: .8 }); nearby(la, lo);
          }, function () { $('#pv-mhint').textContent = 'Location was blocked. Tap the map to pick a spot instead.'; }, { timeout: 10000, maximumAge: 60000 });
        };
        if (stop && stop.lat) { selMk = L.marker([stop.lat, stop.lon], { icon: dot('sel ' + (MCLS[stop.type] || 'bus')), zIndexOffset: 900 }).addTo(map); nearby(stop.lat, stop.lon); }
        setTimeout(function () { map.invalidateSize(); }, 200);
      }).catch(function () { $('#pv-mapbox').innerHTML = '<div class="lv-fail">The map could not be loaded just now. You can still search for a stop.</div>'; });
    }
    function drawStats() {
      var n = function (k) { return (dis[k] || []).length; };
      $('#pv-stats').innerHTML = [['Train disruptions', n('train'), 'train'], ['Tram disruptions', n('tram'), 'tram'], ['Bus disruptions', n('bus'), 'bus']].map(function (a) { return '<div class="lv-stat ' + a[2] + '"><b>' + a[1] + '</b><span>' + a[0] + '</span></div>'; }).join('');
    }
    function drawDis() {
      var tabs = $('#pv-tabs'), L2 = { train: 'Trains', tram: 'Trams', bus: 'Buses' };
      tabs.innerHTML = Object.keys(L2).map(function (k) { var c = (dis[k] || []).length; return '<button type="button" role="tab" aria-selected="' + (k === tab) + '" data-k="' + k + '">' + L2[k] + (c ? ' <em>' + c + '</em>' : '') + '</button>'; }).join('');
      tabs.onclick = function (e) { var b = e.target.closest('button[data-k]'); if (b) { tab = b.dataset.k; drawDis(); } };
      var list = dis[tab] || [], box = $('#pv-dis');
      box.innerHTML = list.length ? '<ul class="pv-list cols">' + list.map(function (x) {
        var u = safeUrl(x.url);
        return '<li><strong>' + esc(x.title) + '</strong>' + (x.routes && x.routes.length ? '<small class="pv-rt">' + x.routes.map(esc).join(' · ') + '</small>' : '') + (x.desc ? '<p>' + esc(x.desc) + '</p>' : '') + '<small>' + esc(x.updated ? 'Updated ' + ago(x.updated) : '') + (u ? (x.updated ? ' · ' : '') + '<a href="' + esc(u) + '" target="_blank" rel="noopener">Details on PTV</a>' : '') + '</small></li>';
      }).join('') + '</ul>' : '<p class="pv-empty">No current disruptions listed for this mode.</p>';
    }
    function loadDis() { get('/ptv/disruptions').then(function (d) { dis = d; drawStats(); drawDis(); }).catch(function () { }); }
    get('/ptv/disruptions').then(function (d) {
      dis = d; drawStats(); drawDis(); startMap();
      if (stop) { board.innerHTML = head() + '<p class="pv-empty">Loading…</p>'; loadBoard(); } else hint();
      timer = setInterval(function () { if (!document.hidden) loadBoard(); }, 30000); setInterval(function () { if (!document.hidden) loadDis(); }, 120000);
      if (window.SWT && SWT.event) SWT.event('ptv_view');
    }).catch(function (e) {
      var why = e && e.off ? 'Live departures, disruptions and the stops map are being switched on and will appear here shortly.' : 'Live departures and disruptions could not be loaded just now.';
      root.innerHTML = '<div class="pv-card"><h3>Travel status</h3><p class="pv-empty">' + why + ' In the meantime, check the official <a href="https://www.ptv.vic.gov.au/disruptions/disruptions-information/" target="_blank" rel="noopener">PTV disruptions page</a> before you travel.</p></div>';
    });
  })();

  /* ============================ INCIDENTS ============================ */
  (function () {
    var root = $('#inc-root'), sec = $('#inc'); if (!API || !root || !sec) return;
    var cat = 'All', catInit = false, data = null, map = null, layer = null, markers = [], mapOk = false;
    var ICON = function (x) { var t = (x.category + ' ' + x.title).toLowerCase(); return /fire|burn|smoke|blaze/.test(t) ? 'fire' : /flood|storm|rain|wind|tree|weather|hail/.test(t) ? 'wx' : /crash|rescue|road|accident|vehicle|collision/.test(t) ? 'road' : 'other'; };
    var LV = function (l) { return /emergency|evacuate/i.test(l) ? 'em' : /watch/i.test(l) ? 'wa' : 'ad'; };
    root.innerHTML = '<div class="lv-stats" id="inc-stats" aria-live="polite"></div><div class="lv-tools"><div class="pv-tabs" id="inc-tabs" role="tablist"></div></div>' +
      '<div class="lv-split inc-split"><div class="lv-map" id="inc-mapbox"><div class="lv-mapel" id="inc-map" role="application" aria-label="Map of current incidents"></div><div class="lv-legend"><span><i class="mk fire"></i>Fire</span><span><i class="mk road"></i>Crash or rescue</span><span><i class="mk wx"></i>Weather</span><span><i class="mk other"></i>Other</span></div></div>' +
      '<div class="pv-card inc-side"><div id="inc-list"></div><p class="pv-empty" id="inc-meta"></p></div></div>' +
      '<p class="pv-src">Incident information is shown as published by VicEmergency and can change quickly. It is not a warning service and may be incomplete. In an emergency call <strong>000</strong>. For warnings and advice go to <a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener">VicEmergency</a> or the <a href="https://www.cfa.vic.gov.au/" target="_blank" rel="noopener">CFA</a>.</p>' +
      '<p class="pv-src" id="inc-cred">Source: State of Victoria (Emergency Management Victoria), VicEmergency emergency data, licensed under <a href="https://creativecommons.org/licenses/by/3.0/au/" target="_blank" rel="noopener">Creative Commons Attribution 3.0 Australia</a>. See the <a href="https://www.emv.vic.gov.au/responsibilities/victorias-warning-system/emergency-data" target="_blank" rel="noopener">Emergency data notice</a>. Data is provided as is. Map: &copy; OpenStreetMap contributors.</p>';
    function visible() { return data.incidents.filter(function (x) { return cat === 'All' || x.category === cat; }); }
    function drawMap(list) {
      if (!mapOk) return; layer.clearLayers(); markers = []; var pts = [];
      list.forEach(function (x, i) {
        if (x.lat == null) return; pts.push([x.lat, x.lon]);
        var m = L.marker([x.lat, x.lon], { icon: dot(ICON(x) + (x.level ? ' lv-' + LV(x.level) : '')), title: x.title }).bindPopup('<strong>' + esc(x.title || x.category) + '</strong><br>' + esc([x.category, x.status].filter(Boolean).join(' · ')) + (x.location ? '<br>' + esc(x.location) : '')).addTo(layer);
        m.on('click', function () { var li = $('#inc-list li[data-i="' + i + '"]'); if (li) { li.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); li.classList.add('hl'); setTimeout(function () { li.classList.remove('hl'); }, 1800); } });
        markers[i] = m;
      });
      if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.15), { maxZoom: 11, animate: false });
    }
    function draw() {
      var cats = ['All']; data.incidents.forEach(function (x) { if (x.category && cats.indexOf(x.category) < 0) cats.push(x.category); });
      if (!catInit) { catInit = true; var fc = cats.filter(function (c) { return /fire/i.test(c); })[0]; if (fc) cat = fc; }
      if (cats.indexOf(cat) < 0) cat = 'All';
      var fires = data.incidents.filter(function (x) { return ICON(x) === 'fire'; }).length, warns = data.incidents.filter(function (x) { return x.level; }).length;
      $('#inc-stats').innerHTML = [[data.incidents.length, 'Current incidents', ''], [fires, 'Fires', 'fire'], [warns, 'With a warning level', 'warn'], ['<span class="sm">' + esc(ago(data.fetched)) + '</span>', 'Feed checked', '']].map(function (a) { return '<div class="lv-stat ' + a[2] + '"><b>' + a[0] + '</b><span>' + a[1] + '</span></div>'; }).join('');
      var tabs = $('#inc-tabs'); tabs.innerHTML = cats.slice(0, 9).map(function (c) { var n = c === 'All' ? data.incidents.length : data.incidents.filter(function (x) { return x.category === c; }).length; return '<button type="button" role="tab" aria-selected="' + (c === cat) + '" data-c="' + esc(c) + '">' + esc(c) + ' <em>' + n + '</em></button>'; }).join('');
      tabs.onclick = function (e) { var b = e.target.closest('button[data-c]'); if (b) { cat = b.dataset.c; draw(); } };
      var list = visible();
      $('#inc-list').innerHTML = list.length ? '<ul class="pv-list inc">' + list.map(function (x, i) {
        return '<li data-i="' + i + '" class="k-' + ICON(x) + '"' + (x.lat != null ? ' tabindex="0" role="button" aria-label="Show on map"' : '') + '><strong>' + esc(x.title || x.category) + '</strong>' + (x.level ? '<span class="lvb ' + LV(x.level) + '">' + esc(x.level) + '</span>' : '') + '<small class="pv-rt">' + esc([x.category, x.status].filter(Boolean).join(' · ')) + '</small>' + (x.location ? '<p>' + esc(x.location) + '</p>' : '') + '<small>' + esc([x.source, x.size, x.updated ? 'Updated ' + ago(x.updated) : ''].filter(Boolean).join(' · ')) + '</small></li>';
      }).join('') + '</ul>' : '<p class="pv-empty">Nothing listed in this category in the feed right now.</p>';
      $('#inc-list').onclick = $('#inc-list').onkeydown = function (e) { if (e.type === 'keydown' && e.key !== 'Enter') return; var li = e.target.closest('li[data-i]'); if (!li || !mapOk) return; var m = markers[+li.dataset.i]; if (m) { map.flyTo(m.getLatLng(), Math.max(map.getZoom(), 11), { duration: .7 }); m.openPopup(); if (window.innerWidth < 860) $('#inc-map').scrollIntoView({ behavior: 'smooth', block: 'center' }); } };
      var lu = data.fetched ? new Date(data.fetched) : null; $('#inc-meta').textContent = (lu && !isNaN(lu) ? 'Last updated from the VicEmergency data feed: ' + lu.toLocaleString('en-AU', { timeZone: 'Australia/Melbourne', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }) + ' (Melbourne time). ' : '') + 'Refreshes automatically every minute.';
      drawMap(list);
    }
    function load(first) {
      get('/incidents').then(function (d) { data = d; if (first) { startMap(function () { draw(); }); } else draw(); })
        .catch(function () { if (first) root.innerHTML = '<div class="pv-card"><h3>Live incidents</h3><p class="pv-empty">The live incident list could not be loaded just now. For current incidents and warnings go to <a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener">VicEmergency</a>. In an emergency call 000.</p></div>'; else $('#inc-meta').textContent = 'Could not refresh just now. Showing the last update.'; });
    }
    function startMap(done) {
      leaflet().then(function () { map = makeMap($('#inc-map'), [-36.9, 145.0], 7); layer = L.layerGroup().addTo(map); mapOk = true; setTimeout(function () { map.invalidateSize(); }, 200); done(); })
        .catch(function () { $('#inc-mapbox').innerHTML = '<div class="lv-fail">The map could not be loaded just now. The list still works.</div>'; done(); });
    }
    load(true); setInterval(function () { if (!document.hidden) load(false); }, 60000);
  })();
})();
