"use strict";

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const stage = params.get("stage") === "1";
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const staticPreview = location.port === "5500";
const sample = staticPreview || params.get("data") === "sample.json";

let previous = null;
let state = {};
let road = null;
let selectedTree = null;
let currentUser = null;
let accountCertificates = [];
let accountCompanyImpact = null;
let pendingSponsor = null;
let activeSponsor = null;
let registerType = "citizen";
let activeTab = "trees";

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
  if (sample) target.searchParams.set("data", "sample.json");
  if (document.documentElement.dataset.theme === "dark") target.hash = "night";
  const label = selectedTree ? "Talk to this tree" : "Talk to a tree";
  document.querySelectorAll('a[href^="talk.html"]').forEach(link => {
    link.setAttribute("href", "talk.html" + target.search + target.hash);
  });
  document.querySelectorAll("[data-call-label]").forEach(node => { node.textContent = label; });
  document.querySelector(".voice")?.setAttribute("aria-label", label);
}

function setDark(dark) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  syncCallLinks();
  icon($("theme-toggle"), dark ? "sun" : "moon", dark ? "Switch to light mode" : "Switch to dark mode");
}
try { setDark(localStorage.getItem("tree-theme") === "dark"); } catch { setDark(false); }
$("theme-toggle").onclick = () => {
  setDark(document.documentElement.dataset.theme !== "dark");
  try { localStorage.setItem("tree-theme", document.documentElement.dataset.theme); } catch { /* Optional */ }
};

function syncMode() {
  syncCallLinks();
  const url = new URL(location.href);
  if (sample) url.searchParams.set("data", "sample.json");
  else url.searchParams.delete("data");
  url.searchParams.set("stage", "1");
  $("stage-link").href = url.href;
}

function stageStatus(online) {
  if (!stage) return;
  const badge = document.querySelector(".stage-status");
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
const point = obj => [obj.lat, obj.lon];

function renderTree(t) {
  $("tree-label").textContent = selectedTree ? "Selected tree" : t?.demo ? "Featured tree" : "Current tree";
  $("tree-id").textContent = t?.tree_id != null ? "#" + t.tree_id : "";
  $("metrics").hidden = !t;
  $("place").hidden = !t;
  $("sponsor-tree-btn").disabled = !t?.tree_id;
  const sp = species(t?.species);
  const position = Object.hasOwn(specimens, sp.genus) && specimens[sp.genus];
  $("specimen").classList.toggle("botanical", !!position);
  $("specimen").style.backgroundPosition = position || "";
  $("name").textContent = t ? sp.common : "Choose a tree";
  $("name").classList.toggle("long", !t || sp.common.length > 10);
  $("latin").textContent = t ? sp.latin : "";
  $("german").textContent = t ? sp.german : "Tap any tree on the map or search by street name.";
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

function renderStageCertificate(list) {
  if (!stage) return;
  const certs = $("stage-cert");
  certs.replaceChildren();
  certs.hidden = false;
  if (!list.length) {
    certs.append(el("strong", "No sponsorships yet"), el("p", "During your call, say “I’d like to adopt you.”"));
    return;
  }
  const a = list[list.length - 1];
  const item = el("div", null, "certificate");
  const isRoad = a.kind === "pothole";
  const details = el("div");
  const sponsor = (a.sponsor || "Visitor") + (a.company ? " for " + a.company : "");
  const type = isRoad ? "Rough road" : species(a.species).common;
  details.append(
    el("small", "Certificate #" + a.certificate_id + (a.time ? " · " + a.time : "")),
    el("strong", sponsor),
    el("span", [type, a.street].filter(Boolean).join(" · "))
  );
  const amount = el("div");
  amount.append(el("strong", "€" + a.amount + " · play money"), proof(a));
  item.append(details, amount);
  certs.append(item);
}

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
  if (!signedIn) return;

  $("user-badge").textContent = currentUser.account_type === "company"
    ? "Company account" + (currentUser.company ? " · " + currentUser.company : "")
    : "Citizen account";
  $("user-name").textContent = currentUser.name;
  $("user-meta").textContent = [currentUser.email, currentUser.company].filter(Boolean).join(" · ");
  renderAccountCertificates();
}

function downloadAuditJson() {
  if (!currentUser) return;
  const payload = {
    generated_at: new Date().toISOString(),
    network: "Avalanche Fuji Testnet (play money simulation)",
    account: {
      name: currentUser.name,
      company: currentUser.company,
      account_type: currentUser.account_type
    },
    company_impact: accountCompanyImpact,
    certificates: accountCertificates,
    disclosure: "Blockchain records verify payment, tree or road ID, and timestamp for local care funding. They do not certify tree health or emission certificates.",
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
  const certs = $("certs");
  certs.replaceChildren();
  if (!accountCertificates.length) {
    const empty = el("li", null, "empty");
    empty.append(
      el("strong", "No certificates in your account yet"),
      el("p", "Sponsor any Vienna street tree or rough road on the map to store its public blockchain certificate here.")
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
      const isRoad = a.kind === "pothole";
      const details = el("div");
      const sponsor = (a.sponsor || currentUser.name) + (a.company ? " · " + a.company : "");
      const type = isRoad ? "Rough road" : species(a.species).common;
      details.append(
        el("small", "Certificate #" + a.certificate_id + (a.time ? " · " + a.time : "")),
        el("strong", type + (a.street ? " · " + a.street : "")),
        el("span", sponsor)
      );
      const amount = el("div");
      amount.append(el("strong", "€" + a.amount + " · play money"), proof(a));
      item.append(details, amount);
      certs.append(item);
    }
  }

  const impact = $("impact-root");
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
      (accountCompanyImpact.road_count ? " and " + accountCompanyImpact.road_count + " rough road segment" + (accountCompanyImpact.road_count === 1 ? "" : "s") : "") +
      " (€" + accountCompanyImpact.total_eur + " testnet play money)."),
    el("p", "Each record proves payment, asset ID, and timestamp on Avalanche Fuji — not tree condition or emission certificates.", "hint")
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
      "Sign in or create an account to view your certificates, sponsor trees & roads, and download corporate ESG proofs.";
  } else {
    fetchAccountCertificates();
  }
  if (!$("account-dialog").open) $("account-dialog").showModal();
}

