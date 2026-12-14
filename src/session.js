// One live conversation. Speaks the ConversationRelay WebSocket protocol, so the same
// code serves a real Twilio phone call and the in-browser test line.
import { reply } from "./brain.js";
import { systemPrompt, greeting } from "./character.js";

export class Session {
  constructor({ ws, store, key, channel, sessionId, broadcast, log }) {
    this.ws = ws;
    this.store = store;
    this.key = key;
    this.channel = channel; // "phone" or "browser"
    this.sessionId = sessionId;
    this.broadcast = broadcast || (() => {});
    this.log = log || (() => {});
    this.history = [];
    this.inFlight = null;
    this.turns = 0;
    this.closed = false;
    this.mood = "warm";
    this.store.startCall(key);
  }

  send(obj) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  }

  board(extra = {}) {
    const m = this.store.get(this.key);
    const ev = {
      type: "board",
      channel: this.channel,
      sessionId: this.sessionId,
      mood: this.mood,
      trust: m.trust,
      name: m.name,
      visits: m.visits,
      quest: m.quest,
      relics: m.relics,
      found: m.found,
      ...extra,
    };
    if (this.channel === "browser") this.send(ev);
    this.broadcast(ev);
  }

  // Greeting. On the phone, Twilio speaks it from the TwiML welcomeGreeting.
  start(spokenByTwilio) {
    const line = greeting(this.store.get(this.key));
    this.history.push({ role: "assistant", content: line });
    if (!spokenByTwilio) {
      this.send({ type: "text", token: line, last: true });
    }
    this.board({ event: "start", brindle: line });
    return line;
  }

  async onPrompt(text) {
    const said = String(text || "").trim().slice(0, 600);
    if (!said) return;
    if (this.inFlight) this.inFlight.abort();
    const ctrl = new AbortController();
    this.inFlight = ctrl;
    this.history.push({ role: "user", content: said });
    this.history = this.history.slice(-24);
    this.turns += 1;
    const named = said.match(/\b(?:my name is|my name's|call me|name is)\s+([A-Za-z][A-Za-z'-]{1,23})/i);
    if (named && !this.store.get(this.key).name) {
      const n = named[1][0].toUpperCase() + named[1].slice(1).toLowerCase();
      this.store.apply(this.key, { name: n });
    }
    this.board({ event: "caller", caller: said });

    const system = systemPrompt(this.store.get(this.key));
    try {
      const r = await reply({
        system,
        history: this.history,
        signal: ctrl.signal,
        onSpeak: (piece) => this.send({ type: "text", token: piece, last: false }),
      });
      if (ctrl.signal.aborted || r.aborted) return;
      this.send({ type: "text", token: "", last: true });
      this.history.push({ role: "assistant", content: r.spoken });
      if (r.state && r.state.mood) this.mood = String(r.state.mood);
      const m = this.store.apply(this.key, r.state);
      this.log({ turn: this.turns, provider: r.provider, firstTokenMs: r.firstTokenMs, totalMs: r.totalMs });
      this.board({ event: "brindle", brindle: r.spoken, provider: r.provider, firstTokenMs: r.firstTokenMs, relic: r.state && r.state.relic ? r.state.relic : null });
      if (r.state && r.state.end_call) setTimeout(() => this.end("goodbye"), 4500);
      return m;
    } catch (e) {
      if (ctrl.signal.aborted) return;
      this.log({ turn: this.turns, error: e.message });
      const line = e.fallbackLine || "Say again, skylark?";
      this.send({ type: "text", token: line, last: true });
      this.history.push({ role: "assistant", content: line });
      this.board({ event: "brindle", brindle: line, provider: "fallback" });
    } finally {
      if (this.inFlight === ctrl) this.inFlight = null;
    }
  }

  // The caller talked over Brindle. Keep only what they actually heard.
  onInterrupt(heard) {
    if (this.inFlight) { this.inFlight.abort(); this.inFlight = null; }
    const last = this.history[this.history.length - 1];
    if (last && last.role === "assistant" && typeof heard === "string") {
      last.content = heard.trim() ? heard.trim() + " ..." : "...";
    }
    this.board({ event: "interrupt", heard: heard || "" });
  }

  onDtmf(digit) {
    if (digit === "1") return this.onPrompt("(The caller pressed 1 on the keypad: please repeat my current clue, short.)");
    if (digit === "0") return this.onPrompt("(The caller pressed 0: tell me which relics I hold, short.)");
  }

  end(reason) {
    if (this.closed) return;
    this.send({ type: "end", handoffData: JSON.stringify({ reason }) });
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    if (this.inFlight) this.inFlight.abort();
    if (this.turns > 0) this.store.endCall(this.key);
    this.board({ event: "end" });
  }

  handle(msg) {
    switch (msg.type) {
      case "prompt":
        if (msg.last === false) return; // partial transcripts are ignored
        return this.onPrompt(msg.voicePrompt);
      case "interrupt":
        return this.onInterrupt(msg.utteranceUntilInterrupt);
      case "dtmf":
        return this.onDtmf(msg.digit);
      case "error":
        this.log({ relayError: msg.description });
        return;
      default:
        return;
    }
  }
}
