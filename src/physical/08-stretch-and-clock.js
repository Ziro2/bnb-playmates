import { DAY, HOUR, MIN, VERSION, clamp, now, pick, rnd } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
import { P, addArousal, arousal, chastity, craftText, hasPenis, hasVagina, holeExposed, me, nipsBare, plugItem, plugLabel, plugged, statLog } from "../game/02-game-helpers.js";
import { local, say } from "../interaction/03-talking.js";
import { line } from "../interaction/04-lines.js";
import { MESS_KIND, RECOVER, STRETCH_RATE, bellyFrac, fillStage, lactating, leakLine, leakMess, mainKind, milkCap, pregStage, scaleHole } from "./05-body.js";
import { myToys, toyAct, toyActs } from "./06-toys.js";
import { lastPregStage, setLastPregStage } from "../interaction/07-receiving.js";
import { bridgeNudge, bridgeTick } from "../game/11-bridge.js";
import { ballsTick, sealTick, soreAmbient, soreTick } from "../advanced/17-sore-balls-finish.js";
import { achCheck, sceneTick } from "../advanced/18-scene-achievements.js";
import { desireTick } from "../advanced/21-desire.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  THE CLOCK: draining, digesting, milk, stretch, pregnancy, ambient lines, auto toys
// ════════════════════════════════════════════════════════════════════════════════════════════════
// ════════════════════════════════════════════════════════════════════════════════════════════════
//  HOLE STRETCHING (ass + pussy): worn toys open the hole to their size, use trains it, time recovers it.
//  open = how wide it is right now; trained = its usual size (the part that only slowly comes back). Scale 1-10.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const HOLE2 = ["butt", "vulva"];
const GAPE_TRAIN = { slow: 0.02, normal: 0.05, fast: 0.15 };            // fraction of the gap closed per hour
const GAPE_RECOVER = { none: 0, slow: 0.25, normal: 0.75, fast: 2 };  // sizes per day
const gapeLabel = (v) => (v < 2.5 ? "tight" : v < 4.5 ? "snug" : v < 6.5 ? "relaxed" : v < 8.5 ? "loose" : "gaping");
const holeName = (h) => (h === "butt" ? "Ass" : "Pussy");
function toySize(it) {
  const nm = String((it.Asset && it.Asset.Name) || "") + " " + String((it.Asset && it.Asset.Description) || ""), ct = craftText(it);
  let s = 3;
  if (/dildo|cock|phallus|shaft|knot|fist/i.test(nm)) s = 5;
  else if (/bead|egg|bullet|ben ?wa|jewel|gem/i.test(nm)) s = 2;
  if (/inflat|pump/i.test(nm)) s = 2 + (Number(it.Property && it.Property.InflateLevel) || 0) * 1.5;
  const txt = nm.toLowerCase() + " " + ct;
  if (/tiny|mini|small|slim|thin/.test(txt)) s -= 1.5;
  if (/\b(?:big|large|thick|wide|xl|fat)\b/.test(txt)) s += 1.5;
  if (/huge|giant|massive|\bxxl\b/.test(txt)) s += 2.5;
  if (/monster|colossal|enormous/.test(txt)) s += 4;
  const ex = /\bsize ?(\d+(?:\.\d+)?)\b/.exec(ct); if (ex) s = Number(ex[1]);
  return { size: clamp(s, 1, 10), trainer: /train|stretch|gaper|dilat|widen|gape/.test(ct), cruel: /cruel|sadist|brutal/.test(ct) };
}
const looseness = (h) => (S.gapeOn && ST.gape[h] ? 1 + Math.max(0, ST.gape[h].open - 3) * 0.25 : 1);   // loose holes leak faster
const ourAssStep = () => (S.gapeOn && S.gapeFeed ? clamp(Math.floor((ST.gape.butt.trained - 3) / 2), 0, 3) : 0);
const gapeSeen = { butt: null, vulva: null }, gapeName = {}, hurtNext = {}, gapeUseAt = {};
function fitLine(h, sz) {
  const d = sz.size - ST.gape[h].trained;
  let key = sz.cruel || d > 3.5 ? "gape_fit_hurts" : d > 2 ? "gape_fit_hard" : d > 0.5 ? "gape_fit_stretch" : "gape_fit_tight";
  if (!S.gapeHurt && key === "gape_fit_hurts") key = "gape_fit_hard";
  say(line(key, me(), { hole: h, plug: plugLabel(P(), h) }), { ambient: true });
  if (key === "gape_fit_stretch") addArousal(2); else if (key === "gape_fit_hurts") addArousal(-6);
}
function gapeTick(dtH) {
  if (!S.gapeOn) return;
  const C = P(), tr = GAPE_TRAIN[S.gapeTrain] || 0.05, openSp = Number(S.gapeOpenSpeed) || 6, closeSp = Number(S.gapeCloseSpeed) || 1.5;
  for (const h of HOLE2) {
    if (h === "vulva" && !hasVagina(C)) continue;
    const g = ST.gape[h], it = plugItem(C, h), sz = it ? toySize(it) : null;
    if (sz) {
      g.at = now(); gapeName[h] = plugLabel(C, h);
      const key = gapeName[h] + "|" + sz.size.toFixed(1);
      if (gapeSeen[h] !== key) { const had = gapeSeen[h] !== null; gapeSeen[h] = key; if (had) fitLine(h, sz); }
      if (g.open < sz.size) g.open = Math.min(sz.size, g.open + openSp * dtH);
      else if (g.open > Math.max(sz.size, g.trained)) g.open = Math.max(sz.size, g.trained, g.open - closeSp * dtH);
      const gap = g.open - g.trained;
      if (gap > 0.3) {
        const before = Math.floor(g.trained);
        g.trained = Math.min(10, g.open, g.trained + tr * (sz.trainer ? 2 : 1) * (sz.cruel ? 1.5 : 1) * gap * dtH);
        if (Math.floor(g.trained) > before) say(line("gape_up", me(), { hole: h }), { ambient: true });
      }
      const d = sz.size - g.trained;
      if (S.gapeHurt && (d > 3.5 || (sz.cruel && d > 1)) && now() >= (hurtNext[h] || 0)) {
        hurtNext[h] = now() + rnd(6, 12) * MIN;
        say(line("gape_ache", me(), { hole: h, plug: gapeName[h] }), { ambient: true }); addArousal(-4);
      }
    } else {
      if (gapeSeen[h]) { gapeSeen[h] = ""; if (g.open >= 5) { say(line("gape_out", me(), { hole: h, plug: gapeName[h] || "toy" }), { ambient: true }); g.wide = g.open > g.trained + 0.5; } }
      else if (gapeSeen[h] === null) gapeSeen[h] = "";
      if (g.open > g.trained) {
        g.open = Math.max(g.trained, g.open - closeSp * dtH);
        if (g.wide && g.open <= g.trained + 0.3) { g.wide = false; say(line("gape_closed", me(), { hole: h }), { ambient: true }); }
      }
      if (now() - (g.at || 0) > 6 * HOUR) { const r = GAPE_RECOVER[S.gapeRecover] || 0; if (r && g.trained > 1) g.trained = Math.max(1, g.trained - r * dtH / 24); }
      if (g.open < g.trained) g.open = g.trained;
    }
    if (g.open >= 5 && g.open > g.trained + 0.5) g.wide = true;
  }
}
// a cock or strap-on in you: opens the hole to its size at once and trains a little for every 20 s of use
function gapeUse(h, size) {
  if (!S.gapeOn || (h !== "butt" && h !== "vulva") || (h === "vulva" && !hasVagina(P()))) return;
  const g = ST.gape[h], t = now();
  if (t - (gapeUseAt[h] || 0) < 20000) return;
  gapeUseAt[h] = t; g.at = t; g.open = Math.max(g.open, clamp(size, 1, 10));
  const gap = g.open - g.trained;
  if (gap > 0.3) g.trained = Math.min(10, g.open, g.trained + (GAPE_TRAIN[S.gapeTrain] || 0.05) * gap * (20000 / HOUR));
}
function gapeStatus() { return HOLE2.map((h) => "\n" + holeName(h) + ": open " + ST.gape[h].open.toFixed(1) + " (" + gapeLabel(ST.gape[h].open) + "), trained " + ST.gape[h].trained.toFixed(1) + " (" + gapeLabel(ST.gape[h].trained) + ")").join(""); }
function gapeClose(full) { for (const h of HOLE2) { const g = ST.gape[h]; if (full) g.trained = 1; g.open = g.trained; g.wide = false; } save(); }

