#!/usr/bin/env python3
"""StateWatch Victoria feed collector.

Runs on GitHub Actions (see .github/workflows/update-feeds.yml). It downloads the
public CFA / VicEmergency feeds and the Department of Transport and Planning road
disruption APIs, trims them to what the website needs and writes two small files:

    <out>/fire.json    Fire Watch data
    <out>/roads.json   Road Disruptions data

The transport API key is read from the TRANSPORT_API_KEY environment variable
(a GitHub secret). It is never written to any output file.

Usage: fetch_feeds.py OUT_DIR [PREV_DIR]
PREV_DIR (optional) holds the previous fire.json / roads.json; any section that
fails to download this run is carried over from there so the site never blanks.
"""
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

UA = "StateWatchVictoria/1.0 (+https://statewatchvictoria.com)"

STATE_FEED = "https://www.cfa.vic.gov.au/cfa/rssfeed/tfbfdrforecast_rss.xml"
DISTRICT_FEEDS = {
    "Mallee": "https://www.cfa.vic.gov.au/cfa/rssfeed/mallee-firedistrict_rss.xml",
    "Wimmera": "https://www.cfa.vic.gov.au/cfa/rssfeed/wimmera-firedistrict_rss.xml",
    "South West": "https://www.cfa.vic.gov.au/cfa/rssfeed/southwest-firedistrict_rss.xml",
    "Northern Country": "https://www.cfa.vic.gov.au/cfa/rssfeed/northerncountry-firedistrict_rss.xml",
    "North Central": "https://www.cfa.vic.gov.au/cfa/rssfeed/northcentral-firedistrict_rss.xml",
    "Central": "https://www.cfa.vic.gov.au/cfa/rssfeed/central-firedistrict_rss.xml",
    "North East": "https://www.cfa.vic.gov.au/cfa/rssfeed/northeast-firedistrict_rss.xml",
    "East Gippsland": "https://www.cfa.vic.gov.au/cfa/rssfeed/eastgippsland-firedistrict_rss.xml",
    "West and South Gippsland": "https://www.cfa.vic.gov.au/cfa/rssfeed/westandsouthgippsland-firedistrict_rss.xml",
}
INCIDENT_JSON = "https://data.emergency.vic.gov.au/Show?pageId=getIncidentJSON"
INCIDENT_RSS = "https://data.emergency.vic.gov.au/Show?pageId=getIncidentRSS"
NEWS_RSS = ("https://news.cfa.vic.gov.au/CFA/CFARSS.aspx?FolderId=302,304"
            "&showentries=20&ArticleSort=2&showthumbnail=true")
UNPLANNED_URL = "https://api.opendata.transport.vic.gov.au/api/opendata/roads/disruptions/unplanned/v3"
PLANNED_URL = "https://api.opendata.transport.vic.gov.au/opendata/roads/disruptions/planned/v1/"

DISTRICTS = list(DISTRICT_FEEDS.keys())
NOW = datetime.now(timezone.utc)


# --------------------------------------------------------------------------- http
def http_get(url, headers=None, retries=3, timeout=40):
    h = {"User-Agent": UA, "Accept": "*/*"}
    h.update(headers or {})
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers=h)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read(), dict(r.headers)
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(2 + 3 * i)
    raise RuntimeError(f"{type(last).__name__}: {last}")


def iso(dt):
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


# ------------------------------------------------------------------------ text utils
def clean_text(s):
    s = html.unescape(s or "")
    s = re.sub(r"<!\[CDATA\[(.*?)\]\]>", r"\1", s, flags=re.S)
    s = html.unescape(s)
    s = re.sub(r"<\s*br\s*/?\s*>|</\s*(p|div|li|tr|h[1-6]|ul|ol|table)\s*>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    s = s.replace("\xa0", " ")
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in s.split("\n")]
    return [ln for ln in lines if ln]


def one_line(s, limit=260):
    t = " ".join(clean_text(s))
    return t if len(t) <= limit else t[: limit - 1].rstrip() + "…"


def rss_items(raw):
    s = raw.decode("utf-8-sig", errors="replace")
    return re.findall(r"<item\b[^>]*>(.*?)</item>", s, flags=re.S | re.I)


