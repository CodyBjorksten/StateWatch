/* Newsroom Desk: survey responses (Woolworths empty shelves). Reads from the Worker with the staff key. */
(function () {
  'use strict';
  var SW = window.SW || {}, $ = function (s, r) { return (r || document).querySelector(s); }, panel = $('#t-survey'); if (!panel) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var KEY = 'sw_ckey', rows = [], filter = 'all', timer = null, open = {};
  var LV = { full: 'Fully stocked', some: 'A few gaps', many: 'Many empty spots', bare: 'Almost bare' };
  var IT = { produce: 'Fruit and veg', meat: 'Meat and seafood', dairy: 'Dairy and eggs', bread: 'Bread and bakery', paper: 'Toilet paper and paper goods', pantry: 'Pantry and canned', frozen: 'Frozen', health: 'Health and pharmacy', baby: 'Baby', pet: 'Pet food', cleaning: 'Cleaning', other: 'Something else' };
  var OT = { coles: 'Coles', aldi: 'Aldi', iga: 'IGA', online: 'Online orders', other: 'Another shop', none: 'Only Woolworths' };
  var YN = { yes: 'Yes', no: 'No', unsure: 'Not sure' }, BG = { yes: 'Yes, everything', partly: 'Some of it', no: 'No' }, TOD = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Late night' };
  var ST = ['new', 'contacted', 'interviewed', 'archived'];
  function key() { try { return sessionStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function call(method, path, body) {
    return fetch(SW.commentsApi.replace(/\/$/, '') + path, { method: method, headers: { Authorization: 'Bearer ' + key(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' }).then(function (r) {
      if (r.status === 401) { var e = new Error('That key was not accepted.'); e.auth = true; throw e; } if (!r.ok) throw new Error('The service returned an error (' + r.status + ').'); return r.json();
    }, function () { throw new Error('Could not reach the service.'); });
  }
  function say(m, bad) { var s = $('#sr-status'); s.textContent = m || ''; s.className = 'status' + (bad ? ' err' : ''); }
  function lock(on) { $('#sr-lock').hidden = !on; $('#sr-app').hidden = on; }
  function load(quiet) {
    if (!SW.commentsApi) { lock(true); say('The service is not connected (commentsApi in assets/config.js).', true); return; } if (!key()) { lock(true); return; }
    call('GET', '/survey/list').then(function (j) { rows = j.responses || []; lock(false); draw(); if (!timer) timer = setInterval(function () { if (!panel.hidden && !document.hidden) load(true); }, 30000); })
      .catch(function (e) { if (e.auth) { try { sessionStorage.removeItem(KEY); } catch (x) { } lock(true); say(e.message, true); } else if (!quiet) { lock(true); say(e.message, true); } });
  }
  $('#sr-unlock').addEventListener('click', function () { var k = $('#sr-key').value.trim(); if (!k) { say('Enter the staff key.', true); return; } try { sessionStorage.setItem(KEY, k); } catch (e) { } $('#sr-key').value = ''; say('Checking…'); load(false); });
  $('#sr-key').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#sr-unlock').click(); });
  new MutationObserver(function () { if (!panel.hidden) load(false); }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });

  function count(list, fn) { var o = {}; list.forEach(function (r) { [].concat(fn(r)).forEach(function (k) { if (k) o[k] = (o[k] || 0) + 1; }); }); return o; }
  function bars(o, names, total) {
    var a = Object.keys(o).map(function (k) { return [k, o[k]]; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 8); if (!a.length) return '<p class="an-none">No answers yet</p>'; var m = a[0][1];
    return '<ul class="an-bars">' + a.map(function (r) { return '<li><span class="nm">' + esc(names ? names[r[0]] || r[0] : r[0]) + '</span><span class="bar"><i style="width:' + Math.max(3, Math.round(r[1] / m * 100)) + '%"></i></span><b>' + r[1] + '</b><small>' + (total ? Math.round(r[1] / total * 100) + '%' : '') + '</small></li>'; }).join('') + '</ul>';
  }
  function pct(n, t) { return t ? Math.round(n / t * 100) + '%' : '0%'; }
  function ago(t) { var m = Math.round((Date.now() - new Date(t).getTime()) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
  function dt(s) { try { return new Date(s + 'T00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return s; } }

  function item(r) {
    var o = open[r.id], tags = (r.items || []).map(function (i) { return '<span class="tg">' + esc(IT[i] || i) + (i === 'other' && r.itemsOther ? ': ' + esc(r.itemsOther) : '') + '</span>'; }).join('');
    var contact = r.contactOk ? '<div class="sr-contact"><b>Happy to be contacted</b><span>' + esc(r.name || 'No name given') + '</span>' + (r.email ? '<a href="mailto:' + esc(r.email) + '">' + esc(r.email) + '</a>' : '') + (r.phone ? '<a href="tel:' + esc(r.phone) + '">' + esc(r.phone) + '</a>' : '') + (r.best ? '<small>Best time: ' + esc(r.best) + '</small>' : '') + '</div>' : '<div class="sr-contact off"><small>Anonymous. Did not ask to be contacted.</small></div>';
    return '<article class="sr-item" data-id="' + esc(r.id) + '"><header><div><span class="lvl-pill lv-' + esc(r.level) + '">' + esc(LV[r.level] || r.level) + '</span><h4>' + esc(r.store) + '</h4><small>' + esc(ago(r.time)) + (r.when ? ' · visited ' + esc(dt(r.when)) : '') + (r.tod ? ' · ' + esc(TOD[r.tod] || r.tod) : '') + '</small></div><span class="st st-' + esc(r.status) + '">' + esc(r.status) + '</span></header>' +
      (tags ? '<div class="tgs">' + tags + '</div>' : '') +
      (r.comments ? '<blockquote>' + esc(r.comments) + '</blockquote>' : '') +
      '<dl class="sr-facts">' + [['Limits on buying', YN[r.limits]], ['Could buy what they needed', BG[r.bought]], ['Saw others stocking up', YN[r.panic]], ['Same elsewhere', (r.others || []).map(function (k) { return OT[k] || k; }).join(', ')], ['Staff said', r.staffSaid], ['OK to quote (no name)', r.quote ? 'Yes' : '']].filter(function (x) { return x[1]; }).map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl>' + contact +
      '<footer><label>Status <select data-st>' + ST.map(function (s) { return '<option' + (s === r.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></label><label class="nt">Note <input class="in" data-note maxlength="500" value="' + esc(r.note || '') + '" placeholder="Internal note, e.g. rang Tuesday"></label><button class="btn line sm" data-save type="button">Save</button><button class="btn line sm danger" data-del type="button">Delete</button></footer></article>';
  }
  function draw() {
    var t = rows.length, bare = rows.filter(function (r) { return r.level === 'bare' || r.level === 'many'; }).length, lim = rows.filter(function (r) { return r.limits === 'yes'; }).length, nob = rows.filter(function (r) { return r.bought === 'no' || r.bought === 'partly'; }).length, con = rows.filter(function (r) { return r.contactOk && r.status === 'new'; }).length;
    var list = rows.filter(function (r) { return filter === 'all' ? r.status !== 'archived' : filter === 'contact' ? r.contactOk && r.status === 'new' : filter === 'archived' ? r.status === 'archived' : r.status === filter; });
    var card = function (l, v, s) { return '<div class="an-card"><small>' + l + '</small><b>' + v + '</b><span>' + (s || '') + '</span></div>'; };
    var f = [['all', 'All'], ['new', 'New'], ['contact', 'Wants contact'], ['contacted', 'Contacted'], ['interviewed', 'Interviewed'], ['archived', 'Archived']];
    $('#sr-app').innerHTML = '<div class="an-bar"><div><h2>Survey responses <span class="an-pill">Staff only</span></h2><p class="sub">Woolworths empty shelves. Reader-submitted and unverified: confirm before publishing anything.</p></div><div class="an-ctl"><a class="btn line sm" href="shelves.html" target="_blank" rel="noopener">Open the survey ↗</a><button class="btn line sm" id="sr-copy" type="button">Copy link</button><button class="btn line sm" id="sr-csv" type="button">Export CSV</button><button class="btn line sm" id="sr-refresh" type="button">Refresh</button></div></div>' +
      '<div class="an-cards">' + card('Responses', t, rows.filter(function (r) { return r.status === 'new'; }).length + ' new') + card('Many empty or bare', pct(bare, t), bare + ' of ' + t) + card('Buying limits seen', pct(lim, t), lim + ' responses') + card('Could not get everything', pct(nob, t), nob + ' responses') + card('Want to be contacted', rows.filter(function (r) { return r.contactOk; }).length, con + ' not yet followed up') + '</div>' +
      '<div class="an-two"><section class="dcard"><h3>What the shelves looked like</h3>' + bars(count(rows, function (r) { return r.level; }), LV, t) + '</section><section class="dcard"><h3>Areas that were low or empty</h3>' + bars(count(rows, function (r) { return r.items || []; }), IT, t) + '</section></div>' +
      '<div class="an-two"><section class="dcard"><h3>Stores mentioned</h3>' + bars(count(rows, function (r) { return (r.store || '').trim().toLowerCase().replace(/^woolworths\s+/, '').replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }), null, t) + '</section><section class="dcard"><h3>Same elsewhere?</h3>' + bars(count(rows, function (r) { return r.others || []; }), OT, t) + '</section></div>' +
      '<div class="grp sr-filter" role="group" aria-label="Filter responses">' + f.map(function (x) { return '<button type="button" class="pillbtn" data-f="' + x[0] + '" aria-pressed="' + (filter === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="sr-list">' + (list.length ? list.map(item).join('') : '<div class="empty"><b>No responses here yet</b>Share the survey link and answers will appear within seconds.</div>') + '</div>';
  }
  function csv() {
    var h = ['Time', 'Store', 'Visit date', 'Time of day', 'Shelves', 'Areas', 'Limits', 'Could buy', 'Others stocking up', 'Same elsewhere', 'Staff said', 'Comments', 'OK to quote', 'Contact OK', 'Name', 'Email', 'Phone', 'Best time', 'Status', 'Note'];
    var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var lines = [h.map(q).join(',')].concat(rows.map(function (r) { return [r.time, r.store, r.when, TOD[r.tod] || '', LV[r.level] || '', (r.items || []).map(function (i) { return IT[i] || i; }).join('; '), YN[r.limits] || '', BG[r.bought] || '', YN[r.panic] || '', (r.others || []).map(function (i) { return OT[i] || i; }).join('; '), r.staffSaid, r.comments, r.quote ? 'Yes' : '', r.contactOk ? 'Yes' : '', r.name, r.email, r.phone, r.best, r.status, r.note].map(q).join(','); }));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' })); a.download = 'shelves-survey.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  panel.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.f) { filter = b.dataset.f; draw(); return; }
    if (b.id === 'sr-refresh') { load(false); return; } if (b.id === 'sr-csv') { csv(); return; }
    if (b.id === 'sr-copy') { var u = new URL('shelves.html', location.href).href; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { b.textContent = 'Link copied'; setTimeout(function () { b.textContent = 'Copy link'; }, 1600); }, function () { window.prompt('Copy this link', u); }); return; }
    var art = b.closest('.sr-item'); if (!art) return; var id = art.dataset.id;
    if (b.hasAttribute('data-save')) { var st = art.querySelector('[data-st]').value, note = art.querySelector('[data-note]').value; b.disabled = true; call('POST', '/survey/update', { id: id, status: st, note: note }).then(function () { rows.forEach(function (r) { if (r.id === id) { r.status = st; r.note = note; } }); draw(); }).catch(function (er) { alert(er.message); b.disabled = false; }); }
    if (b.hasAttribute('data-del') && confirm('Delete this response permanently? This cannot be undone.')) call('POST', '/survey/delete', { id: id }).then(function () { rows = rows.filter(function (r) { return r.id !== id; }); draw(); }).catch(function (er) { alert(er.message); });
  });
})();
