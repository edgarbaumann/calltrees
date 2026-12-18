const HEADERS = { "User-Agent": "call-a-tree-hackathon/0.1", Accept: "application/json" };

function distanceM(lat1, lon1, lat2, lon2) {
  const r = 6371000;
  const p1 = lat1 * Math.PI / 180;
  const p2 = lat2 * Math.PI / 180;
  const dp = p2 - p1;
  const dl = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return Math.round(2 * r * Math.asin(Math.sqrt(a)));
}

function pointOf(element) {
  if (element.lat != null && element.lon != null) return [element.lat, element.lon];
  const center = element.center || {};
  if (center.lat != null && center.lon != null) return [center.lat, center.lon];
  return null;
}

module.exports = async (req, res) => {
  const address = String(req.query.address || "Argentinierstraße 20, Wien");
  const demo = {
    pothole_id: 4952863,
    kind: "smoothness:bad",
    street: "Judengasse",
    lat: 48.211179,
    lon: 16.373413,
    distance_m: 0,
    demo: true,
    address,
    source: "Data: OpenStreetMap contributors (ODbL)",
  };
  try {
    const geoUrl = "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=at&q=" + encodeURIComponent(address);
    const geo = await fetch(geoUrl, { headers: HEADERS, signal: AbortSignal.timeout(3500) });
    const hits = await geo.json();
    if (!hits.length) {
      res.status(200).json(demo);
      return;
    }
    const lat = Number(hits[0].lat);
    const lon = Number(hits[0].lon);
    const query = `[out:json][timeout:3];(way(around:900,${lat},${lon})["smoothness"~"^(bad|very_bad|horrible)$"];node(around:900,${lat},${lon})["hazard"="potholes"];);out center 20;`;
    const over = await fetch("https://overpass.openstreetmap.fr/api/interpreter", {
      method: "POST",
      headers: { "User-Agent": "call-a-tree/0.1", Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: "data=" + encodeURIComponent(query),
      signal: AbortSignal.timeout(3500),
    });
    const data = await over.json();
    let best = null;
    for (const element of data.elements || []) {
      const point = pointOf(element);
      if (!point || !element.id) continue;
      const dist = distanceM(lat, lon, point[0], point[1]);
      if (!best || dist < best.dist) best = { dist, element, point };
    }
    if (!best) {
      res.status(200).json(demo);
      return;
    }
    const tags = best.element.tags || {};
    const kind = tags.hazard === "potholes" ? "hazard:potholes" : "smoothness:" + (tags.smoothness || "bad");
    res.status(200).json({
      pothole_id: best.element.id,
      kind,
      street: tags.name || tags.highway || "",
      lat: Math.round(best.point[0] * 1e6) / 1e6,
      lon: Math.round(best.point[1] * 1e6) / 1e6,
      distance_m: best.dist,
      demo: false,
      address,
      source: "Data: OpenStreetMap contributors (ODbL)",
    });
  } catch (err) {
    res.status(200).json(demo);
  }
};
