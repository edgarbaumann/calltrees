const { supabaseRpc, treeByIdLocal } = require("./_lib");

const WALLET = "0xCef1F8719F2c5636fF6557DABb5D19c31904273D";
const EXPLORER = "https://api.routescan.io/v2/network/testnet/evm/43113/etherscan/api";
const TREES = "https://data.wien.gv.at/daten/geo";
const SOURCE = "Data: City of Vienna – data.wien.gv.at (CC BY 4.0)";
const CACHE_MS = 8000;
let cache = { at: 0, body: null };

function decode(input) {
  if (!input || input === "0x") return "";
  const hex = input.startsWith("0x") ? input.slice(2) : input;
  if (!hex || hex.length % 2) return "";
  return Buffer.from(hex, "hex").toString("utf8");
}

function noteFields(note) {
  const fields = {};
  for (const part of note.split("|").slice(1)) {
    const cut = part.indexOf(":");
    if (cut > 0) fields[part.slice(0, cut)] = part.slice(cut + 1);
  }
  return fields;
}

function sponsorParts(raw) {
  const match = String(raw || "").match(/^(.*)\s+\(([^)]+)\)$/);
  if (!match) return { sponsor: raw || "Visitor", company: null };
  return { sponsor: match[1], company: match[2] };
}

function viennaTime(stamp) {
  const ms = Number(stamp) * 1000;
  if (!Number.isFinite(ms)) return "";
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Vienna",
    hourCycle: "h23",
  }).format(new Date(ms));
}

async function treeById(id) {
  const url = new URL(TREES);
  url.searchParams.set("service", "WFS");
  url.searchParams.set("request", "GetFeature");
  url.searchParams.set("version", "1.1.0");
  url.searchParams.set("typeName", "ogdwien:BAUMKATOGD");
  url.searchParams.set("srsName", "EPSG:4326");
  url.searchParams.set("outputFormat", "json");
  url.searchParams.set("maxFeatures", "1");
  url.searchParams.set("CQL_FILTER", `BAUM_ID=${id}`);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2000);
  try {
    const resp = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": "call-a-tree/0.1" } });
    if (!resp.ok) return null;
    const data = await resp.json();
    const feature = (data.features || [])[0];
    if (!feature) return null;
    const p = feature.properties || {};
    const [lon, lat] = feature.geometry?.coordinates || [];
    const year = Number(p.PFLANZJAHR) || null;
    return {
      tree_id: Number(p.BAUM_ID) || id,
      species: p.GATTUNG_ART || "",
      planted: year,
      age_years: year ? new Date().getFullYear() - year : null,
      height: p.BAUMHOEHE_TXT || "",
      crown: p.KRONENDURCHMESSER_TXT || "",
      trunk_cm: Number(p.STAMMUMFANG) || null,
      street: String(p.OBJEKT_STRASSE || "").replace(/^\s*\d{1,2}\.,?\s*/, "").split(",")[0].trim(),
      district: Number(p.BEZIRK) || null,
      lat: Number(lat),
      lon: Number(lon),
      distance_m: 0,
      demo: false,
      source: SOURCE,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function chainNotes() {
  const url = new URL(EXPLORER);
  url.searchParams.set("module", "account");
  url.searchParams.set("action", "txlist");
  url.searchParams.set("address", WALLET);
  url.searchParams.set("sort", "asc");
  url.searchParams.set("page", "1");
  url.searchParams.set("offset", "30");
  const key = (process.env.SNOWTRACE_API_KEY || "").trim();
  if (key) url.searchParams.set("apikey", key);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const resp = await fetch(url, { signal: ctrl.signal });
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data.result) ? data.result : [];
  } finally {
    clearTimeout(timer);
  }
}

function certificates(rows) {
  const wallet = WALLET.toLowerCase();
  const list = [];
  for (const tx of rows) {
    if ((tx.from || "").toLowerCase() !== wallet || (tx.to || "").toLowerCase() !== wallet) continue;
    if (tx.isError === "1" || tx.txreceipt_status === "0") continue;
    const note = decode(tx.input);
    if (!note.startsWith("CallATree|")) continue;
    const fields = noteFields(note);
    const names = sponsorParts(fields.sponsor);
    const pothole = fields.pothole != null && fields.pothole !== "";
    const id = Number(pothole ? fields.pothole : fields.tree);
    if (!Number.isFinite(id)) continue;
    list.push({
      certificate_id: list.length + 1,
      kind: pothole ? "pothole" : "tree",
      tree_id: id,
      species: "",
      street: "",
      lat: null,
      lon: null,
      sponsor: names.sponsor,
      company: names.company,
      amount: Number(fields.eur) || 0,
      tx_url: `https://testnet.snowtrace.io/tx/${tx.hash}`,
      time: viennaTime(tx.timeStamp),
    });
  }
  return list;
}

module.exports = async (req, res) => {
  if (cache.body && Date.now() - cache.at < CACHE_MS) {
    res.status(200).json(cache.body);
    return;
  }
  try {
    let adoptions = [];
    try {
      const dbCerts = await supabaseRpc("ct_list_all_certificates", {});
      if (Array.isArray(dbCerts) && dbCerts.length) adoptions = dbCerts;
    } catch {
      adoptions = [];
    }
    if (!adoptions.length) {
      adoptions = certificates(await chainNotes()).filter((item) => item.kind !== "pothole");
    }
    const ids = [...new Set(adoptions.filter((item) => item.kind !== "pothole").map((item) => item.tree_id))].slice(-3);
    const trees = await Promise.all(ids.map(async (id) => [id, treeByIdLocal(id) || (await treeById(id))]));
    const byId = new Map(trees.filter((pair) => pair[1]));
    for (const item of adoptions) {
      const tree = byId.get(item.tree_id);
      if (!tree || item.kind === "pothole") continue;
      item.species = item.species || tree.species;
      item.street = item.street || tree.street;
      item.lat = item.lat ?? tree.lat;
      item.lon = item.lon ?? tree.lon;
    }
    const latest = [...adoptions].reverse().find((item) => item.kind !== "pothole");
    const tree = (latest ? byId.get(latest.tree_id) : null) || treeByIdLocal(313023) || null;
    if (tree) tree.address = tree.street ? `${tree.street}, Wien` : "Wien";
    const body = {
      current_tree: tree,
      current_pothole: null,
      adoptions,
    };
    cache = { at: Date.now(), body };
    res.status(200).json(body);
  } catch {
    if (cache.body) {
      res.status(200).json(cache.body);
      return;
    }
    res.status(200).json({ current_tree: treeByIdLocal(313023) || null, current_pothole: null, adoptions: [] });
  }
};
