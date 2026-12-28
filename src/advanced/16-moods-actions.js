import { MIN, clamp, now, rnd } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
import { P, addArousal, allowed, anatomy, charOf, me, partnerHit, plugged } from "../game/02-game-helpers.js";
import { local, say, send } from "../interaction/03-talking.js";
import { LINES, line } from "../interaction/04-lines.js";
import { MESS_KIND, fillStage, leakMess, mainKind, pregStage, scaleHole } from "../physical/05-body.js";
import { gapeUse } from "../physical/08-stretch-and-clock.js";
import { due, peers, rateOk } from "../physical/09-room.js";
import { bridgeNudge } from "../game/11-bridge.js";
import { aftercareGot, reactionBand, soreAdd, soreMax, soreOf } from "./17-sore-balls-finish.js";
import { scene, sceneTouch } from "./18-scene-achievements.js";
import { desireTouch } from "./21-desire.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  MOODS + THE ACTION TABLE (0.7.0)
//  Moods: sweet | dirty | rough. A scene's mood is whichever of the two players picked theirs last, so changing
//  yours changes the narration for both sides. Lines: LINES[key] is "dirty"; LINES[key + "_sweet"] and
//  LINES[key + "_rough"] are used when they exist.
//  Actions: one entry per kind of touch. Adding an action = one entry in ACTIONS plus its lines. No new code.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const MOODS = ["sweet", "dirty", "rough"];
const MOOD_NAME = { sweet: "Sweet", dirty: "Dirty", rough: "Rough" };
// 0.34.32: the scene's mood is decided by ARRIVAL ORDER, not by comparing wall-clock stamps from two machines.
// Clock comparison broke whenever a partner's clock differed from yours: a fast clock made their pick look like it
// happened in the future (and every hello re-stamped it, so it kept winning after you changed yours), and a slow
// clock made their newer pick look old. One counter per client instead: my setMood and every mood observation of a
// partner (a "mood" message arriving, or a hello revealing a mood they actually picked and I haven't seen) takes the
// next number, and the higher stamp wins. moodWith keeps the old clock comparison only for peer entries that were
// never stamped — defensive; with 0.34.32+ peers every adopted mood carries a stamp.
let moodSeqN = 0;
function moodStamp() { if (!moodSeqN) moodSeqN = Number(S.moodSeq) || 0; return ++moodSeqN; }
function moodWith(mn) {
  const mine = MOODS.includes(S.mood) ? S.mood : "dirty";
  const p = mn && mn !== me() ? peers.get(mn) : null;
  if (p && MOODS.includes(p.mood)) {
    const ps = Number(p.moodSeq) || 0;
    if (ps > (Number(S.moodSeq) || 0)) return p.mood;
    if (!ps && (Number(p.moodAt) || 0) > (Number(S.moodAt) || 0)) return p.mood;   // pre-0.34.32 peers: clock compare
  }
  return mine;
}
const mkey = (key, mood) => (mood && mood !== "dirty" && LINES[key + "_" + mood] ? key + "_" + mood : key);
// a line in the mood of the scene with `partner`
const mline = (key, who, extra, partner) => line(mkey(key, moodWith(partner)), who, extra);
function setMood(m, quiet) {
  if (!MOODS.includes(m)) return false;
  S.mood = m; S.moodAt = now(); S.moodSeq = moodStamp(); save();
  send("mood", { mood: m, at: S.moodAt });   // `at` stays for partners on 0.34.31 and older; 0.34.32+ orders by arrival
  if (!quiet) local("Mood: " + MOOD_NAME[m] + ". Your scenes with everyone now use " + m + " lines, theirs too.");
  return true;
}

