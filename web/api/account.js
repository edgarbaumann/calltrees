"use strict";

const crypto = require("crypto");
const {
  supabaseRpc,
  checkSameOrigin,
  readJsonBody,
  getSessionUser,
  treeByIdLocal,
  summarizeCompanies,
  viennaTimeNow,
  sendError,
} = require("./_lib");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const action = String(req.query?.action || "").trim().toLowerCase();

  try {
    const user = await getSessionUser(req);
    if (!user) {
      res.status(401).json({ detail: "Sign in required." });
      return;
    }

    if (action === "profile" && (req.method === "PATCH" || req.method === "POST")) {
      checkSameOrigin(req);
      const body = await readJsonBody(req);
      const params = { p_user_id: Number(user.id) };
      const strFields = [
        ["name", 60], ["company", 80], ["account_type", 20], ["preferred_language", 16],
        ["vat_id", 32], ["billing_address", 200], ["billing_email", 254],
        ["payment_method_type", 20], ["payment_label", 60], ["payment_expiry", 7],
      ];
      for (const [k, maxLen] of strFields) {
        if (Object.prototype.hasOwnProperty.call(body, k)) {
          params[`p_${k}`] = body[k] == null ? "" : String(body[k]).trim().slice(0, maxLen);
        }
      }
      if (Object.prototype.hasOwnProperty.call(body, "payment_last4")) {
        params.p_payment_last4 = String(body.payment_last4 || "").replace(/[^0-9A-Za-z]/g, "").slice(-4);
      }
      if (Object.prototype.hasOwnProperty.call(body, "wallet_address")) {
        const w = String(body.wallet_address || "").trim();
        if (w && !/^0x[0-9a-fA-F]{40}$/.test(w)) {
          res.status(422).json({ detail: "Avalanche wallet address must be a valid 0x… 42-character address." });
          return;
        }
        params.p_wallet_address = w;
      }
      if (Object.prototype.hasOwnProperty.call(body, "email_notifications")) {
        params.p_email_notifications = Boolean(body.email_notifications);
      }
      const updated = await supabaseRpc("ct_update_user_profile", params);
      res.status(200).json({ user: updated });
      return;
    }

    if (action === "certificates" && req.method === "GET") {
      const certs = await supabaseRpc("ct_list_user_certificates", {
        p_user_id: Number(user.id),
        p_user_name: user.name || "",
        p_user_company: user.company || "",
      });
      const list = Array.isArray(certs) ? certs : [];
      const summaries = summarizeCompanies(list, user.company || null);
      res.status(200).json({
        user,
        certificates: list,
        company_impact: summaries[0] || null,
      });
      return;
    }

    if (action === "adopt" && req.method === "POST") {
      checkSameOrigin(req);
      const body = await readJsonBody(req);
      const treeId = Number(body.tree_id);
      const amount = Number(body.amount ?? 10);
      if (!Number.isInteger(treeId) || treeId < 1) {
        res.status(422).json({ detail: "Invalid tree_id." });
        return;
      }
      if (!Number.isFinite(amount) || amount < 1 || amount > 50) {
        res.status(422).json({ detail: "Amount must be between €1 and €50." });
        return;
      }
      const tree = treeByIdLocal(treeId);
      if (!tree) {
        res.status(404).json({ detail: "Selected tree unavailable." });
        return;
      }
      const company = String(body.company || user.company || "").trim().slice(0, 80) || null;
      const created = await supabaseRpc("ct_create_certificates", {
        p_user_id: Number(user.id),
        p_batch_id: null,
        p_items: [
          {
            kind: "tree",
            tree_id: tree.tree_id,
            species: tree.species,
            street: tree.street,
            lat: tree.lat,
            lon: tree.lon,
            sponsor: user.name,
            company,
            amount,
            tx_url: null,
            time: viennaTimeNow(),
          },
        ],
      });
      const entry = created[0];
      res.status(200).json({
        ok: true,
        pending: true,
        certificate_id: entry.certificate_id,
        certificate: entry,
      });
      return;
    }

    if (action === "adopt_batch" && req.method === "POST") {
      checkSameOrigin(req);
      const body = await readJsonBody(req);
      const rawIds = Array.isArray(body.tree_ids) ? body.tree_ids : [];
      const uniqueIds = [...new Set(rawIds.map(Number).filter((n) => Number.isInteger(n) && n >= 1))].slice(0, 20);
      if (!uniqueIds.length) {
        res.status(422).json({ detail: "Select at least one tree." });
        return;
      }
      const amount = Number(body.amount_per_tree ?? 10);
      if (!Number.isFinite(amount) || amount < 1 || amount > 50) {
        res.status(422).json({ detail: "Amount per tree must be between €1 and €50." });
        return;
      }
      const company = String(body.company || user.company || "").trim().slice(0, 80) || null;
      const nowHm = viennaTimeNow();
      const items = [];
      for (const tid of uniqueIds) {
        const tree = treeByIdLocal(tid);
        if (!tree) {
          res.status(404).json({ detail: `Tree #${tid} unavailable.` });
          return;
        }
        items.push({
          kind: "tree",
          tree_id: tree.tree_id,
          species: tree.species,
          street: tree.street,
          lat: tree.lat,
          lon: tree.lon,
          sponsor: user.name,
          company,
          amount,
          tx_url: null,
          time: nowHm,
        });
      }
      const batchId = `batch-${crypto.randomBytes(4).toString("hex")}`;
      const created = await supabaseRpc("ct_create_certificates", {
        p_user_id: Number(user.id),
        p_batch_id: batchId,
        p_items: items,
      });
      res.status(200).json({
        ok: true,
        batch_id: batchId,
        count: created.length,
        total_eur: Math.round(amount * created.length * 100) / 100,
        certificates: created,
      });
      return;
    }

    res.status(404).json({ detail: "Unknown account action." });
  } catch (err) {
    sendError(res, err);
  }
};
