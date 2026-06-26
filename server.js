const fs = require("fs");
const http = require("http");
const path = require("path");
const crypto = require("crypto");

const port = process.env.PORT || 3000;
const host = process.env.HOST || "127.0.0.1";
const publicRoot = path.join(__dirname, "public");

const initialAccess = {
  username: "DuSan_NEmeC",
  password: "BluM3__Ct0s",
};

const stageTwo = {
  jwtSecret: process.env.STAGE2_JWT_SECRET || "dedsec",
};

const stageFour = {
  answer: process.env.STAGE4_ANSWER || "motherload",
};

const shards = {
  one: "!NV173_7H3M",
  two: "70_NUDL3",
  three: "47_CY83RDRV",
  four: "8U7_M33T",
  five: "PR1M3_316H7",
};

const finalFlag = process.env.FINAL_FLAG || "THM{D3DS3C_H4S_1NV173D_Y0U}";
const loginSessions = new Map();
const victoryTokens = new Map();
const loginSessionTtlMs = 2 * 60 * 60 * 1000;
const victoryTokenTtlMs = 15 * 60 * 1000;

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".wav": "audio/wav",
};

const send = (res, status, body, type = "text/plain; charset=utf-8", includeBody = true) => {
  res.writeHead(status, { "Content-Type": type });
  res.end(includeBody ? body : undefined);
};

const sendJson = (res, status, payload) => {
  send(res, status, JSON.stringify(payload), "application/json; charset=utf-8");
};

const decodeBase64UrlJson = (value) => JSON.parse(Buffer.from(value, "base64url").toString("utf8"));

const verifyStageTwoToken = (token) => {
  const parts = String(token || "").trim().split(".");
  if (parts.length !== 3) return false;

  const [encodedHeader, encodedPayload, signature] = parts;
  let header;
  let payload;
  try {
    header = decodeBase64UrlJson(encodedHeader);
    payload = decodeBase64UrlJson(encodedPayload);
  } catch (_error) {
    return false;
  }

  if (header.alg !== "HS256" || header.typ !== "JWT") return false;

  const expectedSignature = crypto
    .createHmac("sha256", stageTwo.jwtSecret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest("base64url");

  const provided = Buffer.from(signature);
  const expected = Buffer.from(expectedSignature);
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    return false;
  }

  return payload.user === "marcus" && payload.role === "admin";
};

const parseCookies = (cookieHeader = "") => Object.fromEntries(
  cookieHeader
    .split(";")
    .map((cookie) => cookie.trim().split("="))
    .filter(([key, value]) => key && value)
);

const createLoginSession = () => {
  const token = crypto.randomBytes(18).toString("hex");
  loginSessions.set(token, Date.now() + loginSessionTtlMs);
  return token;
};

const hasValidLoginSession = (req) => {
  const token = parseCookies(req.headers.cookie).dedsec_session;
  const expiresAt = loginSessions.get(token);
  if (!token || !expiresAt || expiresAt < Date.now()) {
    loginSessions.delete(token);
    return false;
  }

  return true;
};

const createVictoryToken = () => {
  const token = crypto.randomBytes(18).toString("hex");
  victoryTokens.set(token, Date.now() + victoryTokenTtlMs);
  return token;
};

const consumeVictoryToken = (token) => {
  const expiresAt = victoryTokens.get(token);
  if (!expiresAt || expiresAt < Date.now()) {
    victoryTokens.delete(token);
    return false;
  }

  return true;
};

const renderVictoryPage = () => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Welcome to DedSec</title>
    <link rel="stylesheet" href="/styles.css">
  </head>
  <body class="victory">
    <main class="terminal-page">
      <section class="login-shell final-shell victory-shell">
        <p class="eyebrow danger">SYSTEM CONTROL RESTORED</p>
        <h1>Welcome to DedSec.</h1>
        <p>The recovery sequence is clean and DedSec control is back online. You proved yourself to get invited in our hackerspace. CONGRATULATIONS!!!</p>
        <div class="flag-vault">
          <span>FINAL FLAG</span>
          <code>${finalFlag}</code>
        </div>
        <a class="button primary" href="/hub.html">Return to recovery board</a>
      </section>
    </main>
  </body>
