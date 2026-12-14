// Caller memory. Phone numbers are never stored: each caller is keyed by a salted SHA-256 hash.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const SALT = process.env.MEMORY_SALT || "lantern-rock";

export function callerKey(raw) {
  return createHash("sha256").update(SALT + ":" + String(raw || "anon")).digest("hex").slice(0, 24);
}

export function blankMemory() {
  return { name: null, visits: 0, trust: 20, facts: [], relics: [], quest: null, found: [], lastCall: null };
}

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const clean = (s, n) => String(s || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

export class MemoryStore {
  constructor(file) {
    this.file = file || null;
    this.data = {};
    if (this.file) {
      try { this.data = JSON.parse(readFileSync(this.file, "utf8")); } catch { this.data = {}; }
    }
  }
  get(key) {
    if (!this.data[key]) this.data[key] = blankMemory();
    return this.data[key];
  }
  startCall(key) {
    const m = this.get(key);
    return structuredClone(m);
  }
  endCall(key) {
    const m = this.get(key);
    m.visits += 1;
    m.lastCall = new Date().toISOString();
    this.save();
    return m;
  }
  apply(key, state) {
    const m = this.get(key);
    if (!state || typeof state !== "object") return m;
    const d = Number(state.trust_delta);
    if (Number.isFinite(d)) m.trust = clamp(Math.round(m.trust + clamp(d, -5, 5)), 0, 100);
    if (state.name && !m.name) m.name = clean(state.name, 24);
    if (Array.isArray(state.remember)) {
      for (const f of state.remember.slice(0, 3)) {
        const t = clean(f, 120);
        if (t && !m.facts.includes(t)) m.facts.push(t);
      }
      m.facts = m.facts.slice(-30);
    }
    if (state.quest && state.quest.title) {
      const stage = clamp(parseInt(state.quest.stage, 10) || 1, 1, 3);
      m.quest = { title: clean(state.quest.title, 60), stage, clue: clean(state.quest.clue, 160) };
    }
    if (state.relic && state.relic.name) {
      const name = clean(state.relic.name, 40);
      if (!m.relics.some((r) => r.name === name)) m.relics.push({ name, about: clean(state.relic.about, 100) });
      m.relics = m.relics.slice(-12);
      if (m.quest && m.quest.stage >= 3) { m.found.push(m.quest.title); m.quest = null; }
    }
    this.save();
    return m;
  }
  save() {
    if (!this.file) return;
    try { mkdirSync(dirname(this.file), { recursive: true }); writeFileSync(this.file, JSON.stringify(this.data)); } catch { /* memory still lives in RAM */ }
  }
}
