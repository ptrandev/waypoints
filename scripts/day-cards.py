#!/usr/bin/env python3
"""Draw each day of a trip: a phone card, and a map picture for the app's Go view.

Run from the repo root:

    python3 scripts/day-cards.py <trip-id>          # cards and maps
    python3 scripts/day-cards.py <trip-id> --maps   # maps only

Input:  trips/<id>/schedule.json, trips/<id>/places.json, trips/<id>/trip.json,
        and web/src/lib/categories.js (the category emoji)
Output: trips/<id>/prep/day-cards/<date>.png  (1290 x 2796, an iPhone Pro Max screen)
        trips/<id>/prep/day-cards/README.md   (the folder index)
        trips/<id>/maps/<date>.jpg            (860 x 640, what the phone shows with no signal)
        trips/<id>/SCHEDULE.md                (the readable schedule, with the leg links)

How it works: the script downloads OSM map tiles, Google Fonts, and street routes (cached in the temp
directory), draws the day as one self-contained HTML page, and screenshots the page with
headless Chrome. It needs Chrome or Chromium, and one tool that writes JPEG: `sips` (on every Mac),
or ImageMagick. `TRIP_CHROME` names the browser when the script does not find it.

The public OpenStreetMap tile server forbids bulk downloads. This script reads the few tiles of one
picture per day, waits between them, and keeps them. Do not use it to save a whole city.
"""

import base64
import hashlib
import html
import json
import math
import re
import shutil
import statistics
import subprocess
import sys
import tempfile
import time
import urllib.request
from datetime import date
from pathlib import Path

import schedule_md
from tripdata import Trip, TripError, day_title, setting

ROOT = Path(__file__).resolve().parent.parent
BROWSERS = ("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "google-chrome", "google-chrome-stable", "chromium", "chromium-browser")
USER_AGENT = "trip-planner-day-cards/1.0 (one map picture per travel day)"
CACHE = Path(tempfile.gettempdir()) / "day-cards-cache"

W, H = 430, 932
SCALE = 3
ROW_H = 33        # a stop row: the name line and the note line
BACKUP_H = 13     # the extra line that lists the backup places
ROW_GROW = 10     # on a short day, each row grows by at most this much
CONN_H = 16
MAP_MIN, MAP_MAX = 250, int(H * 0.6)
MAP_ONLY_H = 320  # the height of a map picture
FAR_KM = 8.0
PAD = 32

PAPER = "#f5f2ea"
INK = "#111111"
GREY = "#6b6b66"
OPTIONAL_OPACITY = 0.45
FALLBACK_EMOJI = "📍"

# Each mode has its own hue and its own dash, so that a reader with colour blindness can still
# tell them apart. The map lines, the legend, and the timeline connectors share these.
MODES = {
    "walk": {"label": "Walk", "color": "#0072b2", "dash": "", "cap": "round", "width": 4.5,
             "url": "https://routing.openstreetmap.de/routed-foot/route/v1/foot/{c}"},
    "taxi": {"label": "Taxi", "color": "#e66100", "dash": "11 6", "cap": "butt", "width": 4.5,
             "url": "https://router.project-osrm.org/route/v1/driving/{c}"},
    "transit": {"label": "Transit", "color": "#7b2d9b", "dash": "0.1 8.5", "cap": "round", "width": 5.5, "url": None},
}

TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
ATTRIBUTION = "© OpenStreetMap contributors"

FONTS_CSS = ("https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800"
             "&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600&display=block")
CJK = '"PingFang SC","Hiragino Sans","Noto Sans SC","Noto Sans CJK SC"'
EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"'
FONT_DISPLAY = f'"Barlow Condensed","Arial Narrow",{CJK},{EMOJI},sans-serif'
FONT_BODY = f'Inter,-apple-system,"Helvetica Neue",Arial,{CJK},{EMOJI},sans-serif'
FONT_MONO = f'"IBM Plex Mono",ui-monospace,Menlo,monospace'


# ---------- network, with a cache ----------

def fetch(url, cache_name, binary=False):
    """GET a url once. Later runs read the cache. Waits between live requests."""
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / cache_name
    if path.exists():
        return path.read_bytes() if binary else path.read_text()
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=30) as response:
        data = response.read()
    path.write_bytes(data)
    time.sleep(0.4)
    return data if binary else data.decode()