// ── the table ──
// grp: body zones it happens on · name: activity names · who: what the receiver must have (pussy | cock)
// key: line key ({n} = the giver, {t} = the receiver) · narr: who narrates, "giver" (default) or "receiver"
// fx: what it does to the receiver (arousal, sore + soreOn, gape = size it stretches to) · stat: counter for the receiver
// belly: "rub" | "poke" uses the receiver's belly reaction lines · care: aftercare (only when it means something)
// cd: seconds between lines for the same pair (default S.actEvery)
const ACTIONS = [
  { id: "fist", grp: /^Item(?:Vulva|Butt)$/, name: /^(?:MasturbateFist|Fist)/, key: "act_fist", fx: { arousal: 5, sore: 1.5, gape: 7.5 }, stat: "fisted", label: "fisting" },
  { id: "finger", grp: /^ItemVulva$/, name: /^(?:MasturbateHand|Finger)/, who: "pussy", key: "act_finger", fx: { arousal: 4, sore: 0.1, gape: 2 }, stat: "fingered", label: "fingering" },
  { id: "handjob", grp: /^Item(?:Vulva|Penis|Glans)$/, name: /^(?:MasturbateHand|Stroke|Jerk)/, who: "cock", key: "act_handjob", fx: { arousal: 4 }, stat: "fingered", label: "handjob" },
  { id: "fingerass", grp: /^ItemButt$/, name: /^(?:MasturbateHand|Finger)/, key: "act_finger_ass", fx: { arousal: 3, sore: 0.1, gape: 2 }, stat: "fingered", label: "fingering your ass" },
  { id: "eat", grp: /^ItemVulva$/, name: /^(?:MasturbateTongue|Lick|Suck|FrenchKiss)$/, who: "pussy", key: "act_lick_pussy", fx: { arousal: 5 }, stat: "licked", label: "eating you out" },
  { id: "suck", grp: /^Item(?:Vulva|Penis|Glans)$/, name: /^(?:MasturbateTongue|Lick|Suck|FrenchKiss|Kiss)$/, who: "cock", key: "act_suck_cock", fx: { arousal: 5 }, stat: "licked", label: "blowjob" },
  { id: "rim", grp: /^ItemButt$/, name: /^(?:MasturbateTongue|Lick|FrenchKiss)$/, key: "act_rim", fx: { arousal: 3 }, stat: "licked", label: "rimming" },
  { id: "spank", grp: /^ItemButt$/, name: /^(?:Spank|Slap|SpankItem|Paddle|Whip|Cane|Crop)/, key: "act_spank", fx: { arousal: 2, sore: 0.6, soreOn: "cheeks" }, stat: "spanked", cd: 12, label: "spanking" },
  { id: "nipples", grp: /^ItemNipples$/, name: /^(?:Suck|Lick|Nibble|Bite|Pinch|Kiss|Tweak|Twist|PinchItem)/, key: "act_nipples", fx: { arousal: 3 }, label: "nipple play" },
  { id: "breasts", grp: /^ItemBreast$/, name: /^(?:Caress|Grope|Massage|Squeeze|Kiss|Lick|Suck|Fondle|Rub|Slap|Bite)/, key: "act_breasts", fx: { arousal: 2 }, label: "breast play" },
  { id: "bellyrub", grp: /^ItemPelvis$/, name: /^(?:Rub|Caress|Massage|Pet|Kiss|Lick|RubItem)/, key: "act_belly_rub", narr: "receiver", belly: "rub", fx: { arousal: 1 }, label: "belly rubs" },
  { id: "poke", grp: /^ItemPelvis$/, name: /^(?:Poke|Pinch|Tickle|Slap|Squeeze|Press|Push|TickleItem)/, key: "act_belly_poke", narr: "receiver", belly: "poke", label: "belly pokes" },
  { id: "care", grp: /^Item(?:Head|Hood|Ears|Neck|Mouth|Cheeks|Torso|Arms|Hands|Nose)$/, name: /^(?:Pet|Caress|Cuddle|Hug|Kiss|PoliteKiss|Nuzzle|RestHead|Stroke|Brush|Comfort|LegHug|Massage|Hold)/, key: "aftercare", care: true, cd: 30, label: "aftercare" },
  { id: "headpat", grp: /^Item(?:Head|Hood|Ears)$/, name: /^(?:Pet|Pat|Stroke|Caress|Brush)/, key: "act_headpat", fx: { arousal: 1 }, label: "headpats", cd: 25, soft: true },
  { id: "kiss", grp: /^Item(?:Mouth|Cheeks|Neck|Head|Nose)$/, name: /^(?:Kiss|PoliteKiss)/, key: "act_kiss", fx: { arousal: 1 }, label: "kisses", cd: 25, soft: true },
  { id: "hug", grp: /^Item(?:Arms|Torso|Hands)$/, name: /^(?:Hug|Cuddle|LegHug|Hold)/, key: "act_hug", fx: { arousal: 1 }, label: "hugs", cd: 25, soft: true },
  { id: "tickle", grp: /^Item(?:Head|Hood|Ears|Neck|Mouth|Cheeks|Torso|Arms|Hands|Legs|Feet|Breast|Nipples)$/, name: /^(?:Tickle|TickleItem)$/, key: "act_tickle", fx: { arousal: 1 }, label: "tickling", cd: 15, extended: true },
  { id: "footplay", grp: /^ItemFeet$/, name: /^(?:MassageFeet|Massage|FootMassage|Kiss|Lick|Suck|Nibble)$/, key: "act_footplay", fx: { arousal: 1 }, label: "foot play", cd: 18, extended: true },
  { id: "step", grp: /^Item(?:Butt|Breast|Neck|Head|Nose)$/, name: /^Step$/, key: "act_step", label: "stepping", cd: 18, extended: true },
];
const ZONE_HOLE = { ItemVulva: "vulva", ItemButt: "butt", ItemPenis: "cock", ItemGlans: "cock" };
const ZONE_AREA = { ItemHead: "head", ItemHood: "head", ItemEars: "ears", ItemNeck: "neck", ItemMouth: "mouth", ItemCheeks: "cheeks", ItemTorso: "body", ItemArms: "arms", ItemHands: "hands", ItemLegs: "legs", ItemFeet: "feet", ItemBreast: "breasts", ItemNipples: "nipples", ItemButt: "ass", ItemNose: "nose" };
function actionOf(f, R) {
  if (!R) return null;
  const a = anatomy(R);
  return ACTIONS.find((x) => x.grp.test(f.grp) && x.name.test(f.name) && (!x.who || (x.who === "pussy" ? a.pussy : a.cock)) &&
    !(x.who === "pussy" && f.grp === "ItemVulva" && a.cock && !a.pussy)) || null;
}
const actNext = {}, reactNext = {}, lastTouch = new Map();   // per-pair action/reaction cooldowns; lastTouch also feeds climax lines
// aftercare means something when the receiver is sore or just had a scene
const careMatters = (mn) => mn === me() ? (soreMax() >= 1 || (scene && now() - scene.last < 20 * MIN) || (ST.lastRecap && now() - ST.lastRecap.at < 20 * MIN)) : now() - (lastSceneWith[mn] || 0) < 30 * MIN;
const lastSceneWith = {};
// one non-penetration activity seen. Returns what it did (for the trace), or "" if it isn't in the table.
function actionSeen(f) {
  const giver = f.src, receiver = f.tgt, iGive = giver === me(), iTake = receiver === me();
  if (!iGive && !iTake) return "";
  const R = charOf(receiver); let A = actionOf(f, R); if (!A) return "";
  if (A.care && !careMatters(receiver)) { A = ACTIONS.find((x) => x.soft && x.grp.test(f.grp) && x.name.test(f.name)); if (!A) return ""; }
  const other = iGive ? receiver : giver, hole = ZONE_HOLE[f.grp] || "", mood = moodWith(other);
  const fx = A.fx || {}, spot = fx.soreOn || (hole === "butt" || hole === "vulva" ? hole : "");
  const area = ZONE_AREA[f.grp] || "body";
  let note = A.id;
  // effects on my body: always from my own script, whoever narrates, and only from people my consent settings allow
  if (iTake && S.on && allowed(giver) && rateOk(giver, "act:" + A.id, 1000)) {
    const tooSore = spot && soreOf(spot) >= 8;
    const force = /fast|rough|hard/i.test(f.name) ? 1.4 : 1;
    if (fx.arousal) addArousal(tooSore ? Math.ceil(fx.arousal / 3) : fx.arousal);
    if (fx.sore && spot) soreAdd(spot, fx.sore * force);
    if (fx.gape && (hole === "butt" || hole === "vulva")) gapeUse(hole, fx.gape);
    if (A.stat) ST.stats[A.stat] = (Number(ST.stats[A.stat]) || 0) + 1;
    if (A.care) aftercareGot(giver);
    lastTouch.set(giver, { id: A.id, at: now() });
    if (!A.care) { partnerHit(giver, A.label, { act: A.id }); if (!A.soft) sceneTouch(giver, "got " + A.id); }   // a headpat, kiss or hug isn't a scene
    if (!A.extended || S.actExtended !== false) desireTouch(giver, A.id);
    note += " (effects applied)";
  } else if (iGive && S.on && rateOk(receiver, "act:" + A.id, 1000)) {
    if (A.care) { ST.stats.aftercareGiven = (Number(ST.stats.aftercareGiven) || 0) + 1; partnerHit(receiver, "you gave aftercare", { act: "care" }); }
    else { partnerHit(receiver, "you gave " + A.label, { act: A.id }); if (!A.soft) sceneTouch(receiver, "gave " + A.id); }
    addArousal(1);
  }
  // the line
  if (A.extended && S.actExtended === false) return note + ", extended action responses off";
  if (!S.on || !S.actLines) return note + ", lines off";
  // 0.34.31: the `!peers.has(...)` fallbacks (narrating a partner who lacks Playmates) only fire
  // when the user opts in; by default each client narrates only its own side.
  const narr = A.narr === "receiver" ? (iTake || (iGive && !peers.has(receiver) && S.narrateNoPM)) : (iGive || (iTake && !peers.has(giver) && S.narrateNoPM));
  const repeats = scene ? Number(scene.acts["got " + A.id]) || 0 : 0;
  const band = iTake && allowed(giver) ? reactionBand(spot, repeats) : "";
  const react = () => {
    if (!band || !due(reactNext, giver + ":" + receiver + ":" + (spot || area), 35000)) return false;
    const text = line("react_" + band, receiver, { t: giver, area, act: A.label });
    if (!text) return false;
    say(text, { ambient: true }); return true;
  };
  if (!narr) { const spoke = iTake && react(); return note + ", their script narrates" + (spoke ? ", wearer reaction " + band : ""); }
  if (!due(actNext, giver + ":" + receiver + ":" + A.id, clamp(Number(A.cd || S.actEvery) || 20, 5, 600) * 1000 * rnd(0.8, 1.3))) {
    const spoke = iTake && react(); return note + ", line on cooldown" + (spoke ? ", wearer reaction " + band : "");
  }
  let text = "";
  if (A.belly && iTake) text = bellyReact(A.belly, giver, mood);
  if (!text) text = line(mkey(A.key, mood), giver, { t: receiver, hole: hole === "cock" ? "" : hole, area });
  if (text) say(text, { ambient: true });
  if (iTake) react();
  save();
  return note + ", line " + mood;
}
// my belly reacting to a rub or poke (full, huge, pregnant); a hard poke can make a stuffed, unplugged belly spill
function bellyReact(kind, giver, mood) {
  const f = fillStage(), pg = ST.preg ? pregStage() : 0, o = { t: giver };
  let key = "";
  if (pg >= 1 && pg >= f) key = "belly_" + kind + "_preg";
  else if (f >= 3) key = "belly_" + kind + "_huge";
  else if (f >= 1) key = "belly_" + kind + "_full";
  if (!key || !LINES[key]) return "";
  ST.stats.bellyRubs = (Number(ST.stats.bellyRubs) || 0) + 1;
  let text = line(mkey(key, mood), me(), o);
  if (kind === "poke" && f >= 3 && Math.random() < 0.35) {
    const h = ["vulva", "butt"].filter((x) => ST.belly[x].ml > 50 && !plugged(P(), x)).sort((x, y) => ST.belly[y].ml - ST.belly[x].ml)[0];
    if (h) {
      const out = ST.belly[h].ml * 0.15; scaleHole(h, ST.belly[h].ml - out);
      leakMess(MESS_KIND(mainKind(h)), ["thighs"], clamp(out / 200, 0.5, 2));
      text += " " + line("belly_poke_spill", me(), { t: giver, hole: h });
      bridgeNudge();
    }
  }
  addArousal(1);
  return text;
}