$("account-btn").onclick = () => openAccountDialog();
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

let authConfigData = { google_enabled: false, google_client_id: null, setup_url: "" };
let googleGsiLoaded = false;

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
  window.google.accounts.id.renderButton(target, {
    theme: document.documentElement.dataset.theme === "dark" ? "filled_black" : "outline",
    size: "large",
    width: 340,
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
  if (target.kind === "road") {
    $("sponsor-title").textContent = "Sponsor rough road care";
    $("sponsor-target").textContent = (target.street || "Vienna street") + " · " + (target.label || "Rough road");
  } else {
    $("sponsor-title").textContent = "Sponsor this Vienna tree";
    $("sponsor-target").textContent = target.label + " · #" + target.id + (target.street ? " (" + target.street + ")" : "");
  }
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

function requestSponsorRoad() {
  if (!road?.pothole_id) return;
  const target = {
    kind: "road",
    id: Number(road.pothole_id),
    label: road.kind || "Rough surface",
    street: road.street || "Vienna street"
  };
  if (!currentUser) {
    pendingSponsor = target;
    openAccountDialog({
      tab: "login",
      subtitle: "Sign in or create an account to sponsor road care on " + target.street + " and store the certificate in your account."
    });
    return;
  }
  openSponsorDialog(target);
}

$("sponsor-tree-btn").onclick = () => requestSponsorTree(false);
$("company-sponsor-btn").onclick = () => requestSponsorTree(true);
$("sponsor-road-btn").onclick = () => requestSponsorRoad();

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
  const totalRoads = companies.reduce((sum, c) => sum + Number(c.road_count || 0), 0);
  if ($("board-roads")) $("board-roads").textContent = String(totalRoads);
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
    top.append(el("strong", c.company), el("span", "€" + c.total_eur + " · play money"));
    const parts = [];
    if (c.tree_count) parts.push(c.tree_count + " street tree" + (c.tree_count === 1 ? "" : "s"));
    if (c.road_count) parts.push(c.road_count + " rough road" + (c.road_count === 1 ? "" : "s"));
    card.append(top, el("small", "Funds the care of " + (parts.join(" & ") || "local assets") + " in Vienna"));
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

/* ── Interactive Map & Tree Explorer ──────────────────────────────────────── */

let map, treeMarker, markers, currentPoint;
const mapStage = document.querySelector(".map-stage");
const mapDialog = $("large-map");
const vienna = [48.2082, 16.3738];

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

function addWheelZoom() {
  let total = 0, last = 0, lastStep = -Infinity;
  let pageScrollUntil = 0;
  document.addEventListener("wheel", event => {
    if (!mapStage.contains(event.target) && !event.ctrlKey) pageScrollUntil = performance.now() + 160;
  }, { passive: true });
  mapStage.addEventListener("wheel", event => {
    if (!event.deltaY || event.metaKey || !map.getZoom() || event.target.closest("#tree-finder")) return;
    if (!mapDialog.open && !event.ctrlKey && performance.now() < pageScrollUntil) {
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
    L.circleMarker(point(road), { radius: 9, weight: 2.5, color: "#fff", fillColor: "#c77519", fillOpacity: 1 })
      .bindTooltip(el("span", "Rough road · " + (road.street || "Vienna"))).addTo(markers);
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
  focusOn(activeTab === "roads" && hasPoint(road) ? road : displayedTree());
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
  const keepSelectionVisible = activeTab === "trees" && selectedTree && map?.getBounds().contains(point(selectedTree));
  closeFinder();
  const holder = activeTab === "roads" ? $("road-map-holder") : $("map-holder");
  holder.append(mapStage);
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

/* ── Rough Roads Lookup ───────────────────────────────────────────────────── */

function renderRoad(hole) {
  road = hole;
  $("show-road").hidden = !hasPoint(hole);
  $("sponsor-road-btn").hidden = !hole?.pothole_id;
  $("road-distance").textContent = Number.isFinite(hole?.distance_m) ? Math.round(hole.distance_m) + " m away" : "";
  const result = $("pothole-result");
  result.replaceChildren();
  if (!hole) {
    result.append(
      el("strong", "Ready to inspect a street"),
      el("p", "Search any address on the left or pick an example street to inspect nearby rough road segments.")
    );
    return;
  }
  result.append(
    el("strong", (hole.demo ? "Example · " : "") + (hole.street || "Unnamed street")),
    el("div", hole.kind || "Rough surface"),
    el("p", "Pin this segment on the map or sponsor community road care to store a certificate in your account.")
  );
}

$("show-road").onclick = () => {
  if (activeTab !== "roads") setActiveTab("roads");
  $("road-map-holder").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  movingByHand = true;
  focusOn(road);
};

async function lookupRoad(address) {
  const button = $("pothole-form").querySelector('button[type="submit"]');
  button.disabled = true;
  $("show-road").hidden = true;
  $("sponsor-road-btn").hidden = true;
  $("road-distance").textContent = "";
  $("pothole-result").replaceChildren(el("strong", "Checking OpenStreetMap…"));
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
    renderRoad(hole);
    drawMap();
    if (activeTab === "roads" && hasPoint(hole)) {
      movingByHand = true;
      focusOn(hole);
    }
  } catch {
    $("pothole-result").replaceChildren(
      el("strong", "Street lookup unavailable"),
      el("p", "Try again in a moment on the live local server.")
    );
  } finally {
    button.disabled = false;
  }
}

$("pothole-form").onsubmit = event => {
  event.preventDefault();
  const address = $("pothole-address").value.trim();
  if (address) lookupRoad(address);
};

document.querySelectorAll("[data-road-sample]").forEach(chip => {
  chip.onclick = () => {
    $("pothole-address").value = chip.dataset.roadSample;
    lookupRoad(chip.dataset.roadSample);
  };
});

/* ── Live State Polling ───────────────────────────────────────────────────── */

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
      renderStageCertificate(items);
      if (!previous || JSON.stringify(data.current_pothole) !== JSON.stringify(state.current_pothole)) {
        if (data.current_pothole) renderRoad(data.current_pothole);
      }
      state = data;
      previous = snapshot;
      drawMap();
      refreshCompanies();
      if (currentUser) fetchAccountCertificates();
    }
    stageStatus(true);
  } catch {
    if (request !== generation) return;
    stageStatus(false);
    if (!previous) {
      renderTree(selectedTree);
      renderStageCertificate([]);
      state = {};
      drawMap();
    }
  } finally {
    if (request === generation) poll = setTimeout(refresh, 3000);
  }
}

/* ── Bulk Sponsorship (Multiple Trees & Multiple Rough Roads) ────────────── */

let batchMode = "trees";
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
  const unit = batchMode === "roads" ? "rough road" : "street tree";
  $("batch-selected-count").textContent = count + " selected";
  $("batch-submit").disabled = count === 0;
  $("batch-total").textContent = count
    ? "Sponsor " + count + " " + unit + (count === 1 ? "" : "s") + " × €" + amount + " = €" + (count * amount) + " total (testnet play money)"
    : "Select at least one item above to continue.";
}

function renderBatchList(items) {
  batchItems = items || [];
  const list = $("batch-list");
  list.replaceChildren();
  if (!batchItems.length) {
    list.append(el("p", "No matching items found. Try another district or street.", "hint"));
    updateBatchSummary();
    return;
  }
  for (const item of batchItems) {
    const id = batchMode === "roads" ? Number(item.pothole_id) : Number(item.tree_id);
    const row = el("label", null, "batch-item");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = String(id);
    box.checked = true;
    box.onchange = updateBatchSummary;
    const text = el("div");
    if (batchMode === "roads") {
      text.append(
        el("strong", (item.street || "Vienna street") + " · #" + id),
        el("small", [item.kind || "rough road", Number.isFinite(item.distance_m) ? item.distance_m + " m away" : ""].filter(Boolean).join(" · "))
      );
    } else {
      text.append(
        el("strong", species(item.species).common + " · #" + id),
        el("small", [item.street || "Vienna", item.district ? "District " + item.district : "", item.planted ? "Planted " + item.planted : ""].filter(Boolean).join(" · "))
      );
    }
    row.append(box, text);
    list.append(row);
  }
  updateBatchSummary();
}

async function loadBatchItems() {
  showBatchError("");
  const list = $("batch-list");
  list.replaceChildren(el("p", batchMode === "roads" ? "Finding rough roads across Vienna…" : "Loading real Vienna street trees…", "hint"));
  $("batch-submit").disabled = true;
  try {
    if (batchMode === "roads") {
      const addr = $("batch-road-address").value.trim();
      const count = $("batch-road-count").value;
      const res = await fetch("/api/potholes/suggest?address=" + encodeURIComponent(addr) + "&count=" + encodeURIComponent(count), {
        cache: "no-store", signal: AbortSignal.timeout(7000)
      });
      if (!res.ok) throw new Error("Rough road lookup failed");
      const data = await res.json();
      renderBatchList(data.potholes || []);
    } else {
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
    }
  } catch {
    showBatchError("Could not load items right now. Please try again.");
    renderBatchList([]);
  }
}

function setBatchMode(mode) {
  batchMode = mode === "roads" ? "roads" : "trees";
  const isRoads = batchMode === "roads";
  $("batch-tab-trees").classList.toggle("active", !isRoads);
  $("batch-tab-trees").setAttribute("aria-selected", String(!isRoads));
  $("batch-tab-roads").classList.toggle("active", isRoads);
  $("batch-tab-roads").setAttribute("aria-selected", String(isRoads));
  $("batch-trees-controls").hidden = isRoads;
  $("batch-roads-controls").hidden = !isRoads;
  $("batch-amount-label").textContent = isRoads ? "Amount per rough road (€1–€50)" : "Amount per tree (€1–€50)";
  loadBatchItems();
}

function openBatchDialog(mode = "trees") {
  if (!currentUser) {
    pendingSponsor = { kind: "batch", mode };
    openAccountDialog({
      tab: "register",
      accountType: "company",
      subtitle: "Sign in or create an account to sponsor multiple Vienna trees or rough roads in one step."
    });
    return;
  }
  $("batch-company").value = currentUser.company || "";
  $("batch-amount").value = "10";
  showBatchError("");
  if (!$("batch-dialog").open) $("batch-dialog").showModal();
  setBatchMode(mode);
}

$("company-batch-btn").onclick = () => openBatchDialog("trees");
$("batch-roads-btn").onclick = () => openBatchDialog("roads");
$("batch-tab-trees").onclick = () => setBatchMode("trees");
$("batch-tab-roads").onclick = () => setBatchMode("roads");
$("batch-load-trees").onclick = loadBatchItems;
$("batch-load-roads").onclick = loadBatchItems;
$("batch-district").onchange = loadBatchItems;
$("batch-tree-count").onchange = loadBatchItems;
$("batch-road-count").onchange = loadBatchItems;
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
    showBatchError("Select at least one item.");
    return;
  }
  const amount = Number($("batch-amount").value);
  const company = $("batch-company").value.trim() || null;
  const submit = $("batch-submit");
  submit.disabled = true;
  const endpoint = batchMode === "roads" ? "/api/account/fix_potholes_batch" : "/api/account/adopt_batch";
  const body = batchMode === "roads"
    ? { pothole_ids: ids, amount_per_road: amount, company }
    : { tree_ids: ids, amount_per_tree: amount, company };
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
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

