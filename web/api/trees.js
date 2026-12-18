"use strict";

const {
  env,
  readJsonBody,
  supabaseRpc,
  suggestTreesLocal,
  summarizeCompanies,
  sendError,
} = require("./_lib");

// Shown only while no real company certificate exists. Names are fictional.
const DEMO_COMPANIES = [
  {
    company: "Acme GmbH (demo)",
    tree_count: 2,
    road_count: 0,
    certificate_count: 2,
    total_eur: 60,
    certificates: [
      { certificate_id: 101, kind: "tree", tree_id: 303658, species: "Ginkgo biloba 'Autumn Gold' (Fächerblattbaum)", street: "Südportalstraße", amount: 50, tx_url: null, time: "14:20" },
      { certificate_id: 102, kind: "tree", tree_id: 395521, species: "Hibiscus syriacus 'Blue Bird' (Garteneibisch)", street: "Argentinierstraße", amount: 10, tx_url: null, time: "14:22" },
    ],
  },
  {
    company: "Nordlicht AG (demo)",
    tree_count: 1,
    road_count: 0,
    certificate_count: 1,
    total_eur: 25,
    certificates: [
      { certificate_id: 103, kind: "tree", tree_id: 5596, species: "Platanus x acerifolia (Ahornblättrige Platane)", street: "Kärntner Ring", amount: 25, tx_url: null, time: "14:30" },
    ],
  },
  {
    company: "Linden & Co (demo)",
    tree_count: 1,
    road_count: 0,
    certificate_count: 1,
    total_eur: 15,
    certificates: [
      { certificate_id: 104, kind: "tree", tree_id: 39940, species: "Aesculus hippocastanum (Rosskastanie)", street: "Hauptallee", amount: 15, tx_url: null, time: "14:35" },
    ],
  },
];

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const action = String(req.query?.action || "").trim().toLowerCase();

  try {
    if (action === "suggest" && req.method === "GET") {
      const district = req.query?.district ? Number(req.query.district) : null;
      const query = String(req.query?.query || "").slice(0, 120);
      const count = Math.max(1, Math.min(Number(req.query?.count) || 5, 20));
      let excludeIds = new Set();
      try {
        const all = await supabaseRpc("ct_list_all_certificates", {});
        excludeIds = new Set((all || []).map((c) => Number(c.tree_id)).filter(Number.isFinite));
      } catch {
        // Optional exclusion
      }
      const trees = suggestTreesLocal({ district, query, count, excludeIds });
      res.status(200).json({ trees });
      return;
    }

    if (action === "impact" && req.method === "GET") {
      let all = [];
      try {
        all = (await supabaseRpc("ct_list_all_certificates", {})) || [];
      } catch {
        all = [];
      }
      const companies = summarizeCompanies(all);
      const shown = companies.length ? companies : DEMO_COMPANIES;
      res.status(200).json({
        companies: shown,
        total_companies: shown.length,
        total_trees: shown.reduce((sum, c) => sum + c.tree_count, 0),
        total_eur: Math.round(shown.reduce((sum, c) => sum + c.total_eur, 0) * 100) / 100,
        demo: companies.length === 0,
      });
      return;
    }

    if (action === "intel" && req.method === "POST") {
      const key = env("OLOSTEP_API_KEY");
      if (!key) {
        res.status(503).json({ detail: "Olostep is not configured (add OLOSTEP_API_KEY in Vercel env)." });
        return;
      }
      const body = await readJsonBody(req);
      const species = String(body.species || "").trim().slice(0, 160);
      const street = String(body.street || "").trim().slice(0, 120);
      const planted = body.planted ? Number(body.planted) : null;
      if (!species) {
        res.status(422).json({ detail: "Species is required." });
        return;
      }
      const streetPart = street ? ` on ${street} in Vienna` : " in Vienna";
      const yearPart = planted ? `, planted in ${planted}` : "";
      const task =
        `Provide concise, factual urban forestry insights for the street tree species '${species}'${streetPart}${yearPart}. ` +
        `Return: (1) care_guide: seasonal watering and maintenance needs in Central Europe in 2 short sentences; ` +
        `(2) urban_benefit: shade, heat resilience, and biodiversity value in 2 short sentences; ` +
        `(3) local_note: one interesting botanical or Vienna context fact in 1 short sentence.`;
      const resp = await fetch("https://api.olostep.com/v1/answers", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          task: task.slice(0, 650),
          json_format: { care_guide: "", urban_benefit: "", local_note: "" },
        }),
        signal: AbortSignal.timeout(38000),
      });
      if (!resp.ok) {
        res.status(502).json({ detail: `Olostep lookup failed (HTTP ${resp.status}).` });
        return;
      }
      const data = await resp.json();
      const result = data.result || {};
      let parsed = {};
      try {
        parsed = typeof result.json_content === "string" ? JSON.parse(result.json_content) : (result.json_content || {});
      } catch {
        parsed = {};
      }
      const sources = (Array.isArray(result.sources) ? result.sources : [])
        .filter((s) => typeof s === "string" && s.startsWith("http"))
        .slice(0, 3);
      res.status(200).json({
        provider: "Olostep",
        care_guide: String(parsed.care_guide || "").trim().slice(0, 500),
        urban_benefit: String(parsed.urban_benefit || "").trim().slice(0, 500),
        local_note: String(parsed.local_note || "").trim().slice(0, 350),
        sources,
      });
      return;
    }

    if (action === "news" && req.method === "POST") {
      const token = env("APIFY_TOKEN");
      const olostepKey = env("OLOSTEP_API_KEY");
      if (!token && !olostepKey) {
        res.status(503).json({ detail: "Add APIFY_TOKEN or OLOSTEP_API_KEY in Vercel env." });
        return;
      }
      const body = await readJsonBody(req);
      const street = String(body.street || "").trim().slice(0, 120);
      if (!street) {
        res.status(422).json({ detail: "Street is required." });
        return;
      }
      const articles = [];
      let provider = "Apify";
      if (token) {
        try {
          const url = new URL("https://rag-web-browser.apify.actor/search");
          url.searchParams.set("query", `site:wien.gv.at ${street} Wien`);
          url.searchParams.set("maxResults", "2");
          url.searchParams.set("scrapingTool", "raw-http");
          url.searchParams.set("requestTimeoutSecs", "10");
          const resp = await fetch(url, {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(12000),
          });
          if (resp.ok) {
            const data = await resp.json();
            for (const item of (Array.isArray(data) ? data : []).slice(0, 3)) {
              if (!item || typeof item !== "object") continue;
              const meta = item.metadata || {};
              const search = item.searchResult || {};
              const title = String(meta.title || search.title || "").trim();
              const link = String(meta.url || search.url || "").trim();
              const summary = String(search.description || item.markdown || "").replace(/\s+/g, " ").trim().slice(0, 240);
              if (title && link.startsWith("http")) {
                articles.push({ title: title.slice(0, 140), summary, url: link.slice(0, 260) });
              }
            }
          }
        } catch {
          // Fall back to Olostep below
        }
      }
      if (!articles.length && olostepKey) {
        provider = "Olostep";
        const resp = await fetch("https://api.olostep.com/v1/answers", {
          method: "POST",
          headers: { Authorization: `Bearer ${olostepKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            task: `Find official City of Vienna (wien.gv.at) updates or pages about ${street} in Vienna, greening, trees, or street projects. Return short title, summary, and url.`,
            json_format: { title: "", summary: "", url: "" },
          }),
          signal: AbortSignal.timeout(35000),
        });
        if (resp.ok) {
          const data = await resp.json();
          const result = data.result || {};
          let parsed = {};
          try {
            parsed = typeof result.json_content === "string" ? JSON.parse(result.json_content) : (result.json_content || {});
          } catch {
            parsed = {};
          }
          const sources = (Array.isArray(result.sources) ? result.sources : []).filter((s) => typeof s === "string" && s.startsWith("http"));
          const title = String(parsed.title || `City of Vienna · ${street}`).trim();
          const summary = String(parsed.summary || "").trim();
          const link = String(parsed.url || sources[0] || "https://www.wien.gv.at/umwelt/stadtbaeume").trim();
          if (summary || link.startsWith("http")) {
            articles.push({ title: title.slice(0, 140), summary: summary.slice(0, 260), url: link.slice(0, 260) });
          }
        }
      }
      res.status(200).json({ provider, street, articles });
      return;
    }

    res.status(404).json({ detail: "Unknown trees action." });
  } catch (err) {
    sendError(res, err);
  }
};
