// Brindle's Lost & Found: game scene and the in-browser test line.
const $ = (id) => document.getElementById(id);
const cv = $("scene");
const cx = cv.getContext("2d");
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = cv.width = Math.floor(innerWidth * DPR);
  H = cv.height = Math.floor(innerHeight * DPR);
}
addEventListener("resize", resize);
resize();

// ---------- game state shown on screen ----------
const S = {
  mood: "warm", trust: 20, talking: 0, listening: 0, thinking: 0, memory: 0,
  live: false, t: 0, burst: [], blink: 0,
};
const MOOD_COLORS = { warm: "#ffb347", sly: "#7b5cff", stormy: "#4aa3ff", delighted: "#ff4fa3", wistful: "#3ef2d0" };

const rnd = (a, b) => a + Math.random() * (b - a);
const stars = Array.from({ length: 220 }, () => ({ x: Math.random(), y: Math.random() * 0.62, r: rnd(0.4, 1.8), p: rnd(0, 6.28) }));
const flies = Array.from({ length: 40 }, () => ({ x: Math.random(), y: rnd(0.3, 0.8), vx: rnd(-0.0006, 0.0006), vy: rnd(-0.0004, 0.0004), p: rnd(0, 6.28) }));

function sky(t) {
  const g = cx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0b0630"); g.addColorStop(0.45, "#2a0f5c"); g.addColorStop(0.7, "#5b1a6e"); g.addColorStop(0.72, "#06102e"); g.addColorStop(1, "#020617");
  cx.fillStyle = g; cx.fillRect(0, 0, W, H);
  for (const s of stars) {
    cx.globalAlpha = 0.45 + 0.55 * Math.sin(t * 2 + s.p) ** 2;
    cx.fillStyle = "#fff"; cx.beginPath(); cx.arc(s.x * W, s.y * H, s.r * DPR, 0, 7); cx.fill();
  }
  cx.globalAlpha = 1;
  // aurora
  cx.globalCompositeOperation = "lighter";
  for (let k = 0; k < 3; k++) {
    const col = ["rgba(62,242,208,0.10)", "rgba(255,79,163,0.08)", "rgba(123,92,255,0.10)"][k];
    cx.fillStyle = col; cx.beginPath(); cx.moveTo(0, H * 0.1);
    for (let x = 0; x <= W; x += W / 40) cx.lineTo(x, H * (0.18 + k * 0.06) + Math.sin(x / W * 6 + t * (0.3 + k * 0.1) + k) * H * 0.05);
    cx.lineTo(W, 0); cx.lineTo(0, 0); cx.fill();
  }
  cx.globalCompositeOperation = "source-over";
  // moon
  const mx = W * 0.82, my = H * 0.2, mr = Math.min(W, H) * 0.08;
  const mg = cx.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 3);
  mg.addColorStop(0, "rgba(255,230,180,0.9)"); mg.addColorStop(0.35, "rgba(255,180,120,0.25)"); mg.addColorStop(1, "rgba(255,180,120,0)");
  cx.fillStyle = mg; cx.beginPath(); cx.arc(mx, my, mr * 3, 0, 7); cx.fill();
  cx.fillStyle = "#ffe9c4"; cx.beginPath(); cx.arc(mx, my, mr, 0, 7); cx.fill();
  cx.strokeStyle = "rgba(255,201,74,0.6)"; cx.lineWidth = 3 * DPR; cx.beginPath(); cx.ellipse(mx, my, mr * 1.8, mr * 0.45, -0.3, 0, 7); cx.stroke();
}

