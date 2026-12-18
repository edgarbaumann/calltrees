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

DEMO_BATCH = (
    DEMO,
    {
        "pothole_id": 4952871,
        "kind": "smoothness:very_bad",
        "street": "Schönlaterngasse",
        "lat": 48.20969,
        "lon": 16.37652,
        "distance_m": 280,
        "demo": True,
        "source": SOURCE,
    },
    {
        "pothole_id": 4952882,
        "kind": "smoothness:bad",
        "street": "Bäckerstraße",
        "lat": 48.20892,
        "lon": 16.37618,
        "distance_m": 320,
        "demo": True,
        "source": SOURCE,
    },
    {
        "pothole_id": 4952893,
        "kind": "hazard:potholes",
        "street": "Griechengasse",
        "lat": 48.21121,
        "lon": 16.37743,
        "distance_m": 300,
        "demo": True,
        "source": SOURCE,
    },
    {
        "pothole_id": 4952904,
        "kind": "smoothness:bad",
        "street": "Blutgasse",
        "lat": 48.20786,
        "lon": 16.37464,
        "distance_m": 390,
        "demo": True,
        "source": SOURCE,
    },
    {
        "pothole_id": 4952915,
        "kind": "smoothness:very_bad",
        "street": "Spittelberggasse",
        "lat": 48.20265,
        "lon": 16.35472,
        "distance_m": 1520,
        "demo": True,
        "source": SOURCE,
    },
    {
        "pothole_id": 4952926,
        "kind": "hazard:potholes",
        "street": "Argentinierstraße",
        "lat": 48.19552,
        "lon": 16.37288,
        "distance_m": 1740,
        "demo": True,
        "source": SOURCE,
    },
    {
        "pothole_id": 4952937,
        "kind": "smoothness:bad",
        "street": "Gumpendorfer Straße",
        "lat": 48.19661,
        "lon": 16.35324,
        "distance_m": 2100,
        "demo": True,
        "source": SOURCE,
    },
    {
        "pothole_id": 4952948,
        "kind": "smoothness:bad",
        "street": "Naglergasse",
        "lat": 48.20988,
        "lon": 16.36795,
        "distance_m": 430,
        "demo": True,
        "source": SOURCE,
    },
    {
        "pothole_id": 4952959,
        "kind": "hazard:potholes",
        "street": "Sonnenfelsgasse",
        "lat": 48.20935,
        "lon": 16.37521,
        "distance_m": 240,
        "demo": True,
        "source": SOURCE,
    },
)

DEMO_BY_ID = {int(item["pothole_id"]): item for item in DEMO_BATCH}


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


async def find_potholes_batch(address: str | None = None, count: int = 5) -> list[dict]:
    """Return multiple distinct rough road segments near a Vienna address (or city center)."""
    limit = max(1, min(int(count), 20))
    lat, lon = 48.2082, 16.3738
    results: list[dict] = []
    seen_ids: set[int] = set()
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT_S, headers=HEADERS) as client:
            if address and address.strip():
                pt = await trees.geocode(client, trees.normalize_address(address))
                if pt is not None:
                    lat, lon = pt
            elements = await _query(client, lat, lon)
        candidates: list[tuple[int, dict]] = []
        for element in elements:
            pt = _point(element)
            eid = element.get("id")
            if pt is None or not eid:
                continue
            pid = int(eid)
            if pid in seen_ids:
                continue
            seen_ids.add(pid)
            tags = element.get("tags") or {}
            dist = trees._distance_m(lat, lon, pt[0], pt[1])
            candidates.append(
                (
                    dist,
                    {
                        "pothole_id": pid,
                        "kind": _kind(tags),
                        "street": tags.get("name") or tags.get("highway") or "Vienna street",
                        "lat": round(pt[0], 6),
                        "lon": round(pt[1], 6),
                        "distance_m": dist,
                        "demo": False,
                        "source": SOURCE,
                    },
                )
            )
        candidates.sort(key=lambda item: item[0])
        results = [item[1] for item in candidates[:limit]]
    except Exception:
        results = []

    if len(results) < limit:
        for item in DEMO_BATCH:
            if item["pothole_id"] in seen_ids:
                continue
            seen_ids.add(item["pothole_id"])
            copy = dict(item)
            copy["distance_m"] = trees._distance_m(lat, lon, copy["lat"], copy["lon"])
            results.append(copy)
            if len(results) >= limit:
                break
    return results
