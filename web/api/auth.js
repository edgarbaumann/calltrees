"use strict";

const {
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
  sendError,
} = require("./_lib");

const GCP_PROJECT = "finanz-508911";

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const action = String(req.query?.action || "").trim().toLowerCase();

  try {
    if (action === "config" && req.method === "GET") {
      const clientId = env("GOOGLE_CLIENT_ID");
      res.status(200).json({
        google_enabled: Boolean(clientId),
        google_client_id: clientId || null,
        gcp_project: GCP_PROJECT,
        setup_url: `https://console.cloud.google.com/auth/clients/create?project=${GCP_PROJECT}`,
      });
      return;
    }

    if (action === "me" && req.method === "GET") {
      const user = await getSessionUser(req);
      res.status(200).json({ user: user || null });
      return;
    }

    if (action === "register" && req.method === "POST") {
      checkSameOrigin(req);
      const body = await readJsonBody(req);
      const email = normalizeEmail(body.email);
      const name = String(body.name || "").trim();
      if (!name || name.length > 60) {
        res.status(422).json({ detail: "Name must be between 1 and 60 characters." });
        return;
      }
      const accountType = body.account_type === "company" ? "company" : "citizen";
      const company = String(body.company || "").trim() || null;
      if (company && company.length > 80) {
        res.status(422).json({ detail: "Company name must be at most 80 characters." });
        return;
      }
      if (accountType === "company" && !company) {
        res.status(422).json({ detail: "Company name is required for company accounts." });
        return;
      }
      const pwHash = hashPassword(String(body.password || ""));
      let user;
      try {
        user = await supabaseRpc("ct_register_user", {
          p_email: email,
          p_name: name,
          p_company: company,
          p_account_type: accountType,
          p_password_hash: pwHash,
        });
      } catch (err) {
        if (err.status === 409) {
          res.status(409).json({ detail: "An account with this email already exists." });
          return;
        }
        throw err;
      }
      const token = await createSession(user.id);
      setSessionCookie(res, req, token);
      res.status(201).json({ user });
      return;
    }

    if (action === "login" && req.method === "POST") {
      checkSameOrigin(req);
      const body = await readJsonBody(req);
      let email;
      try {
        email = normalizeEmail(body.email);
      } catch {
        res.status(401).json({ detail: "Invalid email or password." });
        return;
      }
      const row = await supabaseRpc("ct_get_user_by_email", { p_email: email });
      if (!row || !verifyPassword(String(body.password || ""), row.password_hash)) {
        res.status(401).json({ detail: "Invalid email or password." });
        return;
      }
      const { password_hash, ...user } = row;
      const token = await createSession(user.id);
      setSessionCookie(res, req, token);
      res.status(200).json({ user });
      return;
    }

    if (action === "google" && req.method === "POST") {
      checkSameOrigin(req);
      const clientId = env("GOOGLE_CLIENT_ID");
      if (!clientId) {
        res.status(503).json({ detail: "Google Sign-In is not configured (GOOGLE_CLIENT_ID missing)." });
        return;
      }
      const body = await readJsonBody(req);
      const credential = String(body.credential || "").trim();
      if (credential.length < 20) {
        res.status(422).json({ detail: "Missing Google credential." });
        return;
      }
      const claims = await verifyGoogleIdToken(credential, clientId);
      const accountType = body.account_type === "company" ? "company" : "citizen";
      const company = String(body.company || "").trim().slice(0, 80) || null;
      const user = await supabaseRpc("ct_upsert_google_user", {
        p_google_sub: claims.sub,
        p_email: claims.email,
        p_name: claims.name,
        p_account_type: accountType,
        p_company: company,
      });
      const token = await createSession(user.id);
      setSessionCookie(res, req, token);
      res.status(200).json({ user });
      return;
    }

    if (action === "logout" && req.method === "POST") {
      checkSameOrigin(req);
      const token = parseCookies(req)[SESSION_COOKIE];
      if (token) {
        await supabaseRpc("ct_delete_session", { p_token_hash: tokenHash(token) }).catch(() => {});
      }
      clearSessionCookie(res, req);
      res.status(200).json({ ok: true });
      return;
    }

    res.status(404).json({ detail: "Unknown auth action." });
  } catch (err) {
    sendError(res, err);
  }
};
