/* Shared settings. Change `repo` here if the site's repository is ever renamed or moved. */
window.SW = {
  repo: 'CodyBjorksten/StateWatch',
  dataBranch: 'data',        // live feed JSON written by the GitHub Action
  newsBranch: 'newsroom',    // newsroom content written by the Desk (desk.html)
  tz: 'Australia/Melbourne',
  mediaEmail: 'media@statewatchvictoria.com',
  /* Live coverage channels. Each has its own file on the newsroom branch and its own page on the site. */
  channels: {
    general: { file: 'live.json', label: 'Live coverage', page: 'live.html' }
  },
  /* Reader comments need the small free Cloudflare Worker in /worker (see worker/README.md).
     Paste its address here, e.g. 'https://statewatch-comments.yourname.workers.dev'. Leave empty until then:
     the "Ask a question" box falls back to an email to the Media Team. */
  commentsApi: 'https://statewatch-comments.codycontact2.workers.dev',
  sections: ['Bushfire Update', 'Fire Danger', 'Preparedness', 'Community', 'Recovery', 'Explainer'],
  /* Official VicEmergency feed (Emergency Management Victoria, CC BY 3.0 AU) is shown alongside staff-entered incidents. Set to false to switch it off on the site. */
  feedEnabled: true
};

/* Public section pages. `name` is the value stored on stories (the Desk uses it); `label` is what readers see; `slug` is the clean address (/community, /business, ...). */
SW.nav = [
  { slug: 'map',            name: 'Live Map',       label: 'Live Map',       href: 'map.html' },
  { slug: 'fire-danger',    name: 'Fire Danger',    label: 'Fire Danger',    href: 'fire-danger/' },
  { slug: 'warning-levels', name: 'Warning Levels', label: 'Warning Levels', href: 'warning-levels/' },
  { slug: 'prepare',        name: 'Prepare',        label: 'Prepare',        href: 'prepare/' },
  { slug: 'live',           name: 'Live Coverage',  label: 'Live Coverage',  href: 'live.html' }
];
/* Story sections. `name` is what the Desk stores; the slug is the ?section= address on the News page. */
SW.secList = SW.sections.map(function (n) { return { name: n, slug: n.toLowerCase().replace(/[^a-z]+/g, '-'), label: n }; });
SW.secBy = function (v) { var k = String(v || '').toLowerCase(); for (var i = 0; i < SW.secList.length; i++) { var n = SW.secList[i]; if (n.slug === k || n.name.toLowerCase() === k) return n; } return null; };
SW.secLabel = function (name) { var n = SW.secBy(name); return n ? n.label : (name || 'Update'); };
SW.secUrl = function (name) { var n = SW.secBy(name); return n ? 'newsroom.html?section=' + n.slug : 'newsroom.html'; };