def route_geometry(mode, points):
    """Return a list of (lat, lng) along real streets, or a straight line on failure."""
    if len(points) < 2:
        return points
    template = MODES[mode]["url"]
    if template is None:
        return points
    coords = ";".join(f"{lng:.6f},{lat:.6f}" for lat, lng in points)
    url = template.format(c=coords) + "?overview=full&geometries=geojson"
    name = f"{mode}_{hashlib.sha1(coords.encode()).hexdigest()}.json"
    try:
        data = json.loads(fetch(url, name))
        line = data["routes"][0]["geometry"]["coordinates"]
        return [(lat, lng) for lng, lat in line]
    except Exception as error:  # a failed route must not stop the whole build
        print(f"  warning: {mode} route failed ({error}); drawing a straight line", file=sys.stderr)
        return points


# ---------- geometry ----------

def haversine_km(a, b):
    lat1, lng1, lat2, lng2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def world_px(lat, lng, zoom):
    size = 256 * 2 ** zoom
    x = (lng + 180) / 360 * size
    siny = math.sin(math.radians(lat))
    y = (0.5 - math.log((1 + siny) / (1 - siny)) / (4 * math.pi)) * size
    return x, y


class MapView:
    """A fixed-size map. Converts lat/lng to screen pixels and lists the tiles to draw."""

    def __init__(self, points, width, height):
        self.width, self.height = width, height
        xs = [world_px(la, ln, 0)[0] for la, ln in points]
        ys = [world_px(la, ln, 0)[1] for la, ln in points]
        span_x = max(max(xs) - min(xs), 1e-9)
        span_y = max(max(ys) - min(ys), 1e-9)
        zoom = min(math.log2((width - 2 * PAD) / span_x), math.log2((height - 2 * PAD) / span_y), 17.5)
        self.zoom = zoom
        self.tile_zoom = int(math.floor(zoom))
        self.k = 2 ** (zoom - self.tile_zoom)  # CSS size of a tile is 256 * k
        self.cx = (min(xs) + max(xs)) / 2 * 2 ** zoom
        self.cy = (min(ys) + max(ys)) / 2 * 2 ** zoom

    def to_screen(self, lat, lng):
        x, y = world_px(lat, lng, self.zoom)
        return x - self.cx + self.width / 2, y - self.cy + self.height / 2

    def tiles(self):
        size = 256 * self.k
        left, top = self.cx - self.width / 2, self.cy - self.height / 2
        x0, x1 = int(left // size), int((left + self.width) // size)
        y0, y1 = int(top // size), int((top + self.height) // size)
        for tx in range(x0, x1 + 1):
            for ty in range(y0, y1 + 1):
                yield tx, ty, tx * size - left, ty * size - top, size


def tile_data_uri(z, x, y):
    url = TILE_URL.format(z=z, x=x, y=y)
    data = fetch(url, f"tile_{z}_{x}_{y}.png", binary=True)
    return "data:image/png;base64," + base64.b64encode(data).decode()


def font_css():
    """Return @font-face rules with the Google Fonts files embedded as data URIs.
    If the download fails, return a <link> so that Chrome fetches the fonts itself."""
    try:
        css = fetch(FONTS_CSS, "fonts_" + hashlib.sha1(FONTS_CSS.encode()).hexdigest() + ".css")

        def embed(match):
            url = match.group(1)
            data = fetch(url, "font_" + hashlib.sha1(url.encode()).hexdigest() + ".ttf", binary=True)
            return "url(data:font/ttf;base64," + base64.b64encode(data).decode() + ")"

        return "<style>" + re.sub(r"url\((https://[^)]+)\)", embed, css) + "</style>"
    except Exception as error:
        print(f"  warning: font download failed ({error}); linking Google Fonts", file=sys.stderr)
        return f'<link rel="stylesheet" href="{html.escape(FONTS_CSS)}">'


def category_emoji():
    """Read the category → emoji table from the web app, the one source of truth."""
    text = (ROOT / "web" / "src" / "lib" / "categories.js").read_text()
    return dict(re.findall(r"key:\s*'([^']+)',\s*emoji:\s*'([^']+)'", text))


# ---------- data ----------

def backup_variants(source, places, generic):
    """The backup line for a stop, as a list of ever shorter versions. The page shows the
    first version that fits on one line. Each substitute id resolves to a live place name."""
    names = []
    for entry in source.get("substitutes") or []:
        place = places.get(entry.get("id"))
        if place:
            names.append(place["name"])
    if not names:
        return []

    def plain(name):  # drop "(...)" and generic words such as the city name
        name = re.sub(r"\s*\([^)]*\)", "", name)
        kept = [w for w in name.split() if w.casefold() not in generic]
        return " ".join(kept) or name

    stages = [names, [plain(n) for n in names], [" ".join(plain(n).split()[:2]) for n in names]]
    variants = []
    for stage in stages:
        line = "Backup: " + " · ".join(stage)
        if line not in variants:
            variants.append(line)
    return variants


def resolve(schedule, places, ref, emojis, generic):
    source = (schedule.get("extraStops") or {}).get(ref) or places.get(ref)
    if source is None:
        raise SystemExit(f"Unknown ref: {ref}")
    for key in ("lat", "lng"):
        if source.get(key) is None:
            raise SystemExit(f"{ref} has no {key}. Geocode it first.")
    emoji = source.get("emoji") or emojis.get(source.get("category"), FALLBACK_EMOJI)
    return {"ref": ref, "name": source["name"], "address": source.get("address", ""),
            "lat": source["lat"], "lng": source["lng"], "anchor": bool(source.get("anchor")),
            "optional": bool(source.get("optional")), "emoji": emoji,
            "backup": backup_variants(source, places, generic)}


def far_flags(stops):
    """True for each stop more than FAR_KM from the day's median point. Two stops have no middle
    to be far from, and a map must keep at least one stop."""
    if len(stops) < 3:
        return [False] * len(stops)
    median = (statistics.median(s["lat"] for s in stops), statistics.median(s["lng"] for s in stops))
    far = [haversine_km(median, (s["lat"], s["lng"])) > FAR_KM for s in stops]
    return [False] * len(stops) if all(far) else far


# ---------- the card ----------

def spread_pins(pins):
    """Push overlapping pins apart in screen space. Each pin keeps its true point."""
    for _ in range(60):
        moved = False
        for i, a in enumerate(pins):
            for b in pins[i + 1:]:
                dx, dy = b["x"] - a["x"], b["y"] - a["y"]
                need = (a["r"] + b["r"]) * 0.92 + 2
                dist = math.hypot(dx, dy)
                if dist < need:
                    if dist < 0.01:
                        dx, dy, dist = 1.0, 0.3, 1.04
                    push = (need - dist) / 2
                    ux, uy = dx / dist, dy / dist
                    a["x"] -= ux * push
                    a["y"] -= uy * push
                    b["x"] += ux * push
                    b["y"] += uy * push
                    moved = True
        if not moved:
            break


def mode_stroke(mode, width=None):
    """The SVG stroke attributes for one travel mode. The map and the timeline share them."""
    spec = MODES[mode]
    dash = f' stroke-dasharray="{spec["dash"]}"' if spec["dash"] else ""
    return (f'stroke="{spec["color"]}" stroke-width="{width or spec["width"]}" '
            f'stroke-linecap="{spec["cap"]}"{dash}')


def star_svg(x, y, accent, size=13):
    return (f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="middle" dominant-baseline="central" '
            f'font-size="{size}" fill="{accent}" stroke="{PAPER}" stroke-width="2.4" '
            f'paint-order="stroke" font-family="Inter,sans-serif">★</text>')


def build_map_svg(view, stops, far, legs_geo, accent):
    """Return the SVG overlay (route lines, then pins) and what it covers in screen space:
    {"boxes": [pin rectangles], "lines": [polylines]}. The overlays must avoid both."""
    parts = []
    covers = {"boxes": [], "lines": []}
    for mode, line in legs_geo:
        screen = [view.to_screen(la, ln) for la, ln in line]
        covers["lines"].append(screen)
        coords = " ".join("%.1f,%.1f" % point for point in screen)
        parts.append(f'<polyline points="{coords}" fill="none" stroke="#fff" stroke-width="9" '
                     f'stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>')
        parts.append(f'<polyline points="{coords}" fill="none" {mode_stroke(mode)} stroke-linejoin="round"/>')
    groups = {}
    for number, (stop, is_far) in enumerate(zip(stops, far), start=1):
        if is_far:
            continue
        groups.setdefault(stop["ref"], {"stop": stop, "numbers": []})["numbers"].append(number)
    pins = []
    for group in groups.values():
        label = "·".join(str(n) for n in group["numbers"])
        x, y = view.to_screen(group["stop"]["lat"], group["stop"]["lng"])
        width = 22 if len(label) == 1 else 12 + 7 * len(label)
        pins.append({"x": x, "y": y, "tx": x, "ty": y, "label": label, "w": width, "r": width / 2 + 1,
                     "hotel": len(group["numbers"]) > 1, "anchor": group["stop"]["anchor"],
                     "optional": group["stop"]["optional"]})
    spread_pins(pins)
    for pin in pins:
        pin["x"] = min(max(pin["x"], pin["w"] / 2 + 3), view.width - pin["w"] / 2 - 3)
        pin["y"] = min(max(pin["y"], 15), view.height - 15)
        covers["boxes"].append((pin["x"] - pin["w"] / 2 - 2, pin["y"] - 13,
                                pin["x"] + pin["w"] / 2 + (8 if pin["anchor"] else 2), pin["y"] + 13))
        if math.hypot(pin["x"] - pin["tx"], pin["y"] - pin["ty"]) > 4:
            covers["lines"].append([(pin["tx"], pin["ty"]), (pin["x"], pin["y"])])
            parts.append(f'<line x1="{pin["tx"]:.1f}" y1="{pin["ty"]:.1f}" x2="{pin["x"]:.1f}" '
                         f'y2="{pin["y"]:.1f}" stroke="{INK}" stroke-width="1.2"/>')
            parts.append(f'<circle cx="{pin["tx"]:.1f}" cy="{pin["ty"]:.1f}" r="2.6" fill="{INK}" '
                         f'stroke="{PAPER}" stroke-width="1"/>')
    for pin in pins:
        color = INK if pin["hotel"] else accent
        radius = 11
        parts.append(f'<g opacity="{OPTIONAL_OPACITY if pin["optional"] else 1}">'
                     f'<rect x="{pin["x"] - pin["w"] / 2:.1f}" y="{pin["y"] - radius:.1f}" '
                     f'width="{pin["w"]}" height="{2 * radius}" rx="{radius}" fill="{color}" '
                     f'stroke="{PAPER}" stroke-width="2"/>'
                     f'<text x="{pin["x"]:.1f}" y="{pin["y"] + 4.3:.1f}" text-anchor="middle" '
                     f'font-size="12.5" font-weight="700" fill="#fff">{pin["label"]}</text></g>')
        if pin["anchor"]:
            parts.append(star_svg(pin["x"] + pin["w"] / 2 - 1, pin["y"] - radius + 1, accent))
    return "\n".join(parts), covers


def segment_hits_box(a, b, box):
    """True when the segment a-b passes through the rectangle box = (x0, y0, x1, y1)."""
    steps = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / 3))
    x0, y0, x1, y1 = box
    for k in range(steps + 1):
        x = a[0] + (b[0] - a[0]) * k / steps
        y = a[1] + (b[1] - a[1]) * k / steps
        if x0 <= x <= x1 and y0 <= y <= y1:
            return True
    return False


