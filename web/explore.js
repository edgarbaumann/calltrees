// Explore page: all of Vienna's register trees on one map.
// City view: districts (precomputed in districts.json) and all trees planted before 1900 (veterans.json).
// Zoom 15+: every tree in view, live from the City of Vienna WFS service (CORS is open).
(function () {
  "use strict";
  var params = new URLSearchParams(location.search);
  if (params.get("stage") === "1") document.body.classList.add("stage");
  if (params.get("embed") === "1") document.body.classList.add("embed"); // map only, e.g. inside pitch.html

  var LIVE_ZOOM = 15;
  var MAX_LIVE = 3000;
  var WFS = "https://data.wien.gv.at/daten/geo?service=WFS&version=1.1.0&request=GetFeature" +
    "&typeName=ogdwien:BAUMKATOGD&srsName=EPSG:4326&outputFormat=json&maxFeatures=" + MAX_LIVE +
    "&propertyName=BAUM_ID,GATTUNG_ART,PFLANZJAHR,BAUMHOEHE_TXT,STAMMUMFANG,OBJEKT_STRASSE,SHAPE&bbox=";

  var GENUS = {
    Acer: "maple", Tilia: "lime tree", Fraxinus: "ash", Aesculus: "horse chestnut", Celtis: "hackberry",
    Populus: "poplar", Pinus: "pine", Prunus: "cherry tree", Platanus: "plane tree", Carpinus: "hornbeam",
    Robinia: "black locust", Ulmus: "elm", Gleditsia: "honey locust", Pyrus: "pear tree", Quercus: "oak",
    Sophora: "pagoda tree", Styphnolobium: "pagoda tree", Corylus: "hazel", Koelreuteria: "golden rain tree",
    Betula: "birch", Juglans: "walnut", Picea: "spruce", Ailanthus: "tree of heaven", Malus: "apple tree",
    Taxus: "yew", Ginkgo: "ginkgo", Salix: "willow", Fagus: "beech", Catalpa: "catalpa", Morus: "mulberry",
    Crataegus: "hawthorn", Paulownia: "foxglove tree", Sambucus: "elder", Sorbus: "rowan", Zelkova: "zelkova",
    Hibiscus: "hibiscus", Cercis: "redbud", Liriodendron: "tulip tree", Alnus: "alder",
    Chamaecyparis: "false cypress", Cornus: "dogwood", Amelanchier: "serviceberry",
    Gymnocladus: "Kentucky coffee tree", Magnolia: "magnolia", Thuja: "thuja", Ostrya: "hop hornbeam",
    Liquidambar: "sweetgum", Larix: "larch", Abies: "fir", Cedrus: "cedar", Metasequoia: "dawn redwood"
  };
  // Same colours as the live page (app.js), so both maps read the same.
  var YEARS = [
    ["Before 1900", "#10b981", 1900],
    ["1900–1949", "#22c55e", 1950],
    ["1950–1989", "#4ade80", 1990],
    ["1990–2009", "#a3e635", 2010],
    ["2010 and later", "#f59e0b", 99999]
  ];
  var TILES = {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
  };

  var filter = ["young", "old"].indexOf(params.get("filter")) >= 0 ? params.get("filter") : "all";
  var districts = [];
  var veterans = null;
  var map, tileLayer, districtLayer, veteranLayer, liveLayer, oldestLayer;
  var liveAbort = null, moveTimer = null;

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, text, cls) {
    var e = document.createElement(tag);
    if (text != null) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  function fmt(n) { return Number(n).toLocaleString("en-US"); }
  function genus(species) { return String(species || "").trim().split(/\s+/)[0] || ""; }
  function commonName(species) {
    var g = genus(species);
    var name = GENUS[g] || g || "tree";
    return name.charAt(0).toUpperCase() + name.slice(1);
  }
  function cleanStreet(s) {
    return String(s || "").replace(/^\s*\d+\.,\s*/, "").replace(/,\s*(AMT|MA\s?\d+|D\d+)\s*$/i, "").trim();
  }
  function yearColor(y) {
    if (!y) return "#9ca3af";
    for (var i = 0; i < YEARS.length; i++) if (y < YEARS[i][2]) return YEARS[i][1];
    return YEARS[YEARS.length - 1][1];
  }
  function passes(y) {
    if (filter === "young") return y >= 2020;
    if (filter === "old") return y > 0 && y < 1900;
    return true;
  }
  function info(text) { $("info").textContent = text; }

  function popupNode(t) {
    var box = el("div", null, "pop");
    box.appendChild(el("b", commonName(t.species)));
    box.appendChild(el("div", t.species || "", "small muted"));
    if (t.planted) box.appendChild(el("div", "Planted " + t.planted));
    var size = [];
    if (t.height && !/nicht bekannt/i.test(t.height)) size.push(t.height);
    if (t.trunk_cm) size.push("trunk " + t.trunk_cm + " cm");
    if (size.length) box.appendChild(el("div", size.join(" · ")));
    var street = cleanStreet(t.street);
    if (street) box.appendChild(el("div", street));
    box.appendChild(el("div", "Tree ID " + t.tree_id, "small muted"));
    var a = el("a", "🎙 Talk to this tree");
    a.href = "talk.html";
    box.appendChild(a);
    if (street) box.appendChild(el("div", "Say: “I'm at " + street + ", Vienna.”", "small muted"));
    return box;
  }

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }
  function applyTileLayer() {
    if (!map || !window.L || tileLayer) return;
    tileLayer = L.tileLayer(TILES.url, {
      maxZoom: 19, attribution: "© OpenStreetMap contributors"
    }).addTo(map);
  }

  /* ---------- map ---------- */
  function initMap() {
    if (!window.L) { info("Map not available – the tables still work."); $("map").hidden = true; return; }
    // ?at=48.2132,16.4072 opens zoomed in around one place (e.g. the current tree).
    var at = (params.get("at") || "").split(",").map(Number);
    var start = at.length === 2 && isFinite(at[0]) && isFinite(at[1]) ? [[at[0], at[1]], 17] : [[48.2082, 16.3738], 11];
    map = L.map("map", { preferCanvas: true }).setView(start[0], start[1]);
    applyTileLayer();
    districtLayer = L.layerGroup().addTo(map);
    veteranLayer = L.layerGroup().addTo(map);
    liveLayer = L.layerGroup().addTo(map);
    oldestLayer = L.layerGroup().addTo(map);
    map.on("moveend", function () {
      clearTimeout(moveTimer);
      moveTimer = setTimeout(redraw, 350);
    });
  }

  function drawDistricts() {
    districtLayer.clearLayers();
    var key = filter === "young" ? "young_since_2020" : "trees";
    var max = Math.max.apply(null, districts.map(function (d) { return d[key]; }));
    districts.forEach(function (d) {
      var r = 8 + 26 * Math.sqrt(d[key] / max);
      var label = d.district + ". " + d.name + ": " + fmt(d[key]) + (filter === "young" ? " trees planted since 2020" : " trees");
      L.circleMarker([d.lat, d.lon], {
        radius: r, color: "#1b4d2e", weight: 1.5, fillColor: filter === "young" ? "#e0b050" : "#5fbf86", fillOpacity: 0.55
      }).bindTooltip(label).on("click", function () { map.flyTo([d.lat, d.lon], LIVE_ZOOM + 1); }).addTo(districtLayer);
    });
  }

  function drawOldest() {
    oldestLayer.clearLayers();
    districts.forEach(function (d) {
      var t = d.oldest;
      if (!t) return;
      L.circleMarker([t.lat, t.lon], { radius: 7, color: "#fff", weight: 2.5, fillColor: "#1b4d2e", fillOpacity: 1 })
        .bindTooltip("Oldest in " + d.name + ": " + commonName(t.species).toLowerCase() + ", " + t.planted)
        .bindPopup(function () { return popupNode(t); })
        .addTo(oldestLayer);
    });
  }

  function loadVeterans() {
    if (veterans) return Promise.resolve(veterans);
    return fetch("veterans.json").then(function (r) { return r.json(); }).then(function (j) {
      veterans = j.trees.map(function (a) {
        return { tree_id: a[0], lat: a[1], lon: a[2], planted: a[3], species: a[4], street: a[5], trunk_cm: a[6], height: a[7] };
      });
      return veterans;
    });
  }

  function drawVeterans() {
    loadVeterans().then(function (list) {
      veteranLayer.clearLayers();
      if (filter !== "old" || map.getZoom() >= LIVE_ZOOM) return;
      list.forEach(function (t) {
        L.circleMarker([t.lat, t.lon], { radius: 4, stroke: false, fillColor: "#1b4d2e", fillOpacity: 0.85 })
          .bindPopup(function () { return popupNode(t); }).addTo(veteranLayer);
      });
      info(fmt(list.length) + " trees planted before 1900, all over Vienna · click one");
    }).catch(function () { info("Could not load the veterans list."); });
  }

  function loadLive() {
    var b = map.getBounds();
    var bbox = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(function (n) { return n.toFixed(5); }).join(",") + ",EPSG:4326";
    if (liveAbort) liveAbort.abort();
    var ctrl = new AbortController();
    liveAbort = ctrl;
    var timer = setTimeout(function () { ctrl.abort(); }, 8000);
    info("Loading trees from the city register …");
    fetch(WFS + bbox, { signal: ctrl.signal })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (geo) {
        clearTimeout(timer);
        if (liveAbort !== ctrl) return;
        liveLayer.clearLayers();
        var z = map.getZoom();
        var radius = z >= 18 ? 6 : z >= 17 ? 5 : 3.5;
        var feats = geo.features || [];
        var shown = 0;
        feats.forEach(function (f) {
          var p = f.properties || {};
          var c = f.geometry && f.geometry.coordinates;
          var y = Number(p.PFLANZJAHR) || 0;
          if (!c || !y || /^Jungbaum/.test(p.GATTUNG_ART || "") || !passes(y)) return;
          var t = { tree_id: p.BAUM_ID, lat: c[1], lon: c[0], planted: y, species: p.GATTUNG_ART, street: p.OBJEKT_STRASSE, trunk_cm: p.STAMMUMFANG, height: p.BAUMHOEHE_TXT };
          L.circleMarker([t.lat, t.lon], { radius: radius, stroke: z >= 17, color: "#1d2420", weight: 0.5, fillColor: yearColor(y), fillOpacity: 0.9 })
            .bindPopup(function () { return popupNode(t); }).addTo(liveLayer);
          shown++;
        });
        var what = filter === "young" ? " young trees" : filter === "old" ? " veterans" : " trees";
        info(feats.length >= MAX_LIVE
          ? fmt(shown) + what + " shown – more in this area, zoom in for all"
          : fmt(shown) + what + " in view · live from the City of Vienna register");
      })
      .catch(function (e) {
        clearTimeout(timer);
        if (e.name === "AbortError" && liveAbort !== ctrl) return;
        info("Tree register not reachable right now – the rest of the page still works.");
      });
  }

  function redraw() {
    if (!map) return;
    var live = map.getZoom() >= LIVE_ZOOM;
    if (live) {
      districtLayer.clearLayers();
      veteranLayer.clearLayers();
      loadLive();
    } else {
      if (liveAbort) { var old = liveAbort; liveAbort = null; old.abort(); }
      liveLayer.clearLayers();
      if (filter === "old") { districtLayer.clearLayers(); drawVeterans(); }
      else {
        veteranLayer.clearLayers();
        drawDistricts();
        info("Click a district or zoom in to see every single tree.");
      }
    }
  }

  function paintLegend() {
    var box = $("legend");
    box.replaceChildren();
    YEARS.forEach(function (y) {
      var s = el("span");
      var i = el("i"); i.style.background = y[1];
      s.appendChild(i); s.appendChild(document.createTextNode("planted " + y[0].toLowerCase()));
      box.appendChild(s);
    });
    var s = el("span");
    var i = el("i"); i.style.background = "#1b4d2e"; i.style.outline = "2px solid #fff"; i.style.boxShadow = "0 0 0 3px #1b4d2e";
    s.appendChild(i); s.appendChild(document.createTextNode("oldest tree of a district"));
    box.appendChild(s);
  }

  /* ---------- side panels ---------- */
  function renderTables(data) {
    $("s-trees").textContent = fmt(data.trees_counted);
    $("s-young").textContent = fmt(districts.reduce(function (a, d) { return a + d.young_since_2020; }, 0));
    $("s-old").textContent = fmt(districts.reduce(function (a, d) { return a + d.before_1900; }, 0));

    var body = $("districts");
    body.replaceChildren();
    districts.slice().sort(function (a, b) { return b.trees - a.trees; }).forEach(function (d) {
      var tr = el("tr");
      tr.tabIndex = 0;
      tr.appendChild(el("td", d.district + ". " + d.name));
      tr.appendChild(el("td", fmt(d.trees), "num"));
      tr.appendChild(el("td", fmt(d.young_since_2020), "num"));
      tr.appendChild(el("td", fmt(d.before_1900), "num"));
      function go() { if (map) { map.flyTo([d.lat, d.lon], LIVE_ZOOM + 1); $("map").scrollIntoView({ behavior: "smooth", block: "center" }); } }
      tr.addEventListener("click", go);
      tr.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
      body.appendChild(tr);
    });

    var ol = $("oldest");
    ol.replaceChildren();
    districts.filter(function (d) { return d.oldest; }).slice().sort(function (a, b) { return a.oldest.planted - b.oldest.planted; }).forEach(function (d) {
      var t = d.oldest;
      var li = el("li");
      var btn = el("button", commonName(t.species) + ", planted " + t.planted);
      btn.type = "button";
      btn.addEventListener("click", function () {
        if (!map) return;
        map.flyTo([t.lat, t.lon], 18);
        $("map").scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(function () { L.popup().setLatLng([t.lat, t.lon]).setContent(popupNode(t)).openOn(map); }, 1300);
      });
      li.appendChild(btn);
      li.appendChild(el("div", d.district + ". " + d.name + (cleanStreet(t.street) ? " · " + cleanStreet(t.street) : ""), "small muted"));
      ol.appendChild(li);
    });
  }

  /* ---------- filters ---------- */
  Array.prototype.forEach.call(document.querySelectorAll("[data-filter]"), function (b) {
    b.addEventListener("click", function () {
      filter = b.getAttribute("data-filter");
      Array.prototype.forEach.call(document.querySelectorAll("[data-filter]"), function (o) {
        o.setAttribute("aria-pressed", String(o === b));
      });
      redraw();
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll("[data-filter]"), function (o) {
    o.setAttribute("aria-pressed", String(o.getAttribute("data-filter") === filter));
  });

  /* ---------- start ---------- */
  var themeBtn = $("theme-toggle");
  if (themeBtn) {
    themeBtn.textContent = currentTheme() === "dark" ? "☀" : "☾";
    themeBtn.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      themeBtn.textContent = next === "dark" ? "☀" : "☾";
      try { localStorage.setItem("callatree_theme", next); } catch (e) {}
      applyTileLayer();
    });
  }
  var searchEl = $("district-search");
  if (searchEl) {
    searchEl.addEventListener("input", function () {
      var q = searchEl.value.trim().toLowerCase();
      Array.prototype.forEach.call($("districts").querySelectorAll("tr"), function (tr) {
        tr.hidden = q && tr.textContent.toLowerCase().indexOf(q) === -1;
      });
    });
  }
  initMap();
  paintLegend();
  fetch("districts.json")
    .then(function (r) { return r.json(); })
    .then(function (data) {
      districts = data.districts || [];
      renderTables(data);
      if (map) { drawOldest(); redraw(); }
    })
    .catch(function () { info("Could not load district numbers."); if (map) redraw(); });
})();
