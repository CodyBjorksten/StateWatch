/* Home: clock, live-coverage signal, status tiles, latest reports. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  if (!$('#fw-app') || !window.NR || !window.FW) return;
  var SW = window.SW, esc = NR.esc, tz = SW.tz || 'Australia/Melbourne';
  function set(id, t) { var e = $(id); if (e) e.textContent = t; }
  function tick() {
    var d = new Date(), c = $('#px-clock'), dt = $('#px-date');
    try {
      if (c) c.textContent = d.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz });
      if (dt) dt.textContent = d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz });
    } catch (e) { }
  }
  tick(); setInterval(tick, 20000);
  FW.mount($('#fw-app'), { onData: function (d) {
    var n = (d.items || []).filter(FW.active).length;
    set('#st-inc-b', d.none ? 'Unavailable' : String(n));
    set('#st-inc-s', d.none ? 'Use VicEmergency for warnings' : n === 1 ? 'Confirmed incident' : 'Confirmed incidents');
  } });
  var dz = $('#fw-danger');
  FW.danger(dz, { summary: function (s) {
    if (!s) return;
    set('#st-danger-b', s.peakToday); set('#st-danger-s', 'Highest today. Tomorrow: ' + s.peakTomorrow);
    set('#st-tfb-b', s.tfbToday ? s.tfbToday + (s.tfbToday === 1 ? ' district' : ' districts') : 'None listed');
    set('#st-tfb-s', s.tfbTomorrow ? s.tfbTomorrow + ' tomorrow' : 'Declared by the CFA');
  } });
  function load() {
    NR.live('general').then(function (g) {
      var ev = g && g.event && g.event.status !== 'ended' ? g.event : null, live = !!ev && ev.status === 'live';
      set('#st-live-b', ev ? (live ? 'On air' : 'Paused') : 'Off air');
      if (ev) set('#st-live-s', ev.title || 'Live coverage');
      var bar = $('#hm-onair'); if (bar) { bar.hidden = !ev; if (ev) set('#hm-onair-t', ev.title || 'Live coverage'); }
    }).catch(function () { });
    NR.stories().then(function (all) {
      all = (all || []).slice().sort(function (a, b) { return new Date(b.published || 0) - new Date(a.published || 0); });
      var top = all.slice(0, 6), box = $('#hm-upd'); if (!box) return; box.hidden = !top.length; if (!top.length) return;
      $('#hm-list').innerHTML = top.map(function (s) {
        return '<li><a class="px-row in" href="story.html?id=' + encodeURIComponent(s.id) + '"><span class="s">' + esc(SW.secLabel ? SW.secLabel(s.section) : s.section) + '</span><h3>' + esc(s.title) + '</h3><time>' + esc(NR.ago(s.published)) + '</time></a></li>';
      }).join('');
    }).catch(function () { });
  }
  load(); setInterval(function () { if (!document.hidden) load(); }, 30000);
})();
