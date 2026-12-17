/* Shared settings. Change `repo` here if the site's repository is ever renamed or moved. */
window.SW = {
  repo: 'CodyBjorksten/StateWatch',
  dataBranch: 'data',        // live feed JSON written by the GitHub Action
  newsBranch: 'newsroom',    // newsroom content written by the Desk (desk.html)
  tz: 'Australia/Melbourne',
  mediaEmail: 'media@statewatchvictoria.com',
  /* Live coverage channels. Each has its own file on the newsroom branch and its own page on the site. */
  channels: {
    general: { file: 'live.json', label: 'Main newsroom', page: 'live.html' },
    cyber:   { file: 'live-cyber.json', label: 'Cyber attacks', page: 'live.html?ch=cyber' }
  },
  /* Reader comments need the small free Cloudflare Worker in /worker (see worker/README.md).
     Paste its address here, e.g. 'https://statewatch-comments.yourname.workers.dev'. Leave empty until then:
     the "Ask a question" box falls back to an email to the Media Team. */
  commentsApi: 'https://statewatch-comments.codycontact2.workers.dev',
  sections: ['Melbourne', 'Victoria', 'Australia Wide', 'Crime & Courts', 'Politics & Government', 'Transport', 'Public Transport', 'Business & Cost of Living', 'Emergencies', 'Incidents', 'Cyber Security', 'Community', 'Explainers']
};

/* Public section pages. `name` is the value stored on stories (the Desk uses it); `label` is what readers see; `slug` is the clean address (/community, /business, ...). */
SW.nav = [
  { slug: 'melbourne',      name: 'Melbourne',                 label: 'Melbourne' },
  { slug: 'victoria',       name: 'Victoria',                  label: 'Victoria' },
  { slug: 'australia',      name: 'Australia Wide',            label: 'Australia' },
  { slug: 'politics',       name: 'Politics & Government',     label: 'Politics' },
  { slug: 'business',       name: 'Business & Cost of Living', label: 'Business' },
  { slug: 'transport',      name: 'Transport',                 label: 'Transport' },
  { slug: 'public-transport', name: 'Public Transport',        label: 'Public Transport' },
  { slug: 'justice',        name: 'Crime & Courts',            label: 'Crime & Justice' },
  { slug: 'emergencies',    name: 'Emergencies',               label: 'Emergencies' },
  { slug: 'incidents',      name: 'Incidents',                 label: 'Incidents' },
  { slug: 'cyber-security', name: 'Cyber Security',            label: 'Cyber Security' },
  { slug: 'community',      name: 'Community',                 label: 'Community' },
  { slug: 'analysis',       name: 'Explainers',                label: 'Analysis' }
];
SW.secBy = function (v) { var k = String(v || '').toLowerCase(); for (var i = 0; i < SW.nav.length; i++) { var n = SW.nav[i]; if (n.slug === k || n.name.toLowerCase() === k || n.label.toLowerCase() === k) return n; } return null; };
SW.secLabel = function (name) { var n = SW.secBy(name); return n ? n.label : (name || 'News'); };
SW.secUrl = function (name) { var n = SW.secBy(name); return n ? n.slug + '/' : 'newsroom.html'; };
