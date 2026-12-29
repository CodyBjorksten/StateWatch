#!/usr/bin/env python3
"""Writes the bushfire-service pages: index, map, fire-danger/, warning-levels/, prepare/, about.
The menu, dock and footer are applied afterwards by build_pages.py. Run from the repo root:  python3 scripts/gen_pages.py && python3 scripts/build_pages.py"""
import re, pathlib, html
ROOT = pathlib.Path(__file__).resolve().parent.parent
E = html.escape
src = (ROOT / 'newsroom.html').read_text()          # shell: head, dock, menu, footer, scripts
HEAD_END = src.index('<main')
FOOT_START = src.index('</main>') + len('</main>')
SHELL_HEAD, SHELL_FOOT = src[:HEAD_END], src[FOOT_START:]
SHELL_HEAD = re.sub(r'<section class="mast">.*?</section>\s*<nav class="secnav".*?</nav>\s*', '', SHELL_HEAD, flags=re.S)
SHELL_FOOT = re.sub(r'<script src="assets/(newsroom|politics|team|contact|live)\.js"></script>\n?', '', SHELL_FOOT)
SHELL_FOOT = re.sub(r'<script>NR\.mountBar[^\n]*\n?', '', SHELL_FOOT)
SHELL_HEAD = re.sub(r'<link rel="stylesheet" href="assets/(newsroom|ptv|contact|live|about)\.css">\n?', '', SHELL_HEAD)

def page(path, title, desc, body, scripts, slug, depth=0, extra_css=''):
    h = SHELL_HEAD
    h = re.sub(r'<title>[^<]*</title>', '<title>%s</title>' % E(title), h, count=1)
    h = re.sub(r'<meta name="description" content="[^"]*">', '<meta name="description" content="%s">' % E(desc, quote=True), h, count=1)
    h = re.sub(r'<link rel="canonical"[^>]*>\n?', '', h)
    h = re.sub(r'<base [^>]*>\n?', '', h)
    pre = ''
    if depth: pre = '<base href="../">\n'
    h = h.replace('<head>', '<head>\n' + pre, 1)
    css = '<link rel="stylesheet" href="assets/fire.css">' + (('\n<link rel="stylesheet" href="assets/%s">' % extra_css) if extra_css else '')
    if 'assets/fire.css' not in h: h = h.replace('<script src="assets/modern.js"></script>', css + '\n<script src="assets/modern.js"></script>', 1)
    f = SHELL_FOOT
    spg = '<script>window.SW_PAGE={slug:"%s"};</script>\n' % slug
    f = f.replace('<script src="assets/config.js"></script>', spg + '<script src="assets/config.js"></script>', 1)
    f = f.replace('<script src="assets/nr.js"></script>', ''.join('<script src="assets/%s"></script>\n' % s for s in scripts[0]) + '<script src="assets/nr.js"></script>', 1)
    f = f.replace('</body>', ''.join('<script src="assets/%s"></script>\n' % s for s in scripts[1]) + '<script>NR.mountBar(document.getElementById("nr-bar"));</script>\n</body>', 1)
    out = ROOT / path; out.parent.mkdir(exist_ok=True); out.write_text(h + '<main id="main">\n' + body + '\n</main>' + f)

CALL = ('<div class="fw-call"><span class="n">000</span><p><b>In an emergency, call 000.</b> StateWatch is a news service, not an emergency service. '
        'For official warnings use <a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener">VicEmergency</a> (website and app) or call the VicEmergency Hotline on 1800 226 226.</p></div>')
