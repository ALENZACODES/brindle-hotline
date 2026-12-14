// Brindle Hotline server: TwiML webhook, ConversationRelay WebSocket, browser line,
// live board stream, optional outbound call trigger, and the static game.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { MemoryStore, callerKey } from "./memory.js";
import { Session } from "./session.js";
import { greeting } from "./character.js";
import { availableProviders } from "./brain.js";

const PORT = Number(process.env.PORT || 8080);
const ROOT = fileURLToPath(new URL("../public/", import.meta.url));
const store = new MemoryStore(process.env.MEMORY_FILE || null);
const TTS_PROVIDER = process.env.TTS_PROVIDER || "Google";
const TTS_VOICE = process.env.TTS_VOICE || "en-GB-Chirp3-HD-Aoede";

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function twilioSignature(authToken, url, params) {
  const data = Object.keys(params).sort().reduce((acc, k) => acc + k + params[k], url);
  return createHmac("sha1", authToken).update(Buffer.from(data, "utf8")).digest("base64");
}

function validSignature(req, url, params) {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token) return true; // local development
  const got = String(req.headers["x-twilio-signature"] || "");
  const want = twilioSignature(token, url, params);
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

export function buildTwiml({ host, caller, welcome }) {
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    "<Response><Connect action=\"https://" + xml(host) + "/call-ended\">" +
    '<ConversationRelay url="wss://' + xml(host) + '/relay"' +
    ' welcomeGreeting="' + xml(welcome) + '"' +
    ' welcomeGreetingInterruptible="any" interruptible="any" dtmfDetection="true"' +
    ' ttsProvider="' + xml(TTS_PROVIDER) + '" voice="' + xml(TTS_VOICE) + '"' +
    ' hints="Brindle,Lantern Rock,Marrow Wren,relic,skylark">' +
    '<Parameter name="caller" value="' + xml(caller) + '"/>' +
    "</ConversationRelay></Connect></Response>";
}

function publicHost(req) {
  if (process.env.PUBLIC_HOST) return process.env.PUBLIC_HOST;
  return String(req.headers["x-forwarded-host"] || req.headers.host || "localhost:" + PORT);
}

function readBody(req, limit = 20000) {
  return new Promise((resolve, reject) => {
    let b = "";
    req.on("data", (c) => { b += c; if (b.length > limit) { reject(new Error("too big")); req.destroy(); } });
    req.on("end", () => resolve(b));
    req.on("error", reject);
  });
}

// tiny fixed-window rate limiter
const buckets = new Map();
function allow(key, max, windowMs) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now - b.t > windowMs) { buckets.set(key, { t: now, n: 1 }); return true; }
  b.n += 1;
  return b.n <= max;
}
const ipOf = (req) => String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();

// live board for phone calls
const watchers = new Set();
function broadcast(ev) {
  if (ev.channel !== "phone") return;
  const line = "data: " + JSON.stringify(ev) + "\n\n";
  for (const w of watchers) w.write(line);
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webp": "image/webp", ".mp3": "audio/mpeg", ".json": "application/json" };

async function serveStatic(req, res, path) {
  const rel = normalize(decodeURIComponent(path)).replace(/^([/\\])+/, "").replace(/\.\.+/g, "");
  const file = join(ROOT, rel || "index.html");
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "public, max-age=300" });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
  }
}

function twilioReady() {
  return !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_NUMBER);
}

