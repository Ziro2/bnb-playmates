import { HOUR, MIN, clamp, now } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
import { amountSay, holeWord, me, nameOf, statLog } from "../game/02-game-helpers.js";
import { local, say } from "../interaction/03-talking.js";
import { ACTIONS, MOODS, lastSceneWith, moodWith } from "./16-moods-actions.js";
import { soreMax } from "./17-sore-balls-finish.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  SCENES, RECAPS AND ACHIEVEMENTS (0.8.0)
//  A scene starts with the first thing someone does with you (or you with them) and ends after S.sceneIdle
//  minutes of nothing. Each Playmates player's script builds its own recap from what it saw, so both get one.
// ════════════════════════════════════════════════════════════════════════════════════════════════
let scene = null;
function sceneTouch(mn, what, n) {
  mn = Number(mn) || 0; if (!mn || mn === me()) return;
  if (!scene) scene = { start: now(), last: now(), who: {}, acts: {}, mlIn: 0, mlOut: 0, mlOn: 0, loadsIn: 0, loadsOut: 0, orgasms: 0, theirs: 0, care: 0, soreMax: 0,
    open0: { butt: ST.gape.butt.open, vulva: ST.gape.vulva.open }, openMax: { butt: ST.gape.butt.open, vulva: ST.gape.vulva.open } };
  scene.last = now(); scene.who[mn] = nameOf(mn); lastSceneWith[mn] = now();
  if (what) scene.acts[what] = (scene.acts[what] || 0) + (n || 1);
}
const sceneAdd = (k, v) => { if (scene) { scene[k] = (Number(scene[k]) || 0) + v; scene.last = now(); } };
const ACT_NAME = {
  "took cock": "cock", "took strap": "strap-on", "took toy": "toy", "took tentacle": "tentacle",
  "gave cock": "you fucked", "gave strap": "you pegged", "gave toy": "you toyed", "gave tentacle": "your tentacle",
};
const actName = (k) => {
  const m = /^(took|gave) (\w+) (\w+)$/.exec(k);
  if (m) return (ACT_NAME[m[1] + " " + m[2]] || m[2]) + (m[1] === "took" ? " in your " : " their ") + holeWord(m[3]);
  const g = /^(got|gave) (\w+)$/.exec(k), A = g && ACTIONS.find((x) => x.id === g[2]);
  return A ? (g[1] === "gave" ? "you gave " : "") + A.label : k;
};
function recapText(sc) {
  const names = Object.values(sc.who), mins = Math.max(1, Math.round((sc.last - sc.start) / MIN));
  const parts = [];
  const acts = Object.entries(sc.acts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => actName(k) + " ×" + v);
  if (acts.length) parts.push(acts.join(", "));
  if (sc.loadsIn) parts.push("took " + sc.loadsIn + " load" + (sc.loadsIn > 1 ? "s" : "") + " inside (" + amountSay(sc.mlIn) + ")");
  if (sc.mlOn) parts.push(amountSay(sc.mlOn) + " on you");
  if (sc.loadsOut) parts.push("gave " + sc.loadsOut + " load" + (sc.loadsOut > 1 ? "s" : "") + " (" + amountSay(sc.mlOut) + ")");
  parts.push("you came " + sc.orgasms + "×" + (sc.theirs ? ", they came " + sc.theirs + "×" : ""));
  for (const h of ["butt", "vulva"]) if (sc.openMax[h] - sc.open0[h] >= 0.8) parts.push(holeWord(h) + " stretched " + sc.open0[h].toFixed(1) + " → " + sc.openMax[h].toFixed(1));
  if (sc.soreMax >= 1) parts.push("sorest " + soreMax().toFixed(0) + "/10 now");
  if (sc.care) parts.push("aftercare ✓");
  return "Scene with " + (names.join(", ") || "someone") + " (" + mins + " min): " + parts.join(" · ") + ".";
}
function sceneTick() {
  if (!scene) return;
  for (const h of ["butt", "vulva"]) scene.openMax[h] = Math.max(scene.openMax[h], ST.gape[h].open);
  if (now() - scene.last > clamp(Number(S.sceneIdle) || 8, 2, 120) * MIN) sceneEnd();
}
function sceneEnd() {
  const sc = scene; scene = null; if (!sc) return;
  const n = Object.values(sc.acts).reduce((a, b) => a + b, 0);
  if (n < 2 && !sc.loadsIn && !sc.loadsOut) return;   // a single poke isn't a scene
  const text = recapText(sc);
  ST.lastRecap = { at: now(), text: text.slice(0, 600), ml: sc.mlIn, who: Object.keys(sc.who).map(Number) };
  ST.recaps = (Array.isArray(ST.recaps) ? ST.recaps : []).concat([ST.lastRecap]).slice(-5);
  ST.stats.scenes = (Number(ST.stats.scenes) || 0) + 1;
  if (sc.mlIn > (Number(ST.stats.bestSceneMl) || 0)) ST.stats.bestSceneMl = sc.mlIn;
  statLog("Scene with " + Object.values(sc.who).join(", ") + " ended");
  const md = moodWith(Number(Object.keys(sc.who)[0]) || 0);
  ST.moodsUsed = [...new Set((Array.isArray(ST.moodsUsed) ? ST.moodsUsed : []).concat([md]))];
  if (S.recap) local("📝 " + text, "#d8c0f0");
  if (S.recapRoom) say(text, { ambient: true });
  achCheck(sc);
  save();
}

