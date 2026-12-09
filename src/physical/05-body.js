import { W, clamp, now, rnd } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
import { P, chastity, hasPenis, inv, me, plugged } from "../game/02-game-helpers.js";
import { oops, say } from "../interaction/03-talking.js";
import { LINES, line } from "../interaction/04-lines.js";
import { toysLactate } from "./06-toys.js";
import { bridgeNudge } from "../game/11-bridge.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  BODY: belly fullness, stretching, milk, pregnancy → numbers for the BnB Companion's drawing
// ════════════════════════════════════════════════════════════════════════════════════════════════
const HOLES = ["vulva", "butt", "stomach"];
const STRETCH_RATE = { slow: 0.05, normal: 0.15, fast: 0.4 }, RECOVER = { none: 0, slow: 0.01, normal: 0.04 };
const airTotal = () => Object.values(ST.belly.air).reduce((a, b) => a + (Number(b) || 0), 0);
const liquidTotal = () => HOLES.reduce((a, h) => a + (ST.belly[h].ml || 0), 0);
const bellyCap = () => Math.max(100, Number(S.bellyCap) || 2000) + (S.stretchOn ? ST.stretch : 0);
const bellyFrac = () => (liquidTotal() + airTotal()) / bellyCap();
function fillStage() { const f = bellyFrac(); return f >= 1 ? 4 : f >= 0.7 ? 3 : f >= 0.4 ? 2 : f >= 0.15 ? 1 : 0; }
function pregProgress() { const p = ST.preg; return p ? clamp((now() - p.at) / Math.max(1, p.due - p.at), 0, 1) : 0; }
function pregStage() { if (!ST.preg) return 0; const p = pregProgress(); return p >= 0.85 ? 4 : p >= 0.6 ? 3 : p >= 0.35 ? 2 : p >= 0.15 ? 1 : 0; }
function ourBellyStage() {
  if (!S.on || !S.growBelly) return 0;
  const f = fillStage(), g = pregStage();
  let s = Math.max(f, g); if (f >= 2 && g >= 2) s++;
  if (S.stretchShow && S.stretchOn && ST.stretch >= Number(S.bellyCap) * 1) s = Math.max(s, 1);   // a well-stretched belly keeps a soft curve
  return clamp(s, 0, 4);
}
const milkCap = () => Math.max(50, Number(S.milkCap) || 800) * (1 + 0.25 * ST.breast.stretchCups);
const lactating = () => S.lactation === "always" || ST.breast.lactUntil > now() || (S.lactation === "pregnancy" && ST.preg && pregProgress() >= 0.4) || toysLactate();
function ourCups() {
  if (!S.on || !S.growChest) return 0;
  const milk = Math.round(clamp(ST.breast.milk / milkCap(), 0, 1.25) * Number(S.maxMilkCups));
  const preg = ST.preg ? Math.round(pregProgress() * 2) : 0;
  return clamp(milk + Math.floor(ST.breast.stretchCups) + preg, 0, 8);
}

function addToHole(h, ml, by, kind) {
  if (!(ml > 0)) return;
  const x = ST.belly[h]; x.ml += ml;
  x.by[by] = (x.by[by] || 0) + ml;
  x.kind[kind || "cum"] = (x.kind[kind || "cum"] || 0) + ml;
}
function scaleHole(h, ml) {
  const x = ST.belly[h]; ml = Math.max(0, ml);
  if (ml < 0.5) { x.ml = 0; x.by = {}; x.kind = {}; return; }
  const f = x.ml > 0 ? ml / x.ml : 0;
  for (const k of Object.keys(x.by)) x.by[k] *= f;
  for (const k of Object.keys(x.kind)) x.kind[k] *= f;
  x.ml = ml;
}
const mainKind = (h) => { const k = ST.belly[h].kind; let best = "cum", n = 0; for (const [a, b] of Object.entries(k)) if (b > n) { n = b; best = a; } return best; };

// ── leaks for the Companion's mess painter ──
function leakMess(mess, areas, amount) {
  try { W.dispatchEvent(new CustomEvent("farmhand-dispensary", { detail: { type: "leak", mess, areas, amount } })); } catch (e) { /* fine */ }
}
const MESS_KIND = (k) => (["cum", "milk", "slime", "honey", "piss"].includes(k) ? k : k === "water" ? "slime" : "cum");
// ── leak lines (0.5.0): what's over the hole decides the line; only a plug stops it ──
function coverOf(C, h) {
  if (plugged(C, h)) return "plug";
  if (chastity(C).belt) return "belt";
  if (inv(C, "Panties") || inv(C, "ClothLower")) return "clothed";
  return "bare";
}
const fluidSwap = (text, kind) => (!kind || kind === "cum" ? text : text.replace(/\bcum\b/g, kind).replace(/\bCum\b/g, kind.charAt(0).toUpperCase() + kind.slice(1)));
function lineKey(base, variants) { for (const v of variants || []) if (v && LINES[base + "_" + v]) return base + "_" + v; return LINES[base] ? base : ""; }
// says a leak line for hole h ("drip" passive, "leak_after" right after a load). Returns the key used, or "" if held in.
function leakLine(h, base, ml) {
  const C = P(), cov = coverOf(C, h); if (cov === "plug") return "";
  const caged = hasPenis(C) && chastity(C).cage, kind = mainKind(h);
  const key = lineKey(base, cov === "bare" ? [caged ? "cage" : null] : [cov]); if (!key) return "";
  say(fluidSwap(line(key, me(), { hole: h, kind }), kind), { ambient: true });
  leakMess(MESS_KIND(kind), ["thighs"], clamp((ml || 40) / 150, 0.5, 1.5));
  return key;
}
const afterLeakT = {};
function leakSoon(h) {
  if (h !== "vulva" && h !== "butt") return;
  clearTimeout(afterLeakT[h]);
  afterLeakT[h] = setTimeout(() => {
    try {
      const x = ST.belly[h]; if (!S.on || !(x.ml > 20) || plugged(P(), h)) return;
      const out = x.ml * 0.08; scaleHole(h, x.ml - out);
      if (leakLine(h, "leak_after", out)) { save(); bridgeNudge(); }
    } catch (e) { oops("leak", e); }
  }, rnd(20, 60) * 1000);
}

export { HOLES, STRETCH_RATE, RECOVER, airTotal, liquidTotal, bellyCap, bellyFrac, fillStage, pregProgress, pregStage, ourBellyStage, milkCap, lactating, ourCups, addToHole, scaleHole, mainKind, leakMess, MESS_KIND, coverOf, fluidSwap, lineKey, leakLine, afterLeakT, leakSoon };