def overlap_score(box, covers, taken):
    """How much a candidate overlay box hides. A pin or another overlay costs far more than a
    stretch of route line."""
    grown = (box[0] - 5, box[1] - 5, box[2] + 5, box[3] + 5)
    clear = (box[0] - 12, box[1] - 12, box[2] + 12, box[3] + 12)

    def hit(other, area=grown):
        return not (other[2] < area[0] or other[0] > area[2] or other[3] < area[1] or other[1] > area[3])

    score = 100 * sum(1 for other in covers["boxes"] if hit(other))
    score += 5 * sum(1 for other in covers["boxes"] if hit(other, clear))  # a pin too close
    score += 1000 * sum(1 for other in taken if hit(other))
    for line in covers["lines"]:
        score += 10 * sum(1 for a, b in zip(line, line[1:]) if segment_hits_box(a, b, grown))
    return score


def place_overlays(sizes, covers, map_w, map_h, inset=6):
    """Place each overlay box, in the order given, where it hides nothing on the map. Try the
    corners first, then the edge midpoints. If every place hides something, take the least.
    Each size is an upper bound. The page shrink-wraps the overlay and pins it to the same
    corner or edge, so the drawn box always sits inside the box tested here.
    Returns (box, slot) pairs."""
    taken, placed = [], []
    for width, height, slots in sizes:
        xs = {"l": inset, "c": (map_w - width) / 2, "r": map_w - width - inset}
        ys = {"t": inset, "m": (map_h - height) / 2, "b": map_h - height - inset}
        best = None
        for rank, slot in enumerate(slots):
            x, y = xs[slot[1]], ys[slot[0]]
            box = (x, y, x + width, y + height)
            score = overlap_score(box, covers, taken)
            if best is None or (score, rank) < best[0]:
                best = ((score, rank), box, slot)
        taken.append(best[1])
        placed.append((best[1], best[2]))
    return placed


