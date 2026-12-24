#!/usr/bin/env python3
"""Regenerates the shared menu/dock/footer on every page and builds the section pages (state/, federal/) plus redirects for retired addresses.
Run from the repo root:  python3 scripts/build_pages.py   (then commit the result)"""
import re, html, pathlib, shutil
ROOT = pathlib.Path(__file__).resolve().parent.parent
E = html.escape
PAGES = ['shelves','index','newsroom','story','live','cyber','about','contact','team']
# menu: (href, label, data-k, tag)
MENU = [('state/','State Politics','state',''),('federal/','Federal Politics','federal',''),('live.html','Live Coverage','live',''),('newsroom.html','Just In','newsroom',''),('team.html','Our Team','team','')]
menu = '<ol class="pm-s">' + ''.join(f'<li style="--i:{i}"><a data-k="{k}" href="{h}"><em>{i+1:02d}</em><span>{E(l)}</span>' + (f'<small class="pm-t">{E(t)}</small>' if t else '') + '</a></li>' for i,(h,l,k,t) in enumerate(MENU)) + '</ol>'
more = '<div class="pm-r"><p class="pm-l">More</p><a href="about.html">About and standards</a><a href="team.html">Our team</a><a href="about.html#corrections">Corrections</a><a href="contact.html?to=media">Send a tip</a><a href="contact.html">Contact</a></div>'
dock = '<nav class="dk-links" id="swtabs" aria-label="Main"><a data-k="home" href="./">Home</a><a data-k="state" href="state/">State</a><a data-k="federal" href="federal/">Federal</a><a data-k="live" href="live.html">Live</a><a data-k="about" href="about.html">About</a></nav>'
foot = ('<div class="fcols">'
 '<div><h4>Politics</h4><a href="state/">State Politics</a><a href="federal/">Federal Politics</a><a href="live.html">Live Coverage</a><a href="newsroom.html">Just In</a></div>'
 '<div><h4>StateWatch</h4><a href="about.html">About and standards</a><a href="team.html">Our team</a><a href="about.html#corrections">Corrections</a></div>'
 '<div><h4>Get in touch</h4><a href="contact.html?to=media">Send a tip</a><a href="contact.html">Contact</a></div>'
 '<div class="fbrand"><img src="assets/logo.png" alt="StateWatch Victoria" width="200" height="36"><p>Independent. Informed. Accountable.</p><p>Victorian and federal politics</p></div></div>')
FINE = '<p class="fine">StateWatch Victoria is an independent Victorian news and politics service. In an emergency call 000. For official emergency warnings use <a href="https://www.emergency.vic.gov.au/respond/" target="_blank" rel="noopener">VicEmergency</a>.</p>'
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
    f = ROOT / f'{p}.html'; f.write_text(meta(fix(f.read_text()), p))

base = fix((ROOT / 'newsroom.html').read_text()).replace('<link rel="canonical" href="https://www.statewatchvictoria.com/newsroom.html">', '')
SECTIONS = {'state': ('State Politics', 'Victorian state politics: the government, the Opposition, Parliament and the issues that affect Victorians.'),
            'federal': ('Federal Politics', 'Federal politics and how decisions in Canberra affect Victoria.')}
for slug, (name, desc) in SECTIONS.items():
    t = base
    t = re.sub(r'<title>[^<]*</title>', f'<title>{E(name)} | StateWatch Victoria</title>', t, count=1)
    t = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{E(desc)}">', t, count=1)
    t = t.replace('<head>', f'<head>\n<base href="../">\n<link rel="canonical" href="https://www.statewatchvictoria.com/{slug}/">', 1)
    t = t.replace('<script src="assets/config.js"></script>', '<script>window.SW_PAGE={name:"%s",slug:"%s"};</script>\n<script src="assets/config.js"></script>' % (name, slug), 1)
    out = ROOT / slug; out.mkdir(exist_ok=True); (out / 'index.html').write_text(t)

# Retired bushfire-season addresses now send readers to the live page, so old links and posts keep working.
STUB = '<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=../live.html"><link rel="canonical" href="https://www.statewatchvictoria.com/live.html"><title>Moved | StateWatch Victoria</title></head><body><p>This page has moved. <a href="../live.html">Go to Live Coverage</a>.</p><script>location.replace("../live.html")</script></body></html>'
for old in ['fires','fire-danger','warning-levels','prepare','public-transport']:
    d = ROOT / old
    if d.is_dir(): shutil.rmtree(d)
    d.mkdir(); (d / 'index.html').write_text(STUB)
print('ok', len(SECTIONS), 'sections')
