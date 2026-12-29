#!/usr/bin/env python3
"""Builds every StateWatch Victoria brand asset into assets/brand/ and the site icons. Run from the repo root: python3 scripts/make_brand.py"""
import sys, pathlib, io
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from brandlib import *
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; B = ROOT / 'assets' / 'brand'; B.mkdir(exist_ok=True, parents=True); A = ROOT / 'assets'
CSS = f"""*{{box-sizing:border-box;margin:0}}body{{font-family:Poppins,sans-serif;color:#fff;-webkit-font-smoothing:antialiased}}
.bg{{position:absolute;inset:0;background:{NAVY}}}"""
def svg(inner, w, h, extra=''): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" {extra}>{inner}</svg>'
def lk(dark, width):
    i, w, h = lockup(dark, 100); return svg(i, w, h, f'style="width:{width}px;height:auto;display:block" role="img" aria-label="StateWatch Victoria"')
def vic(w, op=.12, sw=3, dot=True, col=ORANGE):
    d, h, (mx, my) = victoria(w); pad = 14
    dots = f'<circle cx="{mx}" cy="{my}" r="{w*.045}" fill="none" stroke="{col}" stroke-opacity=".5" stroke-width="{sw}"/><circle cx="{mx}" cy="{my}" r="{w*.016}" fill="{col}"/>' if dot else ''
    return svg(f'<path d="{d}" fill="{col}" fill-opacity="{op}" stroke="{col}" stroke-width="{sw}" stroke-linejoin="round"/>{dots}', w, h, f'style="width:{w}px;height:{h:.0f}px;overflow:visible"')
def rings(size, col=BLUE):
    c = size / 2; return svg(''.join(f'<circle cx="{c}" cy="{c}" r="{c*f}" fill="none" stroke="{col}" stroke-opacity="{o}" stroke-width="3"/>' for f, o in [(.96, .5), (.74, .35), (.52, .25), (.3, .18)]) + f'<circle cx="{c}" cy="{c}" r="{c*.06}" fill="{col}"/>', size, size, f'style="width:{size}px;height:{size}px"')
chips = lambda fs: f'<div style="display:flex;gap:{fs*.5}px"><span style="font:700 {fs}px Poppins;padding:{fs*.45}px {fs*.9}px;border-radius:999px;background:{ORANGE};color:#fff">Live map</span><span style="font:700 {fs}px Poppins;padding:{fs*.45}px {fs*.9}px;border-radius:999px;background:#e5202e;color:#fff">Fire danger</span></div>'
ASSETS = {}
def asset(name, w, h, body, scale=1): ASSETS[name] = (w, h, body, scale)

# ---- profile images (circle-safe: mark inside the central 68%)
def profile(sz): return f'<div class="bg"></div><div style="position:absolute;inset:0;display:grid;place-items:center">{svg(mark(60,60,56),120,120,f"style=\"width:{sz*.66}px;height:{sz*.66}px\"")}</div>'
for n, s in [('facebook-profile', 720), ('x-profile', 800), ('instagram-profile', 1080)]: asset(n, s, s, profile(s))
# ---- app icons
icon = lambda s, pad: f'<div class="bg"></div><div style="position:absolute;inset:0;display:grid;place-items:center">{svg(mark(60,60,56),120,120,f"style=\"width:{s*pad}px;height:{s*pad}px\"")}</div>'
asset('icon-512', 512, 512, icon(512, .74)); asset('icon-maskable-512', 512, 512, icon(512, .56)); asset('apple-touch-icon', 180, 180, icon(180, .74))
asset('icon-192', 192, 192, icon(192, .74))
asset('favicon-src', 512, 512, f'<div style="position:absolute;inset:0;display:grid;place-items:center">{svg(mark(60,60,60,False),120,120,"style=\"width:512px;height:512px\"")}</div>')
# ---- covers
def cover(w, h, safe_x, logo_w, ly, vic_w, chip_fs, tag_fs):
    return (f'<div class="bg"></div><div style="position:absolute;right:{w*.05}px;top:{h*.5-vic_w*.35}px;opacity:1">{vic(vic_w)}</div>'
            f'<div style="position:absolute;left:{safe_x}px;top:{ly}px">{lk(True, logo_w)}<div style="margin-top:{logo_w*.075}px;font:500 {tag_fs}px Poppins;letter-spacing:.02em;color:{CLOUD}">Independent. Informed. Accountable.</div><div style="margin-top:{logo_w*.06}px">{chips(chip_fs)}</div></div>'
            f'<div style="position:absolute;left:0;right:0;bottom:0;height:{h*.016}px;background:{ORANGE}"></div>')
