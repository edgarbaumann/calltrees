"""Find the nearest real street tree in Vienna for an address.

Sources (both free, no account, tested 17/18 Dec 2026):
- Address search: Nominatim (OpenStreetMap)
- Tree data: Vienna tree register (Baumkataster), data.wien.gv.at, CC BY 4.0
If anything fails or is slow, a fixed demo tree is returned with "demo": true.
"""
from __future__ import annotations

import asyncio
import gzip
import json
import math
import re
import time
from bisect import bisect_left
from datetime import date
from functools import lru_cache
from pathlib import Path

import httpx

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
WFS_URL = "https://data.wien.gv.at/daten/geo"
HEADERS = {"User-Agent": "call-a-tree-hackathon/0.1 (Grok Build Hackathon Vienna)"}
TIMEOUT_S = 4.0  # per request
TOTAL_TIMEOUT_S = 4.5  # whole lookup; the agent should answer in under 5 s
SOURCE = "Data: City of Vienna – data.wien.gv.at (CC BY 4.0)"
ROOT = Path(__file__).resolve().parent.parent
KEYTERMS_FILE = ROOT / "agent" / "keyterms.txt"  # role B's street names (read only)
STAGE_TREES_FILE = Path(__file__).resolve().parent / "stage_trees.json"  # made by make_stage_trees.py

# Real tree from the register (Argentinierstraße, 1040 Wien), used as fallback.
DEMO_TREE = {
    "tree_id": 313023,
    "species": "Fraxinus ornus 'Obelisk' (Säulenblumenesche)",
    "planted": 2018,
    "age_years": date.today().year - 2018,
    "height": "0-5 m",
    "crown": "0-3 m",
    "trunk_cm": 25,
    "street": "Argentinierstraße",
    "district": 4,
    "lat": 48.19512,
    "lon": 16.37303,
    "distance_m": 0,
    "address": "Argentinierstraße 20, Wien",
    "demo": True,
    "source": SOURCE,
}


# --- Address clean-up: Percept-1 often hears Vienna addresses in English ---------------------

_UNITS = {w: i for i, w in enumerate(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
    "fifteen sixteen seventeen eighteen nineteen".split())}
