const crypto = require("crypto");

function b64url(value) {
  return Buffer.from(value).toString("base64url");
}

function livekitToken(apiKey, apiSecret, identity, room, treeId) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify({
    iss: apiKey,
    sub: identity,
    name: "Visitor",
    ...(treeId && { attributes: { tree_id: treeId } }),
    nbf: now,
    exp: now + 3600,
    video: {
      roomJoin: true,
      room,
      canPublish: true,
      canSubscribe: true,
    },
  }));
  const data = `${header}.${payload}`;
  const sig = crypto.createHmac("sha256", apiSecret).update(data).digest("base64url");
  return `${data}.${sig}`;
}

module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const treeId = req.query?.tree_id;
  if (treeId !== undefined && (typeof treeId !== "string" || !/^[1-9][0-9]{0,9}$/.test(treeId))) {
    res.status(400).send("Invalid tree ID.");
    return;
  }
  const url = (process.env.LIVEKIT_URL || "").trim();
  const key = (process.env.LIVEKIT_API_KEY || "").trim();
  const secret = (process.env.LIVEKIT_API_SECRET || "").trim();
  if (!url || !key || !secret) {
    res.status(503).send("The tree voice is not configured on this website yet.");
    return;
  }
  const room = `tree-${crypto.randomBytes(4).toString("hex")}`;
  const identity = `visitor-${crypto.randomBytes(3).toString("hex")}`;
  res.status(200).json({
    server_url: url,
    end_via_api: true,
    participant_token: livekitToken(key, secret, identity, room, treeId),
    ...(treeId && { tree_id: Number(treeId) }),
    room,
  });
};
