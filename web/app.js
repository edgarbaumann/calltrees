const DATA_URL = new URLSearchParams(location.search).get("data") || (location.port === "5500" ? "sample.json" : "/api/state");

(function () {
  "use strict";
  var params = new URLSearchParams(location.search);
  var stage = params.get("stage") === "1";
  var speakMode = params.get("speak") === "1";
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (stage) document.body.classList.add("stage");

  var activeUrl = DATA_URL;
  var usingSample = activeUrl === "sample.json";

  var TILES = {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
  };

  var GENUS = {
    Fraxinus: "Ash", Ginkgo: "Ginkgo", Tilia: "Linden", Platanus: "Plane tree",
    Acer: "Maple", Aesculus: "Horse chestnut", Populus: "Poplar", Quercus: "Oak",
    Fagus: "Beech", Betula: "Birch", Hibiscus: "Hibiscus", Robinia: "Black locust",
    Salix: "Willow", Carpinus: "Hornbeam", Ulmus: "Elm", Prunus: "Cherry",
    Juglans: "Walnut", Pinus: "Pine", Picea: "Spruce", Sophora: "Pagoda tree",
    Styphnolobium: "Pagoda tree", Ailanthus: "Tree of heaven", Celtis: "Hackberry",
    Sorbus: "Rowan", Corylus: "Hazel", Magnolia: "Magnolia", Liquidambar: "Sweetgum",
    Liriodendron: "Tulip tree", Crataegus: "Hawthorn", Malus: "Apple tree",
    Pyrus: "Pear tree", Alnus: "Alder", Taxus: "Yew", Larix: "Larch",
    Catalpa: "Catalpa", Paulownia: "Empress tree", Gleditsia: "Honey locust",
    Ostrya: "Hop hornbeam", Koelreuteria: "Golden rain tree"
  };

  var YEAR_STOPS = [
    ["<1900", "#10b981", function (y) { return y < 1900; }],
    ["1900–49", "#22c55e", function (y) { return y >= 1900 && y < 1950; }],
    ["1950–89", "#4ade80", function (y) { return y >= 1950 && y < 1990; }],
    ["1990–09", "#a3e635", function (y) { return y >= 1990 && y < 2010; }],
    ["2010+", "#f59e0b", function (y) { return y >= 2010; }]
  ];

  var map = null;
  var tileLayer = null;
  var treeMarker = null;
  var treePulse = null;
  var selectedMarker = null;
  var selectedTree = null;
  var lastLiveTreeId = null;
  var lastMapId = null;
  var adoptionLayer = null;
  var nearbyLayer = null;
  var nearbyAbort = null;
  var moveTimer = null;
  var lastBboxKey = "";
  var lastJson = null;
  var seenCerts = null;
  var voiceOn = false;
  var spokenId = null;
  var lastData = null;

  function $(id) { return document.getElementById(id); }
  function el(tag, text, className) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  function commonName(species) {
    if (!species) return "Tree";
    var genus = String(species).split(/[\s']/)[0];
    return GENUS[genus] || genus;
  }
  function germanName(species) {
    var m = String(species || "").match(/\(([^)]+)\)/);
    return m ? m[1] : "";
  }
  function latinName(species) {
    return String(species || "").replace(/\s*\([^)]*\)\s*$/, "");
  }
  function cleanStreet(s) {
    return String(s || "").replace(/^\s*\d+\.,\s*/, "").replace(/,\s*(AMT|MA\s?\d+|D\d+)\s*$/i, "").trim();
  }
  function upTo(v) {
    var m = String(v || "").match(/^0\s*-\s*(.+)$/);
    return m ? "Up to " + m[1].trim() : String(v || "");
  }
  function yearColor(y) {
    for (var i = 0; i < YEAR_STOPS.length; i++) if (YEAR_STOPS[i][2](y)) return YEAR_STOPS[i][1];
    return "#94a3b8";
  }
  function shortHash(url) {
    var m = String(url || "").match(/0x[0-9a-fA-F]+/);
    if (!m) return "";
    return m[0].length <= 12 ? m[0] : m[0].slice(0, 6) + "…" + m[0].slice(-4);
  }
  function txHref(url) {
    return typeof url === "string" && url.indexOf("https://") === 0 ? url : "";
  }
  function euro(amount) {
    var n = Number(amount);
    return isFinite(n) ? String(Math.round(n * 100) / 100) : "0";
  }
  function clock() {
    var d = new Date();
    function two(n) { return (n < 10 ? "0" : "") + n; }
    return two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds());
  }
  function slug(name) {
    return String(name || "company").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "company";
  }

  function setStatus(live, msg) {
    var pill = $("status");
    var txt = $("status-text");
    if (live) {
      pill.className = "status-pill live";
      txt.textContent = (usingSample ? "Sample · " : "Live · ") + clock();
    } else {
      pill.className = "status-pill warn";
      txt.textContent = msg || "? Reconnecting…";
    }
  }

  function linkEl(href, label, cls) {
    var a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = label;
    if (cls) a.className = cls;
    return a;
  }

  function copyText(text, btn, idleLabel) {
    function done() {
      btn.textContent = "✓ Copied";
      setTimeout(function () { btn.textContent = idleLabel; }, 1800);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    var area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy"); done(); } catch (e) {}
    area.remove();
  }
  function copyButton(url) {
    var b = el("button", "Copy link", "mini-btn stage-hide no-print");
    b.type = "button";
    b.addEventListener("click", function () { copyText(url, b, "Copy link"); });
    return b;
  }

  /* ---------- Theme Toggle (also switches map tiles live!) ---------- */
  var themeBtn = $("theme-toggle");
  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }
  function applyTileLayer() {
    if (!map || typeof L === "undefined" || tileLayer) return;
    tileLayer = L.tileLayer(TILES.url, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
    }).addTo(map);
  }
  function applyTheme(t) {
    var next = t === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    themeBtn.textContent = next === "dark" ? "☀" : "☾";
    applyTileLayer();
  }
  var savedTheme = "dark";
  try { savedTheme = localStorage.getItem("callatree_theme") || "dark"; } catch (e) {}
  applyTheme(savedTheme);
  themeBtn.addEventListener("click", function () {
    var next = currentTheme() === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem("callatree_theme", next); } catch (e) {}
  });

  /* ---------- Drawer Toggle (100% Full-Screen Map Mode!) ---------- */
  var drawerBtn = $("drawer-toggle");
  drawerBtn.addEventListener("click", function () {
    var closed = document.body.classList.toggle("drawer-closed");
    drawerBtn.textContent = closed ? "Show details" : "Hide panel";
    drawerBtn.setAttribute("aria-expanded", String(!closed));
  });

  /* ---------- Sample / Live Toggle ---------- */
  var sampleBtn = $("sample-toggle");
  function updateSampleBtn() {
    sampleBtn.textContent = usingSample ? "Live server" : "Preview sample";
  }
  updateSampleBtn();
  sampleBtn.addEventListener("click", function () {
    usingSample = !usingSample;
    activeUrl = usingSample ? "sample.json" : "/api/state";
    lastJson = null;
    seenCerts = null;
    updateSampleBtn();
    refreshOnce();
  });

  /* ---------- Tabs ---------- */
  var tabButtons = Array.prototype.slice.call(document.querySelectorAll(".tab-btn"));
  function selectTab(name) {
    tabButtons.forEach(function (b) {
      var on = b.getAttribute("data-tab") === name;
      b.setAttribute("aria-selected", String(on));
      var panel = $("panel-" + b.getAttribute("data-tab"));
      if (panel) panel.hidden = !on;
    });
  }
  tabButtons.forEach(function (b) {
    b.addEventListener("click", function () { selectTab(b.getAttribute("data-tab")); });
  });

  /* ---------- Map ---------- */
  function initMap() {
    var fb = $("map-fallback");
    if (typeof L === "undefined") { fb.hidden = false; return; }
    try {
      map = L.map("map", { preferCanvas: true, zoomControl: true });
      applyTileLayer();
      nearbyLayer = L.layerGroup().addTo(map);
      adoptionLayer = L.layerGroup().addTo(map);
      map.setView([48.2082, 16.3738], 13);
      map.on("moveend", function () {
        clearTimeout(moveTimer);
        moveTimer = setTimeout(loadViewportTrees, 320);
      });
      if (window.ResizeObserver) {
        new ResizeObserver(function () { if (map) map.invalidateSize(); }).observe($("map"));
      }
    } catch (e) {
      fb.hidden = false;
      map = null;
    }
  }

  function paintLegend() {
    var box = $("legend");
    clear(box);
    YEAR_STOPS.forEach(function (stop) {
      var item = el("span", "", "swatch");
      var dot = el("span", "", "dot");
      dot.style.background = stop[1];
      item.appendChild(dot);
      item.appendChild(document.createTextNode(stop[0]));
      box.appendChild(item);
    });
    box.hidden = false;
  }

  function treePopupNode(p) {
    var box = el("div", "", "tree-pop");
    box.appendChild(el("b", commonName(p.GATTUNG_ART)));
    var g = germanName(p.GATTUNG_ART);
    if (g) box.appendChild(el("div", g, "muted"));
    if (p.PFLANZJAHR) box.appendChild(el("div", "Standing here since " + p.PFLANZJAHR));
    var meta = [];
    if (p.BAUMHOEHE_TXT && !/nicht bekannt/i.test(p.BAUMHOEHE_TXT)) meta.push(upTo(p.BAUMHOEHE_TXT));
    if (p.STAMMUMFANG) meta.push("trunk " + p.STAMMUMFANG + " cm");
    if (meta.length) box.appendChild(el("div", meta.join(" · "), "muted"));
    var st = cleanStreet(p.OBJEKT_STRASSE);
    if (st) box.appendChild(el("div", st));
    if (p.BAUM_ID) box.appendChild(el("small", "Tree ID #" + p.BAUM_ID, "mono muted"));
    var acts = el("div", "", "pop-actions");
    var talk = el("a", "🎙 Talk", "tx-btn");
    talk.href = p.BAUM_ID ? "talk.html?tree=" + encodeURIComponent(p.BAUM_ID) : "talk.html";
    acts.appendChild(talk);
    if (st) {
      var cp = el("button", "Copy street", "mini-btn");
      cp.type = "button";
      cp.addEventListener("click", function () { copyText("I'm at " + st + ", Vienna.", cp, "Copy street"); });
      acts.appendChild(cp);
    }
    box.appendChild(acts);
    return box;
  }

  function treeFromWfs(p, c) {
    var st = cleanStreet(p.OBJEKT_STRASSE);
    return {
      tree_id: Number(p.BAUM_ID),
      species: String(p.GATTUNG_ART || ""),
      planted: Number(p.PFLANZJAHR) || null,
      height: p.BAUMHOEHE_TXT && !/nicht bekannt/i.test(p.BAUMHOEHE_TXT) ? String(p.BAUMHOEHE_TXT) : "",
      crown: p.KRONENDURCHMESSER_TXT && !/nicht bekannt/i.test(p.KRONENDURCHMESSER_TXT) ? String(p.KRONENDURCHMESSER_TXT) : "",
      trunk_cm: Number(p.STAMMUMFANG) || null,
      street: st,
      district: p.BEZIRK != null ? Number(p.BEZIRK) : null,
      lat: Number(c[1]),
      lon: Number(c[0]),
      distance_m: null,
      address: st ? st + ", Wien" : "",
      demo: false,
      _picked: true
    };
  }

  function selectMapTree(tree) {
    selectedTree = tree;
    document.body.classList.remove("drawer-closed");
    drawerBtn.textContent = "Hide panel";
    drawerBtn.setAttribute("aria-expanded", "true");
    if (map) {
      if (selectedMarker) { map.removeLayer(selectedMarker); selectedMarker = null; }
      selectedMarker = L.circleMarker([tree.lat, tree.lon], {
        radius: 14,
        color: "#f0bc5e",
        weight: 3.5,
        fillColor: "#f0bc5e",
        fillOpacity: 0.25,
        interactive: false
      }).addTo(map);
    }
    var hudLoc = $("hud-loc");
    if (hudLoc) {
      hudLoc.textContent = "Selected: " + commonName(tree.species) + (tree.street ? " · " + tree.street : "");
      hudLoc.hidden = false;
    }
    renderTree(tree);
  }

  function clearSelectedTree() {
    selectedTree = null;
    if (map && selectedMarker) { map.removeLayer(selectedMarker); selectedMarker = null; }
    if (lastData) {
      renderTree(lastData.current_tree || null);
      var t = lastData.current_tree;
      if (t && isFinite(Number(t.lat)) && isFinite(Number(t.lon))) {
        focusTreeOnMap(Number(t.lat), Number(t.lon), true);
      }
    }
  }

  /* Dynamic viewport tree loader: updates live wherever you pan/zoom at zoom >= 15! */
  function loadViewportTrees() {
    if (!map || !nearbyLayer) return;
    var on = $("nearby").checked;
    var lbl = $("nearby-label");
    if (!on) {
      nearbyLayer.clearLayers();
      $("legend").hidden = true;
      lbl.textContent = "Live Vienna trees (off)";
      lastBboxKey = "";
      return;
    }
    var z = map.getZoom();
    if (z < 15) {
      nearbyLayer.clearLayers();
      $("legend").hidden = true;
      lbl.textContent = "Zoom in (15+) for all Vienna trees";
      lastBboxKey = "";
      return;
    }
    var b = map.getBounds();
    var minLon = b.getWest().toFixed(4), minLat = b.getSouth().toFixed(4);
    var maxLon = b.getEast().toFixed(4), maxLat = b.getNorth().toFixed(4);
    var key = [minLon, minLat, maxLon, maxLat].join(",");
    if (key === lastBboxKey) return;
    lastBboxKey = key;

    if (nearbyAbort) nearbyAbort.abort();
    var ctrl = new AbortController();
    nearbyAbort = ctrl;
    var bbox = [minLon, minLat, maxLon, maxLat, "EPSG:4326"].join(",");
    var url = "https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien:BAUMKATOGD&srsName=EPSG:4326&outputFormat=json&maxFeatures=1200&propertyName=BAUM_ID,GATTUNG_ART,PFLANZJAHR,BAUMHOEHE_TXT,KRONENDURCHMESSER_TXT,STAMMUMFANG,OBJEKT_STRASSE,BEZIRK,SHAPE&bbox=" + encodeURIComponent(bbox);
    var timer = setTimeout(function () { ctrl.abort(); }, 4500);
    lbl.textContent = "Loading Vienna trees…";

    fetch(url, { signal: ctrl.signal })
      .then(function (r) { if (!r.ok) throw new Error("wfs"); return r.json(); })
      .then(function (geo) {
        clearTimeout(timer);
        if (nearbyAbort !== ctrl) return;
        nearbyLayer.clearLayers();
        var radius = z >= 18 ? 6.5 : z >= 17 ? 5.5 : 4;
        var features = (geo && geo.features) || [];
        var drawn = 0;
        features.forEach(function (f) {
          var p = f.properties || {};
          var year = Number(p.PFLANZJAHR);
          var c = f.geometry && f.geometry.coordinates;
          if (!year || !c || /^Jungbaum/i.test(String(p.GATTUNG_ART || ""))) return;
          var treeObj = treeFromWfs(p, c);
          var cm = L.circleMarker([c[1], c[0]], {
            radius: radius,
            color: yearColor(year),
            weight: z >= 17 ? 1 : 0,
            fillColor: yearColor(year),
            fillOpacity: 0.88
          });
          cm.bindTooltip(commonName(p.GATTUNG_ART) + " · " + year + (treeObj.street ? " · " + treeObj.street : ""), { direction: "top", offset: [0, -6] });
          cm.on("click", function () { selectMapTree(treeObj); });
          cm.addTo(nearbyLayer);
          drawn += 1;
        });
        if (drawn) {
          paintLegend();
          lbl.textContent = drawn.toLocaleString("en-US") + " live trees · click any dot";
        } else {
          $("legend").hidden = true;
          lbl.textContent = "No register trees in view";
        }
      })
      .catch(function (err) {
        clearTimeout(timer);
        if (err && err.name === "AbortError" && nearbyAbort !== ctrl) return;
        lastBboxKey = "";
        lbl.textContent = "Vienna tree register offline";
      });
  }

  /* Offset view slightly left so the active tree sits dead-center in the open map area beside the right drawer! */
  function focusTreeOnMap(lat, lon, animate) {
    if (!map) return;
    var zoom = 17;
    var drawerOpen = !document.body.classList.contains("drawer-closed") && window.innerWidth > 768;
    if (drawerOpen) {
      var pt = map.project([lat, lon], zoom);
      pt.x += 180; // shift map center right -> tree appears centered in the visible left area!
      var target = map.unproject(pt, zoom);
      if (animate && !reduceMotion) map.flyTo(target, zoom, { duration: 1.0 });
      else map.setView(target, zoom, { animate: false });
    } else {
      if (animate && !reduceMotion) map.flyTo([lat, lon], zoom, { duration: 1.0 });
      else map.setView([lat, lon], zoom, { animate: false });
    }
  }

  function updateMap(tree, adoptions) {
    var osm = $("osm-link");
    var explore = $("explore-link");
    var hudLoc = $("hud-loc");
    var hudHeard = $("hud-heard");

    if (tree && isFinite(Number(tree.lat)) && isFinite(Number(tree.lon))) {
      var lat = Number(tree.lat);
      var lon = Number(tree.lon);
      osm.href = "https://www.openstreetmap.org/?mlat=" + lat + "&mlon=" + lon + "#map=17/" + lat + "/" + lon;
      if (explore) explore.href = "explore.html?at=" + lat.toFixed(5) + "," + lon.toFixed(5);
      var locText = (tree.street || "Vienna") + (tree.district != null ? " · District " + tree.district : "");
      if (tree.distance_m != null) locText += " · " + Math.round(Number(tree.distance_m)) + " m";
      hudLoc.textContent = locText;
      hudLoc.hidden = false;
      if (tree.address) {
        hudHeard.textContent = "Heard: " + tree.address;
        hudHeard.hidden = false;
      } else hudHeard.hidden = true;
    } else {
      hudLoc.hidden = true;
      hudHeard.hidden = true;
    }

    if (!map) return;
    if (treePulse) { map.removeLayer(treePulse); treePulse = null; }
    if (treeMarker) { map.removeLayer(treeMarker); treeMarker = null; }
    adoptionLayer.clearLayers();

    /* Group adoptions by tree_id so markers at the same coordinates never overlap! */
    var byTree = {};
    adoptions.forEach(function (item) {
      if (!isFinite(Number(item.lat)) || !isFinite(Number(item.lon))) return;
      var k = String(item.tree_id);
      if (!byTree[k]) byTree[k] = [];
      byTree[k].push(item);
    });
    Object.keys(byTree).forEach(function (k) {
      var grp = byTree[k];
      var first = grp[0];
      var isCurrent = tree && String(tree.tree_id) === k;
      var companies = grp.filter(function (x) { return x.company; }).map(function (x) { return x.company; });
      var label = companies.length
        ? "★ " + companies[0]
        : (grp.length > 1 ? "★ " + grp.length + " adoptions" : "★ " + String(first.sponsor || "Sponsor"));
      var m = L.circleMarker([Number(first.lat), Number(first.lon)], {
        radius: isCurrent ? 18 : 9,
        color: companies.length ? "#f0bc5e" : "#46c882",
        weight: isCurrent ? 2 : 2.5,
        fillColor: companies.length ? "#f0bc5e" : "#46c882",
        fillOpacity: isCurrent ? 0.22 : 0.9
      }).addTo(adoptionLayer);
      m.bindTooltip(label, {
        permanent: true,
        direction: "top",
        offset: [0, isCurrent ? -16 : -9],
        className: "tree-tip"
      });
      m.on("click", function () {
        document.body.classList.remove("drawer-closed");
        drawerBtn.textContent = "Hide panel";
        selectTab(companies.length ? "impact" : "certs");
      });
    });

    if (tree && isFinite(Number(tree.lat)) && isFinite(Number(tree.lon))) {
      var here = [Number(tree.lat), Number(tree.lon)];
      treePulse = L.circleMarker(here, {
        radius: 22,
        color: "#46c882",
        weight: 1.5,
        fillColor: "#46c882",
        fillOpacity: 0.16,
        interactive: false
      }).addTo(map);
      treeMarker = L.circleMarker(here, {
        radius: 10,
        color: "#ffffff",
        weight: 3,
        fillColor: "#186a44",
        fillOpacity: 1
      }).addTo(map);
      var popup = el("div", "", "tree-pop");
      popup.appendChild(el("b", commonName(tree.species)));
      if (tree.street) popup.appendChild(el("div", tree.street + (tree.planted ? " · since " + tree.planted : "")));
      treeMarker.bindPopup(popup);

      if (tree.tree_id !== lastMapId) {
        focusTreeOnMap(here[0], here[1], lastMapId != null);
        lastMapId = tree.tree_id;
      }
    }
    loadViewportTrees();
  }

  /* ---------- Render Tree ---------- */
  function renderTree(tree) {
    var box = $("tree");
    var idChip = $("tree-id-chip");
    var headLabel = $("h-tree");
    clear(box);
    if (!tree) {
      idChip.hidden = true;
      if (headLabel) headLabel.textContent = "Active street tree";
      box.appendChild(el("p", "Waiting for a call — tell the tree where you are in Vienna.", "muted"));
      return;
    }
    if (headLabel) headLabel.textContent = tree._picked ? "Selected on map" : "Active street tree";
    if (tree.tree_id != null) {
      idChip.textContent = "#" + tree.tree_id;
      idChip.hidden = false;
    } else idChip.hidden = true;

    if (tree._picked) {
      var banner = el("div", "", "selected-banner stage-hide");
      banner.appendChild(el("span", "📍 Inspecting map tree"));
      var back = el("button", "← Back to live call", "mini-btn");
      back.type = "button";
      back.addEventListener("click", clearSelectedTree);
      banner.appendChild(back);
      box.appendChild(banner);
    }

    box.appendChild(el("p", commonName(tree.species), "tree-name"));
    var g = germanName(tree.species);
    if (g) box.appendChild(el("div", g, "german-name"));
    var lat = latinName(tree.species);
    if (lat) box.appendChild(el("div", lat, "latin"));
    if (tree.demo === true) box.appendChild(el("div", "■ Demo tree (city register fallback)", "demo"));

    var facts = el("div", "", "facts");
    function tile(label, value, extra) {
      if (value == null || value === "") return;
      var cell = el("div", "", "fact" + (extra ? " stage-extra" : ""));
      cell.appendChild(el("b", label));
      cell.appendChild(el("div", String(value)));
      facts.appendChild(cell);
    }
    tile("Planted", tree.planted);
    tile("Height", upTo(tree.height));
    tile("Crown", upTo(tree.crown), true);
    tile("Trunk", tree.trunk_cm != null ? tree.trunk_cm + " cm" : "", true);
    box.appendChild(facts);

    var loc = (tree.street || "Vienna") + (tree.district != null ? ", District " + tree.district : "");
    if (tree.distance_m != null) loc += " · " + Math.round(Number(tree.distance_m)) + " m away";
    box.appendChild(el("div", loc, "muted"));

    if (tree._picked) {
      var acts = el("div", "", "tree-actions stage-hide");
      var talkA = el("a", "🎙 Talk to this tree", "btn mini-btn");
      talkA.href = "talk.html?tree=" + encodeURIComponent(tree.tree_id);
      acts.appendChild(talkA);
      if (tree.street) {
        var sayBtn = el("button", "📋 Copy “I'm at " + tree.street + "”", "mini-btn");
        sayBtn.type = "button";
        sayBtn.addEventListener("click", function () {
          copyText("I'm at " + tree.street + ", Vienna.", sayBtn, "📋 Copy “I'm at " + tree.street + "”");
        });
        acts.appendChild(sayBtn);
      }
      box.appendChild(acts);
    }
  }

  /* ---------- Render Agent Log ---------- */
  function buildAgentRows(tree, adoptions) {
    var rows = [];
    if (tree && tree.address) rows.push(["01 HEARD", tree.address, null]);
    if (tree) {
      if (tree.demo === true) rows.push(["02 REGISTER", "Register slow or no match → honest demo fallback", null]);
      else {
        var away = tree.distance_m != null ? ", " + Math.round(Number(tree.distance_m)) + " m away" : "";
        rows.push(["02 REGISTER", "Matched " + commonName(tree.species) + " (since " + tree.planted + ")" + away, null]);
      }
      rows.push(["03 VISION", "Percept-1 speaks as this tree and reacts to camera leaves", null]);
    }
    adoptions.slice().reverse().slice(0, 3).forEach(function (item) {
      rows.push(["04 FUJI TX", "Adoption by " + (item.sponsor || "?") + " → #" + item.certificate_id + " · ", item]);
    });
    return rows;
  }

  function renderAgentList(target, rows) {
    clear(target);
    if (!rows.length) { target.appendChild(el("li", "Nothing yet.", "muted")); return; }
    rows.forEach(function (r) {
      var li = el("li", "", "step-row");
      li.appendChild(el("span", r[0], "step-badge"));
      var body = el("div", r[1]);
      if (r[2]) {
        var href = txHref(r[2].tx_url);
        if (href) body.appendChild(linkEl(href, "✓ Confirmed ↗"));
        else body.appendChild(document.createTextNode("⏳ Pending…"));
      }
      li.appendChild(body);
      target.appendChild(li);
    });
  }

  function renderAgent(tree, adoptions) {
    var rows = buildAgentRows(tree, adoptions);
    $("cnt-agent").textContent = String(rows.length);
    renderAgentList($("agent"), rows);
    var stageCard = $("stage-agent-card");
    stageCard.hidden = !stage;
    if (stage) renderAgentList($("stage-agent"), rows.slice(0, 3));
  }

  /* ---------- Certificates ---------- */
  function certNodes(item, fresh) {
    var wrap = el("div", "", "cert" + (fresh ? " cert-new" : ""));
    var head = el("div", "", "cert-head");
    var left = el("div", "", "row");
    left.appendChild(el("span", "#" + item.certificate_id + " · " + String(item.sponsor || "?"), "cert-title"));
    if (item.company) left.appendChild(el("span", "for " + item.company, "company-tag"));
    head.appendChild(left);
    head.appendChild(el("span", "€" + euro(item.amount) + " · play money", "amount-pill"));
    wrap.appendChild(head);

    var where = commonName(item.species) + (item.street ? " · " + item.street : "") + (item.time ? " · " + item.time : "");
    wrap.appendChild(el("div", where, "muted"));

    var actions = el("div", "", "cert-actions");
    var href = txHref(item.tx_url);
    if (href) {
      var row = el("div", "", "row");
      row.appendChild(linkEl(href, "✓ View on Snowtrace ↗", "tx-btn"));
      row.appendChild(copyButton(href));
      actions.appendChild(row);
      var h = shortHash(href);
      if (h) actions.appendChild(el("span", h, "mono muted"));
    } else {
      actions.appendChild(el("span", "⏳ Pending on Avalanche Fuji…", "muted"));
    }
    wrap.appendChild(actions);
    return wrap;
  }

  function renderCerts(adoptions) {
    var list = $("certs");
    var printBtn = $("print-cert");
    clear(list);
    var newest = adoptions.slice().reverse();
    $("cnt-certs").textContent = String(newest.length);
    var ids = newest.map(function (i) { return i.certificate_id; });

    if (!newest.length) {
      list.appendChild(el("li", "No adoptions yet — ask the tree to adopt it.", "muted"));
      printBtn.hidden = true;
      $("latest").hidden = true;
      return;
    }
    printBtn.hidden = false;
    newest.forEach(function (item) {
      var fresh = seenCerts && seenCerts.indexOf(item.certificate_id) === -1;
      var li = document.createElement("li");
      li.appendChild(certNodes(item, fresh));
      list.appendChild(li);
    });
    seenCerts = ids;

    var latest = $("latest");
    var latestBody = $("latest-body");
    clear(latestBody);
    latest.hidden = !stage;
    if (stage) latestBody.appendChild(certNodes(newest[0], false));

    var printArea = $("print-area");
    clear(printArea);
    printArea.appendChild(el("h2", "Call a Tree · Official Testnet Certificate"));
    printArea.appendChild(certNodes(newest[0], false));
    printArea.appendChild(el("p", "Data: City of Vienna – data.wien.gv.at (CC BY 4.0) · Testnet play money only."));
  }

  /* ---------- Company Impact Proof ---------- */
  function buildImpactCard(company, items, compact) {
    var card = el("article", "", "impact-card");
    var top = el("div", "", "between");
    top.appendChild(el("div", company, "company"));
    top.appendChild(el("span", "Impact proof", "badge"));
    card.appendChild(top);

    var ids = {};
    var sum = 0;
    items.forEach(function (i) { ids[i.tree_id] = true; sum += Number(i.amount) || 0; });
    var count = Object.keys(ids).length;

    var summary = el("div", "", "between");
    summary.appendChild(el("span", "Funds the care of " + count + " street tree" + (count === 1 ? "" : "s")));
    summary.appendChild(el("span", "€" + euro(sum) + " · play money", "mono"));
    card.appendChild(summary);

    if (!compact) {
      var ul = el("ul", "", "impact-trees");
      items.slice().reverse().forEach(function (i) {
        var li = document.createElement("li");
        li.textContent = commonName(i.species) + (i.street ? ", " + i.street : "") + (i.time ? " · " + i.time : "") + " · ";
        var href = txHref(i.tx_url);
        if (href) li.appendChild(linkEl(href, "✓ View TX ↗"));
        else li.appendChild(document.createTextNode("⏳ Pending"));
        ul.appendChild(li);
      });
      card.appendChild(ul);
    }

    card.appendChild(el("small", "The blockchain proves payment, tree number and time – not how the tree is doing.", "muted"));

    var expBtn = el("button", "⬇ Export audit proof (JSON)", "mini-btn stage-hide no-print");
    expBtn.type = "button";
    expBtn.addEventListener("click", function () {
      var payload = {
        company: company,
        generated_at: new Date().toISOString(),
        total_eur_testnet: Math.round(sum * 100) / 100,
        unique_trees: count,
        disclaimer: "The blockchain proves payment, tree number and time – not how the tree is doing.",
        data_credit: "Data: City of Vienna – data.wien.gv.at (CC BY 4.0)",
        trees: items.map(function (i) {
          return {
            certificate_id: i.certificate_id, tree_id: i.tree_id, species: i.species,
            street: i.street, amount: i.amount, time: i.time, tx_url: i.tx_url
          };
        })
      };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = slug(company) + "-call-a-tree-proof.json";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
    var btnRow = el("div", "", "row");
    btnRow.appendChild(expBtn);
    card.appendChild(btnRow);
    return card;
  }

  function renderImpact(adoptions) {
    var host = $("impact-list");
    var preview = $("impact-preview");
    clear(host);
    clear(preview);
    var groups = {};
    var order = [];
    adoptions.forEach(function (i) {
      if (!i.company) return;
      if (!groups[i.company]) { groups[i.company] = []; order.push(i.company); }
      groups[i.company].push(i);
    });
    $("cnt-impact").textContent = String(order.length);
    if (!order.length) {
      preview.hidden = true;
      host.appendChild(el("p", "No company adoptions yet — mention a company name when adopting.", "muted"));
      return;
    }
    preview.hidden = false;
    preview.appendChild(buildImpactCard(order[order.length - 1], groups[order[order.length - 1]], true));
    order.forEach(function (c) { host.appendChild(buildImpactCard(c, groups[c], false)); });
  }

  /* ---------- Plan B Voice (?speak=1) ---------- */
  function maybeSpeak(tree) {
    if (!speakMode || !voiceOn || !tree || tree.tree_id == null) return;
    if (spokenId === tree.tree_id || !window.speechSynthesis) return;
    spokenId = tree.tree_id;
    var line = "Hello, I'm a " + commonName(tree.species) + ". I have stood on " + (tree.street || "a Vienna street") + " since " + (tree.planted || "an unknown year") + ".";
    var u = new SpeechSynthesisUtterance(line);
    u.lang = "en-GB";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }

  function render(data) {
    lastData = data;
    var tree = data && data.current_tree ? data.current_tree : null;
    var adoptions = data && Array.isArray(data.adoptions) ? data.adoptions : [];
    var liveId = tree ? tree.tree_id : null;
    /* If a NEW live voice call switched the active tree, clear any manual map inspection! */
    if (liveId !== lastLiveTreeId) {
      lastLiveTreeId = liveId;
      if (selectedTree) {
        selectedTree = null;
        if (map && selectedMarker) { map.removeLayer(selectedMarker); selectedMarker = null; }
      }
    }
    renderTree(selectedTree || tree);
    renderAgent(tree, adoptions);
    renderCerts(adoptions);
    renderImpact(adoptions);
    updateMap(tree, adoptions);
    maybeSpeak(tree);
  }

  var pollTimer = null;
  function refreshOnce() {
    clearTimeout(pollTimer);
    fetch(activeUrl, { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (data) {
        var text = JSON.stringify(data);
        if (text !== lastJson) {
          lastJson = text;
          render(data);
        } else if (lastData) {
          maybeSpeak(lastData.current_tree);
        }
        setStatus(true);
      })
      .catch(function () {
        setStatus(false, usingSample ? "? Sample missing" : "? No live server — click Preview sample");
      })
      .then(function () { pollTimer = setTimeout(refreshOnce, 2000); });
  }

  $("nearby").addEventListener("change", function () {
    lastBboxKey = "";
    loadViewportTrees();
  });
  $("center-btn").addEventListener("click", function () {
    clearSelectedTree();
  });
  $("print-cert").addEventListener("click", function () { window.print(); });

  var speakBtn = $("speak");
  if (speakMode) {
    speakBtn.hidden = false;
    speakBtn.addEventListener("click", function () {
      voiceOn = true;
      speakBtn.textContent = "🔊 Voice on";
      if (lastData) maybeSpeak(lastData.current_tree);
    });
  }

  initMap();
  refreshOnce();
})();
