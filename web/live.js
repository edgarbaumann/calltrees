"use strict";

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const stage = params.get("stage") === "1";
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const staticPreview = location.port === "5500";
let sample = staticPreview || params.get("data") === "sample.json";
let previous = null;
let state = {};
let selectedTree = null;
let currentUser = null;
let accountCertificates = [];
let accountCompanyImpact = null;
let pendingSponsor = null;
let activeSponsor = null;
let registerType = "citizen";
let activeTab = "trees";
let authConfigData = { google_enabled: false, google_client_id: null, setup_url: "" };
let googleGsiLoaded = false;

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
  if (!event.target.closest("#menu-toggle")) toggleMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") toggleMenu(false);
});
document.querySelectorAll("[data-open]").forEach(button => {
  button.onclick = () => $(button.dataset.open)?.showModal();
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
  if (currentUser?.preferred_language && currentUser.preferred_language !== "auto") {
    target.searchParams.set("lang", currentUser.preferred_language);
  }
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
  if (typeof mountGoogleButton === "function") mountGoogleButton();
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
}

function status(online) {
  if (!stage) return;
  const badge = document.querySelector(".stage-status");
  if (!badge) return;
  badge.hidden = false;
  badge.textContent = online ? (sample ? "Sample data" : "Live") : "Reconnecting…";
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
const lngLat = obj => [obj.lon, obj.lat];

// Curated real Vienna trees (verified from ogdwien:BAUMKATOGD / vienna-trees.json.gz)
const FEATURED_TREES = {
  5596: { tree_id: 5596, street: "Kärntner Ring", species: "Platanus x acerifolia (Ahornblättrige Platane)", district: 1, planted: 1867, trunk_cm: 385, height: "26-30 m", crown: ">21 m", lat: 48.201614, lon: 16.373492, demo: false },
  39940: { tree_id: 39940, street: "Hauptallee", species: "Aesculus hippocastanum (Rosskastanie)", district: 2, planted: 1855, trunk_cm: 239, height: "16-20 m", crown: "7-9 m", lat: 48.20851, lon: 16.408484, demo: false },
  313023: { tree_id: 313023, street: "Argentinierstraße", species: "Fraxinus ornus 'Obelisk' (Säulenblumenesche)", district: 4, planted: 2018, trunk_cm: 25, height: "0-5 m", crown: "0-3 m", lat: 48.195123, lon: 16.373031, demo: false },
  303658: { tree_id: 303658, street: "Südportalstraße", species: "Ginkgo biloba 'Autumn Gold' (Fächerblattbaum)", district: 2, planted: 2013, trunk_cm: 49, height: "0-5 m", crown: "0-3 m", lat: 48.213227, lon: 16.407238, demo: false }
};

function syncSitePills() {
  const activeId = selectedTree ? String(selectedTree.tree_id) : null;
  document.querySelectorAll(".site-pill").forEach(btn => {
    const isLive = btn.dataset.site === "live";
    const active = isLive ? !activeId : btn.dataset.siteId === activeId;
    btn.setAttribute("aria-pressed", String(active));
  });
}

function renderTree(t, adoptions = state.adoptions || []) {
  $("tree-label").textContent = selectedTree ? "Selected tree" : t?.demo ? "Demo tree" : "Current tree";
  $("tree-id").textContent = t?.tree_id != null ? "#" + t.tree_id : "";
  $("metrics").hidden = !t;
  $("place").hidden = !t;
  if ($("profile-foot")) $("profile-foot").hidden = !t;
  if ($("tree-intel-bar")) {
    $("tree-intel-bar").hidden = !t;
    if (String(t?.tree_id || "") !== $("tree-intel-bar").dataset.treeId) {
      $("tree-intel-bar").dataset.treeId = String(t?.tree_id || "");
      $("tree-intel-output").hidden = true;
      $("tree-intel-output").replaceChildren();
    }
  }
  if ($("sponsor-tree-btn")) $("sponsor-tree-btn").disabled = !t?.tree_id;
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
  const tags = $("tree-tags");
  if (tags) {
    tags.replaceChildren();
    tags.hidden = !t;
  }
  syncSitePills();
  if (!t) return;
  const location = [t.street || "Vienna"];
  if (t.district) location.push("District " + t.district);
  if (t.distance_m > 0) location.push(Math.round(t.distance_m) + " m away");
  $("street").textContent = location.join(" · ");
  $("planted").textContent = t.planted || "—";
  $("height").textContent = t.height || "—";
  $("crown").textContent = t.crown || "—";
  $("trunk").textContent = Number.isFinite(t.trunk_cm) ? t.trunk_cm + " cm" : "—";
  if (tags) {
    const distName = districts[Number(t.district)];
    if (distName) tags.append(el("span", distName, "meta-tag"));
    const yr = Number(t.planted);
    if (yr > 1700 && yr <= new Date().getFullYear()) {
      const age = new Date().getFullYear() - yr;
      const ageText = age <= 4 ? "Young tree · 4-yr hand care" : age >= 100 ? "Historic · " + age + " yrs" : age + " years old";
      tags.append(el("span", ageText, "meta-tag"));
    }
    const matched = (adoptions || []).filter(a => a.kind !== "pothole" && Number(a.tree_id) === Number(t.tree_id));
    if (matched.length) {
      const sum = matched.reduce((acc, a) => acc + (Number(a.amount) || 0), 0);
      const badge = el("button", "Adopted · €" + +sum.toFixed(2), "meta-tag meta-adopted");
      badge.type = "button";
      badge.onclick = () => openAccountDialog();
      tags.append(badge);
    }
    tags.hidden = !tags.children.length;
  }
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
  const treeCerts = (list || []).filter(a => a.kind !== "pothole");
  const statCerts = $("stat-certs");
  const statCertsSub = $("stat-certs-sub");
  if (statCerts) {
    const mine = currentUser ? accountCertificates : treeCerts;
    const total = mine.reduce((acc, a) => acc + (Number(a.amount) || 0), 0);
    statCerts.textContent = mine.length ? mine.length + " · €" + +total.toFixed(2) : "0";
    if (statCertsSub) {
      statCertsSub.textContent = currentUser
        ? (mine.length ? "In your account · Avalanche Fuji" : "Sponsor a tree to add a proof")
        : "Sign in to view your certificates";
    }
  }
  if (!stage) return;
  const certs = $("stage-cert");
  certs.replaceChildren();
  certs.hidden = false;
  if (!treeCerts.length) {
    certs.append(el("strong", "No adoptions yet"), el("p", "During your call, say “I’d like to adopt you.”"));
    return;
  }
  const a = treeCerts[treeCerts.length - 1];
  const item = el("div", null, "certificate");
  const details = el("div");
  const sponsor = (a.sponsor || "Visitor") + (a.company ? " for " + a.company : "");
  details.append(
    el("small", "Certificate #" + a.certificate_id + (a.time ? " · " + a.time : "")),
    el("strong", sponsor),
    el("span", [species(a.species).common, a.street].filter(Boolean).join(" · "))
  );
  const amount = el("div");
  amount.append(el("strong", "€" + a.amount + " · Avalanche Fuji"), proof(a));
  item.append(details, amount);
  certs.append(item);
}

// The profile and certificates work independently of the map CDN and tile service.
let map, mapReady = false, hoverPopup, treeMarker, currentPoint;
let overlayMarkers = [];
let is3D = true;
let THREE = null;
const renderedTreeItems = new Map();
let lastTreesGeoJSON = { type: "FeatureCollection", features: [] };
const threeState = {
  visible: true,
  lngLat: null,
  treeKey: null,
  scene: null,
  camera: null,
  renderer: null,
  treeGroup: null,
  canopyGroup: null,
  ringMesh: null,
  layerAdded: false
};
const mapStage = document.querySelector(".map-stage");
const mapDialog = $("large-map");
const vienna = [16.3738, 48.2082];
const DEFAULT_PITCH = 58;
const DEFAULT_BEARING = -22;

function parseMetricMeters(raw, fallback) {
  const nums = String(raw || "").match(/\d+(?:[.,]\d+)?/g);
  if (!nums || !nums.length) return fallback;
  const vals = nums.map(n => Number(n.replace(",", "."))).filter(Number.isFinite);
  if (!vals.length) return fallback;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function treePalette(genus) {
  if (genus === "Ginkgo") return [0xc28a1d, 0xdba531, 0xebc254];
  if (["Prunus", "Magnolia", "Hibiscus", "Malus"].includes(genus)) return [0x2a764b, 0x459966, 0xe29fb2];
  if (genus === "Acer") return [0x1d643d, 0x36854d, 0x64ad57];
  return [0x165235, 0x28784c, 0x489e62];
}

function disposeObject(obj) {
  if (!obj) return;
  obj.traverse(child => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
      else child.material.dispose();
    }
  });
}

function buildThreeTree(t) {
  if (!THREE || !threeState.scene) return;
  if (threeState.treeGroup) {
    threeState.scene.remove(threeState.treeGroup);
    disposeObject(threeState.treeGroup);
    threeState.treeGroup = null;
    threeState.canopyGroup = null;
    threeState.ringMesh = null;
  }
  if (!hasPoint(t)) return;

  const sp = species(t.species);
  const colors = treePalette(sp.genus);
  const rawHeight = parseMetricMeters(t.height, 8);
  const rawCrown = parseMetricMeters(t.crown, 4);
  const totalHeight = Math.max(7.5, Math.min(26, rawHeight * 1.15 + 3.2));
  const crownRadius = Math.max(2.7, Math.min(9.5, rawCrown * 0.72 + 1.4));
  const trunkRadius = Number.isFinite(t.trunk_cm)
    ? Math.max(0.32, Math.min(1.05, (t.trunk_cm / 100 / Math.PI) * 2.2))
    : Math.max(0.36, crownRadius * 0.14);
  const trunkHeight = totalHeight * 0.48;

  const group = new THREE.Group();

  // Warm golden ground beacon ring + soft glow disc
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf9bc41, transparent: true, opacity: 0.85, side: THREE.DoubleSide
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(crownRadius * 0.78, crownRadius * 1.06, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.22;
  group.add(ring);

  const discMat = new THREE.MeshBasicMaterial({
    color: 0xf9bc41, transparent: true, opacity: 0.22, side: THREE.DoubleSide
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(crownRadius * 0.78, 36), discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.16;
  group.add(disc);

  // Sculpted trunk + root flare + two primary branches
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x5c3e28, roughness: 0.92, metalness: 0.02, flatShading: true, side: THREE.DoubleSide
  });
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(trunkRadius * 0.62, trunkRadius * 1.28, trunkHeight, 10),
    barkMat
  );
  trunk.position.y = trunkHeight / 2;
  group.add(trunk);

  const limbGeo = new THREE.CylinderGeometry(trunkRadius * 0.28, trunkRadius * 0.48, trunkHeight * 0.45, 7);
  const limb1 = new THREE.Mesh(limbGeo, barkMat);
  limb1.position.set(trunkRadius * 0.9, trunkHeight * 0.82, trunkRadius * 0.3);
  limb1.rotation.z = -0.48;
  group.add(limb1);

  const limb2 = new THREE.Mesh(limbGeo, barkMat);
  limb2.position.set(-trunkRadius * 0.8, trunkHeight * 0.78, -trunkRadius * 0.4);
  limb2.rotation.z = 0.44;
  limb2.rotation.x = -0.25;
  group.add(limb2);

  // Layered botanical canopy (handcrafted architectural low-poly aesthetic)
  const canopy = new THREE.Group();
  canopy.position.y = trunkHeight;
  const lobes = [
    { x: 0, y: crownRadius * 0.68, z: 0, r: crownRadius * 0.92, c: colors[1], sy: 1.04 },
    { x: crownRadius * 0.48, y: crownRadius * 0.36, z: crownRadius * 0.26, r: crownRadius * 0.66, c: colors[0], sy: 0.94 },
    { x: -crownRadius * 0.5, y: crownRadius * 0.42, z: crownRadius * 0.2, r: crownRadius * 0.64, c: colors[2], sy: 0.96 },
    { x: crownRadius * 0.14, y: crownRadius * 0.32, z: -crownRadius * 0.5, r: crownRadius * 0.62, c: colors[0], sy: 0.92 },
    { x: -crownRadius * 0.12, y: crownRadius * 1.12, z: -crownRadius * 0.08, r: crownRadius * 0.58, c: colors[2], sy: 0.98 }
  ];
  for (const lobe of lobes) {
    const mat = new THREE.MeshStandardMaterial({
      color: lobe.c, roughness: 0.78, metalness: 0.02, flatShading: true, side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(lobe.r, 1), mat);
    mesh.position.set(lobe.x, lobe.y, lobe.z);
    mesh.scale.set(1, lobe.sy, 1);
    canopy.add(mesh);
  }
  group.add(canopy);

  threeState.scene.add(group);
  threeState.treeGroup = group;
  threeState.canopyGroup = canopy;
  threeState.ringMesh = ring;
}

function updateThreeTree(t) {
  if (!hasPoint(t)) {
    threeState.lngLat = null;
    threeState.treeKey = null;
    if (threeState.treeGroup && threeState.scene) {
      threeState.scene.remove(threeState.treeGroup);
      disposeObject(threeState.treeGroup);
      threeState.treeGroup = null;
      threeState.canopyGroup = null;
      threeState.ringMesh = null;
    }
    map?.triggerRepaint();
    return;
  }
  threeState.lngLat = lngLat(t);
  const nextKey = [t.tree_id, t.species, t.height, t.crown, t.trunk_cm].join("|");
  if (nextKey !== threeState.treeKey) {
    threeState.treeKey = nextKey;
    buildThreeTree(t);
  }
  map?.triggerRepaint();
}

function attachThreeLayer() {
  if (!map || !THREE || threeState.layerAdded) return;
  const customLayer = {
    id: "three-hero-tree",
    type: "custom",
    renderingMode: "3d",
    onAdd(mapInstance, gl) {
      threeState.camera = new THREE.Camera();
      threeState.scene = new THREE.Scene();

      const ambient = new THREE.AmbientLight(0xfff9ec, 1.35);
      const sun = new THREE.DirectionalLight(0xfff6dd, 1.8);
      sun.position.set(40, 90, 60);
      const fill = new THREE.DirectionalLight(0xbbe0cc, 0.75);
      fill.position.set(-50, 35, -40);
      threeState.scene.add(ambient, sun, fill);

      threeState.renderer = new THREE.WebGLRenderer({
        canvas: mapInstance.getCanvas(),
        context: gl,
        antialias: true
      });
      threeState.renderer.autoClear = false;
      threeState.treeKey = null;
      updateThreeTree(displayedTree());
    },
    render(gl, args) {
      if (!threeState.visible || !threeState.lngLat || !threeState.treeGroup) return;
      const raw = (args && args.defaultProjectionData && args.defaultProjectionData.mainMatrix) || args;
      if (!raw) return;

      const mc = maplibregl.MercatorCoordinate.fromLngLat(threeState.lngLat, 0);
      const scale = mc.meterInMercatorCoordinateUnits();
      const modelMatrix = new THREE.Matrix4()
        .makeTranslation(mc.x, mc.y, mc.z)
        .scale(new THREE.Vector3(scale, -scale, scale))
        .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));

      threeState.camera.projectionMatrix = new THREE.Matrix4().fromArray(raw).multiply(modelMatrix);
      threeState.renderer.resetState();
      threeState.renderer.render(threeState.scene, threeState.camera);
    }
  };
  try {
    map.addLayer(customLayer);
    threeState.layerAdded = true;
  } catch (err) {
    console.error("Three.js layer skipped:", err);
  }
}

