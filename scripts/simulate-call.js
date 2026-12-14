// Plays a scripted call against a running server using the same WebSocket
// messages Twilio ConversationRelay sends. Usage: node scripts/simulate-call.js [ws://localhost:8080/relay] [caller]
import WebSocket from "ws";

const url = process.argv[2] || "ws://localhost:8080/relay";
const caller = process.argv[3] || "sim-caller";
const lines = (process.env.SIM_LINES || "Hi, I lost my grandfather's brass pocket watch on the ferry.|My name is Sam, by the way.|It ticks loud and has a little moon painted inside the lid.|Hang on, sorry, can you say the clue again?|Okay, thanks Captain, goodbye for now.").split("|");

const ws = new WebSocket(url);
let buf = "", t0 = 0, first = null, i = 0;
function next() {
  if (i >= lines.length) { setTimeout(() => ws.close(), 500); return; }
  const said = lines[i++];
  console.log("\nCALLER: " + said);
  buf = ""; first = null; t0 = Date.now();
  ws.send(JSON.stringify({ type: "prompt", voicePrompt: said, lang: "en-US", last: true }));
}
ws.on("open", () => {
  ws.send(JSON.stringify({ type: "setup", sessionId: "VX" + Date.now(), callSid: "CAsim", from: "+10000000000", to: "+10000000001", customParameters: { caller } }));
  setTimeout(next, 300);
});
ws.on("message", (d) => {
  const m = JSON.parse(String(d));
  if (m.type === "text") {
    if (first === null && m.token) first = Date.now() - t0;
    buf += m.token;
    if (m.last) { console.log("BRINDLE (" + first + " ms to first words, " + (Date.now() - t0) + " ms total): " + buf.trim()); setTimeout(next, 200); }
  } else if (m.type === "end") console.log("[end]", m.handoffData);
});
ws.on("close", () => process.exit(0));