function sea(t) {
  const top = H * 0.72;
  for (let i = 0; i < 26; i++) {
    const y = top + (i / 26) ** 1.6 * (H - top);
    cx.strokeStyle = "rgba(" + (120 + i * 4) + ",90,255," + (0.08 + i * 0.012) + ")";
    cx.lineWidth = (1 + i * 0.12) * DPR;
    cx.beginPath();
    for (let x = 0; x <= W; x += 16 * DPR) cx.lineTo(x, y + Math.sin(x * 0.01 / DPR + t * 1.5 + i) * (2 + i * 0.4) * DPR);
    cx.stroke();
  }
  // lantern reflections
  cx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 6; i++) {
    const x = W * (0.32 + i * 0.075);
    cx.fillStyle = "rgba(255,190,90,0.10)";
    for (let k = 0; k < 8; k++) cx.fillRect(x + Math.sin(t * 2 + k + i) * 8 * DPR, top + k * 14 * DPR, 20 * DPR, 3 * DPR);
  }
  cx.globalCompositeOperation = "source-over";
}

function island(t) {
  const cxm = W * 0.5, base = H * 0.6 + Math.sin(t * 0.8) * 6 * DPR, w = Math.min(W * 0.62, H * 1.0);
  // rock
  cx.fillStyle = "#2b1847"; cx.beginPath();
  cx.moveTo(cxm - w / 2, base); cx.lineTo(cxm + w / 2, base);
  cx.lineTo(cxm + w * 0.3, base + w * 0.12); cx.lineTo(cxm + w * 0.12, base + w * 0.26); cx.lineTo(cxm, base + w * 0.36);
  cx.lineTo(cxm - w * 0.15, base + w * 0.22); cx.lineTo(cxm - w * 0.34, base + w * 0.1); cx.closePath(); cx.fill();
  cx.fillStyle = "#4a2a72"; cx.fillRect(cxm - w / 2, base - 6 * DPR, w, 10 * DPR);
  cx.fillStyle = "#3ef2d0"; cx.globalAlpha = 0.25; cx.fillRect(cxm - w / 2, base - 8 * DPR, w, 3 * DPR); cx.globalAlpha = 1;
  // crystals under the rock
  for (let i = 0; i < 5; i++) {
    const x = cxm - w * 0.2 + i * w * 0.1, y = base + w * (0.12 + (i % 2) * 0.06);
    cx.fillStyle = i % 2 ? "#ff4fa3" : "#3ef2d0"; cx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 3 + i);
    cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + 8 * DPR, y + 24 * DPR); cx.lineTo(x - 8 * DPR, y + 24 * DPR); cx.fill();
  }
  cx.globalAlpha = 1;
  // hut
  const hx = cxm + w * 0.12, hw = w * 0.3, hh = w * 0.22, hy = base - hh;
  cx.fillStyle = "#1a2f5c"; cx.fillRect(hx, hy, hw, hh);
  cx.fillStyle = "#ff4fa3"; cx.beginPath(); cx.moveTo(hx - 14 * DPR, hy); cx.lineTo(hx + hw / 2, hy - hh * 0.55); cx.lineTo(hx + hw + 14 * DPR, hy); cx.fill();
  cx.fillStyle = "#ffc94a"; cx.globalAlpha = 0.85 + 0.15 * Math.sin(t * 9);
  cx.fillRect(hx + hw * 0.12, hy + hh * 0.3, hw * 0.3, hh * 0.35); cx.fillRect(hx + hw * 0.58, hy + hh * 0.3, hw * 0.3, hh * 0.35);
  cx.globalAlpha = 1;
  // neon sign
  cx.font = "900 " + Math.round(hw * 0.11) + "px Trebuchet MS, sans-serif"; cx.textAlign = "center";
  cx.shadowColor = "#3ef2d0"; cx.shadowBlur = 20 * DPR; cx.fillStyle = Math.sin(t * 7) > -0.95 ? "#3ef2d0" : "#1a6f63";
  cx.fillText("LOST & FOUND", hx + hw / 2, hy + hh * 0.18); cx.shadowBlur = 0;
  // lighthouse beam
  const bx = hx + hw / 2, by = hy - hh * 0.55, ang = Math.sin(t * 0.6) * 1.1 - Math.PI / 2;
  const beam = cx.createRadialGradient(bx, by, 0, bx, by, W * 0.6);
  beam.addColorStop(0, "rgba(255,240,180,0.35)"); beam.addColorStop(1, "rgba(255,240,180,0)");
  cx.fillStyle = beam; cx.beginPath(); cx.moveTo(bx, by); cx.arc(bx, by, W * 0.6, ang - 0.12, ang + 0.12); cx.fill();
  cx.fillStyle = "#fff6c8"; cx.beginPath(); cx.arc(bx, by, 7 * DPR, 0, 7); cx.fill();
  // lantern string
  const lx0 = cxm - w * 0.45, lx1 = hx;
  cx.strokeStyle = "#ffe08a"; cx.lineWidth = 1.5 * DPR; cx.beginPath();
  for (let i = 0; i <= 20; i++) { const x = lx0 + (lx1 - lx0) * i / 20; cx.lineTo(x, hy - 10 * DPR + Math.sin(i / 20 * Math.PI) * 30 * DPR); }
  cx.stroke();
  for (let i = 1; i < 7; i++) {
    const x = lx0 + (lx1 - lx0) * i / 7, y = hy - 10 * DPR + Math.sin(i / 7 * Math.PI) * 30 * DPR + 10 * DPR;
    const col = ["#ff4fa3", "#ffc94a", "#3ef2d0"][i % 3];
    cx.shadowColor = col; cx.shadowBlur = 18 * DPR; cx.fillStyle = col;
    cx.beginPath(); cx.ellipse(x + Math.sin(t * 2 + i) * 3 * DPR, y, 7 * DPR, 10 * DPR, 0, 0, 7); cx.fill();
  }
  cx.shadowBlur = 0;
  return { base, w, cxm, hx, hw, hy, hh };
}

