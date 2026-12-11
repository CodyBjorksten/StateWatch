/* Homepage status board: pulls the same live data the other pages use. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); }, esc = window.NR.esc, SW = window.SW;
  var RANK = { CATASTROPHIC: 5, EXTREME: 4, HIGH: 3, MODERATE: 2, 'NO RATING': 1 }, COL = { 5: '#c62828', 4: '#f57c00', 3: '#e6b400', 2: '#1f9d55', 1: '#8a94a6' };
  function rk(v) { var u = String(v || '').toUpperCase(); return u.indexOf('CODE RED') > -1 || u.indexOf('CATASTROPHIC') > -1 ? 5 : u.indexOf('EXTREME') > -1 ? 4 : u.indexOf('HIGH') > -1 ? 3 : u.indexOf('MODERATE') > -1 ? 2 : u ? 1 : 0; }
  var NAME = { 5: 'Catastrophic', 4: 'Extreme', 3: 'High', 2: 'Moderate', 1: 'No rating' };
  function load(name) { return SW.getJSON(SW.dataBranch, name).catch(function () { return fetch('data/' + name, { cache: 'no-cache' }).then(function (r) { return r.json(); }); }).catch(function () { return null; }); }
  var tz = SW.tz || 'Australia/Melbourne';
  try { $('#today').textContent = new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }) + ' · Melbourne, Victoria'; } catch (e) { }

  function fire(f) {
    var day = f && f.forecast && f.forecast.days && f.forecast.days[0], t = $('#t-fire');
    if (!day) { $('#f-lvl').textContent = 'Awaiting data'; $('#f-ban').textContent = 'See the CFA for current ratings.'; return; }
    var r = day.rating || {}, names = Object.keys(r), top = 0;
    names.forEach(function (n) { top = Math.max(top, rk(r[n])); });
    var bans = Object.keys(day.tfb || {}).filter(function (n) { return /^yes/i.test(day.tfb[n]); });
    t.style.setProperty('--lvl', COL[top] || COL[1]);
    $('#f-lvl').textContent = (NAME[top] || 'No rating'); $('#f-lvl').dataset.l = String(top);
    $('#f-ban').innerHTML = bans.length ? '<b>' + bans.length + ' of ' + names.length + '</b> districts under a Total Fire Ban' : 'No Total Fire Bans declared';
    if (f.generated) $('#f-upd').textContent = 'Highest rating in Victoria. Updated ' + NR.ago(f.generated) + '. Source: CFA.';
  }
  function inc(f) {
    var list = (f && f.incidents) || [], live = list.filter(function (i) { return i.kind !== 'burn'; }).length, burns = list.length - live;
    $('#i-num').textContent = f ? live : '–'; $('#i-sub').textContent = f ? (live === 1 ? 'incident' : 'incidents') + ' on VicEmergency · ' + burns + ' planned burn' + (burns === 1 ? '' : 's') : 'waiting for data';
  }
  function roads(r) {
    $('#r-num').textContent = r && r.unplanned ? r.unplanned.total : '–';
    $('#r-sub').textContent = r && r.planned ? 'unplanned right now · ' + r.planned.total + ' planned works' : 'waiting for data';
  }
  function when(v) { return v ? NR.ago(v) : ''; }
  function news() {
    Promise.all([NR.live('general'), NR.live('cyber'), NR.stories()]).then(function (r) {
      var evs = [[r[0], ''], [r[1], '?ch=cyber']].filter(function (x) { return x[0] && x[0].event && x[0].event.status !== 'ended'; }), stories = r[2];
      if (evs.length) {
        var ev = evs[0][0].event; $('#t-news').setAttribute('href', 'live.html' + evs[0][1]);
        $('#n-live').innerHTML = '<div class="lv' + (ev.status === 'paused' ? ' paused' : '') + '"><em>' + (ev.status === 'paused' ? 'Paused' : 'Live') + '</em><span>' + esc(ev.title) + '</span></div>' + (ev.summary ? '<p class="tsub">' + esc(NR.plain ? NR.plain(ev.summary).slice(0, 180) : ev.summary) + '</p>' : '');
      }
      var lead = stories[0];
      if (lead) {
        var t = $('#t-lead'); t.setAttribute('href', 'story.html?id=' + encodeURIComponent(lead.id));
        $('#l-kick').textContent = lead.section || 'News'; $('#l-title').textContent = lead.title; $('#l-dek').textContent = lead.standfirst || ''; $('#l-time').textContent = when(lead.published);
        if (NR.safeUrl(lead.image)) { var im = $('#l-img'); im.style.backgroundImage = 'url("' + lead.image.replace(/"/g, '%22') + '")'; im.hidden = false; }
      }
      var l = stories.slice(lead ? 1 : 0, lead ? 5 : 4);
      $('#n-list').innerHTML = l.length ? l.map(function (s) { return '<li><b>' + esc(s.title) + '</b><small>' + esc(s.section || 'News') + ' · ' + esc(when(s.published)) + '</small></li>'; }).join('') : '<li class="muted">' + (lead ? 'More reports will appear here as they are published.' : 'New reports from our Media Team will appear here.') + '</li>';
    });
  }
  function cyber() {
    Promise.all([NR.cyber(), NR.live('cyber')]).then(function (r) {
      var all = (r[0].incidents || []).slice().sort(function (a, b) { return new Date(b.updated || b.date) - new Date(a.updated || a.date); }), act = all.filter(function (i) { return NR.incStatus(i) !== 'resolved'; });
      $('#c-num').textContent = act.length; $('#c-sub').textContent = act.length === 1 ? 'incident being tracked' : 'incidents being tracked';
    });
  }
  function go() { if (document.hidden) return; Promise.all([load('fire.json'), load('roads.json')]).then(function (r) { fire(r[0]); inc(r[0]); roads(r[1]); }); news(); cyber(); }
  go(); setInterval(go, 60000); document.addEventListener('visibilitychange', go);
})();
