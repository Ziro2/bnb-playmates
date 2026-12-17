import { DAY, HOUR, MIN, clamp, now, warn } from "../core/00-core.js";
import { dndOn } from "./18-scene-achievements.js";
import { S, ST, save } from "../core/01-settings.js";
import { charOf, nameOf } from "../game/02-game-helpers.js";
import { local, send } from "../interaction/03-talking.js";
import { helloSoon, peers, rateOk } from "../physical/09-room.js";
import { esc } from "../ui/14-page.js";
import { drawPhone } from "../communication/23-phone.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  PET (0.14): a Tamagotchi on the phone. It lives in real time, even while the game is closed:
//    egg → baby → child → teen → adult. Feed it, play, clean up after it, put the lights out, give it medicine.
//    How well you look after it decides what it looks like when it grows up (sweet, plain or scruffy).
//    It can't die: neglect makes it sad, sulky and sick, and medicine and care bring it back.
//    Other Playmates players in your room show up under "Pets nearby" so pets can say hi.
//  Saved in ST.pet (synced with your account; tiny). Nothing here touches your body or anyone else's.
//  To add a mood or a stage: sprites are small text grids (see GRID) and face pixels (see face()).
// ════════════════════════════════════════════════════════════════════════════════════════════════
const KINDS = [["Rose", "#f2b5c4", "#c8566f", "#ffe3ea"], ["Mint", "#a8e0c0", "#4f9c7c", "#e4fff0"], ["Sky", "#a9d3f2", "#4f7fb0", "#e6f3ff"], ["Butter", "#f5e08a", "#c9a23c", "#fff8d6"], ["Lilac", "#cbb3ec", "#7d62b0", "#f0e6ff"], ["Peach", "#f6c3a0", "#c9764a", "#ffe9d9"]];
const STAGES = ["egg", "baby", "child", "teen", "adult"];
const STAGE_AT = { child: 6 * HOUR, teen: DAY, adult: 3 * DAY };   // age since hatching
const HATCH_MS = 3 * MIN;
const INK = { k: "#2a1018", w: "#ffffff", g: "#8fd18f", t: "#7fc6f2", p: "#8a5a2b", h: "#e0527c" };
const ui = { kind: 0, say: "", sayAt: 0, fx: "", fxUntil: 0, confirm: 0, hiAt: {} };
let sigLast = "", lastSaveAt = 0;

// ── the pet itself ──
const fresh = (name, kind) => ({ v: 1, name, kind, adopted: now(), hatchAt: now() + HATCH_MS, born: 0, stage: "egg", food: 70, joy: 70, energy: 80, clean: 90, health: 90, mess: 0, digestAt: 0, sleeping: false, sick: false, badMin: 0, care: 70, forms: {}, lastTick: now(), snacks: [], alerted: {}, petAt: 0, game: null });
const P = () => ST.pet || null;
function cleanSaved(o) {
  if (!o || typeof o !== "object" || !STAGES.includes(o.stage)) return null;
  const f = fresh(String(o.name || "Pet").slice(0, 14), clamp(Number(o.kind) | 0, 0, KINDS.length - 1)), n = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  return Object.assign(f, { adopted: n(o.adopted, f.adopted), hatchAt: n(o.hatchAt, f.hatchAt), born: n(o.born, 0), stage: o.stage, food: clamp(n(o.food, 70), 0, 100), joy: clamp(n(o.joy, 70), 0, 100), energy: clamp(n(o.energy, 80), 0, 100), clean: clamp(n(o.clean, 90), 0, 100),
    health: clamp(n(o.health, 90), 0, 100), mess: clamp(n(o.mess, 0) | 0, 0, 3), digestAt: n(o.digestAt, 0), sleeping: !!o.sleeping, sick: !!o.sick, badMin: Math.max(0, n(o.badMin, 0)), care: clamp(n(o.care, 70), 0, 100),
    forms: o.forms && typeof o.forms === "object" ? Object.fromEntries(Object.entries(o.forms).filter(([k, v]) => STAGES.includes(k) && ["sweet", "plain", "scruff"].includes(v))) : {}, lastTick: n(o.lastTick, now()),
    snacks: Array.isArray(o.snacks) ? o.snacks.map(Number).filter(Number.isFinite).slice(-8) : [], alerted: o.alerted && typeof o.alerted === "object" ? o.alerted : {}, petAt: n(o.petAt, 0), game: null });
}
const formOf = (care) => (care >= 70 ? "sweet" : care >= 40 ? "plain" : "scruff");
const looks = (p) => p.forms[p.stage] || formOf(p.care);
const ageMs = (p) => (p.stage === "egg" ? 0 : Math.max(0, now() - p.born));
const stageFor = (age) => (age >= STAGE_AT.adult ? "adult" : age >= STAGE_AT.teen ? "teen" : age >= STAGE_AT.child ? "child" : "baby");
const needs = (p) => { const n = []; if (p.food < 25) n.push(["food", "is hungry"]); if (p.joy < 25) n.push(["joy", "is lonely"]); if (p.clean < 25 || p.mess > 0) n.push(["mess", "needs cleaning up"]); if (p.sick) n.push(["sick", "is sick"]); if (p.energy < 15 && !p.sleeping) n.push(["energy", "is tired"]); return n; };

