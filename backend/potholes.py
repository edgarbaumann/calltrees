"""Nearest rough street in Vienna, from OpenStreetMap. No account, no key.

Overpass tags: smoothness=bad|very_bad|horrible and hazard=potholes.
These are chronic rough surfaces mapped by volunteers, not a live pothole report.
If the query fails or is slow, a fixed example in the centre is returned with demo=true.
Data: OpenStreetMap contributors (ODbL).
"""

from __future__ import annotations

import httpx

from backend import trees

OVERPASS_URLS = (
    "https://overpass.openstreetmap.fr/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)
HEADERS = trees.HEADERS
OVERPASS_HEADERS = {"User-Agent": "call-a-tree/0.1"}
TIMEOUT_S = 3.5
SOURCE = "Data: OpenStreetMap contributors (ODbL)"
DEMO = {
    "pothole_id": 4952863,
    "kind": "smoothness:bad",
    "street": "Judengasse",
    "lat": 48.211179,
    "lon": 16.373413,
    "distance_m": 0,
    "demo": True,
    "source": SOURCE,
}


def _point(element: dict) -> tuple[float, float] | None:
    if "lat" in element and "lon" in element:
        return float(element["lat"]), float(element["lon"])
    center = element.get("center") or {}
    if "lat" in center and "lon" in center:
        return float(center["lat"]), float(center["lon"])
    return None


def _kind(tags: dict) -> str:
    if tags.get("hazard") == "potholes":
        return "hazard:potholes"
    smoothness = tags.get("smoothness") or "bad"
    return f"smoothness:{smoothness}"


async def _query(client: httpx.AsyncClient, lat: float, lon: float) -> list[dict]:
    query = (
        f"[out:json][timeout:3];("
        f'way(around:900,{lat},{lon})["smoothness"~"^(bad|very_bad|horrible)$"];'
        f'node(around:900,{lat},{lon})["smoothness"~"^(bad|very_bad|horrible)$"];'
        f'node(around:900,{lat},{lon})["hazard"="potholes"];'
        f");out center 20;"
    )
    last_error: Exception | None = None
    for url in OVERPASS_URLS:
        try:
            resp = await client.post(url, data={"data": query}, headers=OVERPASS_HEADERS)
            resp.raise_for_status()
            if not resp.text.lstrip().startswith("{"):
                raise RuntimeError("overpass did not return json")
            data = resp.json()
            return data.get("elements") or []
        except Exception as exc:
            last_error = exc
    if last_error:
        raise last_error
    return []


def _nearest(elements: list[dict], lat: float, lon: float) -> dict | None:
    best = None
    for element in elements:
        point = _point(element)
        if point is None or not element.get("id"):
            continue
        tags = element.get("tags") or {}
        dist = trees._distance_m(lat, lon, point[0], point[1])
        if best is None or dist < best[0]:
            best = (dist, element, point, tags)
    if best is None:
        return None
    dist, element, point, tags = best
    return {
        "pothole_id": int(element["id"]),
        "kind": _kind(tags),
        "street": tags.get("name") or tags.get("highway") or "",
        "lat": round(point[0], 6),
        "lon": round(point[1], 6),
        "distance_m": dist,
        "demo": False,
        "source": SOURCE,
    }


async def find_pothole(address: str | None = None, lat: float | None = None, lon: float | None = None) -> dict:
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT_S, headers=HEADERS) as client:
            if lat is None or lon is None:
                if not address:
                    raise ValueError("no address")
                point = await trees.geocode(client, trees.normalize_address(address))
                if point is None:
                    raise LookupError("address not found")
                lat, lon = point
            elements = await _query(client, lat, lon)
        found = _nearest(elements, lat, lon)
        if found is None:
            raise LookupError("no rough road nearby")
        found["address"] = address or f"{lat:.5f}, {lon:.5f}"
        return found
    except Exception:
        fallback = dict(DEMO)
        fallback["address"] = address or "Wien"
        return fallback
