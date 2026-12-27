import { W, clamp, warn } from "../core/00-core.js";
import { S } from "../core/01-settings.js";
import { ourBellyStage, ourCups } from "../physical/05-body.js";
import { ourAssStep } from "../physical/08-stretch-and-clock.js";
import { helloSoon } from "../physical/09-room.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  THE BnB BRIDGE: a getter on window.FarmhandDispensary
// ════════════════════════════════════════════════════════════════════════════════════════════════
const bridge = { real: null, stage: -1, cups: -1, ass: -1, warned: false };
const STUB = { active: () => false, dose: () => null, nipples: () => 0, hard: () => null, keyholders: () => [], doses: () => [], who: () => null };
const realDispensary = () => !!(bridge.real && !bridge.real.__mahShim && (bridge.real.version || typeof bridge.real.seedBelly === "function"));
const companionHere = () => { try { return !!(W.FarmhandCompanion && W.FarmhandCompanion.version) || !!W.__farmhandCompanion; } catch (e) { return false; } };
function realStage() { try { return bridge.real && typeof bridge.real.seedBelly === "function" ? Number(bridge.real.seedBelly()) || 0 : 0; } catch (e) { return 0; } }
function realGrow() { try { const g = bridge.real && typeof bridge.real.grow === "function" ? bridge.real.grow() : null; return g && typeof g === "object" ? g : {}; } catch (e) { return {}; } }
const bridgeStageOut = () => { const r = realStage(), m = ourBellyStage(); return clamp(S.bridgeStack === "add" ? r + m : Math.max(r, m), 0, 4); };
const bridgeGrowOut = () => { const g = realGrow(); return Object.assign({ cup: 0, ass: 0, cock: 0, balls: 0 }, g, { cup: (Number(g.cup) || 0) + ourCups(), ass: (Number(g.ass) || 0) + ourAssStep() }); };
// The slot holds a Proxy, not a copy: everything except seedBelly() and grow() is read live from the real Dispensary
// (or a small stand-in), so new Dispensary methods work untouched. The proxy target is an empty object on purpose:
// a frozen real Dispensary would otherwise make the proxy break JS's own rules the moment we override a method.
let bridgeProxy = null;
function makeBridgeProxy() {
  const src = () => bridge.real || STUB, mine = { seedBelly: bridgeStageOut, grow: bridgeGrowOut };
  const own = (k) => Object.prototype.hasOwnProperty.call(mine, k);
  return new Proxy({}, {
    get(_, k) {
      if (k === "__bnbpm") return true;
      if (k === "__bnbpmReal") return bridge.real;
      if (own(k)) return mine[k];
      const s = src(), v = s[k];
      return typeof v === "function" ? v.bind(s) : v;
    },
    has(_, k) { return k === "__bnbpm" || own(k) || k in src(); },
    set(_, k, v) { try { src()[k] = v; } catch (e) { /* frozen: ignore */ } return true; },
    ownKeys() { return Array.from(new Set(Reflect.ownKeys(src()).concat(Object.keys(mine)))); },
    getOwnPropertyDescriptor(_, k) {
      if (own(k)) return { value: mine[k], enumerable: true, configurable: true, writable: true };
      const d = Reflect.getOwnPropertyDescriptor(src(), k);
      return d ? { value: src()[k], enumerable: !!d.enumerable, configurable: true, writable: true } : undefined;
    },
  });
}
function mergedDispensary() {
  if (!S.on || !S.companionFeed) return bridge.real || undefined;
  return bridgeProxy || (bridgeProxy = makeBridgeProxy());
}
function bridgeInstall() {
  const d = Object.getOwnPropertyDescriptor(W, "FarmhandDispensary");
  if (d && d.get && d.get.__bnbpm) return true;
  let cur; try { cur = d ? (d.get ? d.get.call(W) : d.value) : undefined; } catch (e) { cur = undefined; }
  if (cur && !cur.__bnbpm) bridge.real = cur.__mahWrapOf || (cur.__mahShim ? null : cur);   // (your old Master Addon's stand-in is dropped)
  const get = function () { return mergedDispensary(); };
  get.__bnbpm = true;
  try {
    Object.defineProperty(W, "FarmhandDispensary", { configurable: true, enumerable: true, get,
      set(v) { if (v && v.__bnbpm) return; bridge.real = v ? (v.__mahWrapOf || (v.__mahShim ? bridge.real : v)) : null; bridgeNudge(); } });
    bridge.warned = false;
    return true;
  } catch (e) { if (!bridge.warned) { bridge.warned = true; warn("bridge: can't take the FarmhandDispensary slot (something locked it):", e); } return false; }
}
function bridgeNudge() {
  try { W.dispatchEvent(new CustomEvent("farmhand-dispensary", { detail: { type: "seed" } })); W.dispatchEvent(new CustomEvent("farmhand-dispensary", { detail: { type: "grow" } })); } catch (e) { /* fine */ }
}
function bridgeTick() {
  bridgeInstall();   // re-takes the slot if something replaced it
  const s = ourBellyStage(), c = ourCups(), a = ourAssStep();
  if (s !== bridge.stage || c !== bridge.cups || a !== bridge.ass) { bridge.stage = s; bridge.cups = c; bridge.ass = a; bridgeNudge(); helloSoon(); }
}

// ── 0.34.27: BnB's seed ledger, through the Dispensary's own public API ──
// When the Dispensary's breed-anywhere books a load it counts it (seed().loads / seed().ml go up). Playmates
// snapshots the ledger before narrating a load and checks again a few seconds later: if it moved, BnB has
// already said its own line for this load, so we stay quiet instead of narrating it twice. Public API only.
function seedSnap() {
  try {
    const d = bridge.real, s = d && typeof d.seed === "function" ? d.seed() : null;
    return s && typeof s === "object" ? { loads: Number(s.loads) || 0, ml: Number(s.ml) || 0 } : null;
  } catch (e) { return null; }
}
function seedBooked(snap) {
  const s = seedSnap();
  return !!(s && snap && (s.loads > snap.loads || s.ml > snap.ml));
}

export { bridge, STUB, realDispensary, companionHere, realStage, realGrow, bridgeStageOut, bridgeGrowOut, bridgeProxy, makeBridgeProxy, mergedDispensary, bridgeInstall, bridgeNudge, bridgeTick, seedSnap, seedBooked };