function label(text, x, y, on) {
  cx.font = "700 " + Math.round(12 * DPR) + "px Trebuchet MS, sans-serif"; cx.textAlign = "center";
  const tw = cx.measureText(text).width + 14 * DPR;
  cx.fillStyle = on ? "rgba(62,242,208,0.9)" : "rgba(10,14,44,0.7)";
  cx.beginPath(); cx.roundRect(x - tw / 2, y - 12 * DPR, tw, 18 * DPR, 9 * DPR); cx.fill();
  cx.fillStyle = on ? "#00241d" : "#dfe2ff"; cx.fillText(text, x, y + 2 * DPR);
}

function brindle(t, g) {
  const s = g.w * 0.0028; // unit scale
  const x = g.cxm - g.w * 0.12, y = g.base - 6 * DPR + Math.sin(t * 2) * 2 * DPR;
  const col = MOOD_COLORS[S.mood] || "#ffb347";
  // aura
  const ag = cx.createRadialGradient(x, y - 70 * s, 10, x, y - 70 * s, 120 * s);
  ag.addColorStop(0, col + "88"); ag.addColorStop(1, col + "00");
  cx.fillStyle = ag; cx.beginPath(); cx.arc(x, y - 70 * s, 120 * s, 0, 7); cx.fill();
  cx.save(); cx.translate(x, y); cx.scale(s, s);
  // boots
  cx.fillStyle = "#2a1408"; cx.fillRect(-22, -10, 18, 10); cx.fillRect(4, -10, 18, 10);
  // coat
  cx.fillStyle = "#11756b"; cx.beginPath(); cx.moveTo(-34, -8); cx.lineTo(34, -8); cx.lineTo(26, -78); cx.lineTo(-26, -78); cx.closePath(); cx.fill();
  cx.fillStyle = "#0b4f48"; cx.fillRect(-3, -78, 6, 70);
  cx.fillStyle = "#ffc94a"; for (let i = 0; i < 4; i++) { cx.beginPath(); cx.arc(-9, -68 + i * 15, 2.6, 0, 7); cx.arc(9, -68 + i * 15, 2.6, 0, 7); cx.fill(); }
  // sash
  cx.fillStyle = "#ff4fa3"; cx.fillRect(-27, -44, 54, 7);
  // arm with receiver
  const armUp = S.live ? 1 : 0;
  cx.strokeStyle = "#11756b"; cx.lineWidth = 11; cx.lineCap = "round";
  cx.beginPath(); cx.moveTo(24, -70); cx.lineTo(40, -60 - armUp * 10); cx.lineTo(32, -84 - armUp * 10); cx.stroke();
  cx.fillStyle = "#1d1d2b"; cx.save(); cx.translate(30, -96 - armUp * 4); cx.rotate(0.25);
  cx.beginPath(); cx.roundRect(-4, -14, 8, 28, 4); cx.fill(); cx.restore();
  cx.strokeStyle = "#11756b"; cx.beginPath(); cx.moveTo(-24, -70); cx.lineTo(-34, -40); cx.stroke();
  // head
  cx.fillStyle = "#f2c094"; cx.beginPath(); cx.ellipse(0, -100, 21, 24, 0, 0, 7); cx.fill();
  // braid
  cx.fillStyle = "#c9c9d8"; for (let i = 0; i < 4; i++) { cx.beginPath(); cx.ellipse(-20, -92 + i * 9, 5, 6, 0, 0, 7); cx.fill(); }
  // eyes + goggle
  S.blink -= 1 / 60; const shut = S.blink < 0.12 && S.blink > 0;
  if (S.blink < 0) S.blink = rnd(2, 5);
  cx.fillStyle = "#1a0d1f";
  if (shut) { cx.fillRect(-11, -104, 8, 2); } else { cx.beginPath(); cx.arc(-7, -103, 3, 0, 7); cx.fill(); }
  cx.strokeStyle = "#ffc94a"; cx.lineWidth = 3; cx.beginPath(); cx.arc(8, -103, 7, 0, 7); cx.stroke();
  cx.fillStyle = "rgba(62,242,208,0.6)"; cx.beginPath(); cx.arc(8, -103, 5.5, 0, 7); cx.fill();
  // brows by mood
  cx.strokeStyle = "#7a7a90"; cx.lineWidth = 2.5;
  const tilt = { stormy: 4, sly: -3, delighted: -2, wistful: 3, warm: 0 }[S.mood] || 0;
  cx.beginPath(); cx.moveTo(-12, -110 + tilt * 0.5); cx.lineTo(-3, -111 - tilt * 0.5); cx.stroke();
  // mouth
  const open = S.talking > 0 ? 2 + Math.abs(Math.sin(t * 22)) * 6 : 1.4;
  cx.fillStyle = "#5a1020"; cx.beginPath(); cx.ellipse(0, -88, 6, open, 0, 0, 7); cx.fill();
  if (S.mood === "delighted" || S.mood === "warm") { cx.strokeStyle = "#5a1020"; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(0, -90, 8, 0.3, 2.8); cx.stroke(); }
  // hat
  cx.fillStyle = "#1b1030"; cx.beginPath(); cx.moveTo(-34, -118); cx.quadraticCurveTo(0, -150, 34, -118); cx.quadraticCurveTo(0, -128, -34, -118); cx.fill();
  cx.strokeStyle = "#ffc94a"; cx.lineWidth = 2.5; cx.beginPath(); cx.moveTo(-34, -118); cx.quadraticCurveTo(0, -128, 34, -118); cx.stroke();
  cx.fillStyle = "#ff4fa3"; cx.beginPath(); cx.moveTo(10, -136); cx.quadraticCurveTo(46, -170 + Math.sin(t * 3) * 4, 40, -140); cx.quadraticCurveTo(28, -140, 10, -136); cx.fill();
  cx.restore();
  label("CAPTAIN BRINDLE", x, y + 22 * DPR, S.talking > 0);
  return { x, y, s };
}