def mode_sample(mode, width=24):
    return (f'<svg width="{width}" height="8" viewBox="0 0 {width} 8"><line x1="3" y1="4" x2="{width - 3}" '
            f'y2="4" {mode_stroke(mode, 3.5 if mode != "transit" else 4.2)}/></svg>')


CORNERS = ["tl", "tr", "bl", "br"]
EDGES = ["tc", "bc", "ml", "mr"]
# Upper bounds for the overlay boxes. The width of the date and the attribution depends on the text.
DATE_H, KEY_SIZE, ATTR_H = 30, (96, 94), 13


def key_html(placed, map_h):
    items = [f'<span>{mode_sample(m, 30)}{MODES[m]["label"]}</span>' for m in ("walk", "taxi", "transit")]
    items.append('<span><i class="star">★</i>Anchor</span>')
    items.append('<span><i class="dot"></i>Hotel</span>')
    return f'<div class="ov key" style="{box_style(placed, map_h)}">' + "".join(items) + "</div>"


def box_style(placed, map_h):
    """Pin a shrink-wrapped overlay to the corner or edge its slot names."""
    (x0, y0, x1, y1), (row, col) = placed
    shift = []
    if col == "l":
        css = f"left:{x0:.1f}px;"
    elif col == "r":
        css = f"right:{W - x1:.1f}px;"
    else:
        css, shift = "left:50%;", shift + ["translateX(-50%)"]
    if row == "t":
        css += f"top:{y0:.1f}px;"
    elif row == "b":
        css += f"bottom:{map_h - y1:.1f}px;"
    else:
        css, shift = css + "top:50%;", shift + ["translateY(-50%)"]
    return css + (f"transform:{' '.join(shift)};" if shift else "")


