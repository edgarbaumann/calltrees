const crypto = require("crypto");

function b64url(value) {
  return Buffer.from(value).toString("base64url");
}

function adminToken(apiKey, apiSecret, room) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify({
    iss: apiKey,
    sub: "call-a-tree-end",
    nbf: now,
    exp: now + 60,
    video: { roomCreate: true, roomAdmin: true, room },
  }));
  const data = `${header}.${payload}`;
  const sig = crypto.createHmac("sha256", apiSecret).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).send("POST only");
    return;
  }
  let room = "";
  try {
    const body = JSON.parse((await readBody(req)) || "{}");
    room = String(body.room || "");
  } catch {
    res.status(400).send("bad request");
    return;
  }
  if (!/^tree-[a-f0-9]{8}$/.test(room)) {
    res.status(400).send("unknown room");
    return;
  }
  const url = (process.env.LIVEKIT_URL || "").trim().replace(/^wss:/, "https:").replace(/\/$/, "");
  const key = (process.env.LIVEKIT_API_KEY || "").trim();
  const secret = (process.env.LIVEKIT_API_SECRET || "").trim();
  if (!url || !key || !secret) {
    res.status(503).send("The tree voice is not configured on this website yet.");
    return;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const gone = await fetch(`${url}/twirp/livekit.RoomService/DeleteRoom`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken(key, secret, room)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ room }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (gone.status === 404) {
      res.status(200).json({ ended: true, already: true });
      return;
    }
    if (!gone.ok) {
      res.status(502).send("could not end the call");
      return;
    }
    res.status(200).json({ ended: true });
  } catch {
    clearTimeout(timer);
    res.status(504).send("could not end the call in time");
  }
};