asset('facebook-cover-1640x624', 1640, 624, cover(1640, 624, 220, 700, 150, 560, 22, 28))
asset('x-header-3000x1000', 3000, 1000, cover(3000, 1000, 560, 1100, 230, 900, 34, 44))
# ---- Open Graph / link preview (2400x1260 as before)
asset('og-image', 2400, 1260, f'<div class="bg"></div><div style="position:absolute;right:110px;top:300px">{vic(900, .1, 4)}</div><div style="position:absolute;left:130px;top:330px">{lk(True,900)}<div style="margin-top:90px;font:700 72px/1.12 Poppins;max-width:1050px">Bushfire watch for Victoria. Live. Verified. Local.</div><div style="margin-top:46px;font:500 38px Poppins;color:{SLATE}">Independent. Informed. Accountable.</div></div><div style="position:absolute;left:0;right:0;bottom:0;height:22px;background:{ORANGE}"></div>')
# ---- Instagram templates
def post(h, sec, col, deco):
    return (f'<div class="bg"></div><div style="position:absolute;right:50px;top:{h*.07}px;opacity:.55">{deco}</div>'
            f'<div style="position:absolute;left:84px;right:84px;top:90px"><span style="display:inline-block;font:700 34px Poppins;padding:14px 32px;border-radius:999px;background:{col}">{sec}</span></div>'
            f'<div style="position:absolute;left:84px;right:84px;top:{h*.43}px;font:700 92px/1.08 Poppins;letter-spacing:-.01em">Your headline goes here in two or three lines</div>'
            f'<div style="position:absolute;left:84px;right:84px;top:{h*.43+420}px;font:400 38px/1.4 Poppins;color:{SLATE}">One sentence that says what happened and why it matters.</div>'
            f'<div style="position:absolute;left:84px;right:84px;bottom:84px;display:flex;justify-content:space-between;align-items:flex-end;border-top:3px solid {col};padding-top:36px">{lk(True,420)}<span style="font:500 30px Poppins;color:{SLATE}">statewatchvictoria.com</span></div>')
asset('instagram-post-update-1080x1350', 1080, 1350, post(1350, 'Bushfire update', ORANGE, vic(640, .1, 4)))
asset('instagram-post-danger-1080x1350', 1080, 1350, post(1350, 'Fire danger', '#e5202e', vic(640, .1, 4, True, '#e5202e')))
asset('instagram-story-1080x1920', 1080, 1920, post(1920, 'Bushfire update', ORANGE, vic(640, .1, 4)).replace('top:1920', 'top:1920'))
# ---- team avatars (320px): same mark on three tile colours
for n, bgc in [('avatar-founder', NAVY), ('avatar-media', '#173a7a'), ('avatar-support', '#27324a')]:
    asset(n, 320, 320, f'<div style="position:absolute;inset:0;background:{bgc}"></div><div style="position:absolute;inset:0;display:grid;place-items:center">{svg(mark(60,60,56),120,120,"style=\"width:210px;height:210px\"")}</div>')