// ── lines for the table ({n} = giver, {t} = receiver, {hole} = where) ──
Object.assign(LINES, {
  act_fist: ["{n} works {his} fingers into {t}'s {hole} one by one, then curls them into a fist and pushes.", "{n} sinks {his} whole fist into {t}'s {hole}, slow and deep.", "{n} twists {his} fist inside {t}'s stretched {hole}, making {t} shake.", "{n} pumps {his} fist in and out of {t}'s {hole}, wet and obscene."],
  act_fist_sweet: ["{n} murmurs to {t} and eases {his} fist into {t_his} {hole}, waiting for {t_him} to relax around it.", "{n} goes slow, letting {t}'s {hole} open around {his} fist inch by inch.", "{n} holds still inside {t}, fist buried in {t_his} {hole}, stroking {t_his} thigh with the other hand."],
  act_fist_rough: ["{n} forces {his} fist into {t}'s {hole} and punches it deeper.", "{n} fist-fucks {t}'s {hole} hard, wrist-deep and merciless.", "{n} rams {his} fist into {t}'s {hole} until {t} can only whimper."],
  act_finger: ["{n} slides two fingers into {t}'s pussy and curls them.", "{n} finger-fucks {t}'s pussy, wet sounds filling the room.", "{n} rubs {t}'s clit with {his} thumb while two fingers work inside {t_him}.", "{n} pushes {his} fingers deep into {t}'s pussy and crooks them against the sweet spot."],
  act_finger_sweet: ["{n} strokes {t}'s pussy slowly before slipping a finger inside, gentle and patient.", "{n} circles {t}'s clit softly, fingers sliding in and out at an easy pace.", "{n} kisses {t}'s neck while {his} fingers move slow and deep inside {t_him}."],
  act_finger_rough: ["{n} jams three fingers into {t}'s pussy and finger-fucks {t_him} fast.", "{n} pins {t} down and pounds {t_his} pussy with {his} fingers.", "{n} curls {his} fingers hard inside {t}, relentless, until {t} squirms."],
  act_handjob: ["{n} wraps {his} hand around {t}'s cock and strokes it slowly.", "{n} jerks {t}'s cock, thumb rubbing over the slick tip.", "{n} pumps {t}'s cock in long, firm strokes.", "{n} squeezes {t}'s cock at the base, then strokes up to the tip."],
  act_handjob_sweet: ["{n} strokes {t}'s cock gently, teasing the tip with a fingertip.", "{n} takes {t}'s cock in a warm hand and strokes it slow and loving.", "{n} kisses {t} while {his} hand works {t_his} cock at an easy pace."],
  act_handjob_rough: ["{n} grips {t}'s cock hard and jerks it fast.", "{n} strokes {t}'s cock roughly, squeezing until {t} gasps.", "{n} milks {t}'s cock with quick, merciless strokes."],
  act_finger_ass: ["{n} slides a slick finger into {t}'s ass and works it around.", "{n} pushes two fingers into {t}'s ass, stretching {t_him} open.", "{n} finger-fucks {t}'s ass, slow and deep.", "{n} crooks {his} fingers inside {t}'s ass, pressing deep."],
  act_finger_ass_sweet: ["{n} rubs slow circles around {t}'s hole before easing one slick finger in.", "{n} gently opens {t}'s ass with {his} fingers, taking {his} time."],
  act_finger_ass_rough: ["{n} shoves two fingers into {t}'s ass and fucks it fast.", "{n} spreads {t}'s ass open with {his} fingers, rough and impatient."],
  act_lick_pussy: ["{n} buries {his} face between {t}'s thighs and licks {t_his} pussy.", "{n} sucks on {t}'s clit, tongue flicking fast.", "{n} pushes {his} tongue into {t}'s pussy, lapping up every drop.", "{n} eats {t} out, slow licks from bottom to top."],
  act_lick_pussy_sweet: ["{n} kisses {his} way up {t}'s thighs and licks {t_his} pussy slowly, savouring {t_him}.", "{n} laps gently at {t}'s clit, humming happily.", "{n} holds {t}'s hips and licks {t_him} with long, adoring strokes."],
  act_lick_pussy_rough: ["{n} grabs {t}'s thighs and devours {t_his} pussy.", "{n} sucks {t}'s clit hard and won't let go, no matter how {t} squirms.", "{n} tongue-fucks {t}'s pussy, messy and greedy."],
  act_suck_cock: ["{n} wraps {his} lips around {t}'s cock and sucks.", "{n} licks {t}'s cock from base to tip, then takes it in {his} mouth.", "{n} bobs {his} head on {t}'s cock, slurping loudly.", "{n} swirls {his} tongue around the tip of {t}'s cock."],
  act_suck_cock_sweet: ["{n} kisses the tip of {t}'s cock and sucks it slowly, eyes on {t}.", "{n} licks {t}'s cock lovingly, taking {his} time.", "{n} takes {t}'s cock in {his} mouth gently, stroking {t_his} thigh."],
  act_suck_cock_rough: ["{n} takes {t}'s cock to the root and sucks hard, drooling.", "{n} sucks {t}'s cock sloppily, gagging on it and loving it.", "{n} hollows {his} cheeks and sucks {t}'s cock hard and fast."],
  act_rim: ["{n} spreads {t}'s cheeks and licks {t_his} hole.", "{n} pushes {his} tongue into {t}'s ass.", "{n} rims {t} slowly, tongue circling {t_his} hole.", "{n} buries {his} face in {t}'s ass, tongue working deep."],
  act_rim_sweet: ["{n} kisses {t}'s cheeks and licks {t_his} hole slow and gentle."],
  act_rim_rough: ["{n} pulls {t}'s cheeks wide and tongue-fucks {t_his} ass greedily."],
  act_spank: ["{n} spanks {t}'s ass, the smack ringing out.", "{n}'s hand cracks across {t}'s ass, leaving a pink print.", "{n} swats {t}'s ass and gives it a squeeze.", "{n} lands a sharp smack on {t}'s ass."],
  act_spank_sweet: ["{n} gives {t}'s ass a playful little pat.", "{n} swats {t}'s ass lightly and rubs the sting away.", "{n} gives {t} a teasing spank, giggling."],
  act_spank_rough: ["{n} spanks {t}'s ass hard, again and again, until it glows red.", "{n} brings {his} hand down on {t}'s ass with a vicious crack.", "{n} pins {t} and spanks {t_him} without mercy, cheeks burning."],
  act_nipples: ["{n} rolls {t}'s nipple between {his} fingers.", "{n} sucks on {t}'s nipple, tongue flicking the tip.", "{n} pinches {t}'s nipples until they stand stiff.", "{n} nibbles {t}'s nipple, making {t} gasp."],
  act_nipples_sweet: ["{n} kisses {t}'s nipple softly, then circles it with {his} tongue.", "{n} brushes {t}'s nipples with {his} thumbs, slow and tender."],
  act_nipples_rough: ["{n} twists {t}'s nipples hard, pulling until {t} whimpers.", "{n} bites down on {t}'s nipple, then tugs."],
  act_breasts: ["{n} gropes {t}'s breasts, squeezing them in both hands.", "{n} kneads {t}'s breasts, thumbs brushing the nipples.", "{n} buries {his} face between {t}'s breasts.", "{n} cups {t}'s breasts and weighs them in {his} hands."],
  act_breasts_sweet: ["{n} caresses {t}'s breasts gently, kissing between them.", "{n} cups {t}'s breasts softly, stroking them with {his} thumbs."],
  act_breasts_rough: ["{n} squeezes {t}'s breasts hard, fingers digging in.", "{n} slaps {t}'s breasts, watching them bounce."],
  act_belly_rub: ["{n} rubs slow circles on {t}'s belly.", "{n} strokes {t}'s tummy with a warm hand.", "{n} runs {his} hand over {t}'s belly.", "{n} massages {t}'s belly gently."],
  act_belly_poke: ["{n} pokes {t}'s belly.", "{n} jabs a playful finger into {t}'s tummy.", "{n} pokes {t}'s belly and grins.", "{n} prods {t}'s soft middle."],
  act_headpat: ["{n} pats {t}'s head.", "{n} ruffles {t}'s hair and smiles.", "{n} gives {t} a gentle headpat.", "{n} strokes {t}'s hair, soft and slow."],
  act_kiss: ["{n} kisses {t} softly.", "{n} leans in and kisses {t}, unhurried.", "{n} presses a warm kiss to {t}.", "{n} gives {t} a lingering kiss."],
  act_hug: ["{n} hugs {t} tight.", "{n} pulls {t} into a warm hug.", "{n} wraps {his} arms around {t} and squeezes.", "{n} cuddles up to {t} in a long hug."],
  aftercare: ["{n} wraps {t} up in {his} arms and holds {t_him} close.", "{n} strokes {t}'s hair and murmurs that {t} did so well.", "{n} cuddles {t}, rubbing {t_his} back until {t} relaxes.", "{n} kisses {t}'s forehead and holds {t_him}, warm and safe."],
  aftercare_sweet: ["{n} tucks {t} against {his} chest, peppering {t_him} with soft kisses.", "{n} wraps {t} in a blanket and holds {t_him}, whispering how proud {he} is.", "{n} brushes {t}'s hair back and cuddles {t_him} until {t_his} breathing slows."],
  aftercare_rough: ["{n} pulls {t} close, softer now, and rubs the sore spots {he} left.", "{n} holds {t} tight after all that, letting {t_him} come down slowly.", "{n} checks on {t}, gentle hands where the rough ones were."],
  // belly reactions ({n} = whose belly, {t} = who touched it)
  belly_rub_full: ["{n}'s full belly sloshes under {t}'s hand, warm and round.", "{n} sighs as {t} rubs {his} stuffed belly; it gurgles softly.", "{t}'s hand glides over {n}'s rounded belly, and something sloshes inside.", "{n} leans into {t}'s touch, belly heavy and sloshing."],
  belly_rub_huge: ["{n}'s belly is so tight that {t}'s hand barely presses in; it gurgles loudly.", "{n} groans as {t} rubs {his} bloated belly, the skin drum-tight and sloshing.", "{t} rubs {n}'s huge belly and it answers with a deep, wet gurgle.", "{n} whimpers happily as {t} strokes {his} swollen, overstuffed belly."],
  belly_rub_preg: ["{n} smiles as {t} rubs {his} pregnant belly.", "{t} strokes {n}'s round pregnant belly, and something inside kicks back.", "{n} sighs as {t} rubs slow circles on {his} baby bump.", "{n} rests {his} hand on {t}'s as {t} caresses {his} pregnant belly."],
  belly_poke_full: ["{n}'s full belly jiggles and sloshes when {t} pokes it.", "{n} squeaks as {t} pokes {his} belly; it gurgles in protest.", "{t} pokes {n}'s stuffed tummy and it sloshes audibly.", "{n} giggles and groans as {t} prods {his} full, sloshing belly."],
  belly_poke_huge: ["{n} lets out a strained groan as {t} pokes {his} bloated belly; it sloshes heavily.", "{t}'s finger barely dents {n}'s drum-tight belly, and it gurgles loudly.", "{n} whines as {t} pokes {his} overstuffed belly, everything inside shifting.", "{n} clutches {his} huge belly as {t} pokes it, the sloshing loud enough to hear across the room."],
  belly_poke_preg: ["{n} swats {t}'s hand away from {his} pregnant belly, laughing.", "{t} pokes {n}'s baby bump and gets a kick in reply.", "{n} gasps as {t} pokes {his} round pregnant belly."],
  belly_poke_spill: ["It's too much: cum squirts out of {n}'s {hole} and down {his} thighs.", "The pressure pushes a gush of cum out of {n}'s {hole}.", "{n} clenches too late; a stream of cum spills from {his} {hole}."],
});
// mood variants for the penetration and climax lines (the plain ones are "dirty")
Object.assign(LINES, {
  act_cock_first_sweet: ["{n} kisses {t} softly and slides {his} cock into {t_his} {hole}, slow and careful.", "{n} holds {t} close and eases into {t_his} {hole}, waiting for {t_him} to relax.", "{n} whispers to {t} as {he} pushes gently into {t_his} {hole}."],
  act_cock_sweet: ["{n} makes love to {t}'s {hole}, slow and tender.", "{n} rocks into {t} gently, kissing {t_his} shoulder.", "{n} takes {his} time with {t}'s {hole}, long and loving strokes."],
  act_cock_first_rough: ["{n} shoves {t} down and rams {his} cock into {t_his} {hole} in one brutal thrust.", "{n} grabs {t} by the hair and forces {his} cock into {t_his} {hole}.", "{n} spreads {t} open and slams in to the hilt without warning."],
  act_cock_rough_rough: ["{n} fucks {t}'s {hole} like {he} owns it, hard and merciless.", "{n} pins {t} and hammers {t_his} {hole} until {t} can't think.", "{n} uses {t}'s {hole} roughly, slapping {t_his} ass with every thrust."],
  act_strap_first_sweet: ["{n} kisses {t} and slowly eases {his} {toy} into {t_his} {hole}.", "{n} strokes {t}'s back as {he} gently pegs {t_him}."],
  act_strap_sweet: ["{n} pegs {t} slowly and lovingly, hands on {t_his} hips.", "{n} rocks {his} {toy} into {t} with gentle, steady strokes."],
  act_strap_first_rough: ["{n} shoves {t} down and drives {his} {toy} into {t_his} {hole} in one go.", "{n} grabs {t}'s hips and forces {his} {toy} all the way in."],
  act_strap_rough_rough: ["{n} pegs {t} brutally hard, {his} {toy} slamming into {t_his} {hole}.", "{n} fucks {t} with {his} {toy} like {he} means to break {t_him}."],
  fuckin_butt_sweet: ["{n} melts under {t}, {his} ass taking every slow, loving thrust.", "{n} sighs happily as {t} rocks gently into {his} ass."],
  fuckin_butt_rough: ["{n} cries out as {t} pounds {his} ass, rough and relentless.", "{n} gets {his} ass used hard, gasping with every brutal thrust."],
  fuckin_vulva_sweet: ["{n} wraps {his} legs around {t}, moaning softly as {t} moves inside {his} pussy.", "{n} sighs as {t} fills {his} pussy slowly and deeply."],
  fuckin_vulva_rough: ["{n} gasps and shakes as {t} pounds {his} pussy hard.", "{n}'s pussy gets fucked raw, {his} cries echoing."],
  fuckin_butt_sore: ["{n} winces as {t} pushes into {his} sore ass; it's still tender from before.", "{n}'s well-used ass aches with every thrust, sore and swollen.", "{n} whimpers; {his} ass is sore, but {t} keeps going."],
  fuckin_vulva_sore: ["{n} hisses as {t} enters {his} sore pussy, tender from earlier.", "{n}'s pussy is raw and sore, and every thrust makes {him} whimper."],
  fuckin_stomach_sore: ["{n}'s throat is sore and raw, and {n} still gags around {t}.", "{n} coughs around {t}, {his} throat aching from earlier."],
  cum_in_sweet: ["{n} holds {t} tight and cums deep inside {t_his} {hole}, kissing {t_him} through it.", "{n} moans {t}'s name and fills {t_his} {hole} with {amt} of warm cum."],
  cum_in_rough: ["{n} slams in one last time and dumps {amt} of cum deep in {t}'s {hole}, holding {t_him} down.", "{n} grunts and breeds {t}'s {hole} hard, cum flooding out around {his} cock."],
  cum_on_sweet: ["{n} pulls out and cums across {t}'s {area}, then strokes {t_his} cheek.", "{n} finishes on {t}'s {area} with a soft groan."],
  cum_on_rough: ["{n} yanks out and hoses {t}'s {area} with cum, marking {t_him}.", "{n} grabs {t} and paints {t_his} {area} with thick ropes of cum."],
  squirt_sweet: ["{n} cums with a soft cry, pussy pulsing and squirting gently.", "{n} melts into {his} orgasm, a warm gush running down {his} thighs."],
  squirt_rough: ["{n} screams as {he} squirts hard, spraying everywhere.", "{n}'s body locks up and {he} gushes violently."],
  cum_self_sweet: ["{n} sighs and cums, warm spurts across {his} belly."],
  cum_self_rough: ["{n} cums hard and messy, ropes of it everywhere."],
  // how I came, from what they were doing ({n} = me, {t} = them)
  climax_tongue: ["{n} grinds against {t}'s mouth and cums on {t_his} tongue.", "{n} shakes and cums with {t}'s tongue buried in {him}.", "{n}'s thighs clamp around {t}'s head as {he} cums."],
  climax_fingers: ["{n} clenches around {t}'s fingers and cums hard.", "{n} rides {t}'s fingers through {his} orgasm, gasping.", "{t}'s fingers curl one more time and {n} falls apart."],
  climax_fist: ["{n} cums around {t}'s fist, shaking and stretched wide.", "{n} screams and cums with {t}'s whole fist buried in {him}."],
  climax_hand: ["{n} cums in {t}'s hand, spurting over {t_his} fingers.", "{t} strokes {n} right through {his} orgasm, cum spilling over {t_his} hand."],
  climax_mouth: ["{n} cums in {t}'s mouth, holding {t_his} head as {he} spurts.", "{n} groans and fills {t}'s mouth, {t} swallowing every drop."],
  climax_spank: ["{n} cums from the spanking alone, ass burning red.", "One more smack from {t} and {n} cums, shaking."],
  climax_nipples: ["{n} cums from {t} playing with {his} nipples alone, gasping."],
  cum_in_dry: ["{n} cums again, but {his} drained balls only manage a thin dribble into {t}'s {hole}.", "{n} shudders through a dry, aching orgasm inside {t}, almost nothing left to give."],
  cum_self_dry: ["{n} cums, but {his} balls are empty; just a weak dribble.", "{n}'s cock twitches through an almost dry orgasm."],

  act_tickle: ["{n} finds {t}'s ticklish spot and teases it until {t} squirms.", "{n} tickles {t}'s {area}, grinning as {t} tries to wriggle away.", "{n} keeps up a playful tickle, drawing helpless giggles from {t}."],
  act_tickle_sweet: ["{n} gives {t}'s {area} a gentle, playful tickle, then pauses to see how {t} reacts.", "{n} traces a feather-light tickle over {t}'s {area}, smiling at the little squirm."],
  act_tickle_rough: ["{n} pins {t} in place and relentlessly tickles {t}'s {area}.", "{n} keeps tickling {t}'s {area} until {t} can barely catch a breath between laughs."],
  act_footplay: ["{n} takes {t}'s foot in {his} hands and lavishes it with attention.", "{n} kisses and teases {t}'s foot, working slowly from heel to toes.", "{n} gives {t}'s foot a thorough massage, pressing away the tension."],
  act_footplay_sweet: ["{n} cradles {t}'s foot and massages it with slow, soothing strokes.", "{n} places a tender kiss on {t}'s foot, then gently rubs {t_his} toes."],
  act_footplay_rough: ["{n} grips {t}'s foot firmly and teases it without letting {t} pull away.", "{n} works {t}'s foot hard, making sure every toe gets attention."],
  act_step: ["{n} plants {his} foot against {t}'s {area} and slowly presses down.", "{n} puts {his} weight into a firm step against {t}'s {area}.", "{n} keeps {his} foot pressed to {t}'s {area}, holding {t_him} in place."],
  act_step_sweet: ["{n} rests {his} foot against {t}'s {area}, applying only a gentle pressure.", "{n} carefully presses a foot to {t}'s {area}, watching for {t_his} reaction."],
  act_step_rough: ["{n} bears down on {t}'s {area} with a deliberate, forceful step.", "{n} plants a firm foot on {t}'s {area} and keeps {t_him} pinned there."],
});

