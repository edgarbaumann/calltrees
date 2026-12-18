"use strict";

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const stage = params.get("stage") === "1";
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const staticPreview = location.port === "5500";
let sample = staticPreview || params.get("data") === "sample.json";
let previous = null;
let state = {};
let road = null;
let selectedTree = null;

document.body.classList.toggle("stage", stage);

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function icon(button, name, label) {
  button.querySelector("use").setAttribute("href", "assets/icons.svg#" + name);
  button.setAttribute("aria-label", label);
  button.title = label;
}

function toggleMenu(open) {
  $("navigation").classList.toggle("shown", open);
  $("menu-toggle").setAttribute("aria-expanded", open);
  icon($("menu-toggle"), open ? "close" : "menu", open ? "Close navigation" : "Navigation");
}
$("menu-toggle").onclick = () => toggleMenu(!$("navigation").classList.contains("shown"));
document.addEventListener("click", event => {
  if (!event.target.closest("#data-menu")) $("data-menu").open = false;
  if (!event.target.closest("#menu-toggle")) toggleMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    $("data-menu").open = false;
    toggleMenu(false);
  }
});
document.querySelectorAll("[data-open]").forEach(button => {
  button.onclick = () => $(button.dataset.open).showModal();
});
document.querySelectorAll("dialog").forEach(dialog => {
  dialog.addEventListener("click", event => {
    if (event.target.closest(".close")) dialog.close();
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
});

function syncCallLinks() {
  const target = new URL("talk.html", location.href);
  if (selectedTree) target.searchParams.set("tree", selectedTree.tree_id);
  if (sample) target.searchParams.set("data", "sample.json");
  if (document.documentElement.dataset.theme === "dark") target.hash = "night";
  const label = selectedTree ? "Talk to this tree" : "Talk to a tree";
  document.querySelectorAll('a[href^="talk.html"]').forEach(link => {
    link.setAttribute("href", "talk.html" + target.search + target.hash);
  });
  document.querySelectorAll("[data-call-label]").forEach(node => { node.textContent = label; });
  document.querySelector(".voice").setAttribute("aria-label", label);
}

function setDark(dark) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  syncCallLinks();
  icon($("theme-toggle"), dark ? "sun" : "moon", dark ? "Switch to light mode" : "Switch to dark mode");
}
try { setDark(localStorage.getItem("tree-theme") === "dark"); } catch { setDark(false); }
$("theme-toggle").onclick = () => {
  setDark(document.documentElement.dataset.theme !== "dark");
  try { localStorage.setItem("tree-theme", document.documentElement.dataset.theme); } catch { /* Storage is optional. */ }
};

function syncMode() {
  syncCallLinks();
  const url = new URL(location.href);
  if (sample) url.searchParams.set("data", "sample.json");
  else url.searchParams.delete("data");
  url.searchParams.set("stage", "1");
  $("stage-link").href = url.href;
  $("sample-toggle").textContent = sample ? "Return to live data" : "Preview sample data";
  $("sample-toggle").hidden = staticPreview;
}

function status(online) {
  $("data-menu").classList.toggle("offline", !online);
  $("status-text").textContent = online ? (sample ? "Sample" : "Live") : "Retrying";
  if (stage) {
    const badge = document.querySelector(".stage-status");
    badge.hidden = false;
    badge.textContent = online ? (sample ? "Sample data" : "Live") : "Reconnecting…";
  }
  $("updated").textContent = online
    ? (sample ? "Sample data" : "Updated") + " · " + new Date().toLocaleTimeString("en-GB")
    : "Reconnecting to " + (sample ? "sample data" : "the server") + "…";
}

const GENERA = {
  Fraxinus: "Ash", Acer: "Maple", Tilia: "Lime tree", Platanus: "Plane tree",
  Ginkgo: "Ginkgo", Quercus: "Oak", Aesculus: "Horse chestnut", Celtis: "Hackberry",
  Magnolia: "Magnolia", Prunus: "Cherry tree", Pyrus: "Pear tree", Malus: "Apple tree",
  Styphnolobium: "Pagoda tree", Sophora: "Pagoda tree", Carpinus: "Hornbeam",
  Betula: "Birch", Robinia: "Black locust", Gleditsia: "Honey locust", Ulmus: "Elm",
  Hibiscus: "Hibiscus", Ostrya: "Hop hornbeam", Koelreuteria: "Golden rain tree",
  Populus: "Poplar", Salix: "Willow", Fagus: "Beech", Sorbus: "Rowan",
  Corylus: "Hazel", Liquidambar: "Sweetgum", Crataegus: "Hawthorn",
  Pinus: "Pine", Picea: "Spruce", Abies: "Fir", Larix: "Larch",
  Paulownia: "Empress tree", Catalpa: "Catalpa", Ailanthus: "Tree of heaven",
  Juglans: "Walnut", Morus: "Mulberry", Zelkova: "Zelkova"
};

const specimens = { Fraxinus: "0 0", Acer: "50% 0", Tilia: "100% 0",
  Ginkgo: "0 100%", Quercus: "50% 100%", Hibiscus: "100% 100%" };
const districts = ["", "Innere Stadt", "Leopoldstadt", "Landstraße", "Wieden", "Margareten",
  "Mariahilf", "Neubau", "Josefstadt", "Alsergrund", "Favoriten", "Simmering", "Meidling",
  "Hietzing", "Penzing", "Rudolfsheim-Fünfhaus", "Ottakring", "Hernals", "Währing",
  "Döbling", "Brigittenau", "Floridsdorf", "Donaustadt", "Liesing"];

function species(raw = "") {
  const name = String(raw || "").trim();
  if (/^(nicht bekannt|unbekannt)$/i.test(name)) return { common: "Street tree", latin: "", german: "", genus: "" };
  const [, latin, german = ""] = name.match(/^(.+?)\s*\(([^)]+)\)$/) || [name, name];
  const genus = (latin || "").split(/\s/)[0];
  const common = Object.hasOwn(GENERA, genus) ? GENERA[genus] : genus || "Street tree";
  return { common, latin: latin === common ? "" : latin, german, genus };
}

