"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const SESSION_COOKIE = "calltrees_session";
const SESSION_TTL_S = 7 * 24 * 3600;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_DKLEN = 32;
const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const SOURCE = "Data: City of Vienna – data.wien.gv.at (CC BY 4.0)";

let treeRegisterCache = null;

function env(name) {
  return String(process.env[name] || "").trim();
}

function supabaseConfig() {
  const url = env("SUPABASE_URL").replace(/\/+$/, "");
  const key = env("SUPABASE_PUBLISHABLE_KEY");
  const secret = env("SUPABASE_BACKEND_SECRET");
  if (!url || !key || !secret) return null;
  return { url, key, secret };
}

async function supabaseRpc(fnName, params = {}) {
  const cfg = supabaseConfig();
  if (!cfg) {
    const err = new Error("Supabase is not configured on this deployment.");
    err.status = 503;
    throw err;
  }
  const resp = await fetch(`${cfg.url}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
    },
    body: JSON.stringify({ p_secret: cfg.secret, ...params }),
    signal: AbortSignal.timeout(8000),
  });
  const text = await resp.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  if (!resp.ok) {
    const msg = (data && (data.message || data.error)) || `Supabase RPC ${fnName} failed`;
    const err = new Error(msg);
    err.status = msg.includes("email_exists") ? 409 : resp.status >= 500 ? 502 : 400;
    throw err;
  }
  return data;
}

function normalizeEmail(raw) {
  const email = String(raw || "").trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    const err = new Error("Please enter a valid email address.");
    err.status = 422;
    throw err;
  }
  return email;
}

function hashPassword(password) {
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    const err = new Error("Password must be between 8 and 128 characters.");
    err.status = 422;
    throw err;
  }
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(Buffer.from(password, "utf8"), salt, SCRYPT_DKLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("hex")}$${derived.toString("hex")}`;
}

function verifyPassword(password, stored) {
  if (!password || !stored || typeof stored !== "string") return false;
  try {
    const [algo, nS, rS, pS, saltHex, hashHex] = stored.split("$");
    if (algo !== "scrypt") return false;
    const expected = Buffer.from(hashHex, "hex");
    const derived = crypto.scryptSync(Buffer.from(password, "utf8"), Buffer.from(saltHex, "hex"), expected.length, {
      N: Number(nS),
      r: Number(rS),
      p: Number(pS),
    });
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function tokenHash(token) {
  return crypto.createHash("sha256").update(String(token), "utf8").digest("hex");
}

function parseCookies(req) {
  const out = {};
  const header = String(req.headers?.cookie || "");
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function isHttps(req) {
  const proto = String(req.headers?.["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  return proto === "https" || !!req.socket?.encrypted;
}

function setSessionCookie(res, req, token) {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    `Max-Age=${SESSION_TTL_S}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (isHttps(req)) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

function clearSessionCookie(res, req) {
  const parts = [
    `${SESSION_COOKIE}=`,
    "Max-Age=0",
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (isHttps(req)) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

function checkSameOrigin(req) {
  const origin = req.headers?.origin;
  if (!origin) return;
  const host = req.headers?.["x-forwarded-host"] || req.headers?.host || "";
  const proto = isHttps(req) ? "https" : "http";
  const expected = `${proto}://${host}`.replace(/\/+$/, "");
  if (String(origin).replace(/\/+$/, "") !== expected) {
    const err = new Error("Cross-origin requests are not allowed.");
    err.status = 403;
    throw err;
  }
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body.trim()) return JSON.parse(req.body);
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

async function getSessionUser(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token || token.length < 16 || token.length > 256) return null;
  return await supabaseRpc("ct_get_session_user", { p_token_hash: tokenHash(token) });
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString("base64url");
  await supabaseRpc("ct_create_session", {
    p_token_hash: tokenHash(token),
    p_user_id: Number(userId),
    p_ttl_seconds: SESSION_TTL_S,
  });
  return token;
}

async function verifyGoogleIdToken(credential, expectedClientId) {
  const url = new URL("https://oauth2.googleapis.com/tokeninfo");
  url.searchParams.set("id_token", credential);
  const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!resp.ok) {
    const err = new Error("Invalid Google sign-in token.");
    err.status = 401;
    throw err;
  }
  const data = await resp.json();
  if (data.aud !== expectedClientId) {
    const err = new Error("Google sign-in token audience mismatch.");
    err.status = 401;
    throw err;
  }
  if (data.iss !== "accounts.google.com" && data.iss !== "https://accounts.google.com") {
    const err = new Error("Invalid Google token issuer.");
    err.status = 401;
    throw err;
  }
  if (data.email_verified !== true && data.email_verified !== "true" && data.email_verified !== "True") {
    const err = new Error("Google account email is not verified.");
    err.status = 401;
    throw err;
  }
  if (Number(data.exp || 0) <= Math.floor(Date.now() / 1000)) {
    const err = new Error("Google sign-in token has expired.");
    err.status = 401;
    throw err;
  }
  const sub = String(data.sub || "").trim();
  const email = String(data.email || "").trim();
  const name = String(data.name || data.given_name || "").trim();
  if (!sub || !email) {
    const err = new Error("Google token missing account identity.");
    err.status = 401;
    throw err;
  }
  return { sub, email, name };
}

function loadTreeRegister() {
  if (treeRegisterCache) return treeRegisterCache;
  const filePath = path.join(__dirname, "..", "assets", "vienna-trees.json.gz");
  const raw = zlib.gunzipSync(fs.readFileSync(filePath)).toString("utf8");
  const data = JSON.parse(raw);
  const byId = new Map();
  for (const row of data.points) byId.set(row[2], row);
  data.byId = byId;
  treeRegisterCache = data;
  return data;
}

function treeFromRow(data, row) {
  const [lat, lon, tree_id, spIdx, stIdx, district, year, trunk, hIdx, cIdx] = row;
  const measure = (idx) => {
    const val = data.sizes[idx];
    return val === "nicht bekannt" ? null : val;
  };
  return {
    tree_id,
    species: data.species[spIdx],
    street: data.streets[stIdx],
    district: district || null,
    planted: year || null,
    age_years: year ? new Date().getFullYear() - year : null,
    height: measure(hIdx),
    crown: measure(cIdx),
    trunk_cm: trunk || null,
    lat: lat / 1e6,
    lon: lon / 1e6,
    distance_m: null,
    demo: false,
    source: SOURCE,
  };
}

function treeByIdLocal(treeId) {
  const data = loadTreeRegister();
  const row = data.byId.get(Number(treeId));
  return row ? treeFromRow(data, row) : null;
}

function suggestTreesLocal({ district = null, query = "", count = 5, excludeIds = new Set() }) {
  const limit = Math.max(1, Math.min(Number(count) || 5, 20));
  const data = loadTreeRegister();
  const q = String(query || "").trim().toLowerCase();
  let matchingStreets = null;
  if (q) {
    matchingStreets = new Set();
    data.streets.forEach((name, idx) => {
      if (String(name || "").toLowerCase().includes(q)) matchingStreets.add(idx);
    });
  }
  const picked = [];
  const seenStreets = new Set();
  const secondary = [];
  for (const row of data.points) {
    const tid = row[2];
    if (excludeIds.has(tid) || !row[6]) continue;
    if (district && row[5] !== Number(district)) continue;
    if (matchingStreets && !matchingStreets.has(row[4])) continue;
    if (!matchingStreets && seenStreets.has(row[4])) {
      if (secondary.length < limit * 2) secondary.push(row);
      continue;
    }
    seenStreets.add(row[4]);
    picked.push(treeFromRow(data, row));
    if (picked.length >= limit) break;
  }
  if (picked.length < limit) {
    for (const row of secondary) {
      picked.push(treeFromRow(data, row));
      if (picked.length >= limit) break;
    }
  }
  return picked;
}

function summarizeCompanies(adoptions, onlyCompany = null) {
  const groups = new Map();
  const filterKey = String(onlyCompany || "").trim().toLowerCase();
  for (const a of adoptions || []) {
    if (a.kind === "pothole") continue;
    const company = String(a.company || "").trim();
    if (!company) continue;
    const key = company.toLowerCase();
    if (filterKey && key !== filterKey) continue;
    if (!groups.has(key)) {
      groups.set(key, { company, trees: new Set(), total_eur: 0, certificates: [] });
    }
    const bucket = groups.get(key);
    if (a.tree_id != null) bucket.trees.add(Number(a.tree_id));
    bucket.total_eur += Number(a.amount || 0);
    bucket.certificates.push({
      certificate_id: a.certificate_id,
      kind: "tree",
      tree_id: a.tree_id,
      species: a.species,
      street: a.street,
      amount: a.amount,
      tx_url: a.tx_url,
      time: a.time,
    });
  }
  const out = [];
  for (const b of groups.values()) {
    out.push({
      company: b.company,
      tree_count: b.trees.size,
      road_count: 0,
      certificate_count: b.certificates.length,
      total_eur: Math.round(b.total_eur * 100) / 100,
      certificates: b.certificates.slice().reverse(),
    });
  }
  out.sort((a, b) => b.total_eur - a.total_eur || a.company.localeCompare(b.company));
  return out;
}

function viennaTimeNow() {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Vienna",
    hourCycle: "h23",
  }).format(new Date());
}

function sendError(res, err) {
  const status = Number(err?.status) || 500;
  const detail = status >= 500 ? (err?.message || "Internal server error.") : err.message;
  res.status(status).json({ detail });
}

module.exports = {
  SESSION_COOKIE,
  env,
  supabaseRpc,
  normalizeEmail,
  hashPassword,
  verifyPassword,
  tokenHash,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
  checkSameOrigin,
  readJsonBody,
  getSessionUser,
  createSession,
  verifyGoogleIdToken,
  treeByIdLocal,
  suggestTreesLocal,
  summarizeCompanies,
  viennaTimeNow,
  sendError,
};
