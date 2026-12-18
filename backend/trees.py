"""Find the nearest real street tree in Vienna for an address.

Sources (both free, no account, tested 17/18 Dec 2026):
- Address search: Nominatim (OpenStreetMap)
- Tree data: Vienna tree register (Baumkataster), data.wien.gv.at, CC BY 4.0
If anything fails or is slow, a fixed demo tree is returned with "demo": true.
"""
from __future__ import annotations

import asyncio
import math
from datetime import date

import httpx

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
WFS_URL = "https://data.wien.gv.at/daten/geo"
HEADERS = {"User-Agent": "call-a-tree-hackathon/0.1 (Grok Build Hackathon Vienna)"}
TIMEOUT_S = 4.0  # per request
TOTAL_TIMEOUT_S = 4.5  # whole lookup; the agent should answer in under 5 s
SOURCE = "Data: City of Vienna – data.wien.gv.at (CC BY 4.0)"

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
        "street": p.get("OBJEKT_STRASSE"),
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
            point = await geocode(client, address)
            if point is None:
                raise LookupError(f"address not found: {address}")
            lat, lon = point
        for radius in (150, 500):
            tree = await nearest_tree(client, lat, lon, radius)
            if tree:
                tree["address"] = address or f"{lat:.5f}, {lon:.5f}"
                return tree
        raise LookupError("no tree nearby")


async def find_tree(address: str | None = None, lat: float | None = None, lon: float | None = None) -> dict:
    """Return the nearest real tree, or the demo tree if anything goes wrong or takes too long."""
    try:
        return await asyncio.wait_for(_lookup(address, lat, lon), timeout=TOTAL_TIMEOUT_S)
    except Exception as exc:  # network, timeout, no hit: fall back to demo tree
        print(f"find_tree fallback to demo tree: {exc!r}")
        fallback = dict(DEMO_TREE)
        fallback["address"] = address or DEMO_TREE["address"]
        return fallback