// time moves on: called every few seconds from the phone's clock, and once when the game starts (it catches up on the time you were away, at most 10 hours at a go)
function step(p, dt) {
  dt = clamp(dt, 0, 600);
  const sl = p.sleeping;
  p.food -= (sl ? 0.04 : 0.10) * dt; p.joy -= ((sl ? 0.02 : 0.08) + (p.sick ? 0.05 : 0)) * dt; p.energy += (sl ? 0.35 : -0.07) * dt; p.clean -= (0.02 + 0.05 * p.mess) * dt;
  if (p.digestAt && now() >= p.digestAt && p.mess < 3) { p.mess++; p.digestAt = 0; }
  for (const k of ["food", "joy", "energy", "clean"]) p[k] = clamp(p[k], 3, 100);   // never zero: it can't die
  const low = ["food", "joy", "energy", "clean"].filter((k) => p[k] < 12).length;
  if (low || p.sick) p.health -= (0.10 * low + (p.sick ? 0.08 : 0)) * dt; else if (Math.min(p.food, p.joy, p.clean) > 40) p.health += 0.10 * dt;
  p.health = clamp(p.health, 15, 100);
  if (!p.sick) { if (p.mess >= 2 || p.food < 6) p.badMin += dt; else p.badMin = Math.max(0, p.badMin - dt); if (p.badMin >= 30) { p.sick = true; p.badMin = 0; } }
  if (!sl && p.energy < 10) p.sleeping = true; else if (sl && p.energy >= 95) p.sleeping = false;
  const avg = (p.food + p.joy + p.energy + p.clean + p.health) / 5; p.care += (avg - p.care) * Math.min(1, 0.003 * dt);
}
function petSync() {
  const p = P(); if (!p) return;
  const t = now(), dt = (t - (p.lastTick || t)) / MIN; p.lastTick = t;
  let changed = false;
  if (p.stage === "egg") { if (t >= p.hatchAt) { p.stage = "baby"; p.born = p.hatchAt; p.forms.baby = formOf(p.care); changed = true; say(p.name + " hatched!"); note(p.name + " hatched! Open the phone to meet your pet."); } }
  else {
    step(p, dt);
    const want = stageFor(ageMs(p));
    if (STAGES.indexOf(want) > STAGES.indexOf(p.stage)) { p.stage = want; p.forms[want] = formOf(p.care); changed = true; say(p.name + " grew into " + a(want) + "!"); note(p.name + " grew into " + a(want) + ".", true); }
  }
  if (S.petAlerts !== false) for (const [k, text] of p.stage === "egg" ? [] : needs(p)) if (t - (p.alerted[k] || 0) > 2 * HOUR) { p.alerted[k] = t; note(p.name + " " + text + ". Phone → Pet."); }
  if (changed) helloSoon(true);   // other players see the new stage promptly
  if (changed || t - lastSaveAt > 5 * MIN) { lastSaveAt = t; save(); }
}
const a = (x) => (x === "adult" ? "an adult" : "a " + x);
const note = (t, quiet) => { if (dndOn()) return; if (!quiet || S.petAlerts !== false) local("🐣 " + t); };
const say = (t) => { ui.say = t; ui.sayAt = now(); };
const fx = (k, ms) => { ui.fx = k; ui.fxUntil = now() + (ms || 1200); setTimeout(() => { try { if (now() >= ui.fxUntil - 50) { ui.fx = ""; drawPhone(); } } catch (e) { /* closing */ } }, (ms || 1200) + 60); };

