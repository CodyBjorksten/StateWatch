/* StateWatch front page: lead story, top stories, section blocks, live coverage. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); }, esc = window.NR.esc, SW = window.SW;
  function url(s) { return 'story.html?id=' + encodeURIComponent(s.id); }
  function img(s, cls) { return NR.safeUrl(s.image) ? '<div class="' + cls + '"><img src="' + esc(s.image) + '" alt="" loading="lazy"></div>' : ''; }
  function t(v) { return v ? NR.ago(v) : ''; }
  function card(s) { return '<a class="hm-card' + (NR.safeUrl(s.image) ? '' : ' noimg') + '" href="' + url(s) + '">' + img(s, 'hm-ci') + '<div><b>' + esc(s.title) + '</b>' + (s.standfirst ? '<p>' + esc(NR.plain(s.standfirst, 110)) + '</p>' : '') + '<small>' + esc(t(s.published)) + '</small></div></a>'; }
  function render(stories, evs) {
    var all = stories.slice().sort(function (a, b) { return new Date(b.published || 0) - new Date(a.published || 0); });
    var lead = all.filter(function (s) { return s.featured; })[0] || all[0];
    if (lead) {
      $('#hm-lead').setAttribute('href', url(lead));
      $('#hm-kick').textContent = lead.section || 'News'; $('#hm-title').textContent = lead.title; $('#hm-dek').textContent = lead.standfirst ? NR.plain(lead.standfirst, 220) : ''; $('#hm-time').textContent = t(lead.published);
      var im = $('#hm-img'); if (NR.safeUrl(lead.image)) im.innerHTML = '<img src="' + esc(lead.image) + '" alt="" width="1600" height="900">';
    }
    var rest = all.filter(function (s) { return s !== lead; }), top = rest.slice(0, 4);
    if (top.length) $('#hm-top').innerHTML = top.map(function (s) { return '<li><a href="' + url(s) + '"><b>' + esc(s.title) + '</b></a><small>' + esc(s.section || 'News') + ' · ' + esc(t(s.published)) + '</small></li>'; }).join('');
    else if (!lead) $('#hm-top').innerHTML = '<li class="hm-empty"><b>Nothing published yet</b>Have a tip? <a href="contact.html?to=media">Send it to the Media Team</a>.</li>';
    else if (lead) $('#hm-top').innerHTML = '<li class="hm-empty"><b>More reports soon</b>New stories appear here as they are published.</li>';
    $('#hm-live').innerHTML = evs.map(function (x) { var ev = x[0].event, p = ev.status === 'paused'; return '<a class="hm-live' + (p ? ' paused' : '') + '" href="live.html' + x[1] + '"><em><i></i>' + (p ? 'Paused' : 'Live') + '</em><b>' + esc(ev.title) + '</b>' + (ev.summary ? '<span>' + esc(NR.plain(ev.summary, 110)) + '</span>' : '') + '</a>'; }).join('');
    var used = {}; top.concat(lead ? [lead] : []).forEach(function (s) { used[s.id] = 1; });
    var html = '';
    (SW.sections || []).forEach(function (name) {
      var l = all.filter(function (s) { return s.section === name && !used[s.id]; }).slice(0, 4);
      if (!l.length) return;
      html += '<section class="hm-sec" aria-label="' + esc(name) + '"><div class="hm-sh"><h2>' + esc(name) + '</h2><a href="newsroom.html?section=' + encodeURIComponent(name) + '">More ' + esc(name) + ' →</a></div><div class="hm-cards">' + l.map(card).join('') + '</div></section>';
    });
    $('#hm-secs').innerHTML = html;
  }
  function go() {
    if (document.hidden) return;
    Promise.all([NR.live('general'), NR.live('cyber'), NR.stories()]).then(function (r) {
      var evs = [[r[0], ''], [r[1], '?ch=cyber']].filter(function (x) { return x[0] && x[0].event && x[0].event.status !== 'ended'; });
      render(r[2], evs);
    });
  }
  go(); setInterval(go, 60000); document.addEventListener('visibilitychange', go);
})();