/* ── Standalone Main Tabs (Trees / Rough Roads / For Companies) ───────────── */

function mountMapForTab(tab) {
  if (!mapStage || mapDialog.open) return;
  if (tab === "roads") {
    $("road-map-holder").append(mapStage);
    requestAnimationFrame(() => {
      map?.invalidateSize({ animate: false });
      if (hasPoint(road)) {
        movingByHand = true;
        focusOn(road);
      }
      drawMap();
    });
  } else if (tab === "trees") {
    $("map-holder").append(mapStage);
    requestAnimationFrame(() => {
      map?.invalidateSize({ animate: false });
      drawMap();
    });
  }
}

function setActiveTab(tab, { updateHash = true, scroll = true } = {}) {
  const valid = ["trees", "roads", "companies"];
  const next = stage ? "trees" : (valid.includes(tab) ? tab : "trees");
  activeTab = next;
  document.querySelectorAll("[data-panel]").forEach(panel => {
    panel.hidden = panel.dataset.panel !== next;
  });
  document.querySelectorAll("nav [data-tab]").forEach(btn => {
    if (btn.dataset.tab === next) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
  toggleMenu(false);
  mountMapForTab(next);
  if (next === "roads" && !road) {
    lookupRoad($("pothole-address").value.trim() || "Judengasse 1, Wien");
  }
  if (next === "companies") {
    refreshCompanies();
  }
  if (updateHash && !stage) {
    const hash = "#" + next;
    if (location.hash !== hash) history.replaceState(null, "", hash);
  }
  if (scroll) window.scrollTo({ top: 0, behavior: "instant" });
}

document.querySelectorAll("[data-tab]").forEach(btn => {
  btn.onclick = () => setActiveTab(btn.dataset.tab);
});

window.addEventListener("hashchange", () => {
  const h = location.hash.replace(/^#/, "");
  if (["trees", "roads", "companies"].includes(h) && h !== activeTab) {
    setActiveTab(h, { updateHash: false });
  }
});

const initialHash = location.hash.replace(/^#/, "");
setActiveTab(["trees", "roads", "companies"].includes(initialHash) ? initialHash : "trees", { updateHash: false, scroll: false });

syncMode();
fetchAuthConfig();
fetchMe();
refreshCompanies();
refresh();
