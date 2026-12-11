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
  sections: ['Melbourne', 'Victoria', 'Crime & Courts', 'Politics & Government', 'Transport', 'Business & Cost of Living', 'Emergencies', 'Cyber Security', 'Community', 'Explainers']
};
