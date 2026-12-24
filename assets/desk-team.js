/* Desk: team profiles. Profiles, photos, username approvals and the public team roster.
   Data lives in team.json on the newsroom branch (members and username requests); photos in media/team/.
   The owner (the repository owner) manages everyone. Staff edit their own name, photo and bio, and ask the owner to approve a new username.
   Note: this is a workflow control inside the Desk. Real access is still decided by GitHub permissions on the repository. */
(function () {
  'use strict';
  var SW = window.SW, NR = window.NR, esc = NR.esc, D = null;
  var FILE = 'team.json', GROUPS = ['Leadership', 'Editorial', 'Contributors', 'Operations'];
  var OWNER = String(SW.repo).split('/')[0].toLowerCase();
  var USER_RE = /^[a-z0-9][a-z0-9._-]{2,23}$/;
  var T = { data: { members: [], requests: [] }, login: '', me: null, owner: false, form: null, ph: {} };
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var now = function () { return new Date().toISOString(); };
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 5); };
  var RAW = function () { return 'https://raw.githubusercontent.com/' + SW.repo + '/' + SW.newsBranch + '/'; };

  /* ---------- data helpers ---------- */
  function photoOk(u) { return typeof u === 'string' && u.indexOf(RAW() + 'media/team/') === 0 ? u : ''; }
  function norm(d) { d = d && typeof d === 'object' ? d : {}; d.members = Array.isArray(d.members) ? d.members : []; d.requests = Array.isArray(d.requests) ? d.requests : []; return d; }
  function initials(n) { return (String(n || '?').trim().split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2) || '?').toUpperCase(); }
  function userSlug(n) { var s = String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 20); return s.length >= 3 ? s : (s + 'staff').slice(0, 20); }
  function byId(d, id) { return d.members.filter(function (m) { return m.id === id; })[0] || null; }
  function byLogin(d, l) { l = String(l || '').toLowerCase(); return l ? d.members.filter(function (m) { return String(m.login || '').toLowerCase() === l; })[0] || null : null; }
  function pending(d, memberId) { return d.requests.filter(function (r) { return r.status === 'pending' && (!memberId || r.memberId === memberId); }); }
  function taken(d, u, exceptId) {
    return d.members.some(function (m) { return m.username === u && m.id !== exceptId; }) ||
      pending(d).some(function (r) { return r.to === u && r.memberId !== exceptId; });
  }
  function uniqueUser(d, base) { var u = base, i = 2; while (taken(d, u, '')) { u = base.slice(0, 21) + i++; } return u; }
  function av(m, cls) {
    var p = photoOk(m && m.photo);
    return p ? '<img class="tav ' + cls + '" src="' + esc(p) + '" alt="" width="96" height="96" loading="lazy">' : '<span class="tav ini ' + cls + '" aria-hidden="true">' + esc(initials(m && m.name)) + '</span>';
  }
  function sorted(d) {
    return d.members.slice().sort(function (a, b) {
      var g = GROUPS.indexOf(a.group || 'Contributors') - GROUPS.indexOf(b.group || 'Contributors');
      return g || (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name));
    });
  }
  function load() {
    return D.readFile(FILE).then(function (f) { T.data = norm(f.data); T.me = byLogin(T.data, T.login) || T.me; return T.data; });
  }

  /* ---------- sign-in: find or create this person's profile ---------- */
  function signIn(login, nm, rl) {
    T.login = login; T.owner = String(login).toLowerCase() === OWNER;
    return D.readFile(FILE).then(function (f) {
      T.data = norm(f.data); var me = byLogin(T.data, login);
      if (me) { T.me = me; return me; }
      if (!nm) { var e = new Error('Enter your full name for your first sign-in.'); e.needName = true; throw e; }
      return D.mutate(FILE, function (d) {
        d = norm(d); var again = byLogin(d, login); if (again) return d;
        d.members.push({
          id: 'm' + uid(), login: login, name: nm, username: uniqueUser(d, userSlug(nm)),
          role: rl || (T.owner ? 'Founder and Editor' : 'Newsroom staff'), group: T.owner ? 'Leadership' : 'Contributors', beat: '', bio: '', email: '', x: '', photo: '',
          listed: T.owner, order: T.owner ? 0 : 999, joined: now(), updated: now()
        });
        d.updated = now(); return d;
      }, 'Add profile for ' + nm).then(function (d) { T.data = d; T.me = byLogin(d, login); return T.me; });
    });
  }
  function identity() {
    var m = T.me; if (!m) return;
    D.setWho(m.name, m.role);
    var a = $('#me-av'); if (a) a.innerHTML = av(m, 'sm');
    var n = $('#me-name'); if (n) n.innerHTML = '<b>' + esc(m.name) + '</b><small>' + (T.owner ? 'Owner' : esc(m.role || 'Staff')) + '</small>';
    var r = $('#me'); if (r) r.classList.add('on');
  }

  /* ---------- photo: crop square, compress, upload ---------- */
  function cropUpload(file, key) {
    return new Promise(function (res, rej) {
      if (!/^image\//.test(file.type)) return rej(new Error('Choose an image file (JPG, PNG or WebP).'));
      if (file.size > 12e6) return rej(new Error('That image is over 12 MB. Choose a smaller one.'));
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var s = Math.min(img.width, img.height), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 512;
        x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 512); x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 512, 512);
        c.toBlob(function (b) { URL.revokeObjectURL(u); var fr = new FileReader(); fr.onload = function () { res(fr.result.split(',')[1]); }; fr.readAsDataURL(b); }, 'image/jpeg', 0.88);
      };
      img.onerror = function () { rej(new Error('Could not read that image.')); };
      img.src = u;
    }).then(function (b64) {
      var path = 'media/team/' + key + '-' + uid() + '.jpg';
      return D.api('PUT', '/repos/' + SW.repo + '/contents/' + path, { message: 'Add team photo', content: b64, branch: SW.newsBranch }).then(function () { return RAW() + path; });
    });
  }

  /* ---------- forms ---------- */
  function card(m) {
    var links = [];
    if (m.email) links.push('<span>' + esc(m.email) + '</span>'); if (m.x) links.push('<span>@' + esc(m.x) + ' on X</span>');
    return '<article class="tcard">' + av(m, 'lg') + '<div class="tc-body"><b>' + esc(m.name || 'Your name') + '</b><span class="tc-u">@' + esc(m.username || 'username') + '</span>' +
      '<p class="tc-role">' + esc(m.role || 'Role') + (m.beat ? ' · ' + esc(m.beat) : '') + '</p>' + (m.bio ? '<p class="tc-bio">' + esc(m.bio) + '</p>' : '<p class="tc-bio dim">Your short bio appears here.</p>') +
      (links.length ? '<p class="tc-links">' + links.join('') + '</p>' : '') + '</div></article>';
  }
  function formHTML(p, m, perm) {
    var dis = function (ok) { return ok ? '' : ' disabled'; };
    return '<div class="pf-photo"><div class="pf-av" id="' + p + '-av">' + av(m, 'xl') + '</div><div class="pf-act"><label class="btn line sm pf-up">Upload photo<input type="file" id="' + p + '-file" accept="image/*" hidden></label>' +
      '<button type="button" class="btn line sm" data-tm="rmphoto" data-p="' + p + '"' + (photoOk(m.photo) ? '' : ' hidden') + '>Remove</button><small id="' + p + '-phs">We crop it square and compress it for you.</small></div></div>' +
      '<div class="two"><label class="f">Full name<input class="in" id="' + p + '-name" maxlength="60" autocomplete="off" value="' + esc(m.name) + '"></label>' +
      '<label class="f">Username' + (perm.username ? '' : '<small>Changes need the owner\'s approval. Use the request box.</small>') + '<span class="atin"><i>@</i><input class="in" id="' + p + '-user" maxlength="24" autocomplete="off" value="' + esc(m.username) + '"' + dis(perm.username) + '></span></label></div>' +
      '<div class="two"><label class="f">Role or title' + (perm.role ? '' : '<small>Set by the owner.</small>') + '<input class="in" id="' + p + '-role" maxlength="60" value="' + esc(m.role) + '"' + dis(perm.role) + '></label>' +
      '<label class="f">Beat or focus <small>Optional</small><input class="in" id="' + p + '-beat" maxlength="60" placeholder="e.g. Victorian Parliament" value="' + esc(m.beat) + '"></label></div>' +
      (perm.group ? '<div class="two"><label class="f">Group on the team page<select class="in" id="' + p + '-group">' + GROUPS.map(function (g) { return '<option' + (g === (m.group || 'Contributors') ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</select></label>' +
        '<label class="f">GitHub username <small>Optional. Links this profile to a Desk sign-in.</small><input class="in" id="' + p + '-login" maxlength="40" value="' + esc(m.login || '') + '"></label></div>' : '') +
      '<label class="f">Short bio <small>Up to 600 characters. Plain text. Shown on the team page.</small><textarea class="in" id="' + p + '-bio" maxlength="600" style="min-height:120px">' + esc(m.bio) + '</textarea><span class="cnt" id="' + p + '-cnt">' + (m.bio || '').length + ' / 600</span></label>' +
      '<div class="two"><label class="f">Public email <small>Optional</small><input class="in" id="' + p + '-email" type="email" maxlength="80" placeholder="name@statewatchvictoria.com" value="' + esc(m.email) + '"></label>' +
      '<label class="f">X handle <small>Optional</small><span class="atin"><i>@</i><input class="in" id="' + p + '-x" maxlength="15" value="' + esc(m.x) + '"></span></label></div>' +
      (perm.listed ? '<label class="chk"><input type="checkbox" id="' + p + '-listed"' + (m.listed ? ' checked' : '') + '><span><b>Show on the public team page</b><small>Hidden profiles are only visible in the Desk.</small></span></label>' : '');
  }
  function readForm(p, m, perm) {
    var v = function (s) { var e = $('#' + p + '-' + s); return e ? String(e.value || '').trim() : ''; };
    var o = { name: v('name'), beat: v('beat'), bio: v('bio'), email: v('email'), x: v('x').replace(/^@/, '') };
    if (!o.name) throw new Error('Enter a full name.');
    if (o.bio.length > 600) throw new Error('The bio is over 600 characters.');
    if (o.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)) throw new Error('That email address does not look right.');
    if (o.x && !/^[A-Za-z0-9_]{1,15}$/.test(o.x)) throw new Error('The X handle can only use letters, numbers and underscores.');
    if (perm.role) o.role = v('role') || 'Newsroom staff';
    if (perm.username) { o.username = v('user').toLowerCase(); if (!USER_RE.test(o.username)) throw new Error('Usernames are 3 to 24 characters: lowercase letters, numbers, dots, dashes or underscores.'); }
    if (perm.group) { o.group = v('group') || 'Contributors'; o.login = v('login').replace(/^@/, ''); }
    if (perm.listed) o.listed = !!($('#' + p + '-listed') || {}).checked;
    if (T.ph[p] !== undefined) o.photo = T.ph[p];
    return o;
  }
  function apply(d, m, o) {
    if (o.username && taken(d, o.username, m.id)) throw new Error('@' + o.username + ' is already taken.');
    Object.keys(o).forEach(function (k) { m[k] = o[k]; }); m.updated = now(); d.updated = now();
  }
  function bindPreview(p, getM) {
    var upd = function () {
      var base = getM(); if (!base || !$('#' + p + '-prev')) return;
      var m = Object.assign({}, base); var g = function (s) { var e = $('#' + p + '-' + s); return e ? String(e.value || '').trim() : undefined; };
      ['name', 'beat', 'bio', 'email', 'role'].forEach(function (k) { var x = g(k); if (x !== undefined) m[k] = x; });
      var u = g('user'); if (u !== undefined) m.username = u.toLowerCase(); var x2 = g('x'); if (x2 !== undefined) m.x = x2.replace(/^@/, '');
      if (T.ph[p] !== undefined) m.photo = T.ph[p];
      var pv = $('#' + p + '-prev'); if (pv) pv.innerHTML = card(m);
      var c = $('#' + p + '-cnt'); if (c) c.textContent = ((g('bio') || '').length) + ' / 600';
    };
    var root = $('#' + p + '-root'); if (root) { root.oninput = upd; upd(); }
  }

  /* ---------- My profile ---------- */
  function renderProfile() {
    var m = T.me, root = $('#pf-root'); if (!m || !root) return;
    var perm = { username: T.owner, role: T.owner, group: false, listed: false };
    var req = pending(T.data, m.id)[0], last = T.data.requests.filter(function (r) { return r.memberId === m.id && r.status !== 'pending'; }).sort(function (a, b) { return String(b.decided).localeCompare(String(a.decided)); })[0];
    T.ph.pf = undefined;
    root.innerHTML = '<div class="pfgrid"><section class="dcard"><h2>Your profile</h2><p class="sub">This is how you appear on your bylines and the public team page.</p>' + formHTML('pf', m, perm) +
      '<div class="row-btn"><button class="btn primary" type="button" data-tm="saveprofile">Save profile</button><span class="status" id="pf-status" role="status"></span></div></section>' +
      '<div class="pfside"><section class="dcard"><h2>Live preview</h2><p class="sub">Your card on the team page.</p><div id="pf-prev"></div>' +
      '<p class="badge-row"><span class="pill ' + (m.listed ? 'ok' : '') + '">' + (m.listed ? 'Listed on the team page' : 'Not listed yet') + '</span>' + (m.listed ? '' : '<small>The owner decides who appears publicly.</small>') + '</p></section>' +
      (T.owner ? '<section class="dcard"><h2>Username</h2><p class="sub">As owner you can change usernames directly in the form and for any team member.</p></section>' :
        '<section class="dcard"><h2>Username</h2><p class="sub">Your username is <b>@' + esc(m.username) + '</b>. A new one has to be approved by the owner.</p>' +
        (req ? '<div class="note wait"><b>Waiting for approval</b><span>You asked for <b>@' + esc(req.to) + '</b> on ' + esc(NR.date(req.at)) + '.</span></div><div class="row-btn"><button class="btn line sm" type="button" data-tm="cancelreq" data-id="' + esc(req.id) + '">Cancel request</button></div>' :
          (last ? '<div class="note ' + (last.status === 'approved' ? 'ok' : 'no') + '"><b>Last request ' + esc(last.status) + '</b><span>@' + esc(last.to) + (last.note ? ' · ' + esc(last.note) : '') + '</span></div>' : '') +
          '<label class="f">Request a new username<span class="atin"><i>@</i><input class="in" id="rq-user" maxlength="24" autocomplete="off" placeholder="new.username"></span></label><div class="row-btn"><button class="btn dark sm" type="button" data-tm="reqname">Send for approval</button><span class="status" id="rq-status" role="status"></span></div>') + '</section>') +
      '<section class="dcard"><h2>Your access</h2><dl class="kv"><div><dt>GitHub account</dt><dd>' + esc(T.login) + '</dd></div><div><dt>Desk access</dt><dd>' + (T.owner ? 'Owner. Full control.' : 'Staff') + '</dd></div></dl></section></div></div>';
    bindPreview('pf', function () { return T.me; });
  }

  /* ---------- Team tab ---------- */
  function renderTeam() {
    var root = $('#tm-root'); if (!root) return; var d = T.data, list = sorted(d), pend = pending(d), html = '';
    var listed = list.filter(function (m) { return m.listed; }).length;
    html += '<div class="tmstats"><div><b>' + list.length + '</b><span>Team members</span></div><div><b>' + listed + '</b><span>On the public page</span></div><div class="' + (T.owner && pend.length ? 'hot' : '') + '"><b>' + pend.length + '</b><span>Username requests</span></div></div>';
    if (T.owner && pend.length) {
      html += '<section class="dcard"><h2>Needs your approval</h2><p class="sub">Staff cannot change their username without you.</p>' + pend.map(function (r) {
        var m = byId(d, r.memberId) || {};
        return '<div class="rq">' + av(m, 'sm') + '<div><b>' + esc(m.name || r.name) + '</b><small>@' + esc(r.from) + ' &rarr; <em>@' + esc(r.to) + '</em> · ' + esc(NR.ago(r.at)) + '</small></div><div class="rq-b"><button class="btn primary sm" type="button" data-tm="approve" data-id="' + esc(r.id) + '">Approve</button><button class="btn line sm" type="button" data-tm="decline" data-id="' + esc(r.id) + '">Decline</button></div></div>';
      }).join('') + '</section>';
    }
    if (T.owner) html += '<div class="tmbar"><p class="hint">Add the people who report for StateWatch. Only profiles marked as listed appear on the website.</p><button class="btn primary" type="button" data-tm="add">Add team member</button></div>';
    if (T.owner && T.form) html += '<section class="dcard" id="tm-form"><h2>' + (T.form.isNew ? 'New team member' : 'Edit team member') + '</h2><p class="sub">Photo, bio and details. Save when you are ready.</p><div class="pfgrid one"><div>' + formHTML('tm', T.form.m, { username: true, role: true, group: true, listed: true }) +
      '<div class="row-btn"><button class="btn primary" type="button" data-tm="savemember">' + (T.form.isNew ? 'Add to the team' : 'Save changes') + '</button><button class="btn line" type="button" data-tm="cancelform">Cancel</button><span class="status" id="tm-status" role="status"></span></div></div>' +
      '<div><p class="mini-h">Preview</p><div id="tm-prev"></div></div></div></section>';
    GROUPS.forEach(function (g) {
      var ms = list.filter(function (m) { return (m.group || 'Contributors') === g; }); if (!ms.length) return;
      html += '<section class="dcard"><h2>' + g + ' <span class="cnt-pill">' + ms.length + '</span></h2><div class="roster">' + ms.map(function (m, i) {
        return '<div class="rrow">' + av(m, 'md') + '<div class="rr-t"><b>' + esc(m.name) + '</b><small>@' + esc(m.username) + ' · ' + esc(m.role || '') + '</small></div><span class="pill ' + (m.listed ? 'ok' : '') + '">' + (m.listed ? 'Listed' : 'Hidden') + '</span>' +
          (T.owner ? '<div class="rr-b"><button class="btn line sm" type="button" data-tm="up" data-id="' + esc(m.id) + '" aria-label="Move up"' + (i ? '' : ' disabled') + '>&uarr;</button><button class="btn line sm" type="button" data-tm="down" data-id="' + esc(m.id) + '" aria-label="Move down"' + (i < ms.length - 1 ? '' : ' disabled') + '>&darr;</button><button class="btn line sm" type="button" data-tm="edit" data-id="' + esc(m.id) + '">Edit</button>' +
            (m.id === (T.me && T.me.id) ? '' : '<button class="btn line sm danger-t" type="button" data-tm="remove" data-id="' + esc(m.id) + '">Remove</button>') + '</div>' : (m.id === (T.me && T.me.id) ? '<div class="rr-b"><button class="btn line sm" type="button" data-t="profile">Edit mine</button></div>' : '')) + '</div>';
      }).join('') + '</div></section>';
    });
    if (!list.length) html += '<section class="dcard"><h2>No team members yet</h2><p class="sub">Your own profile is created the first time you sign in.</p></section>';
    if (!T.owner) html += '<p class="hint" style="margin-top:16px">Only the owner can add or remove team members. Update your own details under <b>My profile</b>.</p>';
    root.innerHTML = html;
    if (T.owner && T.form) { T.ph.tm = undefined; bindPreview('tm', function () { return T.form && T.form.m; }); }
  }

  /* ---------- overview pieces ---------- */
  function greet() {
    var h = +new Intl.DateTimeFormat('en-AU', { timeZone: SW.tz, hour: 'numeric', hour12: false }).format(new Date()) % 24;
    var w = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening', n = T.me ? T.me.name.split(/\s+/)[0] : '';
    var s = $('#dk-sub'); if (s) s.textContent = w + (n ? ', ' + n : '') + '. Here is what is happening across the newsroom.';
  }
  function kpi() {
    var n = T.data.members.length, p = pending(T.data).length;
    return '<button type="button" class="kpi' + (T.owner && p ? ' hot' : '') + '" data-go="team"><span>Team</span><b>' + n + '</b><small>' + (T.owner && p ? p + ' request' + (p > 1 ? 's' : '') + ' to approve' : 'on the roster') + '</small></button>';
  }
  function overview() {
    var box = $('#ov-team'); if (!box) return; var ls = sorted(T.data).filter(function (m) { return m.listed; });
    box.innerHTML = '<h2>The newsroom</h2><p class="sub">' + (ls.length ? 'People shown on the public team page.' : 'No one is listed on the public team page yet.') + '</p><div class="stack">' +
      ls.slice(0, 8).map(function (m) { return av(m, 'md'); }).join('') + '</div><div class="row-btn"><button class="btn line sm" type="button" data-go="team">' + (T.owner ? 'Manage the team' : 'View the team') + '</button><a class="btn line sm" href="team.html" target="_blank" rel="noopener">Open team page</a></div>';
    box.hidden = false;
  }

  /* ---------- events ---------- */
  function mutateTeam(fn, msg) { return D.mutate(FILE, function (d) { d = norm(d); fn(d); return d; }, msg).then(function (d) { T.data = norm(d); T.me = byLogin(T.data, T.login) || T.me; identity(); return d; }); }
  function act(e) {
    var b = e.target.closest('[data-tm]'); if (!b) return; var a = b.dataset.tm, id = b.dataset.id;
    var run = function (st, fn, ok, after) { return D.run(b, st, fn, ok).then(function (good) { if (good && after) after(); }); };
    if (a === 'saveprofile') return run('#pf-status', function () {
      var perm = { username: T.owner, role: T.owner, group: false, listed: false }, o = readForm('pf', T.me, perm);
      return mutateTeam(function (d) { var m = byId(d, T.me.id); if (!m) throw new Error('Your profile was removed. Ask the owner.'); apply(d, m, o); }, 'Update profile: ' + o.name);
    }, 'Profile saved.', function () { renderProfile(); renderTeam(); overview(); D.toast('Profile updated'); });
    if (a === 'reqname') return run('#rq-status', function () {
      var u = String(($('#rq-user') || {}).value || '').trim().toLowerCase().replace(/^@/, '');
      if (!USER_RE.test(u)) throw new Error('Usernames are 3 to 24 characters: lowercase letters, numbers, dots, dashes or underscores.');
      if (u === T.me.username) throw new Error('That is already your username.');
      return mutateTeam(function (d) {
        var m = byId(d, T.me.id); if (taken(d, u, m.id)) throw new Error('@' + u + ' is already taken or requested.');
        d.requests = d.requests.filter(function (r) { return !(r.memberId === m.id && r.status === 'pending'); });
        d.requests.push({ id: 'r' + uid(), memberId: m.id, name: m.name, from: m.username, to: u, at: now(), status: 'pending' });
      }, 'Username request: @' + u);
    }, 'Sent. The owner will review it.', function () { renderProfile(); overview(); });
    if (a === 'cancelreq') return run('#pf-status', function () { return mutateTeam(function (d) { d.requests = d.requests.filter(function (r) { return r.id !== id; }); }, 'Cancel username request'); }, 'Cancelled.', function () { renderProfile(); });
    if (a === 'approve' || a === 'decline') return run('#tm-msg', function () {
      return mutateTeam(function (d) {
        var r = d.requests.filter(function (x) { return x.id === id && x.status === 'pending'; })[0]; if (!r) throw new Error('That request was already handled.');
        var m = byId(d, r.memberId);
        if (a === 'approve') { if (!m) throw new Error('That person is no longer on the team.'); if (taken(d, r.to, m.id)) throw new Error('@' + r.to + ' was taken in the meantime. Decline and ask for another.'); m.username = r.to; m.updated = now(); }
        r.status = a === 'approve' ? 'approved' : 'declined'; r.decided = now(); r.by = T.login;
        var done = d.requests.filter(function (x) { return x.status !== 'pending'; }).sort(function (p, q) { return String(q.decided).localeCompare(String(p.decided)); }).slice(0, 30);
        d.requests = pending(d).concat(done);
      }, (a === 'approve' ? 'Approve' : 'Decline') + ' username request');
    }, a === 'approve' ? 'Approved.' : 'Declined.', function () { renderTeam(); overview(); D.toast(a === 'approve' ? 'Username approved' : 'Request declined'); });
    if (a === 'add') { T.form = { isNew: true, m: { id: 'm' + uid(), name: '', username: '', role: '', group: 'Editorial', beat: '', bio: '', email: '', x: '', photo: '', login: '', listed: true } }; renderTeam(); var f = $('#tm-form'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (a === 'edit') { var m = byId(T.data, id); if (!m) return; T.form = { isNew: false, m: Object.assign({}, m) }; renderTeam(); var f2 = $('#tm-form'); if (f2) f2.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (a === 'cancelform') { T.form = null; renderTeam(); return; }
    if (a === 'savemember') return run('#tm-status', function () {
      var perm = { username: true, role: true, group: true, listed: true }, F = T.form;
      if (!String(($('#tm-user') || {}).value || '').trim()) $('#tm-user').value = userSlug(($('#tm-name') || {}).value);
      var o = readForm('tm', F.m, perm);
      return mutateTeam(function (d) {
        var m = byId(d, F.m.id);
        if (!m) { m = { id: F.m.id, joined: now(), order: 999, photo: '' }; d.members.push(m); }
        apply(d, m, o);
      }, (F.isNew ? 'Add team member: ' : 'Update team member: ') + o.name);
    }, 'Saved.', function () { T.form = null; renderTeam(); overview(); D.toast('Team updated'); });
    if (a === 'up' || a === 'down') return run('#tm-msg', function () {
      return mutateTeam(function (d) {
        var m = byId(d, id); if (!m) return; var g = sorted(d).filter(function (x) { return (x.group || 'Contributors') === (m.group || 'Contributors'); });
        g.forEach(function (x, i) { x.order = i; }); var i = g.indexOf(m), j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= g.length) return; var t = g[i].order; g[i].order = g[j].order; g[j].order = t; d.updated = now();
      }, 'Reorder team');
    }, '', function () { renderTeam(); });
    if (a === 'remove') { var rm = byId(T.data, id); if (!rm || !confirm('Remove ' + rm.name + ' from the team? Their profile is deleted. Stories they wrote stay published.')) return; return run('#tm-msg', function () { return mutateTeam(function (d) { d.members = d.members.filter(function (x) { return x.id !== id; }); d.requests = d.requests.filter(function (r) { return r.memberId !== id; }); d.updated = now(); }, 'Remove team member'); }, '', function () { renderTeam(); overview(); D.toast('Removed from the team'); }); }
    if (a === 'rmphoto') { var p = b.dataset.p; T.ph[p] = ''; var base = p === 'pf' ? T.me : T.form.m; var avb = $('#' + p + '-av'); if (avb) avb.innerHTML = av({ name: ($('#' + p + '-name') || {}).value }, 'xl'); b.hidden = true; var root = $('#' + p + '-root'); if (root) root.dispatchEvent(new Event('input')); }
  }
  function pick(e) {
    var t = e.target; if (!t.matches || !t.matches('input[type=file]') || !/^(pf|tm)-file$/.test(t.id)) return;
    var p = t.id.slice(0, 2), f = t.files[0]; if (!f) return; var st = $('#' + p + '-phs'); st.textContent = 'Uploading…';
    var key = p === 'pf' ? T.me.id : T.form.m.id;
    cropUpload(f, key).then(function (url) {
      T.ph[p] = url; st.textContent = 'Photo ready. Save to publish it.'; var nm = ($('#' + p + '-name') || {}).value;
      $('#' + p + '-av').innerHTML = av({ name: nm, photo: url }, 'xl'); var rb = document.querySelector('[data-tm=rmphoto][data-p=' + p + ']'); if (rb) rb.hidden = false;
      var root = $('#' + p + '-root'); if (root) root.dispatchEvent(new Event('input'));
    }, function (er) { st.textContent = er.message; }).then(function () { t.value = ''; });
  }

  document.addEventListener('error', function (e) {
    var i = e.target; if (!i || i.tagName !== 'IMG' || !i.classList.contains('tav')) return;
    var sp = document.createElement('span'); sp.className = i.className + ' ini'; sp.setAttribute('aria-hidden', 'true'); sp.textContent = '?'; i.replaceWith(sp);
  }, true);

  window.SWTeam = {
    init: function (desk) { D = desk; document.addEventListener('click', act); document.addEventListener('change', pick); },
    signIn: signIn, identity: identity, load: load, greet: greet, kpi: kpi, overview: overview,
    isOwner: function () { return T.owner; },
    onTab: function (n) {
      if (n === 'overview') { greet(); overview(); }
      if (n === 'profile') { load().then(renderProfile, renderProfile); renderProfile(); }
      if (n === 'team') { load().then(renderTeam, renderTeam); renderTeam(); }
    }
  };
})();