APP = '''<div class="fw-app{full}" id="fw-app">
  <aside class="fw-side" aria-label="Incident list">
    <div class="fw-tools">
      <label class="fw-search"><span class="sr">Search incidents or a town</span><input class="fw-q" type="search" placeholder="Search a town or incident" autocomplete="off"></label>
      <div class="fw-places"></div>
      <div class="fw-chips" role="group" aria-label="Filter by warning level"></div>
      <div class="fw-bar"><span class="fw-count" aria-live="polite"></span><span><button type="button" class="fw-all" aria-pressed="false">Show finished</button> <button type="button" class="fw-near" aria-pressed="false"><span>Near me</span></button></span></div>
    </div>
    <ul class="fw-list"></ul>
    <div class="fw-detail" hidden></div>
  </aside>
  <div class="fw-stage" role="region" aria-label="Map of Victoria"></div>
</div>
<div class="fw-legend" aria-label="Map key"><span class="lv-emergency"><i></i>Emergency Warning</span><span class="lv-watch"><i></i>Watch and Act</span><span class="lv-advice"><i></i>Advice</span><span class="lv-info"><i></i>Information</span><span class="lv-safe"><i></i>All clear</span></div>
<p class="fw-meta"><span class="fw-dot"></span>Loading the map&hellip;</p>'''

# ---------------- home ----------------
home = '''<div class="px-wrap fw-home">
<section class="fw-hero" aria-label="Welcome">
  <div class="px-meta"><span>Victoria, Australia</span><span id="px-clock">--:--:--</span><span id="px-date"></span></div>
  <h1 class="fw-h1">Bushfire watch for Victoria.<span class="o">Live. Verified. Local.</span></h1>
  <p class="fw-lede">Our live map shows confirmed incidents and warnings, our newsroom reports as it happens, and our guides help you decide what to do before fire arrives.</p>
  <div class="px-chips" style="margin-top:22px"><a class="fw-btn pri" href="map.html">Open the live map</a><a class="fw-btn" href="prepare/">Make your fire plan</a><a class="fw-btn" href="fire-danger/">Fire danger today</a></div>
</section>
<section class="fw-status" aria-label="Right now">
  <a class="fw-st" id="st-danger" href="fire-danger/"><small>Fire danger</small><b id="st-danger-b">Check today</b><span id="st-danger-s">Ratings and Total Fire Bans</span></a>
  <a class="fw-st" id="st-inc" href="map.html"><small>On our map</small><b id="st-inc-b">&hellip;</b><span id="st-inc-s">Confirmed incidents</span></a>
  <a class="fw-st" id="st-live" href="live.html"><small>Live coverage</small><b id="st-live-b">Off air</b><span id="st-live-s">We go live during major events</span></a>
  <a class="fw-st" id="st-tfb" href="fire-danger/#tfb"><small>Total Fire Bans</small><b id="st-tfb-b">Check today</b><span id="st-tfb-s">Declared by the CFA</span></a>
</section>
<section class="fw-appwrap" aria-labelledby="h-map">
  <div class="fw-sh"><h2 id="h-map">Live incident map</h2><p>Official VicEmergency data and incidents confirmed by our newsroom. Select an incident for the timeline. <a href="map.html">Open full screen</a></p></div>
''' + APP.replace('{full}', '') + '''
</section>
<div style="margin-top:28px">''' + CALL + '''</div>
<section class="fw-sec" aria-labelledby="h-fd"><div class="fw-sh"><h2 id="h-fd">Fire danger today</h2><p>Ratings for Victoria&rsquo;s nine fire districts. <a href="fire-danger/">What each rating means</a></p></div><div id="fw-danger"></div></section>
<section class="fw-sec" aria-labelledby="h-wl"><div class="fw-sh"><h2 id="h-wl">Know the warning levels</h2><p>Three levels tell you how serious a fire is and what to do. <a href="warning-levels/">Read the full guide</a></p></div>
  <div class="fw-lvls">
    <article class="fw-lvl lv-advice"><span class="bd">i</span><span class="tag">Lowest level</span><h3>Advice</h3><p>A fire has started. There is no immediate danger, but conditions can change.</p><ul><li>Stay informed</li><li>Check your plan</li></ul></article>
    <article class="fw-lvl lv-watch"><span class="bd">!</span><span class="tag">Middle level</span><h3>Watch and Act</h3><p>Conditions are changing and the threat is higher. Start acting now to protect yourself and your family.</p><ul><li>Leave if that is your plan</li><li>Do not wait for the fire to arrive</li></ul></article>
    <article class="fw-lvl lv-emergency"><span class="bd">!!</span><span class="tag">Highest level</span><h3>Emergency Warning</h3><p>You may be in danger. Take action immediately. Any delay increases the risk to your life.</p><ul><li>Follow the instructions given</li><li>Call 000 if your life is at risk</li></ul></article>
  </div></section>
<section class="fw-sec" aria-labelledby="h-be"><div class="fw-sh"><h2 id="h-be">Be ready before fire arrives</h2><p>Leaving early is the safest choice. Start with a plan.</p></div>
  <div class="fw-be">
    <a class="fw-bc" href="prepare/#plan"><span class="n">1</span><h3>Make a fire plan</h3><p>Decide your triggers and where you will go.</p></a>
    <a class="fw-bc" href="prepare/#kit"><span class="n">2</span><h3>Pack your kit</h3><p>A checklist you can tick off and keep on your phone.</p></a>
    <a class="fw-bc" href="fire-danger/"><span class="n">3</span><h3>Check the danger</h3><p>Fire danger ratings and Total Fire Bans by district.</p></a>
    <a class="fw-bc" href="prepare/#sources"><span class="n">4</span><h3>Know where to look</h3><p>The official apps, websites and radio stations.</p></a>
  </div></section>
<section class="fw-sec" id="hm-upd" aria-labelledby="h-news" hidden>
  <a class="fw-onair" id="hm-onair" href="live.html" hidden><span class="hm-dot"></span><div><small>Live coverage</small><strong id="hm-onair-t"></strong></div><b>Watch live &rarr;</b></a>
  <div class="fw-sh"><h2 id="h-news">Latest reports</h2><p>From the StateWatch newsroom. <a href="newsroom.html">See all reports</a></p></div>
  <ol class="pi-list" id="hm-list"></ol></section>
<section class="fw-sec" aria-labelledby="h-why"><div class="fw-sh"><h2 id="h-why">Why people use StateWatch</h2><p>Independent. Informed. Accountable.</p></div>
  <div class="fw-why">
    <div><b>Checked before it is posted</b><p>Every incident on our map is confirmed against an official source and checked by a second person.</p></div>
    <div><b>Timestamped and sourced</b><p>Each update shows when it was added and where it came from, so you can judge how fresh it is.</p></div>
    <div><b>Plain English</b><p>No jargon. We say what is happening, who is affected and what to do next.</p></div>
    <div><b>Corrections in public</b><p>If we get something wrong we fix it, say what changed and keep the correction visible.</p></div>
  </div></section>
</div>'''
page('index.html', 'StateWatch Victoria | Bushfire watch for Victoria', 'Live bushfire map, fire danger ratings, warning levels and verified reporting for Victoria. Independent. Informed. Accountable.', home,
     (['vic-geo.js'], ['fw.js', 'firehome.js']), 'index')

