/* StateWatch shared helpers: data loading, safe text rendering, time formatting, breaking-news bar. */
(function () {
  'use strict';
  var SW = window.SW, NR = window.NR = {};

  var esc = NR.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  NR.safeUrl = function (u) { return /^https:\/\//i.test(u || '') ? u : ''; };

  /* ---- data: GitHub API (fresh, conditional) with raw.githubusercontent fallback ---- */
  function fetchJSON(u, opt) { return fetch(u, opt).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  SW.getJSON = NR.getJSON = function (branch, path) {
    var api = 'https://api.github.com/repos/' + SW.repo + '/contents/' + path + '?ref=' + branch;
    return fetchJSON(api, { headers: { Accept: 'application/vnd.github.raw+json' }, cache: 'no-cache' })
      .catch(function () { return fetchJSON('https://raw.githubusercontent.com/' + SW.repo + '/' + branch + '/' + path + '?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' }); });
  };
  NR.live = function () { return NR.getJSON(SW.newsBranch, 'live.json').catch(function () { return null; }); };
  NR.stories = function () { return NR.getJSON(SW.newsBranch, 'stories.json').then(function (d) { return (d && d.stories) || []; }).catch(function () { return []; }); };
  NR.archived = function (id) { return NR.getJSON(SW.newsBranch, 'live/' + encodeURIComponent(id) + '.json').catch(function () { return null; }); };

  /* ---- time ---- */
  var fTime = new Intl.DateTimeFormat('en-AU', { timeZone: SW.tz, hour: 'numeric', minute: '2-digit', hour12: true });
  var fDate = new Intl.DateTimeFormat('en-AU', { timeZone: SW.tz, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  var fShort = new Intl.DateTimeFormat('en-AU', { timeZone: SW.tz, day: 'numeric', month: 'short' });
  var fDay = new Intl.DateTimeFormat('en-AU', { timeZone: SW.tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  function d(v) { var x = v ? new Date(v) : null; return x && !isNaN(x) ? x : null; }
  NR.time = function (v) { var x = d(v); return x ? fTime.format(x).replace(/\bAM\b/, 'am').replace(/\bPM\b/, 'pm') : ''; };
  NR.date = function (v) { var x = d(v); return x ? fDate.format(x) : ''; };
  NR.stamp = function (v) {
    var x = d(v); if (!x) return '';
    return fDay.format(x) === fDay.format(new Date()) ? NR.time(v) : fShort.format(x) + ', ' + NR.time(v);
  };
  NR.ago = function (v) {
    var x = d(v); if (!x) return '';
    var m = Math.round((Date.now() - x.getTime()) / 60000);
    if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
    if (m < 1440) { var h = Math.round(m / 60); return h + (h === 1 ? ' hour ago' : ' hours ago'); }
    return fShort.format(x);
  };

  /* ---- safe, minimal markdown: paragraphs, ## subheading, - lists, **bold**, *italic*, [text](https://link) ---- */
  function inline(t) {
    t = esc(t);
    t = t.replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener nofollow">$1</a>');
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    return t;
  }
  NR.md = function (text) {
    return String(text || '').replace(/\r/g, '').trim().split(/\n{2,}/).map(function (b) {
      var lines = b.split('\n');
      if (lines.every(function (l) { return /^\s*[-*]\s+/.test(l); })) return '<ul>' + lines.map(function (l) { return '<li>' + inline(l.replace(/^\s*[-*]\s+/, '')) + '</li>'; }).join('') + '</ul>';
      if (/^##\s+/.test(b) && lines.length === 1) return '<h3>' + inline(b.replace(/^##\s+/, '')) + '</h3>';
      return '<p>' + lines.map(inline).join('<br>') + '</p>';
    }).join('');
  };
  NR.plain = function (text, n) { var t = String(text || '').replace(/[*#\[\]]|\(https:[^)]*\)/g, '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; };

  NR.shareUrl = function (path) { return location.origin + location.pathname.replace(/[^/]*$/, '') + path; };
  NR.copy = function (text, btn) {
    var done = function () { if (btn) { var o = btn.textContent; btn.textContent = 'Link copied'; setTimeout(function () { btn.textContent = o; }, 1800); } };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () { window.prompt('Copy this link', text); });
    else window.prompt('Copy this link', text);
  };

  /* ---- breaking / live bar (mounted into any element with id="nr-bar") ---- */
  NR.mountBar = function (el) {
    if (!el) return;
    function paint(d0) {
      var b = d0 && d0.breaking, ev = d0 && d0.event, html = '';
      if (b && b.active && b.text) {
        var link = NR.safeUrl(b.link) || (b.link && /^[\w./?=&#-]+$/.test(b.link) ? b.link : '');
        html += '<div class="bar breaking" role="status"><b>Breaking</b><span>' + esc(b.text) + '</span>' + (link ? '<a href="' + esc(link) + '">Read more</a>' : '') + '</div>';
      }
      if (ev && ev.status === 'live') html += '<div class="bar liveb"><b><i></i>Live</b><span>' + esc(ev.title) + '</span><a href="newsroom.html#live">Follow live</a></div>';
      el.innerHTML = html; el.hidden = !html;
    }
    function go() { NR.live().then(paint); }
    go(); setInterval(go, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) go(); });
  };

  /* ---- homepage teaser: latest stories ---- */
  NR.mountTeaser = function (sec) {
    if (!sec) return;
    NR.stories().then(function (list) {
      if (!list.length) { sec.hidden = true; return; }
      var host = sec.querySelector('[data-teaser]');
      host.innerHTML = list.slice(0, 3).map(function (s) {
        var img = NR.safeUrl(s.image) ? '<img src="' + esc(s.image) + '" alt="" loading="lazy">' : '';
        return '<a class="tcard" href="story.html?id=' + encodeURIComponent(s.id) + '">' + img + '<div><span class="kick">' + esc(s.section || 'News') + '</span><b>' + esc(s.title) + '</b><small>' + esc(NR.ago(s.published)) + '</small></div></a>';
      }).join('');
      sec.hidden = false;
    });
  };
})();