const EXTRA_ACTION_LINES = {
  act_fist: ["{n} pauses to let {t}'s {hole} adjust, then slowly works {his} fist deeper.", "{n} braces {t}'s hips and rocks {his} fist in a steady rhythm.", "A slick sound fills the room as {n} eases {his} fist out, then presses back in."],
  act_finger: ["{n} circles {t}'s clit before sliding two fingers back inside.", "{n} curls {his} fingers against a sensitive spot and watches {t}'s reaction.", "{n} changes the rhythm, teasing {t} with shallow strokes of {his} fingers before going deeper."],
  act_handjob: ["{n} twists {his} wrist on each stroke, teasing the tip before pulling back.", "{n} watches {t}'s face and varies the pressure with every pass.", "{n} runs a thumb over the head, then resumes a slow, even rhythm."],
  act_finger_ass: ["{n} traces the rim first, then eases a slick finger into {t}'s ass.", "{n} presses a thumb against {t}'s hole while {his} fingers work inside.", "{n} slowly withdraws, then sinks {his} fingers back in with a patient curl."],
  act_lick_pussy: ["{n} alternates between teasing licks and slow circles over {t}'s clit.", "{n} holds {t}'s thighs open and explores every sensitive spot with {his} tongue.", "{n} pauses just long enough to make {t} squirm, then dives back between {t_his} thighs."],
  act_suck_cock: ["{n} traces the underside with {his} tongue before taking {t}'s cock back into {his} mouth.", "{n} cups {t}'s balls and sets a slow, deliberate rhythm.", "{n} pulls back to kiss the tip, then takes {t} deeper with a soft hum."],
  act_rim: ["{n} presses {t}'s cheeks apart and traces slow circles around {t_his} hole.", "{n} alternates broad licks with a teasing flick of {his} tongue.", "{n} looks up at {t} while {his} tongue works steadily over {t_his} ass."],
  act_spank: ["{n} rubs the warm print, then lands another sharp smack.", "{n} alternates hands, keeping a measured rhythm of smacks across {t}'s cheeks.", "{n} pauses to admire the color rising on {t}'s ass before another swat."],
  act_nipples: ["{n} brushes {t}'s nipples with {his} knuckles, then pinches gently.", "{n} warms one nipple between {his} fingers while teasing the other with {his} mouth.", "{n} gives each nipple a slow tug, watching {t}'s expression change."],
  act_breasts: ["{n} massages from the sides inward, thumbs sweeping over {t}'s nipples.", "{n} lifts {t}'s breasts and kisses the soft skin beneath them.", "{n} gives one breast a gentle squeeze, then follows with a kiss."],
  act_belly_rub: ["{n} draws lazy circles around {t}'s navel, palm warm against {t_his} skin.", "{n} smooths both hands over {t}'s belly and feels it shift beneath the touch.", "{n} leans close, rubbing {t}'s tummy in a slow, soothing rhythm."],
  act_belly_poke: ["{n} taps {t}'s belly twice and waits for the wobble to settle.", "{n} presses a fingertip into {t}'s soft middle, then gives it a playful prod.", "{n} traces a line across {t}'s tummy before poking the same spot again."],
  act_headpat: ["{n} scratches gently behind {t}'s ear, then smooths {t_his} hair back down.", "{n} cups the back of {t}'s head and gives a slow, reassuring stroke.", "{n} ruffles {t}'s hair, then pats it back into place with a grin.", "{n} runs {his} fingertips through {t}'s hair in small, soothing circles.", "{n} gives {t} a few soft pats and leaves {his} hand resting there."],
  act_kiss: ["{n} brushes a kiss against {t}'s cheek, then finds {t_his} lips again.", "{n} pauses close enough to share a breath before kissing {t} once more.", "{n} tilts {t}'s chin up and leaves a soft kiss at the corner of {t_his} mouth."],
  act_hug: ["{n} rubs {t}'s back in slow circles, the hug stretching on a little longer.", "{n} squeezes {t} close in a tight hug, then rests {his} cheek against {t_his} hair.", "{n} sways gently with {t} in {his} arms, warm and unhurried."],
  act_tickle: ["{n} skims {his} fingertips along {t}'s {area}, then darts back to the ticklish spot.", "{n} pauses when {t} squirms, then resumes with a teasing little wiggle of {his} fingers.", "{n} switches sides, chasing another burst of giggles from {t}."],
  act_footplay: ["{n} presses a thumb into {t}'s arch, then massages each toe in turn.", "{n} warms {t}'s foot between both hands before kissing the heel.", "{n} traces the sole of {t}'s foot with a fingertip, watching {t} twitch."],
  act_step: ["{n} shifts {his} weight carefully, keeping steady pressure on {t}'s {area}.", "{n} lifts {his} foot, then plants it again with a controlled press against {t}'s {area}.", "{n} eases off for a beat before stepping back onto {t}'s {area}."],
};
for (const [k, extra] of Object.entries(EXTRA_ACTION_LINES)) if (LINES[k]) LINES[k].push(...extra);