def rss_field(item, tag):
    m = re.search(rf"<{tag}\b[^>]*>(.*?)</{tag}>", item, flags=re.S | re.I)
    if not m:
        return ""
    v = m.group(1).strip()
    v = re.sub(r"^<!\[CDATA\[(.*?)\]\]>$", r"\1", v, flags=re.S)
    return v


# --------------------------------------------------------------- fire danger / bans
def parse_forecast_item(item):
    title = one_line(rss_field(item, "title"), 80)
    lines = clean_text(rss_field(item, "description"))
    day = {"title": title, "lead": "", "tfb": {}, "rating": {}, "issued": "", "lines": lines}
    mode = "tfb"
    for ln in lines:
        if re.match(r"^fire danger ratings?\b", ln, re.I) and not any(ln.upper().startswith(d.upper() + ":") for d in DISTRICTS):
            mode = "rating"
            continue
        matched = False
        for d in DISTRICTS:
            if ln.upper().startswith(d.upper() + ":"):
                val = ln[len(d) + 1:].strip()
                day["tfb" if mode == "tfb" else "rating"][d] = val
                matched = True
                break
        if matched:
            continue
        if re.search(r"bureau of meteorology|issued", ln, re.I):
            day["issued"] = ln
        elif not day["lead"] and mode == "tfb":
            day["lead"] = ln
    return day


def parse_forecast(raw):
    items = rss_items(raw)
    if not items:
        raise ValueError("no items in forecast feed")
    s = raw.decode("utf-8-sig", errors="replace")
    updated = rss_field(s.split("<item", 1)[0], "pubDate")
    return {"updated": updated, "days": [parse_forecast_item(i) for i in items]}


def parse_district(raw):
    return {"days": [{"title": one_line(rss_field(i, "title"), 80),
                      "lines": clean_text(rss_field(i, "description"))[:24]} for i in rss_items(raw)]}


# ----------------------------------------------------------------------- incidents
def parse_dt_ms(v):
    try:
        return iso(datetime.fromtimestamp(int(v) / 1000, timezone.utc))
    except Exception:  # noqa: BLE001
        return None


def classify(r):
    blob = " ".join(str(r.get(k, "")) for k in ("feedType", "type", "category1", "category2", "incidentType")).lower()
    if "burn" in blob:
        return "burn"
    if str(r.get("feedType", "")).lower() == "incident" or str(r.get("type", "")).lower() == "incident":
        return "incident"
    return "other"


def parse_incidents_json(raw):
    obj = json.loads(raw.decode("utf-8-sig"))
    rows = obj.get("results") if isinstance(obj, dict) else obj
    if rows is None and isinstance(obj, dict):
        rows = obj.get("features") or []
    out = []
    for r in rows:
        if not isinstance(r, dict):
            continue
        out.append({
            "id": str(r.get("incidentNo", r.get("id", ""))),
            "kind": classify(r),
            "category1": r.get("category1") or "",
            "category2": r.get("category2") or "",
            "type": r.get("incidentType") or "",
            "name": r.get("name") or "",
            "location": r.get("incidentLocation") or "",
            "status": r.get("incidentStatus") or r.get("originStatus") or "",
            "size": r.get("incidentSizeFmt") or r.get("incidentSize") or "",
            "resources": r.get("resourceCount"),
            "agency": r.get("agency") or r.get("territory") or "",
            "district": r.get("fireDistrict") or "",
            "municipality": r.get("municipality") or "",
            "lat": r.get("latitude"),
            "lon": r.get("longitude"),
            "updated": parse_dt_ms(r.get("lastUpdatedDt")),
        })
    out.sort(key=lambda x: x["updated"] or "", reverse=True)
    return out


def parse_incidents_rss(raw):
    out = []
    for it in rss_items(raw):
        lines = clean_text(rss_field(it, "description"))
        kv = {}
        for ln in lines:
            if ":" in ln:
                k, v = ln.split(":", 1)
                kv[k.strip().lower()] = v.strip()
        pub = rss_field(it, "dc:date")
        title = one_line(rss_field(it, "title"), 100)
        loc = title.split(",")[0].strip()
        t = kv.get("type", "")
        out.append({
            "id": kv.get("incident no", ""), "kind": "burn" if "burn" in t.lower() else "incident",
            "category1": "", "category2": "", "type": t, "name": kv.get("incident name", ""),
            "location": kv.get("location", loc), "status": kv.get("status", ""), "size": kv.get("size", "").title(),
            "resources": int(kv["vehicles"]) if kv.get("vehicles", "").isdigit() else None,
            "agency": kv.get("agency", ""), "district": kv.get("fire district", ""), "municipality": "",
            "lat": float(kv["latitude"]) if re.match(r"^-?\d", kv.get("latitude", "")) else None,
            "lon": float(kv["longitude"]) if re.match(r"^-?\d", kv.get("longitude", "")) else None,
            "updated": pub.replace("Z", "") + "Z" if pub else None,
        })
    return out