function owl(t, g) { // "Ears": the Twilio relay, listens to the caller
  const x = g.cxm - g.w * 0.36, y = g.base - 6 * DPR, s = g.w * 0.0018;
  const on = S.listening > 0;
  cx.save(); cx.translate(x, y + Math.sin(t * 3) * 1.5 * DPR); cx.scale(s, s);
  cx.fillStyle = "#6b4b2a"; cx.beginPath(); cx.ellipse(0, -30, 22, 30, 0, 0, 7); cx.fill();
  cx.fillStyle = "#e8d3a8"; cx.beginPath(); cx.ellipse(0, -24, 14, 20, 0, 0, 7); cx.fill();
  for (const ex of [-9, 9]) { cx.fillStyle = "#fff"; cx.beginPath(); cx.arc(ex, -44, 8, 0, 7); cx.fill(); cx.fillStyle = "#111"; cx.beginPath(); cx.arc(ex, -44, on ? 4.5 : 3, 0, 7); cx.fill(); }
  cx.fillStyle = "#ffc94a"; cx.beginPath(); cx.moveTo(-3, -38); cx.lineTo(3, -38); cx.lineTo(0, -32); cx.fill();
  cx.strokeStyle = on ? "#3ef2d0" : "#555a88"; cx.lineWidth = 4; cx.beginPath(); cx.arc(0, -46, 25, Math.PI * 1.1, Math.PI * 1.9); cx.stroke();
  cx.fillStyle = on ? "#3ef2d0" : "#555a88"; cx.fillRect(-29, -50, 8, 14); cx.fillRect(21, -50, 8, 14);
  if (on) { cx.strokeStyle = "rgba(62,242,208,0.7)"; cx.lineWidth = 2; for (let k = 1; k < 4; k++) { cx.beginPath(); cx.arc(-30, -43, 8 + k * 7 + (t * 30 % 7), 2.3, 4); cx.stroke(); } }
  cx.restore();
  label("EARS  live speech", x, y + 22 * DPR, on);
}