_TENS = {w: 10 * i for i, w in enumerate("_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()) if w != "_"}


def _numbers_to_digits(text: str) -> str:
    """'Argentinierstrasse twenty one' -> 'Argentinierstrasse 21'."""
    out, run = [], []

    def flush() -> None:
        if not run:
            return
        total = 0
        for w in run:
            if w == "hundred":
                total = (total or 1) * 100
            elif w in _TENS or w in _UNITS:
                total += _TENS.get(w, _UNITS.get(w, 0))
        out.append(str(total))
        run.clear()

    for token in text.split():
        w = token.lower().strip(",.")
        if w in _UNITS or w in _TENS or w == "hundred" or (w == "and" and run):
            if w != "and":
                run.append(w)
        else:
            flush()
            out.append(token)
    flush()
    return " ".join(out)


def _compact(text: str) -> str:
    return re.sub(r"[\s\-.]", "", text.lower()).replace("ß", "ss")


@lru_cache(maxsize=1)
def _keyterms() -> list[str]:
    try:
        lines = KEYTERMS_FILE.read_text(encoding="utf-8").splitlines()
    except OSError:
        return []
    return [t.strip() for t in lines if t.strip() and not t.startswith("#")]


def normalize_address(address: str) -> str:
    """Make an English-sounding Vienna address searchable, e.g.
    'Argentinier street twenty' -> 'Argentinierstraße 20', 'Mariahilfer strasse 1' -> 'Mariahilfer Straße 1'."""
    s = _numbers_to_digits(address.strip())
    s = re.sub(r"strasse\b", "straße", s, flags=re.I)
    s = re.sub(r"str\.(?=\s|\d|$)", "straße", s, flags=re.I)
    s = re.sub(r"\s*\bstreet\b", "straße", s, flags=re.I)
    m = re.match(r"^(?P<street>[^\d,]+?)\s*(?P<rest>(\d.*)?(,.*)?)$", s)
    if m:
        street, rest = m.group("street").strip(), m.group("rest").strip()
        for term in _keyterms():
            if _compact(term) == _compact(street):
                street = term
                break
        s = f"{street} {rest}".strip()
    return s


def stage_key(address: str) -> str:
    """Key for stage_trees.json: keep the house number to avoid matching a different block."""
    s = normalize_address(address).lower()
    s = re.sub(r",?\s*\b(wien|vienna|austria|österreich)\b", "", s)
    s = re.sub(r"\b1\d{3}\b", "", s)  # postcode
    s = re.sub(r"^(i'?m at|i am at|at)\s+", "", s.strip())
    s = re.sub(r"^the\s+", "", s)
    s = s.replace("ß", "ss")
    return " ".join(re.sub(r"[,\.]", " ", s).split())


@lru_cache(maxsize=1)
def _stage_table() -> dict:
    try:
        table = json.loads(STAGE_TREES_FILE.read_text(encoding="utf-8"))
        return table if isinstance(table, dict) else {}
    except (OSError, ValueError):
        return {}


def _stage_tree(address: str) -> dict | None:
    tree = _stage_table().get(stage_key(address))
    if not isinstance(tree, dict):
        return None
    return {**tree, "address": address, "street": clean_street(tree.get("street")),
            "age_years": date.today().year - tree["planted"] if tree.get("planted") else None}


@lru_cache(maxsize=1)
def load_register() -> dict | None:
    """Share the map's latitude-sorted snapshot. Keep the online fallback for missing data."""
    try:
        with gzip.open(ROOT / "web/assets/vienna-trees.json.gz", "rt", encoding="utf-8") as file:
            data = json.load(file)
        data["by_id"] = {row[2]: row for row in data["points"]}
        return data
    except (OSError, EOFError, ValueError, KeyError, TypeError, IndexError):
        return None


def _tree_from_row(data: dict, row: list) -> dict:
    lat, lon, tree_id, species, street, district, year, trunk, height, crown = row

    def measure(index: int) -> str | None:
        value = data["sizes"][index]
        return None if value == "nicht bekannt" else value

    return {
        "tree_id": tree_id, "species": data["species"][species], "street": data["streets"][street],
        "district": district or None, "planted": year or None,
        "age_years": date.today().year - year if year else None,
        "height": measure(height), "crown": measure(crown), "trunk_cm": trunk or None,
        "lat": lat / 1e6, "lon": lon / 1e6, "distance_m": None, "demo": False, "source": SOURCE,
    }


def tree_by_id(tree_id: int) -> dict | None:
    data = load_register()
    if not data or tree_id not in data["by_id"]:
        return None
    return _tree_from_row(data, data["by_id"][tree_id])


def suggest_trees(
    district: int | None = None,
    query: str | None = None,
    count: int = 5,
    exclude_ids: set[int] | None = None,
) -> list[dict]:
    """Pick multiple real planted Vienna street trees for bulk sponsorship."""
    limit = max(1, min(int(count), 20))
    data = load_register()
    if not data:
        return [dict(DEMO_TREE)]
    exclude = exclude_ids or set()
    q = (query or "").strip().lower()
    matching_streets = None
    if q:
        matching_streets = {
            idx for idx, name in enumerate(data["streets"]) if q in (name or "").lower()
        }
    picked: list[dict] = []
    seen_streets: set[int] = set()
    secondary: list[list] = []
    for row in data["points"]:
        tid = row[2]
        if tid in exclude or not row[6]:
            continue
        if district and row[5] != district:
            continue
        if matching_streets is not None and row[4] not in matching_streets:
            continue
        # Prefer spreading across streets when browsing a whole district.
        if matching_streets is None and row[4] in seen_streets:
            if len(secondary) < limit * 2:
                secondary.append(row)
            continue
        seen_streets.add(row[4])
        picked.append(_tree_from_row(data, row))
        if len(picked) >= limit:
            break
    if len(picked) < limit:
        for row in secondary:
            picked.append(_tree_from_row(data, row))
            if len(picked) >= limit:
                break
    return picked


def _nearby(lat: float, lon: float) -> dict | None:
    data = load_register()
    if not data:
        return None
    rows = data["points"]
    y, x = lat * 1e6, lon * 1e6
    scale = math.cos(math.radians(lat))
    radius = 500 * 1e6 / 111_000
    start, end = bisect_left(rows, [y - radius]), bisect_left(rows, [y + radius])
    best, limit = None, radius ** 2
    for i in range(start, end):
        row = rows[i]
        if not row[6]:  # Skip unplanted sites for a spoken location.
            continue
        distance = (row[0] - y) ** 2 + ((row[1] - x) * scale) ** 2
        if distance < limit:
            best, limit = row, distance
    if best is None:
        return None
    tree = tree_by_id(best[2])
    tree["distance_m"] = _distance_m(lat, lon, tree["lat"], tree["lon"])
    return tree if tree["distance_m"] <= 500 else None


def clean_street(raw: str | None) -> str | None:
    """Register text such as '01., Rathausplatz 1, AMT' or '06., Alfred-Grünwald-Park, MA42'
    -> 'Rathausplatz' / 'Alfred-Grünwald-Park', so the tree can say it out loud."""
    if not raw:
        return raw
    s = re.sub(r"^\s*\d{1,2}\.,?\s*", "", raw)  # district prefix
    s = re.sub(r",\s*(AMT|MA\s?\d+).*$", "", s, flags=re.I)  # department suffix
    s = re.sub(r"\s+\d+[a-z]?$", "", s.split(",")[0].strip())  # house number
    return s or raw


def _distance_m(lat1: float, lon1: float, lat2: float, lon2: float) -> int:
    r = 6_371_000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)))


