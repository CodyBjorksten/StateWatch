/* Desk: fire watch tools. Incident map manager, fire danger board, daily briefing and social composer, shift handover.
   Writes incidents.json, firedanger.json and handover.json on the newsroom branch through the Desk's own GitHub session. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var D = null, FW = window.FW_LV || null;
  var LV = { emergency: 'Emergency Warning', watch: 'Watch and Act', advice: 'Advice', info: 'Information', safe: 'All clear' };
  var ST = { going: 'Going', monitoring: 'Monitoring', controlled: 'Under control', safe: 'Safe' };
  var TY = { fire: 'Fire', burn: 'Planned burn', smoke: 'Smoke', road: 'Road closure', other: 'Other' };
  var RATES = ['No rating', 'Moderate', 'High', 'Extreme', 'Catastrophic'];
  var DISTRICTS = ['Mallee', 'Wimmera', 'South West', 'Northern Country', 'North Central', 'Central', 'North East', 'East Gippsland', 'West and South Gippsland'];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var now = function () { return new Date().toISOString(); };
  var uid = function () { return Math.random().toString(36).slice(2, 8); };
  var who = function () { var e = $('#who'); return (e && e.value || '').trim(); };
  var fmt = function (t) { try { return new Date(t).toLocaleString('en-AU', { timeZone: 'Australia/Melbourne', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
  var st = { inc: [], editing: null, loaded: false };
  var opts = function (o, sel) { return Object.keys(o).map(function (k) { return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(o[k]) + '</option>'; }).join(''); };
  var httpsOk = function (u) { return !u || /^https:\/\//i.test(u); };

  /* ================= incidents ================= */
  function loadInc() {
    return D.readFile('incidents.json').then(function (f) { st.inc = (f.data && f.data.items) || []; st.loaded = true; renderInc(); });
  }
  function levelDot(l) { return '<span class="fx-dot lv-' + l + '"></span>'; }
  function renderInc() {
    var root = $('#fx-inc'); if (!root) return;
    var list = st.inc.slice().sort(function (a, b) { return String(b.updated).localeCompare(String(a.updated)); });
    var e = st.editing ? st.inc.filter(function (x) { return x.id === st.editing; })[0] : null;
    if (st.editing && !e && st.editing !== 'new') st.editing = null;
    var v = e || { level: 'advice', status: 'going', type: 'fire', published: true };
    var places = (window.FW_PLACES || []).map(function (p) { return '<option value="' + esc(p[0]) + '"></option>'; }).join('');
    root.innerHTML =
      '<section class="dcard"><h2>Incidents on the live map</h2><p class="sub">Only add an incident after it is confirmed with the official agency and checked by a second person. Pins appear on the public map as soon as you save.</p>' +
      '<div class="row-btn"><button class="btn primary" type="button" id="fx-new">Add incident</button><button class="btn line" type="button" id="fx-reload">Reload</button><span class="status" id="fx-st" role="status"></span></div>' +
      '<div class="fx-list">' + (list.length ? list.map(function (i) {
        return '<div class="fx-item' + (i.published === false ? ' off' : '') + '">' + levelDot(i.level) + '<div class="fx-t"><b>' + esc(i.title) + '</b><small>' + esc(LV[i.level] || '') + ' · ' + esc(ST[i.status] || '') + ' · ' + esc(i.location || '') + ' · updated ' + esc(fmt(i.updated)) + (i.published === false ? ' · hidden' : '') + (i.verifiedBy ? ' · checked by ' + esc(i.verifiedBy) : ' · NOT verified') + '</small></div><div class="fx-a"><button class="btn line sm" data-e="' + esc(i.id) + '" type="button">Edit</button></div></div>';
      }).join('') : '<p class="sub" style="margin:18px 0 0">No incidents yet. The public map shows “No incidents on our map right now”.</p>') + '</div></section>' +
      (st.editing ? form(v, places) : '');
    $('#fx-new').onclick = function () { st.editing = 'new'; renderInc(); $('#fx-title').focus(); };
    $('#fx-reload').onclick = function () { loadInc().catch(function (x) { say('#fx-st', x.message, 'err'); }); };
    [].forEach.call(root.querySelectorAll('[data-e]'), function (b) { b.onclick = function () { st.editing = b.dataset.e; renderInc(); window.scrollTo({ top: root.querySelector('.fx-form').offsetTop, behavior: 'smooth' }); }; });
    if (st.editing) wireForm(e);
  }
  function say(sel, m, k) { var e = $(sel); if (e) { e.textContent = m; e.className = 'status' + (k ? ' ' + k : ''); } }
  function form(v, places) {
    return '<section class="dcard fx-form"><h2>' + (v.id ? 'Edit incident' : 'New incident') + '</h2>' +
      '<datalist id="fx-places">' + places + '</datalist>' +
      '<label class="f">Headline<small>Say what and where. Example: Grassfire near Wallan</small><input class="in" id="fx-title" maxlength="140" value="' + esc(v.title || '') + '"></label>' +
      '<div class="three"><label class="f">Warning level<select class="in" id="fx-level">' + opts(LV, v.level) + '</select></label><label class="f">Status<select class="in" id="fx-status">' + opts(ST, v.status) + '</select></label><label class="f">Type<select class="in" id="fx-type">' + opts(TY, v.type) + '</select></label></div>' +
      '<div class="two"><label class="f">Nearest town or area<small>Pick a town to fill in the pin position</small><input class="in" id="fx-loc" list="fx-places" maxlength="100" value="' + esc(v.location || '') + '"></label><label class="f">Size or extent (optional)<input class="in" id="fx-size" maxlength="60" value="' + esc(v.size || '') + '" placeholder="e.g. about 40 hectares"></label></div>' +
      '<div class="two"><label class="f">Latitude<input class="in" id="fx-lat" inputmode="decimal" value="' + esc(v.lat == null ? '' : v.lat) + '" placeholder="-37.42"></label><label class="f">Longitude<input class="in" id="fx-lon" inputmode="decimal" value="' + esc(v.lon == null ? '' : v.lon) + '" placeholder="144.98"></label></div>' +
      '<div class="row-btn" style="margin:-6px 0 14px"><button class="btn line sm" type="button" id="fx-here">Use my location</button><span class="status" id="fx-pos"></span></div>' +
      '<label class="f">What people need to know<small>Plain English. What is happening, who is affected, what to do.</small><textarea class="in" id="fx-text" maxlength="1500">' + esc(v.text || '') + '</textarea></label>' +
      '<div class="two"><label class="f">Official source<input class="in" id="fx-src" maxlength="100" value="' + esc(v.source || '') + '" placeholder="e.g. CFA, VicEmergency"></label><label class="f">Link to the source (https)<input class="in" id="fx-url" value="' + esc(v.sourceUrl || '') + '"></label></div>' +
      '<label class="f">Add a timeline update (optional)<small>Shown on the incident with the time. Example: Crews have contained the eastern edge.</small><input class="in" id="fx-hist" maxlength="240"></label>' +
      '<div class="fx-ver"><label><input type="checkbox" id="fx-ver"' + (v.verifiedBy ? ' checked' : '') + '> <b>Verified.</b> I confirmed this with the official agency, and a second newsroom member checked the location and wording.</label>' + (v.verifiedBy ? '<small>Checked by ' + esc(v.verifiedBy) + ' ' + esc(fmt(v.verifiedAt)) + '</small>' : '') + '</div>' +
      '<label class="fx-ver" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="fx-pub"' + (v.published === false ? '' : ' checked') + '> <span>Show on the public map</span></label>' +
      '<div class="row-btn"><button class="btn primary" type="button" id="fx-save">Save incident</button><button class="btn line" type="button" id="fx-cancel">Cancel</button>' + (v.id ? '<button class="btn danger" type="button" id="fx-del">Delete</button>' : '') + '<span class="status" id="fx-fst" role="status"></span></div></section>';
  }
  function wireForm(e) {
    var loc = $('#fx-loc');
    loc.addEventListener('change', function () {
      var p = (window.FW_PLACES || []).filter(function (x) { return x[0].toLowerCase() === loc.value.trim().toLowerCase(); })[0];
      if (p && !$('#fx-lat').value) { $('#fx-lat').value = p[1]; $('#fx-lon').value = p[2]; }
    });
    $('#fx-here').onclick = function () {
      if (!navigator.geolocation) { say('#fx-pos', 'Location is not available in this browser.', 'err'); return; }
      navigator.geolocation.getCurrentPosition(function (p) { $('#fx-lat').value = p.coords.latitude.toFixed(4); $('#fx-lon').value = p.coords.longitude.toFixed(4); say('#fx-pos', 'Position filled in.', 'ok'); }, function () { say('#fx-pos', 'Could not get your location.', 'err'); });
    };
    $('#fx-cancel').onclick = function () { st.editing = null; renderInc(); };
    $('#fx-save').onclick = function () { save(e, this); };
    var del = $('#fx-del'); if (del) del.onclick = function () {
      if (!confirm('Delete this incident? It disappears from the public map. To keep a record, set the status to Safe instead.')) return;
      D.run(del, '#fx-st', function () { return D.mutate('incidents.json', function (d) { d = d || { items: [] }; d.items = (d.items || []).filter(function (x) { return x.id !== e.id; }); d.updated = now(); return d; }, 'Desk: delete incident').then(function (d) { st.inc = d.items; st.editing = null; renderInc(); }); }, 'Deleted');
    };
  }
  function save(e, btn) {
    var g = function (id) { return $(id).value.trim(); };
    var title = g('#fx-title'), la = parseFloat(g('#fx-lat')), lo = parseFloat(g('#fx-lon'));
    var err = !title ? 'Add a headline.' : !(la > -39.5 && la < -33.9 && lo > 140.8 && lo < 150.2) ? 'Latitude and longitude must be inside Victoria. Pick a town or use your location.' : !httpsOk(g('#fx-url')) ? 'The source link must start with https://' : !g('#fx-text') ? 'Add what people need to know.' : '';
    if (err) { say('#fx-fst', err, 'err'); return; }
    if (!who()) { say('#fx-fst', 'Enter your name at the top of the Desk first.', 'err'); return; }
    var ver = $('#fx-ver').checked, t = now();
    D.run(btn, '#fx-st', function () {
      return D.mutate('incidents.json', function (d) {
        d = d || { items: [] }; d.items = d.items || [];
        var cur = e ? d.items.filter(function (x) { return x.id === e.id; })[0] : null;
        var o = cur || { id: 'i' + uid(), created: t, history: [] };
        o.history = o.history || [];
        var h = g('#fx-hist'); if (h) o.history.push({ t: t, text: h });
        else if (cur && (cur.level !== g('#fx-level') || cur.status !== g('#fx-status'))) o.history.push({ t: t, text: 'Now ' + LV[g('#fx-level')] + ', ' + ST[g('#fx-status')].toLowerCase() + '.' });
        else if (!cur) o.history.push({ t: t, text: 'Added to the map.' });
        Object.assign(o, { title: title, level: g('#fx-level'), status: g('#fx-status'), type: g('#fx-type'), location: g('#fx-loc'), size: g('#fx-size'), lat: la, lon: lo, text: g('#fx-text'), source: g('#fx-src'), sourceUrl: g('#fx-url'), published: $('#fx-pub').checked, updated: t });
        if (ver && !o.verifiedBy) { o.verifiedBy = who(); o.verifiedAt = t; } else if (!ver) { delete o.verifiedBy; delete o.verifiedAt; }
        if (!cur) d.items.push(o);
        d.updated = t; return d;
      }, 'Desk: incident ' + title).then(function (d) { st.inc = d.items; st.editing = null; renderInc(); });
    }, 'Saved. The map updates within a minute.');
  }

  /* ================= fire danger ================= */
  function renderDanger(d) {
    var root = $('#fx-danger'); d = d || {};
    var by = {}; (d.districts || []).forEach(function (x) { by[x.name] = x; });
    root.innerHTML = '<section class="dcard"><h2>Fire danger board</h2><p class="sub">Copy today’s and tomorrow’s ratings and any Total Fire Bans from the CFA website. We only record what the CFA has published and always link to it.</p>' +
      '<div class="fx-dgrid">' + DISTRICTS.map(function (n, i) {
        var x = by[n] || {};
        return '<div class="fx-dist"><b>' + esc(n) + '</b><label>Today<select class="in" data-k="today" data-i="' + i + '">' + RATES.map(function (r) { return '<option' + (r === (x.today || 'No rating') ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select></label><label>Tomorrow<select class="in" data-k="tomorrow" data-i="' + i + '">' + RATES.map(function (r) { return '<option' + (r === (x.tomorrow || 'No rating') ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select></label>' +
          '<label class="fx-chk"><input type="checkbox" data-k="tfbToday" data-i="' + i + '"' + (x.tfbToday ? ' checked' : '') + '> Total Fire Ban today</label><label class="fx-chk"><input type="checkbox" data-k="tfbTomorrow" data-i="' + i + '"' + (x.tfbTomorrow ? ' checked' : '') + '> Total Fire Ban tomorrow</label></div>';
      }).join('') + '</div>' +
      '<label class="f" style="margin-top:18px">Note (optional)<small>Shown under the board. Example: Ratings for Wednesday 30 December.</small><input class="in" id="fd-note" maxlength="200" value="' + esc(d.note || '') + '"></label>' +
      '<div class="two"><label class="f">Source name<input class="in" id="fd-src" value="' + esc(d.source || 'CFA') + '"></label><label class="f">Source link (https)<input class="in" id="fd-url" value="' + esc(d.sourceUrl || 'https://www.cfa.vic.gov.au/warnings-restrictions/total-fire-bans-ratings-and-restrictions') + '"></label></div>' +
      '<div class="row-btn"><button class="btn primary" type="button" id="fd-save">Publish ratings</button><button class="btn line" type="button" id="fd-clear">Clear the board</button><span class="status" id="fd-st" role="status"></span></div></section>';
    $('#fd-save').onclick = function () {
      if (!httpsOk($('#fd-url').value.trim())) { say('#fd-st', 'The source link must start with https://', 'err'); return; }
      var rows = DISTRICTS.map(function (n, i) { var g = function (k) { return $('[data-k="' + k + '"][data-i="' + i + '"]', root); }; return { name: n, today: g('today').value, tomorrow: g('tomorrow').value, tfbToday: g('tfbToday').checked, tfbTomorrow: g('tfbTomorrow').checked }; });
      D.run(this, '#fd-st', function () { return D.mutate('firedanger.json', function () { return { updated: now(), updatedBy: who(), note: $('#fd-note').value.trim(), source: $('#fd-src').value.trim() || 'CFA', sourceUrl: $('#fd-url').value.trim(), districts: rows }; }, 'Desk: fire danger ratings'); }, 'Published. The site updates within a minute.');
    };
    $('#fd-clear').onclick = function () {
      if (!confirm('Clear the board? The site will send readers to the CFA until you publish new ratings.')) return;
      D.run(this, '#fd-st', function () { return D.mutate('firedanger.json', function () { return { updated: now(), districts: [] }; }, 'Desk: clear fire danger'); }, 'Cleared');
    };
  }
  function loadDanger() { D.readFile('firedanger.json').then(function (f) { renderDanger(f.data); }).catch(function (e) { $('#fx-danger').innerHTML = '<section class="dcard"><p class="status err">' + esc(e.message) + '</p></section>'; }); }

  /* ================= briefing and social ================= */
  function active() { return st.inc.filter(function (i) { return i.published !== false && i.status !== 'safe'; }).sort(function (a, b) { var r = ['safe', 'info', 'advice', 'watch', 'emergency']; return r.indexOf(b.level) - r.indexOf(a.level); }); }
  function today() { return new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Australia/Melbourne' }); }
  function buildBrief(d) {
    var a = active(), L = [];
    L.push('StateWatch Victoria bushfire briefing, ' + today());
    L.push('');
    var rows = (d && d.districts || []).filter(function (x) { return x.today && x.today !== 'No rating' || x.tomorrow && x.tomorrow !== 'No rating'; });
    if (rows.length) {
      var peak = function (k) { var best = 0; rows.forEach(function (x) { best = Math.max(best, RATES.indexOf(x[k])); }); return RATES[best]; };
      L.push('Fire danger: highest today is ' + peak('today') + ', and ' + peak('tomorrow') + ' tomorrow.');
      rows.filter(function (x) { return RATES.indexOf(x.today) >= 3; }).forEach(function (x) { L.push('- ' + x.name + ': ' + x.today + ' today'); });
      var tfb = rows.filter(function (x) { return x.tfbToday; }).map(function (x) { return x.name; });
      L.push(tfb.length ? 'Total Fire Ban today: ' + tfb.join(', ') + '.' : 'No Total Fire Ban listed for today on our board.');
    } else L.push('Fire danger: check the CFA for today’s ratings.');
    L.push('');
    L.push(a.length ? 'On our map (' + a.length + '):' : 'No confirmed incidents on our map right now.');
    a.forEach(function (i) { L.push('- ' + LV[i.level] + ': ' + i.title + (i.location ? ' (' + i.location + ')' : '') + ', ' + (ST[i.status] || '').toLowerCase() + '. Updated ' + fmt(i.updated) + '.'); });
    L.push('');
    L.push('For official warnings use VicEmergency. In danger call 000.');
    L.push('Live map: https://www.statewatchvictoria.com/map.html');
    return L.join('\n');
  }
  function social(i) {
    var tag = { emergency: 'EMERGENCY WARNING', watch: 'WATCH AND ACT', advice: 'ADVICE', info: 'INFORMATION', safe: 'ALL CLEAR' }[i.level];
    return tag + ': ' + i.title + (i.location ? ' near ' + i.location : '') + '. ' + (i.text || '').split(/(?<=\.)\s/).slice(0, 2).join(' ') + (i.source ? '\nSource: ' + i.source + '.' : '') + '\nOfficial warnings: VicEmergency. In danger call 000.\nMap and timeline: https://www.statewatchvictoria.com/map.html' + (i.id ? '#i=' + i.id : '') + '\n#VicFires';
  }
  function renderBrief(d) {
    var root = $('#fx-brief'), a = active();
    root.innerHTML = '<section class="dcard"><h2>Daily briefing</h2><p class="sub">Built from the incident map and the fire danger board. Check it, then copy it into a post or email.</p><textarea class="in" id="br-t" style="min-height:260px">' + esc(buildBrief(d)) + '</textarea><div class="row-btn"><button class="btn primary" type="button" id="br-copy">Copy briefing</button><span class="status" id="br-st" role="status"></span></div></section>' +
      '<section class="dcard"><h2>Social post for an incident</h2><p class="sub">Pick an incident and copy a ready-to-edit post. It always points to official sources and the map.</p>' +
      (a.length ? '<label class="f">Incident<select class="in" id="so-i">' + a.map(function (i, n) { return '<option value="' + n + '">' + esc(LV[i.level] + ': ' + i.title) + '</option>'; }).join('') + '</select></label><textarea class="in" id="so-t" style="min-height:190px"></textarea><div class="row-btn"><button class="btn primary" type="button" id="so-copy">Copy post</button><span class="status" id="so-st" role="status"></span></div>' : '<p class="sub">No active incidents to post about.</p>') + '</section>';
    var cp = function (sel, st2) { var t = $(sel); t.select(); var ok = false; try { ok = navigator.clipboard ? (navigator.clipboard.writeText(t.value), true) : document.execCommand('copy'); } catch (e) { try { ok = document.execCommand('copy'); } catch (x) { } } say(st2, ok ? 'Copied.' : 'Press Ctrl or Cmd + C to copy.', ok ? 'ok' : ''); };
    $('#br-copy').onclick = function () { cp('#br-t', '#br-st'); };
    if (a.length) { var set = function () { $('#so-t').value = social(a[+$('#so-i').value]); }; $('#so-i').onchange = set; set(); $('#so-copy').onclick = function () { cp('#so-t', '#so-st'); }; }
  }
  function loadBrief() {
    Promise.all([st.loaded ? 0 : loadInc(), D.readFile('firedanger.json')]).then(function (r) { renderBrief(r[1].data); }).catch(function (e) { $('#fx-brief').innerHTML = '<section class="dcard"><p class="status err">' + esc(e.message) + '</p></section>'; });
  }

  /* ================= handover ================= */
  function renderHand(d) {
    var root = $('#fx-hand'), notes = (d && d.notes) || [];
    root.innerHTML = '<section class="dcard"><h2>Shift handover</h2><p class="sub">Notes for the next person on the Desk: what is open, what is waiting on an agency, and what to check.</p>' +
      '<label class="f">New note<textarea class="in" id="ho-t" maxlength="800" style="min-height:100px" placeholder="Example: Waiting for CFA to confirm the Wallan containment line. Call back at 6pm."></textarea></label><div class="row-btn"><button class="btn primary" type="button" id="ho-add">Add note</button><span class="status" id="ho-st" role="status"></span></div>' +
      '<div class="fx-list">' + (notes.length ? notes.slice().reverse().map(function (n) { return '<div class="fx-item' + (n.done ? ' off' : '') + '"><div class="fx-t"><b>' + esc(n.text) + '</b><small>' + esc(n.by || '') + ' · ' + esc(fmt(n.t)) + (n.done ? ' · done' : '') + '</small></div><div class="fx-a"><button class="btn line sm" data-d="' + esc(n.id) + '" type="button">' + (n.done ? 'Reopen' : 'Done') + '</button><button class="btn line sm" data-x="' + esc(n.id) + '" type="button">Remove</button></div></div>'; }).join('') : '<p class="sub" style="margin:18px 0 0">No notes yet.</p>') + '</div></section>';
    var edit = function (btn, fn, msg) { D.run(btn, '#ho-st', function () { return D.mutate('handover.json', function (x) { x = x || { notes: [] }; x.notes = x.notes || []; fn(x); x.updated = now(); return x; }, 'Desk: handover').then(renderHand); }, msg); };
    $('#ho-add').onclick = function () { var t = $('#ho-t').value.trim(); if (!t) { say('#ho-st', 'Write a note first.', 'err'); return; } edit(this, function (x) { x.notes.push({ id: 'n' + uid(), text: t, by: who(), t: now() }); }, 'Added'); };
    [].forEach.call(root.querySelectorAll('[data-d]'), function (b) { b.onclick = function () { edit(b, function (x) { x.notes.forEach(function (n) { if (n.id === b.dataset.d) n.done = !n.done; }); }, 'Updated'); }; });
    [].forEach.call(root.querySelectorAll('[data-x]'), function (b) { b.onclick = function () { edit(b, function (x) { x.notes = x.notes.filter(function (n) { return n.id !== b.dataset.x; }); }, 'Removed'); }; });
  }

  /* ================= hooks ================= */
  function peak(d) { var b = 0; ((d && d.districts) || []).forEach(function (x) { b = Math.max(b, RATES.indexOf(x.today)); }); return RATES[b]; }
  window.SWFire = {
    init: function (desk) { D = desk; },
    onTab: function (n) {
      if (!D) return;
      if (n === 'fire') loadInc().catch(function (e) { $('#fx-inc').innerHTML = '<section class="dcard"><p class="status err">' + esc(e.message) + '</p></section>'; });
      if (n === 'danger') loadDanger();
      if (n === 'brief') loadBrief();
      if (n === 'handover') D.readFile('handover.json').then(function (f) { renderHand(f.data); }).catch(function (e) { $('#fx-hand').innerHTML = '<section class="dcard"><p class="status err">' + esc(e.message) + '</p></section>'; });
    },
    overview: function () {
      var box = $('#ov-fire'); if (!box || !D) return;
      Promise.all([D.readFile('incidents.json'), D.readFile('firedanger.json')]).then(function (r) {
        var items = ((r[0].data && r[0].data.items) || []).filter(function (i) { return i.published !== false && i.status !== 'safe'; }), unv = items.filter(function (i) { return !i.verifiedBy; }).length, em = items.filter(function (i) { return i.level === 'emergency'; }).length;
        var up = r[1].data && r[1].data.updated, stale = !up || (Date.now() - new Date(up)) > 30 * 3600e3;
        box.hidden = false;
        box.innerHTML = '<h2>Fire watch</h2><p class="sub">The state of the public map and fire danger board.</p><div class="kpis"><button type="button" class="kpi' + (em ? ' hot' : '') + '" data-go="fire"><span>Active incidents</span><b>' + items.length + '</b><small>' + (em ? em + ' at Emergency Warning' : unv ? unv + ' not verified yet' : 'All verified') + '</small></button><button type="button" class="kpi' + (stale ? ' hot' : '') + '" data-go="danger"><span>Fire danger today</span><b>' + esc(peak(r[1].data)) + '</b><small>' + (stale ? 'Ratings need updating' : 'Updated ' + esc(fmt(up))) + '</small></button></div>';
      }).catch(function () { });
    }
  };
})();