function parrot(t, g) { // "Ledger": caller memory
  const x = g.hx + g.hw * 0.8, y = g.hy - g.hh * 0.32, s = g.w * 0.0016;
  const on = S.memory > 0;
  cx.save(); cx.translate(x, y); cx.scale(s, s);
  const flap = on ? Math.sin(t * 30) * 0.8 : 0.1;
  cx.fillStyle = "#ff3b3b"; cx.beginPath(); cx.ellipse(0, -20, 12, 20, 0.2, 0, 7); cx.fill();
  cx.fillStyle = "#2b7bff"; cx.save(); cx.translate(-4, -22); cx.rotate(-0.4 - flap); cx.beginPath(); cx.ellipse(-8, 0, 14, 6, 0, 0, 7); cx.fill(); cx.restore();
  cx.fillStyle = "#ffd23f"; cx.beginPath(); cx.arc(4, -40, 9, 0, 7); cx.fill();
  cx.fillStyle = "#111"; cx.beginPath(); cx.arc(7, -42, 2, 0, 7); cx.fill();
  cx.fillStyle = "#333"; cx.beginPath(); cx.moveTo(12, -40); cx.quadraticCurveTo(20, -36, 12, -32); cx.fill();
  if (on) { cx.fillStyle = "#fdf6e3"; cx.fillRect(-26, -12, 22, 16); cx.strokeStyle = "#7b5cff"; cx.strokeRect(-26, -12, 22, 16); }
  cx.restore();
  label("LEDGER  memory", x, y + 18 * DPR, on);
}