// ── achievements: [id, title, how you get it, test(stats, state, scene)] ──
const H = (ms) => ms / HOUR;
const ACH = [
  ["first_fuck", "Deflowered", "Get fucked by a real cock.", (s) => s.uses.butt + s.uses.vulva + s.uses.throat > 0],
  ["first_cream", "Creampied", "Take a load inside.", (s) => s.loadsIn >= 1],
  ["first_peg", "Strap Happy", "Peg someone.", (s) => s.pegged >= 1],
  ["first_load", "Breeder", "Cum inside someone.", (s) => s.loadsGiven >= 1],
  ["litre_scene", "Bottomless", "Take 1 L inside in one scene.", (s, st, sc) => !!sc && sc.mlIn >= 1000],
  ["gallon", "Gallon Club", "Take 3.8 L inside in total.", (s) => s.mlTaken >= 3785],
  ["ten_partners", "Popular", "Play with 10 different people.", (s, st) => (st.met || []).length >= 10],
  ["overfill", "Too Full", "Get overfilled.", (s) => s.overfills >= 1],
  ["bred", "Knocked Up", "Get bred.", (s) => s.bred >= 1],
  ["mother", "Mommy", "Give birth.", (s) => s.births >= 1],
  ["stretched", "Roomy", "Train your ass or pussy to size 6.", (s, st) => Math.max(st.gape.butt.trained, st.gape.vulva.trained) >= 6],
  ["gaping", "Gaping", "Train your ass or pussy to size 8.5.", (s, st) => Math.max(st.gape.butt.trained, st.gape.vulva.trained) >= 8.5],
  ["fisted", "Hand in Glove", "Get fisted.", (s) => s.fisted >= 1],
  ["milked", "Dairy", "Get milked.", (s) => s.milkedTimes >= 1],
  ["dairy_queen", "Dairy Queen", "Get milked 5 L in total.", (s) => s.milked >= 5000],
  ["squirt_face", "Splash Zone", "Squirt in someone's face.", (s) => s.squirtFaces >= 1],
  ["caged_day", "Locked Up", "Spend 24 hours caged.", (s) => H(s.ms.cage) >= 24],
  ["plugged_day", "Always Full", "Spend 24 hours plugged.", (s) => H(s.ms.plug) >= 24],
  ["ruined", "Ruined", "Have 5 ruined orgasms.", (s) => s.ruined >= 5],
  ["hundred", "Insatiable", "Cum 100 times.", (s) => s.orgasms >= 100],
  ["spanked", "Red Bottom", "Get your ass cheeks really sore from spanking.", (s, st) => (st.sore && st.sore.cheeks >= 8) || s.spanked >= 50],
  ["caregiver", "Caregiver", "Give aftercare 5 times.", (s) => s.aftercareGiven >= 5],
  ["cared", "Cared For", "Get aftercare after a scene.", (s) => s.aftercareGot >= 1],
  ["stud", "Stud", "Give 25 loads.", (s) => s.loadsGiven >= 25],
  ["throat", "No Gag Reflex", "Take it down your throat 25 times.", (s) => s.uses.throat >= 25],
  ["scenes", "Regular", "Finish 10 scenes.", (s) => s.scenes >= 10],
  ["dry", "Milked Dry", "Cum with empty balls.", (s, st) => !!st.dryOnce],
  ["mood", "Mood Setter", "Play a scene in each mood.", (s, st) => MOODS.every((m) => (st.moodsUsed || []).includes(m))],
];
function achCheck(sc) {
  if (!ST.ach || typeof ST.ach !== "object") ST.ach = {};
  const cur = sc || scene;
  for (const [id, title, how, test] of ACH) {
    if (ST.ach[id]) continue;
    let ok = false; try { ok = !!test(ST.stats, ST, cur); } catch (e) { ok = false; }
    if (!ok) continue;
    ST.ach[id] = now();
    statLog("Achievement: " + title);
    if (S.achNotes) local("🏆 Achievement unlocked: " + title + " (" + how.replace(/\.$/, "") + ")", "#ffd98a");
    save();
  }
}
const achCount = () => ACH.filter(([id]) => ST.ach && ST.ach[id]).length;

export function setScene(v) { scene = v; }

// do not disturb: the phone keeps quiet (no pop-ups, sounds or notes) while a scene is going on, or always, or never (Settings: Do not disturb)
const dndOn = () => S.phoneDnd === "always" || (S.phoneDnd !== "off" && !!scene);
export { dndOn, scene, sceneTouch, sceneAdd, ACT_NAME, actName, recapText, sceneTick, sceneEnd, H, ACH, achCheck, achCount };
