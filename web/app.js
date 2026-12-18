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
    ["<1900", "#1b4d2e", function (y) { return y < 1900; }],
    ["1900–49", "#2f7d4f", function (y) { return y >= 1900 && y < 1950; }],
    ["1950–89", "#49b879", function (y) { return y >= 1950 && y < 1990; }],
    ["1990–09", "#9ccc4a", function (y) { return y >= 1990 && y < 2010; }],
    ["2010+", "#e0b050", function (y) { return y >= 2010; }]
  ];

  var map = null;
  var treeMarker = null;
  var lastMapId = null;
  var adoptionLayer = null;
  var nearbyLayer = null;
  var nearbyKey = "";
  var nearbyAbort = null;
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
    return "#8ea396";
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

  function setStatus(live) {
    var pill = $("status");
    var txt = $("status-text");
    if (live) {
      pill.className = "status-pill live";
      txt.textContent = (usingSample ? "Sample · " : "Live · ") + clock();
    } else {
      pill.className = "status-pill warn";
      txt.textContent = "? Reconnecting…";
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

  function copyButton(url) {
    var b = el("button", "Copy link", "mini-btn stage-hide no-print");
    b.type = "button";
    b.addEventListener("click", function () {
      function done() {
        b.textContent = "✓ Copied";
        setTimeout(function () { b.textContent = "Copy link"; }, 1800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(function () { fallbackCopy(url, done); });
      } else fallbackCopy(url, done);
    });
    return b;
  }
  function fallbackCopy(url, done) {
    var area = document.createElement("textarea");
    area.value = url;
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy"); done(); } catch (e) {}
    area.remove();
  }

  /* ---------- Theme Toggle ---------- */
  var themeBtn = $("theme-toggle");
  function applyTheme(t) {
    if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t);
    else document.documentElement.removeAttribute("data-theme");
    var isDark = t === "dark" || (!t && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    themeBtn.textContent = isDark ? "☀" : "☾";
  }
  var savedTheme = null;
  try { savedTheme = localStorage.getItem("callatree_theme"); } catch (e) {}
  applyTheme(savedTheme || "dark");
  themeBtn.addEventListener("click", function () {
    var cur = document.documentElement.getAttribute("data-theme");
    var next = cur === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem("callatree_theme", next); } catch (e) {}
  });

  /* ---------- Sample / Live Toggle ---------- */
  var sampleBtn = $("sample-toggle");
  function updateSampleBtn() {
    sampleBtn.textContent = usingSample ? "Switch to live" : "Preview sample";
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
      map = L.map("map", { preferCanvas: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
      }).addTo(map);
      nearbyLayer = L.layerGroup().addTo(map);
      adoptionLayer = L.layerGroup().addTo(map);
      map.setView([48.2082, 16.3738], 12);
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

  function loadNearby(tree) {
    if (!map || !nearbyLayer) return;
    var on = $("nearby").checked;
    var lbl = $("nearby-label");
    if (!on || !tree || !isFinite(Number(tree.lat)) || !isFinite(Number(tree.lon))) {
      nearbyLayer.clearLayers();
      $("legend").hidden = true;
      lbl.textContent = "Nearby Vienna trees (250 m)";
      nearbyKey = "";
      return;
    }
    var key = String(tree.tree_id);
    if (key === nearbyKey) return;
    nearbyKey = key;
    if (nearbyAbort) nearbyAbort.abort();
    nearbyAbort = new AbortController();
    var lat = Number(tree.lat);
    var lon = Number(tree.lon);
    var dLat = 250 / 111000;
    var dLon = 250 / (111000 * Math.cos(lat * Math.PI / 180));
    var bbox = [lon - dLon, lat - dLat, lon + dLon, lat + dLat, "EPSG:4326"].join(",");
    var url = "https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien:BAUMKATOGD&srsName=EPSG:4326&outputFormat=json&maxFeatures=600&propertyName=BAUM_ID,GATTUNG_ART,PFLANZJAHR,OBJEKT_STRASSE,SHAPE&bbox=" + encodeURIComponent(bbox);
    var timer = setTimeout(function () { nearbyAbort.abort(); }, 3500);
    fetch(url, { signal: nearbyAbort.signal })
      .then(function (r) { if (!r.ok) throw new Error("wfs"); return r.json(); })
      .then(function (geo) {
        clearTimeout(timer);
        if (nearbyKey !== key) return;
        nearbyLayer.clearLayers();
        var features = (geo && geo.features) || [];
        var drawn = 0;
        features.forEach(function (f) {
          var p = f.properties || {};
          var year = Number(p.PFLANZJAHR);
          var c = f.geometry && f.geometry.coordinates;
          if (!year || !c || /^Jungbaum/i.test(String(p.GATTUNG_ART || ""))) return;
          var pop = el("div");
          pop.appendChild(el("strong", commonName(p.GATTUNG_ART)));
          pop.appendChild(el("div", "Standing here since " + year));
          var st = cleanStreet(p.OBJEKT_STRASSE);
          if (st) pop.appendChild(el("div", st));
          L.circleMarker([c[1], c[0]], {
            radius: 4,
            color: yearColor(year),
            weight: 1,
            fillColor: yearColor(year),
            fillOpacity: 0.88
          }).bindPopup(pop).addTo(nearbyLayer);
          drawn += 1;
        });
        if (drawn) {
          paintLegend();
          lbl.textContent = "Nearby Vienna trees (" + drawn + " within 250 m)";
        } else {
          $("legend").hidden = true;
        }
      })
      .catch(function () {
        clearTimeout(timer);
        if (nearbyKey === key) nearbyKey = "";
      });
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
    if (treeMarker) { map.removeLayer(treeMarker); treeMarker = null; }
    adoptionLayer.clearLayers();

    adoptions.forEach(function (item) {
      if (!isFinite(Number(item.lat)) || !isFinite(Number(item.lon))) return;
      var company = item.company ? String(item.company) : "";
      var marker = L.circleMarker([Number(item.lat), Number(item.lon)], {
        radius: 8,
        color: company ? "#9a6d14" : "#1d6442",
        weight: 2.5,
        fillColor: company ? "#ebb95d" : "#49b879",
        fillOpacity: 0.95
      }).addTo(adoptionLayer);
      marker.bindTooltip(company || String(item.sponsor || "Sponsor"), {
        permanent: true,
        direction: "top",
        offset: [0, -8],
        className: "tree-tip"
      });
    });

    if (tree && isFinite(Number(tree.lat)) && isFinite(Number(tree.lon))) {
      var here = [Number(tree.lat), Number(tree.lon)];
      treeMarker = L.circleMarker(here, {
        radius: 13,
        color: "#ffffff",
        weight: 3.5,
        fillColor: "#1d6442",
        fillOpacity: 1
      }).addTo(map);
      var popup = el("div");
      popup.appendChild(el("strong", commonName(tree.species)));
      if (tree.street) popup.appendChild(el("div", tree.street));
      treeMarker.bindPopup(popup);
      if (tree.tree_id !== lastMapId) {
        if (lastMapId == null || reduceMotion) map.setView(here, 17);
        else map.flyTo(here, 17, { duration: 1.1 });
        lastMapId = tree.tree_id;
      }
    }
    loadNearby(tree);
  }

  /* ---------- Render Tree ---------- */
  function renderTree(tree) {
    var box = $("tree");
    var idChip = $("tree-id-chip");
    clear(box);
    if (!tree) {
      idChip.hidden = true;
      box.appendChild(el("p", "Waiting for a call — tell the tree where you are in Vienna.", "muted"));
      return;
    }
    if (tree.tree_id != null) {
      idChip.textContent = "#" + tree.tree_id;
      idChip.hidden = false;
    } else idChip.hidden = true;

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

    var placeBar = el("div", "", "place-bar");
    var loc = (tree.street || "Vienna") + (tree.district != null ? ", District " + tree.district : "");
    if (tree.distance_m != null) loc += " · " + Math.round(Number(tree.distance_m)) + " m away";
    placeBar.appendChild(el("span", loc));
    if (isFinite(Number(tree.lat)) && isFinite(Number(tree.lon))) {
      var mapHref = "https://www.openstreetmap.org/?mlat=" + Number(tree.lat) + "&mlon=" + Number(tree.lon) + "#map=17/" + Number(tree.lat) + "/" + Number(tree.lon);
      placeBar.appendChild(linkEl(mapHref, "Open map ↗", "mini-btn stage-hide no-print"));
    }
    box.appendChild(placeBar);
  }

  /* ---------- Render Agent Log ---------- */
  function buildAgentRows(tree, adoptions) {
    var rows = [];
    if (tree && tree.address) rows.push(["01 HEARD", tree.address, null]);
    if (tree) {
      if (tree.demo === true) rows.push(["02 REGISTER", "City register slow or no match → honest fallback to demo tree", null]);
      else {
        var away = tree.distance_m != null ? ", " + Math.round(Number(tree.distance_m)) + " m away" : "";
        rows.push(["02 REGISTER", "Matched " + commonName(tree.species) + " (since " + tree.planted + ")" + away + (tree.street ? " on " + tree.street : ""), null]);
      }
      rows.push(["03 VISION", "Percept-1 speaks as this tree and reacts to leaves shown via camera", null]);
    }
    adoptions.slice().reverse().slice(0, 3).forEach(function (item) {
      rows.push(["04 FUJI TX", "Adoption by " + (item.sponsor || "?") + " → Certificate #" + item.certificate_id + " · ", item]);
    });
    return rows;
  }

  function renderAgentList(target, rows) {
    clear(target);
    if (!rows.length) {
      target.appendChild(el("li", "Nothing yet.", "muted"));
      return;
    }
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
    top.appendChild(el("span", "Company impact proof", "badge"));
    card.appendChild(top);

    var ids = {};
    var sum = 0;
    items.forEach(function (i) { ids[i.tree_id] = true; sum += Number(i.amount) || 0; });
    var count = Object.keys(ids).length;

    var summary = el("div", "", "between");
    summary.appendChild(el("span", "Funds the care of " + count + " street tree" + (count === 1 ? "" : "s") + " in Vienna"));
    summary.appendChild(el("span", "€" + euro(sum) + " · testnet play money", "mono"));
    card.appendChild(summary);

    if (!compact) {
      var ul = el("ul", "", "impact-trees");
      items.slice().reverse().forEach(function (i) {
        var li = document.createElement("li");
        li.textContent = commonName(i.species) + (i.street ? ", " + i.street : "") + (i.time ? " · " + i.time : "") + " · ";
        var href = txHref(i.tx_url);
        if (href) li.appendChild(linkEl(href, "✓ View transaction ↗"));
        else li.appendChild(document.createTextNode("⏳ Pending"));
        ul.appendChild(li);
      });
      card.appendChild(ul);
    }

    card.appendChild(el("small", "The blockchain proves payment, tree number and time – not how the tree is doing.", "muted"));

    var btnRow = el("div", "", "row");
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
      host.appendChild(el("p", "No company adoptions yet — mention a company name when adopting a tree.", "muted"));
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
    renderTree(tree);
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
      .catch(function () { setStatus(false); })
      .then(function () { pollTimer = setTimeout(refreshOnce, 2000); });
  }

  $("nearby").addEventListener("change", function () {
    nearbyKey = "";
    if (lastData) loadNearby(lastData.current_tree || null);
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
