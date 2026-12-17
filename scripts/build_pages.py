#!/usr/bin/env python3
"""Regenerates the shared menu/footer links on every page and the clean-URL section pages.
Run from the repo root:  python3 scripts/build_pages.py   (then commit the result)"""
import re, html, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
SECTIONS = [  # slug, stored name, label  (keep in sync with SW.nav in assets/config.js)
 ('melbourne','Melbourne','Melbourne'),('victoria','Victoria','Victoria'),('australia','Australia Wide','Australia'),('politics','Politics & Government','Politics'),
 ('business','Business & Cost of Living','Business'),('transport','Transport','Transport'),('public-transport','Public Transport','Public Transport'),('justice','Crime & Courts','Crime & Justice'),
 ('emergencies','Emergencies','Emergencies'),('incidents','Incidents','Incidents'),('cyber-security','Cyber Security','Cyber Security'),('community','Community','Community'),('analysis','Explainers','Analysis')]
E = html.escape
PAGES = ['shelves','index','newsroom','story','live','cyber','about','contact']
items = [('newsroom.html','Just In')] + [(s+'/',l) for s,_,l in SECTIONS]
menu = '<ol class="pm-s">' + ''.join(f'<li style="--i:{i}"><a data-k="{s.rstrip('/').replace('newsroom.html','latest')}" href="{s}"><em>{i+1:02d}</em><span>{E(l)}</span></a></li>' for i,(s,l) in enumerate(items)) + '</ol>'
more = '<div class="pm-r"><p class="pm-l">More</p><a href="live.html">Live coverage</a><a href="cyber.html">Cyber tracker</a><a href="about.html">About and standards</a><a href="contact.html?to=media">Send a tip</a><a href="contact.html">Contact</a></div>'
dock = '<nav class="dk-links" id="swtabs" aria-label="Main"><a data-k="home" href="./">Home</a><a data-k="latest" href="newsroom.html">Just In</a><a data-k="live" href="live.html">Live</a><a data-k="cyber" href="cyber.html">Cyber</a><a data-k="about" href="about.html">About</a></nav>'
def fl(s, l): return f'<a href="{s}/">{E(l)}</a>'
foot = ('<div class="fcols">'
 '<div><h4>News</h4>' + '<a href="newsroom.html">Just In</a>' + ''.join(fl(s,l) for s,_,l in SECTIONS[:4]) + '</div>'
 '<div><h4>Sections</h4>' + ''.join(fl(s,l) for s,_,l in SECTIONS[4:]) + '<a href="live.html">Live coverage</a></div>'
 '<div><h4>StateWatch</h4><a href="about.html">About and standards</a><a href="about.html#corrections">Corrections</a><a href="cyber.html">Cyber tracker</a><a href="contact.html?to=media">Send a tip</a><a href="contact.html">Contact</a></div>'
 '<div class="fbrand"><img src="assets/logo.png" alt="StateWatch Victoria" width="189" height="48"><p>Independent. Informed. Accountable.</p><p>Melbourne, Victoria</p></div></div>')
def fix(t):
    t = re.sub(r'<ol class="pm-s">.*?</ol>', lambda m: menu, t, flags=re.S)
    t = re.sub(r'<div class="pm-r">.*?</div>', lambda m: more, t, count=1, flags=re.S)
    t = re.sub(r'<nav class="dk-links".*?</nav>', lambda m: dock, t, count=1, flags=re.S)
    t = re.sub(r'<div class="fcols">.*?</div>\s*</div>\s*<p class="fine">', lambda m: foot + '\n    <p class="fine">', t, count=1, flags=re.S)
    t = t.replace('<a class="dk-brand" href="index.html"','<a class="dk-brand" href="./"').replace('<a class="dk-brand" href="/"','<a class="dk-brand" href="./"')
    return t
for p in PAGES:
    f = ROOT / f'{p}.html'; f.write_text(fix(f.read_text()))
base = (ROOT / 'newsroom.html').read_text()
def make(slug, name, label):
    t = base
    t = t.replace('<title>Newsroom | StateWatch Victoria</title>', f'<title>{E(label)} | StateWatch Victoria</title>')
    t = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{E(label)} news from StateWatch Victoria: independent reporting on Melbourne and Victoria.">', t, count=1)
    t = t.replace('<script src="assets/config.js"></script>', '<script>window.SW_PAGE={slug:"%s",name:"%s"};</script>\n<script src="assets/config.js"></script>' % (slug, name.replace('"','')), 1)
    t = t.replace('<head>', f'<head>\n<base href="../">\n<link rel="canonical" href="https://statewatchvictoria.com/{slug}/">', 1)
    if slug in ('public-transport', 'incidents'):
        pid, h2, sub = ('ptv', 'Travel status', 'Live departures and current disruptions across Melbourne\'s train, tram and bus network.') if slug == 'public-transport' else ('inc', 'Live incidents', 'Current emergency incidents across Victoria, as published by VicEmergency and the emergency services.')
        t = t.replace('<main class="inner">', '<main class="inner">\n  <section class="nr-sec" id="%s" aria-labelledby="%s-h" hidden>\n    <div class="pv-head"><h2 id="%s-h">%s</h2><p>%s</p></div>\n    <div id="%s-root"></div>\n  </section>\n' % (pid, pid, pid, h2, sub, pid), 1)
        t = t.replace('<link rel="stylesheet" href="assets/pulse.css">', '<link rel="stylesheet" href="assets/pulse.css">\n<link rel="stylesheet" href="assets/ptv.css">', 1)
        t = t.replace('<script src="assets/newsroom.js"></script>', '<script src="assets/newsroom.js"></script>\n<script src="assets/ptv.js" defer></script>', 1)
    return t
import shutil
for s,n,l in SECTIONS:
    d = ROOT / s; d.mkdir(exist_ok=True); (d / 'index.html').write_text(make(s,n,l))
    old = ROOT / f'{s}.html'
    if old.exists(): old.unlink()
if (ROOT/'latest.html').exists(): (ROOT/'latest.html').unlink()
print('ok', len(SECTIONS), 'section pages')