# ---------------- map ----------------
mp = '''<div class="px-wrap fw-home" style="padding-top:24px">
<div class="fw-ph" style="padding-top:8px"><h1 style="font-size:clamp(1.9rem,4vw,3rem);margin:0 0 8px">Live incident map</h1><p style="font-size:1rem">Official VicEmergency data (Emergency Management Victoria, CC BY 3.0 AU) plus incidents confirmed by the StateWatch newsroom. Pins are approximate. Always check official warnings.</p></div>
<section class="fw-appwrap" style="padding-top:14px" aria-label="Map">''' + APP.replace('{full}', ' full') + '''</section>
<div style="margin-top:24px">''' + CALL + '''</div>
<section class="fw-sec" aria-labelledby="h-how"><div class="fw-sh"><h2 id="h-how">How to read this map</h2></div>
  <div class="fw-why">
    <div><b>Colour is the warning level</b><p>Red is an Emergency Warning, orange is Watch and Act, yellow is Advice and blue is general information.</p></div>
    <div><b>Pins are approximate</b><p>A pin marks the reported location, not the edge of a fire. Fires can move quickly.</p></div>
    <div><b>Not every incident is listed</b><p>We add incidents once they are confirmed. For everything current, use VicEmergency.</p></div>
    <div><b>Your location stays with you</b><p>&ldquo;Near me&rdquo; works inside your browser. We do not receive or store your position.</p></div>
  </div></section>
</div>'''
page('map.html', 'Live incident map | StateWatch Victoria', 'Interactive map of bushfire incidents and warnings in Victoria, confirmed by the StateWatch newsroom.', mp, (['vic-geo.js'], ['fw.js', 'fwpage.js']), 'map')

