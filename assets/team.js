/* Public team page: reads team.json (written by the Desk) and renders listed profiles, grouped. All text is escaped; photos and links are validated. */
(function () {
  'use strict';
  var SW = window.SW, NR = window.NR, esc = NR.esc, root = document.getElementById('team-root');
  var GROUPS = [['Leadership', 'Leadership'], ['Editorial', 'Reporters and editors'], ['Contributors', 'Contributors'], ['Operations', 'Operations and support']];
  var PHOTO = 'https://raw.githubusercontent.com/' + SW.repo + '/' + SW.newsBranch + '/media/team/';
  function ini(n) { return (String(n || '?').trim().split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2) || '?').toUpperCase(); }
  function photo(m) { var p = typeof m.photo === 'string' && m.photo.indexOf(PHOTO) === 0 ? m.photo : ''; return p ? '<img src="' + esc(p) + '" alt="' + esc(m.name) + '" width="320" height="320" loading="lazy" decoding="async">' : '<span class="tm-ini" aria-hidden="true">' + esc(ini(m.name)) + '</span>'; }
  function links(m) {
    var o = [];
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email || '')) o.push('<a href="mailto:' + esc(m.email) + '">Email</a>');
    if (/^[A-Za-z0-9_]{1,15}$/.test(m.x || '')) o.push('<a href="https://x.com/' + esc(m.x) + '" target="_blank" rel="noopener">@' + esc(m.x) + ' on X</a>');
    return o.length ? '<p class="tm-links">' + o.join('') + '</p>' : '';
  }
  function card(m, lead) {
    var id = String(m.username || '').replace(/[^a-z0-9._-]/g, '');
    return '<article class="tm-card' + (lead ? ' lead' : '') + '" id="' + esc(id) + '"><div class="tm-ph">' + photo(m) + '</div><div class="tm-tx"><h3>' + esc(m.name) + '</h3><p class="tm-u">@' + esc(m.username) + '</p>' +
      '<p class="tm-role">' + esc(m.role || '') + '</p>' + (m.beat ? '<p class="tm-beat"><span>' + esc(m.beat) + '</span></p>' : '') +
      (m.bio ? '<p class="tm-bio">' + esc(m.bio) + '</p>' : '') + links(m) + '</div></article>';
  }
  function render(list) {
    if (!list.length) { root.innerHTML = '<div class="tm-empty"><h2>Profiles are on the way</h2><p>We are putting the finishing touches on our team page. In the meantime you can read our <a href="about.html#standards">standards</a> or <a href="contact.html?to=media">contact the Media Team</a>.</p></div>'; return; }
    var html = '';
    GROUPS.forEach(function (g) {
      var ms = list.filter(function (m) { return (m.group || 'Contributors') === g[0]; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name)); });
      if (!ms.length) return;
      html += '<section class="tm-sec"><header><h2>' + g[1] + '</h2></header><div class="tm-grid' + (g[0] === 'Leadership' ? ' is-lead' : '') + '">' + ms.map(function (m) { return card(m, g[0] === 'Leadership'); }).join('') + '</div></section>';
    });
    root.innerHTML = html;
    if (location.hash) { var el = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (el) { el.classList.add('hit'); el.scrollIntoView({ block: 'center' }); } }
  }
  document.addEventListener('error', function (e) {
    var i = e.target; if (!i || i.tagName !== 'IMG' || !i.parentNode || !i.parentNode.classList.contains('tm-ph')) return;
    var sp = document.createElement('span'); sp.className = 'tm-ini'; sp.setAttribute('aria-hidden', 'true'); sp.textContent = ini(i.alt); i.replaceWith(sp);
  }, true);
  NR.getJSON(SW.newsBranch, 'team.json').then(function (d) { render(((d && d.members) || []).filter(function (m) { return m && m.listed && m.name; })); }, function () { render([]); });
})();