const hasPoint = obj => Number.isFinite(obj?.lat) && Number.isFinite(obj?.lon);
const point = obj => [obj.lat, obj.lon];

function renderTree(t) {
  $("tree-label").textContent = selectedTree ? "Selected tree" : t?.demo ? "Demo tree" : "Current tree";
  $("tree-id").textContent = t?.tree_id != null ? "#" + t.tree_id : "";
  $("metrics").hidden = !t;
  $("place").hidden = !t;
  const sp = species(t?.species);
  const position = Object.hasOwn(specimens, sp.genus) && specimens[sp.genus];
  $("specimen").classList.toggle("botanical", !!position);
  $("specimen").style.backgroundPosition = position || "";
  $("name").textContent = t ? sp.common : "Ready to talk?";
  $("name").classList.toggle("long", !t || sp.common.length > 10);
  $("latin").textContent = t ? sp.latin : "";
  $("german").textContent = t ? sp.german : "Say a Vienna address during a call to find a tree.";
  $("open-map").title = (districts[Number(t?.district)] || "Vienna") + " · Open in OpenStreetMap";
  $("open-map").href = hasPoint(t)
    ? "https://www.openstreetmap.org/?mlat=" + t.lat + "&mlon=" + t.lon + "#map=18/" + t.lat + "/" + t.lon
    : "https://www.openstreetmap.org/#map=13/48.2082/16.3738";
  if (!t) return;
  const location = [t.street || "Vienna"];
  if (t.district) location.push("District " + t.district);
  if (t.distance_m > 0) location.push(Math.round(t.distance_m) + " m away");
  $("street").textContent = location.join(" · ");
  $("planted").textContent = t.planted || "—";
  $("height").textContent = t.height || "—";
  $("crown").textContent = t.crown || "—";
  $("trunk").textContent = Number.isFinite(t.trunk_cm) ? t.trunk_cm + " cm" : "—";
}

