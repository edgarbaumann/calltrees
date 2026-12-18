"use strict";

const {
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

    res.status(404).json({ detail: "Unknown trees action." });
  } catch (err) {
    sendError(res, err);
  }
};