async def geocode(client: httpx.AsyncClient, address: str) -> tuple[float, float] | None:
    query = address if any(w in address.lower() for w in ("wien", "vienna")) else f"{address}, Wien"
    resp = await client.get(
        NOMINATIM_URL,
        params={"q": query, "format": "json", "limit": 1, "countrycodes": "at"},
    )
    resp.raise_for_status()
    hits = resp.json()
    if not hits:
        return None
    return float(hits[0]["lat"]), float(hits[0]["lon"])


async def nearest_tree(client: httpx.AsyncClient, lat: float, lon: float, radius_m: int) -> dict | None:
    dlat = radius_m / 111_000
    dlon = radius_m / (111_000 * math.cos(math.radians(lat)))
    # WFS 1.1.0 with EPSG:4326: bbox is latitude first, then longitude.
    bbox = f"{lat - dlat},{lon - dlon},{lat + dlat},{lon + dlon},urn:ogc:def:crs:EPSG::4326"
    resp = await client.get(
        WFS_URL,
        params={
            "service": "WFS",
            "request": "GetFeature",
            "version": "1.1.0",
            "typeName": "ogdwien:BAUMKATOGD",
            "srsName": "EPSG:4326",
            "outputFormat": "json",
            "maxFeatures": 500,
            "bbox": bbox,
        },
    )
    resp.raise_for_status()
    best = None
    for feature in resp.json().get("features", []):
        p = feature.get("properties", {})
        if not p.get("PFLANZJAHR"):  # 0 = "young tree will be planted": skip
            continue
        t_lon, t_lat = feature["geometry"]["coordinates"]  # GeoJSON: lon, lat
        dist = _distance_m(lat, lon, t_lat, t_lon)
        if best is None or dist < best[0]:
            best = (dist, p, t_lat, t_lon)
    if best is None:
        return None
    dist, p, t_lat, t_lon = best
    return {
        "tree_id": p.get("BAUM_ID"),
        "species": p.get("GATTUNG_ART"),
        "planted": p.get("PFLANZJAHR"),
        "age_years": date.today().year - p["PFLANZJAHR"],
        "height": p.get("BAUMHOEHE_TXT"),
        "crown": p.get("KRONENDURCHMESSER_TXT"),
        "trunk_cm": p.get("STAMMUMFANG"),
        "street": clean_street(p.get("OBJEKT_STRASSE")),
        "district": p.get("BEZIRK"),
        "lat": round(t_lat, 6),
        "lon": round(t_lon, 6),
        "distance_m": dist,
        "demo": False,
        "source": SOURCE,
    }


async def _lookup(address: str | None, lat: float | None, lon: float | None) -> dict:
    async with httpx.AsyncClient(timeout=TIMEOUT_S, headers=HEADERS) as client:
        if lat is None or lon is None:
            if not address:
                raise ValueError("no address and no coordinates")
            searched = normalize_address(address)
            point = await geocode(client, searched)
            if point is None and re.search(r"\d", searched):
                await asyncio.sleep(1)  # Nominatim: at most one request per second
                searched = re.sub(r"\s*\d+\w*", "", searched).strip(" ,")
                point = await geocode(client, searched)
            if point is None:
                raise LookupError(f"address not found: {searched}")
            lat, lon = point
        tree = _nearby(lat, lon)
        if tree:
            tree["address"] = address or f"{lat:.5f}, {lon:.5f}"
            return tree
        for radius in (150, 500):
            tree = await nearest_tree(client, lat, lon, radius)
            if tree:
                tree["address"] = address or f"{lat:.5f}, {lon:.5f}"
                return tree
        raise LookupError("no tree nearby")


async def find_tree(address: str | None = None, lat: float | None = None, lon: float | None = None) -> dict:
    """Answer verified addresses locally, otherwise use a bounded lookup with an honest fallback."""
    if address and (lat is None or lon is None):
        stage = _stage_tree(address)
        if stage:
            return stage
    t0 = time.monotonic()
    try:
        return await asyncio.wait_for(_lookup(address, lat, lon), timeout=TOTAL_TIMEOUT_S)
    except Exception as exc:
        print(f"find_tree: {type(exc).__name__} after {time.monotonic() - t0:.1f} s -> demo tree")
        fallback = dict(DEMO_TREE)
        fallback["address"] = address or DEMO_TREE["address"]
        return fallback