function proof(a) {
  if (!/^https:\/\//i.test(a.tx_url || "")) return el("span", "Pending on Fuji", "pending");
  const hash = a.tx_url.match(/\/tx\/(0x[0-9a-f]{12,})/i)?.[1];
  const link = el("a", "View on Snowtrace ↗", "text-link");
  if (hash) link.textContent = hash.slice(0, 8) + "…" + hash.slice(-4) + " ↗";
  link.href = a.tx_url;
  link.target = "_blank";
  link.rel = "noopener";
  link.title = "View transaction on Avalanche Fuji";
  return link;
}

function renderCertificates(list) {
  $("count").hidden = !list.length;
  $("count").textContent = list.length;
  const certs = stage ? $("stage-cert") : $("certs");
  certs.replaceChildren();
  certs.hidden = false;
  if (!list.length) {
    const empty = el("li", null, "empty");
    empty.append(el("strong", "No adoptions yet"), el("p", "During your call, say “I’d like to adopt you.”"));
    if (!stage) {
      const talk = el("a", $("talk").textContent, "text-link");
      talk.dataset.callLabel = "";
      talk.setAttribute("href", $("talk").getAttribute("href"));
      empty.append(talk);
    }
    if (stage) certs.append(...empty.childNodes);
    else certs.append(empty);
  }
  const companies = new Map();
  const entries = stage ? list.slice(-1) : list.slice().reverse();
  for (const a of entries) {
    const item = el(stage ? "div" : "li", null, "certificate");
    const isRoad = a.kind === "pothole";
    const details = el("div");
    const sponsor = (a.sponsor || "Visitor") + (a.company ? " for " + a.company : "");
    const type = isRoad ? "Rough road" : species(a.species).common;
    details.append(el("small", "Certificate #" + a.certificate_id + (a.time ? " · " + a.time : "")),
      el("strong", sponsor), el("span", [type, a.street].filter(Boolean).join(" · ")));
    const amount = el("div");
    amount.append(el("strong", "€" + a.amount + (stage ? " · play money" : "")), proof(a));
    item.append(details, amount);
    if (previous && !state.adoptions?.some(old => old.certificate_id === a.certificate_id)) item.classList.add("fresh");
    certs.append(item);
    if (a.company && !isRoad) {
      if (!companies.has(a.company)) companies.set(a.company, []);
      companies.get(a.company).push(a);
    }
  }
  const impact = $("impact-root");
  impact.hidden = !companies.size;
  impact.replaceChildren(el("h3", "Company impact proof"));
  for (const [company, records] of companies) {
    const count = new Set(records.map(a => a.tree_id)).size;
    const sum = records.reduce((total, a) => total + Number(a.amount), 0);
    impact.append(el("strong", company + " · €" + +sum.toFixed(2) + " in play money"),
      el("p", "Funds the care of " + count + " Vienna street tree" + (count === 1 ? "" : "s") + " in this simulation."));
    for (const a of records) {
      const row = el("div", species(a.species).common + " · " + a.street + " ");
      row.append(proof(a));
      impact.append(row);
    }
  }
  impact.append(el("p", "The blockchain records the payment, tree number and time. The tree’s condition is unknown.", "hint"));
}

function renderLog(t, list, hole) {
  const log = $("agent");
  log.replaceChildren();
  function step(label, text, adoption) {
    const li = el("li");
    li.append(el("strong", label), document.createTextNode(text));
    if (adoption) li.append(" ", proof(adoption));
    log.append(li);
  }
  if (t?.address) step("Heard address", t.address);
  if (t) step("Vienna tree register", t.demo ? "Using a demo tree." : [species(t.species).common, t.street].filter(Boolean).join(" · "));
  if (hole) step(hole.demo ? "Example rough road" : "OpenStreetMap rough road", hole.street || "Unnamed street");
  for (const a of list.slice(-3).reverse()) step("Certificate #" + a.certificate_id, "Sponsored by " + a.sponsor + ". ", a);
  if (!log.children.length) step("Waiting for a call", "Lookups and adoptions will appear here.");
}

// The profile and certificates work independently of the map CDN and tile service.
let map, treeMarker, markers, currentPoint;
const mapStage = document.querySelector(".map-stage");
const mapDialog = $("large-map");
const vienna = [48.2082, 16.3738];

// A map selection belongs to this page. The agent can keep updating its live tree.
const displayedTree = () => selectedTree || state.current_tree;
let indexWorker, visibleTrees, indexReady = false, viewRequest = 0, searchRequest = 0;
let movingByHand = false, centering = false;
function selectTree(tree, locate = false) {
  closeFinder();
  selectedTree = tree;
  const url = new URL(location.href);
  if (tree) url.searchParams.set("tree", tree.tree_id);
  else url.searchParams.delete("tree");
  history.replaceState(null, "", url);
  syncMode();
  $("selection").hidden = !tree;
  $("follow-live").textContent = sample ? "Reset" : "Back to live";
  if (tree) {
    $("chosen-name").textContent = species(tree.species).common + " · #" + tree.tree_id;
    $("chosen-street").textContent = tree.street || "Vienna";
    if (tree.planted) $("chosen-street").append(el("span", " · Planted " + tree.planted));
  }
  renderTree(displayedTree());
  movingByHand = true;
  drawMap();
  if (locate || !tree) {
    movingByHand = false;
    focusOn(displayedTree());
  } else {
    // Keep the user's zoom and only pan enough to clear the controls.
    revealSelection(!reduce);
  }
}

function revealSelection(animate) {
  map.panInside(point(selectedTree), { paddingTopLeft: [44, 110], paddingBottomRight: [85, mapStage.clientWidth < 610 ? 130 : 95], animate });
}

function queryMap() {
  if (!indexReady || stage || !map.getZoom()) return;
  const b = map.getBounds(), size = map.getSize();
  indexWorker.postMessage({ type: "view", serial: ++viewRequest,
    bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
    width: size.x, height: size.y, zoom: map.getZoom(),
    touch: matchMedia("(pointer: coarse)").matches, selected: Number(displayedTree()?.tree_id) });
}

const countFormat = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
function paintTrees(items) {
  const adoptions = new Map((state.adoptions || []).filter(a => a.kind !== "pothole").map(a => [Number(a.tree_id), a]));
  const fragment = [];
  let anyAdopted = false;
  for (const item of items) {
    const group = item.count > 1;
    const sponsored = !group && adoptions.get(item.tree_id);
    const name = group ? item.count.toLocaleString("en-GB") + " trees" :
      [species(item.species).common, item.street, "#" + item.tree_id].join(" · ");
    const hint = group ? name + (item.ids.length ? " · Choose one" : " · Zoom in") :
      name + (sponsored ? " · Adopted by " + sponsored.sponsor : "");
    const size = item.count >= 100 ? 40 : 30;
    const label = group ? countFormat.format(item.count).toLowerCase() : "";
    const smallGroup = group && item.count < 10 && map.getZoom() >= 17;
    const cls = (group ? " group" : "") + (smallGroup ? " few" : "") +
      (sponsored ? " sponsored" : "") + (size === 40 ? " many" : "");
    const badge = el("span", label);
    if (smallGroup) badge.dataset.count = label;
    const marker = L.marker(point(item), {
      icon: L.divIcon({ className: "tree-choice" + cls, html: badge, iconSize: [size, size] }),
      autoPanOnFocus: false, riseOnHover: true, riseOffset: 300
    });
    marker.bindTooltip(el("span", hint), { direction: "top", offset: [0, -13] });
    marker.on("add", () => marker.getElement().setAttribute("aria-label", hint));
    marker.on("click", event => {
      L.DomEvent.stopPropagation(event);
      if (!group) return selectTree(item);
      if (item.ids.length) {
        openFinder();
        indexWorker.postMessage({ type: "pick", ids: item.ids, serial: ++searchRequest });
      } else {
        movingByHand = true;
        map.setView(point(item), Math.min(21, map.getZoom() + (map.getZoom() >= 18 ? 1 : 2)), { animate: false });
      }
    });
    anyAdopted ||= !!sponsored;
    fragment.push(marker);
  }
  visibleTrees.clearLayers();
  fragment.forEach(marker => marker.addTo(visibleTrees));
  $("adopted-key").hidden = !anyAdopted;
  $("legend").hidden = !anyAdopted && $("road-key").hidden;
}

function resultList(items) {
  const results = $("tree-results");
  results.replaceChildren();
  if (!items.length) results.append(el("p", "No trees found. Try a street name or tree number."));
  for (const tree of items) {
    const button = el("button", species(tree.species).common + " · #" + tree.tree_id);
    button.append(el("small", [tree.street, districts[tree.district]].filter(Boolean).join(" · ")));
    button.onclick = () => selectTree(tree, true);
    results.append(button);
  }
  results.scrollTop = 0;
}

function openFinder() {
  $("tree-finder").hidden = false;
  $("find-trees").setAttribute("aria-expanded", "true");
  $("tree-query").value = "";
  $("tree-results").replaceChildren(el("p", "Try “Hauptallee” or #313023."));
  $("tree-query").focus({ preventScroll: true });
}
function closeFinder() {
  ++searchRequest;
  $("tree-finder").hidden = true;
  $("find-trees").setAttribute("aria-expanded", "false");
}
function searchTrees() {
  const query = $("tree-query").value.trim();
  const serial = ++searchRequest;
  if (!indexReady || query.length < 2) {
    $("tree-results").replaceChildren(el("p", !indexReady ? "Loading the register…" : "Enter at least two characters."));
    return;
  }
  indexWorker.postMessage({ type: "search", serial, query, center: map.getCenter() });
}

function startExplorer() {
  visibleTrees = L.layerGroup().addTo(map);
  map.on("moveend resize", queryMap);
  map.on("dragstart", () => { movingByHand = true; closeFinder(); });
  map.on("zoomstart", () => { if (!centering) movingByHand = true; });
  map.on("click", closeFinder);
  $("follow-live").onclick = () => selectTree(null);
  $("find-trees").onclick = openFinder;
  $("close-finder").onclick = () => { closeFinder(); $("find-trees").focus({ preventScroll: true }); };
  $("tree-query").oninput = searchTrees;
  $("tree-finder").onkeydown = event => {
    if (event.key === "Escape") { event.preventDefault(); $("close-finder").click(); }
    if (event.target === $("tree-query") && event.key === "Enter") $("tree-results").querySelector("button")?.click();
    if (event.target === $("tree-query") && event.key === "ArrowDown") $("tree-results").querySelector("button")?.focus();
  };
  $("all-vienna").onclick = () => {
    movingByHand = true;
    map.fitBounds([[48.12,16.18], [48.33,16.59]], { padding: [12, 12], animate: false });
  };

  function unavailable() {
    indexReady = false;
    $("tree-message").textContent = "Tree register unavailable. Showing live locations only.";
    $("tree-message").hidden = false;
    $("find-trees").hidden = true;
    closeFinder();
    drawMap();
  }
  try {
    indexWorker = new Worker("tree-index.js");
    indexWorker.onerror = unavailable;
    indexWorker.onmessage = ({ data }) => {
      if (data.type === "unavailable") return unavailable();
      if (data.type === "ready") {
        indexReady = true;
        drawMap();
        if (params.get("tree")) indexWorker.postMessage({ type: "pick", ids: [Number(params.get("tree"))], serial: 0 });
        if ($("tree-query").value) searchTrees();
      }
      if (data.type === "view" && data.serial === viewRequest) paintTrees(data.items);
      if (data.type === "pick" && data.serial === 0) {
        if (data.items[0] && !selectedTree) selectTree(data.items[0], true);
      } else if (["search", "pick"].includes(data.type) && data.serial === searchRequest) {
        resultList(data.items);
      }
    };
  } catch { unavailable(); }
}

// One wheel handler for both layouts. Accumulate small trackpad events and
// ignore inertial tails instead of turning every pixel into a full zoom level.
function addWheelZoom() {
  let total = 0, last = 0, lastStep = -Infinity;
  let pageScrollUntil = 0;
  document.addEventListener("wheel", event => {
    if (!mapStage.contains(event.target) && !event.ctrlKey) pageScrollUntil = performance.now() + 160;
  }, { passive: true });
  mapStage.addEventListener("wheel", event => {
    if (!event.deltaY || event.metaKey || !map.getZoom() || event.target.closest("#tree-finder")) return;
    if (!mapDialog.open && !event.ctrlKey && performance.now() < pageScrollUntil) {
      // A page scroll that crosses the map should remain a page scroll.
      pageScrollUntil = performance.now() + 160;
      return;
    }
    event.preventDefault();
    const now = performance.now();
    const unit = event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? 120 : 1;
    const dy = event.deltaY * unit;
    if (now - last > 180 || total * dy < 0) total = 0;
    last = now;
    if (now - lastStep < 95 && Math.abs(dy) < 60) return;
    total += dy;
    const threshold = event.ctrlKey ? 9 : 52;
    if (Math.abs(total) < threshold) return;
    const next = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), map.getZoom() - Math.sign(total)));
    lastStep = now;
    total = 0;
    if (next === map.getZoom()) return;
    movingByHand = true;
    map.stop();
    map.setZoomAround(map.mouseEventToContainerPoint(event), next, { animate: false });
  }, { passive: false });
}

