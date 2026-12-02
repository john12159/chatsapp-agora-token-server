require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { RtcTokenBuilder, RtcRole } = require("agora-token");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 8080;
const AGORA_APP_ID = (process.env.AGORA_APP_ID || "").trim();
const AGORA_APP_CERTIFICATE = (process.env.AGORA_APP_CERTIFICATE || "").trim();

app.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

app.get("/", (_req, res) => {
  res.json({
    service: "ChatsApp Agora RTC Token Server",
    status: "running",
    endpoints: ["GET /health", "GET /rtcToken?channelName=...&uid=...", "POST /rtcToken"]
  });
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    appIdConfigured: Boolean(AGORA_APP_ID),
    certificateConfigured: Boolean(AGORA_APP_CERTIFICATE)
  });
});

function handleRtcToken(req, res) {
  if (!AGORA_APP_ID || !AGORA_APP_CERTIFICATE) {
    return res.status(500).json({
      error: "Server misconfigured: AGORA_APP_ID and AGORA_APP_CERTIFICATE env vars are required."
    });
  }

  const channelName = String(
    (req.body && req.body.channelName) || req.query.channelName || ""
  ).trim();

  if (!channelName || channelName.length > 64) {
    return res.status(400).json({ error: "Invalid channelName (1-64 characters required)." });
  }

  const rawUid = (req.body && req.body.uid) ?? req.query.uid ?? 0;
  const uid = Number(rawUid);
  if (!Number.isInteger(uid) || uid < 0) {
    return res.status(400).json({ error: "uid must be a non-negative integer." });
  }

  const roleParam = String(
    (req.body && req.body.role) || req.query.role || "publisher"
  ).toLowerCase();
  const role = roleParam === "subscriber" ? RtcRole.SUBSCRIBER : RtcRole.PUBLISHER;

  const rawExpire = Number(
    (req.body && req.body.expireSeconds) || req.query.expireSeconds || 3600
  );
  const expireSeconds = Number.isFinite(rawExpire)
    ? Math.min(Math.max(Math.floor(rawExpire), 60), 86400)
    : 3600;

  try {
    const token = RtcTokenBuilder.buildTokenWithUid(
      AGORA_APP_ID,
      AGORA_APP_CERTIFICATE,
      channelName,
      uid,
      role,
      expireSeconds,
      expireSeconds
    );

    return res.json({
      token,
      uid,
      channelName,
      expiresInSeconds: expireSeconds
    });
  } catch (err) {
    console.error("Failed to generate Agora RTC token:", err);
    return res.status(500).json({ error: "Failed to generate RTC token." });
  }
}

app.post("/rtcToken", handleRtcToken);
app.get("/rtcToken", handleRtcToken);

app.listen(PORT, () => {
  console.log(`ChatsApp Agora Token Server running on port ${PORT}`);
});
