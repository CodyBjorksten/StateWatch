#!/usr/bin/env python3
"""Regenerates the shared menu/dock/footer on every page and builds the fire-season pages (fires/, fire-danger/, prepare/, public-transport/).
Run from the repo root:  python3 scripts/build_pages.py   (then commit the result)"""
import re, html, pathlib, shutil
ROOT = pathlib.Path(__file__).resolve().parent.parent
E = html.escape
PAGES = ['shelves','index','newsroom','story','live','cyber','about','contact']
# menu: (href, label, data-k, tag)
MENU = [('fires/','Live Fires','fires',''),('fire-danger/','Fire Danger','fire-danger',''),('live.html','Live Coverage','live',''),('prepare/','Prepare and Warnings','prepare',''),('public-transport/','Public Transport','public-transport','Coming soon')]
menu = '<ol class="pm-s">' + ''.join(f'<li style="--i:{i}"><a data-k="{k}" href="{h}"><em>{i+1:02d}</em><span>{E(l)}</span>' + (f'<small class="pm-t">{E(t)}</small>' if t else '') + '</a></li>' for i,(h,l,k,t) in enumerate(MENU)) + '</ol>'
more = '<div class="pm-r"><p class="pm-l">More</p><a href="newsroom.html">Situation updates</a><a href="about.html">About and standards</a><a href="contact.html?to=media">Send information</a><a href="contact.html">Contact</a></div>'
dock = '<nav class="dk-links" id="swtabs" aria-label="Main"><a data-k="home" href="./">Home</a><a data-k="fires" href="fires/">Live Fires</a><a data-k="fire-danger" href="fire-danger/">Fire Danger</a><a data-k="live" href="live.html">Live</a><a data-k="about" href="about.html">About</a></nav>'
foot = ('<div class="fcols">'
 '<div><h4>Fire watch</h4><a href="fires/">Live Fires</a><a href="fire-danger/">Fire Danger</a><a href="live.html">Live Coverage</a><a href="prepare/">Prepare and Warnings</a></div>'
 '<div><h4>Service</h4><a href="newsroom.html">Situation updates</a><a href="public-transport/">Public Transport (coming soon)</a></div>'
 '<div><h4>StateWatch</h4><a href="about.html">About and standards</a><a href="about.html#corrections">Corrections</a><a href="contact.html?to=media">Send information</a><a href="contact.html">Contact</a></div>'
 '<div class="fbrand"><img src="assets/logo.png" alt="StateWatch Victoria" width="189" height="48"><p>Independent. Informed. Accountable.</p><p>Australian bushfire season coverage</p></div></div>')
FINE = '<p class="fine">StateWatch Victoria provides independent bushfire season information and is not an emergency warning service. In an emergency call 000. For official warnings and advice use <a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener">VicEmergency</a> and the <a href="https://www.cfa.vic.gov.au/" target="_blank" rel="noopener">CFA</a>. Our standards and complaints process are on the <a href="about.html">About page</a>.</p>'
def fix(t):
    t = re.sub(r'<ol class="pm-s">.*?</ol>', lambda m: menu, t, flags=re.S)
    t = re.sub(r'<div class="pm-r">.*?</div>', lambda m: more, t, count=1, flags=re.S)
    t = re.sub(r'<nav class="dk-links".*?</nav>', lambda m: dock, t, count=1, flags=re.S)
    t = re.sub(r'<div class="fcols">.*?</div>\s*</div>\s*<p class="fine">.*?</p>', lambda m: foot + '\n    ' + FINE, t, count=1, flags=re.S)
    t = t.replace('<a class="dk-brand" href="index.html"','<a class="dk-brand" href="./"').replace('<a class="dk-brand" href="/"','<a class="dk-brand" href="./"')
    return t
for p in PAGES:
    f = ROOT / f'{p}.html'; f.write_text(fix(f.read_text()))

base = fix((ROOT / 'newsroom.html').read_text())
top = base[:base.index('<section class="mast">')]
bottom = base[base.index('</main>') + len('</main>'):]
bottom = re.sub(r'<script src="assets/newsroom.js"></script>\s*', '', bottom)

