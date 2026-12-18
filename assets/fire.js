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
  if (fd && API) {
    get('/firedanger').then(function (d) {
      fd.innerHTML = '<div class="fd-grid">' + d.items.map(function (it) {
        var all = [it.title].concat(it.lines), top = ''; all.forEach(function (l) { var r = rating(l); if ((RANK[r] || 0) > (RANK[top] || -1)) top = r; });
        var u = safeUrl(it.link);
        return '<article class="fx-card fd-card' + (top ? ' r-' + (top === 'catastrophic' ? 'cat' : top === 'extreme' ? 'ext' : top === 'high' || top === 'severe' ? 'high' : 'mod') : '') + '"><span class="fx-k">' + esc(top ? top : 'Forecast') + '</span><h3>' + esc(it.title) + '</h3>' +
          (it.lines.length ? '<ul>' + it.lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : '') + (u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">Details on the CFA website</a>' : '') + '</article>';
      }).join('') + '</div><p class="pv-src">Fire danger ratings and Total Fire Ban information are provided by the <a href="https://www.cfa.vic.gov.au/warnings-restrictions/total-fire-bans-and-ratings" target="_blank" rel="noopener">CFA</a> and are shown as published. Check the CFA or VicEmergency before you make decisions. In an emergency call 000.</p>';
    }).catch(function () {
      fd.innerHTML = '<div class="pv-card"><h3>Fire danger ratings</h3><p class="pv-empty">The forecast could not be loaded just now. See today&rsquo;s official ratings and Total Fire Bans on the <a href="https://www.cfa.vic.gov.au/warnings-restrictions/total-fire-bans-and-ratings" target="_blank" rel="noopener">CFA website</a>.</p></div>';
    });
  }

  /* ---------- Home page ---------- */
  if (!$('.fx-home')) return;
  var tz = (window.SW && SW.tz) || 'Australia/Melbourne', clk = $('#px-clock'), dt = $('#px-date');
  function tick() { var d = new Date(); try { clk.textContent = d.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: tz }); dt.textContent = d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }); } catch (e) { } }
  tick(); setInterval(tick, 1000);
  function stats(inc) {
    var list = (inc && inc.incidents) || [], fires = list.filter(function (x) { return /fire|burn|smoke|blaze/i.test(x.category + ' ' + x.title); }), warn = list.filter(function (x) { return x.level; }), em = list.filter(function (x) { return /emergency|evacuate/i.test(x.level || ''); });
    var cards = inc ? [[fires.length, 'Fire incidents listed', 'fire'], [warn.length, 'With a warning level', 'warn'], [em.length, 'Emergency Warnings', 'fire'], [list.length, 'All emergency incidents', '']] : [];
    $('#hm-stats').innerHTML = cards.map(function (a) { return '<a class="lv-stat ' + a[2] + '" href="fires/"><b>' + a[0] + '</b><span>' + a[1] + '</span></a>'; }).join('');
    $('#hm-fires').textContent = inc ? fires.length + ' listed' : 'View map';
  }
  if (API) get('/incidents').then(stats).catch(function () { stats(null); });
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
  onair(); setInterval(function () { if (!document.hidden) { onair(); if (API) get('/incidents').then(stats).catch(function () { }); } }, 30000);
})();