def parse_news(raw):
    out = []
    for it in rss_items(raw):
        title = one_line(rss_field(it, "title"), 160)
        link = html.unescape(rss_field(it, "link")).strip()
        desc = rss_field(it, "description")
        img = ""
        m = (re.search(r"<enclosure[^>]+url=[\"']([^\"']+)", it, re.I)
             or re.search(r"<media:(?:thumbnail|content)[^>]+url=[\"']([^\"']+)", it, re.I)
             or re.search(r"<img[^>]+src=[\"']([^\"']+)", html.unescape(desc), re.I))
        if m:
            img = html.unescape(m.group(1))
        pub = rss_field(it, "pubDate")
        out.append({"title": title, "link": link, "date": pub, "summary": one_line(desc, 220), "image": img})
    return out


# --------------------------------------------------------------------------- roads
def first_coord(geom):
    if not isinstance(geom, dict):
        return None, None

    def dig(c):
        while isinstance(c, list) and c and isinstance(c[0], list):
            c = c[0]
        return c
    c = geom.get("coordinates")
    if c is None and geom.get("geometries"):
        for g in geom["geometries"]:
            c = g.get("coordinates")
            if c is not None:
                break
    c = dig(c)
    if isinstance(c, list) and len(c) >= 2 and all(isinstance(v, (int, float)) for v in c[:2]):
        return c[1], c[0]
    return None, None


def road_item_unplanned(f):
    p = f.get("properties") or {}
    ref = p.get("reference") or {}
    imp = p.get("impact") or {}
    lat, lon = first_coord(f.get("geometry"))
    loc = ref.get("startIntersectionLocality") or ""
    return {
        "id": p.get("eventId") or p.get("id") or "",
        "status": p.get("eventLocationStatus") or p.get("status") or "",
        "road": p.get("closedRoadName") or p.get("declaredRoadName") or ref.get("localRoadName") or "",
        "near": ref.get("startIntersectionRoadName") or "",
        "locality": loc, "lga": ref.get("localGovernmentArea") or "",
        "type": p.get("eventType") or "", "subtype": p.get("eventSubType") or "",
        "impact": imp.get("impactType") or "", "direction": imp.get("direction") or "",
        "lanes": p.get("numberLanesImpacted") or "", "delay": "",
        "start": p.get("created"), "end": p.get("endTime"),
        "description": one_line(p.get("description") or "", 300),
        "updated": p.get("lastUpdated"),
        "link": p.get("weblinkURL") or "", "lat": lat, "lon": lon,
    }


def road_item_planned(f):
    p = f.get("properties") or {}
    imp = p.get("impact") or {}
    dur = p.get("duration") or {}
    lat, lon = first_coord(f.get("geometry"))
    return {
        "id": p.get("id") or "", "status": p.get("status") or "",
        "road": p.get("closedRoadName") or "", "near": p.get("startIntersectionRoadName") or "",
        "locality": p.get("startIntersectionLocality") or "", "lga": p.get("localGovernmentArea") or "",
        "type": p.get("eventType") or "", "subtype": p.get("eventSubtype") or p.get("eventDueTo") or "",
        "impact": imp.get("impactType") or "", "direction": imp.get("direction") or "",
        "lanes": imp.get("numberLanesImpacted") or "", "delay": imp.get("delay") or "",
        "start": dur.get("start"), "end": dur.get("end"),
        "description": one_line(p.get("description") or "", 300),
        "updated": p.get("lastUpdated"), "link": "", "lat": lat, "lon": lon,
    }


def to_dt(v):
    if not v:
        return None
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone(timedelta(hours=11)))
    except Exception:  # noqa: BLE001
        return None


