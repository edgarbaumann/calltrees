const DATA_URL = new URLSearchParams(location.search).get("data") || (location.port === "5500" ? "sample.json" : "/api/state");

(function () {
  var params = new URLSearchParams(location.search);
  var stage = params.get("stage") === "1";
  var speakMode = params.get("speak") === "1";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (stage) document.body.classList.add("stage");

  var GENUS = {
    Fraxinus: "Ash", Ginkgo: "Ginkgo", Tilia: "Linden", Platanus: "Plane tree",
    Acer: "Maple", Aesculus: "Horse chestnut", Populus: "Poplar", Quercus: "Oak",
    Fagus: "Beech", Betula: "Birch", Hibiscus: "Hibiscus", Robinia: "Black locust",
    Salix: "Willow", Carpinus: "Hornbeam", Ulmus: "Elm", Prunus: "Cherry",
    Juglans: "Walnut", Pinus: "Pine", Picea: "Spruce", Sophora: "Pagoda tree",
    Ailanthus: "Tree of heaven", Celtis: "Hackberry", Sorbus: "Rowan", Corylus: "Hazel",
    Magnolia: "Magnolia", Liquidambar: "Sweetgum", Liriodendron: "Tulip tree",
    Crataegus: "Hawthorn", Malus: "Apple tree", Pyrus: "Pear tree", Alnus: "Alder",
    Taxus: "Yew", Larix: "Larch", Catalpa: "Catalpa", Paulownia: "Empress tree"
  };
  var YEAR_STOPS = [
    ["Before 1900", "#1b4d2e", function (y) { return y < 1900; }],
    ["1900–1949", "#2f7d4f", function (y) { return y >= 1900 && y < 1950; }],
    ["1950–1989", "#5fbf86", function (y) { return y >= 1950 && y < 1990; }],
    ["1990–2009", "#9ccc4a", function (y) { return y >= 1990 && y < 2010; }],
    ["2010 and later", "#e0b050", function (y) { return y >= 2010; }]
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

  function el(tag, text, className) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function commonName(species) {
    if (!species) return "Tree";
    var genus = String(species).split(/[\s']/)[0];
    return GENUS[genus] || genus;
  }

  function germanName(species) {
    var match = String(species || "").match(/\(([^)]+)\)/);
    return match ? match[1] : "";
  }

  function latinName(species) {
    return String(species || "").replace(/\s*\([^)]*\)\s*$/, "");
  }

  function upTo(value) {
    var match = String(value || "").match(/^0\s*-\s*(.+)$/);
    return match ? "Up to " + match[1].trim() : String(value || "");
  }

  function yearColor(year) {
    for (var i = 0; i < YEAR_STOPS.length; i++) {
      if (YEAR_STOPS[i][2](year)) return YEAR_STOPS[i][1];
    }
    return "#5b665f";
  }

  function shortHash(url) {
    var match = String(url || "").match(/0x[0-9a-fA-F]+/);
    if (!match) return "";
    var hash = match[0];
    if (hash.length <= 12) return hash;
    return hash.slice(0, 6) + "…" + hash.slice(-4);
  }

  function txHref(url) {
    return typeof url === "string" && url.indexOf("https://") === 0 ? url : "";
  }

  function euro(amount) {
    var number = Number(amount);
    if (!isFinite(number)) return "0";
    return String(Math.round(number * 100) / 100);
  }

  function clock() {
    var now = new Date();
    function two(n) { return (n < 10 ? "0" : "") + n; }
    return two(now.getHours()) + ":" + two(now.getMinutes()) + ":" + two(now.getSeconds());
  }

  function setStatus(live) {
    var node = document.getElementById("status");
    node.textContent = live ? "▶ Live · updated " + clock() : "? Reconnecting…";
  }

  function linkEl(href, label) {
    var a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = label;
    return a;
  }

  function copyButton(url) {
    var button = el("button", "Copy link");
    button.type = "button";
    button.className = "stage-hide no-print";
    button.addEventListener("click", function () {
      function done() {
        button.textContent = "Copied";
        setTimeout(function () { button.textContent = "Copy link"; }, 2000);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(function () { fallbackCopy(url, done); });
      } else {
        fallbackCopy(url, done);
      }
    });
    return button;
  }

  function fallbackCopy(url, done) {
    var area = document.createElement("textarea");
    area.value = url;
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy"); done(); } catch (err) { /* leave the button as it is */ }
    area.remove();
  }

  function slug(name) {
    return String(name || "company").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "company";
  }

  function initMap() {
    var fallback = document.getElementById("map-fallback");
    if (typeof L === "undefined") {
      fallback.hidden = false;
      return;
    }
    try {
      map = L.map("map", { preferCanvas: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
      }).addTo(map);
      adoptionLayer = L.layerGroup().addTo(map);
      nearbyLayer = L.layerGroup().addTo(map);
      map.setView([48.2082, 16.3738], 12);
      if (window.ResizeObserver) {
        new ResizeObserver(function () { if (map) map.invalidateSize(); }).observe(document.getElementById("map"));
      }
    } catch (err) {
      fallback.hidden = false;
      map = null;
    }
  }

  function paintLegend() {
    var box = document.getElementById("legend");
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
    var on = document.getElementById("nearby").checked;
    if (!on || !tree || !isFinite(Number(tree.lat)) || !isFinite(Number(tree.lon))) {
      nearbyLayer.clearLayers();
      document.getElementById("legend").hidden = true;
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
    var bbox = [lat - dLat, lon - dLon, lat + dLat, lon + dLon, "urn:ogc:def:crs:EPSG::4326"].join(",");
    var url = "https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien:BAUMKATOGD&srsName=EPSG:4326&outputFormat=json&maxFeatures=600&bbox=" + encodeURIComponent(bbox);
    var timer = setTimeout(function () { nearbyAbort.abort(); }, 3500);
    fetch(url, { signal: nearbyAbort.signal })
      .then(function (res) { if (!res.ok) throw new Error("wfs"); return res.json(); })
      .then(function (geo) {
        clearTimeout(timer);
        if (nearbyKey !== key) return;
        nearbyLayer.clearLayers();
        var features = (geo && geo.features) || [];
        var drawn = 0;
        features.forEach(function (feature) {
          var props = feature.properties || {};
          var year = Number(props.PFLANZJAHR);
          var coords = feature.geometry && feature.geometry.coordinates;
          if (!year || !coords) return;
          L.circleMarker([coords[1], coords[0]], {
            radius: 4,
            color: yearColor(year),
            weight: 1,
            fillColor: yearColor(year),
            fillOpacity: 0.9
          }).addTo(nearbyLayer);
          drawn += 1;
        });
        if (drawn) paintLegend();
        else document.getElementById("legend").hidden = true;
      })
      .catch(function () {
        clearTimeout(timer);
        if (nearbyKey === key) nearbyKey = "";
      });
  }

  function updateMap(tree, adoptions) {
    var osm = document.getElementById("osm-link");
    var explore = document.getElementById("explore-link");
    if (tree && isFinite(Number(tree.lat)) && isFinite(Number(tree.lon))) {
      var lat = Number(tree.lat);
      var lon = Number(tree.lon);
      osm.href = "https://www.openstreetmap.org/?mlat=" + lat + "&mlon=" + lon + "#map=17/" + lat + "/" + lon;
      if (explore) explore.href = "explore.html?at=" + lat.toFixed(5) + "," + lon.toFixed(5);
    }
    if (!map) return;
    if (treeMarker) {
      map.removeLayer(treeMarker);
      treeMarker = null;
    }
    adoptionLayer.clearLayers();
    if (tree && isFinite(Number(tree.lat)) && isFinite(Number(tree.lon))) {
      var here = [Number(tree.lat), Number(tree.lon)];
      treeMarker = L.circleMarker(here, {
        radius: 13,
        color: "#1d2420",
        weight: 3,
        fillColor: "#2f7d4f",
        fillOpacity: 1
      }).addTo(map);
      var popup = el("div");
      popup.appendChild(el("strong", commonName(tree.species)));
      if (tree.street) popup.appendChild(el("div", tree.street));
      treeMarker.bindPopup(popup);
      if (tree.tree_id !== lastMapId) {
        if (lastMapId == null || reduceMotion) map.setView(here, 17);
        else map.flyTo(here, 17);
        lastMapId = tree.tree_id;
      }
    }
    adoptions.forEach(function (item) {
      if (!isFinite(Number(item.lat)) || !isFinite(Number(item.lon))) return;
      var company = item.company ? String(item.company) : "";
      var marker = L.circleMarker([Number(item.lat), Number(item.lon)], {
        radius: 8,
        color: company ? "#8a6a12" : "#2f7d4f",
        weight: 2,
        fillColor: company ? "#e0b050" : "#5fbf86",
        fillOpacity: 0.95
      }).addTo(adoptionLayer);
      marker.bindTooltip(company || String(item.sponsor || "Sponsor"), {
        permanent: true,
        direction: "top",
        className: "tree-tip"
      });
    });
    loadNearby(tree);
  }

  function renderTree(tree) {
    var box = document.getElementById("tree");
    clear(box);
    if (!tree) {
      box.appendChild(el("p", "Waiting for a call. Tell the tree where you are.", "muted"));
      return;
    }
    box.appendChild(el("p", commonName(tree.species), "tree-name"));
    var german = germanName(tree.species);
    if (german) box.appendChild(el("div", german));
    var latin = latinName(tree.species);
    if (latin) box.appendChild(el("div", latin, "latin"));
    if (tree.demo === true) box.appendChild(el("div", "■ Demo tree (fallback)", "demo"));
    var facts = el("div", "", "facts");
    function tile(label, value, extra) {
      if (value == null || value === "") return;
      var cell = el("div", "", "fact" + (extra ? " stage-extra" : ""));
      cell.appendChild(el("b", label));
      cell.appendChild(el("div", value));
      facts.appendChild(cell);
    }
    tile("Standing here since", tree.planted);
    tile("Height", upTo(tree.height));
    tile("Crown", upTo(tree.crown), true);
    tile("Trunk circumference", tree.trunk_cm != null ? tree.trunk_cm + " cm" : "", true);
    var place = tree.street ? tree.street + (tree.district != null ? ", district " + tree.district : "") : "";
    tile("Street & District", place);
    tile("Distance", tree.distance_m != null ? Math.round(Number(tree.distance_m)) + " m from the address" : "", true);
    box.appendChild(facts);
  }

  function renderAgent(tree, adoptions) {
    var list = document.getElementById("agent");
    clear(list);
    var rows = [];
    if (tree && tree.address) rows.push("Heard: " + tree.address);
    if (tree) {
      if (tree.demo === true) rows.push("Register slow or no match → honest fallback to demo tree");
      else {
        var away = tree.distance_m != null ? ", " + Math.round(Number(tree.distance_m)) + " m away" : "";
        rows.push("Looked up Vienna's open tree register → " + commonName(tree.species) + away + (tree.street ? " on " + tree.street : ""));
      }
    }
    rows.push("Voice & camera: Percept-1 speaks as this tree and inspects leaves via camera");
    if (!rows.length) {
      list.appendChild(el("li", "Nothing yet.", "muted"));
      return;
    }
    rows.forEach(function (line) { list.appendChild(el("li", line)); });
    adoptions.slice().reverse().slice(0, 3).forEach(function (item) {
      var li = el("li", "Adoption by " + (item.sponsor || "?") + " → Certificate #" + item.certificate_id + " → ");
      var href = txHref(item.tx_url);
      if (href) li.appendChild(linkEl(href, "✓ Confirmed on Avalanche Fuji ↗"));
      else li.appendChild(document.createTextNode("⏳ Sending to Avalanche Fuji…"));
      list.appendChild(li);
    });
  }

  function certNodes(item, fresh) {
    var wrap = el("div", "", "cert" + (fresh ? " cert-new" : ""));
    wrap.appendChild(el("strong", "Certificate #" + item.certificate_id));
    var who = String(item.sponsor || "?");
    if (item.company) who += " for " + item.company;
    wrap.appendChild(el("div", who));
    wrap.appendChild(el("div", "€" + euro(item.amount) + " · testnet play money"));
    var where = commonName(item.species) + (item.street ? " · " + item.street : "") + (item.time ? " · " + item.time : "");
    wrap.appendChild(el("div", where));
    var href = txHref(item.tx_url);
    if (href) {
      wrap.appendChild(el("div", "✓ On Avalanche Fuji testnet"));
      var hash = shortHash(href);
      if (hash) wrap.appendChild(linkEl(href, hash));
      wrap.appendChild(linkEl(href, "View transaction ↗"));
      wrap.appendChild(copyButton(href));
    } else {
      wrap.appendChild(el("div", "⏳ Pending on Avalanche Fuji"));
    }
    return wrap;
  }

  function renderCerts(adoptions) {
    var list = document.getElementById("certs");
    var printBtn = document.getElementById("print-cert");
    clear(list);
    var newest = adoptions.slice().reverse();
    var ids = newest.map(function (item) { return item.certificate_id; });
    if (!newest.length) {
      list.appendChild(el("li", "No adoptions yet – ask the tree.", "muted"));
      printBtn.hidden = true;
      document.getElementById("latest").hidden = true;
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
    var latest = document.getElementById("latest");
    var latestBody = document.getElementById("latest-body");
    clear(latestBody);
    latest.hidden = !stage;
    if (stage) latestBody.appendChild(certNodes(newest[0], false));
    var printArea = document.getElementById("print-area");
    clear(printArea);
    printArea.appendChild(el("h2", "Call a Tree · Official Testnet Certificate"));
    printArea.appendChild(certNodes(newest[0], false));
    printArea.appendChild(el("p", "Data: City of Vienna – data.wien.gv.at (CC BY 4.0) · Testnet play money only."));
  }

  function renderImpact(adoptions) {
    var section = document.getElementById("impact");
    var host = document.getElementById("impact-list");
    clear(host);
    var groups = {};
    var order = [];
    adoptions.forEach(function (item) {
      if (!item.company) return;
      if (!groups[item.company]) {
        groups[item.company] = [];
        order.push(item.company);
      }
      groups[item.company].push(item);
    });
    if (!order.length) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    order.forEach(function (company) {
      var items = groups[company];
      var card = el("article", "", "impact-card");
      var title = el("div", "", "row");
      title.appendChild(el("div", company, "company"));
      title.appendChild(el("span", "Public testnet proof", "badge"));
      card.appendChild(title);
      var ids = {};
      var sum = 0;
      items.forEach(function (item) {
        ids[item.tree_id] = true;
        sum += Number(item.amount) || 0;
      });
      var count = Object.keys(ids).length;
      card.appendChild(el("p", "Funds the care of " + count + " street tree" + (count === 1 ? "" : "s") + " in Vienna"));
      card.appendChild(el("p", "€" + euro(sum) + " · testnet play money"));
      var trees = el("ul", "", "impact-trees");
      items.slice().reverse().forEach(function (item) {
        var li = document.createElement("li");
        li.textContent = commonName(item.species) + (item.street ? ", " + item.street : "") + (item.time ? " · " + item.time : "") + " · ";
        var href = txHref(item.tx_url);
        if (href) li.appendChild(linkEl(href, "✓ View transaction ↗"));
        else li.appendChild(document.createTextNode("⏳ Pending"));
        trees.appendChild(li);
      });
      card.appendChild(trees);
      card.appendChild(el("p", "The blockchain proves payment, tree number and time – not how the tree is doing.", "muted"));
      var button = el("button", "Export audit proof (JSON)");
      button.type = "button";
      button.className = "stage-hide no-print";
      button.addEventListener("click", function () {
        var payload = {
          company: company,
          total_eur_testnet: Math.round(sum * 100) / 100,
          tree_count: count,
          trees: items.map(function (item) {
            return {
              certificate_id: item.certificate_id,
              tree_id: item.tree_id,
              species: item.species,
              street: item.street,
              amount: item.amount,
              time: item.time,
              tx_url: item.tx_url
            };
          }),
          disclaimer: "The blockchain proves payment, tree number and time – not how the tree is doing.",
          data_credit: "Data: City of Vienna – data.wien.gv.at (CC BY 4.0)"
        };
        var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = slug(company) + "-call-a-tree-proof.json";
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      });
      card.appendChild(button);
      host.appendChild(card);
    });
  }

  function maybeSpeak(tree) {
    if (!speakMode || !voiceOn || !tree || tree.tree_id == null) return;
    if (spokenId === tree.tree_id) return;
    if (!window.speechSynthesis) return;
    spokenId = tree.tree_id;
    var line = "Hello, I'm a " + commonName(tree.species) + ". I have stood on " + (tree.street || "a Vienna street") + " since " + (tree.planted || "an unknown year") + ".";
    var utter = new SpeechSynthesisUtterance(line);
    utter.lang = "en-GB";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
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

  function refresh() {
    fetch(DATA_URL, { cache: "no-store" })
      .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.json(); })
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
      .then(function () { setTimeout(refresh, 2000); });
  }

  document.getElementById("nearby").addEventListener("change", function () {
    nearbyKey = "";
    if (lastData) loadNearby(lastData.current_tree || null);
  });
  document.getElementById("print-cert").addEventListener("click", function () { window.print(); });

  var speakBtn = document.getElementById("speak");
  if (speakMode) {
    speakBtn.hidden = false;
    speakBtn.addEventListener("click", function () {
      voiceOn = true;
      speakBtn.textContent = "🔊 Voice on";
      if (lastData) maybeSpeak(lastData.current_tree);
    });
  }

  initMap();
  refresh();
})();