def row_height(stop, grow):
    return ROW_H + (BACKUP_H if stop["backup"] else 0) + grow


def timeline_html(stops, far, legs, accent, grow):
    starts = {leg["stops"][0]: leg for leg in legs}
    rows = []
    for i, stop in enumerate(stops):
        number = i + 1
        is_hotel = sum(1 for s in stops if s["ref"] == stop["ref"]) > 1
        kind = "far" if far[i] else "hotel" if is_hotel else ""
        name = html.escape(stop["name"])
        tag = ' <span class="off">Off map</span>' if far[i] else ""
        opt = '<span class="opt">Optional · </span>' if stop["optional"] else ""
        star = '<i class="bstar">★</i>' if stop["anchor"] else ""
        backup = ""
        if stop["backup"]:
            variants = html.escape(json.dumps(stop["backup"], ensure_ascii=False))
            backup = f'<div class="backup" data-v="{variants}">{html.escape(stop["backup"][0])}</div>' 
        fade = f' style="opacity:{OPTIONAL_OPACITY}"' if stop["optional"] else ""
        rows.append(
            f'<div class="row" style="height:{row_height(stop, grow):.1f}px">'
            f'<div class="time">{stop["time"] or ""}</div>'
            f'<div class="badge {kind}"{fade}>{number}{star}</div>'
            f'<div class="text"><div class="name"><span class="emo">{stop["emoji"]}</span>{name}{tag}</div>'
            f'<div class="what">{opt}{html.escape(stop["what"])}</div>{backup}</div></div>')
        leg = starts.get(i)
        if leg and i < len(stops) - 1:
            last = leg["stops"][-1] + 1
            note = f'<span class="note"> · {html.escape(leg["note"])}</span>' if leg.get("note") else ""
            spec = MODES[leg["mode"]]
            rows.append(f'<div class="conn" style="color:{spec["color"]}">{mode_sample(leg["mode"], 30)}'
                        f'<b>{spec["label"]} to {last}</b>{note}</div>')
    return "".join(rows)