function showTip(coords, node) {
  if (!map || !hoverPopup) return;
  hoverPopup.setLngLat(coords).setDOMContent(node).addTo(map);
}
function hideTip() {
  if (hoverPopup) hoverPopup.remove();
}

function applyExtrusionVisibility() {
  if (!map || !mapReady) return;
  const vis = is3D ? "visible" : "none";
  const layers = map.getStyle()?.layers || [];
  for (const layer of layers) {
    if (layer.type === "fill-extrusion") {
      try { map.setLayoutProperty(layer.id, "visibility", vis); } catch { /* ignore */ }
    }
  }
}

function syncModeButtons() {
  const b2 = $("mode-2d"), b3 = $("mode-3d");
  if (b2) b2.setAttribute("aria-pressed", String(!is3D));
  if (b3) b3.setAttribute("aria-pressed", String(is3D));
  mapStage.classList.toggle("is-2d", !is3D);
}

function setViewMode(enable3D, animate = true) {
  is3D = !!enable3D;
  threeState.visible = is3D;
  syncModeButtons();
  applyExtrusionVisibility();
  if (!map) return;
  movingByHand = true;
  centering = true;
  try {
    const opts = {
      pitch: is3D ? DEFAULT_PITCH : 0,
      bearing: is3D ? (Math.abs(map.getBearing()) < 1 ? DEFAULT_BEARING : map.getBearing()) : 0,
      duration: animate && !reduce ? 520 : 0
    };
    map.easeTo(opts);
  } finally {
    centering = false;
  }
  map.triggerRepaint();
}