function showMapNotice(show) {
  $("map-note").hidden = !show;
  mapStage.classList.toggle("unavailable", show);
}
function initMap() {
  if (!window.L || map) return;
  map = L.map("map", {
    zoomControl: false, scrollWheelZoom: false, attributionControl: false,
    minZoom: 10, maxZoom: 21, zoomAnimation: false, bounceAtZoomLimits: false,
    maxBounds: [[47.96, 15.94], [48.47, 16.82]], maxBoundsViscosity: 1
  });
  addWheelZoom();
  L.control.attribution({ prefix: false }).addTo(map);
  if (!stage) L.control.zoom({ position: "bottomright" }).addTo(map);
  const attribution = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxNativeZoom: 19, maxZoom: 21, attribution
  });
  let deadline;
  tiles.on("loading", () => {
    clearTimeout(deadline);
    deadline = setTimeout(() => showMapNotice(true), 5500);
  }).on("tileload", () => {
    clearTimeout(deadline);
    showMapNotice(false);
  }).on("load", () => {
    clearTimeout(deadline);
    showMapNotice(!$("map").querySelector(".leaflet-tile-loaded"));
  }).addTo(map);
  markers = L.layerGroup().addTo(map);
  map.on("moveend", updateLegend);
  if (!stage || params.has("tree")) startExplorer();
  drawMap();
  new ResizeObserver(() => map.invalidateSize({ animate: false })).observe($("map"));
}