# ---------------- fire danger ----------------
SCALE = [('r0', 'No rating', 'Fire danger is low. Fires can still start and spread, so stay aware.'), ('r1', 'Moderate', 'Plan and prepare. Know what you will do if a fire starts near you.'),
         ('r2', 'High', 'Be ready to act. Check conditions and watch for fires nearby.'), ('r3', 'Extreme', 'Take action now to protect life and property. Fires can threaten homes.'),
         ('r4', 'Catastrophic', 'The worst conditions. Leave high-risk areas early, the night before or early in the day. Do not wait for a warning.')]
scale = ''.join('<div style="--pc:var(--%s)"><b>%s</b><span>%s</span></div>' % (a, b, c) for a, b, c in SCALE)
fd = '''<div class="px-wrap" style="padding-top:20px">
<header class="fw-ph"><a class="crumb" href="./">&larr; Home</a><h1>Fire danger</h1><p>Today&rsquo;s and tomorrow&rsquo;s fire danger rating for each of Victoria&rsquo;s nine fire districts, and where a Total Fire Ban is in force.</p></header>
<section class="fw-sec" style="padding-top:28px"><div id="fw-danger"></div></section>
<section class="fw-sec" aria-labelledby="h-sc"><div class="fw-sh"><h2 id="h-sc">What each rating means</h2><p>Ratings describe how dangerous a fire would be if one started. They do not say a fire has started.</p></div><div class="fw-scale">''' + scale + '''</div></section>
<section class="fw-sec" id="tfb" aria-labelledby="h-tfb"><div class="fw-sh"><h2 id="h-tfb">Total Fire Bans</h2></div>
  <div class="fw-prose"><p>A Total Fire Ban is declared by the CFA on days when fires would be extremely dangerous and hard to control. During a ban you must not light fires in the open air, and you must not do anything that could start a fire. This includes some activities that are normally allowed, such as using certain machinery outdoors. Penalties can be severe.</p><p>Bans are declared by district, so a ban can apply in one part of Victoria and not another. Check the CFA for the exact rules that apply to you.</p></div></section>
<section class="fw-sec" aria-labelledby="h-d9"><div class="fw-sh"><h2 id="h-d9">Victoria&rsquo;s nine fire districts</h2></div>
  <p class="fw-prose" style="max-width:52em;margin:0;color:var(--body);line-height:1.65">Mallee, Wimmera, South West, Northern Country, North Central, Central, North East, East Gippsland, and West and South Gippsland. Not sure which district you are in? The CFA has a district map.</p></section>
<section class="fw-sec" aria-labelledby="h-src"><div class="fw-sh"><h2 id="h-src">Official sources</h2></div>
  <div class="fw-links">
    <a href="https://www.cfa.vic.gov.au/warnings-restrictions/total-fire-bans-and-ratings" target="_blank" rel="noopener"><b>CFA ratings and bans</b><span>The official daily ratings and Total Fire Bans.</span></a>
    <a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener"><b>VicEmergency</b><span>Current warnings and incidents across Victoria.</span></a>
    <a href="http://www.bom.gov.au/vic/forecasts/" target="_blank" rel="noopener"><b>Bureau of Meteorology</b><span>Weather forecasts and warnings for Victoria.</span></a>
  </div></section>
</div>'''
page('fire-danger/index.html', 'Fire danger and Total Fire Bans | StateWatch Victoria', 'Today and tomorrow fire danger ratings for Victoria\'s nine fire districts, what each rating means, and Total Fire Bans.', fd, (['vic-geo.js'], ['fw.js', 'fwpage.js']), 'fire-danger', 1)

