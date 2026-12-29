import { HOUR, MIN, W, clamp, now } from "../core/00-core.js";
import { S, ST } from "../core/01-settings.js";
import { P, addArousal, arousal, hasVagina, me, nameOf, partnerHit } from "../game/02-game-helpers.js";
import { local, say } from "../interaction/03-talking.js";
import { LINES, line } from "../interaction/04-lines.js";
import { areaWord, nextFinish, setNextFinish } from "../physical/09-room.js";
import { scene } from "./18-scene-achievements.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  SORENESS + AFTERCARE, BALLS THAT REFILL, PULL OUT OR STAY IN, PLUGGING SOMEONE (0.7.0)
// ════════════════════════════════════════════════════════════════════════════════════════════════
// ── soreness: 0 to 10 per spot. Rough use and fisting add a lot, rest takes it away, aftercare speeds that up ──
const SORE_SPOTS = ["butt", "vulva", "throat", "cheeks"];
const SORE_NAME = { butt: "ass", vulva: "pussy", throat: "throat", cheeks: "ass cheeks" };
const SORE_RECOVER = { slow: 0.5, normal: 1.2, fast: 3 };   // points per hour
const soreOf = (spot) => (S.soreOn && ST.sore ? Number(ST.sore[spot]) || 0 : 0);
const soreMax = () => Math.max(0, ...SORE_SPOTS.map(soreOf));
const soreSpot = (hole) => (hole === "stomach" ? "throat" : hole);
function sorenessBand(spot) {
  const v = soreOf(spot);
  return v >= 8 ? "overwhelmed" : v >= 5 ? "sore" : v >= 3 ? "tender" : "";
}
function reactionBand(spot, repeats = 0) {
  const style = ["quiet", "adaptive", "expressive"].includes(S.reactionStyle) ? S.reactionStyle : "adaptive";
  const limits = style === "quiet" ? { sore: [6, 8, 10], repeat: [7, 10, 14] }
    : style === "expressive" ? { sore: [2, 4, 7], repeat: [2, 5, 8] }
    : { sore: [3, 5, 8], repeat: [4, 7, 10] };
  const v = soreOf(spot), n = Number(repeats) || 0;
  if (v >= limits.sore[2] || n >= limits.repeat[2]) return "overwhelmed";
  if (v >= limits.sore[1] || n >= limits.repeat[1]) return "sore";
  if (v >= limits.sore[0] || n >= limits.repeat[0]) return "tender";
  return "";
}
function soreAdd(spot, x) {
  if (!S.soreOn || !SORE_SPOTS.includes(spot) || !(x > 0)) return;
  if (spot === "vulva" && !hasVagina(P())) return;
  const before = soreOf(spot), after = clamp(before + x, 0, 10);
  ST.sore[spot] = after;
  if (scene) scene.soreMax = Math.max(scene.soreMax || 0, after);
  // a line when it crosses 4 (sore) and 8 (really sore)
  if ((before < 4 && after >= 4) || (before < 8 && after >= 8)) say(line("sore_" + spot + (after >= 8 ? "_bad" : ""), me(), { hole: spot === "cheeks" ? "butt" : spot === "throat" ? "stomach" : spot }), { ambient: true });
}
function soreTick(dtH) {
  if (!ST.sore) return;
  const r = (SORE_RECOVER[S.soreRecover] || 1.2) * (now() < (ST.careUntil || 0) ? 3 : 1);
  for (const k of SORE_SPOTS) if (ST.sore[k] > 0) ST.sore[k] = Math.max(0, ST.sore[k] - r * dtH);
}
function soreAmbient() {
  if (!S.soreOn) return [];
  return SORE_SPOTS.filter((k) => soreOf(k) >= 5 && LINES["sore_idle_" + k]).map((k) => ["sore_idle_" + k, { hole: k === "cheeks" ? "butt" : k === "throat" ? "stomach" : k }]);
}
function aftercareGot(from) {
  ST.careUntil = now() + 30 * MIN;
  for (const k of SORE_SPOTS) if (ST.sore[k] > 0) ST.sore[k] = Math.max(0, ST.sore[k] - 1.5);
  ST.stats.aftercareGot = (Number(ST.stats.aftercareGot) || 0) + 1;
  partnerHit(from, "gave you aftercare", { act: "care" });
  if (scene) scene.care = (scene.care || 0) + 1;
  addArousal(-3);
}
const soreWord = (v) => (v < 1 ? "fine" : v < 4 ? "a little tender" : v < 6 ? "sore" : v < 8 ? "very sore" : "aching");

