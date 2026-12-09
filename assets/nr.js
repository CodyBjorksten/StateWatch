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
    var t = String(text || '').replace(/```[\s\S]*?```/g, ' ').replace(/\[([^\]]+)\]\(https:[^)]*\)/g, '$1')
      .replace(/^\s*(?:>>>|>|#{1,3}|-#|!(?:info|warning|alert|success)|[-*]\s+(?:\[[ xX]\]\s+)?|\d+[.)])\s*/gm, '')
      .replace(/\*\*|__|~~|==|\|\||`/g, '').replace(/(^|[^*])\*([^*]+)\*/g, '$1$2').replace(/^\s*(-{3,}|\*{3,})\s*$/gm, ' ').replace(/\s+/g, ' ').trim();
    return t.length > n ? t.slice(0, n - 1).trim() + '…' : t;
  };
  /* photo credit: plain text with any https:// links made clickable; blank/invisible-character credits are dropped */
  NR.credit = function (c) {
    c = String(c || '').replace(/[\u3164\uFFA0\u2800\u200B-\u200F\u2060\uFEFF]/g, '').trim(); if (!/[\p{L}\p{N}]/u.test(c)) return '';
    return esc(c).replace(/(https:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener nofollow">$1</a>');
  };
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
      if (ev && (ev.status === 'live' || ev.status === 'paused')) html += '<div class="bar liveb' + (ev.status === 'paused' ? ' paused' : '') + '"><b><i></i>' + (ev.status === 'paused' ? 'Paused' : 'Live') + '</b><span>' + esc(ev.title) + (ev.status === 'paused' && ev.resume ? ' · ' + esc(ev.resume) : '') + '</span><a href="live.html">' + (ev.status === 'paused' ? 'Read coverage' : 'Follow live') + '</a></div>';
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
