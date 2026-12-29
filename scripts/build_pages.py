#!/usr/bin/env python3
"""Regenerates the shared menu/dock/footer on every page and builds the section pages (state/, federal/) plus redirects for retired addresses.
Run from the repo root:  python3 scripts/build_pages.py   (then commit the result)"""
import re, html, pathlib, shutil
ROOT = pathlib.Path(__file__).resolve().parent.parent
E = html.escape
PAGES = ['index','map','newsroom','story','live','about','contact','team','fire-danger/index','warning-levels/index','prepare/index']
MENU = [('map.html','Live Map','map',''),('fire-danger/','Fire Danger','danger',''),('warning-levels/','Warning Levels','levels',''),('prepare/','Prepare','prepare',''),('live.html','Live Coverage','live',''),('newsroom.html','News','news','')]
menu = '<ol class="pm-s">' + ''.join(f'<li style="--i:{i}"><a data-k="{k}" href="{h}"><em>{i+1:02d}</em><span>{E(l)}</span>' + (f'<small class="pm-t">{E(t)}</small>' if t else '') + '</a></li>' for i,(h,l,k,t) in enumerate(MENU)) + '</ol>'
more = '<div class="pm-r"><p class="pm-l">More</p><a href="about.html">About and standards</a><a href="team.html">Our team</a><a href="about.html#corrections">Corrections</a><a href="contact.html?to=media">Send a tip</a><a href="contact.html">Contact</a></div>'
dock = '<nav class="dk-links" id="swtabs" aria-label="Main"><a data-k="home" href="./">Home</a><a data-k="map" href="map.html">Map</a><a data-k="danger" href="fire-danger/">Fire danger</a><a data-k="prepare" href="prepare/">Prepare</a><a data-k="live" href="live.html">Live</a></nav>'
foot = ('<div class="fcols">'
 '<div><h4>Fire watch</h4><a href="map.html">Live map</a><a href="fire-danger/">Fire danger</a><a href="warning-levels/">Warning levels</a><a href="prepare/">Prepare</a></div>'
 '<div><h4>Coverage</h4><a href="live.html">Live coverage</a><a href="newsroom.html">News</a><a href="contact.html?to=media">Send a tip</a></div>'
 '<div><h4>StateWatch</h4><a href="about.html">About and standards</a><a href="team.html">Our team</a><a href="about.html#corrections">Corrections</a><a href="contact.html">Contact</a></div>'
 '<div class="fbrand"><img src="assets/logo.png" alt="StateWatch Victoria" width="200" height="36"><p>Independent. Informed. Accountable.</p><p>Bushfire watch for Victoria</p></div></div>')
FINE = '<p class="fine">StateWatch Victoria is an independent news service and is not an emergency warning service. In danger call 000. For official warnings use <a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener">VicEmergency</a>.</p>'
def fix(t):
    t = re.sub(r'<ol class="pm-s">.*?</ol>', lambda m: menu, t, flags=re.S)
    t = re.sub(r'<div class="pm-r">.*?</div>', lambda m: more, t, count=1, flags=re.S)
    t = re.sub(r'<nav class="dk-links".*?</nav>', lambda m: dock, t, count=1, flags=re.S)
    t = re.sub(r'<div class="fcols">.*?</div>\s*</div>\s*<p class="fine">.*?</p>', lambda m: foot + '\n    ' + FINE, t, count=1, flags=re.S)
    t = re.sub(r'(<a class="dk-brand"[^>]*>)<img src="assets/[^"]*"', r'\1<img src="assets/brand/mark.svg"', t)
    if 'assets/brand.css' not in t: t = t.replace('<script src="assets/modern.js"></script>', '<link rel="stylesheet" href="assets/brand.css">\n<script src="assets/modern.js"></script>', 1)
    t = t.replace('<a class="dk-brand" href="index.html"','<a class="dk-brand" href="./"').replace('<a class="dk-brand" href="/"','<a class="dk-brand" href="./"')
    return t
def meta(t, name):
    # Every public page gets the web app manifest and a canonical address.
    if 'rel="manifest"' not in t: t = t.replace('<link rel="icon"', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon"', 1)
    if 'rel="canonical"' not in t:
        path = '' if name == 'index' else name + '.html'
        t = t.replace('</title>', '</title>\n<link rel="canonical" href="https://www.statewatchvictoria.com/' + path + '">', 1)
    return t
for p in PAGES:
    f = ROOT / f'{p}.html'
    if not f.exists(): continue
    t = fix(f.read_text())
    name = p[:-6] if p.endswith('/index') else p
    if '/' in p:
        t = t.replace('<link rel="canonical" href="https://www.statewatchvictoria.com/' + p.split('/')[0] + '/index.html">', '')
        if 'rel="canonical"' not in t: t = t.replace('</title>', '</title>\n<link rel="canonical" href="https://www.statewatchvictoria.com/' + p.split('/')[0] + '/">', 1)
        if 'rel="manifest"' not in t: t = t.replace('<link rel="icon"', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon"', 1)
    else: t = meta(t, name)
    f.write_text(t)

def stub(to, label):
    return ('<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=../%s"><link rel="canonical" href="https://www.statewatchvictoria.com/%s"><title>Moved | StateWatch Victoria</title></head><body><p>This page has moved. <a href="../%s">Go to %s</a>.</p><script>location.replace("../%s")</script></body></html>' % (to,to,to,label,to))
for old,(to,label) in {'state':('newsroom.html','News'),'federal':('newsroom.html','News'),'fires':('map.html','the live map'),'public-transport':('live.html','Live Coverage')}.items():
    d = ROOT / old
    if d.is_dir(): shutil.rmtree(d)
    d.mkdir(); (d / 'index.html').write_text(stub(to,label))
print('ok')