def fetch_unplanned(key):
    hdr = {"KeyId": key, "Ocp-Apim-Subscription-Key": key, "Accept": "application/json"}
    items, page, total = [], 1, None
    while page <= 12:
        raw, _ = http_get(f"{UNPLANNED_URL}?page={page}&limit=100", hdr)
        obj = json.loads(raw.decode("utf-8-sig"))
        feats = ((obj.get("data") or {}).get("features")) or []
        items += [road_item_unplanned(f) for f in feats]
        meta = obj.get("meta") or {}
        total = meta.get("total_pages") or 1
        if page >= int(total):
            break
        page += 1
        time.sleep(7)
    live = [i for i in items if (i["status"] or "").lower() in ("active", "pending", "")]
    live.sort(key=lambda x: x["updated"] or "", reverse=True)
    return {"total": len(live), "items": live[:400]}


def fetch_planned(key):
    hdr = {"Ocp-Apim-Subscription-Key": key, "KeyId": key, "Accept": "application/json"}
    items, token, pages = [], None, 0
    while pages < 8:
        h = dict(hdr)
        if token:
            h["NextPageToken"] = token
        raw, _ = http_get(f"{PLANNED_URL}?format=GeoJson", h)
        obj = json.loads(raw.decode("utf-8-sig"))
        items += [road_item_planned(f) for f in (obj.get("features") or [])]
        nxt = obj.get("nextPageDetails") or {}
        token = nxt.get("nextPageToken")
        pages += 1
        if not nxt.get("hasMoreRecords") or not token:
            break
        time.sleep(7)
    horizon = NOW + timedelta(days=7)
    keep = []
    for i in items:
        s, e = to_dt(i["start"]), to_dt(i["end"])
        if e and e < NOW:
            continue
        if s and s > horizon:
            continue
        keep.append(i)
    keep.sort(key=lambda x: x["start"] or "")
    return {"total": len(keep), "items": keep[:400]}


# ----------------------------------------------------------------------------- main
def load_prev(prev_dir, name):
    if not prev_dir:
        return {}
    try:
        with open(os.path.join(prev_dir, name), encoding="utf-8") as f:
            return json.load(f)
    except Exception:  # noqa: BLE001
        return {}


def main():
    out_dir = sys.argv[1]
    prev_dir = sys.argv[2] if len(sys.argv) > 2 else None
    os.makedirs(out_dir, exist_ok=True)
    pf, pr = load_prev(prev_dir, "fire.json"), load_prev(prev_dir, "roads.json")

    fire = {"generated": iso(NOW), "forecast": None, "districts": {}, "incidents": [], "news": [], "errors": {}}

    def section(key, fn, prev_val, errors):
        try:
            return fn()
        except Exception as e:  # noqa: BLE001
            errors[key] = str(e)[:200]
            return prev_val

    fire["forecast"] = section("forecast", lambda: parse_forecast(http_get(STATE_FEED)[0]),
                               pf.get("forecast"), fire["errors"])
    for name, url in DISTRICT_FEEDS.items():
        fire["districts"][name] = section("district:" + name, lambda u=url: parse_district(http_get(u)[0]),
                                          (pf.get("districts") or {}).get(name), fire["errors"])
    fire["districts"] = {k: v for k, v in fire["districts"].items() if v}

    def incidents():
        try:
            return parse_incidents_json(http_get(INCIDENT_JSON)[0])
        except Exception:  # noqa: BLE001
            return parse_incidents_rss(http_get(INCIDENT_RSS)[0])
    fire["incidents"] = section("incidents", incidents, pf.get("incidents") or [], fire["errors"])
    fire["news"] = section("news", lambda: parse_news(http_get(NEWS_RSS)[0]), pf.get("news") or [], fire["errors"])

    roads = {"generated": iso(NOW), "unplanned": None, "planned": None, "errors": {}}
    key = os.environ.get("TRANSPORT_API_KEY", "").strip()
    if key:
        roads["unplanned"] = section("unplanned", lambda: fetch_unplanned(key), pr.get("unplanned"), roads["errors"])
        roads["planned"] = section("planned", lambda: fetch_planned(key), pr.get("planned"), roads["errors"])
    else:
        roads["errors"]["key"] = "TRANSPORT_API_KEY is not set"
        roads["unplanned"], roads["planned"] = pr.get("unplanned"), pr.get("planned")

    for name, obj in (("fire.json", fire), ("roads.json", roads)):
        with open(os.path.join(out_dir, name), "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    print("fire errors:", fire["errors"] or "none")
    print("roads errors:", roads["errors"] or "none")


if __name__ == "__main__":
    main()
