/* Home page: Melbourne clock, live-coverage signal, latest stories and a lead headline for each section. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  if (!$('.fx-home') || !window.NR) return;
  var SW = window.SW, esc = NR.esc, tz = SW.tz || 'Australia/Melbourne', clk = $('#px-clock'), dt = $('#px-date');
  function tick() {
    var d = new Date();
    try { clk.textContent = d.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: tz }); dt.textContent = d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz }); } catch (e) { }
  }
  tick(); setInterval(tick, 1000);
  function load() {
    NR.live('general').then(function (g) {
      var ev = g && g.event && g.event.status !== 'ended' ? g.event : null, chip = $('#px-live'), live = !!ev && ev.status === 'live';
      chip.classList.toggle('on', live); chip.querySelector('b').textContent = ev ? (live ? 'On air' : 'Paused') : 'Off air';
      var bar = $('#hm-onair'); bar.hidden = !ev; if (ev) $('#hm-onair-t').textContent = ev.title || 'Live coverage';
    }).catch(function () { });
    NR.stories().then(function (all) {
      all = (all || []).slice().sort(function (a, b) { return new Date(b.published || 0) - new Date(a.published || 0); });
      [['State Politics', '#lead-state'], ['Federal Politics', '#lead-federal']].forEach(function (x) {
        var s = all.filter(function (a) { return a.section === x[0]; })[0], el = $(x[1]); if (el) el.textContent = s ? s.title : '';
      });
      var top = all.slice(0, 6), box = $('#hm-upd'); box.hidden = !top.length; if (!top.length) return;
      $('#hm-list').innerHTML = top.map(function (s, i) {
        return '<li><a class="px-row in" href="story.html?id=' + encodeURIComponent(s.id) + '"><span class="n">' + String(i + 1).padStart(2, '0') + '</span><span class="s">' + esc(SW.secLabel(s.section)) + '</span><h3>' + esc(s.title) + '</h3><time>' + esc(NR.ago(s.published)) + '</time><span class="ar" aria-hidden="true">&rarr;</span></a></li>';
      }).join('');
    }).catch(function () { });
  }
  load(); setInterval(function () { if (!document.hidden) load(); }, 30000);
})();