def build_html(ctx, day, stops, far, legs, view, geo, map_h, grow=0, map_only=False):
    page_h = map_h if map_only else H
    timeline = "" if map_only else f'<div class="tl">{timeline_html(stops, far, legs, ctx["accent"], grow)}</div>'
    accent = ctx["accent"]
    tiles = []
    for tx, ty, left, top, size in view.tiles():
        n = 2 ** view.tile_zoom
        if not 0 <= ty < n:
            continue
        uri = tile_data_uri(view.tile_zoom, tx % n, ty)
        tiles.append(f'<img src="{uri}" style="left:{left:.2f}px;top:{top:.2f}px;'
                     f'width:{size + 0.6:.2f}px;height:{size + 0.6:.2f}px">')
    svg, covers = build_map_svg(view, stops, far, geo, accent)
    days = ctx["schedule"]["days"]
    dateline = date.fromisoformat(day["date"]).strftime("%a %b %-d").upper() + f" · DAY {days.index(day) + 1}/{len(days)}"
    attribution = f"{ATTRIBUTION} · Updated {ctx['updated']}"
    # Box widths come from the text length. The CSS fixes each box to exactly this size.
    date_w = round(7.4 * len(dateline) + 24)
    attr_w = round(4.9 * len(attribution) + 8)
    date_box, key_box, attr_box = place_overlays(
        [(date_w, DATE_H, CORNERS[:2] + ["tc"] + CORNERS[2:] + ["bc"]),
         (KEY_SIZE[0], KEY_SIZE[1], CORNERS + EDGES),
         (attr_w, ATTR_H, ["br", "bl", "tr", "tl", "bc", "tc"])],
        covers, W, map_h)
    day_no = f'<span class="n">{days.index(day) + 1}</span>'
    date_html = html.escape(dateline).replace(f"DAY {days.index(day) + 1}/", f"DAY {day_no}/")
    return f"""<!doctype html><html><head><meta charset="utf-8">{ctx["fonts"]}
<style>
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{width:{W}px;height:{page_h}px;overflow:hidden;background:{PAPER}}}
body{{position:relative;font-family:{FONT_BODY};color:{INK};-webkit-font-smoothing:antialiased}}
.emo{{font-family:{FONT_BODY}}}
.map{{position:relative;width:{W}px;height:{map_h}px;overflow:hidden;background:#e8e6e0;
  border-bottom:1px solid #cfcabd}}
.map img{{position:absolute;display:block;filter:saturate(0.55) brightness(1.03)}}
.map svg.over{{position:absolute;left:0;top:0}}
.ov{{position:absolute;width:max-content;background:rgba(255,255,255,.9);border-radius:6px;
  box-shadow:0 1px 4px rgba(0,0,0,.28);white-space:nowrap}}
.date{{padding:6px 8px;font:700 17px/1 {FONT_DISPLAY};letter-spacing:0.6px}}
.date .n{{color:{accent}}}
.key{{padding:6px 8px;display:flex;flex-direction:column;gap:5px;
  font:700 11.5px/1 {FONT_DISPLAY};letter-spacing:0.7px;text-transform:uppercase}}
.key span{{display:flex;align-items:center;gap:5px}}
.key .star{{font-style:normal;color:{accent};font-size:13px;font-family:Inter,sans-serif;width:30px;text-align:center}}
.key .dot{{width:9px;height:9px;border-radius:5px;background:{INK};margin:0 10.5px}}
.attr{{font:500 8px/1 {FONT_BODY};color:#444;padding:2px 4px;border-radius:3px;box-shadow:none;
  background:rgba(255,255,255,.8)}}
.tl{{padding:5px 16px 0}}
.row{{display:flex;align-items:center;gap:9px}}
.time{{width:42px;font:600 14px/1 {FONT_MONO};flex:none;letter-spacing:-0.3px}}
.badge{{position:relative;width:22px;height:22px;border-radius:11px;background:{accent};color:#fff;
  font:700 12.5px/22px {FONT_BODY};text-align:center;flex:none;font-feature-settings:"tnum"}}
.badge.hotel{{background:{INK}}}
.badge.far{{background:{PAPER};color:{GREY};border:1.5px solid {GREY};line-height:19px}}
.bstar{{position:absolute;right:-7px;top:-8px;font-style:normal;font-size:13px;color:{accent};
  -webkit-text-stroke:2.4px {PAPER};paint-order:stroke fill;font-family:Inter,sans-serif;line-height:1}}
.text{{min-width:0;flex:1}}
.name{{font-size:15px;line-height:18px;font-weight:700;letter-spacing:-0.2px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
.emo{{font-weight:400;margin-right:5px;font-size:14px}}
.off{{font:700 11px {FONT_DISPLAY};letter-spacing:1px;text-transform:uppercase;color:{GREY};margin-left:4px}}
.backup{{font-size:11px;line-height:13px;color:{GREY};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
.what{{font-size:12.5px;line-height:15px;color:#2b2b28;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
.opt{{font:700 12.5px {FONT_DISPLAY};letter-spacing:0.8px;text-transform:uppercase;color:{GREY}}}
.conn{{height:{CONN_H}px;display:flex;align-items:center;gap:6px;font-size:12px;line-height:14px;
  padding-left:47px;white-space:nowrap}}
.conn b{{font:700 12.5px {FONT_DISPLAY};letter-spacing:0.9px;text-transform:uppercase}}
.conn .note{{overflow:hidden;text-overflow:ellipsis;color:{GREY}}}
</style></head><body>
<div class="map">{"".join(tiles)}<svg class="over" width="{W}" height="{map_h}" viewBox="0 0 {W} {map_h}"
  font-family="Inter,-apple-system,Helvetica,Arial,sans-serif">{svg}</svg>
<div class="ov date" style="{box_style(date_box, map_h)}">{date_html}</div>
{key_html(key_box, map_h)}
<div class="ov attr" style="{box_style(attr_box, map_h)}">{html.escape(attribution)}</div></div>
{timeline}
<script>
// Show the longest backup line that fits. CSS adds an ellipsis only if none fits.
document.fonts.ready.then(() => {{
  for (const line of document.querySelectorAll(".backup")) {{
    for (const text of JSON.parse(line.dataset.v)) {{
      line.textContent = text;
      if (line.scrollWidth <= line.clientWidth) break;
    }}
  }}
}});
</script>
</body></html>"""