# ---- brand guide
sw = lambda n, hx, tx='#fff': f'<div style="background:{hx};color:{tx};padding:26px;height:170px;display:flex;flex-direction:column;justify-content:flex-end;border-radius:10px"><b style="font:700 26px Poppins">{n}</b><span style="font:500 20px Poppins;opacity:.85">{hx}</span></div>'
asset('brand-guide', 1920, 1400, f'<div class="bg" style="background:{CLOUD}"></div><div style="position:absolute;left:100px;top:90px;right:100px;color:{INK}"><div style="display:flex;justify-content:space-between;align-items:flex-start">{lk(False,640)}<div style="font:500 28px/1.4 Poppins;text-align:right;color:#4a5f86">Brand guide<br>State and federal politics</div></div>'
 f'<div style="margin-top:80px;font:700 30px Poppins">Colour</div><div style="margin-top:22px;display:grid;grid-template-columns:repeat(6,1fr);gap:18px">{sw("Navy",NAVY)}{sw("Ink",INK)}{sw("Orange",ORANGE)}{sw("Deep orange",DEEP)}{sw("Blue",BLUE)}{sw("Slate",SLATE,NAVY)}</div>'
 f'<div style="margin-top:14px;font:400 22px/1.5 Poppins;color:#4a5f86">Orange is the brand and the Watch and Act level. Red is only for Emergency Warnings. Use Deep orange for orange text on light backgrounds.</div>'
 f'<div style="margin-top:56px;display:grid;grid-template-columns:1.1fr 1fr;gap:60px"><div><div style="font:700 30px Poppins">Type</div><div style="margin-top:20px;font:700 64px/1.05 Poppins">Poppins Bold</div><div style="margin-top:10px;font:500 26px/1.5 Poppins;color:#4a5f86">Headlines and the wordmark. Poppins Medium for labels and the tagline. Source Serif 4 for long reading.</div></div>'
 f'<div><div style="font:700 30px Poppins">Logo use</div><div style="margin-top:20px;display:flex;gap:18px"><div style="background:{NAVY};padding:28px;border-radius:10px;flex:1">{lk(True,300)}</div><div style="background:#fff;padding:28px;border-radius:10px;flex:1;border:2px solid #d9deea">{lk(False,300)}</div></div><div style="margin-top:14px;font:400 22px/1.5 Poppins;color:#4a5f86">Keep clear space equal to the height of the W on every side. Do not stretch, recolour or add effects. Smallest size: 120 px wide.</div></div></div>'
 f'<div style="margin-top:56px;display:flex;gap:24px;align-items:center"><div style="background:{NAVY};border-radius:50%;width:140px;height:140px;display:grid;place-items:center">{svg(mark(60,60,56),120,120,"style=\"width:96px;height:96px\"")}</div><div style="font:500 24px/1.5 Poppins;color:#4a5f86">Profile image on Facebook, X and Instagram: the mark centred on Navy, inside the circle crop.<br>Voice: plain, factual, no hype. Independent. Informed. Accountable.</div></div></div>')

def render(only=None):
    with sync_playwright() as p:
        br = p.chromium.launch()
        for name, (w, h, body, sc) in ASSETS.items():
            if only and name not in only: continue
            pg = br.new_page(viewport={'width': w, 'height': h}, device_scale_factor=sc)
            pg.set_content(f'<!doctype html><meta charset=utf-8><style>{CSS}</style><body style="position:relative;width:{w}px;height:{h}px;overflow:hidden">{body}</body>')
            pg.wait_for_timeout(150); pg.screenshot(path=str(B / f'{name}.png')); pg.close()
        br.close()
render()
# ---- SVG logos
for n, dark in [('logo-on-dark', True), ('logo-on-light', False)]:
    i, w, h = lockup(dark, 100); (B / f'{n}.svg').write_text(svg(i, round(w), round(h), 'role="img" aria-label="StateWatch Victoria"'))
    pg_w = 1780; 
(B / 'mark.svg').write_text(svg(mark(60, 60, 56), 120, 120, 'role="img" aria-label="StateWatch Victoria mark"'))
# ---- site icons (overwrite the old ones) + horizontal PNG logos used by the pages
def resize(src, dst, s, fmt='PNG'): Image.open(B / f'{src}.png').convert('RGBA').resize((s, s), Image.LANCZOS).save(dst, fmt)
resize('icon-512', A / 'icon-512.png', 512); resize('icon-192', A / 'icon-192.png', 192); resize('apple-touch-icon', A / 'apple-touch-icon.png', 180); resize('icon-maskable-512', A / 'icon-maskable-512.png', 512)
fav = Image.open(B / 'favicon-src.png').convert('RGBA'); fav.resize((32, 32), Image.LANCZOS).save(A / 'favicon-32.png')
fav.save(ROOT / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
(B / 'favicon-src.png').unlink()
for n in ('avatar-founder', 'avatar-media', 'avatar-support'):
    (B / f'{n}.png').replace(A / f'{n}.png')
Image.open(B / 'og-image.png').save(A / 'og-image.png')
for n, dark in [('logo', True), ('logo-dark', False)]:
    i, w, h = lockup(dark, 100)
    s = svg(i, round(w), round(h)); 
    with sync_playwright() as p:
        br = p.chromium.launch(); pg = br.new_page(viewport={'width': 1780, 'height': round(1780 * h / w)}, device_scale_factor=1)
        pg.set_content(f'<body style="margin:0;background:transparent">{svg(i, round(w), round(h), "style=\"width:1780px;height:auto;display:block\"")}</body>'); pg.screenshot(path=str(A / f'{n}.png'), omit_background=True); br.close()
print('brand done')
