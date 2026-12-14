// The character brain: streams a reply from the first model provider that answers,
// speaks the line as it arrives, and splits off the game state after the @@ marker.

const PROVIDERS = [
  {
    id: "gemini",
    enabled: () => !!process.env.GEMINI_API_KEY,
    stream: geminiStream,
  },
  {
    id: "openrouter",
    enabled: () => !!process.env.OPENROUTER_API_KEY,
    stream: openRouterStream,
  },
  {
    id: "cohere",
    enabled: () => !!process.env.COHERE_API_KEY,
    stream: cohereOnce,
  },
];

export function availableProviders() {
  return PROVIDERS.filter((p) => p.enabled()).map((p) => p.id);
}

// Splits streamed text into the spoken part and the state JSON.
export class ReplySplitter {
  constructor() { this.buf = ""; this.spokenSent = 0; this.inState = false; }
  // Returns the newly safe-to-speak text.
  push(chunk) {
    this.buf += chunk;
    if (this.inState) return "";
    const at = this.buf.indexOf("@@");
    if (at >= 0) {
      this.inState = true;
      const out = this.buf.slice(this.spokenSent, at);
      this.spokenSent = at;
      return out;
    }
    // hold back a trailing "@" in case it starts the marker
    const safeEnd = this.buf.endsWith("@") ? this.buf.length - 1 : this.buf.length;
    const out = this.buf.slice(this.spokenSent, safeEnd);
    this.spokenSent = safeEnd;
    return out;
  }
  spoken() {
    const at = this.buf.indexOf("@@");
    return tidySpoken(at >= 0 ? this.buf.slice(0, at) : this.buf);
  }
  state() {
    const at = this.buf.indexOf("@@");
    if (at < 0) return null;
    return parseState(this.buf.slice(at + 2));
  }
}

export function tidySpoken(s) {
  return String(s).replace(/\s*[—–]\s*/g, ", ").replace(/[*_#`]/g, "").replace(/\s+/g, " ").trim();
}

export function parseState(text) {
  const s = String(text);
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

async function* sseLines(res) {
  const dec = new TextDecoder();
  let buf = "";
  for await (const part of res.body) {
    buf += dec.decode(part, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line.startsWith("data:")) yield line.slice(5).trim();
    }
  }
}

async function* geminiStream({ system, history, signal }) {
  const model = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":streamGenerateContent?alt=sse";
  const res = await fetch(url, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: history.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      generationConfig: { temperature: 0.9, maxOutputTokens: 400, thinkingConfig: { thinkingLevel: process.env.GEMINI_THINKING || "minimal" } },
    }),
  });
  if (!res.ok) throw new Error("gemini " + res.status);
  for await (const data of sseLines(res)) {
    try {
      const j = JSON.parse(data);
      const t = (j.candidates?.[0]?.content?.parts || []).map((p) => (p.thought ? "" : p.text || "")).join("");
      if (t) yield t;
    } catch { /* skip partial */ }
  }
}

async function* openRouterStream({ system, history, signal }) {
  const model = process.env.OPENROUTER_MODEL || "google/gemma-4-31b-it:free";
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", authorization: "Bearer " + process.env.OPENROUTER_API_KEY },
    body: JSON.stringify({ model, stream: true, max_tokens: 400, temperature: 0.9, messages: [{ role: "system", content: system }, ...history] }),
  });
  if (!res.ok) throw new Error("openrouter " + res.status);
  for await (const data of sseLines(res)) {
    if (data === "[DONE]") return;
    try {
      const t = JSON.parse(data).choices?.[0]?.delta?.content;
      if (t) yield t;
    } catch { /* skip */ }
  }
}

async function* cohereOnce({ system, history, signal }) {
  const res = await fetch("https://api.cohere.com/v2/chat", {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", authorization: "Bearer " + process.env.COHERE_API_KEY },
    body: JSON.stringify({ model: process.env.COHERE_MODEL || "command-a-03-2025", max_tokens: 400, messages: [{ role: "system", content: system }, ...history] }),
  });
  if (!res.ok) throw new Error("cohere " + res.status);
  const j = await res.json();
  yield (j.message?.content || []).map((c) => c.text || "").join("");
}

// Streams one reply. onSpeak(textPiece) is called as speakable text arrives.
// Falls through providers only if nothing has been spoken yet.
export async function reply({ system, history, signal, onSpeak }) {
  const errors = [];
  for (const p of PROVIDERS) {
    if (!p.enabled()) continue;
    const split = new ReplySplitter();
    let spokeAny = false;
    const t0 = Date.now();
    let firstMs = null;
    try {
      for await (const chunk of p.stream({ system, history, signal })) {
        const say = split.push(chunk);
        if (say && say.trim()) {
          if (firstMs === null) firstMs = Date.now() - t0;
          spokeAny = true;
          onSpeak && onSpeak(say);
        }
      }
      return { provider: p.id, spoken: split.spoken(), state: split.state(), firstTokenMs: firstMs, totalMs: Date.now() - t0 };
    } catch (e) {
      if (signal && signal.aborted) return { provider: p.id, spoken: split.spoken(), state: null, aborted: true };
      errors.push(p.id + ": " + e.message);
      if (spokeAny) return { provider: p.id, spoken: split.spoken(), state: split.state(), partial: true };
    }
  }
  const err = new Error("no provider answered (" + errors.join("; ") + ")");
  err.fallbackLine = "The line crackled there, skylark. Say that once more?";
  throw err;
}