// ── what you do ──
function adopt(name) {
  if (P()) return;
  name = String(name || "").replace(/[<>&"]/g, "").trim().slice(0, 14) || "Mochi";
  ST.pet = fresh(name, ui.kind); ui.say = ""; save();
}
function act(kind, d) {
  const p = P(); if (!p || p.stage === "egg") return;
  const asleep = p.sleeping && ["feed", "snack", "play", "pet"].includes(kind);   // cleaning, medicine and the lights work on a sleeping pet
  if (asleep) { say(p.name + " is sleeping. Put the lights on first."); return; }
  switch (kind) {
    case "feed": if (p.food >= 95) { say(p.name + " isn't hungry."); return; } p.food = clamp(p.food + 35, 0, 100); p.joy = clamp(p.joy + 3, 0, 100); if (!p.digestAt) p.digestAt = now() + (20 + Math.random() * 30) * MIN; say("Yum!"); fx("eat"); break;
    case "snack": { const t = now(); p.snacks = (p.snacks || []).filter((x) => t - x < HOUR); p.snacks.push(t); p.food = clamp(p.food + 10, 0, 100); p.joy = clamp(p.joy + 18, 0, 100); if (p.snacks.length > 4) { p.health = clamp(p.health - 4, 15, 100); say("Too many snacks makes " + p.name + " feel poorly."); } else say("A treat!"); if (!p.digestAt) p.digestAt = t + (20 + Math.random() * 30) * MIN; fx("eat"); break; }
    case "clean": if (!p.mess && p.clean > 80) { say("All clean already."); return; } p.mess = 0; p.clean = 100; say("Squeaky clean."); fx("happy"); break;
    case "med": if (!p.sick) { say(p.name + " isn't sick."); return; } p.sick = false; p.badMin = 0; p.health = clamp(p.health + 15, 15, 100); say("Feeling better."); fx("happy"); break;
    case "lights": p.sleeping = !p.sleeping; say(p.sleeping ? "Lights out. Sweet dreams." : "Good morning!"); break;
    case "pet": { const t = now(); if (t - (p.petAt || 0) < 20000) { say(p.name + " has had enough cuddles for a moment."); return; } p.petAt = t; p.joy = clamp(p.joy + 4, 0, 100); say(p.name + " purrs."); fx("happy"); break; }
    case "play": if (p.sick || p.energy < 15) { say(p.name + " is too " + (p.sick ? "poorly" : "tired") + " to play."); return; } p.game = { type: "look", r: 0, w: 0, show: null }; say("Which way will " + p.name + " look?"); break;
    case "pattern": if (p.sick || p.energy < 15) { say(p.name + " is too " + (p.sick ? "poorly" : "tired") + " to play."); return; } p.game = { type: "pattern", seq: Array.from({ length: 3 }, () => Math.floor(Math.random() * 4)), step: 0, watch: true }; say("Watch the colors, then repeat them!"); break;
    case "pattern-start": if (p.game && p.game.type === "pattern") { p.game.watch = false; say("Your turn—repeat the colors."); } break;
    case "guess": {
      const g = p.game; if (!g) return;
      if (g.type === "pattern") { if (Number(d.n) !== g.seq[g.step]) { p.game = null; p.joy = clamp(p.joy + 5, 0, 100); p.energy = clamp(p.energy - 5, 3, 100); say("Almost! " + p.name + " is ready for another round."); } else if (++g.step >= g.seq.length) { p.game = null; p.joy = clamp(p.joy + 22, 0, 100); p.energy = clamp(p.energy - 8, 3, 100); say("Perfect! " + p.name + " loved that pattern game."); fx("happy"); } else say("That's it! " + (g.seq.length - g.step) + " more to go."); break; }
      const ans = Math.random() < 0.5 ? "l" : "r", ok = ans === d.dir; g.r++; if (ok) g.w++; g.show = { ans, ok }; fx("look-" + ans, 900);
      if (g.r >= 5) { const w = g.w; p.joy = clamp(p.joy + 5 + w * 7, 0, 100); p.energy = clamp(p.energy - 10, 3, 100); p.food = clamp(p.food - 5, 3, 100); p.game = null; say(w >= 3 ? "You won " + w + " of 5! " + p.name + " had a great time." : "You got " + w + " of 5. Good game!"); }
      else say(ok ? "Right!" : "Wrong way!");
      break;
    }
    case "release": if (!ui.confirm || now() - ui.confirm > 8000) { ui.confirm = now(); say("Tap again within 8 seconds to say goodbye to " + p.name + " for good."); save(); return; } ST.pet = null; ui.confirm = 0; ui.say = ""; break;
  }
  save();
}
function petClick(d) {
  switch (d.pet) {
    case "kind": ui.kind = clamp(Number(d.n) | 0, 0, KINDS.length - 1); break;
    case "adopt": { const i = document.getElementById("pm-pet-name"); adopt(i ? i.value : ""); break; }
    case "hi": sayHi(Number(d.mn) || 0); break;
    default: act(d.pet, d);
  }
}

// ── pets meet: the room's other Playmates players ──
const petSummary = () => { const p = P(); return p && p.stage !== "egg" ? { n: p.name, k: p.kind, s: p.stage, f: looks(p) } : null; };
function cleanPet(o) {
  if (!o || typeof o !== "object" || !STAGES.includes(o.s) || o.s === "egg") return null;
  return { n: String(o.n || "").replace(/[<>&"]/g, "").slice(0, 14), k: clamp(Number(o.k) | 0, 0, KINDS.length - 1), s: o.s, f: ["sweet", "plain", "scruff"].includes(o.f) ? o.f : "plain" };
}
function sayHi(mn) {
  const p = P(); if (!p || !mn) return;
  if (p.sleeping) { say(p.name + " is sleeping. Put the lights on first."); return; }
  const t = now(); if (t - (ui.hiAt[mn] || 0) < 60000) { say("Give " + nameOf(mn) + "'s pet a minute."); return; }
  ui.hiAt[mn] = t; send("petHi", { n: p.name }, mn); p.joy = clamp(p.joy + 3, 0, 100); say(p.name + " waves at " + nameOf(mn) + "'s pet."); fx("happy"); save();
}
function petMsg(m, from) {
  const p = P(); if (!p || p.stage === "egg" || S.petSocial === false || (S.blacklist || []).includes(from) || !rateOk(from, "petHi", 60000)) return;
  if (p.sleeping) { return; }
  p.joy = clamp(p.joy + 6, 0, 100); fx("happy", 1800); say(String(m.n || "A pet").replace(/[<>&"]/g, "").slice(0, 14) + " says hi to " + p.name + "!"); note(nameOf(from) + "'s pet says hi to " + p.name + ".", true); save(); try { drawPhone(); } catch (e) { /* closed */ }
}

// ── drawing ──
const GRID = {
  egg: ["....bbbbbb....", "...bbbbbbbb...", "..bbbabbbbbb..", "..bbaabbbbbb..", ".bbbbbbbbbbbb.", ".bbbbbbbbbabb.", ".bbbbbbbbbbbb.", "..bbbbbbbbbb..", "...ssbbbbss...", "....ssssss...."],
  baby: ["....bbbbbb....", "..bbbbbbbbbb..", ".bbbbbbbbbbbb.", ".bbbbbbbbbbbb.", "bbbbbbbbbbbbbb", "bbbbbbbbbbbbbb", ".bbbbbbbbbbbb.", ".sbbbbbbbbbbs.", "..ssssssssss.."],
};
GRID.child = ["..bb......bb..", "..bbbbbbbbbb..", ...GRID.baby.slice(1)];
GRID.teen = [...GRID.child, "..ss......ss.."];
GRID.adult = [...GRID.child.slice(0, 6), "bbbbbbbbbbbbbb", "bbbbbbbbbbbbbb", ...GRID.child.slice(6), "..ss......ss.."];
const EYE_Y = { baby: 3, child: 4, teen: 4, adult: 4 };
function face(stage, mood) {
  const y = EYE_Y[stage], P2 = (c, ...xy) => xy.map(([x, yy]) => [x, yy, c]), pts = [];
  const eyes = () => pts.push(...P2("k", [3, y], [3, y + 1], [10, y], [10, y + 1]));
  const cheeks = () => pts.push(...P2("a", [2, y + 2], [11, y + 2]));
  switch (mood) {
    case "happy": pts.push(...P2("k", [2, y + 1], [3, y], [4, y + 1], [9, y + 1], [10, y], [11, y + 1], [5, y + 2], [6, y + 3], [7, y + 3], [8, y + 2])); cheeks(); break;
    case "sad": eyes(); pts.push(...P2("k", [5, y + 3], [6, y + 2], [7, y + 2], [8, y + 3]), ...P2("t", [3, y + 2], [3, y + 3])); break;
    case "sleep": pts.push(...P2("k", [2, y + 1], [3, y + 1], [4, y + 1], [9, y + 1], [10, y + 1], [11, y + 1], [6, y + 3], [7, y + 3])); cheeks(); break;
    case "sick": pts.push(...P2("k", [3, y], [4, y + 1], [4, y], [3, y + 1], [10, y], [9, y + 1], [9, y], [10, y + 1], [5, y + 3], [6, y + 2], [7, y + 3], [8, y + 2]), ...P2("g", [2, y + 2], [11, y + 2])); break;
    case "eat": eyes(); pts.push(...P2("k", [6, y + 2], [7, y + 2], [6, y + 3], [7, y + 3])); cheeks(); break;
    default: eyes(); pts.push(...P2("k", [6, y + 2], [7, y + 2])); cheeks();
  }
  return pts;
}
function accessory(p, rows) {
  const f = looks(p), at = (x, y, c) => { if (rows[y] && x >= 0 && x < 14) rows[y] = rows[y].slice(0, x) + c + rows[y].slice(x + 1); };
  if (p.stage === "baby" || p.stage === "egg") return;
  if (f === "sweet") { at(6, 0, "a"); at(7, 0, "a"); at(5, 1, "a"); at(8, 1, "a"); }
  if (f === "scruff") { at(5, 0, "s"); at(7, 0, "s"); at(9, 0, "s"); }
  if (p.stage === "adult" && f === "sweet") { at(2, 2, "a"); at(11, 2, "a"); }
}
function moodOf(p) {
  if (p.sick) return "sick"; if (p.sleeping) return "sleep";
  if (ui.fx === "eat" && now() < ui.fxUntil) return "eat"; if (ui.fx === "happy" && now() < ui.fxUntil) return "happy";
  if (needs(p).length) return "sad"; return p.joy > 70 ? "happy" : "normal";
}
function spriteSvg(p) {
  const kd = KINDS[p.kind] || KINDS[0], col = { b: kd[1], s: kd[2], a: kd[3], ...INK };
  const rows = (GRID[p.stage] || GRID.baby).slice(), cells = [];
  accessory(p, rows);
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] !== ".") cells.push([x, y, r[x]]); });
  let faceOn = p.stage !== "egg" ? face(p.stage, moodOf(p)) : [];
  if (p.stage === "egg" && p.hatchAt - now() < 60000) faceOn = [[5, 2, "k"], [6, 3, "k"], [5, 4, "k"], [6, 5, "k"], [7, 6, "k"]];
  const px = new Map(cells.map(([x, y, c]) => [x + "," + y, c])); for (const [x, y, c] of faceOn) px.set(x + "," + y, c);
  const OX = 7, H = rows.length, rect = (x, y, c) => `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${col[c] || kd[1]}"/>`;
  let g = ""; for (const [k, c] of px) { const [x, y] = k.split(",").map(Number); g += rect(x + OX, y + (14 - H), c); }
  let mess = ""; const MS = ["p..p.", ".ppp.", "pppp.", "ppppp"];
  for (let m = 0; m < (p.mess || 0); m++) { const bx = m === 0 ? 0 : m === 1 ? 22 : 23.5, by = m === 2 ? 5 : 9; MS.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === "p") mess += `<rect class="pt-mess" x="${bx + x}" y="${by + y}" width="1.02" height="1.02" fill="${INK.p}"/>`; }); }
  const dx = ui.fx === "look-l" && now() < ui.fxUntil ? -2 : ui.fx === "look-r" && now() < ui.fxUntil ? 2 : 0;
  return `<svg class="pt-svg" viewBox="0 0 28 15" shape-rendering="crispEdges" role="img" aria-label="${esc(p.name)} the ${p.stage}, ${moodOf(p)}"><g class="pt-spr${p.sleeping ? " zz" : ""}" style="transform:translateX(${dx}px)">${g}</g>${mess}</svg>`;
}
const pips = (v, label) => { const n = Math.ceil(clamp(v, 0, 100) / 20); return `<div class="pt-m" role="img" aria-label="${label} ${Math.round(v)} percent"><span>${label}</span><i class="${v < 25 ? "lo" : ""}">${[0, 1, 2, 3, 4].map((i) => `<u class="${i < n ? "on" : ""}"></u>`).join("")}</i></div>`; };
function ensureStyle() {
  if (!document.getElementById("pm-pet-style")) { const s = document.createElement("style"); s.id = "pm-pet-style"; s.textContent = CSS; document.head.appendChild(s); }
  if (S.pageFonts !== false && !document.getElementById("pm-pixfont")) { const l = document.createElement("link"); l.id = "pm-pixfont"; l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap"; document.head.appendChild(l); }
}
const CSS = `#pm-phone .pt{display:flex;flex-direction:column;gap:10px}
#pm-phone .pt-shell{padding:16px 16px 14px;border-radius:30px 30px 38px 38px;background:linear-gradient(160deg,#f6d3dc,#d98fa6 55%,#a24c66);box-shadow:inset 0 2px 0 #ffffff80,inset 0 -6px 12px #5a1a2e66,0 8px 18px #0009}
#pm-phone .pt-lcd{position:relative;border-radius:16px;background:#150910;border:3px solid #6b2a40;box-shadow:inset 0 0 18px #000c;overflow:hidden;aspect-ratio:28/17;display:grid;place-items:center}
#pm-phone .pt-lcd:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(0deg,#0000 0 2px,#00000030 2px 3px);pointer-events:none}
#pm-phone .pt-svg{width:100%;display:block}
#pm-phone .pt-spr{transition:transform .25s steps(3);animation:pt-bob 1s steps(2,end) infinite}
#pm-phone .pt-spr.zz{animation:none}
@keyframes pt-bob{0%,100%{translate:0 0}50%{translate:0 -.5px}}
#pm-phone .pt-z{position:absolute;right:16%;top:12%;font:700 15px 'Silkscreen',ui-monospace,monospace;color:#cfc3ff;letter-spacing:2px}
#pm-phone .pt-say{min-height:2.7em;font:400 12px/1.35 'Silkscreen',ui-monospace,monospace;color:#f7e9ec;text-align:center;padding:2px 6px}
#pm-phone .pt-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font:700 12px 'Silkscreen',ui-monospace,monospace;color:#fff;padding:0 4px 6px}
#pm-phone .pt-top small{font:400 11px 'Silkscreen',ui-monospace,monospace;color:#ffe3ea}
#pm-phone .pt-needs{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px}
#pm-phone .pt-m{display:flex;align-items:center;justify-content:space-between;gap:6px;font:400 11px 'Silkscreen',ui-monospace,monospace;color:var(--muted)}
#pm-phone .pt-m i{display:flex;gap:2px;font-style:normal}
#pm-phone .pt-m u{width:9px;height:11px;background:#3a2330;border-radius:2px}
#pm-phone .pt-m u.on{background:var(--pink)}#pm-phone .pt-m i.lo u.on{background:#ff8a8a}
#pm-phone .pt-btns{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
#pm-phone .pt-btns button,#pm-phone .pt-go{margin:0!important;border-radius:12px!important;padding:8px 4px!important;font:400 12px 'Silkscreen',ui-monospace,monospace!important;text-align:center}
#pm-phone .pt-btns button.pt-on{border-color:var(--pink)!important;color:#fff!important}
#pm-phone .pt-sw{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
#pm-phone .pt-sw button{width:34px;height:34px;border-radius:50%!important;padding:0!important;margin:0!important;border:3px solid #ffffff30!important}
#pm-phone .pt-sw button.sel{border-color:#fff!important}
#pm-phone .pt-inp{all:unset;box-sizing:border-box;width:100%;padding:9px 12px;border-radius:12px;background:#2e1520;border:1px solid var(--line);color:#fff;font:600 14px 'Hanken Grotesk',system-ui,sans-serif;text-align:center}
#pm-phone .pt-inp:focus{border-color:var(--pink)}
#pm-phone .pt-near{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px;color:var(--ink);padding:3px 0}
@media (prefers-reduced-motion:reduce){#pm-phone .pt-spr{animation:none;transition:none}}`;
function petBody() {
  ensureStyle();
  const p = P();
  if (!p) return `<div class="pt"><div class="pt-top"><span>Adopt an egg</span></div><div class="pt-shell"><div class="pt-lcd">${spriteSvg(Object.assign(fresh("", ui.kind), { stage: "egg", hatchAt: now() + HOUR }))}</div></div>
    <div class="pt-sw">${KINDS.map((k, i) => `<button data-pet="kind" data-n="${i}" class="${i === ui.kind ? "sel" : ""}" style="background:${k[1]}" aria-label="${k[0]} egg" aria-pressed="${i === ui.kind}"></button>`).join("")}</div>
    <input id="pm-pet-name" class="pt-inp" maxlength="14" placeholder="Name your pet" autocomplete="off" aria-label="Pet name"><button class="pt-go" data-pet="adopt">Adopt</button>
    <small>It hatches a few minutes after you adopt it, and keeps living while the game is closed. It can't die: if you forget it, it gets sad and sick, and care brings it back.</small></div>`;
  const g = p.game, egg = p.stage === "egg", age = ageMs(p), d = Math.floor(age / DAY) + 1;
  const near = [...peers.entries()].filter(([mn, q]) => q && q.pet && charOf(mn));
  const say2 = ui.say && now() - ui.sayAt < 600000 ? ui.say : egg ? "A wobbling egg. It will hatch soon." : p.sleeping ? "Zzz…" : needs(p).length ? p.name + " " + needs(p)[0][1] + "." : "All is well.";
  const btn = (k, label, extra) => `<button data-pet="${k}" ${extra || ""}>${label}</button>`;
  const controls = egg ? "" : g
    ? g.type === "pattern" ? g.watch ? `<div class="pt-say">${g.seq.map((i) => ["Rose", "Gold", "Mint", "Sky"][i]).join(" · ")}</div>${btn("pattern-start", "Start repeating")}` : `<div class="pt-btns" style="grid-template-columns:1fr 1fr">${["#e96787", "#e8c86a", "#78c99f", "#83b9e8"].map((c, i) => btn("guess", `<span aria-hidden="true">●</span> ${["Rose", "Gold", "Mint", "Sky"][i]}`, `data-n="${i}" style="border-color:${c};color:${c}"`)).join("")}</div><small style="text-align:center">Repeat ${g.step + 1} of ${g.seq.length}.</small>`
      : `<div class="pt-btns" style="grid-template-columns:1fr 1fr">${btn("guess", "◀ Left", 'data-dir="l"')}${btn("guess", "Right ▶", 'data-dir="r"')}</div><small style="text-align:center">Round ${g.r + 1} of 5, ${g.w} right so far.${g.show ? " Last: " + (g.show.ok ? "right" : "wrong") + "." : ""}</small>`
    : `<div class="pt-btns">${btn("feed", "Meal")}${btn("snack", "Treat")}${btn("play", "Look game")}${btn("pattern", "Pattern game")}${btn("clean", "Clean")}${btn("lights", p.sleeping ? "Lights on" : "Lights off", p.sleeping ? 'class="pt-on"' : "")}${p.sick ? btn("med", "Medicine", 'class="pt-on"') : btn("pet", "Cuddle")}</div>`;
  return `<div class="pt"><div class="pt-top"><span>${esc(p.name)}</span><small>${egg ? "Egg" : esc(p.stage[0].toUpperCase() + p.stage.slice(1)) + ", day " + d + ", " + looks(p)}</small></div>
    <div class="pt-shell"><div class="pt-lcd">${spriteSvg(p)}${p.sleeping ? '<span class="pt-z">z z</span>' : ""}</div></div>
    <div class="pt-say" aria-live="polite">${esc(say2)}</div>
    ${egg ? "" : `<div class="pt-needs">${pips(p.food, "Food")}${pips(p.joy, "Joy")}${pips(p.energy, "Energy")}${pips(p.clean, "Clean")}</div>`}
    ${controls}
    ${near.length && !egg ? `<div class="rc-s"><h4>Pets nearby</h4>${near.map(([mn, q]) => `<div class="pt-near"><span>${esc(q.pet.n || "A pet")} <small style="display:inline">${esc(nameOf(mn))}'s ${esc(q.pet.s)}</small></span><button data-pet="hi" data-mn="${mn}">Say hi</button></div>`).join("")}</div>` : ""}
    <div class="rc-s"><button class="red" data-pet="release">${ui.confirm && now() - ui.confirm < 8000 ? "Really say goodbye?" : "Say goodbye"}</button></div></div>`;
}
const petBadge = () => { const p = P(); return p && p.stage !== "egg" && S.petBadge !== false && needs(p).length ? 1 : 0; };
const petSig = () => { const p = P(); return p ? [p.stage, p.sleeping, p.sick, p.mess, Math.ceil(p.food / 20), Math.ceil(p.joy / 20), Math.ceil(p.energy / 20), Math.ceil(p.clean / 20), p.game ? p.game.r : -1, JSON.stringify([...peers].map(([mn, q]) => [mn, q.pet])), ui.say].join("|") : "none"; };
// the phone's clock calls this: live the time, and tell the phone if the Pet screen should redraw
function petTick() { try { petSync(); } catch (e) { warn("pet:", e); } const s = petSig(); const ch = s !== sigLast; sigLast = s; return ch; }
const petTitle = () => (P() ? P().name : "Pet");

export { petBody, petBadge, petTitle, petClick, petTick, petSummary, cleanPet, petMsg, cleanSaved as petCleanSaved };