def browser():
    found = next(filter(None, map(shutil.which, (setting("TRIP_CHROME"), *BROWSERS))), None)
    if not found:
        raise SystemExit("error: no Chrome or Chromium found. Install one, or set TRIP_CHROME to its path")
    return found


def write_jpeg(png, out_jpg, longest):
    """The phone stores every day of the trip, so the picture must be small."""
    if shutil.which("sips"):
        command = ["sips", "-Z", str(longest), "-s", "format", "jpeg", "-s", "formatOptions", "75",
                   str(png), "--out", str(out_jpg)]
    else:
        tool = shutil.which("magick") or shutil.which("convert")
        if not tool:
            raise SystemExit("error: install ImageMagick, so that the script can write a JPEG")
        command = [tool, str(png), "-resize", f"{longest}x{longest}", "-quality", "75", str(out_jpg)]
    subprocess.run(command, check=True, stdout=subprocess.DEVNULL)


def screenshot(page, out_png, profile, height=H):
    """Run headless Chrome on a page. Chrome can hang after it writes the file, so poll for the
    PNG, wait until its size stops changing, and then stop Chrome."""
    out_png.unlink(missing_ok=True)
    process = subprocess.Popen([
        browser(), "--headless=new", "--disable-gpu", "--no-first-run", f"--user-data-dir={profile}",
        f"--screenshot={out_png}", f"--window-size={W},{height}", f"--force-device-scale-factor={SCALE}",
        "--virtual-time-budget=10000", "--hide-scrollbars", f"file://{page}",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    try:
        deadline, last = time.time() + 90, -1
        while time.time() < deadline:
            time.sleep(1)
            size = out_png.stat().st_size if out_png.exists() else 0
            if size and size == last:
                return
            last = size
        raise SystemExit(f"Chrome wrote no screenshot for {page}")
    finally:
        process.kill()
        subprocess.run(["pkill", "-f", f"user-data-dir={profile}"], check=False)


def day_geometry(ctx, day):
    """What both pictures share: the stops, which of them are off the map, and the leg lines."""
    stops = [resolve(ctx["schedule"], ctx["places"], s["ref"], ctx["emojis"], ctx["generic"])
             | {"time": s.get("time"), "what": s.get("what") or ""} for s in day["stops"]]
    far = far_flags(stops)
    geo = []
    for leg in day["legs"]:
        points = [(stops[i]["lat"], stops[i]["lng"]) for i in leg["stops"] if not far[i]]
        if len(points) >= 2:
            geo.append((leg["mode"], route_geometry(leg["mode"], points)))
    near = [(s["lat"], s["lng"]) for s, f in zip(stops, far) if not f]
    return stops, far, geo, near + [p for _, line in geo for p in line]


def render_card(ctx, day, out_png, workdir):
    stops, far, geo, bounds = day_geometry(ctx, day)
    legs = day["legs"]
    # The timeline takes what it needs. The map takes the rest, up to half the screen.
    # On a short day, the rows grow a little to fill what is still left.
    conns = sum(1 for leg in legs if leg["stops"][0] < len(stops) - 1)
    timeline_h = 5 + sum(row_height(s, 0) for s in stops) + conns * CONN_H
    free = H - 1 - 8 - timeline_h  # 8 px of air at the bottom
    if free < MAP_MIN:
        print(f"  warning: {day['date']} map shrinks to {free}px", file=sys.stderr)
    map_h = max(min(free, MAP_MAX), 120)
    grow = min(ROW_GROW, max(0, free - map_h) / len(stops))
    page = workdir / f"{day['date']}.html"
    page.write_text(build_html(ctx, day, stops, far, legs, MapView(bounds, W, map_h), geo, map_h, grow))
    screenshot(page, out_png, workdir / "chrome-profile")


def render_map(ctx, day, out_jpg, workdir):
    stops, far, geo, bounds = day_geometry(ctx, day)
    page, png = workdir / f"{day['date']}-map.html", workdir / f"{day['date']}-map.png"
    view = MapView(bounds, W, MAP_ONLY_H)
    page.write_text(build_html(ctx, day, stops, far, day["legs"], view, geo, MAP_ONLY_H, map_only=True))
    screenshot(page, png, workdir / "chrome-profile", MAP_ONLY_H)
    write_jpeg(png, out_jpg, W * 2)


def write_readme(cards, trip_id, days):
    lines = [
        "# Day cards",
        "",
        "This folder holds one phone image for each day of the trip. Save the images to the camera "
        "roll as a backup for the Go view in the planner app.",
        "",
        "## Bottom line",
        "",
        "- Read a day on its image: map on top, timeline below.",
        "- The images come from [schedule.json](../../schedule.json). Edit that file, never an image.",
        f"- Rebuild with `python3 scripts/day-cards.py {trip_id}`. The script needs Chrome and a network.",
        "- The link for each leg is in [SCHEDULE.md](../../SCHEDULE.md).",
        "",
        "## Files",
        "",
        "| File | What it answers |",
        "| --- | --- |",
    ]
    lines += [f"| [{d['date']}.png]({d['date']}.png) | The phone image for {day_title(d['date'])} |" for d in days]
    (cards / "README.md").write_text("\n".join(lines) + "\n")


def context(trip):
    cities = trip.meta.get("cities") or [{}]
    return {
        "schedule": trip.schedule, "places": trip.by_id,
        # Words that a backup name can lose when the line runs long: the city names, "Restaurant".
        "generic": {w.casefold() for c in cities for key in ("name", "nameLocal")
                    for w in (c.get(key) or "").split()} | {"restaurant", "maison"},
        "emojis": category_emoji(),
        "accent": trip.schedule.get("accent") or cities[0].get("color") or "#c0392b",
        "updated": date.today().strftime("%b %-d"), "fonts": font_css(),
    }


def main():
    args = [a for a in sys.argv[1:] if a != "--maps"]
    if len(args) != 1:
        raise SystemExit("usage: python3 scripts/day-cards.py <trip-id> [--maps]")
    try:
        trip = Trip(args[0])
    except TripError as err:
        raise SystemExit(f"error: {err}") from None
    maps_only = "--maps" in sys.argv
    ctx, days = context(trip), [d for d in trip.schedule["days"] if d["stops"]]
    cards, maps = trip.folder / "prep" / "day-cards", trip.folder / "maps"
    maps.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="day-cards-") as tmp:
        for day in days:
            print(f"Rendering {day['date']} ...", flush=True)
            render_map(ctx, day, maps / f"{day['date']}.jpg", Path(tmp))
            if not maps_only:
                cards.mkdir(parents=True, exist_ok=True)
                render_card(ctx, day, cards / f"{day['date']}.png", Path(tmp))
    if not maps_only:
        write_readme(cards, trip.id, days)
    schedule_md.write(trip)
    print(f"Wrote {len(days)} maps{'' if maps_only else ' and cards'} for {trip.id}")


if __name__ == "__main__":
    main()