# ---------------- warning levels ----------------
wl = '''<div class="px-wrap" style="padding-top:20px">
<header class="fw-ph"><a class="crumb" href="./">&larr; Home</a><h1>Warning levels</h1><p>Victoria uses three warning levels for bushfires and other emergencies. They tell you how serious the situation is and what to do next.</p></header>
<section class="fw-sec" style="padding-top:28px"><div class="fw-lvls">
  <article class="fw-lvl lv-advice"><span class="bd">i</span><span class="tag">Yellow</span><h3>Advice</h3><p><b>What it means:</b> An incident has started. There is no immediate danger, but the situation can change.</p><p><b>What to do:</b></p><ul><li>Stay informed using VicEmergency or local radio</li><li>Review your fire plan</li><li>Check on neighbours and family</li><li>Be ready to move to the next level</li></ul></article>
  <article class="fw-lvl lv-watch"><span class="bd">!</span><span class="tag">Orange</span><h3>Watch and Act</h3><p><b>What it means:</b> Conditions are changing and there is a heightened threat. You need to start taking action.</p><p><b>What to do:</b></p><ul><li>Act on your fire plan now</li><li>If you plan to leave, leave while it is safe to do so</li><li>Collect your kit, people and pets</li><li>Keep listening for updates</li></ul></article>
  <article class="fw-lvl lv-emergency"><span class="bd">!!</span><span class="tag">Red</span><h3>Emergency Warning</h3><p><b>What it means:</b> The highest level. You may be in danger and need to act immediately. Any delay increases the risk to your life.</p><p><b>What to do:</b></p><ul><li>Follow the instructions in the warning</li><li>Leave only if the way is clearly safe, otherwise take shelter</li><li>Call 000 if your life is at risk</li><li>Do not wait for a knock on the door</li></ul></article>
</div></section>
<section class="fw-sec"><div class="fw-sh"><h2>Other terms you may see</h2></div>
  <div class="fw-why w3">
    <div><b>Community information</b><p>General updates that are not a warning, such as smoke, road closures or relief centres.</p></div>
    <div><b>Total Fire Ban</b><p>A day when you must not light fires in the open air. See <a href="fire-danger/#tfb">Total Fire Bans</a>.</p></div>
    <div><b>Neighbourhood Safer Place</b><p>A last resort when you cannot leave. It is not a safe option in every fire. Leaving early is safer.</p></div>
  </div></section>
<section class="fw-sec"><div class="fw-sh"><h2>Where warnings are issued</h2><p>Warnings come from the agency responsible for the fire. StateWatch reports them. We do not issue them.</p></div>
  <div class="fw-links">
    <a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener"><b>VicEmergency</b><span>Website and app with every current warning.</span></a>
    <a href="tel:1800226226"><b>VicEmergency Hotline</b><span>1800 226 226 for information during an emergency.</span></a>
    <a href="map.html"><b>StateWatch live map</b><span>Incidents we have confirmed, on a map.</span></a>
  </div></section>
<div style="margin-top:36px">''' + CALL + '''</div>
</div>'''
page('warning-levels/index.html', 'Warning levels explained | StateWatch Victoria', 'What Advice, Watch and Act and Emergency Warning mean in Victoria, and what to do at each level.', wl, ([], []), 'warning-levels', 1)

# ---------------- prepare ----------------
def ck(group):
    return ''.join('<label class="fw-ck"><input type="checkbox"><span>%s</span></label>' % E(x) for x in group)
