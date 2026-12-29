(function () {
  'use strict';
  var SW = window.SW, NR = window.NR, esc = NR.esc;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var tok = '', S = { live: null, by: {}, ch: 'general', cyber: { incidents: [] }, cmts: [], reply: null, editInc: null, stories: [], editPost: null, editStory: null, pImg: '', sImg: '' };
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { return null; } }

  /* ---------------- GitHub API ---------------- */
  function api(method, path, body) {
    var h = { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (body) h['Content-Type'] = 'application/json';
    return fetch('https://api.github.com' + path, { method: method, headers: h, cache: 'no-store', body: body ? JSON.stringify(body) : undefined }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) {
          var m = j.message || ('HTTP ' + r.status);
          if (r.status === 401) m = 'That token was not accepted. Check it has not expired.';
          else if (r.status === 403 && /rate limit/i.test(m)) m = 'GitHub is rate limiting this connection. Wait a minute and try again.';
          else if (r.status === 403) m = 'This token is not allowed to do that. It needs Contents: Read and write on ' + SW.repo + '.';
          var e = new Error(m); e.status = r.status; throw e;
        }
        return j;
      });
    }, function () { throw new Error('Could not reach GitHub. Check your internet connection and try again.'); });
  }
  var b64 = function (s) { return btoa(unescape(encodeURIComponent(s))); };
  var unb64 = function (s) { return decodeURIComponent(escape(atob(s.replace(/\s/g, '')))); };
  function parse(path, text) {
    try { return JSON.parse(text); } catch (e) { throw new Error(path + ' could not be read because it is not valid JSON. It may have been edited by hand on GitHub.'); }
  }
  function readFile(path) {
    return api('GET', '/repos/' + SW.repo + '/contents/' + path + '?ref=' + SW.newsBranch).then(function (j) {
      if (Array.isArray(j) || j.type === 'dir') throw new Error(path + ' is a folder, not a file.');
      if (j.content && j.encoding === 'base64') return { data: parse(path, unb64(j.content)), sha: j.sha };
      /* The contents API leaves content empty for large files; the blob endpoint still returns it. */
      return api('GET', '/repos/' + SW.repo + '/git/blobs/' + j.sha).then(function (bl) {
        if (bl.encoding !== 'base64') throw new Error(path + ' could not be loaded (unexpected encoding).');
        return { data: parse(path, unb64(bl.content)), sha: j.sha };
      });
    }).catch(function (e) { if (e.status === 404) return { data: null, sha: null }; throw e; });
  }
  function writeFile(path, obj, sha, msg) {
    var text = JSON.stringify(obj, null, 1);
    if (text.length > 900000) throw new Error('This file is getting too large (over 900 KB). Archive older items before adding more.');
    return api('PUT', '/repos/' + SW.repo + '/contents/' + path, { message: msg, content: b64(text), branch: SW.newsBranch, sha: sha || undefined });
  }
  /* Also hand live coverage to the Worker so readers get it in seconds (best effort; GitHub stays the record). */
  function pushLive(path, data) {
    var ch = path === 'live.json' ? 'general' : /^live-cyber\.json$/.test(path) ? 'cyber' : null, key = ss('sw_ckey');
    if (!ch || !key || !SW.commentsApi) return;
    fetch(SW.commentsApi.replace(/\/$/, '') + '/live/save', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ ch: ch, data: data }), cache: 'no-store' }).catch(function () { });
  }
  function mutate(path, fn, msg) {
    var attempt = function (i) {
      return readFile(path).then(function (f) {
        var next = fn(f.data);
        return writeFile(path, next, f.sha, msg).then(function () { pushLive(path, next); return next; }, function (e) {
          if ((e.status === 409 || e.status === 422) && i < 3) return attempt(i + 1);
          throw e;
        });
      });
    };
    return attempt(0);
  }
  var who = function () { return ($('#who').value || '').trim(); };
  var role = function () { return ($('#role').value || '').trim(); };
  var now = function () { return new Date().toISOString(); };
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 5); };
  function liveDefault(d) {
    d = d || {};
    return { updated: d.updated || now(), breaking: d.breaking || { active: false, text: '', link: '', time: null }, event: d.event || null, posts: d.posts || [], archive: d.archive || [] };
  }
  function mutLive(fn, msg, ch) { ch = ch || S.ch; return mutate(SW.channels[ch].file, function (d) { d = liveDefault(d); fn(d); d.updated = now(); return d; }, msg).then(function (d) { S.by[ch] = d; if (ch === S.ch) S.live = d; return d; }); }

  /* ---------------- ui helpers ---------------- */
  function say(sel, msg, kind) { var el = $(sel); el.textContent = msg || ''; el.className = 'status' + (kind ? ' ' + kind : ''); }
  function run(btn, statusSel, fn, okMsg) {
    btn.disabled = true; say(statusSel, 'Working…');
    return Promise.resolve().then(fn).then(function () { say(statusSel, okMsg || 'Done', 'ok'); return true; }, function (e) { say(statusSel, e.message || String(e), 'err'); return false; }).then(function (ok) { btn.disabled = false; return ok; });
  }
  function slug(t) { return String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'story'; }

  /* ---------------- images ---------------- */
  function prep(file) {
    return new Promise(function (res, rej) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var s = Math.min(1, 1600 / Math.max(img.width, img.height)), w = Math.round(img.width * s), h = Math.round(img.height * s), c = document.createElement('canvas');
        c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
        c.toBlob(function (b) { var fr = new FileReader(); fr.onload = function () { res(fr.result.split(',')[1]); }; fr.readAsDataURL(b); URL.revokeObjectURL(u); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { rej(new Error('Could not read that image file.')); };
      img.src = u;
    });
  }
  function upload(file) {
    return prep(file).then(function (b) {
      var name = 'media/' + uid() + '.jpg';
      return api('PUT', '/repos/' + SW.repo + '/contents/' + name, { message: 'Add photo', content: b, branch: SW.newsBranch }).then(function () {
        return 'https://raw.githubusercontent.com/' + SW.repo + '/' + SW.newsBranch + '/' + name;
      });
    });
  }
  function uploadVideo(file) {
    return new Promise(function (res, rej) {
      if (file.size > 25 * 1024 * 1024) return rej(new Error('That video is over 25 MB. Upload it to YouTube or Vimeo and paste the link instead.'));
      var ext = (/\.(mp4|webm|mov|m4v)$/i.exec(file.name) || [0, 'mp4'])[1].toLowerCase(), fr = new FileReader();
      fr.onload = function () { var name = 'media/' + uid() + '.' + ext; api('PUT', '/repos/' + SW.repo + '/contents/' + name, { message: 'Add video', content: fr.result.split(',')[1], branch: SW.newsBranch }).then(function () { res('https://raw.githubusercontent.com/' + SW.repo + '/' + SW.newsBranch + '/' + name); }, rej); };
      fr.onerror = function () { rej(new Error('Could not read that video file.')); }; fr.readAsDataURL(file);
    });
  }
  function pickFile(accept) { return new Promise(function (res) { var i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = function () { res(i.files[0] || null); }; i.click(); }); }
  function putMedia(t, kind) {
    var a = t.selectionStart, b = t.selectionEnd;
    function ins(url, cap) { var line = (kind === 'video' ? '!video[' : '![') + (cap || '').replace(/[\[\]\n]/g, ' ') + '](' + url + ')'; t.focus(); t.setSelectionRange(a, b); insertBlock(t, line); t.dispatchEvent(new Event('input', { bubbles: true })); }
    function ask(url) { var cap = window.prompt('Caption (optional). For photos you can add the credit, e.g. "Crowds at Flinders Street. Photo: Jane Smith"', ''); ins(url, cap || ''); }
    var link = kind === 'video' ? window.prompt('Paste a YouTube, Vimeo or direct video link (https://).\nLeave blank to upload a video file (max 25 MB).', '') : '';
    if (link === null) return;
    if (link) { if (!/^https:\/\//i.test(link.trim())) { alert('Links must start with https://'); return; } ask(link.trim()); return; }
    pickFile(kind === 'video' ? 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v' : 'image/*').then(function (f) {
      if (!f) return; toast('Uploading ' + (kind === 'video' ? 'video' : 'photo') + '…');
      return (kind === 'video' ? uploadVideo(f) : upload(f)).then(function (url) { toast('Uploaded'); ask(url); });
    }).catch(function (e) { alert(e.message || 'Upload failed.'); });
  }

  /* ---------------- story media panel (upload, caption, insert) ---------------- */
  S.media = [];
  function ytId(u) { var m = /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/i.exec(u || ''); return m ? m[1] : ''; }
  function renderMedia() {
    var box = $('#m-list'); if (!box) return;
    box.innerHTML = S.media.map(function (m, i) {
      var th = m.busy ? '<div class="mth ph">Uploading…</div>' : m.kind === 'image' ? '<div class="mth"><img src="' + esc(m.url) + '" alt=""></div>' : (ytId(m.url) ? '<div class="mth"><img src="https://i.ytimg.com/vi/' + ytId(m.url) + '/mqdefault.jpg" alt=""><i>▶</i></div>' : '<div class="mth ph">▶ Video</div>');
      return '<div class="mitem' + (m.busy ? ' busy' : '') + '">' + th + '<div class="mbody"><input class="in" data-mcap="' + i + '" value="' + esc(m.cap || '') + '" placeholder="Caption (optional). For photos add the credit, e.g. Photo: Jane Smith"' + (m.busy ? ' disabled' : '') + '><div class="mbtn"><button type="button" class="btn primary sm" data-minsert="' + i + '"' + (m.busy ? ' disabled' : '') + '>' + (m.used ? 'Insert again' : 'Insert in story') + '</button><button type="button" class="btn line sm" data-mrm="' + i + '">Remove</button>' + (m.used ? '<span class="mdone">Inserted ✓</span>' : '') + '</div></div></div>';
    }).join('');
  }
  function addMedia(files) {
    Array.prototype.forEach.call(files, function (f) {
      var vid = /^video\//.test(f.type) || /\.(mp4|webm|mov|m4v)$/i.test(f.name), m = { kind: vid ? 'video' : 'image', url: '', cap: '', busy: true };
      S.media.push(m); renderMedia();
      (vid ? uploadVideo(f) : upload(f)).then(function (u) { m.url = u; m.busy = false; renderMedia(); toast('Uploaded'); }, function (e) { S.media.splice(S.media.indexOf(m), 1); renderMedia(); alert(e.message || 'Upload failed.'); });
    });
  }
  document.addEventListener('change', function (e) { if (e.target.id === 'm-file') { addMedia(e.target.files); e.target.value = ''; } });
  document.addEventListener('input', function (e) { var c = e.target.dataset && e.target.dataset.mcap; if (c != null && S.media[+c]) S.media[+c].cap = e.target.value; });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('#m-addlink, [data-minsert], [data-mrm]'); if (!b) return;
    if (b.id === 'm-addlink') { var u = $('#m-link').value.trim(); if (!/^https:\/\//i.test(u)) { alert('Links must start with https://'); return; } S.media.push({ kind: 'video', url: u, cap: '' }); $('#m-link').value = ''; renderMedia(); return; }
    if (b.dataset.mrm != null) { S.media.splice(+b.dataset.mrm, 1); renderMedia(); return; }
    var m = S.media[+b.dataset.minsert]; if (!m || !m.url) return; var ta = $('#s-body');
    var line = (m.kind === 'video' ? '!video[' : '![') + (m.cap || '').replace(/[\[\]\n]/g, ' ') + '](' + m.url + ')';
    insertBlock(ta, line + '\n'); m.used = true; fire('#s-body'); renderMedia(); toast('Inserted in the story at your cursor');
  });
  function showImg(sel, url) { $(sel).innerHTML = url ? '<img src="' + esc(url) + '" alt=""><button class="btn line sm" type="button" data-rmimg="' + sel + '">Remove photo</button>' : ''; }

  /* ---------------- tabs and overview ---------------- */
  var TABS = { fire: ['Incident map', 'Add and update incidents on the public live map.'], danger: ['Fire danger', 'Today’s and tomorrow’s ratings and Total Fire Bans by district.'], brief: ['Briefing and posts', 'A daily briefing and ready-to-edit social posts.'], handover: ['Shift handover', 'Notes for the next person on the Desk.'], team: ['Team', 'The people behind StateWatch: profiles, photos and the public team page.'], profile: ['My profile', 'Your name, photo and bio. Username changes are approved by the owner.'], overview: ['Overview', 'What is happening across the newsroom right now.'], live: ['Live coverage', 'Run live coverage and post updates as they happen.'], stories: ['Stories', 'Write, publish and correct stories.'], comments: ['Reader questions', 'Questions from readers. Nothing is public until you reply.'], analytics: ['Analytics', 'Who is reading what, across the whole website.'], breaking: ['Site banner', 'A red banner across every page, for urgent official warnings.'] };
  function openTab(n) {
    if (!TABS[n]) n = 'overview';
    $$('[data-t]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.t === n)); });
    Object.keys(TABS).forEach(function (k) { $('#t-' + k).hidden = k !== n; });
    $('#dk-title').textContent = TABS[n][0]; $('#dk-sub').textContent = TABS[n][1];
    if (n === 'comments') loadComments(); if (n === 'overview') { renderOverview(); if (window.SWFire) window.SWFire.overview(); }
    if (window.SWTeam) window.SWTeam.onTab(n);
    if (window.SWFire) window.SWFire.onTab(n);
    window.scrollTo({ top: 0 });
  }
  function renderOverview() {
    var g = (S.by.general || {}), bk = g.breaking || {};
    function air(ev, name, ch) {
      var st = ev && ev.status !== 'ended' ? ev.status : '';
      return '<button type="button" class="chn' + (st === 'live' ? ' on' : '') + (st === 'paused' ? ' pz' : '') + '" data-go="live" data-chn="' + ch + '"><span class="cn">' + name + '</span><span class="cs"><i></i>' + (st === 'live' ? 'On air' : st === 'paused' ? 'Paused' : 'Off air') + '</span><b>' + (st ? esc(ev.title) : 'No coverage running') + '</b><span class="wv" aria-hidden="true"><s></s><s></s><s></s><s></s><s></s><s></s><s></s><s></s><s></s><s></s></span></button>';
    }
    var gl = g.event && g.event.status === 'live', cl = false;
    $('#onair').className = 'onair' + (gl || cl ? ' hot' : '');
    $('#onair').innerHTML = '<div class="oa-h"><p>' + (gl || cl ? 'You are on air' : 'Coverage status') + '</p><h2>' + (gl || cl ? 'Live coverage is running' : 'All quiet. Nothing is live.') + '</h2></div><div class="oa-c">' + air(g.event, 'Live coverage', 'general') + '</div>';
    var newc = (S.cmts || []).filter(function (x) { return x.status === 'new'; }).length;
    $('#kpis').innerHTML =
      '<button type="button" class="kpi" data-go="stories"><span>Stories</span><b>' + S.stories.length + '</b><small>published</small></button>' +
      '<button type="button" class="kpi' + (newc ? ' hot' : '') + '" data-go="comments"><span>Reader questions</span><b>' + newc + '</b><small>awaiting a reply</small></button>' +
      '<button type="button" class="kpi' + (bk.active ? ' hot' : '') + '" data-go="breaking"><span>Site banner</span><b>' + (bk.active ? 'On' : 'Off') + '</b><small>' + (bk.active ? esc(bk.text) : 'Not showing') + '</small></button>' + (window.SWTeam ? window.SWTeam.kpi() : '');
    var l = S.stories.slice().sort(function (a, b) { return new Date(b.published || 0) - new Date(a.published || 0); });
    $('#ov-stories').innerHTML = l.length ? l.slice(0, 4).map(function (s) { return '<div class="dpost"><div><b>' + esc(s.title) + '</b><small>' + esc(s.section || 'Update') + ' · ' + esc(NR.ago(s.published)) + '</small></div></div>'; }).join('') : '<p class="hint">No stories published yet.</p>';
    var f = [];
    [['general', 'Live']].forEach(function (p) { var d = S.by[p[0]]; ((d && d.posts) || []).slice(-6).forEach(function (x) { f.push({ t: x.time, k: p[1], a: (x.headline || NR.plain(x.body || '', 80)), w: x.author }); }); });
    S.stories.forEach(function (s) { f.push({ t: s.published, k: 'Update', a: s.title, w: s.author }); });
    (S.cmts || []).slice(0, 8).forEach(function (x) { f.push({ t: x.time, k: 'Question', a: x.name + ': ' + NR.plain(x.message || '', 70) }); });
    f = f.filter(function (x) { return x.t; }).sort(function (a, b) { return new Date(b.t) - new Date(a.t); }).slice(0, 10);
    $('#feed').innerHTML = f.length ? f.map(function (x) { return '<li class="k-' + x.k.toLowerCase().replace(/\s+/g, '') + '"><span class="fk">' + esc(x.k) + '</span><span class="fa">' + esc(x.a) + (x.w ? ' <em>' + esc(x.w) + '</em>' : '') + '</span><time>' + esc(NR.ago(x.t)) + '</time></li>'; }).join('') : '<li class="none">Nothing yet. Activity shows here as your team publishes.</li>';
  }
  /* toasts */
  function toast(msg) { var box = $('#toasts'); if (!box) return; var d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; box.appendChild(d); setTimeout(function () { d.classList.add('out'); setTimeout(function () { d.remove(); }, 400); }, 3600); }
  /* draft autosave: fields are saved while you type and restored if the page is reloaded */
  var DRAFTS = ['#s-head', '#s-stand', '#s-body', '#p-head', '#p-body', '#ci-name', '#ci-sum'];
  function draftKey(sel) { return 'sw_draft_' + sel.slice(1); }
  function drafts(restore) {
    var n = 0;
    DRAFTS.forEach(function (sel) {
      var el = $(sel); if (!el) return;
      try {
        if (restore) { var v = localStorage.getItem(draftKey(sel)); if (v && !el.value) { el.value = v; n++; } }
        else if (el.value) localStorage.setItem(draftKey(sel), el.value); else localStorage.removeItem(draftKey(sel));
      } catch (e) { }
    });
    if (restore && n) toast('Draft restored. Nothing was lost.');
  }
  setInterval(function () { if (document.body.classList.contains('dk-on')) drafts(false); }, 1500);
  try { var dd = new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Australia/Melbourne' }); $('#dk-date').textContent = dd; } catch (e) { }
  setInterval(function () { if (!$('#t-overview').hidden && !document.hidden) renderOverview(); }, 5000);

  /* ---------------- command palette (Ctrl/Cmd + K) ---------------- */
  var pal = $('#pal'), palQ = $('#pal-q'), palL = $('#pal-l'), palSel = 0, palItems = [];
  function palActions() {
    var a = Object.keys(TABS).map(function (k) { return { t: TABS[k][0], s: 'Go to section', f: function () { openTab(k); } }; });
    a.push({ t: 'Write a story', s: 'Stories', f: function () { openTab('stories'); setTimeout(function () { $('#s-head').focus(); }, 60); } });
    a.push({ t: 'Post a live update', s: 'Live coverage', f: function () { openTab('live'); setTimeout(function () { var c = $('#p-body'); if (c && !$('#composer').hidden) c.focus(); }, 60); } });
    a.push({ t: 'Open the formatting guide', s: 'Help', f: function () { $('#open-guide').click(); } });
    a.push({ t: 'Toggle dark mode', s: 'Appearance', f: function () { $('#dk-theme').click(); } });
    a.push({ t: 'View the public site', s: 'Opens in a new tab', f: function () { window.open('index.html', '_blank'); } });
    return a;
  }
  function palRender() {
    var q = palQ.value.trim().toLowerCase();
    palItems = palActions().filter(function (x) { return !q || (x.t + ' ' + x.s).toLowerCase().indexOf(q) > -1; });
    palSel = Math.min(palSel, Math.max(0, palItems.length - 1));
    palL.innerHTML = palItems.length ? palItems.map(function (x, i) { return '<li role="option" data-i="' + i + '" aria-selected="' + (i === palSel) + '"><b>' + esc(x.t) + '</b><small>' + esc(x.s) + '</small></li>'; }).join('') : '<li class="none">Nothing matches.</li>';
  }
  function palOpen() { if (!document.body.classList.contains('dk-on')) return; palQ.value = ''; palSel = 0; palRender(); if (!pal.open) pal.showModal(); palQ.focus(); }
  function palRun(i) { var x = palItems[i]; if (!x) return; pal.close(); x.f(); }
  document.addEventListener('keydown', function (e) { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.open ? pal.close() : palOpen(); } });
  palQ.addEventListener('input', function () { palSel = 0; palRender(); });
  palQ.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); palSel = Math.min(palItems.length - 1, palSel + 1); palRender(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = Math.max(0, palSel - 1); palRender(); }
    else if (e.key === 'Enter') { e.preventDefault(); palRun(palSel); }
  });
  palL.addEventListener('click', function (e) { var li = e.target.closest('[data-i]'); if (li) palRun(+li.dataset.i); });
  pal.addEventListener('click', function (e) { if (e.target === pal) pal.close(); });
  $('#dk-search').addEventListener('click', palOpen);

  /* ---------------- connect ---------------- */
  function connect() {
    tok = ($('#token').value || '').trim(); var login = '';
    if (!tok) { say('#connect-status', 'Paste your GitHub token.', 'err'); return Promise.resolve(); }
    try { localStorage.setItem('sw_notrack', '1'); } catch (e) { }
    return api('GET', '/user').then(function (u) { login = u.login || ''; if (!login) throw new Error('Could not identify your GitHub account from that token.'); return api('GET', '/repos/' + SW.repo); }).then(function (r) {
      if (!r.permissions || !r.permissions.push) throw new Error('This token cannot write to the repository. It needs Contents: Read and write.');
      return api('GET', '/repos/' + SW.repo + '/branches/' + SW.newsBranch).catch(function () { throw new Error('The "' + SW.newsBranch + '" branch was not found.'); });
    }).then(function () {
      ss('sw_tok', tok);
      return window.SWTeam.signIn(login, who(), role());
    }).then(function () {
      return Promise.all([readFile('live.json'), readFile('stories.json'), readFile('live-cyber.json'), readFile('cyber.json')]);
    }).then(function (r) {
      S.by.general = liveDefault(r[0].data); S.by.cyber = liveDefault(r[2].data); S.live = S.by[S.ch]; S.stories = (r[1].data && r[1].data.stories) || []; S.cyber = r[3].data && r[3].data.incidents ? r[3].data : { incidents: [] };
      $('#app').hidden = false; $('#connect').hidden = true; $('#out-btn').hidden = false; $('#dk-in').hidden = true; $('#dk-head').hidden = false; $('#dk-nav').hidden = false; $('#dk-search').hidden = false; document.body.classList.add('dk-on');
      window.SWTeam.identity();
      renderLive(); renderStories(); fillBreaking(); renderCyber(); startComments(); drafts(true); openTab('overview');
    }).catch(function (e) { tok = ''; say('#connect-status', e.message === 'Bad credentials' ? 'That token was not accepted.' : e.message, 'err'); });
  }

  /* ---------------- live coverage ---------------- */
  var STS = [
    ['live', 'Live', 'Readers see updates as they happen.'],
    ['paused', 'Paused', 'A short break. Readers see a banner saying when you are back.'],
    ['ended', 'Ended', 'Coverage is finished. The page stays up as a record.']
  ];
  function fireForm(f) {
    f = f || {};
    var lv = ['', 'Advice', 'Watch and Act', 'Emergency Warning'], st = ['', 'Going', 'Being controlled', 'Under control', 'Safe'];
    function opt(a, v) { return a.map(function (x) { return '<option value="' + esc(x) + '"' + (x === (v || '') ? ' selected' : '') + '>' + esc(x || 'Not set') + '</option>'; }).join(''); }
    return '<fieldset class="ffire" style="display:none"><legend>Fire details</legend>' +
      '<label class="f">Fire name<input class="in" id="f-name" maxlength="80" placeholder="e.g. Heathcote fire" value="' + esc(f.name || '') + '"></label>' +
      '<label class="f">Location<input class="in" id="f-loc" maxlength="120" placeholder="e.g. Heathcote, Greater Bendigo" value="' + esc(f.location || '') + '"></label>' +
      '<label class="f">Warning level<select class="in" id="f-lvl">' + opt(lv, f.level) + '</select></label>' +
      '<label class="f">Fire status<select class="in" id="f-st">' + opt(st, f.status) + '</select></label>' +
      '<label class="f">Size<input class="in" id="f-size" maxlength="40" placeholder="e.g. 1,200 hectares" value="' + esc(f.size || '') + '"></label>' +
      '<label class="f">Official information link<small>VicEmergency or CFA page. Must start with https://</small><input class="in" id="f-url" maxlength="300" placeholder="https://" value="' + esc(f.url || '') + '"></label></fieldset>';
  }
  function readFire() {
    var u = ($('#f-url').value || '').trim(); if (u && !/^https:\/\//i.test(u)) throw new Error('Official link must start with https://');
    var f = { name: $('#f-name').value.trim(), location: $('#f-loc').value.trim(), level: $('#f-lvl').value, status: $('#f-st').value, size: $('#f-size').value.trim(), url: u };
    return (f.name || f.location || f.level || f.status || f.size || f.url) ? f : null;
  }
  function renderLive() {
    var d = S.live, ev = d.event, el = $('#live-state');
    if (!ev) {
      el.innerHTML = '<h2>Start live coverage: ' + esc(SW.channels[S.ch].label) + '</h2><p class="sub">Only one live event runs at a time on this channel. ' + (S.ch === 'cyber' ? 'Readers see it on the Cyber Attacks page, the Newsroom and the site banner.' : 'Readers see it at the top of the Newsroom and in the site banner.') + '</p>' +
        '<label class="f">Live coverage title<input class="in" id="l-title" maxlength="140" placeholder="e.g. Budget night: live updates"></label>' +
        fireForm() +
        '<label class="f">What we know<small>The summary readers see first. Keep it short and factual.</small><textarea class="in" id="l-sum" data-editor style="min-height:110px"></textarea></label>' +
        '<div class="row-btn"><button class="btn primary" id="l-go" type="button">Go live</button><span class="status" id="l-status" role="status"></span></div>';
      mountEditors(el);
      $('#composer').hidden = true; $('#posts-card').hidden = d.posts.length === 0; return renderPosts();
    }
    var st = STS.some(function (x) { return x[0] === ev.status; }) ? ev.status : 'ended';
    el.innerHTML = '<h2><span class="pill-ok ' + st + '">' + esc(NR.STATUS[st].badge) + '</span>Coverage settings · ' + esc(SW.channels[S.ch].label) + '</h2><p class="sub">Choose what readers see. You can change this at any time.</p>' +
      '<div class="stsel" role="group" aria-label="Coverage status">' + STS.map(function (x) { return '<button type="button" class="s-' + x[0] + '" data-st="' + x[0] + '" aria-pressed="' + (x[0] === st) + '"><span><i></i>' + x[1] + '</span><small>' + x[2] + '</small></button>'; }).join('') + '</div>' +
      '<label class="f" id="resume-f"' + (st === 'paused' ? '' : ' hidden') + '>Back-at note <small>Shown to readers while paused, e.g. "Back at 10:00 AM Melbourne time".</small><input class="in" id="l-resume" maxlength="140" value="' + esc(ev.resume || '') + '"></label>' +
      '<label class="f">Title<input class="in" id="l-title" maxlength="140" value="' + esc(ev.title) + '"></label>' + fireForm(ev.fire) +
      '<label class="f">What we know<small>The summary readers see first.</small><textarea class="in" id="l-sum" data-editor style="min-height:110px">' + esc(ev.summary || '') + '</textarea></label>' +
      '<div class="row-btn"><button class="btn dark" id="l-save" type="button">Save details</button>' +
      '<button class="btn line" id="l-arch" type="button">Archive and start new coverage</button><button class="btn danger" id="l-del" type="button">Delete coverage</button><a class="btn line" href="' + esc(SW.channels[S.ch].page) + '" target="_blank" rel="noopener">Open live page</a><span class="status" id="l-status" role="status"></span></div>';
    mountEditors(el);
    $('#composer').hidden = false; $('#posts-card').hidden = false; renderPosts();
  }
  function renderArchive() {
    var a = (S.live.archive || []).slice().reverse(), card = $('#arch-card');
    card.hidden = !a.length;
    $('#arch-list').innerHTML = a.map(function (x) {
      return '<div class="dpost"><div><b>' + esc(x.title) + '</b><small>' + esc(NR.date(x.started)) + ' · ' + (x.posts || 0) + ' updates</small></div><div class="mini"><a class="btn line sm" style="padding:7px 11px;font-size:.82rem" href="live.html?id=' + encodeURIComponent(x.id) + '" target="_blank" rel="noopener">View</a><button type="button" data-adel="' + esc(x.id) + '">Delete</button></div></div>';
    }).join('');
  }
  function delFile(path) {
    return readFile(path).then(function (f) { return f.sha ? api('DELETE', '/repos/' + SW.repo + '/contents/' + path, { message: 'Delete live coverage', sha: f.sha, branch: SW.newsBranch }) : null; });
  }
  function renderPosts() {
    renderArchive();
    var p = S.live.posts.slice().sort(function (a, b) { return new Date(b.time) - new Date(a.time); });
    $('#posts-list').innerHTML = p.length ? p.map(function (x) {
      return '<div class="dpost"><div><b>' + (x.pinned ? '<span class="tagk" style="background:rgba(74,90,115,.16);color:var(--muted)">Pinned</span>' : '') + (x.replyTo ? '<span class="tagk" style="background:rgba(31,95,214,.14);color:#1f5fd6">Reply</span>' : '') + (x.kind === 'key' ? '<span class="tagk">Key event</span>' : x.kind === 'breaking' ? '<span class="tagk breaking">Breaking</span>' : '') + esc(x.headline || NR.plain(x.body, 90)) + '</b><small>' + esc(NR.stamp(x.time)) + ' · ' + esc(x.author || '') + (x.edited ? ' · edited' : '') + '</small></div>' +
        '<div class="mini"><button type="button" data-ppin="' + esc(x.id) + '">' + (x.pinned ? 'Unpin' : 'Pin') + '</button><button type="button" data-pedit="' + esc(x.id) + '">Edit</button><button type="button" data-pdel="' + esc(x.id) + '">Delete</button></div></div>';
    }).join('') : '<p class="hint">No updates yet.</p>';
  }
  function resetComposer() {
    S.editPost = null; S.pImg = ''; S.reply = null; showReply(); ['#p-head', '#p-body', '#p-credit'].forEach(function (s) { $(s).value = ''; }); $('#p-file').value = ''; $('#p-kind').value = 'update'; $('#p-own').checked = false; $('#p-pin').checked = false; $('#p-credit').disabled = false; $('#p-tpl').value = '';
    showImg('#p-imgprev', ''); fire('#p-body'); $('#comp-title').textContent = 'Post an update'; $('#p-send').textContent = 'Post update'; $('#p-cancel').hidden = true; ls('sw_draft_post', '');
  }
  function sendPost() {
    var body = $('#p-body').value.trim(), head = $('#p-head').value.trim(), file = $('#p-file').files[0];
    if (!who()) throw new Error('Enter your name at the top (reload and connect again).');
    if (!body && !head) throw new Error('Write an update first.');
    var own = $('#p-own').checked;
    if ((file || S.pImg) && !own && !$('#p-credit').value.trim()) throw new Error('Add a photo credit and source, or tick "This photo is ours".');
    var editing = S.editPost;
    return (file ? upload(file) : Promise.resolve(S.pImg)).then(function (img) {
      var post = { kind: $('#p-kind').value, headline: head, body: body, image: img || '', credit: img && !own ? $('#p-credit').value.trim() : '', ownPhoto: !!(img && own), pinned: $('#p-pin').checked };
      var rp = S.reply; if (rp && !editing) post.replyTo = { name: rp.name, text: rp.message };
      return mutLive(function (d) {
        if (!d.event) throw new Error('There is no live coverage running.');
        if (editing) {
          var i = d.posts.findIndex(function (x) { return x.id === editing; });
          if (i < 0) throw new Error('That update no longer exists.');
          Object.assign(d.posts[i], post, { edited: now() });
        } else {
          d.posts.push(Object.assign({ id: 'p' + uid(), time: now(), author: who(), role: role() }, post));
        }
      }, editing ? 'Edit live update' : 'Live update');
    }).then(function () { var rp = S.reply; if (rp && !editing) markComment(rp.id, 'replied'); resetComposer(); renderPosts(); });
  }

  /* ---------------- stories ---------------- */
  function renderStories() {
    $('#s-sec').innerHTML = SW.sections.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('');
    $('#s-list').innerHTML = S.stories.length ? S.stories.map(function (s) {
      return '<div class="dpost"><div><b>' + esc(s.title) + '</b><small>' + esc(s.section || '') + ' · ' + esc(NR.stamp(s.published)) + (s.featured ? ' · Featured' : '') + '</small></div><div class="mini"><button type="button" data-sedit="' + esc(s.id) + '">Edit</button><a class="btn line sm" style="padding:7px 11px;font-size:.82rem" href="story.html?id=' + encodeURIComponent(s.id) + '" target="_blank" rel="noopener">View</a></div></div>';
    }).join('') : '<p class="hint">No stories published yet.</p>';
  }
  function storyForm() {
    return { title: $('#s-head').value.trim(), standfirst: $('#s-stand').value.trim(), section: $('#s-sec').value, tags: $('#s-tags').value.split(',').map(function (t) { return t.trim(); }).filter(Boolean).slice(0, 8), body: $('#s-body').value.trim(), featured: $('#s-feat').value === '1', credit: $('#s-own').checked ? '' : $('#s-credit').value.trim(), ownPhoto: $('#s-own').checked };
  }
  function resetStory() {
    S.editStory = null; S.sImg = ''; ['#s-head', '#s-stand', '#s-tags', '#s-body', '#s-credit', '#s-corrtext'].forEach(function (s) { $(s).value = ''; }); $('#s-file').value = ''; $('#s-vlink').value = ''; S.media = []; renderMedia(); $('#s-feat').value = '0'; $('#s-own').checked = false; $('#s-credit').disabled = false;
    showImg('#s-imgprev', ''); fire('#s-body'); $('#s-title').textContent = 'New story'; $('#s-pub').textContent = 'Publish update'; $('#s-new').hidden = true; $('#s-corr').hidden = true; $('#s-preview').hidden = true; ls('sw_draft_story', '');
  }
  function publishStory() {
    var f = storyForm(), file = $('#s-file').files[0], editing = S.editStory, isVid = !!file && (/^video\//.test(file.type) || /\.(mp4|webm|mov|m4v)$/i.test(file.name)), vlink = $('#s-vlink').value.trim();
    if (vlink && !/^https:\/\//i.test(vlink)) throw new Error('The video link must start with https://');
    if (!who()) throw new Error('Enter your name at the top (reload and connect again).');
    if (!f.title || !f.body) throw new Error('A headline and story text are required.');
    if ((file || S.sImg) && !f.ownPhoto && !f.credit) throw new Error('Add a photo credit and source, or tick "This photo is ours".');
    return Promise.all([(file && !isVid) ? upload(file) : Promise.resolve(S.sImg), isVid ? uploadVideo(file) : Promise.resolve(vlink)]).then(function (mm) {
      var img = mm[0], vid = mm[1], mine = img || (isVid ? vid : '');
      return mutate('stories.json', function (d) {
        d = d || { stories: [] }; d.stories = d.stories || [];
        if (editing) {
          var i = d.stories.findIndex(function (x) { return x.id === editing; });
          if (i < 0) throw new Error('That story no longer exists.');
          Object.assign(d.stories[i], f, { image: img || '', video: vid || '', credit: mine ? f.credit : '', ownPhoto: !!(mine && f.ownPhoto), updated: now() });
        } else {
          d.stories.unshift(Object.assign({ id: slug(f.title) + '-' + uid().slice(-4), author: who(), role: role(), published: now(), updated: now(), corrections: [] }, f, { image: img || '', video: vid || '', credit: mine ? f.credit : '', ownPhoto: !!(mine && f.ownPhoto) }));
        }
        d.updated = now(); return d;
      }, editing ? 'Edit story' : 'Publish update');
    }).then(function (d) { S.stories = d.stories; renderStories(); resetStory(); });
  }
  function loadStory(id) {
    var s = S.stories.filter(function (x) { return x.id === id; })[0]; if (!s) return;
    S.editStory = id; S.sImg = s.image || '';
    $('#s-head').value = s.title; $('#s-stand').value = s.standfirst || ''; $('#s-sec').value = s.section || SW.sections[0]; $('#s-tags').value = (s.tags || []).join(', ');
    $('#s-body').value = s.body || ''; fire('#s-body'); $('#s-credit').value = s.credit || ''; $('#s-own').checked = !!s.ownPhoto; $('#s-credit').disabled = !!s.ownPhoto; $('#s-feat').value = s.featured ? '1' : '0'; showImg('#s-imgprev', S.sImg); $('#s-vlink').value = s.video || '';
    $('#s-title').textContent = 'Edit story'; $('#s-pub').textContent = 'Save changes'; $('#s-new').hidden = false; $('#s-corr').hidden = false;
    $('#s-head').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /* ---------------- breaking ---------------- */
  function fillBreaking() { var b = (S.by.general || {}).breaking || {}; $('#b-text').value = b.active ? b.text : ''; $('#b-link').value = b.active ? (b.link || '') : ''; $('#b-prev').innerHTML = b.active && b.text ? '<div class="bar breaking"><b>Breaking</b><span>' + esc(b.text) + '</span></div>' : ''; }

  function setStatus(btn) {
    var to = btn.dataset.st; if (btn.getAttribute('aria-pressed') === 'true') return;
    if (to === 'ended' && !confirm('End this coverage? Readers will see it as ended. You can switch back to Live or Paused later.')) return;
    var rs = ($('#l-resume') || { value: '' }).value.trim();
    $$('.stsel button').forEach(function (b) { b.disabled = true; }); say('#l-status', 'Working…');
    mutLive(function (d) {
      if (!d.event) throw new Error('There is no live coverage running.');
      d.event.status = to; d.event.ended = to === 'ended' ? now() : null;
      if (to === 'paused') d.event.resume = rs || d.event.resume || ''; else delete d.event.resume;
    }, to === 'live' ? 'Coverage live' : to === 'paused' ? 'Pause coverage' : 'End coverage').then(function () { renderLive(); say('#l-status', to === 'live' ? 'You are live.' : to === 'paused' ? 'Coverage paused.' : 'Coverage ended.', 'ok'); }, function (e) { renderLive(); say('#l-status', e.message || String(e), 'err'); });
  }

  /* ---------------- channels ---------------- */
  function switchChannel(ch) {
    if (!SW.channels[ch] || ch === S.ch) return;
    S.ch = ch; S.live = S.by[ch]; resetComposer(); say('#p-status', '');
    $$('[data-ch]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.ch === ch)); });
    renderLive();
  }
  document.addEventListener('change', function (e) {
    if (e.target.id === 'p-own') $('#p-credit').disabled = e.target.checked;
    if (e.target.id === 's-own') $('#s-credit').disabled = e.target.checked;
    if (e.target.id === 'p-tpl') { var k = e.target.value; e.target.value = ''; if (k) tpl(k); }
  });
  var TPL = {
    warning: '!alert **Official warning:** \n\nSource: ',
    change: '**Conditions change:** \n\nWind: \nFire behaviour: \nAffected communities: ',
    relief: '!success **Relief centre:** \n\nLocation: \nOpen: ',
    road: '**Road closure:** \n\nRoad: \nBetween: ',
    source: '> \n> — ',
    unconfirmed: '!warning **Unconfirmed:** StateWatch has not been able to verify this independently. We will update when it is confirmed.',
    confirmed: '!success **Confirmed:** ',
    explainer: '### What this means\n- \n- \n\n-# Source: '
  };
  function tpl(k) { var ta = $('#p-body'), a = ta.selectionStart; ta.value = ta.value.slice(0, a) + (a && ta.value[a - 1] !== '\n' ? '\n' : '') + TPL[k] + ta.value.slice(ta.selectionEnd); ta.focus(); ta.dispatchEvent(new Event('input', { bubbles: true })); }

  /* ---------------- cyber incident tracker ---------------- */
  var SECTORS = ['Retail', 'Telecommunications', 'Health', 'Finance and banking', 'Government', 'Education', 'Technology', 'Energy and utilities', 'Transport and logistics', 'Other'];
  function renderCyber() {
    $('#ci-sector').innerHTML = SECTORS.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('');
    var list = (S.cyber.incidents || []).slice().sort(function (a, b) { return new Date(b.updated || b.date) - new Date(a.updated || a.date); });
    $('#ci-list').innerHTML = list.length ? list.map(function (i) {
      return '<div class="dpost"><div><b><span class="tagk' + (NR.incStatus(i) === 'active' ? ' breaking' : '') + '">' + esc(NR.INC[NR.incStatus(i)].label) + '</span>' + esc(i.name) + '</b><small>' + esc(i.sector || '') + ' · updated ' + esc(NR.stamp(i.updated || i.date)) + '</small></div><div class="mini"><button type="button" data-iedit="' + esc(i.id) + '">Edit</button><button type="button" data-idel="' + esc(i.id) + '">Delete</button></div></div>';
    }).join('') : '<p class="hint">No incidents listed yet.</p>';
  }
  function parseLinks(t) { return String(t || '').split('\n').map(function (l) { var m = l.split('|'); var url = (m.pop() || '').trim(), label = (m.join('|') || '').trim(); return /^https:\/\//i.test(url) ? { label: label || url, url: url } : null; }).filter(Boolean).slice(0, 8); }
  function resetIncident() {
    S.editInc = null; ['#ci-name', '#ci-aff', '#ci-sum', '#ci-adv', '#ci-links', '#ci-date'].forEach(function (x) { $(x).value = ''; }); $('#ci-status').value = 'active'; $('#ci-sector').value = SECTORS[0];
    fire('#ci-sum'); fire('#ci-adv'); $('#ci-title').textContent = 'Add a cyber incident'; $('#ci-save').textContent = 'Publish incident'; $('#ci-new').hidden = true;
  }
  function saveIncident() {
    var f = { name: $('#ci-name').value.trim(), sector: $('#ci-sector').value, status: $('#ci-status').value, date: $('#ci-date').value ? new Date($('#ci-date').value + 'T12:00:00+11:00').toISOString() : now(), affected: $('#ci-aff').value.trim(), summary: $('#ci-sum').value.trim(), advice: $('#ci-adv').value.trim(), links: parseLinks($('#ci-links').value) };
    if (!f.name || !f.summary) throw new Error('An incident name and a description of what happened are required.');
    var editing = S.editInc;
    return mutate('cyber.json', function (d) {
      d = d || { incidents: [] }; d.incidents = d.incidents || [];
      if (editing) { var i = d.incidents.findIndex(function (x) { return x.id === editing; }); if (i < 0) throw new Error('That incident no longer exists.'); Object.assign(d.incidents[i], f, { updated: now() }); }
      else d.incidents.unshift(Object.assign({ id: slug(f.name) + '-' + uid().slice(-4), updated: now() }, f));
      d.updated = now(); return d;
    }, editing ? 'Update cyber incident' : 'Add cyber incident').then(function (d) { S.cyber = d; renderCyber(); resetIncident(); });
  }
  function loadIncident(id) {
    var i = S.cyber.incidents.filter(function (x) { return x.id === id; })[0]; if (!i) return;
    S.editInc = id; $('#ci-name').value = i.name; $('#ci-sector').value = i.sector || SECTORS[0]; $('#ci-status').value = NR.incStatus(i); $('#ci-date').value = i.date ? i.date.slice(0, 10) : ''; $('#ci-aff').value = i.affected || '';
    $('#ci-sum').value = i.summary || ''; $('#ci-adv').value = i.advice || ''; $('#ci-links').value = (i.links || []).map(function (l) { return l.label + ' | ' + l.url; }).join('\n'); fire('#ci-sum'); fire('#ci-adv');
    $('#ci-title').textContent = 'Edit incident'; $('#ci-save').textContent = 'Save changes'; $('#ci-new').hidden = false; $('#ci-name').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function delIncident(id) {
    var i = S.cyber.incidents.filter(function (x) { return x.id === id; })[0]; if (!i || !confirm('Delete "' + i.name + '" from the tracker? This cannot be undone.')) return;
    mutate('cyber.json', function (d) { d = d || { incidents: [] }; d.incidents = (d.incidents || []).filter(function (x) { return x.id !== id; }); d.updated = now(); return d; }, 'Delete cyber incident').then(function (d) { S.cyber = d; renderCyber(); if (S.editInc === id) resetIncident(); }, function (er) { alert(er.message); });
  }

  /* ---------------- reader comments (via the Cloudflare Worker in /worker) ---------------- */
  var cFilter = 'new', cTimer = null;
  function cmtApi(method, path, body) {
    var key = ss('sw_ckey') || '';
    return fetch(SW.commentsApi.replace(/\/$/, '') + path, { method: method, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' }).then(function (r) {
      if (r.status === 401) { var e = new Error('That comments key was not accepted.'); e.status = 401; throw e; }
      if (!r.ok) throw new Error('The comments service returned an error (' + r.status + ').');
      return r.json();
    }, function () { throw new Error('Could not reach the comments service.'); });
  }
  function startComments() {
    $('#cm-setup').hidden = !!SW.commentsApi; $('#cm-main').hidden = !SW.commentsApi;
    if (!SW.commentsApi) return; loadComments(true);
    clearInterval(cTimer); cTimer = setInterval(function () { if (!document.hidden) loadComments(true); }, 20000);
  }
  function loadComments(quiet) {
    if (!SW.commentsApi) return;
    if (!ss('sw_ckey')) { $('#cm-keybox').hidden = false; $('#cm-list').innerHTML = '<p class="hint">Enter your comments key to see reader comments.</p>'; return; }
    $('#cm-keybox').hidden = true; if (!quiet) say('#cm-status', 'Loading…');
    cmtApi('GET', '/list').then(function (r) { S.cmts = r.comments || []; renderComments(); if (!quiet) say('#cm-status', ''); }, function (e) { if (e.status === 401) { ss('sw_ckey', null); $('#cm-keybox').hidden = false; } say('#cm-status', e.message, 'err'); });
  }
  function renderComments() {
    var n = S.cmts.filter(function (c) { return c.status === 'new'; }).length, b = $('#cm-badge'); b.hidden = !n; b.textContent = n;
    document.title = (n ? '(' + n + ') ' : '') + 'Desk | StateWatch Victoria';
    var cnt = { new: n, replied: 0, dismissed: 0, all: S.cmts.length }; S.cmts.forEach(function (c) { if (c.status !== 'new' && cnt[c.status] != null) cnt[c.status]++; });
    $('#cm-filter').innerHTML = ['new', 'replied', 'dismissed', 'all'].map(function (k) { return '<button class="pillbtn" data-cf="' + k + '" aria-pressed="' + (cFilter === k) + '">' + k[0].toUpperCase() + k.slice(1) + ' <span class="n">' + cnt[k] + '</span></button>'; }).join('');
    var list = S.cmts.filter(function (c) { return cFilter === 'all' || c.status === cFilter; });
    $('#cm-list').innerHTML = list.length ? list.map(function (c) {
      return '<div class="cmt"><div class="top"><b>' + esc(c.name) + '</b><span>' + esc(NR.stamp(c.time)) + '</span><span>on ' + esc(c.title || c.event) + '</span><span class="st ' + esc(c.status) + '">' + esc(c.status) + '</span></div><p>' + esc(c.message) + '</p>' +
        '<div class="mini"><button type="button" class="go" data-creply="' + esc(c.id) + '">Reply in coverage</button>' + (c.status === 'dismissed' ? '<button type="button" data-cdismiss="' + esc(c.id) + '" data-to="new">Restore</button>' : '<button type="button" data-cdismiss="' + esc(c.id) + '">Dismiss</button>') + '<button type="button" data-cdel="' + esc(c.id) + '">Delete</button></div></div>';
    }).join('') : '<p class="hint">' + (cFilter === 'new' ? 'No new comments. This page checks every 20 seconds.' : 'Nothing here.') + '</p>';
  }
  document.addEventListener('click', function (e) { var f = e.target.closest('[data-cf]'); if (f) { cFilter = f.dataset.cf; renderComments(); } });
  function markComment(id, status) {
    return cmtApi('POST', '/status', { id: id, status: status }).then(function () { S.cmts.forEach(function (c) { if (c.id === id) c.status = status; }); renderComments(); }, function (er) { say('#cm-status', er.message, 'err'); });
  }
  function showReply() {
    var el = $('#p-reply'); if (!S.reply) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false; el.innerHTML = '<b>Replying to ' + esc(S.reply.name) + '</b><p>' + esc(S.reply.message) + '</p><button type="button" id="p-reply-x">Remove quote</button>';
  }
  document.addEventListener('click', function (e) { if (e.target.id === 'p-reply-x') { S.reply = null; showReply(); } });
  function startReply(id) {
    var c = S.cmts.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    var ch = c.channel === 'cyber' ? 'cyber' : 'general';
    if (ch !== S.ch) switchChannel(ch);
    if (!S.live || !S.live.event || S.live.event.id !== c.event) { if (!confirm('That comment was sent on different coverage from the one currently running here. Reply anyway?')) return; }
    openTab('live');
    S.editPost = null; S.reply = { id: c.id, name: c.name, message: c.message }; showReply(); $('#comp-title').textContent = 'Reply to ' + c.name; $('#p-send').textContent = 'Post reply'; $('#p-cancel').hidden = false;
    $('#composer').hidden = false; $('#composer').scrollIntoView({ behavior: 'smooth' }); setTimeout(function () { $('#p-body').focus(); }, 400);
  }

  /* ---------------- formatting editor ---------------- */
  var GUIDE = [
    ['Photos and videos', [
      ['No typing needed', 'Use the "Photos and videos in the story" box under the editor: upload a photo or video, add a caption, then press Insert. The toolbar Photo and Video buttons do the same at your cursor.']]],
    ['Text style', [
      ['**bold**', ''], ['*italic*', ''], ['__underline__', ''], ['~~strikethrough~~', ''], ['==highlight==', 'Marks a key phrase.'], ['`code`', 'For names, codes or file paths.'], ['||spoiler||', 'Hidden until the reader clicks it.']]],
    ['Quotes', [
      ['> A single-line quote', 'Start a line with > and a space. Several > lines in a row make one quote.'],
      ['> The statement was made late on Tuesday.\n> — Spokesperson, Department', 'End with a line starting — to credit the source.'],
      ['>>> A longer quote\nthat runs over several\n\nparagraphs\n<<<', 'Starts with >>> and stops at a line with <<< (or the end of the post).']]],
    ['Headings and structure', [
      ['# Large heading', ''], ['## Heading', ''], ['### Small heading', ''], ['-# Small print under a post', 'Good for sources and notes.'], ['---', 'A divider line on its own.']]],
    ['Lists', [
      ['- First point\n- Second point', ''], ['1. Step one\n2. Step two', ''], ['- [ ] Still to confirm\n- [x] Confirmed', 'A checklist.']]],
    ['Call-out boxes', [
      ['!info Services are running as normal.', 'Blue box. A call-out runs until the next blank line.'],
      ['!warning Avoid the area if you can.', 'Amber box.'], ['!alert Leave now if you are in the warning zone.', 'Red box. Use for urgent safety information.'], ['!success Power has been restored.', 'Green box. Use for confirmed good news.']]],
    ['Links and code blocks', [
      ['[Read the warning](https://www.emergency.vic.gov.au/)', 'Links must start with https://'], ['https://www.cfa.vic.gov.au/', 'A bare https:// address becomes a link on its own.'],
      ['```\nline one\nline two\n```', 'Three backticks above and below make a code block.']]]
  ];
  function guideHtml() {
    return '<p class="hint" style="margin:14px 0 0">Type the characters on the left and readers see the result on the right. The toolbar above each editor inserts them for you, and <b>Preview</b> shows exactly what will be published. Nothing here can break existing posts.</p>' +
      GUIDE.map(function (g) {
        return '<h3>' + esc(g[0]) + '</h3>' + g[1].map(function (r) { return '<div class="grow"><pre><code>' + esc(r[0]) + '</code></pre><div class="res rt">' + NR.md(r[0]) + '</div>' + (r[1] ? '<div class="gnote">' + esc(r[1]) + '</div>' : '') + '</div>'; }).join('');
      }).join('') + '<h3>Shortcuts</h3><p class="hint">Ctrl/⌘ + B bold · I italic · U underline · K link</p>';
  }
  function openGuide() { var g = $('#guide'); if (!g.dataset.built) { $('#guide-body').innerHTML = guideHtml(); g.dataset.built = '1'; } if (g.showModal) { if (!g.open) g.showModal(); } else g.setAttribute('open', ''); }
  function wrap(ta, pre, post, ph) {
    var v = ta.value, a = ta.selectionStart, b = ta.selectionEnd, sel = v.slice(a, b);
    if (sel && v.slice(a - pre.length, a) === pre && v.slice(b, b + post.length) === post) {   // toggle off
      ta.value = v.slice(0, a - pre.length) + sel + v.slice(b + post.length); ta.setSelectionRange(a - pre.length, b - pre.length);
    } else {
      var t = sel || ph; ta.value = v.slice(0, a) + pre + t + post + v.slice(b); ta.setSelectionRange(a + pre.length, a + pre.length + t.length);
    }
  }
  function prefixLines(ta, fn) {
    var v = ta.value, a = ta.selectionStart, b = ta.selectionEnd, s0 = v.lastIndexOf('\n', a - 1) + 1, e0 = v.indexOf('\n', b); if (e0 < 0) e0 = v.length;
    var lines = v.slice(s0, e0).split('\n'), out = fn(lines);
    ta.value = v.slice(0, s0) + out.join('\n') + v.slice(e0); ta.setSelectionRange(s0, s0 + out.join('\n').length);
  }
  function togglePrefix(ta, pre) { prefixLines(ta, function (ls) { var all = ls.every(function (l) { return l.indexOf(pre) === 0; }); return ls.map(function (l) { return all ? l.slice(pre.length) : pre + l; }); }); }
  function insertBlock(ta, text) {
    var v = ta.value, a = ta.selectionStart, lead = a > 0 && v[a - 1] !== '\n' ? '\n' : '';
    ta.value = v.slice(0, a) + lead + text + '\n' + v.slice(ta.selectionEnd); var p = a + lead.length + text.length + 1; ta.setSelectionRange(p, p);
  }
  var ACT = {
    bold: function (t) { wrap(t, '**', '**', 'bold text'); }, italic: function (t) { wrap(t, '*', '*', 'italic text'); }, underline: function (t) { wrap(t, '__', '__', 'underlined'); },
    strike: function (t) { wrap(t, '~~', '~~', 'struck out'); }, mark: function (t) { wrap(t, '==', '==', 'highlighted'); }, code: function (t) { wrap(t, '`', '`', 'code'); }, spoiler: function (t) { wrap(t, '||', '||', 'spoiler'); },
    quote: function (t) { togglePrefix(t, '> '); }, bquote: function (t) { var a = t.selectionStart, b = t.selectionEnd, sel = t.value.slice(a, b) || 'Quote text'; t.value = t.value.slice(0, a) + (a && t.value[a - 1] !== '\n' ? '\n' : '') + '>>> ' + sel + '\n<<<\n' + t.value.slice(b); },
    heading: function (t) { togglePrefix(t, '## '); }, bullets: function (t) { togglePrefix(t, '- '); },
    numbers: function (t) { prefixLines(t, function (ls) { var all = ls.every(function (l) { return /^\d+\.\s/.test(l); }); return ls.map(function (l, i) { return all ? l.replace(/^\d+\.\s/, '') : (i + 1) + '. ' + l; }); }); },
    check: function (t) { togglePrefix(t, '- [ ] '); }, rule: function (t) { insertBlock(t, '---'); },
    image: function (t) { putMedia(t, 'image'); }, video: function (t) { putMedia(t, 'video'); },
    link: function (t) {
      var a = t.selectionStart, b = t.selectionEnd, sel = t.value.slice(a, b), url = window.prompt('Link address (must start with https://)', 'https://');
      if (!url) return; if (!/^https:\/\//i.test(url)) { alert('Links must start with https://'); return; }
      var txt = sel || 'link text'; t.value = t.value.slice(0, a) + '[' + txt + '](' + url.trim() + ')' + t.value.slice(b);
    }
  };
  var BAR = [['bold', '<b>B</b>', 'Bold (Ctrl+B)'], ['italic', '<i>I</i>', 'Italic (Ctrl+I)'], ['underline', '<u>U</u>', 'Underline (Ctrl+U)'], ['strike', '<s>S</s>', 'Strikethrough'], ['mark', 'Hl', 'Highlight'], 0,
    ['quote', '❝', 'Quote: > text'], ['bquote', '❞❞', 'Multi-line quote: >>>'], ['heading', 'H', 'Heading'], ['bullets', '•', 'Bullet list'], ['numbers', '1.', 'Numbered list'], ['check', '☑', 'Checklist'], 0,
    ['link', 'Link', 'Insert link (Ctrl+K)'], ['image', 'Photo', 'Insert a photo in the story'], ['video', 'Video', 'Insert a video (YouTube, Vimeo or upload)'], ['code', '&lt;/&gt;', 'Code'], ['spoiler', '▒', 'Spoiler'], ['rule', '—', 'Divider']];
  function mountEditor(ta) {
    if (ta.dataset.ed) return; ta.dataset.ed = '1';
    var box = document.createElement('div'); box.className = 'ed';
    box.innerHTML = '<div class="edbar" role="toolbar" aria-label="Formatting">' + BAR.map(function (x) { return x ? '<button type="button" data-act="' + x[0] + '" title="' + x[2] + '" aria-label="' + x[2] + '">' + x[1] + '</button>' : '<span class="g"></span>'; }).join('') +
      '<select data-callout aria-label="Insert call-out box"><option value="">Call-out…</option><option value="info">Info (blue)</option><option value="warning">Warning (amber)</option><option value="alert">Alert (red)</option><option value="success">Confirmed (green)</option></select>' +
      '<span class="tab"><button type="button" data-view="write" aria-pressed="true">Write</button><button type="button" data-view="preview" aria-pressed="false">Preview</button></span></div>' +
      '<div class="edprev rt" hidden></div><div class="edfoot"><span class="cnt"></span><button type="button" data-guide>Formatting guide</button></div>';
    ta.parentNode.insertBefore(box, ta); box.insertBefore(ta, box.querySelector('.edprev'));
    var prev = box.querySelector('.edprev'), cnt = box.querySelector('.cnt');
    var count = function () { var n = ta.value.length; cnt.textContent = n ? n + ' characters' : 'Quotes, bold, links and more are in the toolbar'; };
    var view = function (v) { var pv = v === 'preview'; prev.hidden = !pv; ta.hidden = pv; if (pv) prev.innerHTML = NR.md(ta.value); box.querySelectorAll('[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.view === v)); }); };
    box.addEventListener('mousedown', function (e) { if (e.target.closest('[data-act]')) e.preventDefault(); });   // keep the selection
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act) { ta.focus(); ACT[b.dataset.act](ta); ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); }
      else if (b.dataset.view) view(b.dataset.view);
      else if ('guide' in b.dataset) openGuide();
    });
    box.querySelector('[data-callout]').addEventListener('change', function (e) { var k = e.target.value; e.target.value = ''; if (!k) return; ta.focus(); insertBlock(ta, '!' + k + ' '); ta.dispatchEvent(new Event('input', { bubbles: true })); });
    ta.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      var k = { b: 'bold', i: 'italic', u: 'underline', k: 'link' }[e.key.toLowerCase()]; if (k) { e.preventDefault(); ACT[k](ta); ta.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    ta.addEventListener('input', count); ta._refresh = function () { count(); view('write'); }; count();
  }
  function mountEditors(root) { Array.prototype.forEach.call((root || document).querySelectorAll('textarea[data-editor]'), mountEditor); }
  function fire(sel) { var el = $(sel); if (el) { el.dispatchEvent(new Event('input', { bubbles: true })); if (el._refresh) el._refresh(); } }

  /* ---------------- events ---------------- */
  document.addEventListener('click', function (e) {
    var t = e.target, id;
    if (t.closest('#connect-btn')) { var b0 = t.closest('button'); b0.disabled = true; connect().then(function () { b0.disabled = false; }); return; }
    var tab = t.closest('[data-t]');
    if (tab) { openTab(tab.dataset.t); return; }
    var go = t.closest('[data-go]'); if (go) { openTab(go.dataset.go); if (go.dataset.chn) { var cb = document.querySelector('#t-live [data-ch="' + go.dataset.chn + '"]'); if (cb) cb.click(); } return; }
    var chb = t.closest('[data-ch]'); if (chb) { switchChannel(chb.dataset.ch); return; }
    var st = t.closest('[data-st]');
    if (st) { setStatus(st); return; }
    var rm = t.closest('[data-rmimg]'); if (rm) { if (rm.dataset.rmimg === '#p-imgprev') { S.pImg = ''; } else { S.sImg = ''; } showImg(rm.dataset.rmimg, ''); return; }
    var btn = t.closest('button'); if (!btn) return;
    switch (btn.id) {
      case 'l-go': run(btn, '#l-status', function () {
        var title = $('#l-title').value.trim(); if (!title) throw new Error('Add a title.'); var fire = readFire();
        return mutLive(function (d) { if (d.event) throw new Error('Coverage is already running.'); d.event = { id: slug(title) + '-' + uid().slice(-4), title: title, summary: $('#l-sum').value.trim(), fire: fire, status: 'live', started: now(), ended: null }; d.posts = []; }, 'Start live coverage').then(renderLive);
      }, 'You are live.'); break;
      case 'l-save': run(btn, '#l-status', function () { var title = $('#l-title').value.trim(), sum = $('#l-sum').value.trim(), rs = ($('#l-resume') || { value: '' }).value.trim(), fire = readFire(); return mutLive(function (d) { d.event.fire = fire; d.event.title = title || d.event.title; d.event.summary = sum; if (d.event.status === 'paused') d.event.resume = rs; }, 'Edit live details').then(renderLive); }, 'Saved.'); break;
      case 'l-del': if (confirm('Permanently delete this live coverage and all ' + S.live.posts.length + ' of its updates? This cannot be undone. Use "Archive" instead if you want to keep a record.') && confirm('Last check: delete "' + S.live.event.title + '" for good?')) run(btn, '#l-status', function () {
        var id = S.live.event.id;
        return mutLive(function (d) { d.event = null; d.posts = []; d.archive = d.archive.filter(function (x) { return x.id !== id; }); }, 'Delete live coverage').then(function () { return delFile('live/' + id + '.json').catch(function () { }); }).then(renderLive);
      }, 'Coverage deleted.'); break;
      case 'l-arch': if (confirm('Archive this coverage and clear the live area so you can start a new one? The old coverage stays available under "Past live coverage".')) run(btn, '#l-status', function () {
        var ev = S.live.event, posts = S.live.posts, aid = ev.id;
        return readFile('live/' + aid + '.json').then(function (f) {
          return writeFile('live/' + aid + '.json', { event: Object.assign({}, ev, { status: 'ended', ended: ev.ended || now() }), posts: posts }, f.sha, 'Archive live coverage');
        }).then(function () { return mutLive(function (d) { d.archive.push({ id: aid, title: ev.title, started: ev.started, ended: ev.ended || now(), posts: posts.length }); d.event = null; d.posts = []; }, 'Clear live area'); }).then(renderLive);
      }, 'Archived.'); break;
      case 'ci-save': run(btn, '#ci-status-msg', saveIncident, 'Published.'); break;
      case 'ci-new': resetIncident(); say('#ci-status-msg', ''); break;
      case 'cm-refresh': loadComments(); break;
      case 'cm-keysave': ss('sw_ckey', $('#cm-key').value.trim()); loadComments(); break;
      case 'p-send': run(btn, '#p-status', sendPost, 'Posted.'); break;
      case 'p-cancel': resetComposer(); say('#p-status', ''); break;
      case 's-prev': var f = storyForm(); var pv = $('#s-preview'); pv.hidden = false; pv.innerHTML = '<div class="art" style="padding:0"><span class="kick">' + esc(f.section) + '</span><h1>' + esc(f.title) + '</h1><p class="stand">' + esc(f.standfirst) + '</p><div class="text">' + NR.md(f.body) + '</div></div>'; break;
      case 's-pub': run(btn, '#s-status', publishStory, 'Published.'); break;
      case 's-new': resetStory(); say('#s-status', ''); break;
      case 's-addcorr': run(btn, '#s-status', function () {
        var txt = $('#s-corrtext').value.trim(); if (!txt) throw new Error('Write the correction note first.');
        return mutate('stories.json', function (d) { var s = d.stories.filter(function (x) { return x.id === S.editStory; })[0]; if (!s) throw new Error('Story not found.'); s.corrections = s.corrections || []; s.corrections.push({ time: now(), text: txt }); s.updated = now(); d.updated = now(); return d; }, 'Add correction note').then(function (d) { S.stories = d.stories; $('#s-corrtext').value = ''; });
      }, 'Correction published.'); break;
      case 's-del': if (confirm('Remove this story from the site? This cannot be undone from here.')) run(btn, '#s-status', function () {
        return mutate('stories.json', function (d) { d.stories = d.stories.filter(function (x) { return x.id !== S.editStory; }); d.updated = now(); return d; }, 'Remove story').then(function (d) { S.stories = d.stories; renderStories(); resetStory(); });
      }, 'Story removed.'); break;
      case 'b-on': run(btn, '#b-status', function () { var tx = $('#b-text').value.trim(); if (!tx) throw new Error('Enter the banner text.'); var lk = $('#b-link').value.trim(); if (lk && !/^https:\/\//.test(lk) && !/^[\w./?=&#-]+$/.test(lk)) throw new Error('The link must start with https:// or be a page on this site.'); return mutLive(function (d) { d.breaking = { active: true, text: tx, link: lk, time: now() }; }, 'Publish breaking banner', 'general'); }, 'Banner is live.'); break;
      case 'b-off': run(btn, '#b-status', function () { return mutLive(function (d) { d.breaking = { active: false, text: '', link: '', time: null }; }, 'Clear breaking banner', 'general').then(function () { $('#b-text').value = ''; $('#b-link').value = ''; }); }, 'Banner cleared.'); break;
    }
    id = btn.dataset.pedit; if (id) {
      var p = S.live.posts.filter(function (x) { return x.id === id; })[0]; if (!p) return;
      S.editPost = id; S.pImg = p.image || ''; $('#p-kind').value = p.kind || 'update'; $('#p-head').value = p.headline || ''; $('#p-body').value = p.body || ''; $('#p-credit').value = p.credit || ''; $('#p-own').checked = !!p.ownPhoto; $('#p-credit').disabled = !!p.ownPhoto; $('#p-pin').checked = !!p.pinned; S.reply = null; showReply(); showImg('#p-imgprev', S.pImg); fire('#p-body');
      $('#comp-title').textContent = 'Edit update'; $('#p-send').textContent = 'Save changes'; $('#p-cancel').hidden = false; $('#composer').scrollIntoView({ behavior: 'smooth' });
    }
    id = btn.dataset.ppin; if (id) mutLive(function (d) { var x = d.posts.filter(function (y) { return y.id === id; })[0]; if (x) x.pinned = !x.pinned; }, 'Pin or unpin update').then(renderPosts, function (er) { alert(er.message); });
    id = btn.dataset.iedit; if (id) loadIncident(id);
    id = btn.dataset.idel; if (id) delIncident(id);
    id = btn.dataset.creply; if (id) startReply(id);
    id = btn.dataset.cdismiss; if (id) markComment(id, btn.dataset.to || 'dismissed');
    id = btn.dataset.cdel; if (id && confirm('Delete this comment for good?')) cmtApi('POST', '/delete', { id: id }).then(function () { S.cmts = S.cmts.filter(function (c) { return c.id !== id; }); renderComments(); }, function (er) { say('#cm-status', er.message, 'err'); });
    id = btn.dataset.pdel; if (id && confirm('Delete this update?')) mutLive(function (d) { d.posts = d.posts.filter(function (x) { return x.id !== id; }); }, 'Delete live update').then(renderPosts, function (er) { alert(er.message); });
    id = btn.dataset.sedit; if (id) loadStory(id);
    id = btn.dataset.adel; if (id) {
      var ar = S.live.archive.filter(function (x) { return x.id === id; })[0]; if (!ar) return;
      if (confirm('Permanently delete the archived coverage "' + ar.title + '" and its ' + (ar.posts || 0) + ' updates? This cannot be undone.') && confirm('Last check: delete it for good?')) {
        btn.disabled = true;
        mutLive(function (d) { d.archive = d.archive.filter(function (x) { return x.id !== id; }); }, 'Delete archived coverage').then(function () { return delFile('live/' + id + '.json'); }).then(renderArchive, function (er) { btn.disabled = false; alert(er.message || String(er)); });
      }
    }
  });

  /* draft autosave so nothing is lost on a refresh */
  document.addEventListener('input', function (e) {
    if (e.target.id === 'p-body' && !S.editPost) ls('sw_draft_post', e.target.value);
    if (/^s-(head|stand|body|tags|credit)$/.test(e.target.id) && !S.editStory) ls('sw_draft_story', JSON.stringify({ h: $('#s-head').value, st: $('#s-stand').value, b: $('#s-body').value, t: $('#s-tags').value, c: $('#s-credit').value }));
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'p-file' || e.target.id === 's-file') { var f = e.target.files[0], box = e.target.id === 'p-file' ? '#p-imgprev' : '#s-imgprev'; if (f) { if (/^video\//.test(f.type) || /\.(mp4|webm|mov|m4v)$/i.test(f.name)) $(box).innerHTML = '<video src="' + URL.createObjectURL(f) + '" controls muted style="max-width:320px;border-radius:10px"></video>'; else showImg(box, URL.createObjectURL(f)); if (box === '#p-imgprev') S.pImg = ''; else S.sImg = ''; } }
  });

  /* boot */
  $('#who').value = ls('sw_who') || ''; $('#role').value = ls('sw_role') || '';
  mountEditors(document);
  var dp = ls('sw_draft_post'); if (dp) { $('#p-body').value = dp; fire('#p-body'); }
  try { var ds = JSON.parse(ls('sw_draft_story') || 'null'); if (ds) { $('#s-head').value = ds.h || ''; $('#s-stand').value = ds.st || ''; $('#s-body').value = ds.b || ''; $('#s-tags').value = ds.t || ''; $('#s-credit').value = ds.c || ''; fire('#s-body'); } } catch (e) { }
  renderStories(); renderCyber();
  $('#open-guide').addEventListener('click', openGuide);
  $('#guide-x').addEventListener('click', function () { var g = $('#guide'); if (g.close) g.close(); else g.removeAttribute('open'); });
  $('#guide').addEventListener('click', function (e) { if (e.target === this && this.close) this.close(); });
  $('#out-btn').addEventListener('click', function () { ss('sw_tok', null); location.reload(); });
  function bannerPrev() { var tx = ($('#b-text').value || '').trim(); $('#b-prev').innerHTML = tx ? '<div class="bar breaking"><b>Breaking</b><span>' + esc(tx) + '</span></div>' : ''; }
  document.addEventListener('input', function (e) { if (e.target.id === 'b-text') bannerPrev(); });
  window.SWDesk = { api: api, readFile: readFile, mutate: mutate, run: run, toast: toast, setWho: function (n, r) { $('#who').value = n || ''; $('#role').value = r || ''; ls('sw_who', n || ''); ls('sw_role', r || ''); } };
  if (window.SWTeam) window.SWTeam.init(window.SWDesk);
  if (window.SWFire) window.SWFire.init(window.SWDesk);
  var saved = ss('sw_tok'); if (saved) { $('#token').value = saved; connect(); }
})();
