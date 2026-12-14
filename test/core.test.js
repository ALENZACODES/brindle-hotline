import test from "node:test";
import assert from "node:assert/strict";
import { ReplySplitter, parseState, tidySpoken } from "../src/brain.js";
import { MemoryStore, callerKey } from "../src/memory.js";
import { systemPrompt, greeting } from "../src/character.js";
import { buildTwiml, twilioSignature } from "../src/server.js";

test("splitter speaks text and holds back the state marker", () => {
  const s = new ReplySplitter();
  let spoken = "";
  for (const c of ["Ahoy, sky", "lark. What did you lose?\n@", "@{\"mood\":\"sly\",", "\"trust_delta\":4}"]) spoken += s.push(c);
  assert.equal(spoken.trim(), "Ahoy, skylark. What did you lose?");
  assert.equal(s.spoken(), "Ahoy, skylark. What did you lose?");
  assert.deepEqual(s.state(), { mood: "sly", trust_delta: 4 });
});

test("splitter with no state still returns the line", () => {
  const s = new ReplySplitter();
  s.push("Just words, no marker.");
  assert.equal(s.state(), null);
  assert.equal(s.spoken(), "Just words, no marker.");
});

test("parseState survives junk and code fences", () => {
  assert.deepEqual(parseState(' ```json {"a":1} ```'), { a: 1 });
  assert.equal(parseState("not json"), null);
  assert.equal(tidySpoken("*waves*  hello  "), "waves hello");
});

test("memory clamps trust, keeps facts, finishes quests", () => {
  const st = new MemoryStore(null);
  const k = callerKey("tel:+14165550123");
  assert.notEqual(k.includes("4165550123"), true);
  st.apply(k, { trust_delta: 50, name: "Ada", remember: ["lost a blue umbrella"], quest: { title: "the blue umbrella", stage: 1, clue: "rain smells like pennies" } });
  let m = st.get(k);
  assert.equal(m.trust, 25);
  assert.equal(m.name, "Ada");
  assert.equal(m.quest.stage, 1);
  st.apply(k, { trust_delta: -99, quest: { title: "the blue umbrella", stage: 3, clue: "x" }, relic: { name: "Penny Compass", about: "points to rain" } });
  m = st.get(k);
  assert.equal(m.trust, 20);
  assert.equal(m.quest, null);
  assert.deepEqual(m.found, ["the blue umbrella"]);
  assert.equal(m.relics.length, 1);
});

test("returning callers get a personal greeting and prompt", () => {
  const st = new MemoryStore(null);
  const k = callerKey("tel:+1");
  assert.match(greeting(st.get(k)), /What did you lose/);
  st.apply(k, { name: "Ada", quest: { title: "the blue umbrella", stage: 2, clue: "c" } });
  st.endCall(k);
  assert.match(greeting(st.get(k)), /Ada/);
  assert.match(systemPrompt(st.get(k)), /stage 2 of 3/);
});

test("TwiML uses ConversationRelay with Google voice and escapes text", () => {
  const x = buildTwiml({ host: "example.com", caller: "abc", welcome: "Hi & \"bye\"" });
  assert.match(x, /<ConversationRelay url="wss:\/\/example.com\/relay"/);
  assert.match(x, /ttsProvider="Google"/);
  assert.match(x, /interruptible="any"/);
  assert.match(x, /Hi &amp; &quot;bye&quot;/);
  assert.doesNotMatch(x, /ElevenLabs/);
});

test("Twilio signature matches the documented example", () => {
  // Example from Twilio's webhook security docs
  const sig = twilioSignature("12345", "https://mycompany.com/myapp.php?foo=1&bar=2",
    { CallSid: "CA1234567890ABCDE", Caller: "+12349013030", Digits: "1234", From: "+12349013030", To: "+18005551212" });
  assert.equal(sig, "0/KCTR6DLpKmkAf8muzZqo1nDgQ=");
});