async function placeCall(to, host) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const auth = Buffer.from(sid + ":" + process.env.TWILIO_AUTH_TOKEN).toString("base64");
  const body = new URLSearchParams({ To: to, From: process.env.TWILIO_NUMBER, Url: "https://" + host + "/twiml", TimeLimit: "600" });
  const r = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + sid + "/Calls.json", {
    method: "POST",
    headers: { authorization: "Basic " + auth, "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || "twilio " + r.status);
  return j.sid;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const host = publicHost(req);
  try {
    if (req.method === "POST" && url.pathname === "/twiml") {
      const raw = await readBody(req);
      const params = Object.fromEntries(new URLSearchParams(raw));
      if (!validSignature(req, "https://" + host + url.pathname + url.search, params)) {
        res.writeHead(403); return res.end("bad signature");
      }
      // outbound calls: the caller is the person we dialed
      const who = params.Direction === "outbound-api" ? params.To : params.From;
      const key = callerKey("tel:" + (who || params.CallSid));
      const welcome = greeting(store.get(key));
      res.writeHead(200, { "content-type": "text/xml" });
      return res.end(buildTwiml({ host, caller: key, welcome }));
    }
    if (req.method === "POST" && url.pathname === "/call-ended") {
      res.writeHead(200, { "content-type": "text/xml" });
      return res.end('<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>');
    }
    if (req.method === "POST" && url.pathname === "/api/call") {
      if (!twilioReady()) { res.writeHead(503, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: "phone line not configured" })); }
      if (!allow("call:" + ipOf(req), 3, 3600e3) || !allow("call:all", 30, 3600e3)) { res.writeHead(429); return res.end("{}"); }
      const { to } = JSON.parse((await readBody(req, 2000)) || "{}");
      if (!/^\+[1-9]\d{7,14}$/.test(String(to || ""))) { res.writeHead(400, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: "use E.164, like +14165550123" })); }
      const callSid = await placeCall(to, host);
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ ok: true, callSid }));
    }
    if (url.pathname === "/api/status") {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      return res.end(JSON.stringify({
        ok: true,
        brains: availableProviders(),
        phone: process.env.TWILIO_NUMBER || null,
        outboundCalls: twilioReady(),
        voice: TTS_PROVIDER + " " + TTS_VOICE,
      }));
    }
    if (url.pathname === "/api/live") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
      res.write(": live\n\n");
      watchers.add(res);
      const ping = setInterval(() => res.write(": ping\n\n"), 25000);
      req.on("close", () => { clearInterval(ping); watchers.delete(res); });
      return;
    }
    if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res, url.pathname === "/" ? "index.html" : url.pathname);
    res.writeHead(405); res.end();
  } catch (e) {
    console.error("http", e.message);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname !== "/relay") return socket.destroy();
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req, url));
});

wss.on("connection", (ws, req, url) => {
  const browser = url.searchParams.get("mode") === "browser";
  const ip = ipOf(req);
  let session = null;
  ws.on("message", (data) => {
    let msg;
    try { msg = JSON.parse(String(data)); } catch { return; }
    if (msg.type === "setup" && !session) {
      const key = browser
        ? callerKey("web:" + String(msg.browserId || ip).slice(0, 64))
        : String(msg.customParameters?.caller || callerKey("tel:" + (msg.from || msg.callSid)));
      session = new Session({
        ws, store, key,
        channel: browser ? "browser" : "phone",
        sessionId: String(msg.sessionId || randomUUID()),
        broadcast,
        log: (o) => console.log(JSON.stringify({ ch: browser ? "web" : "tel", ...o })),
      });
      session.start(!browser);
      return;
    }
    if (!session) return;
    if (msg.type === "prompt" && !allow("turns:day", Number(process.env.DAILY_TURN_CAP || 600), 86400e3)) {
      return ws.send(JSON.stringify({ type: "text", token: "The harbor is packed tonight, skylark. Ring me again tomorrow and I will have the lantern lit.", last: true }));
    }
    if (browser && msg.type === "prompt" && !allow("turn:" + ip, 40, 600e3)) {
      return ws.send(JSON.stringify({ type: "text", token: "Easy, skylark, my telephone needs a breather. Ring again in a few minutes.", last: true }));
    }
    session.handle(msg);
  });
  ws.on("close", () => session && session.close());
  ws.on("error", () => session && session.close());
});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  server.listen(PORT, () => console.log("Brindle Hotline on :" + PORT + " brains=" + availableProviders().join(",")));
}

export { server, store };