// ── balls: a level from 0 to 1. Cumming drains it, it refills over S.ballsRefill hours ──
const ballsLevel = () => (S.ballsOn ? clamp(Number(ST.balls), 0, 1) : 1);
const loadFactor = (lvl) => 0.15 + 0.85 * clamp(lvl, 0, 1);
function ballsTick(dtH) { if (ST.balls < 1) ST.balls = Math.min(1, (Number(ST.balls) || 0) + dtH / clamp(Number(S.ballsRefill) || 6, 0.25, 72)); }
function ballsDrain(ruined) { const lvl = ballsLevel(); if (S.ballsOn) ST.balls = clamp(lvl * (ruined ? 0.6 : 0.15), 0, 1); return lvl; }
const ballsEta = () => { const left = 1 - ballsLevel(); return left <= 0.01 ? 0 : left * clamp(Number(S.ballsRefill) || 6, 0.25, 72) * HOUR; };

// ── pull out or stay in: a choice in chat when you're close while inside someone ──
const asked = {};
function finishPrompt(target, pen) {
  if (!S.finishAsk || !pen || !pen.cum || nextFinish) return;
  const A = arousal(); if (!A || Number(A.Progress) < 80) return;
  if (now() - (asked[target] || 0) < 3 * MIN) return;
  asked[target] = now();
  try {
    if (typeof W.ChatRoomSendLocal !== "function" || W.CurrentScreen !== "ChatRoom") return;
    const d = document.createElement("div");
    d.style.cssText = "color:#e8a0c8";
    d.textContent = "💦 You're close, inside " + nameOf(target) + ". Where does it go? ";
    const opts = [["in", "Inside"], ["plug", "Inside + plug them"], ["face", "Face"], ["chest", "Chest"], [pen.hole === "butt" ? "back" : "tummy", pen.hole === "butt" ? "Back" : "Belly"]];
    for (const [v, l] of opts) {
      const b = document.createElement("button");
      b.textContent = l; b.setAttribute("data-pm-finish", v); b.setAttribute("data-pm-t", String(target));
      b.style.cssText = "margin:2px 4px 0 0;font:inherit;font-size:12px;cursor:pointer;border-radius:6px;border:1px solid #7a4a6b;background:#33232f;color:#f6dbe9;padding:1px 8px";
      d.appendChild(b);
    }
    W.ChatRoomSendLocal(d.outerHTML);
  } catch (e) { /* a missing prompt isn't worth an error note */ }
}
function finishPick(v) {
  if (v === "in") setNextFinish({ mode: "in" });
  else if (v === "plug") setNextFinish({ mode: "in", plug: true });
  else if (["face", "chest", "tummy", "back", "thighs", "hair", "forehead"].includes(v)) setNextFinish({ mode: "on", area: v });
  else return false;
  local(nextFinish.mode === "in" ? "Staying in" + (nextFinish.plug ? " and plugging them after" : "") + "." : "Pulling out onto their " + areaWord(v) + ".");
  return true;
}
let finishClick = false;
function finishClicks() {
  if (finishClick) return; finishClick = true;
  document.addEventListener("click", (e) => {
    const b = e.target && e.target.closest ? e.target.closest("[data-pm-finish]") : null;
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (finishPick(b.getAttribute("data-pm-finish"))) b.parentElement && b.parentElement.querySelectorAll("button").forEach((x) => { x.disabled = true; x.style.opacity = x === b ? "1" : ".4"; });
  }, true);
}