// ── 0.34.29: more variety in the busiest action pools (appended, so earlier lines keep their places).
// Test note: features.mjs picks these pools at random and checks the words — every act_finger line must say
// "finger" or "clit", every act_fist line "fist", every act_spank line "spank/smack/swat/crack", every
// climax_fingers line "{t}'s fingers", and the belly lines must name the belly AND the fullness.
const MORE_ACTION_LINES = {
  act_fist: ["{n} grips {t}'s hip and drives {his} fist home, up to the wrist.", "{n} curls the fist hard and holds it, letting {t} get used to being stretched this wide.", "{n} pulls the fist out wetly and slams it back in, fucking {t}'s {hole} with {his} whole arm."],
  act_finger: ["{n} works two fingers in and out, fast now, the wet slapping sound of {his} fingers matching {t}'s gasps.", "{n} keeps {his} fingers buried deep, crooked, chasing that one spot until {t} can't think straight.", "{n} spreads {t}'s lips with one hand and keeps the stuttering pace with the other, fingers never still.", "The mere friction of {n}'s fingers against {t}'s clit has {t} going from shivers to shaking."],
  act_handjob: ["{n} speeds up, fist like a vise around {t}'s shaft, the strokes turning desperate on both sides.", "{n} works a slow, maddening pace, thumb circling the tip and never quite finishing the job.", "{n} changes grip mid-stroke, hand slipping from base to knuckles and back again.", "{n}'s hand grows slicker with every stroke, the pace climbing with it."],
  act_suck_cock: ["{n} takes {t} deep again, throat relaxing around the base, a hum buzzing up through {t_his} length.", "{n} bobs faster, {his} hand joined to {his} mouth, both working in one tight, slippery rhythm.", "{n} pulls off just to whisper something, then sucks like {he} means to make up for it."],
  act_lick_pussy: ["{n} works the flat of {his} tongue along {t}'s slit, slow pressure from bottom to top.", "{n} sucks lightly on {t}'s clit and stops moving, holding {t} right at the edge.", "{n} hooks {his} fingers under {t}'s thighs and eats on with renewed effort, tongue relentless."],
  act_rim: ["{n} presses the flat of {his} tongue to {t}'s hole and holds there, warm and persistent.", "{n} alternates broad licks with soft nips at {t}'s rim, making {t} jolt."],
  act_spank: ["{n} winds up and brings {his} palm down hard, a fat crack that echoes.", "{n} spanks in an even rhythm, each swat landing pink, each smack drawing a jump.", "{n} spanks with two hands at once, the double crack making {t} yelp."],
  act_nipples: ["{n} rolls each nipple between thumb and finger, slower and slower, until {t} shivers.", "{n} clips {t}'s nipple with teeth, just enough to sting, then soothes it with {his} tongue."],
  act_breasts: ["{n} gathers both breasts in {his} hands and squeezes, nipples pinched between fingers.", "{n} trails open-mouth kisses from {t}'s collarbone down to {t_his} breasts, breath hot."],
  act_belly_rub: ["{n} spreads {his} palm flat over {t}'s belly and holds, warm and heavy.", "{n} rubs figure-eights across {t}'s tummy, never quite leaving it."],
  climax_fingers: ["{n} rides the wave all the way down, {t}'s fingers still curled inside {him}.", "One more crooked press of {t}'s fingers and {n} tips over the edge in a shower of shudders."],
  climax_hand: ["{n} comes over {t_his} waiting palm, rope by rope, and {t} does not flinch once."],
  climax_tongue: ["{n} finishes with {t_his} mouth full, hips shuddering against {t_his} face."],
  climax_mouth: ["{n} groans into {t}'s mouth and floods it, {t_his} throat milking every last drop."],
  belly_poke_full: ["{n}'s full belly wobbles where {t} pokes it, a soft slosh answering from inside.", "The poke lands with a slap on {n}'s stuffed tummy, and something full sloshes and settles underneath."],
  belly_rub_full: ["{n} sighs as {t}'s hand circles {his} full, sloshing belly.", "Every stroke of {t}'s palm makes {n}'s stuffed belly jiggle; the slosh carries across the room."],
};
for (const [k, extra] of Object.entries(MORE_ACTION_LINES)) if (LINES[k]) LINES[k].push(...extra);

