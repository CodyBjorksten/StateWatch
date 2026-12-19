/* Bushfire season: home page widgets and the Fire Danger page. Data comes through the StateWatch Worker. */
(function () {
  'use strict';
  var API = (window.SW && SW.commentsApi || '').replace(/\/$/, ''), $ = function (s) { return document.querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(u) { try { var x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } }
  function get(p) { return fetch(API + p).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }); }
  function rating(t) { var m = /catastrophic|extreme|code red|severe|high|moderate|no rating/i.exec(t || ''); return m ? m[0].toLowerCase().replace('code red', 'catastrophic') : ''; }
  var RANK = { catastrophic: 5, extreme: 4, severe: 3, high: 2, moderate: 1, 'no rating': 0 };

  /* ---------- Fire Danger page ---------- */
  var fd = $('#fd-root');
  if (fd) {
    /* CFA feeds are licensed for personal, non-commercial use and must not be edited, so ratings are not republished here: readers are sent to the CFA. */
    var cfa = 'https://www.cfa.vic.gov.au/warnings-restrictions/total-fire-bans-and-ratings';
    fd.innerHTML = '<div class="fd-grid">' +
      '<article class="fx-card fd-card"><span class="fx-k">Today</span><h3>Fire danger ratings</h3><p>Today&rsquo;s and tomorrow&rsquo;s fire danger rating for each of Victoria&rsquo;s nine fire districts.</p><a href="' + cfa + '" target="_blank" rel="noopener">View ratings on the CFA website</a></article>' +
      '<article class="fx-card fd-card"><span class="fx-k">Restrictions</span><h3>Total Fire Bans</h3><p>On a Total Fire Ban day you must not light fires in the open air or do anything likely to start one.</p><a href="' + cfa + '" target="_blank" rel="noopener">Check Total Fire Bans</a></article>' +
      '<article class="fx-card fd-card"><span class="fx-k">Warnings</span><h3>Warnings and incidents</h3><p>Official warnings and advice for current fires and emergencies across Victoria.</p><a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener">Open VicEmergency</a></article></div>' +
      '<p class="pv-src">Fire danger ratings and Total Fire Bans are issued by the <a href="' + cfa + '" target="_blank" rel="noopener">CFA</a>. StateWatch links to the official source so that you always see the current rating exactly as the CFA publishes it. In an emergency call 000.</p>';
  }

  /* ---------- Home page ---------- */

  /* Active coverage on the Live Fires page (published by the Desk) */
  var fl = $('#fires-live');
  if (fl && window.NR) {
    var lastSig = '';
    var paint = function () {
      NR.live('general').then(function (d) {
        var ev = d && d.event, f = ev && ev.fire;
        var sig = JSON.stringify(d && [ev, d.posts]);
        if (sig === lastSig) return; lastSig = sig;
        var none = $('#fires-none'); if (none) none.hidden = !!(ev && ev.status !== 'ended');
        if (!ev || ev.status === 'ended') { fl.innerHTML = ''; return; }
        var cls = { 'Advice': 'ad', 'Watch and Act': 'wa', 'Emergency Warning': 'em' }[f && f.level] || '';
        var u = f && safeUrl(f.url);
        var strip = f ? '<div class="fstrip">' + (f.level ? '<span class="flv ' + cls + '">' + esc(f.level) + '</span>' : '') + (f.name ? '<strong class="fnm">' + esc(f.name) + '</strong>' : '') + '<div class="fbits">' + [['Location', f.location], ['Status', f.status], ['Size', f.size]].filter(function (x) { return x[1]; }).map(function (x) { return '<div><small>' + x[0] + '</small><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div><p class="f000">In an emergency call <b>000</b>.' + (u ? ' <a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">Official warning</a>' : '') + '</p></div>' : '';
        var posts = (d.posts || []).slice().sort(function (a, b) { return new Date(b.time) - new Date(a.time); }).slice(0, 5).map(function (p) {
          return '<article class="fx-card" style="margin-top:12px"><span class="fx-k">' + esc(NR.time(p.time)) + ' &middot; ' + esc(NR.ago(p.time)) + '</span>' + (p.headline ? '<h3>' + esc(p.headline) + '</h3>' : '') + '<div class="fl-body">' + NR.md(p.body || '') + '</div></article>';
        }).join('');
        fl.innerHTML = '<div class="pv-head"><h2>Active bushfire: live coverage</h2><p>' + esc(ev.title) + '</p></div>' + strip + (ev.summary ? '<p class="wl-lead">' + esc(ev.summary) + '</p>' : '') + posts + '<p class="pv-src"><a href="live.html">Open the full live coverage</a>. Information is relayed from official sources and can change quickly. Always check the official warning.</p>';
      });
    };
    paint(); setInterval(function () { if (!document.hidden) paint(); }, 20000);
  }

  if (!$('.fx-home')) return;
  var tz = (window.SW && SW.tz) || 'Australia/Melbourne', clk = $('#px-clock'), dt = $('#px-date');
  function tick() { var d = new Date(); try { clk.textContent = d.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: tz }); dt.textContent = d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }); } catch (e) { } }
  tick(); setInterval(tick, 1000);
  function stats(inc) {
    var list = (inc && inc.incidents) || [], fires = list.filter(function (x) { return /fire|burn|smoke|blaze/i.test(x.category + ' ' + x.title); }), warn = list.filter(function (x) { return x.level; }), em = list.filter(function (x) { return /emergency|evacuate/i.test(x.level || ''); });
    var cards = inc ? [[fires.length, 'Fire incidents listed', 'fire'], [warn.length, 'With a warning level', 'warn'], [em.length, 'Emergency Warnings', 'fire'], [list.length, 'All emergency incidents', '']] : [];
    $('#hm-stats').innerHTML = cards.map(function (a) { return '<a class="lv-stat ' + a[2] + '" href="fires/"><b>' + a[0] + '</b><span>' + a[1] + '</span></a>'; }).join('');
    $('#hm-fires').textContent = inc ? fires.length + ' listed' : 'Coverage';
  }
  stats(null); /* live incident feed paused pending VicEmergency third-party licensing */
  /* live coverage + updates (published by the Desk) */
  function onair() {
    if (!window.NR) return;
    NR.live('general').then(function (g) {
      var ev = g && g.event && g.event.status !== 'ended' ? g.event : null, chip = $('#px-live'), live = !!ev && ev.status === 'live';
      chip.classList.toggle('on', live); chip.querySelector('b').textContent = ev ? (live ? 'On air' : 'Paused') : 'Off air';
      var bar = $('#hm-onair'); bar.hidden = !ev; if (ev) $('#hm-onair-t').textContent = ev.title || 'Live coverage';
    });
    NR.stories().then(function (all) {
      all = (all || []).slice().sort(function (a, b) { return new Date(b.published || 0) - new Date(a.published || 0); }).slice(0, 4);
      var box = $('#hm-upd'); box.hidden = !all.length; if (!all.length) return;
      $('#hm-list').innerHTML = all.map(function (s, i) { return '<li><a class="px-row in" href="story.html?id=' + encodeURIComponent(s.id) + '"><span class="n">' + String(i + 1).padStart(2, '0') + '</span><span class="s">' + esc(SW.secLabel(s.section)) + '</span><span class="t">' + esc(s.title) + '</span><span class="m">' + esc(NR.ago(s.published)) + '</span></a></li>'; }).join('');
    });
  }
  onair(); setInterval(function () { if (!document.hidden) { onair(); } }, 30000);
})();