KITS = [('Documents and money', ['Photo ID and insurance papers (or copies on your phone)', 'Emergency contact list', 'Some cash', 'Medical and pet records']),
        ('Health and comfort', ['Prescription medicines for a week', 'First aid kit', 'P2 or N95 masks for smoke', 'Glasses, hearing aids and spare batteries', 'Water for each person and pet']),
        ('Power and warmth', ['Phone charger and power bank', 'Battery radio and spare batteries', 'Torch', 'Long cotton or wool clothes and sturdy shoes', 'Blankets or a sleeping bag']),
        ('People and pets', ['Items for babies and young children', 'Pet carrier, lead, food and bowls', 'Medicine and records for pets', 'A plan for livestock']),
        ('The house', ['Gutters cleared of leaves', 'Long grass mown and dry fuel cleared', 'Branches trimmed away from the roof', 'Gas bottles and wood piles moved away from the house']),
        ('Staying informed', ['VicEmergency app installed with watch zones set', 'Local ABC radio frequency written down', 'Neighbours&rsquo; numbers saved', 'Know the route out and a second route'])]
kit = ''.join('<div class="fw-kg"><h3>%s</h3>%s</div>' % (E(t), ck(i)) for t, i in KITS).replace('&amp;rsquo;', '&rsquo;')
pr = '''<div class="px-wrap" style="padding-top:20px">
<header class="fw-ph"><a class="crumb" href="./">&larr; Home</a><h1>Be ready for bushfire</h1><p>A fire plan takes about an hour to make and can save your life. Leaving early is the safest option.</p></header>
<div style="margin-top:22px">''' + CALL + '''</div>
<section class="fw-sec" id="plan" aria-labelledby="h-plan"><div class="fw-sh"><h2 id="h-plan">Make your fire plan</h2><p>Write it down and make sure everyone in the home knows it.</p></div>
  <ol class="fw-steps">
    <li><h3>Decide your triggers</h3><p>Choose in advance when you will leave. For example, a Catastrophic or Extreme day, a Watch and Act for your area, or smoke or fire nearby.</p></li>
    <li><h3>Know where you will go</h3><p>Pick a place well away from bushfire risk, such as a friend, a relative or a large town. Have a second option.</p></li>
    <li><h3>Plan two ways out</h3><p>Roads can close or fill with smoke. Know your main route and an alternative.</p></li>
    <li><h3>Look after your people and animals</h3><p>Plan for children, older relatives, anyone who needs help to move, pets and livestock.</p></li>
    <li><h3>Prepare the property</h3><p>Clear gutters, mow grass, trim branches and move fuel away from the house. This improves your chances but does not make staying safe.</p></li>
    <li><h3>Practise it</h3><p>Go through the plan with your household each season, and update it when something changes.</p></li>
  </ol></section>
<section class="fw-sec" id="kit" aria-labelledby="h-kit"><div class="fw-sh"><h2 id="h-kit">Your checklist</h2><p>Tick items off. Your ticks are saved on this device only.</p></div>
  <div class="fw-prog"><i><b id="ck-bar"></b></i><span id="ck-n">0 of 0</span></div><div class="fw-kit" id="ck-root">''' + kit + '''</div></section>
<section class="fw-sec" id="sources" aria-labelledby="h-so"><div class="fw-sh"><h2 id="h-so">Know where to look</h2><p>Use official sources. They are updated first.</p></div>
  <div class="fw-links">
    <a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener"><b>VicEmergency</b><span>Warnings and incidents. Install the app and set watch zones.</span></a>
    <a href="https://www.cfa.vic.gov.au/plan-prepare" target="_blank" rel="noopener"><b>CFA: plan and prepare</b><span>Official guidance for making a bushfire plan.</span></a>
    <a href="tel:1800226226"><b>VicEmergency Hotline</b><span>1800 226 226 for information in an emergency.</span></a>
    <a href="http://www.bom.gov.au/vic/warnings/" target="_blank" rel="noopener"><b>Bureau of Meteorology</b><span>Weather warnings for Victoria.</span></a>
    <a href="fire-danger/"><b>StateWatch fire danger</b><span>Ratings and Total Fire Bans by district.</span></a>
    <a href="map.html"><b>StateWatch live map</b><span>Confirmed incidents on a map.</span></a>
  </div></section>
</div>'''
page('prepare/index.html', 'Be ready for bushfire | StateWatch Victoria', 'Make a bushfire plan, tick off your emergency checklist and know where to find official warnings in Victoria.', pr, ([], ['fwprep.js']), 'prepare', 1)