// plug in / plug out: pulling a plug lets most of what it held rush out
const plugSeen = { vulva: null, butt: null }, plugNames = {};
function plugWatch() {
  for (const h of ["vulva", "butt"]) {
    const is = plugged(P(), h), was = plugSeen[h];
    plugSeen[h] = is;
    if (is) plugNames[h] = plugLabel(P(), h);
    if (was === null || !S.plugLines) continue;
    if (!was && is && !S.gapeOn) say(line("plug_in", me(), { hole: h, plug: plugNames[h] }), { ambient: true });
    else if (was && !is && ST.belly[h].ml > 20) {
      say(line("plug_out", me(), { hole: h, plug: plugNames[h] || "plug" }));
      leakMess(MESS_KIND(mainKind(h)), ["thighs"], clamp(ST.belly[h].ml / 300, 0.8, 3));
      scaleHole(h, ST.belly[h].ml * 0.4);
      save(); bridgeNudge();
    }
  }
}
let nextAmbient = now() + 3 * MIN, nextDrip = 0, dripAcc = 0, toyNext = {}, leakNext = {}, greeted = false;
const toyKnown = new Set();
function tick() {
  if (!S.on || !P()) return;
  const t = now(), dtMs = ST.lastTick ? clamp(t - ST.lastTick, 0, 12 * HOUR) : 5000, dtH = dtMs / HOUR;
  ST.lastTick = t;
  try { const cg = chastity(P()); if (cg.cage) ST.stats.ms.cage += dtMs; if (cg.belt) ST.stats.ms.belt += dtMs; if (plugItem(P(), "butt") || plugItem(P(), "vulva")) ST.stats.ms.plug += dtMs; } catch (e) { /* fine */ }
  sealTick();
  plugWatch();
  gapeTick(dtH);
  soreTick(dtH); ballsTick(dtH); sceneTick(); desireTick();
  // drain the holes (a plug holds it in), digest the stomach
  for (const h of ["vulva", "butt"]) {
    const x = ST.belly[h]; if (!(x.ml > 0) || plugged(P(), h)) continue;
    const keep = Math.pow(0.5, dtMs / (Math.max(1, Number(S.drainHalfLife) || 40) * MIN / looseness(h)));
    const out = x.ml * (1 - keep); scaleHole(h, x.ml * keep); dripAcc += out;
    // (0.4.x skipped this line whenever you wore anything below and threw the leak away: now clothes change the line)
    if (dripAcc >= 25 && t >= nextDrip) {
      nextDrip = t + rnd(4, 9) * MIN;
      if (leakLine(h, "drip", dripAcc)) dripAcc = 0;
    }
  }
  if (ST.belly.stomach.ml > 0) scaleHole("stomach", ST.belly.stomach.ml * Math.pow(0.5, dtMs / (Math.max(1, Number(S.digestHalfLife) || 180) * MIN)));
  // drop inflation from toys that came off
  const worn = new Set(myToys().map((x) => x.key));
  for (const k of Object.keys(ST.belly.air)) if (!worn.has(k)) delete ST.belly.air[k];
  // stretching and recovering
  const base = Math.max(100, Number(S.bellyCap) || 2000), frac = bellyFrac();
  if (S.stretchOn && frac > 1) {
    const was = ST.stretch;
    ST.stretch = Math.min(base * 3, ST.stretch + base * (STRETCH_RATE[S.stretchRate] || 0.15) * (frac - 1) * dtH);
    if (Math.floor(was / (base * 0.25)) < Math.floor(ST.stretch / (base * 0.25))) say(line("stretch", me()));
  } else if (ST.stretch > 0 && frac < 0.5) ST.stretch = Math.max(0, ST.stretch - base * (RECOVER[S.stretchRecover] || 0) * dtH);
  // milk
  if (S.lactation !== "off" && lactating()) {
    ST.breast.milk += (Number(S.milkRate) || 80) * dtH;
    const cap = milkCap();
    if (ST.breast.milk > cap) {
      if (nipsBare(P()) && Math.random() < 0.1) { const out = (ST.breast.milk - cap) * 0.5; ST.breast.milk -= out; say(line("milk_leak", me()), { ambient: true }); leakMess("milk", ["chest"], clamp(out / 100, 0.5, 2)); }
      if (ST.breast.milk > cap * 1.1 && ST.breast.stretchCups < (Number(S.maxStretchCups) || 0)) ST.breast.stretchCups = Math.min(Number(S.maxStretchCups), ST.breast.stretchCups + 0.25 * dtH);
      ST.breast.milk = Math.min(ST.breast.milk, cap * 1.25);
    }
  } else if (ST.breast.milk > 0) ST.breast.milk = Math.max(0, ST.breast.milk - 40 * dtH);   // not lactating: it dries up
  // pregnancy
  if (ST.preg) {
    const g = pregStage();
    if (g > lastPregStage && lastPregStage >= 0 && g >= 1) say(line("preg" + g, me()), { ambient: true });
    setLastPregStage(g);
    if (t >= ST.preg.due) birth();
  } else setLastPregStage(0);
  // ambient arousal lines (chastity aware)
  if (S.ambient && t >= nextAmbient) {
    nextAmbient = t + Math.max(2, Number(S.ambientEvery) || 8) * MIN * rnd(0.7, 1.3);
    const A = arousal(), c = chastity(P()), hi = A && Number(A.Progress) >= 60;
    const opts = [], Pl = P(), bp = plugged(Pl, "butt"), vp = plugged(Pl, "vulva") && !c.belt;
    if (hi && hasPenis(Pl)) opts.push([c.cage ? (bp ? "precum_cage_plug" : "precum_cage") : (bp ? "precum_free_plug" : "precum_free"), { plug: plugLabel(Pl, "butt"), hole: "butt" }]);
    if (hi && hasVagina(Pl)) opts.push([c.belt ? "wet_belt" : vp ? "wet_plug" : bp ? "wet_butt_plug" : "wet_free", { plug: plugLabel(Pl, vp ? "vulva" : "butt"), hole: vp ? "vulva" : "butt" }]);
    for (const h of ["vulva", "butt"]) if (S.plugLines && plugged(Pl, h) && ST.belly[h].ml >= 150) opts.push([c.cage && hasPenis(Pl) ? "held_cage" : "held", { hole: h, plug: plugLabel(Pl, h) }]);
    for (const h of ["vulva", "butt"]) if (S.gapeOn && ST.gape[h].open >= 6 && !plugged(Pl, h) && holeExposed(Pl, h) && (h === "butt" || hasVagina(Pl))) opts.push([ST.belly[h].ml > 20 ? "gape_idle_leak" : "gape_idle", { hole: h }]);
    if (fillStage() >= 2) opts.push(["slosh", {}]);
    if (lactating() && ST.breast.milk > milkCap() * 0.8) opts.push(["milk_full", {}]);
    opts.push(...soreAmbient());
    if (opts.length) { const [k, x] = pick(opts); say(line(k, me(), x), { ambient: true }); }
  }
  // toys that work on their own
  for (const ty of myToys()) {
    if (!ty.a.auto) continue;
    if (!toyNext[ty.key]) { toyNext[ty.key] = t + rnd(15, 40) * 1000; continue; }
    if (t < toyNext[ty.key]) continue;
    toyNext[ty.key] = t + Math.max(0.5, Number(S.autoEvery) || 3) * MIN * rnd(0.6, 1.4) / ty.power;
    const acts = toyActs(ty).filter((a) => (a !== "deflate" || Math.random() < 0.3) && a !== "climax" && a !== "leak" && a !== "empty");
    if (acts.length) toyAct(ty, pick(acts), 0);
  }
  for (const k of Object.keys(toyNext)) if (!worn.has(k)) delete toyNext[k];
  // tell the wearer what was found (only they see it), plus one "running" note per session
  if (!greeted && local("BnB Playmates v" + VERSION + " is running. /pm for commands, /pm toys for your crafted toys, /pm debug if something doesn't work.")) greeted = true;
  const sigs = new Set(myToys().map((x) => x.key + ":" + x.label));
  for (const x of myToys()) {
    const sg = x.key + ":" + x.label; if (toyKnown.has(sg)) continue;
    if (local("Found your " + x.label + " (" + x.group + "): " + toyActs(x).join(", ") + "." + (x.a.auto ? " It acts on its own: first within a minute, then about every " + (Number(S.autoEvery) || 3) + " min." : "") + " /pm toys lists buttons.")) toyKnown.add(sg);
  }
  for (const sg of [...toyKnown]) if (!sigs.has(sg)) toyKnown.delete(sg);
  // toys that leak on their own
  for (const ty of myToys()) {
    if (!ty.a.leak) continue;
    if (!leakNext[ty.key]) { leakNext[ty.key] = t + rnd(1, 4) * MIN; continue; }
    if (t < leakNext[ty.key]) continue;
    leakNext[ty.key] = t + rnd(3, 8) * MIN / ty.power;
    toyAct(ty, "leak", 0);
  }
  bridgeTick();
  achCheck();
  if (t - (ST.savedAt || 0) > MIN) { ST.savedAt = t; save(); }
}
function birth() {
  const p = ST.preg; if (!p) return;
  ST.stats.births += p.n || 1; statLog("Gave birth" + (p.n > 1 ? " to " + p.n : "") + " (sire " + (p.sireName || "unknown") + ")"); ST.preg = null;
  ST.breast.lactUntil = Math.max(ST.breast.lactUntil, now() + 3 * DAY);
  if (S.stretchOn) ST.stretch = Math.min(Number(S.bellyCap) * 3, ST.stretch + Number(S.bellyCap) * 0.3);
  say(line("birth", me()) + (p.n > 1 ? " (" + p.n + " of them!)" : ""));
  local("Birth recorded. Sire: " + (p.sireName || "unknown") + ".");
  save(); bridgeNudge();
}

export { HOLE2, GAPE_TRAIN, GAPE_RECOVER, gapeLabel, holeName, toySize, looseness, ourAssStep, gapeSeen, gapeName, hurtNext, gapeUseAt, fitLine, gapeTick, gapeUse, gapeStatus, gapeClose, plugSeen, plugNames, plugWatch, nextAmbient, nextDrip, dripAcc, toyNext, leakNext, greeted, toyKnown, tick, birth };
