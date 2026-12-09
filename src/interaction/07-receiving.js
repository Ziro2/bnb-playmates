import { DAY, clamp, log, now } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
import { P, allowed, hasVagina, me, nameOf, plugged, statLog } from "../game/02-game-helpers.js";
import { say } from "./03-talking.js";
import { line } from "./04-lines.js";
import { HOLES, MESS_KIND, addToHole, airTotal, bellyCap, fillStage, leakMess, leakSoon, liquidTotal, scaleHole } from "../physical/05-body.js";
import { helloSoon } from "../physical/09-room.js";
import { bridgeNudge } from "../game/11-bridge.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  RECEIVING: loads inside, loads on you, squirts on you, milking
// ════════════════════════════════════════════════════════════════════════════════════════════════
function receiveInside(hole, ml, sire, kind, o) {
  o = o || {};
  hole = HOLES.includes(hole) ? hole : "stomach";
  ml = clamp(Number(ml) || 0, 1, 40000);
  const cap = bellyCap(), before = liquidTotal() + airTotal();
  addToHole(hole, ml, sire || 0, kind);
  if (kind === "cum" || !kind) { ST.stats.loadsIn++; ST.stats.mlTaken += ml; }
  if (hole === "stomach") ST.stats.swallowed += ml;
  if (!o.quiet) say(line("filled", me(), { hole, ml }), { ambient: true });
  // overfilling: spill out of an open hole, strain (and stretch) against a plug
  const after = liquidTotal() + airTotal();
  if (after > cap * 1.25 && hole !== "stomach") {
    if (plugged(P(), hole)) { say(line("overfill_plug", me(), { hole })); ST.stats.overfills++; }
    else {
      const spill = Math.min(ST.belly[hole].ml, after - cap * 1.25);
      scaleHole(hole, ST.belly[hole].ml - spill);
      say(line("overfill_spill", me(), { hole })); leakMess(MESS_KIND(kind), ["thighs"], clamp(spill / 400, 0.6, 3));
    }
  } else if (hole === "stomach" && after > cap * 1.6) scaleHole("stomach", Math.max(0, ST.belly.stomach.ml - (after - cap * 1.6)));
  else if (after > cap && before <= cap) ST.stats.overfills++;
  // stage changes get a line of their own
  stageLine();
  leakSoon(hole);
  // breeding
  if (hole === "vulva" && (o.potent !== false) && (kind === "cum" || o.potent)) tryConceive(sire, o.sireName);
  save(); bridgeNudge(); helloSoon();
}
function receiveOn(areas, ml, kind) {
  ST.stats.loadsOn++; ST.stats.mlOn += Number(ml) || 0;
  for (const a of (areas && areas.length ? areas : ["chest"])) ST.stats.byArea[a] = (ST.stats.byArea[a] || 0) + 1;
  leakMess(MESS_KIND(kind || "cum"), areas && areas.length ? areas : ["chest"], clamp((ml || 100) / 150, 0.6, 3));
  save();
}
function tryConceive(sire, sireName) {
  if (!S.allowBreed || !S.fertile || S.contraception || ST.preg || !hasVagina(P())) return;
  if (sire && sire !== me() && !allowed(sire)) return;
  if (Math.random() * 100 >= clamp(Number(S.conceiveChance) || 0, 0, 100)) return;
  const n = 1 + Math.floor(Math.random() * clamp(Number(S.litterMax) || 1, 1, 6));
  ST.preg = { sire: sire || 0, sireName: sireName || (sire ? nameOf(sire) : "unknown"), at: now(), due: now() + clamp(Number(S.pregDays) || 3, 0.05, 60) * DAY, n };
  ST.stats.bred++; statLog("Bred by " + (ST.preg.sireName || "someone") + (n > 1 ? " (" + n + ")" : ""));
  say(line("conceive", me()), { private: true });
  log("conceived", ST.preg);
}
let lastStage = -1, lastPregStage = -1;
function stageLine() {
  const f = fillStage();
  if (f > lastStage && lastStage >= 0 && f >= 1) say(line("full" + f, me()), { ambient: f < 3 });
  lastStage = f;
}

export function setLastPregStage(v) { lastPregStage = v; }
export function setLastStage(v) { lastStage = v; }

export { receiveInside, receiveOn, tryConceive, lastStage, lastPregStage, stageLine };