def mast(kicker, title, sub):
    return f'<section class="mast">\n  <div class="inner row">\n    <div><p class="eyebrow">{E(kicker)}</p><h1>{E(title)}</h1></div>\n    <div><time id="today"></time><p>{E(sub)}</p></div>\n  </div>\n</section>\n'

PREPARE = """
  <section class="nr-sec fx" aria-labelledby="aws-h">
    <div class="pv-head"><h2 id="aws-h">Warning levels</h2><p>Victoria uses the Australian Warning System. The level tells you how much danger there is and what to do.</p></div>
    <div class="fx-grid three">
      <div class="fx-card lv-ad"><span class="fx-k">Advice</span><h3>Stay informed</h3><p>An incident has started. There is no immediate danger. Stay up to date in case the situation changes.</p></div>
      <div class="fx-card lv-wa"><span class="fx-k">Watch and Act</span><h3>Take action now</h3><p>There is a heightened level of threat. Conditions are changing and you need to start taking action now to protect you and your family.</p></div>
      <div class="fx-card lv-em"><span class="fx-k">Emergency Warning</span><h3>You may be in danger</h3><p>This is the highest level of warning. You may be in danger and need to take action immediately. Any delay now increases the risk to your life.</p></div>
    </div>
  </section>
  <section class="nr-sec fx" aria-labelledby="fdr-h">
    <div class="pv-head"><h2 id="fdr-h">Fire danger ratings</h2><p>Ratings describe how dangerous a fire would be if one started, not whether one will start.</p></div>
    <div class="fx-grid four">
      <div class="fx-card r-mod"><span class="fx-k">Moderate</span><h3>Plan and prepare</h3><p>Most fires can be controlled. Make sure your plan is ready.</p></div>
      <div class="fx-card r-high"><span class="fx-k">High</span><h3>Be ready to act</h3><p>Fires can be dangerous. Be ready to act if a fire starts near you.</p></div>
      <div class="fx-card r-ext"><span class="fx-k">Extreme</span><h3>Take action now</h3><p>Take action now to protect life and property. Fires will be hard to control.</p></div>
      <div class="fx-card r-cat"><span class="fx-k">Catastrophic</span><h3>For your survival, leave</h3><p>Leave bushfire risk areas the night before or early in the morning. Do not wait for a warning.</p></div>
    </div>
  </section>
  <section class="nr-sec fx" aria-labelledby="plan-h">
    <div class="pv-head"><h2 id="plan-h">Before and during a fire</h2><p>This is general information. Always follow the advice of emergency services.</p></div>
    <div class="fx-grid three">
      <div class="fx-card"><span class="fx-n">1</span><h3>Know your risk</h3><p>Find out whether your home, workplace or holiday location is in a bushfire risk area, and how fire danger is forecast for your district each day.</p></div>
      <div class="fx-card"><span class="fx-n">2</span><h3>Make a plan</h3><p>Decide whether you will leave early or stay, where you will go, and how you will get there. Include pets, medication and anyone who needs help.</p></div>
      <div class="fx-card"><span class="fx-n">3</span><h3>Stay informed</h3><p>Use the VicEmergency app or website, listen to local radio, and do not rely on a single source. Warnings can change quickly.</p></div>
    </div>
    <div class="fx-note"><b>In an emergency call 000.</b> The VicEmergency Hotline is <b>1800 226 226</b>. Official advice: <a href="https://www.emergency.vic.gov.au/prepare" target="_blank" rel="noopener">VicEmergency</a> and the <a href="https://www.cfa.vic.gov.au/plan-prepare" target="_blank" rel="noopener">CFA</a>.</div>
  </section>
"""
PT = """
  <section class="nr-sec fx" aria-labelledby="pt-h">
    <div class="fx-soon"><span class="fx-k">Coming soon</span><h2 id="pt-h">Public transport status</h2><p>Live departures, service disruptions and a map of nearby stops will be added during the bushfire season. Until then, check the official <a href="https://www.ptv.vic.gov.au/disruptions/disruptions-information/" target="_blank" rel="noopener">Public Transport Victoria disruptions page</a> before you travel.</p></div>
  </section>
"""
def panel(pid, h2, sub): return f'\n  <section class="nr-sec" id="{pid}" aria-labelledby="{pid}-h">\n    <div class="pv-head"><h2 id="{pid}-h">{E(h2)}</h2><p>{E(sub)}</p></div>\n    <div id="{pid}-root"><p class="pv-empty">Loading…</p></div>\n  </section>\n'
FIRESNOTE = """
  <section class="nr-sec" id="paused" aria-labelledby="paused-h">
    <div class="pv-card" style="max-width:760px">
      <h2 id="paused-h" style="margin-top:0">Live Fire Data is paused</h2>
      <p>Our Live Fire Data feed is currently paused while VicEmergency finalises its legal and licensing framework for third-party data access. To ensure we operate responsibly and respect all official guidelines, we have temporarily removed live incident feeds from this page until official access is approved and available.</p>
      <p>In the meantime, please visit the official <a href="https://emergency.vic.gov.au/" target="_blank" rel="noopener">VicEmergency website</a> (or use the VicEmergency app) for real-time fire alerts, Fire Danger Ratings, and emergency warnings across Victoria.</p>
      <p>We are actively on the notification list for updates and will restore our live data feed as soon as we have the green light. Thank you for your patience and understanding!</p>
      <p><strong>Please stay safe this bushfire season.</strong></p>
      <p style="margin-bottom:0">Kind regards,<br><strong>Cody Bjorksten</strong><br>Founder &amp; Lead Developer<br>StateWatch Victoria</p>
    </div>
    <p class="pv-src">In an emergency call <strong>000</strong>.</p>
  </section>
"""
PAGESX = {
 'fires': dict(title='Live Fires', kicker='Bushfire season', sub='A message from the StateWatch Victoria team.', body=FIRESNOTE, js=[]),
 'fire-danger': dict(title='Fire Danger', kicker='Bushfire season', sub='Where to find the current official fire danger ratings and Total Fire Bans for Victoria, from the CFA.', body=panel('fd','Official ratings and bans','Ratings can change during the day, so always check the official source.'), js=['assets/fire.js']),
 'prepare': dict(title='Prepare and Warnings', kicker='Bushfire season', sub='What warning levels and fire danger ratings mean, and how to prepare.', body=PREPARE, js=[]),
 'public-transport': dict(title='Public Transport', kicker='Coming soon', sub='Live public transport status is planned for later in the season.', body=PT, js=[]),
}
for slug, d in PAGESX.items():
    t = top
    t = t.replace('<title>Newsroom | StateWatch Victoria</title>', f'<title>{E(d["title"])} | StateWatch Victoria</title>')
    t = re.sub(r'<title>[^<]*</title>', f'<title>{E(d["title"])} | StateWatch Victoria</title>', t, count=1)
    t = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{E(d["sub"])}">', t, count=1)
    t = t.replace('<head>', f'<head>\n<base href="../">\n<link rel="canonical" href="https://statewatchvictoria.com/{slug}/">', 1)
    if 'assets/ptv.css' not in t: t = t.replace('<link rel="stylesheet" href="assets/pulse.css">', '<link rel="stylesheet" href="assets/pulse.css">\n<link rel="stylesheet" href="assets/ptv.css">', 1)
    t = re.sub(r'<nav class="secnav".*?</nav>\s*', '', t, flags=re.S)
    b = bottom.replace('<script src="assets/config.js"></script>', '<script>window.SW_PAGE={slug:"%s"};</script>\n<script src="assets/config.js"></script>' % slug, 1)
    b = b.replace('<script src="assets/track.js" defer></script>', '<script src="assets/track.js" defer></script>\n' + ''.join(f'<script src="{j}" defer></script>\n' for j in d['js']), 1)
    page = t + mast(d['kicker'], d['title'], d['sub']) + '\n<main class="inner">' + d['body'] + '</main>' + b
    out = ROOT / slug; out.mkdir(exist_ok=True); (out / 'index.html').write_text(page)

# Sections from the previous news layout are retired
for old in ['melbourne','victoria','australia','politics','business','transport','justice','emergencies','incidents','cyber-security','community','analysis']:
    d = ROOT / old
    if d.is_dir() and not (d / '.git').exists(): shutil.rmtree(d)
print('ok', len(PAGESX), 'pages')