function focusOn(item) {
  if (!map) return;
  const target = hasPoint(item) ? point(item) : vienna;
  const zoom = hasPoint(item) ? (stage ? 17 : 18) : 13;
  centering = true;
  try { map.setView(target, zoom, { animate: false }); }
  finally { centering = false; }
}

function updateLegend() {
  const visible = item => hasPoint(item) && map.getBounds().contains(point(item));
  const awayFromTree = item => item.tree_id !== displayedTree()?.tree_id;
  if (!indexReady || stage) $("adopted-key").hidden = !(state.adoptions || []).some(a => visible(a) && awayFromTree(a));
  $("road-key").hidden = !visible(road);
  $("legend").hidden = $("adopted-key").hidden && $("road-key").hidden;
}

function drawMap() {
  if (!map) return;
  const t = displayedTree();
  const key = hasPoint(t) ? point(t).join() : "city";
  if (key !== currentPoint && (!movingByHand || stage)) focusOn(t);
  currentPoint = key;
  markers.clearLayers();
  const selected = [];
  for (const a of state.adoptions || []) {
    if (!hasPoint(a) || a.kind === "pothole") continue;
    const label = "#" + a.certificate_id + " · " + a.sponsor + (a.company ? " for " + a.company : "");
    if (hasPoint(t) && a.tree_id === t.tree_id) {
      selected.push(label);
      continue;
    }
    if (indexReady && !stage) continue;
    L.circleMarker(point(a), { radius: 7, weight: 2, color: "#fff", fillColor: "#41886e", fillOpacity: 1 })
      .bindTooltip(el("span", label)).on("click", () => { if (!stage) selectTree(a); }).addTo(markers);
  }
  if (hasPoint(road)) {
    L.circleMarker(point(road), { radius: 8, weight: 2, color: "#fff", fillColor: "#c77519", fillOpacity: 1 })
      .bindTooltip(el("span", "Rough road · " + road.street)).addTo(markers);
  }
  if (hasPoint(t)) {
    if (!treeMarker) {
      const pin = el("div", null, "pin");
      const logo = el("img");
      logo.src = "assets/tree.svg";
      logo.alt = "";
      pin.append(logo);
      treeMarker = L.marker(point(t), {
        icon: L.divIcon({ className: "tree-pin", html: pin, iconSize: [44, 51], iconAnchor: [22, 51] }),
        zIndexOffset: 800, autoPanOnFocus: false
      }).addTo(map);
      treeMarker.on("click", () => {
        if (stage) return;
        if (!selectedTree) selectTree(displayedTree());
        else map.setView(point(selectedTree), Math.min(21, map.getZoom() + 1), { animate: false });
      });
    } else treeMarker.setLatLng(point(t));
    treeMarker.getElement().setAttribute("aria-label", species(t.species).common + " · #" + t.tree_id);
    const label = el("div", species(t.species).common + " · " + t.street);
    selected.forEach(text => label.append(el("div", text)));
    treeMarker.bindTooltip(label, { direction: "top", offset: [0, -60] });
  } else if (treeMarker) {
    treeMarker.remove();
    treeMarker = null;
  }
  updateLegend();
  queryMap();
}