function sprite(t, b) { // "Quill": the character brain
  const on = S.thinking > 0;
  const x = b.x + 70 * b.s + Math.cos(t * 1.7) * 14 * DPR, y = b.y - 150 * b.s + Math.sin(t * 2.3) * 10 * DPR;
  const r = (on ? 16 : 11) * DPR + Math.sin(t * 12) * (on ? 4 : 1) * DPR;
  const gq = cx.createRadialGradient(x, y, 0, x, y, r * 3);
  gq.addColorStop(0, "rgba(255,255,255,0.95)"); gq.addColorStop(0.3, on ? "rgba(255,79,163,0.8)" : "rgba(123,92,255,0.6)"); gq.addColorStop(1, "rgba(0,0,0,0)");
  cx.fillStyle = gq; cx.beginPath(); cx.arc(x, y, r * 3, 0, 7); cx.fill();
  label("QUILL  character brain", x, y - r * 2.4, on);
}

function particles(t) {
  cx.globalCompositeOperation = "lighter";
  for (const f of flies) {
    f.x += f.vx; f.y += f.vy; if (f.x < 0 || f.x > 1) f.vx *= -1; if (f.y < 0.25 || f.y > 0.85) f.vy *= -1;
    cx.fillStyle = "rgba(255,230,120," + (0.3 + 0.7 * Math.sin(t * 3 + f.p) ** 2) + ")";
    cx.beginPath(); cx.arc(f.x * W, f.y * H, 2.2 * DPR, 0, 7); cx.fill();
  }
  S.burst = S.burst.filter((p) => p.life > 0);
  for (const p of S.burst) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.15 * DPR; p.life -= 1;
    cx.fillStyle = p.c; cx.globalAlpha = Math.min(1, p.life / 40);
    cx.fillRect(p.x, p.y, 6 * DPR, 6 * DPR);
  }
  cx.globalAlpha = 1; cx.globalCompositeOperation = "source-over";
}

function burst() {
  const cols = ["#ffc94a", "#ff4fa3", "#3ef2d0", "#7b5cff", "#ffffff"];
  for (let i = 0; i < 160; i++) S.burst.push({ x: W / 2, y: H * 0.42, vx: rnd(-9, 9) * DPR, vy: rnd(-12, -2) * DPR, life: rnd(60, 120), c: cols[i % 5] });
}