// A map selection belongs to this page. The agent can keep updating its live tree.
const displayedTree = () => selectedTree || state.current_tree;
let indexWorker, indexReady = false, viewRequest = 0, searchRequest = 0;
let movingByHand = false, centering = false;
let queryTimer = null, lastQueryAt = 0;
function selectTree(tree, locate = false) {
  closeFinder();
  hideTip();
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
    revealSelection(!reduce);
  }
}

function revealSelection(animate) {
  if (!map || !hasPoint(selectedTree)) return;
  const pt = map.project(lngLat(selectedTree));
  const rect = map.getContainer().getBoundingClientRect();
  const bottomPad = mapStage.clientWidth < 610 ? 130 : 95;
  const clear = pt.x > 64 && pt.x < rect.width - 90 && pt.y > 110 && pt.y < rect.height - bottomPad;
  if (!clear) {
    map.easeTo({ center: lngLat(selectedTree), duration: animate ? 420 : 0 });
  }
}

function queryMap() {
  if (!indexReady || stage || !map || !map.getZoom()) return;
  lastQueryAt = performance.now();
  const b = map.getBounds();
  const rect = map.getContainer().getBoundingClientRect();
  indexWorker.postMessage({ type: "view", serial: ++viewRequest,
    bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
    width: rect.width || 600, height: rect.height || 400, zoom: map.getZoom(),
    touch: matchMedia("(pointer: coarse)").matches, selected: Number(displayedTree()?.tree_id) });
}

function scheduleQueryMap() {
  if (!indexReady || stage || !map) return;
  const wait = 110 - (performance.now() - lastQueryAt);
  if (wait <= 0) {
    clearTimeout(queryTimer);
    queryTimer = null;
    queryMap();
  } else if (!queryTimer) {
    queryTimer = setTimeout(() => {
      queryTimer = null;
      queryMap();
    }, wait);
  }
}

const countFormat = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
function setupTreeLayers() {
  if (!map || map.getSource("vienna-trees")) return;
  map.addSource("vienna-trees", { type: "geojson", data: lastTreesGeoJSON });

  map.addLayer({
    id: "trees-points",
    type: "circle",
    source: "vienna-trees",
    filter: ["!", ["get", "isGroup"]],
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 4.5, 16, 7.5, 18, 10, 20, 12],
      "circle-color": ["case", ["get", "sponsored"], "#9e621f", "#2f854d"],
      "circle-stroke-width": 2,
      "circle-stroke-color": ["case", ["get", "sponsored"], "#fff6cc", "#ffffff"]
    }
  });

  map.addLayer({
    id: "trees-clusters",
    type: "circle",
    source: "vienna-trees",
    filter: ["get", "isGroup"],
    paint: {
      "circle-radius": ["step", ["get", "count"], 13, 10, 15, 100, 19, 1000, 22],
      "circle-color": "#146043",
      "circle-stroke-width": 2.5,
      "circle-stroke-color": "#ffffff"
    }
  });

  map.addLayer({
    id: "trees-cluster-labels",
    type: "symbol",
    source: "vienna-trees",
    filter: ["get", "isGroup"],
    layout: {
      "text-field": ["get", "label"],
      "text-size": 12,
      "text-font": ["Noto Sans Bold"],
      "text-allow-overlap": true,
      "text-ignore-placement": true
    },
    paint: {
      "text-color": "#ffffff"
    }
  });

  const interactiveLayers = ["trees-points", "trees-clusters"];
  for (const layerId of interactiveLayers) {
    map.on("mouseenter", layerId, () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", layerId, () => { map.getCanvas().style.cursor = ""; hideTip(); });
    map.on("mousemove", layerId, e => {
      const f = e.features?.[0];
      if (!f) return;
      showTip(f.geometry.coordinates, el("span", f.properties.hint || ""));
    });
    map.on("click", layerId, e => {
      const f = e.features?.[0];
      if (!f) return;
      const item = renderedTreeItems.get(Number(f.properties.idx));
      if (!item) return;
      hideTip();
      if (!(item.count > 1)) return selectTree(item);
      if (item.ids && item.ids.length) {
        openFinder();
        indexWorker.postMessage({ type: "pick", ids: item.ids, serial: ++searchRequest });
      } else {
        movingByHand = true;
        map.easeTo({
          center: lngLat(item),
          zoom: Math.min(20.5, map.getZoom() + (map.getZoom() >= 18 ? 1 : 2)),
          duration: reduce ? 0 : 420
        });
      }
    });
  }
}

function paintTrees(items) {
  const adoptions = new Map((state.adoptions || []).filter(a => a.kind !== "pothole").map(a => [Number(a.tree_id), a]));
  renderedTreeItems.clear();
  const features = [];
  let anyAdopted = false;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const group = item.count > 1;
    const sponsored = !group && adoptions.get(item.tree_id);
    const name = group ? item.count.toLocaleString("en-GB") + " trees" :
      [species(item.species).common, item.street, "#" + item.tree_id].join(" · ");
    const hint = group ? name + (item.ids?.length ? " · Choose one" : " · Zoom in") :
      name + (sponsored ? " · Adopted by " + sponsored.sponsor : "");
    const label = group ? countFormat.format(item.count).toLowerCase() : "";
    renderedTreeItems.set(i, item);
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: lngLat(item) },
      properties: { idx: i, isGroup: group, count: item.count || 1, label, sponsored: !!sponsored, hint }
    });
    anyAdopted ||= !!sponsored;
  }
  lastTreesGeoJSON = { type: "FeatureCollection", features };
  const src = map && mapReady ? map.getSource("vienna-trees") : null;
  if (src) src.setData(lastTreesGeoJSON);
  $("adopted-key").hidden = !anyAdopted;
  $("legend").hidden = !anyAdopted;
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
  const c = map ? map.getCenter() : { lat: 48.2082, lng: 16.3738 };
  indexWorker.postMessage({ type: "search", serial, query, center: { lat: c.lat, lng: c.lng } });
}

