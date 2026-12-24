"""Shared pieces for the StateWatch Victoria brand kit: colours, the mark, the wordmark (as outlines) and the Victoria outline."""
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
F = '/usr/share/fonts/truetype/google-fonts/'
NAVY, INK, ORANGE, DEEP, SLATE, CLOUD, BLUE = '#0a1426', '#0d1b3a', '#ff6a1f', '#c94f0f', '#8fa3c4', '#eef1f7', '#3d8bff'

def text_path(text, font='Poppins-Bold.ttf', size=100, x=0, y=0, track=0):
    """Returns (svg path d, advance width) for text drawn as outlines, so logos never depend on installed fonts."""
    f = TTFont(F + font); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm; k = size / upm
    d, cx = [], x
    for ch in text:
        g = cmap[ord(ch)]; pen = SVGPathPen(gs)
        gs[g].draw(TransformPen(pen, (k, 0, 0, -k, cx, y))); d.append(pen.getCommands())
        cx += gs[g].width * k + track
    return ' '.join(d), cx - x - track

def mark(cx=60, cy=60, r=56, ring=True):
    """Orange disc, white Melbourne skyline with a navy spire. Drawn on a 120 grid and scaled to r."""
    s = r / 56
    bars = [(24, 70, 11, 26), (37, 58, 11, 38), (50, 42, 14, 54), (66, 62, 10, 34), (78, 52, 11, 44), (91, 68, 8, 28)]
    g = f'<g transform="translate({cx - 60 * s},{cy - 60 * s}) scale({s})">'
    g += f'<circle cx="60" cy="60" r="56" fill="{ORANGE}"/>'
    if ring: g += '<circle cx="60" cy="60" r="50.5" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="1.6"/>'
    for x, top, w, h in bars: g += f'<rect x="{x}" y="{top + 0}" width="{w}" height="{h}" rx="1.6" fill="#fff"/>'
    g += f'<path d="M56.2 42 L57 18 L57.8 42 Z" fill="{NAVY}"/><rect x="50" y="40" width="14" height="4" rx="1.2" fill="{NAVY}"/>'
    g += '<rect x="17" y="94" width="86" height="4" rx="2" fill="#fff"/></g>'
    return g

def lockup(on_dark=True, size=100):
    """Horizontal logo as outlines. Returns (svg inner, width, height). size = cap height unit for 'StateWatch'."""
    ink = '#ffffff' if on_dark else INK; org = ORANGE if on_dark else DEEP; sub = SLATE if on_dark else '#4a5f86'
    s_d, w1 = text_path('State', 'Poppins-Bold.ttf', size, 0, 0); w_d, w2 = text_path('Watch', 'Poppins-Bold.ttf', size, w1 + size * .01, 0)
    tw = w1 + size * .01 + w2
    v_d, vw = text_path('VICTORIA', 'Poppins-Medium.ttf', size * .27, 0, 0, track=0)
    track = (tw - vw) / 7; v_d, vw = text_path('VICTORIA', 'Poppins-Medium.ttf', size * .27, 0, 0, track=track)
    m = size * 1.42; gap = size * .32; tx = m + gap; base = size * .78
    inner = mark(m / 2, m / 2, m / 2) + f'<g transform="translate({tx},{base})"><path d="{s_d}" fill="{ink}"/><path d="{w_d}" fill="{org}"/></g>'
    inner += f'<g transform="translate({tx + 1},{base + size * .43})"><path d="{v_d}" fill="{sub}"/></g>'
    return inner, tx + tw, m

def victoria(w=640):
    """Simplified outline of Victoria (public geography), scaled to width w. Returns (path d, height, (mx,my) Melbourne)."""
    pts = [(141.0,-34.0),(141.0,-38.06),(141.35,-38.2),(141.6,-38.37),(142.0,-38.4),(142.48,-38.4),(142.9,-38.62),(143.5,-38.86),(143.67,-38.76),(143.98,-38.54),(144.33,-38.33),(144.62,-38.29),(144.5,-38.15),(144.4,-38.1),(144.66,-37.92),(144.9,-37.87),(144.98,-37.87),(145.0,-38.0),(145.12,-38.15),(145.05,-38.3),(144.74,-38.35),(145.2,-38.35),(145.3,-38.5),(145.6,-38.5),(145.9,-38.7),(146.35,-39.1),(146.4,-38.9),(146.8,-38.7),(147.2,-38.5),(147.6,-38.25),(148.0,-37.88),(148.6,-37.8),(149.2,-37.75),(149.75,-37.55),(149.98,-37.5),(149.4,-37.2),(148.9,-36.8),(148.4,-36.5),(148.16,-36.1),(147.6,-36.0),(147.0,-36.1),(146.4,-36.0),(146.0,-36.05),(145.4,-35.95),(145.0,-35.75),(144.5,-35.85),(144.0,-35.75),(143.5,-35.5),(143.0,-35.3),(142.5,-34.9),(142.0,-34.5),(141.5,-34.2),(141.0,-34.0)]
    lon0, lon1, lat0, lat1 = 140.9, 150.1, -34.0, -39.2
    kx = w / (lon1 - lon0); ky = kx * 1.25
    P = lambda lo, la: ((lo - lon0) * kx, (lat0 - la) * ky)
    d = 'M' + ' L'.join(f'{P(a, b)[0]:.1f} {P(a, b)[1]:.1f}' for a, b in pts) + ' Z'
    return d, (lat0 - lat1) * ky, P(144.96, -37.81)