function frame(ms) {
  const t = ms / 1000; S.t = t;
  for (const k of ["talking", "listening", "thinking", "memory"]) S[k] = Math.max(0, S[k] - 1 / 60);
  if (speaking || performance.now() < talkUntil) S.talking = 0.2;
  sky(t); sea(t);
  const g = island(t);
  owl(t, g); parrot(t, g);
  const b = brindle(t, g);
  sprite(t, b);
  particles(t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- HUD ----------
function bubble(kind, text) {
  const el = document.createElement("div");
  el.className = "bubble " + kind; el.textContent = text;
  const subs = $("subs"); subs.appendChild(el);
  while (subs.children.length > 4) subs.removeChild(subs.firstChild);
  return el;
}
function toast(big, small) {
  const el = $("toast"); el.innerHTML = ""; el.append(big);
  if (small) { const s = document.createElement("small"); s.textContent = small; el.append(s); }
  el.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 2600);
}
let knownRelics = new Set();
function applyBoard(ev, fromPhone) {
  if (ev.mood) { S.mood = ev.mood; $("mood").textContent = ev.mood; $("mood").style.background = MOOD_COLORS[ev.mood] || ""; }
  if (typeof ev.trust === "number") { S.trust = ev.trust; $("trustFill").style.width = ev.trust + "%"; $("trustNum").textContent = ev.trust; }
  $("visits").textContent = ev.visits ? "call number " + (ev.visits + 1) : "first call";
  if (ev.quest) {
    $("questTitle").textContent = ev.quest.title;
    $("questClue").textContent = ev.quest.clue || "";
    [...$("questDots").children].forEach((d, i) => d.classList.toggle("on", i < ev.quest.stage));
  } else if (ev.found && ev.found.length) {
    $("questTitle").textContent = "Found: " + ev.found[ev.found.length - 1];
    $("questClue").textContent = "Ring again to start a new hunt.";
    [...$("questDots").children].forEach((d) => d.classList.add("on"));
  }
  if (ev.relics) {
    const ul = $("relicList"); ul.innerHTML = "";
    if (!ev.relics.length) ul.innerHTML = '<li class="empty">Empty pockets</li>';
    for (const r of ev.relics) {
      const li = document.createElement("li");
      const gem = document.createElement("span"); gem.className = "gem";
      const tx = document.createElement("span"); tx.textContent = r.name;
      const sm = document.createElement("small"); sm.textContent = r.about || ""; tx.append(sm);
      li.append(gem, tx);
      if (!knownRelics.has(r.name)) { li.classList.add("new"); if (ev.event === "brindle") { burst(); toast("RELIC FOUND", r.name); } knownRelics.add(r.name); }
      ul.append(li);
    }
  }
  if (ev.event === "caller") S.listening = 1.2;
  if (ev.event === "brindle") { S.memory = 1.5; }
  if (fromPhone) {
    if (ev.event === "start") bubble("sys", "Phone call connected");
    if (ev.event === "caller") bubble("c", ev.caller);
    if (ev.event === "brindle" || ev.event === "start") { bubble("b", ev.brindle); S.talking = Math.min(6, ev.brindle.split(" ").length * 0.3); }
    if (ev.event === "interrupt") bubble("sys", "Caller cut in");
    if (ev.event === "end") bubble("sys", "Call ended");
  }
}

// ---------- browser voice line (same protocol as Twilio ConversationRelay) ----------
const browserId = localStorage.getItem("brindle-id") || crypto.randomUUID();
localStorage.setItem("brindle-id", browserId);
let ws = null, rec = null, speaking = false, curBubble = null, pending = "", spokenSoFar = "", curText = "";
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;

function pickVoice() {
  const vs = speechSynthesis.getVoices();
  return vs.find((v) => /en-GB/i.test(v.lang) && /female|Libby|Sonia|Hazel|Serena|Kate/i.test(v.name)) || vs.find((v) => /en-GB/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang));
}
let talkUntil = 0;
function say(text) {
  if (!text.trim()) return;
  // mouth keeps moving for roughly as long as the line takes to say, even with no speech voice installed
  talkUntil = Math.max(talkUntil, performance.now()) + text.split(/\s+/).length * 380;
  if (!("speechSynthesis" in window) || !speechSynthesis.getVoices().length) return;
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice(); if (v) u.voice = v;
  u.rate = 1.04; u.pitch = 0.92;
  u.onstart = () => { speaking = true; };
  u.onend = () => { spokenSoFar += text + " "; if (!speechSynthesis.pending) speaking = false; };
  speechSynthesis.speak(u);
}
function onToken(token, last) {
  S.thinking = 0;
  if (!curBubble) { curBubble = bubble("b", ""); curText = ""; spokenSoFar = ""; }
  curText += token; curBubble.textContent = curText.trim();
  pending += token;
  const m = pending.match(/^([\s\S]*[.!?…])\s/);
  if (m) { say(m[1]); pending = pending.slice(m[0].length); }
  if (last) { say(pending); pending = ""; curBubble = null; }
}
function bargeIn() {
  if (!speaking && !speechSynthesis.pending && performance.now() >= talkUntil) return;
  speechSynthesis.cancel(); speaking = false; pending = ""; talkUntil = 0;
  ws && ws.readyState === 1 && ws.send(JSON.stringify({ type: "interrupt", utteranceUntilInterrupt: spokenSoFar.trim(), durationUntilInterruptMs: 0 }));
  curBubble = null;
  bubble("sys", "You cut in. Brindle stops and listens");
}
function sendPrompt(text) {
  if (!ws || ws.readyState !== 1) return;
  bargeIn();
  bubble("c", text);
  S.listening = 1; S.thinking = 3;
  ws.send(JSON.stringify({ type: "prompt", voicePrompt: text, lang: "en-US", last: true }));
}
function startRec() {
  if (!Rec) { bubble("sys", "This browser has no speech input. Type below, or use Chrome or Edge."); return; }
  if (S.noMic) return;
  rec = new Rec(); rec.lang = "en-US"; rec.interimResults = true; rec.continuous = true;
  rec.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i], txt = r[0].transcript.trim();
      S.listening = 0.6;
      // ignore Brindle's own voice leaking into the mic
      if (!r.isFinal && txt.split(" ").length >= 2 && !curText.toLowerCase().includes(txt.toLowerCase())) bargeIn();
      if (r.isFinal && txt && !curText.toLowerCase().includes(txt.toLowerCase())) sendPrompt(txt);
    }
  };
  rec.onend = () => { if (S.live && !S.noMic) { try { rec.start(); } catch {} } };
  rec.onerror = (e) => {
    if ((e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") && !S.noMic) {
      S.noMic = true; bubble("sys", "No microphone here. Type to Brindle below.");
    }
  };
  try { rec.start(); } catch {}
}
function connect() {
  return new Promise((resolve) => {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    ws = new WebSocket(proto + "//" + location.host + "/relay?mode=browser");
    ws.onopen = () => { ws.send(JSON.stringify({ type: "setup", sessionId: crypto.randomUUID(), browserId })); resolve(); };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.type === "text") onToken(m.token, m.last);
      else if (m.type === "board") applyBoard(m, false);
      else if (m.type === "end") { setTimeout(hangUp, 2500); }
    };
    ws.onclose = () => { if (S.live) hangUp(); };
  });
}
async function ring() {
  S.live = true; $("callBtn").classList.add("live"); $("callLabel").textContent = "Hang up";
  bubble("sys", "Ringing Lantern Rock");
  await connect();
  startRec();
}
function hangUp() {
  S.live = false; $("callBtn").classList.remove("live"); $("callLabel").textContent = "Ring Brindle";
  try { rec && rec.stop(); } catch {}
  speechSynthesis.cancel(); speaking = false;
  if (ws) { try { ws.close(); } catch {} ws = null; }
  bubble("sys", "Call ended. She will remember you.");
}
$("callBtn").onclick = () => (S.live ? hangUp() : ring());
$("typeForm").onsubmit = async (e) => {
  e.preventDefault();
  const v = $("typeIn").value.trim(); if (!v) return;
  $("typeIn").value = "";
  if (!S.live) { await ring(); await new Promise((r) => setTimeout(r, 600)); }
  sendPrompt(v);
};

// ---------- phone line panel ----------
fetch("/api/status").then((r) => r.json()).then((st) => {
  const line = $("phoneLine");
  if (st.phone) { line.innerHTML = "Call by phone: <b></b>"; line.querySelector("b").textContent = st.phone; }
  else line.textContent = "Phone number: coming soon. The browser line uses the same brain.";
  if (st.outboundCalls) $("callMe").hidden = false;
}).catch(() => {});
$("callMe").onsubmit = async (e) => {
  e.preventDefault();
  const to = $("callTo").value.trim();
  const r = await fetch("/api/call", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to }) });
  const j = await r.json().catch(() => ({}));
  bubble("sys", r.ok ? "Brindle is calling you now" : (j.error || "Could not place the call"));
};
let es = null;
$("watchLive").onchange = (e) => {
  if (e.target.checked) { es = new EventSource("/api/live"); es.onmessage = (m) => applyBoard(JSON.parse(m.data), true); bubble("sys", "Watching live phone calls"); }
  else if (es) { es.close(); es = null; }
};
if (new URLSearchParams(location.search).has("live")) { $("watchLive").checked = true; $("watchLive").onchange({ target: $("watchLive") }); }