$("center-map").onclick = () => {
  movingByHand = false;
  closeFinder();
  focusOn(displayedTree());
};
$("expand-map").onclick = () => {
  if (mapDialog.open) return mapDialog.close();
  closeFinder();
  mapDialog.append(mapStage);
  icon($("expand-map"), "close", "Close expanded map");
  mapDialog.showModal();
  map?.invalidateSize({ animate: false });
};
mapDialog.onclose = () => {
  const keepSelectionVisible = selectedTree && map?.getBounds().contains(point(selectedTree));
  closeFinder();
  $("map-holder").append(mapStage);
  icon($("expand-map"), "expand", "Expand map");
  map?.invalidateSize({ animate: false });
  if (keepSelectionVisible) revealSelection(false);
  $("expand-map").focus({ preventScroll: true });
};
if (window.L) initMap();
else {
  $("leaflet").addEventListener("load", initMap);
  setTimeout(() => { if (!map) showMapNotice(true); }, 4500);
}

function renderRoad(hole) {
  road = hole;
  $("show-road").hidden = !hasPoint(hole);
  const result = $("pothole-result");
  result.replaceChildren();
  if (!hole) return;
  result.append(el("strong", (hole.demo ? "Example · " : "") + (hole.street || "Unnamed street")),
    el("div", (hole.kind || "Rough surface") + (Number.isFinite(hole.distance_m) ? " · " + hole.distance_m + " m away" : "")),
    el("p", "You can ask the tree to donate play money for this street."));
}
$("show-road").onclick = () => {
  $("roads").close();
  $("explore").scrollIntoView({ block: "center" });
  focusOn(road);
};
$("pothole-form").onsubmit = async event => {
  event.preventDefault();
  const address = $("pothole-address").value.trim();
  if (!address) return;
  const button = event.currentTarget.querySelector("button");
  const source = sample;
  button.disabled = true;
  $("show-road").hidden = true;
  $("pothole-result").textContent = "Checking OpenStreetMap…";
  try {
    let response = await fetch("/api/pothole?address=" + encodeURIComponent(address), { signal: AbortSignal.timeout(6000) });
    if (response.status === 404 || response.status === 405) {
      response = await fetch("/api/find_pothole", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }), signal: AbortSignal.timeout(6000)
      });
    }
    if (!response.ok) throw new Error("Road lookup unavailable");
    const hole = await response.json();
    if (source !== sample) return;
    renderRoad(hole);
    drawMap();
  } catch {
    if (source === sample) $("pothole-result").textContent = "Street lookup is unavailable. Try again on the live server.";
  } finally { button.disabled = false; }
};