// ── plugging: a load sent with plug:true seals that hole for S.sealMin minutes (a "virtual" plug) ──
const sealed = (hole) => !!(ST.seal && ST.seal[hole] && ST.seal[hole].until > now());
function sealHole(hole, by) {
  if (hole !== "vulva" && hole !== "butt") return false;
  ST.seal[hole] = { until: now() + clamp(Number(S.sealMin) || 20, 1, 1440) * MIN, by: nameOf(by) };
  return true;
}
function unseal(hole) { for (const h of hole ? [hole] : ["vulva", "butt"]) delete ST.seal[h]; }
function sealTick() { for (const h of Object.keys(ST.seal || {})) if (!(ST.seal[h].until > now())) delete ST.seal[h]; }

Object.assign(LINES, {
  sore_butt: ["{n} shifts gingerly; {his} ass is getting sore.", "{n}'s ass throbs, tender from all the use.", "A dull throb keeps {n}'s ass in {his} thoughts, however far {his} mind wanders.", "{n} rolls {his} hips carefully; the soreness is a heavy, persistent ache."],
  sore_butt_bad: ["{n}'s ass is raw and aching; even sitting hurts now.", "{n} winces at every movement, {his} ass well and truly sore.", "{n} cannot find a comfortable position; the raw soreness makes even small movements a mistake.", "Every shift sends a fresh flare of pain through {n}'s well-used ass."],
  sore_vulva: ["{n}'s pussy is starting to feel tender and swollen.", "{n} presses {his} thighs together; {his} pussy is getting sore.", "A tender, swollen heat settles between {n}'s thighs, impossible to ignore.", "{n} keeps checking; the soreness is still there, soft and demanding."],
  sore_vulva_bad: ["{n}'s pussy is swollen and aching, used raw.", "{n} whimpers; {his} pussy is so sore it throbs.", "{n}'s pussy throbs with a raw, overused heat; even sitting down is a negotiation.", "Every little touch finds {n}'s swollen pussy already flinching away."],
  sore_throat: ["{n}'s voice has gone hoarse, {his} throat sore.", "{n} swallows carefully, {his} throat tender.", "{n}'s voice comes out rough and cautious; the throat is sore from all that work.", "A careful swallow makes {n} wince; the raw scratch is still there."],
  sore_throat_bad: ["{n} can barely talk, {his} throat raw and aching.", "{n} coughs, throat fucked raw.", "{n} can barely whisper; the throat is scraped raw and protesting loudly.", "Every swallow is a small punishment; {n}'s ruined throat aches with it."],
  sore_cheeks: ["{n}'s ass cheeks are pink and stinging.", "{n} rubs {his} warm, stinging ass.", "A warm sting spreads across {n}'s cheeks, pink and sensitive.", "{n} shifts, then shifts again; the stinging cheeks refuse to settle."],
  sore_cheeks_bad: ["{n}'s ass is glowing red and covered in handprints.", "{n} can't sit still, {his} ass burning from the spanking.", "{n}'s cheeks burn red and hot, the handprints raised like a map.", "Even air moving across {n}'s sore cheeks stings."],
  sore_idle_butt: ["{n} shifts carefully, {his} sore ass still throbbing.", "{n} winces as {he} sits down, {his} ass tender.", "{n} stands too slow, {his} sore ass reminding {him} of every thrust.", "Every shift of {n}'s weight keeps {his} worked-over ass aching.", "{n} eases down carefully, wincing at the stretch across {his} sore ass."],
  sore_idle_vulva: ["{n} squirms, {his} well-used pussy still swollen and sore.", "{n} walks a little bow-legged, pussy aching.", "{n} keeps pressing {his} thighs together; the swollen ache won't settle.", "A tender, warm heaviness keeps pulling {n}'s attention between {his} thighs.", "{n} moves slow and careful, {his} overworked pussy too sensitive to ignore."],
  sore_idle_throat: ["{n} clears {his} sore throat, voice still rough.", "{n} sips some water for {his} aching throat.", "{n} wets {his} lips first; even that leaves the throat scraping.", "Every swallow is something {n} has to think about now.", "{n} keeps {his} voice low and rough, the rawness slow to fade."],
  sore_idle_cheeks: ["{n} rubs {his} red, stinging ass.", "{n}'s ass still burns, handprints fading slowly.", "{n} can't find a seat that doesn't press {his} stinging cheeks.", "The burn flares over {n}'s cheeks with every careful move.", "{n} reaches back hesitantly, then hisses at the sting of {his} own touch."],
  react_tender: ["{n} winces as the repeated {act} leaves {his} {area} tender; {he} asks {t} to ease up.", "{n} takes a breath and shifts {his} {area}; the {act} is starting to catch up with {him}.", "A flinch escapes {n} with every {act}; {his} {area} is starting to complain about the treatment.", "{n} goes careful under the continued {act}, wincing at each new round."],
  react_sore: ["The {act} has left {n}'s {area} sore, and {he} asks {t} for a slower pace.", "{n} tries to keep going, but {his} {area} aches; {he} asks for a breather.", "The soreness in {n}'s {area} is impossible to ignore now, and the pace suffers for it.", "{n} leans away from the next {act}, wincing; even this much is rubbing sore nerves raw."],
  react_overwhelmed: ["That's enough for a moment: {n} asks {t} to pause while {his} {area} settles.", "{n} pulls back with a wince and clearly asks for a break from the {act}.", "{n} cannot take another round; the {act} has {his} {area} screaming for a break.", "A shaky, honest plea escapes {n}: hands off {his} {area}, at least for a minute."],
  fuckin_butt_tender: ["{n} tenses as {t} pushes into {his} tender ass; {he} asks {t} to take it slower.", "{n} bites {his} lip as {t} moves; {his} tender ass grips hard around it.", "A breathless warning escapes {n}: slow, or the soreness wins."],
  fuckin_butt_overwhelmed: ["{n} winces and asks {t} to stop for a moment; {his} ass needs a chance to settle.", "{n} presses {his} hands over {his} ass, unable to hide how much it hurts.", "Every thrust wrings a flinch out of {n}; {his} ass is done for the night."],
  fuckin_vulva_tender: ["{n}'s tender pussy tightens as {t} moves; {he} asks for a gentler pace.", "{n} goes still under {t}'s pace, wincing at the stretch; the tenderness shows all over {his} face.", "A soft, shaky breath escapes {n} as {t} moves; {his} swollen pussy aches with every shift."],
  fuckin_vulva_overwhelmed: ["{n} catches {t}'s arm and asks for a pause; {his} pussy is aching too much to continue comfortably.", "{n} cannot hide the flinch now; {his} raw pussy clamps around {t} on instinct alone.", "Tears gather at {n}'s eyes as the pace continues; {his} pussy is past tender and into hurt."],
  fuckin_stomach_tender: ["{n} coughs between breaths as {t} moves; {he} asks {t} to slow down for {his} sore throat.", "{n} coughs, hand at {his} throat; the raw scratch makes every thrust harder to take.", "A hoarse, broken sound escapes {n} as {t} keeps that pace."],
  fuckin_stomach_overwhelmed: ["{n} pulls back, throat raw, and asks {t} to pause so {he} can catch {his} breath.", "{n} turns {his} head away with a whine; the raw throat cannot take another round.", "{n}'s coughing turns helpless; the wrecked throat is done for the night."],
  plug_after: ["{n} pulls out and pushes a plug into {t}'s {hole} before a drop can escape.", "{n} slides a plug into {t}'s freshly filled {hole}, sealing every drop inside.", "{n} keeps {t} full, working a plug into {t_his} dripping {hole}.", "Before {t} can leak, {n} plugs {t_his} {hole} shut."],
});

export { SORE_SPOTS, SORE_NAME, SORE_RECOVER, soreOf, soreMax, soreSpot, sorenessBand, reactionBand, soreAdd, soreTick, soreAmbient, aftercareGot, soreWord, ballsLevel, loadFactor, ballsTick, ballsDrain, ballsEta, asked, finishPrompt, finishPick, finishClick, finishClicks, sealed, sealHole, unseal, sealTick };