// ── 0.34.29 batch 2: sweet / rough variants for the expanded act pools (appended; mkey() picks them by mood) ──
// Test note: act_lick_pussy_sweet is checked in features.mjs — every line must say gently / slowly / adoring /
// humming / savouring. The act_spank variants keep a spank word in every line for the same reason. No
// "{he} + verb" constructions (pronoun-safe); {t_him}/{t_his} only as object/possessive, {t} as subject.
const MORE_MOOD_LINES = {
  act_fist_sweet: ["{n} eases {his} fist in slow, letting {t} stretch around it at {t_his} own pace.", "{n} holds {t_him} close, fist buried deep, thumb stroking {t_his} cheek until {t} relaxes."],
  act_fist_rough: ["{n} drives {his} fist in to the wrist and works it hard, no mercy in the rhythm.", "{n} fists {t_him} rough, pulling out and slamming back, the sounds wet and loud."],
  act_finger_sweet: ["{n} works one slick finger into {t} slow and patient, circling the clit first.", "{n}'s fingers move gentle and deep, a kiss for {t_his} neck between careful strokes."],
  act_finger_rough: ["{n} fingers {t} hard, three deep, no rhythm but the desperate one.", "{n} curls {his} fingers and pounds, relentless, until {t} cannot think."],
  act_finger_ass_sweet: ["{n} works one slick finger around {t_his} hole, patient, giving {t_him} all the time.", "{n} eases into {t_him} slowly, curling just so, whispering praise."],
  act_finger_ass_rough: ["{n} shoves two fingers in fast and fucks {t_him} rough, no build-up at all.", "{n} works {t}'s ass hard, fingers relentless, wrist driving deep."],
  act_handjob_sweet: ["{n} strokes {t}'s cock slow and worshipful, thumb circling the tip.", "{n} works {t_his} cock with a warm, careful grip, every stroke meant to tease."],
  act_handjob_rough: ["{n} clenches {t}'s cock and jerks, fast and unrelenting, knuckles pressing.", "{n} pumps {t}'s cock hard, grip tight, watching for the moment {t_his} composure breaks."],
  act_suck_cock_sweet: ["{n} takes {t} slow, lips soft, eyes lifted to keep contact the whole way.", "{n} sucks gently, humming around {t_his} cock, taking {his} time about it."],
  act_suck_cock_rough: ["{n} works {t}'s cock hard, cheek hollowed, pace brutal and dripping.", "{n} bobs fast, no breath between strokes, throat open the moment {t} pushes."],
  act_lick_pussy_sweet: ["{n} licks {t_him} slowly, sweet little hums against {t_his} clit.", "{n} kisses up {t}'s thigh and settles in to taste {t_him} gently, unhurried."],
  act_lick_pussy_rough: ["{n} eats {t_him} out greedily, tongue flat, hips pinning {t_his} thighs open.", "{n} tongue-fucks {t}'s clit hard, messy, relentless, loving the sounds it pulls."],
  act_rim_sweet: ["{n} tastes {t_him} slowly, a respectful kiss pressed to {t_his} hole before anything bolder.", "{n} licks {t} in slow, careful strokes, giving {t_him} every chance to settle into it."],
  act_rim_rough: ["{n} spreads {t} wide and tongue-fucks {t_his} hole without waiting for permission.", "{n} eats {t_him} out roughly, tongue relentless, hand fanning {t_his} cheek."],
  act_spank_sweet: ["{n} gives {t}'s cheeks a playful little spank, then smooths the sting away with a kiss.", "{n} swats {t_him} lightly, the crack more polite than mean, giggling at the flush."],
  act_spank_rough: ["{n} brings {his} palm down again and again, the cracks echoing, {t_him} glowing red.", "{n} spanks {t} hard enough to leave marks, not slowing down a stroke."],
  act_nipples_sweet: ["{n} coaxes {t_his} nipple between lips and tongue, achingly slow.", "{n} kisses up {t}'s chest to the taut peaks, mouth careful and warm."],
  act_nipples_rough: ["{n} pinches and twists, hard, until {t} arches off the floor.", "{n} plays with {t_his} nipples like torture, teeth grazing, fingers relentless."],
  act_breasts_sweet: ["{n} cups {t}'s breasts, lifting, squeezing soft, kissing between them.", "{n} takes {his} time with {t}'s chest, palms gliding, attention everywhere."],
  act_breasts_rough: ["{n} squeezes {t}'s breasts hard, hands rough, watching {t_him} flinch.", "{n} slaps {t_his} chest, the sound sharp, {t}'s breath knocked short."],
  cum_in_sweet: ["{n} cums softly, holding {t_him} close while the warm flood settles deep inside.", "{n} moans {t}'s name and cums, seed spilling deep while {his} hands stroke {t_his} back."],
  cum_in_rough: ["{n} cums hard, the last thrust driven deep, seed flooding {t_his} {hole} in thick ropes.", "{n} grunts and empties {his} balls into {t}, hips pinned, not a drop wasted."],
};
for (const [k, extra] of Object.entries(MORE_MOOD_LINES)) if (LINES[k]) LINES[k].push(...extra);

export { MOODS, MOOD_NAME, moodWith, moodStamp, mkey, mline, setMood, ACTIONS, ZONE_HOLE, actionOf, actNext, lastTouch, careMatters, lastSceneWith, actionSeen, bellyReact };

