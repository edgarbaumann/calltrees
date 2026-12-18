"use strict";

const {
  supabaseRpc,
  suggestTreesLocal,
  summarizeCompanies,
  sendError,
} = require("./_lib");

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
      res.status(200).json({
        companies,
        total_companies: companies.length,
        total_trees: companies.reduce((sum, c) => sum + c.tree_count, 0),
        total_eur: Math.round(companies.reduce((sum, c) => sum + c.total_eur, 0) * 100) / 100,
      });
      return;
    }

    res.status(404).json({ detail: "Unknown trees action." });
  } catch (err) {
    sendError(res, err);
  }
};