</html>`;

const readBody = (req) => new Promise((resolve, reject) => {
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
    if (body.length > 1_000_000) {
      req.destroy();
      reject(new Error("Request body too large."));
    }
  });
  req.on("end", () => {
    try {
      resolve(body ? JSON.parse(body) : {});
    } catch (_error) {
      reject(new Error("Invalid JSON."));
    }
  });
});

const safePublicPath = (urlPath) => {
  const normalized = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(publicRoot, normalized === "/" ? "index.html" : normalized);
  return filePath.startsWith(publicRoot) ? filePath : null;
};

const serveFile = (req, res, filePath) => {
  fs.readFile(filePath, (error, data) => {
    if (error) {
      send(res, 404, "Not found", "text/plain; charset=utf-8", req.method !== "HEAD");
      return;
    }

    const type = mimeTypes[path.extname(filePath)] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type });
    res.end(req.method === "HEAD" ? undefined : data);
  });
};

const handleApi = async (req, res, pathname) => {
  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    sendJson(res, 400, { ok: false, message: error.message });
    return;
  }

  if (pathname === "/api/login") {
    const { username, password } = body;
    if (username === initialAccess.username && password === initialAccess.password) {
      const sessionToken = createLoginSession();
      res.setHeader("Set-Cookie", [
        `dedsec_session=${sessionToken}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${loginSessionTtlMs / 1000}`,
      ]);
      sendJson(res, 200, { ok: true, redirect: "/hub.html" });
      return;
    }

    sendJson(res, 401, { ok: false, message: "Access denied. Hawt sauce rejected the handshake." });
    return;
  }

  if (pathname === "/api/stage2") {
    if (verifyStageTwoToken(body.token)) {
      sendJson(res, 200, { ok: true, shard: shards.three });
      return;
    }

    sendJson(res, 401, { ok: false, message: "Marcus says the token still belongs to the wrong operator." });
    return;
  }

  if (pathname === "/api/stage4") {
    const answer = String(body.answer || "").trim();
    if (answer.toLowerCase() === stageFour.answer.toLowerCase()) {
      sendJson(res, 200, { ok: true, shard: shards.five });
      return;
    }

    sendJson(res, 401, { ok: false, message: "The Ragnarok transmission is still scrambled." });
    return;
  }

  if (pathname === "/api/final") {
    const submitted = {
      one: String(body.shard1 || "").trim(),
      two: String(body.shard2 || "").trim(),
      three: String(body.shard3 || "").trim(),
      four: String(body.shard4 || "").trim(),
      five: String(body.shard5 || "").trim(),
    };

    const valid = Object.entries(shards).every(([key, value]) => submitted[key] === value);
    if (valid) {
      const token = createVictoryToken();
      sendJson(res, 200, { ok: true, redirect: `/invite/${token}` });
      return;
    }

    sendJson(res, 401, { ok: false, message: "Shard sequence rejected. One or more fragments are corrupted." });
    return;
  }

  sendJson(res, 404, { ok: false, message: "Unknown API route." });
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const protectedPaths = new Set([
    "/hub.html",
    "/stage1.html",
    "/stage2.html",
    "/stage3.html",
    "/stage4.html",
    "/final.html",
  ]);

  if ((req.method === "GET" || req.method === "HEAD") && url.pathname === "/robots.txt") {
    send(res, 200, [
      "User-agent: *",
      "Disallow: /haum2home",
    ].join("\n"), "text/plain; charset=utf-8", req.method !== "HEAD");
    return;
  }

  if ((req.method === "GET" || req.method === "HEAD") && url.pathname === "/haum2home") {
    serveFile(req, res, path.join(publicRoot, "initial-login.html"));
    return;
  }

  if ((req.method === "GET" || req.method === "HEAD") && url.pathname === "/initial-login.html") {
    send(res, 404, "Not found", "text/plain; charset=utf-8", req.method !== "HEAD");
    return;
  }

  if (
    (protectedPaths.has(url.pathname) || url.pathname.startsWith("/assets/")) &&
    !hasValidLoginSession(req)
  ) {
    send(res, 404, "Not found", "text/plain; charset=utf-8", req.method !== "HEAD");
    return;
  }

  if ((req.method === "GET" || req.method === "HEAD") && url.pathname.startsWith("/invite/")) {
    const token = url.pathname.slice("/invite/".length);
    if (!consumeVictoryToken(token)) {
      send(res, 404, "Invite expired or invalid.", "text/plain; charset=utf-8", req.method !== "HEAD");
      return;
    }

    send(res, 200, renderVictoryPage(), "text/html; charset=utf-8", req.method !== "HEAD");
    return;
  }

  if (req.method === "POST" && url.pathname.startsWith("/api/")) {
    if (url.pathname !== "/api/login" && !hasValidLoginSession(req)) {
      sendJson(res, 404, { ok: false, message: "Not found" });
      return;
    }

    handleApi(req, res, url.pathname);
    return;
  }

  if (req.method === "GET" || req.method === "HEAD") {
    const filePath = safePublicPath(url.pathname);
    if (!filePath) {
      send(res, 403, "Forbidden", "text/plain; charset=utf-8", req.method !== "HEAD");
      return;
    }

    serveFile(req, res, filePath);
    return;
  }

  send(res, 405, "Method not allowed");
});

server.listen(port, host, () => {
  console.log(`Join DedSec room running at http://${host}:${port}`);
});
