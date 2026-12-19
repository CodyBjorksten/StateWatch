/* StateWatch shared helpers: data loading, safe text rendering, time formatting, breaking-news bar. */
(function () {
  'use strict';
  var SW = window.SW, NR = window.NR = {};

  var esc = NR.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  NR.safeUrl = function (u) { return /^https:\/\//i.test(u || '') ? u : ''; };

  /* ---- data: GitHub API (fresh, conditional) with raw.githubusercontent fallback ----
     Conditional API requests that come back 304 are free, so pages can poll every few seconds. If GitHub ever
     rate-limits a visitor we switch to the raw host (cache-busted every 10 seconds) and back off for a while. */
  function fetchJSON(u, opt) { return fetch(u, opt).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  var apiBlockedUntil = 0;
  SW.getJSON = NR.getJSON = function (branch, path) {
    var viaRaw = function () { return fetchJSON('https://raw.githubusercontent.com/' + SW.repo + '/' + branch + '/' + path + '?t=' + Math.floor(Date.now() / 10000), { cache: 'no-store' }); };
    if (Date.now() < apiBlockedUntil) return viaRaw();
    return fetchJSON('https://api.github.com/repos/' + SW.repo + '/contents/' + path + '?ref=' + branch, { headers: { Accept: 'application/vnd.github.raw+json' }, cache: 'no-cache' })
      .catch(function (e) { if (String(e.message) === '403' || String(e.message) === '429') apiBlockedUntil = Date.now() + 120000; return viaRaw(); });
  };
  var chFile = function (ch) { return ((SW.channels || {})[ch || 'general'] || { file: 'live.json' }).file; };
  /* Live coverage: read from the Worker first (seconds), and from GitHub at most once a minute as a cross-check.
     Whichever copy is newer wins, so edits made directly in the repository still show up. */
  var gh = {};
  NR.live = function (ch) {
    var viaGH = function () { return NR.getJSON(SW.newsBranch, chFile(ch)).catch(function () { return null; }); };
    var g = gh[ch] || (gh[ch] = { t: 0, d: null, p: null });
    var ghNow = function () {
      if (g.p) return g.p;
      if (Date.now() - g.t < 60000) return Promise.resolve(g.d);
      g.p = viaGH().then(function (d) { g.d = d; g.t = Date.now(); g.p = null; return d; }, function () { g.p = null; return g.d; });
      return g.p;
    };
    if (!SW.commentsApi) return viaGH();
    var w = fetch(SW.commentsApi.replace(/\/$/, '') + '/live?ch=' + encodeURIComponent(ch), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return Promise.all([w, ghNow()]).then(function (x) {
      var a = x[0] && x[0].posts ? x[0] : null, b = x[1];
      if (a && b) return String(a.updated || '') >= String(b.updated || '') ? a : b;
      return a || b || null;
    });
  };
  NR.stories = function () { return NR.getJSON(SW.newsBranch, 'stories.json').then(function (d) { return (d && d.stories) || []; }).catch(function () { return []; }); };
  NR.archived = function (id) { return NR.getJSON(SW.newsBranch, 'live/' + encodeURIComponent(id) + '.json').catch(function () { return null; }); };
  NR.cyber = function () { return NR.getJSON(SW.newsBranch, 'cyber.json').then(function (d) { return d && d.incidents ? d : { incidents: [] }; }).catch(function () { return { incidents: [] }; }); };
  NR.POLL = 5000;   // how often an open live page checks for changes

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

  /* ---- safe markdown. Everything is HTML-escaped first, so typed HTML or script can never run. ----
     Inline:  **bold**  *italic*  __underline__  ~~strike~~  ==highlight==  `code`  ||spoiler||  [text](https://link)  plain https:// links
     Blocks:  > quote   >>> quote until <<< (or the end)   # / ## / ### headings   -# small print   - bullets   1. numbers   - [ ] / - [x] checklist
              ---  divider   ```code block```   !info / !warning / !alert / !success  callouts                                              */
  function inline(t) {
    var keep = [];
    var hold = function (h) { keep.push(h); return '\u0001' + (keep.length - 1) + '\u0002'; };
    t = esc(t);
    t = t.replace(/`([^`\n]+)`/g, function (m, c) { return hold('<code>' + c + '</code>'); });
    t = t.replace(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g, function (m, label, url) { return hold('<a href="' + url + '" target="_blank" rel="noopener nofollow">' + label + '</a>'); });
    t = t.replace(/(^|[\s(>])(https:\/\/[^\s<)]+[^\s<).,;:!?])/g, function (m, pre, url) { return pre + hold('<a href="' + url + '" target="_blank" rel="noopener nofollow">' + url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '') + '</a>'); });
    t = t.replace(/\|\|([^|\n]+)\|\|/g, '<span class="sp" role="button" tabindex="0" title="Click to reveal">$1</span>');
    t = t.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
         .replace(/__([^_\n]+)__/g, '<u>$1</u>')
         .replace(/~~([^~\n]+)~~/g, '<s>$1</s>')
         .replace(/==([^=\n]+)==/g, '<mark>$1</mark>')
         .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    return t.replace(/\u0001(\d+)\u0002/g, function (m, i) { return keep[+i]; });
  }
  /* inline photos and videos:  ![Caption](https://...jpg)   and   !video[Caption](https://youtube/vimeo/or .mp4 link) */
  function mediaHtml(kind, cap, url) {
    var c = cap ? '<figcaption>' + inline(cap) + '</figcaption>' : '', u = esc(url), m;
    if (kind === 'img') return '<figure class="media"><img src="' + u + '" alt="' + esc(cap || '') + '" loading="lazy">' + c + '</figure>';
    if ((m = /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/i.exec(url)))
      return '<figure class="media"><div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/' + m[1] + '" title="' + esc(cap || 'Video') + '" loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>' + c + '</figure>';
    if ((m = /^https:\/\/(?:www\.)?vimeo\.com\/(?:video\/)?(\d+)/i.exec(url)))
      return '<figure class="media"><div class="vid"><iframe src="https://player.vimeo.com/video/' + m[1] + '" title="' + esc(cap || 'Video') + '" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe></div>' + c + '</figure>';
    if (/\.(mp4|webm|mov|m4v|ogv)(\?[^\s]*)?$/i.test(url)) return '<figure class="media"><video controls preload="metadata" playsinline src="' + u + '"></video>' + c + '</figure>';
    return '<p><a href="' + u + '" target="_blank" rel="noopener nofollow">' + esc(cap || 'Watch the video') + '</a></p>';
  }
  NR.mediaHtml = mediaHtml;
  /* picture to show for a story in lists: its photo, or a YouTube thumbnail when the main media is a YouTube video */
  NR.thumb = function (s) {
    if (!s) return ''; if (NR.safeUrl(s.image)) return s.image;
    var m = /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/i.exec(s.video || ''); return m ? 'https://i.ytimg.com/vi/' + m[1] + '/hqdefault.jpg' : '';
  };
  var CALLOUT = { info: 'Info', warning: 'Warning', alert: 'Alert', success: 'Confirmed' };
  NR.md = function (text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n'), out = [], i = 0, para = [];
    function flush() { if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; } }
    while (i < lines.length) {
      var l = lines[i], m;
      if (/^\s*```/.test(l)) {                                   // fenced code
        var code = []; i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
        i++; flush(); out.push('<pre><code>' + esc(code.join('\n')) + '</code></pre>'); continue;
      }
      if (/^\s*$/.test(l)) { flush(); i++; continue; }
      if ((m = /^!\[([^\]\n]*)\]\((https:\/\/[^\s)]+)\)\s*$/.exec(l))) { flush(); out.push(mediaHtml('img', m[1], m[2])); i++; continue; }
      if ((m = /^!video(?:\[([^\]\n]*)\])?\((https:\/\/[^\s)]+)\)\s*$/i.exec(l))) { flush(); out.push(mediaHtml('video', m[1], m[2])); i++; continue; }
      if ((m = /^>>>\s?(.*)$/.exec(l))) {                        // quote to the end of the post
        flush(); var rest = [m[1]]; i++; while (i < lines.length && !/^\s*<<<\s*$/.test(lines[i])) rest.push(lines[i++]);
        if (i < lines.length) i++;                                // skip the closing <<<
        out.push(quote(rest)); continue;
      }
      if (/^>\s?/.test(l)) {                                      // quote lines
        flush(); var q = []; while (i < lines.length && /^>(?!>>)\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ''));
        out.push(quote(q)); continue;
      }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) { flush(); out.push('<hr>'); i++; continue; }
      if ((m = /^(#{1,3})\s+(.+)$/.exec(l))) { flush(); out.push(m[1].length === 3 ? '<h4>' + inline(m[2]) + '</h4>' : '<h3' + (m[1].length === 1 ? ' class="h1"' : '') + '>' + inline(m[2]) + '</h3>'); i++; continue; }
      if ((m = /^-#\s+(.+)$/.exec(l))) { flush(); out.push('<p class="small">' + inline(m[1]) + '</p>'); i++; continue; }
      if ((m = /^!(info|warning|alert|success)\s+(.+)$/i.exec(l))) {   // callout, runs until a blank line
        flush(); var k = m[1].toLowerCase(), body = [m[2]]; i++;
        while (i < lines.length && !/^\s*$/.test(lines[i])) body.push(lines[i++]);
        out.push('<div class="callout ' + k + '"><b>' + CALLOUT[k] + '</b><div>' + body.map(inline).join('<br>') + '</div></div>'); continue;
      }
      if (/^\s*[-*]\s+/.test(l) && !/^\s*[-*]\s*$/.test(l)) {   // bullets / checklist
        flush(); var items = []; while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s+/, ''));
        out.push('<ul>' + items.map(function (it) { var c = /^\[( |x|X)\]\s+(.*)$/.exec(it); return c ? '<li class="task' + (c[1] === ' ' ? '' : ' done') + '">' + inline(c[2]) + '</li>' : '<li>' + inline(it) + '</li>'; }).join('') + '</ul>'); continue;
      }
      if (/^\s*\d+[.)]\s+/.test(l)) {
        flush(); var nums = []; while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) nums.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ''));
        out.push('<ol>' + nums.map(function (it) { return '<li>' + inline(it) + '</li>'; }).join('') + '</ol>'); continue;
      }
      para.push(l); i++;
    }
    flush(); return out.join('');
    function quote(rows) {
      var cite = '', last = rows.length ? rows[rows.length - 1] : '', c = /^(?:—|--|–)\s*(.+)$/.exec(last);
      if (c && rows.length > 1) { cite = '<cite>' + inline(c[1]) + '</cite>'; rows = rows.slice(0, -1); }
      return '<blockquote>' + rows.join('\n').split(/\n{2,}/).map(function (b) { return '<p>' + b.split('\n').map(inline).join('<br>') + '</p>'; }).join('') + cite + '</blockquote>';
    }
  };
  NR.plain = function (text, n) {
    var t = String(text || '').replace(/```[\s\S]*?```/g, ' ').replace(/^\s*!(?:video)?(?:\[[^\]\n]*\])?\(https:[^)]*\)\s*$/gim, ' ').replace(/\[([^\]]+)\]\(https:[^)]*\)/g, '$1')
      .replace(/^\s*(?:>>>|>|#{1,3}|-#|!(?:info|warning|alert|success)|[-*]\s+(?:\[[ xX]\]\s+)?|\d+[.)])\s*/gm, '')
      .replace(/\*\*|__|~~|==|\|\||`/g, '').replace(/(^|[^*])\*([^*]+)\*/g, '$1$2').replace(/^\s*(-{3,}|\*{3,})\s*$/gm, ' ').replace(/\s+/g, ' ').trim();
    return t.length > n ? t.slice(0, n - 1).trim() + '…' : t;
  };
  /* photo credit: plain text with any https:// links made clickable; blank/invisible-character credits are dropped */
  NR.credit = function (c) {
    c = String(c || '').replace(/[\u3164\uFFA0\u2800\u200B-\u200F\u2060\uFEFF]/g, '').trim(); if (!/[\p{L}\p{N}]/u.test(c)) return '';
    return esc(c).replace(/(https:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener nofollow">$1</a>');
  };
  /* a post's or story's photo credit: nothing when it is our own photo */
  NR.photoCredit = function (p) { return p && p.ownPhoto ? '' : NR.credit(p && p.credit); };
  /* click or Enter reveals a ||spoiler|| */
  document.addEventListener('click', function (e) { var s = e.target.closest && e.target.closest('.sp'); if (s) s.classList.toggle('on'); });
  document.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('sp')) { e.preventDefault(); e.target.classList.toggle('on'); } });

  /* live status labels shared by every page */
  NR.STATUS = {
    live:   { badge: 'Live',   label: 'Live coverage',    note: 'Updates automatically' },
    paused: { badge: 'Paused', label: 'Coverage paused',  note: 'We will be back soon' },
    ended:  { badge: 'Ended',  label: 'Coverage ended',   note: 'This coverage has finished' }
  };

  NR.shareUrl = function (path) { return location.origin + location.pathname.replace(/[^/]*$/, '') + path; };
  NR.copy = function (text, btn) {
    if (window.SWT) SWT.event('copy_link');
    var done = function () { if (btn) { var o = btn.textContent; btn.textContent = 'Link copied'; setTimeout(function () { btn.textContent = o; }, 1800); } };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () { window.prompt('Copy this link', text); });
    else window.prompt('Copy this link', text);
  };

  /* ---- breaking / live bar (mounted into any element with id="nr-bar") ---- */
  NR.mountBar = function (el) {
    if (!el) return;
    function row(ev, ch) {
      var paused = ev.status === 'paused', cy = ch === 'cyber', href = (SW.channels[ch] || {}).page || 'live.html';
      return '<div class="bar liveb' + (paused ? ' paused' : '') + '"><b><i></i>' + (cy ? 'Cyber ' : '') + (paused ? 'Paused' : 'Live') + '</b><span>' + esc(ev.title) + (paused && ev.resume ? ' · ' + esc(ev.resume) : '') + '</span><a href="' + href + '">' + (paused ? 'Read coverage' : 'Follow live') + '</a></div>';
    }
    function paint(g, c) {
      var b = g && g.breaking, html = '';
      if (b && b.active && b.text) {
        var link = NR.safeUrl(b.link) || (b.link && /^[\w./?=&#-]+$/.test(b.link) ? b.link : '');
        html += '<div class="bar breaking" role="status"><b>Breaking</b><span>' + esc(b.text) + '</span>' + (link ? '<a href="' + esc(link) + '">Read more</a>' : '') + '</div>';
      }
      [[g, 'general'], [c, 'cyber']].forEach(function (x) { var ev = x[0] && x[0].event; if (ev && (ev.status === 'live' || ev.status === 'paused')) html += row(ev, x[1]); });
      el.innerHTML = html; el.hidden = !html;
    }
    function go() { Promise.all([NR.live('general'), NR.live('cyber')]).then(function (r) { paint(r[0], r[1]); }); }
    go(); setInterval(go, 15000);
    ['visibilitychange', 'focus', 'online'].forEach(function (ev) { window.addEventListener(ev, function () { if (!document.hidden) go(); }); });
  };

  /* ---- homepage teaser: latest stories ---- */
  NR.mountTeaser = function (sec) {
    if (!sec) return;
    NR.stories().then(function (list) {
      if (!list.length) { sec.hidden = true; return; }
      var host = sec.querySelector('[data-teaser]');
      host.innerHTML = list.slice(0, 3).map(function (s) {
        var img = NR.thumb(s) ? '<img src="' + esc(NR.thumb(s)) + '" alt="" loading="lazy">' : '';
        return '<a class="tcard" href="story.html?id=' + encodeURIComponent(s.id) + '">' + img + '<div><span class="kick">' + esc((SW.secLabel ? SW.secLabel(s.section) : s.section) || 'News') + '</span><b>' + esc(s.title) + '</b><small>' + esc(NR.ago(s.published)) + '</small></div></a>';
      }).join('');
      sec.hidden = false;
    });
  };

  /* ---- cyber incident helpers ---- */
  NR.INC = { active: { label: 'Active', cls: 'active' }, contained: { label: 'Contained', cls: 'contained' }, resolved: { label: 'Resolved', cls: 'resolved' } };
  NR.incStatus = function (i) { return NR.INC[i && i.status] ? i.status : 'active'; };
  NR.mountCyberTeaser = function (sec) {
    if (!sec) return;
    Promise.all([NR.cyber(), NR.live('cyber')]).then(function (r) {
      var inc = (r[0].incidents || []).slice().sort(function (a, b) { return new Date(b.updated || b.date) - new Date(a.updated || a.date); }), ev = r[1] && r[1].event;
      var act = inc.filter(function (i) { return NR.incStatus(i) !== 'resolved'; });
      var live = ev && (ev.status === 'live' || ev.status === 'paused');
      sec.querySelector('[data-cy-count]').textContent = act.length ? act.length + ' incident' + (act.length === 1 ? '' : 's') + ' being tracked' : 'No active incidents tracked right now';
      sec.querySelector('[data-cy-live]').innerHTML = live ? '<a class="cy-live" href="live.html?ch=cyber"><span class="lv' + (ev.status === 'paused' ? ' paused' : '') + '"><i></i>' + (ev.status === 'paused' ? 'Paused' : 'Live') + '</span><b>' + esc(ev.title) + '</b><em>Follow coverage →</em></a>' : '';
      sec.querySelector('[data-cy-list]').innerHTML = inc.slice(0, 3).map(function (i) {
        var st = NR.incStatus(i);
        return '<a class="inc-card" href="cyber.html#i-' + esc(i.id) + '"><span class="inc-st ' + st + '">' + NR.INC[st].label + '</span><b>' + esc(i.name) + '</b><small>' + esc(i.sector || 'Cyber incident') + ' · ' + esc(NR.ago(i.updated || i.date)) + '</small><p>' + esc(NR.plain(i.summary, 130)) + '</p></a>';
      }).join('') || '<p class="hint">Confirmed incidents will be listed here as our team verifies them.</p>';
    });
  };
})();
