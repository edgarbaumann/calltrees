"use strict";

// Keep the full register off the UI thread. Only visible markers and requested
// profiles cross the worker boundary. See tools/build_tree_map.py for the schema.
let points, streets, species, sizes, searchNames;
const byId = new Map();
const normalize = text => text.toLowerCase().replaceAll("ß", "ss").normalize("NFD").replace(/\p{M}/gu, "").replace(/([aou])e/g, "$1");

async function load() {
  const response = await fetch("assets/vienna-trees.json.gz", { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Missing local register");
  const file = await response.blob();
  // Some static servers already apply Content-Encoding to .gz files.
  const compressed = new Uint8Array(await file.slice(0, 1).arrayBuffer())[0] === 31;
  const stream = compressed ? file.stream().pipeThrough(new DecompressionStream("gzip")) : file.stream();
  ({ points, streets, species, sizes } = await new Response(stream).json());
  searchNames = streets.map(normalize);
  for (const row of points) byId.set(row[2], row);
  postMessage({ type: "ready", total: byId.size });
}

function profile(row) {
  const [lat, lon, tree_id, genus, location, district, planted, trunk, height, crown] = row;
  const measure = index => sizes[index] === "nicht bekannt" ? null : sizes[index];
  return { tree_id, lat: lat / 1e6, lon: lon / 1e6, species: species[genus], street: streets[location],
    district: district || null, planted: planted || null, trunk_cm: trunk || null,
    height: measure(height), crown: measure(crown), demo: false };
}

function firstLatitude(south) {
  let lo = 0, hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid][0] < south) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Use a screen-space grid to group overlapping trees. Keep the actual tree
// numbers in small groups so coincident points are selectable even at max zoom.
function group({ bounds, width, height, zoom, selected, touch }) {
  const [west, south, east, north] = bounds.map(n => n * 1e6);
  const gap = zoom < 15 ? 58 : zoom < 17 ? 55 : zoom < 18 ? 49 : zoom < 19 ? 40 : touch ? 35 : 30;
  const sx = width / (east - west) / gap;
  const sy = height / (north - south) / gap;
  const grid = new Map();
  const groups = [];
  for (let i = firstLatitude(south); i < points.length; i++) {
    const row = points[i];
    const [lat, lon, id] = row;
    if (lat > north) break;
    if (lon < west || lon > east || id === selected) continue;
    const x = (lon - west) * sx, y = (lat - south) * sy;
    const key = Math.floor(y) * 65536 + Math.floor(x);
    let match;
    for (let dy = -1; dy <= 1 && !match; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cell = grid.get(key + dy * 65536 + dx);
        if (cell && Math.max(Math.abs(x - cell.x), Math.abs(y - cell.y)) < 1) {
          match = cell;
          break;
        }
      }
    }
    if (!match) {
      match = { x, y, row, count: 0, ids: [], latSum: 0, lonSum: 0 };
      grid.set(key, match);
      groups.push(match);
    }
    match.count++;
    match.latSum += lat;
    match.lonSum += lon;
    if (zoom >= 21) match.ids.push(id);
  }
  return groups.map(({ row, count, ids, latSum, lonSum }) => count === 1 ? profile(row) :
    { lat: latSum / count / 1e6, lon: lonSum / count / 1e6, count, ids });
}

function search(input, center) {
  const query = normalize(input.trim()).replace(/^#/, "");
  if (/^\d+$/.test(query)) return byId.has(+query) ? [profile(byId.get(+query))] : [];
  const matches = new Set();
  searchNames.forEach((name, i) => { if (name.includes(query)) matches.add(i); });
  const result = [];
  // Surface one tree per street first, then offer the nearest individual matches.
  const seen = new Set();
  for (const row of points) {
    if (!matches.has(row[4])) continue;
    const distance = Math.hypot(row[0] / 1e6 - center.lat, (row[1] / 1e6 - center.lng) * .67);
    const name = searchNames[row[4]];
    const rank = name === query ? 0 : name.startsWith(query) ? 1 : 2;
    result.push({ row, score: rank + distance });
  }
  result.sort((a, b) => a.score - b.score);
  const first = [], rest = [];
  for (const { row } of result) {
    if (seen.has(row[4])) rest.push(row);
    else first.push(row);
    seen.add(row[4]);
    if (first.length >= 30) break;
  }
  return first.concat(rest).slice(0, 30).map(profile);
}

onmessage = ({ data }) => {
  const { type, serial } = data;
  if (type === "view") postMessage({ type, serial, items: group(data) });
  if (type === "search") postMessage({ type, serial, items: search(data.query, data.center) });
  if (type === "pick") postMessage({ type, serial, items: data.ids.map(id => byId.get(id)).filter(Boolean).map(profile) });
};
load().catch(() => postMessage({ type: "unavailable" }));