function bootTreeWorker() {
  if (indexWorker || (stage && !params.has("tree"))) return;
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
        if (data.total && $("stat-indexed")) $("stat-indexed").textContent = data.total.toLocaleString("en-GB");
        if (map && mapReady) {
          drawMap();
          queryMap();
        }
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

function startExplorer() {
  map.on("move", scheduleQueryMap);
  map.on("moveend", queryMap);
  map.on("resize", queryMap);
  map.on("dragstart", () => { movingByHand = true; closeFinder(); hideTip(); });
  map.on("rotatestart", () => { if (!centering) movingByHand = true; closeFinder(); hideTip(); });
  map.on("pitchstart", () => { if (!centering) movingByHand = true; });
  map.on("zoomstart", () => { if (!centering) movingByHand = true; });
  map.on("click", e => {
    const hits = mapReady && map.getLayer("trees-points")
      ? map.queryRenderedFeatures(e.point, { layers: ["trees-points", "trees-clusters"] })
      : [];
    if (!hits.length) { closeFinder(); hideTip(); }
  });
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
    map.fitBounds([[16.18, 48.12], [16.59, 48.33]], {
      padding: 20, pitch: is3D ? 36 : 0, bearing: 0, duration: reduce ? 0 : 700
    });
  };
  document.querySelectorAll(".site-pill").forEach(btn => {
    btn.onclick = () => {
      if (btn.dataset.site === "live") {
        selectTree(null);
      } else {
        const tree = FEATURED_TREES[Number(btn.dataset.siteId)];
        if (tree) selectTree(tree, true);
      }
    };
  });
  bootTreeWorker();
}

function showMapNotice(show) {
  $("map-note").hidden = !show;
  mapStage.classList.toggle("unavailable", show);
}

async function initMap() {
  if (!window.maplibregl || map) return;
  try {
    map = new maplibregl.Map({
      container: "map",
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: vienna,
      zoom: 15.8,
      pitch: is3D ? DEFAULT_PITCH : 0,
      bearing: is3D ? DEFAULT_BEARING : 0,
      minZoom: 10,
      maxZoom: 20.5,
      maxPitch: 75,
      dragRotate: true,
      pitchWithRotate: true,
      touchZoomRotate: true,
      touchPitch: true,
      attributionControl: false,
      canvasContextAttributes: { antialias: true }
    });
  } catch (err) {
    console.error("MapLibre init failed:", err);
    showMapNotice(true);
    return;
  }

  hoverPopup = new maplibregl.Popup({
    closeButton: false, closeOnClick: false, offset: 18, className: "tree-tip"
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
  if (!stage) map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
  syncModeButtons();

  let deadline = setTimeout(() => { if (!mapReady) showMapNotice(true); }, 8000);
  map.on("load", async () => {
    clearTimeout(deadline);
    mapReady = true;
    showMapNotice(false);
    applyExtrusionVisibility();
    setupTreeLayers();
    queryMap();
    try {
      THREE = await import("three");
      attachThreeLayer();
    } catch (err) {
      console.error("Three.js CDN unavailable – continuing with 3D buildings:", err);
    }
    drawMap();
  });
  map.on("error", () => {
    if (!mapReady) showMapNotice(true);
  });
  map.on("moveend", updateLegend);
  map.on("pitchend", () => {
    const tilted = map.getPitch() > 8;
    if (tilted !== is3D) {
      is3D = tilted;
      threeState.visible = is3D;
      syncModeButtons();
      applyExtrusionVisibility();
      map.triggerRepaint();
    }
  });

  if (!stage || params.has("tree")) startExplorer();
  drawMap();
  new ResizeObserver(() => map?.resize()).observe($("map"));
}

function focusOn(item) {
  if (!map) return;
  const target = hasPoint(item) ? lngLat(item) : vienna;
  const zoom = hasPoint(item) ? (stage ? 17.5 : 18.0) : 13.5;
  const pitch = is3D ? (hasPoint(item) ? 58 : 42) : 0;
  const bearing = is3D ? (Math.abs(map.getBearing()) < 1 ? DEFAULT_BEARING : map.getBearing()) : 0;
  centering = true;
  try {
    if (reduce || !mapReady) map.jumpTo({ center: target, zoom, pitch, bearing });
    else map.flyTo({ center: target, zoom, pitch, bearing, duration: 1050, essential: true });
  } finally {
    centering = false;
  }
}

function updateLegend() {
  if (!map) return;
  const bounds = map.getBounds();
  const visible = item => hasPoint(item) && bounds.contains(lngLat(item));
  const awayFromTree = item => item.tree_id !== displayedTree()?.tree_id;
  if (!indexReady || stage) $("adopted-key").hidden = !(state.adoptions || []).some(a => a.kind !== "pothole" && visible(a) && awayFromTree(a));
  $("legend").hidden = $("adopted-key").hidden;
}

function clearOverlayMarkers() {
  for (const m of overlayMarkers) m.remove();
  overlayMarkers = [];
}

function drawMap() {
  if (!map) return;
  const t = displayedTree();
  const key = hasPoint(t) ? lngLat(t).join() : "city";
  if (key !== currentPoint && (!movingByHand || stage)) focusOn(t);
  currentPoint = key;

  updateThreeTree(t);
  clearOverlayMarkers();

  const selected = [];
  for (const a of state.adoptions || []) {
    if (!hasPoint(a) || a.kind === "pothole") continue;
    const label = "#" + a.certificate_id + " · " + a.sponsor + (a.company ? " for " + a.company : "");
    if (hasPoint(t) && a.tree_id === t.tree_id) {
      selected.push(label);
      continue;
    }
    if (indexReady && !stage) continue;
    const dot = el("button", null, "map-dot adopted");
    dot.type = "button";
    dot.setAttribute("aria-label", label);
    const coords = lngLat(a);
    dot.addEventListener("mouseenter", () => showTip(coords, el("span", label)));
    dot.addEventListener("mouseleave", hideTip);
    dot.addEventListener("click", event => {
      event.stopPropagation();
      if (!stage) selectTree(a);
    });
    overlayMarkers.push(new maplibregl.Marker({ element: dot, anchor: "center" }).setLngLat(coords).addTo(map));
  }

  if (hasPoint(t)) {
    const coords = lngLat(t);
    const tipLabel = el("div", species(t.species).common + " · " + (t.street || "Vienna"));
    selected.forEach(text => tipLabel.append(el("div", text)));
    if (!treeMarker) {
      const wrap = el("div", null, "tree-pin");
      const pin = el("div", null, "pin");
      const logo = el("img");
      logo.src = "assets/tree.svg";
      logo.alt = "";
      pin.append(logo);
      wrap.append(pin);
      wrap.addEventListener("click", event => {
        event.stopPropagation();
        if (stage) return;
        if (!selectedTree) selectTree(displayedTree());
        else map.easeTo({ center: lngLat(selectedTree), zoom: Math.min(20.5, map.getZoom() + 1), duration: reduce ? 0 : 400 });
      });
      treeMarker = new maplibregl.Marker({ element: wrap, anchor: "bottom", offset: [0, -6] }).setLngLat(coords).addTo(map);
    } else {
      treeMarker.setLngLat(coords);
    }
    const elem = treeMarker.getElement();
    elem.setAttribute("aria-label", species(t.species).common + " · #" + t.tree_id);
    elem.onmouseenter = () => showTip(coords, tipLabel.cloneNode(true));
    elem.onmouseleave = hideTip;
  } else if (treeMarker) {
    treeMarker.remove();
    treeMarker = null;
  }
  updateLegend();
  queryMap();
}

$("mode-2d").onclick = () => setViewMode(false, true);
$("mode-3d").onclick = () => setViewMode(true, true);
$("rotate-left").onclick = () => {
  if (!map) return;
  movingByHand = true;
  map.easeTo({ bearing: map.getBearing() - 45, duration: reduce ? 0 : 420 });
};
$("rotate-right").onclick = () => {
  if (!map) return;
  movingByHand = true;
  map.easeTo({ bearing: map.getBearing() + 45, duration: reduce ? 0 : 420 });
};
$("center-map").onclick = () => {
  movingByHand = false;
  closeFinder();
  focusOn(displayedTree());
};
function syncMapSize() {
  if (!map) return;
  map.resize();
  requestAnimationFrame(() => {
    map?.resize();
    queryMap();
    map?.triggerRepaint();
  });
  setTimeout(() => {
    map?.resize();
    queryMap();
    map?.triggerRepaint();
  }, 180);
}
$("expand-map").onclick = () => {
  if (mapDialog.open) return mapDialog.close();
  closeFinder();
  hideTip();
  mapDialog.append(mapStage);
  icon($("expand-map"), "close", "Exit fullscreen map");
  mapDialog.showModal();
  syncMapSize();
};
mapDialog.onclose = () => {
  const keepSelectionVisible = selectedTree && map?.getBounds().contains(lngLat(selectedTree));
  closeFinder();
  hideTip();
  $("map-holder").append(mapStage);
  icon($("expand-map"), "expand", "Fullscreen map");
  syncMapSize();
  if (keepSelectionVisible) revealSelection(false);
  $("expand-map").focus({ preventScroll: true });
};
bootTreeWorker();
if (window.maplibregl) initMap();
else {
  $("maplibre").addEventListener("load", initMap);
  $("maplibre").addEventListener("error", () => showMapNotice(true));
  setTimeout(() => { if (!map) showMapNotice(true); }, 5500);
}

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
      const items = (data.adoptions || []).filter(a => a.kind !== "pothole");
      renderTree(selectedTree || data.current_tree, items);
      renderCertificates(items);
      state = { ...data, adoptions: items };
      previous = snapshot;
      drawMap();
      refreshCompanies();
      if (currentUser) fetchAccountCertificates();
    }
    status(true);
  } catch {
    if (request !== generation) return;
    status(false);
    if (!previous) {
      renderTree(selectedTree);
      renderCertificates([]);
      state = {};
      drawMap();
    }
  } finally {
    if (request === generation) poll = setTimeout(refresh, 3000);
  }
}
syncMode();
refresh();