# ---------------- about ----------------
ab = '''<main class="ab" id="main-x">
<section class="ab-hero"><div class="inner">
  <p class="ab-k">About StateWatch Victoria</p>
  <h1>Independent bushfire reporting for Victoria.</h1>
  <p class="ab-lead">StateWatch Victoria is a Melbourne-based news service. We map confirmed bushfire incidents, explain warnings and fire danger in plain English, and report live when it matters. We are not an emergency service, and we always point you to the official source.</p>
  <dl class="ab-facts">
    <div><dt>Based in</dt><dd>Melbourne, Victoria</dd></div>
    <div><dt>We cover</dt><dd>Bushfires and emergencies</dd></div>
    <div><dt>Owned by</dt><dd>Independent, no party or media group</dd></div>
    <div><dt>Motto</dt><dd>Independent. Informed. Accountable.</dd></div>
  </dl>
</div></section>
<nav class="ab-nav" aria-label="On this page"><div class="inner"><a href="#mission">Mission</a><a href="#cover">What we do</a><a href="#standards">How we report</a><a href="#corrections">Corrections</a><a href="#independence">Independence</a><a href="#people">Team</a></div></nav>
<div class="inner ab-body">
<section id="mission" class="ab-sec"><header><h2>What we stand for</h2><p>Three commitments that shape everything we publish.</p></header>
  <div class="ab-grid three">
    <article class="ab-card"><h3>Independent</h3><p>We answer to readers, not to governments, agencies, lobby groups or advertisers.</p></article>
    <article class="ab-card"><h3>Informed</h3><p>We confirm facts against official sources, link to the original and say what we do not yet know.</p></article>
    <article class="ab-card"><h3>Accountable</h3><p>We correct our mistakes in public, with the time and the change, and keep the correction visible.</p></article>
  </div></section>
<section id="cover" class="ab-sec"><header><h2>What we do</h2><p>Four services, built for the bushfire season and every day after it.</p></header>
  <div class="ab-grid two">
    <a class="ab-card ab-state" href="map.html"><span class="ab-tag">Live map</span><h3>Incidents on a map</h3><ul><li>Confirmed incidents with warning levels</li><li>Timelines that show every update</li><li>Search, filters and &ldquo;near me&rdquo;</li></ul><b>Open the live map &rarr;</b></a>
    <a class="ab-card ab-fed" href="fire-danger/"><span class="ab-tag">Fire danger</span><h3>Ratings and Total Fire Bans</h3><ul><li>Today and tomorrow, by fire district</li><li>What each rating means for you</li><li>Always linked to the CFA</li></ul><b>See fire danger &rarr;</b></a>
    <a class="ab-card" href="live.html"><span class="ab-tag ab-plain">Live coverage</span><h3>As it happens</h3><ul><li>Timestamped updates with sources</li><li>Unconfirmed information clearly marked</li><li>Summaries when coverage pauses</li></ul><b>Open live coverage &rarr;</b></a>
    <a class="ab-card" href="prepare/"><span class="ab-tag ab-plain">Be ready</span><h3>Plans and checklists</h3><ul><li>A fire plan in six steps</li><li>A checklist you can tick off</li><li>Warning levels explained</li></ul><b>Make your plan &rarr;</b></a>
  </div></section>
<section id="standards" class="ab-sec"><header><h2>How we report</h2><p>The standards we hold ourselves to, especially when lives may be at risk.</p></header>
  <div class="ab-grid two">
    <article class="ab-card"><h3>Official source first</h3><p>Incidents added by our newsroom are confirmed with the responsible agency first. Official VicEmergency data is shown as published and credited to Emergency Management Victoria. We name the source on every update.</p></article>
    <article class="ab-card"><h3>Two sets of eyes</h3><p>Another member of the newsroom checks the facts and the location before an incident is published.</p></article>
    <article class="ab-card"><h3>Every update is timestamped</h3><p>You can see when information was added, so you can judge how fresh it is. Old information is marked, not hidden.</p></article>
    <article class="ab-card"><h3>What we know and do not</h3><p>Developing events are labelled live. Anything unconfirmed is marked as unconfirmed.</p></article>
    <article class="ab-card"><h3>Care with people</h3><p>We take care with victims, children and privacy, and we do not publish information that could put people at risk.</p></article>
    <article class="ab-card"><h3>Plain English</h3><p>We say what is happening, who is affected and what to do next, without jargon.</p></article>
  </div></section>
<section id="corrections" class="ab-sec"><header><h2>Corrections and complaints</h2><p>If we get something wrong, we fix it, say what changed and when, and keep the correction visible.</p></header>
  <div class="ab-grid three">
    <a class="ab-card ab-link" href="contact.html?to=media"><h3>Report an error</h3><p>Send the Media Team a link and what you believe is wrong. Errors on the map are fixed first.</p><b>Contact the Media Team &rarr;</b></a>
    <a class="ab-card ab-link" href="contact.html?to=media"><h3>Send a tip</h3><p>Tips, photos and information are welcome. In an emergency call 000 first.</p><b>Send a tip &rarr;</b></a>
    <a class="ab-card ab-link" href="contact.html?to=executive"><h3>Serious matters</h3><p>Serious editorial or legal matters can go straight to the Executive Team.</p><b>Contact the Executive Team &rarr;</b></a>
  </div></section>
<section id="independence" class="ab-sec"><header><h2>Ownership and sources</h2><p>Who is behind StateWatch and where our information comes from.</p></header>
  <div class="ab-grid two">
    <article class="ab-card"><h3>Ownership and independence</h3><p>StateWatch Victoria is independently owned and operated by Cody Bjorksten in Melbourne. We are not owned by a government body, an emergency agency or a larger media group. Editorial decisions are made by our newsroom, not by advertisers or outside interests.</p></article>
    <article class="ab-card" id="data"><h3>Sources and credits</h3><p>We draw on official warnings and statements from Victorian emergency agencies, the CFA, the Bureau of Meteorology, and direct reporting. Maps use OpenStreetMap contributors. Where we use a third-party source or image we credit it. StateWatch Victoria is not affiliated with or endorsed by any government body or emergency agency.</p></article>
    <article class="ab-card"><h3>Not an emergency service</h3><p>We cannot send help and we do not issue warnings. In an emergency call 000. For official warnings use VicEmergency, and follow instructions from emergency services.</p></article>
    <article class="ab-card"><h3>Accuracy of the map</h3><p>Pins show approximate locations and can be out of date. The time of the last update is shown on every incident. Always confirm with the official source.</p></article>
  </div></section>
<section id="people" class="ab-sec"><header><h2>The team</h2><p>Who to talk to, and the people behind the reporting.</p></header>
  <div class="ppl">
    <div><img src="assets/avatar-founder.png" alt="" width="64" height="64"><b>Cody Bjorksten</b><span>Founder and Editor</span></div>
    <div><img src="assets/avatar-media.png" alt="" width="64" height="64"><b>Media Team</b><span>Reports, tips and corrections</span></div>
    <div><img src="assets/avatar-support.png" alt="" width="64" height="64"><b>General Support</b><span>Website and general questions</span></div>
  </div>
  <p class="ab-more"><a href="team.html">Meet the full newsroom &rarr;</a></p></section>
</div>
</main>'''
a = (ROOT / 'about.html').read_text()
a = re.sub(r'<main class="ab">.*?</main>', lambda m: ab.replace(' id="main-x"', ''), a, count=1, flags=re.S)
a = re.sub(r'<title>[^<]*</title>', '<title>About | StateWatch Victoria</title>', a, count=1)
a = re.sub(r'<meta name="description" content="[^"]*">', '<meta name="description" content="StateWatch Victoria is an independent Melbourne news service covering bushfires and emergencies. Independent. Informed. Accountable.">', a, count=1)
(ROOT / 'about.html').write_text(a)
print('pages written')
