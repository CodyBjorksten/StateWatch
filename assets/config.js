/* Shared settings. Change `repo` here if the site's repository is ever renamed or moved. */
window.SW = {
  repo: 'CodyBjorksten/StateWatch',
  dataBranch: 'data',        // live feed JSON written by the GitHub Action
  newsBranch: 'newsroom',    // newsroom content written by the Desk (desk.html)
  tz: 'Australia/Melbourne',
  mediaEmail: 'media@statewatchvictoria.com',
  /* Live coverage channels. Each has its own file on the newsroom branch and its own page on the site. */
  channels: {
    general: { file: 'live.json', label: 'Bushfire coverage', page: 'live.html' },
    cyber:   { file: 'live-cyber.json', label: 'Cyber attacks', page: 'live.html?ch=cyber' }
  },
  /* Reader comments need the small free Cloudflare Worker in /worker (see worker/README.md).
     Paste its address here, e.g. 'https://statewatch-comments.yourname.workers.dev'. Leave empty until then:
     the "Ask a question" box falls back to an email to the Media Team. */
  commentsApi: 'https://statewatch-comments.codycontact2.workers.dev',
  sections: ['Fire Update', 'Warnings and Advice', 'Preparedness', 'Recovery']
};

/* Public section pages. `name` is the value stored on stories (the Desk uses it); `label` is what readers see; `slug` is the clean address (/community, /business, ...). */
SW.nav = [
  { slug: 'fires',             name: 'Live Fires',          label: 'Live Fires',          href: 'fires/' },
  { slug: 'fire-danger',       name: 'Fire Danger',         label: 'Fire Danger',         href: 'fire-danger/' },
  { slug: 'live',              name: 'Live Coverage',       label: 'Live Coverage',       href: 'live.html' },
  { slug: 'warning-levels',   name: 'Warning Levels',     label: 'Warning Levels',     href: 'warning-levels/' },
  { slug: 'prepare',           name: 'Prepare',            label: 'Prepare',            href: 'prepare/' },
  { slug: 'public-transport',  name: 'Public Transport',    label: 'Public Transport (Coming soon)', href: 'public-transport/' }
];
SW.secBy = function (v) { var k = String(v || '').toLowerCase(); for (var i = 0; i < SW.nav.length; i++) { var n = SW.nav[i]; if (n.slug === k || n.name.toLowerCase() === k || n.label.toLowerCase() === k) return n; } return null; };
SW.secLabel = function (name) { var n = SW.secBy(name); return n ? n.label : (name || 'Update'); };
SW.secUrl = function (name) { var n = SW.secBy(name); return n && n.href ? n.href : 'newsroom.html'; };