/* ── Authentication & User Account Certificates ───────────────────────────── */

function showAuthError(msg) {
  const box = $("auth-error");
  box.textContent = msg || "";
  box.hidden = !msg;
}

function setAuthTab(mode) {
  const isRegister = mode === "register";
  $("tab-login").classList.toggle("active", !isRegister);
  $("tab-login").setAttribute("aria-selected", String(!isRegister));
  $("tab-register").classList.toggle("active", isRegister);
  $("tab-register").setAttribute("aria-selected", String(isRegister));
  $("login-form").hidden = isRegister;
  $("register-form").hidden = !isRegister;
  showAuthError("");
}

function setRegisterType(type) {
  registerType = type === "company" ? "company" : "citizen";
  document.querySelectorAll(".role-opt").forEach(btn => {
    const active = btn.dataset.accountType === registerType;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  const required = registerType === "company";
  $("reg-company").required = required;
  $("reg-company-label").textContent = required ? "Company name (required)" : "Company (optional)";
}

$("tab-login").onclick = () => setAuthTab("login");
$("tab-register").onclick = () => setAuthTab("register");
document.querySelectorAll(".role-opt").forEach(btn => {
  btn.onclick = () => setRegisterType(btn.dataset.accountType);
});

function setAccountSection(tab) {
  const valid = ["certs", "settings", "billing"];
  const next = valid.includes(tab) ? tab : "certs";
  document.querySelectorAll("[data-acct-tab]").forEach(btn => {
    const active = btn.dataset.acctTab === next;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll("[data-acct-panel]").forEach(panel => {
    panel.hidden = panel.dataset.acctPanel !== next;
  });
  if ($("acct-notice")) $("acct-notice").hidden = true;
  if ($("acct-error")) $("acct-error").hidden = true;
}

document.querySelectorAll("[data-acct-tab]").forEach(btn => {
  btn.onclick = () => setAccountSection(btn.dataset.acctTab);
});

function populateAccountForms() {
  if (!currentUser) return;
  if ($("set-name")) $("set-name").value = currentUser.name || "";
  if ($("set-account-type")) $("set-account-type").value = currentUser.account_type || "citizen";
  if ($("set-company")) $("set-company").value = currentUser.company || "";
  if ($("set-vat")) $("set-vat").value = currentUser.vat_id || "";
  if ($("set-lang")) $("set-lang").value = currentUser.preferred_language || "auto";
  if ($("set-notify")) $("set-notify").checked = currentUser.email_notifications !== false;

  if ($("bill-method")) $("bill-method").value = currentUser.payment_method_type || "card";
  if ($("bill-label")) $("bill-label").value = currentUser.payment_label || "";
  if ($("bill-last4")) $("bill-last4").value = currentUser.payment_last4 || "";
  if ($("bill-expiry")) $("bill-expiry").value = currentUser.payment_expiry || "";
  if ($("bill-email")) $("bill-email").value = currentUser.billing_email || currentUser.email || "";
  if ($("bill-wallet")) $("bill-wallet").value = currentUser.wallet_address || "";
  if ($("bill-address")) $("bill-address").value = currentUser.billing_address || "";

  const summary = $("billing-summary");
  if (summary) {
    const methodNames = { card: "Card", sepa: "SEPA", invoice: "Corporate Invoice", wallet: "Avalanche Wallet" };
    const bits = [];
    if (currentUser.payment_label || currentUser.payment_last4) {
      bits.push(
        (methodNames[currentUser.payment_method_type] || "Payment") +
        (currentUser.payment_label ? " · " + currentUser.payment_label : "") +
        (currentUser.payment_last4 ? " •••• " + currentUser.payment_last4 : "") +
        (currentUser.payment_expiry ? " (" + currentUser.payment_expiry + ")" : "")
      );
    }
    if (currentUser.wallet_address) {
      bits.push("Wallet " + currentUser.wallet_address.slice(0, 8) + "…" + currentUser.wallet_address.slice(-4));
    }
    summary.textContent = bits.length ? "Saved on file: " + bits.join(" · ") : "";
    summary.hidden = !bits.length;
  }
}

async function saveAccountPatch(payload, submitBtn, successMsg) {
  const notice = $("acct-notice");
  const errBox = $("acct-error");
  notice.hidden = true;
  errBox.hidden = true;
  submitBtn.disabled = true;
  try {
    const res = await fetch("/api/account/profile", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      currentUser = null;
      updateAccountUi();
      return;
    }
    if (!res.ok) {
      errBox.textContent = data.detail || "Could not save changes.";
      errBox.hidden = false;
      return;
    }
    currentUser = data.user;
    updateAccountUi();
    syncCallLinks();
    notice.textContent = successMsg;
    notice.hidden = false;
  } catch {
    errBox.textContent = "Server error while saving changes.";
    errBox.hidden = false;
  } finally {
    submitBtn.disabled = false;
  }
}

if ($("acct-panel-settings")) {
  $("acct-panel-settings").onsubmit = event => {
    event.preventDefault();
    saveAccountPatch(
      {
        name: $("set-name").value.trim(),
        account_type: $("set-account-type").value,
        company: $("set-company").value.trim(),
        vat_id: $("set-vat").value.trim(),
        preferred_language: $("set-lang").value,
        email_notifications: $("set-notify").checked
      },
      event.currentTarget.querySelector('button[type="submit"]'),
      "Profile & language preferences saved."
    );
  };
}

if ($("acct-panel-billing")) {
  $("acct-panel-billing").onsubmit = event => {
    event.preventDefault();
    saveAccountPatch(
      {
        payment_method_type: $("bill-method").value,
        payment_label: $("bill-label").value.trim(),
        payment_last4: $("bill-last4").value.trim(),
        payment_expiry: $("bill-expiry").value.trim(),
        billing_email: $("bill-email").value.trim(),
        wallet_address: $("bill-wallet").value.trim(),
        billing_address: $("bill-address").value.trim()
      },
      event.currentTarget.querySelector('button[type="submit"]'),
      "Payment & billing details saved."
    );
  };
}

function updateAccountUi() {
  const signedIn = !!currentUser;
  $("account-btn").classList.toggle("signed-in", signedIn);
  $("account-label").textContent = signedIn ? currentUser.name.split(/\s+/)[0] : "Sign in";
  $("account-count").hidden = !signedIn || !accountCertificates.length;
  $("account-count").textContent = String(accountCertificates.length);
  $("company-cta-label").textContent = signedIn
    ? (currentUser.company ? "Open company impact proof" : "Open my account")
    : "Create company account";

  $("auth-view").hidden = signedIn;
  $("profile-view").hidden = !signedIn;
  renderCertificates(state.adoptions || []);
  syncCallLinks();
  if (!signedIn) return;

  $("user-badge").textContent = currentUser.account_type === "company"
    ? "Company account" + (currentUser.company ? " · " + currentUser.company : "")
    : "Citizen account";
  $("user-name").textContent = currentUser.name;
  $("user-meta").textContent = [currentUser.email, currentUser.company, currentUser.vat_id].filter(Boolean).join(" · ");
  populateAccountForms();
  renderAccountCertificates();
}

function downloadAuditJson() {
  if (!currentUser) return;
  const payload = {
    generated_at: new Date().toISOString(),
    network: "Avalanche Fuji Testnet",
    account: {
      name: currentUser.name,
      company: currentUser.company,
      vat_id: currentUser.vat_id || null,
      billing_address: currentUser.billing_address || null,
      wallet_address: currentUser.wallet_address || null,
      account_type: currentUser.account_type
    },
    company_impact: accountCompanyImpact,
    certificates: accountCertificates,
    disclosure: "Blockchain records verify sponsorship payment, tree ID, and timestamp on Avalanche Fuji Testnet.",
    data_source: "Data: City of Vienna – data.wien.gv.at (CC BY 4.0)"
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = (currentUser.company || currentUser.name || "account").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  a.href = url;
  a.download = "call-a-tree-impact-proof-" + slug + ".json";
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function renderAccountCertificates() {
  const certs = $("account-certs");
  certs.replaceChildren();
  if (!accountCertificates.length) {
    const empty = el("li", null, "empty");
    empty.append(
      el("strong", "No certificates in your account yet"),
      el("p", "Sponsor any Vienna street tree on the 3D map to store its public Avalanche Fuji certificate here.")
    );
    const btn = el("button", "Sponsor the selected tree", "primary compact");
    btn.type = "button";
    btn.onclick = () => {
      $("account-dialog").close();
      requestSponsorTree();
    };
    empty.append(btn);
    certs.append(empty);
  } else {
    for (const a of accountCertificates) {
      const item = el("li", null, "certificate");
      const details = el("div");
      const sponsor = (a.sponsor || currentUser.name) + (a.company ? " · " + a.company : "");
      const type = species(a.species).common;
      details.append(
        el("small", "Certificate #" + a.certificate_id + (a.time ? " · " + a.time : "")),
        el("strong", type + (a.street ? " · " + a.street : "")),
        el("span", sponsor)
      );
      const amount = el("div");
      amount.append(el("strong", "€" + a.amount), proof(a));
      item.append(details, amount);
      certs.append(item);
    }
  }

  const impact = $("account-impact");
  if (!accountCompanyImpact) {
    impact.hidden = true;
    impact.replaceChildren();
    return;
  }
  impact.hidden = false;
  impact.replaceChildren();
  const head = el("div", null, "impact-head");
  head.append(el("h3", accountCompanyImpact.company + " · ESG Impact Proof"));
  const dl = el("button", "Download JSON", "secondary-btn compact");
  dl.type = "button";
  dl.onclick = downloadAuditJson;
  head.append(dl);
  impact.append(
    head,
    el("p", "Funds the care of " + accountCompanyImpact.tree_count + " Vienna street tree" +
      (accountCompanyImpact.tree_count === 1 ? "" : "s") +
      " (€" + accountCompanyImpact.total_eur + " verified on Avalanche Fuji)."),
    el("p", "Each record proves payment, tree ID, and timestamp on-chain for transparent ESG reporting.", "hint")
  );
}

async function fetchAccountCertificates() {
  if (!currentUser || staticPreview) return;
  try {
    const res = await fetch("/api/account/certificates", {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(5000)
    });
    if (res.status === 401) {
      currentUser = null;
      accountCertificates = [];
      accountCompanyImpact = null;
      updateAccountUi();
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    currentUser = data.user || currentUser;
    accountCertificates = data.certificates || [];
    accountCompanyImpact = data.company_impact || null;
    updateAccountUi();
  } catch { /* retry on next poll */ }
}

async function fetchMe() {
  if (staticPreview) {
    updateAccountUi();
    return;
  }
  try {
    const res = await fetch("/api/auth/me", {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) return;
    const data = await res.json();
    currentUser = data.user || null;
    if (currentUser) await fetchAccountCertificates();
    else {
      accountCertificates = [];
      accountCompanyImpact = null;
      updateAccountUi();
    }
  } catch {
    updateAccountUi();
  }
}

function openAccountDialog(options = {}) {
  const { tab = "login", accountType = null, subtitle = null } = options;
  if (!currentUser) {
    setAuthTab(tab);
    if (accountType) setRegisterType(accountType);
    $("auth-subtitle").textContent = subtitle ||
      "Sign in or create an account to view your certificates, sponsor Vienna street trees, and download corporate ESG proofs.";
    mountGoogleButton();
  } else {
    fetchAccountCertificates();
  }
  if (!$("account-dialog").open) $("account-dialog").showModal();
}

$("account-btn").onclick = () => openAccountDialog();
if ($("stat-certs-btn")) $("stat-certs-btn").onclick = () => openAccountDialog();
$("company-register-btn").onclick = () => {
  if (currentUser) openAccountDialog();
  else openAccountDialog({
    tab: "register",
    accountType: "company",
    subtitle: "Create a company account to sponsor Vienna street trees and export verifiable ESG impact proofs."
  });
};

$("login-form").onsubmit = async event => {
  event.preventDefault();
  showAuthError("");
  const submit = event.currentTarget.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: $("login-email").value.trim(),
        password: $("login-password").value
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showAuthError(data.detail || "Sign in failed. Please check your credentials.");
      return;
    }
    $("login-password").value = "";
    currentUser = data.user;
    await fetchAccountCertificates();
    resumePendingSponsor();
  } catch {
    showAuthError("Could not reach the server. Please try again.");
  } finally {
    submit.disabled = false;
  }
};

$("register-form").onsubmit = async event => {
  event.preventDefault();
  showAuthError("");
  const submit = event.currentTarget.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: $("reg-name").value.trim(),
        company: $("reg-company").value.trim() || null,
        account_type: registerType,
        email: $("reg-email").value.trim(),
        password: $("reg-password").value
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showAuthError(data.detail || "Registration failed. Please check your details.");
      return;
    }
    $("reg-password").value = "";
    currentUser = data.user;
    await fetchAccountCertificates();
    resumePendingSponsor();
  } catch {
    showAuthError("Could not reach the server. Please try again.");
  } finally {
    submit.disabled = false;
  }
};

$("logout-btn").onclick = async () => {
  try {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
  } catch { /* ignore */ }
  currentUser = null;
  accountCertificates = [];
  accountCompanyImpact = null;
  updateAccountUi();
  setAuthTab("login");
};

/* ── Google Sign-In / Registration ────────────────────────────────────────── */

function resumePendingSponsor() {
  if (!pendingSponsor) return;
  const next = pendingSponsor;
  pendingSponsor = null;
  $("account-dialog").close();
  if (next.kind === "batch") openBatchDialog(next.mode || "trees");
  else openSponsorDialog(next);
}

async function handleGoogleCredential(response) {
  if (!response?.credential) return;
  showAuthError("");
  try {
    const res = await fetch("/api/auth/google", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        credential: response.credential,
        account_type: registerType,
        company: $("reg-company").value.trim() || null
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showAuthError(data.detail || "Google sign-in failed.");
      return;
    }
    currentUser = data.user;
    await fetchAccountCertificates();
    resumePendingSponsor();
  } catch {
    showAuthError("Could not verify Google sign-in with the local server.");
  }
}

function mountGoogleButton() {
  if (!authConfigData.google_enabled || !authConfigData.google_client_id) return;
  if (!window.google?.accounts?.id) return;
  window.google.accounts.id.initialize({
    client_id: authConfigData.google_client_id,
    callback: handleGoogleCredential
  });
  const target = $("google-gsi-btn");
  target.replaceChildren();
  const avail = Math.floor(target.parentElement?.clientWidth || 400);
  const width = Math.max(260, Math.min(400, avail));
  window.google.accounts.id.renderButton(target, {
    theme: document.documentElement.dataset.theme === "dark" ? "filled_black" : "outline",
    size: "large",
    width,
    text: "continue_with",
    shape: "pill"
  });
  $("google-fallback-btn").hidden = true;
  $("google-setup-note").hidden = true;
}

async function fetchAuthConfig() {
  if (staticPreview) return;
  try {
    const res = await fetch("/api/auth/config", { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!res.ok) return;
    authConfigData = await res.json();
    if (authConfigData.setup_url) $("google-setup-link").href = authConfigData.setup_url;
    if (authConfigData.google_enabled && authConfigData.google_client_id && !googleGsiLoaded) {
      googleGsiLoaded = true;
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = mountGoogleButton;
      document.head.append(script);
    }
  } catch { /* fallback button remains visible */ }
}

$("google-fallback-btn").onclick = () => {
  if (authConfigData.google_enabled) {
    mountGoogleButton();
    return;
  }
  $("google-setup-note").hidden = !$("google-setup-note").hidden;
};

/* ── Direct Sponsorship Flow (requires real account session) ──────────────── */

function openSponsorDialog(target) {
  activeSponsor = target;
  $("sponsor-error").hidden = true;
  $("sponsor-error").textContent = "";
  $("sponsor-title").textContent = "Sponsor this Vienna tree";
  $("sponsor-target").textContent = target.label + " · #" + target.id + (target.street ? " (" + target.street + ")" : "");
  $("sponsor-amount").value = "10";
  document.querySelectorAll(".amount-chips .chip").forEach(c => c.classList.toggle("active", c.dataset.amount === "10"));
  $("sponsor-company").value = currentUser?.company || "";
  $("sponsor-dialog").showModal();
}

function requestSponsorTree(preferCompany = false) {
  const t = displayedTree();
  if (!t?.tree_id) return;
  const target = {
    kind: "tree",
    id: Number(t.tree_id),
    label: species(t.species).common,
    street: t.street || "Vienna"
  };
  if (!currentUser) {
    pendingSponsor = target;
    openAccountDialog({
      tab: preferCompany ? "register" : "login",
      accountType: preferCompany ? "company" : "citizen",
      subtitle: "Sign in or create an account to sponsor " + target.label + " (#" + target.id + ") and store the certificate in your account."
    });
    return;
  }
  openSponsorDialog(target);
}

$("sponsor-tree-btn").onclick = () => requestSponsorTree(false);
$("company-sponsor-btn").onclick = () => requestSponsorTree(true);

document.querySelectorAll(".amount-chips .chip").forEach(chip => {
  chip.onclick = () => {
    $("sponsor-amount").value = chip.dataset.amount;
    document.querySelectorAll(".amount-chips .chip").forEach(c => c.classList.toggle("active", c === chip));
  };
});

$("sponsor-form").onsubmit = async event => {
  event.preventDefault();
  if (!activeSponsor) return;
  const errBox = $("sponsor-error");
  errBox.hidden = true;
  const submit = $("sponsor-submit");
  submit.disabled = true;
  const amount = Number($("sponsor-amount").value);
  const company = $("sponsor-company").value.trim() || null;
  const endpoint = activeSponsor.kind === "road" ? "/api/account/fix_pothole" : "/api/account/adopt";
  const body = activeSponsor.kind === "road"
    ? { pothole_id: activeSponsor.id, amount, company }
    : { tree_id: activeSponsor.id, amount, company };
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      $("sponsor-dialog").close();
      currentUser = null;
      updateAccountUi();
      openAccountDialog({ subtitle: "Your session expired. Please sign in again." });
      return;
    }
    if (!res.ok) {
      errBox.textContent = data.detail || "Could not complete sponsorship.";
      errBox.hidden = false;
      return;
    }
    $("sponsor-dialog").close();
    await Promise.all([fetchAccountCertificates(), refreshCompanies(), refresh()]);
    openAccountDialog();
  } catch {
    errBox.textContent = "Server error while recording sponsorship.";
    errBox.hidden = false;
  } finally {
    submit.disabled = false;
  }
};

/* ── Corporate Impact Board ───────────────────────────────────────────────── */

function renderCompanyBoard(data) {
  const companies = data?.companies || [];
  $("board-companies").textContent = String(data?.total_companies || companies.length || 0);
  $("board-trees").textContent = String(data?.total_trees || 0);
  $("board-eur").textContent = "€" + (data?.total_eur || 0);
  const list = $("company-board-list");
  list.replaceChildren();
  if (!companies.length) {
    list.append(el("p", "Be the first company to sponsor a Vienna street tree and appear here with a public Avalanche Fuji proof.", "hint"));
    return;
  }
  for (const c of companies.slice(0, 5)) {
    const card = el("div", null, "board-company");
    const top = el("div", null, "board-company-top");
    top.append(el("strong", c.company), el("span", "€" + c.total_eur + " · Avalanche Fuji"));
    card.append(top, el("small", "Funds the care of " + c.tree_count + " street tree" + (c.tree_count === 1 ? "" : "s") + " in Vienna"));
    const links = el("div", null, "board-company-links");
    for (const cert of (c.certificates || []).slice(0, 3)) {
      links.append(proof(cert));
    }
    card.append(links);
    list.append(card);
  }
}

async function refreshCompanies() {
  if (staticPreview) return;
  try {
    const res = await fetch("/api/companies/impact", { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!res.ok) return;
    renderCompanyBoard(await res.json());
  } catch { /* ignore */ }
}

/* ── Bulk Tree Sponsorship ────────────────────────────────────────────────── */

let batchItems = [];

function showBatchError(msg) {
  const box = $("batch-error");
  box.textContent = msg || "";
  box.hidden = !msg;
}

function selectedBatchIds() {
  return Array.from($("batch-list").querySelectorAll('input[type="checkbox"]:checked'))
    .map(input => Number(input.value))
    .filter(n => Number.isFinite(n) && n > 0);
}

function updateBatchSummary() {
  const count = selectedBatchIds().length;
  const amount = Math.max(1, Math.min(50, Number($("batch-amount").value) || 10));
  $("batch-selected-count").textContent = count + " selected";
  $("batch-submit").disabled = count === 0;
  $("batch-total").textContent = count
    ? "Sponsor " + count + " street tree" + (count === 1 ? "" : "s") + " × €" + amount + " = €" + (count * amount) + " total · Avalanche Fuji"
    : "Select at least one tree above to continue.";
}

function renderBatchList(items) {
  batchItems = items || [];
  const list = $("batch-list");
  list.replaceChildren();
  if (!batchItems.length) {
    list.append(el("p", "No matching trees found. Try another district or street.", "hint"));
    updateBatchSummary();
    return;
  }
  for (const item of batchItems) {
    const id = Number(item.tree_id);
    const row = el("label", null, "batch-item");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = String(id);
    box.checked = true;
    box.onchange = updateBatchSummary;
    const text = el("div");
    text.append(
      el("strong", species(item.species).common + " · #" + id),
      el("small", [item.street || "Vienna", item.district ? "District " + item.district : "", item.planted ? "Planted " + item.planted : ""].filter(Boolean).join(" · "))
    );
    row.append(box, text);
    list.append(row);
  }
  updateBatchSummary();
}

async function loadBatchItems() {
  showBatchError("");
  const list = $("batch-list");
  list.replaceChildren(el("p", "Loading real Vienna street trees…", "hint"));
  $("batch-submit").disabled = true;
  try {
    const paramsQ = new URLSearchParams();
    if ($("batch-district").value) paramsQ.set("district", $("batch-district").value);
    if ($("batch-tree-query").value.trim()) paramsQ.set("query", $("batch-tree-query").value.trim());
    paramsQ.set("count", $("batch-tree-count").value);
    const res = await fetch("/api/trees/suggest?" + paramsQ.toString(), {
      cache: "no-store", signal: AbortSignal.timeout(6000)
    });
    if (!res.ok) throw new Error("Tree lookup failed");
    const data = await res.json();
    renderBatchList(data.trees || []);
  } catch {
    showBatchError("Could not load trees right now. Please try again.");
    renderBatchList([]);
  }
}

function openBatchDialog() {
  if (!currentUser) {
    pendingSponsor = { kind: "batch" };
    openAccountDialog({
      tab: "register",
      accountType: "company",
      subtitle: "Sign in or create an account to sponsor multiple Vienna street trees in one step."
    });
    return;
  }
  $("batch-company").value = currentUser.company || "";
  $("batch-amount").value = "10";
  showBatchError("");
  if (!$("batch-dialog").open) $("batch-dialog").showModal();
  loadBatchItems();
}

$("company-batch-btn").onclick = () => openBatchDialog();
$("batch-load-trees").onclick = loadBatchItems;
$("batch-district").onchange = loadBatchItems;
$("batch-tree-count").onchange = loadBatchItems;
$("batch-amount").oninput = updateBatchSummary;
$("batch-select-all").onclick = () => {
  $("batch-list").querySelectorAll('input[type="checkbox"]').forEach(c => { c.checked = true; });
  updateBatchSummary();
};
$("batch-clear-all").onclick = () => {
  $("batch-list").querySelectorAll('input[type="checkbox"]').forEach(c => { c.checked = false; });
  updateBatchSummary();
};

$("batch-form").onsubmit = async event => {
  event.preventDefault();
  showBatchError("");
  const ids = selectedBatchIds();
  if (!ids.length) {
    showBatchError("Select at least one tree.");
    return;
  }
  const amount = Number($("batch-amount").value);
  const company = $("batch-company").value.trim() || null;
  const submit = $("batch-submit");
  submit.disabled = true;
  try {
    const res = await fetch("/api/account/adopt_batch", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tree_ids: ids, amount_per_tree: amount, company })
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      $("batch-dialog").close();
      currentUser = null;
      updateAccountUi();
      openAccountDialog({ subtitle: "Your session expired. Please sign in again." });
      return;
    }
    if (!res.ok) {
      showBatchError(data.detail || "Bulk sponsorship failed.");
      return;
    }
    $("batch-dialog").close();
    await Promise.all([fetchAccountCertificates(), refreshCompanies(), refresh()]);
    openAccountDialog();
  } catch {
    showBatchError("Server error while recording bulk sponsorship.");
  } finally {
    submit.disabled = false;
  }
};

/* ── Standalone Tabs (Explore / For Companies) ────────────────────────────── */

function setActiveTab(tab, { updateHash = true, scroll = true } = {}) {
  const next = stage ? "trees" : (tab === "companies" ? "companies" : "trees");
  activeTab = next;
  document.querySelectorAll("[data-panel]").forEach(panel => {
    panel.hidden = panel.dataset.panel !== next;
  });
  document.querySelectorAll("nav [data-tab]").forEach(btn => {
    if (btn.dataset.tab === next) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
  toggleMenu(false);
  if (next === "trees") syncMapSize();
  if (next === "companies") refreshCompanies();
  if (updateHash && !stage) {
    const hash = next === "companies" ? "#companies" : "#explore";
    if (location.hash !== hash) history.replaceState(null, "", hash);
  }
  if (scroll) window.scrollTo({ top: 0, behavior: "instant" });
}

document.querySelectorAll("[data-tab]").forEach(btn => {
  btn.onclick = () => setActiveTab(btn.dataset.tab);
});

window.addEventListener("hashchange", () => {
  const h = location.hash.replace(/^#/, "");
  if (h === "companies" && activeTab !== "companies") setActiveTab("companies", { updateHash: false });
  else if ((h === "explore" || h === "trees" || !h) && activeTab !== "trees") setActiveTab("trees", { updateHash: false });
});

setActiveTab(location.hash === "#companies" ? "companies" : "trees", { updateHash: false, scroll: false });

/* ── Live Olostep (Care & Ecology) + Apify (City of Vienna News) ─────────── */

if ($("intel-olostep-btn")) {
  $("intel-olostep-btn").onclick = async () => {
    const t = displayedTree();
    if (!t?.species) return;
    const out = $("tree-intel-output");
    const btn = $("intel-olostep-btn");
    btn.disabled = true;
    out.hidden = false;
    out.replaceChildren(el("strong", "Asking Olostep for live botanical & care insights…"));
    try {
      const res = await fetch("/api/trees/intel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tree_id: t.tree_id,
          species: t.species,
          street: t.street || "",
          planted: t.planted || null
        }),
        signal: AbortSignal.timeout(42000)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "Olostep unavailable");
      out.replaceChildren();
      if (data.care_guide) {
        const b = el("div");
        b.append(el("strong", "Care & watering guide (Olostep)"), document.createTextNode(data.care_guide));
        out.append(b);
      }
      if (data.urban_benefit) {
        const b = el("div");
        b.append(el("strong", "Urban ecology value"), document.createTextNode(data.urban_benefit));
        out.append(b);
      }
      if (data.local_note) {
        const b = el("div");
        b.append(el("strong", "Vienna context"), document.createTextNode(data.local_note));
        out.append(b);
      }
      if (Array.isArray(data.sources) && data.sources.length) {
        const row = el("div", null, "intel-sources");
        data.sources.forEach((href, idx) => {
          const link = el("a", "Source " + (idx + 1) + " ↗", "text-link");
          link.href = href;
          link.target = "_blank";
          link.rel = "noopener";
          row.append(link);
        });
        out.append(row);
      }
      if (!out.children.length) out.append(el("span", "No additional web notes found for this species right now."));
    } catch (err) {
      out.replaceChildren(el("span", err?.message || "Could not load Olostep care guide."));
    } finally {
      btn.disabled = false;
    }
  };
}

if ($("intel-apify-btn")) {
  $("intel-apify-btn").onclick = async () => {
    const t = displayedTree();
    const street = t?.street || "Wien";
    const out = $("tree-intel-output");
    const btn = $("intel-apify-btn");
    btn.disabled = true;
    out.hidden = false;
    out.replaceChildren(el("strong", "Searching wien.gv.at via Apify for " + street + "…"));
    try {
      const res = await fetch("/api/trees/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ street, district: t?.district || null }),
        signal: AbortSignal.timeout(34000)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "Apify unavailable");
      out.replaceChildren();
      const articles = data.articles || [];
      if (!articles.length) {
        out.append(el("span", "No recent City of Vienna street pages found for " + street + "."));
      } else {
        for (const art of articles) {
          const card = el("div", null, "intel-article");
          const link = el("a", art.title + " ↗", "text-link");
          link.href = art.url;
          link.target = "_blank";
          link.rel = "noopener";
          card.append(link);
          if (art.summary) card.append(el("div", art.summary));
          out.append(card);
        }
      }
    } catch (err) {
      out.replaceChildren(el("span", err?.message || "Could not load City of Vienna updates."));
    } finally {
      btn.disabled = false;
    }
  };
}

fetchAuthConfig();
fetchMe();
refreshCompanies();