// A slow response from an earlier mode must never replace a newer snapshot.
let poll, generation = 0;
async function refresh() {
  const request = ++generation;
  clearTimeout(poll);
  try {
    const response = await fetch(sample ? "sample.json" : "/api/state", {
      cache: "no-store", signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error("State unavailable");
    const data = await response.json();
    if (request !== generation) return;
    const snapshot = JSON.stringify(data);
    if (snapshot !== previous) {
      const items = data.adoptions || [];
      renderTree(selectedTree || data.current_tree);
      renderCertificates(items);
      renderLog(data.current_tree, items, data.current_pothole);
      if (!previous || JSON.stringify(data.current_pothole) !== JSON.stringify(state.current_pothole)) {
        renderRoad(data.current_pothole);
      }
      state = data;
      previous = snapshot;
      drawMap();
    }
    status(true);
  } catch {
    if (request !== generation) return;
    status(false);
    if (!previous) {
      renderTree(selectedTree);
      renderCertificates([]);
      renderLog(null, []);
      state = {};
      renderRoad(null);
      drawMap();
    }
  } finally {
    if (request === generation) poll = setTimeout(refresh, 2000);
  }
}
$("sample-toggle").onclick = () => {
  sample = !sample;
  if (selectedTree) selectTree(null);
  movingByHand = false;
  previous = null;
  $("data-menu").open = false;
  syncMode();
  refresh();
};
syncMode();
refresh();
